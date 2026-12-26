import assert from "node:assert/strict";
import { execFileSync, execSync, spawn } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const PORT = 9987;
const root = resolve(import.meta.dirname, "..");
const packed = resolve(process.argv[2] ?? root);
const work = mkdtempSync(join(tmpdir(), "pigmento-smoke-"));
const project = join(work, "shop");
const env = { ...process.env, PIGMENTO_HOME: join(work, "home") };

mkdirSync(join(project, "icons"), { recursive: true });
for (const name of ["house.svg", "bolt.svg"]) {
  copyFileSync(join(root, "tests/fixtures/svg", name), join(project, "icons", name));
}
mkdirSync(join(project, "icons/old"));
copyFileSync(join(project, "icons/house.svg"), join(project, "icons/old/house.svg"));
writeFileSync(join(project, "app.ts"), 'import "./icons/house.svg";\n');
writeFileSync(join(project, "package.json"), '{ "name": "shop" }\n');
writeFileSync(join(project, "app.css"), ".a { color: #b00020 }\n");

const tarball = packed.endsWith(".tgz")
  ? packed
  : join(packed, readdirSync(packed).find((f) => f.endsWith(".tgz")) ?? "missing.tgz");
execSync("npm init -y", { cwd: work, stdio: "ignore" });
execSync(`npm install --no-audit --no-fund "${tarball}"`, { cwd: work, stdio: "inherit" });

const cli = join(work, "node_modules/pigmento/dist/cli.js");
const variant = join(root, "tests/fixtures/svg/house-variant.svg");
const matched = JSON.parse(
  execFileSync(process.execPath, [cli, "match", variant, "--json"], {
    cwd: project,
    env,
    encoding: "utf8",
  }),
);
assert.equal(matched.matches[0].relPath, "icons/house.svg");
assert.equal(matched.matches[0].usageCount, 1);

const page = spawn(process.execPath, [cli, "--no-browser", "--port", String(PORT)], {
  cwd: project,
  env,
  stdio: ["ignore", "pipe", "inherit"],
});
let printed = "";
page.stdout.on("data", (data) => {
  printed += data;
});
try {
  const until = Date.now() + 30_000;
  while (!printed.includes("?project=")) {
    assert.ok(Date.now() < until && page.exitCode === null, `the page did not start: ${printed}`);
    await new Promise((next) => setTimeout(next, 100));
  }
  const get = async (path) => {
    const res = await fetch(`http://127.0.0.1:${PORT}${path}`);
    assert.equal(res.status, 200, path);
    return res;
  };
  const html = await (await get("/")).text();
  await get(html.match(/\/_next\/static\/[^"]+\.css/)[0]);
  const { data: images } = await (await get("/api/stock?sourceId=1")).json();
  assert.deepEqual(
    images.map((i) => i.path),
    ["icons/bolt.svg", "icons/house.svg", "icons/old/house.svg"],
  );
  assert.ok((await (await get("/api/stock/thumbs?sourceId=1")).arrayBuffer()).byteLength > 100);
  const { data: palette } = await (await get("/api/colours?sourceId=1")).json();
  assert.deepEqual(
    palette.colours.map(({ hex, kind }) => [hex, kind]),
    [["#b00020", "once"]],
  );
  const { data: sets } = await (await get("/api/tidy?sourceId=1")).json();
  const saved = await fetch(`http://127.0.0.1:${PORT}/api/tidy`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      sourceId: 1,
      hash: sets[0].hash,
      choice: { keep: "icons/house.svg" },
    }),
  });
  assert.equal(saved.status, 200);
  const plan = execFileSync(process.execPath, [cli, "plan"], { cwd: project, env });
  assert.match(plan.toString(), /Delete:\n- `icons\/old\/house\.svg`/);
} finally {
  page.kill();
}
process.stdout.write(`pigmento works on ${process.platform} with node ${process.version}\n`);
process.exit(0);

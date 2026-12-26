import assert from "node:assert/strict";
import { execFile, execFileSync, execSync, spawnSync } from "node:child_process";
import {
  appendFileSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const root = resolve(import.meta.dirname, "..");
const given = process.argv.slice(2);
const bundles = given[0] === "--bundles" ? resolve(given[1]) : null;
const PORT = bundles ? 9988 : 9987;
const work = mkdtempSync(join(tmpdir(), "pigmento-smoke-"));
const user = join(work, "user");
const project = join(user, "shop");
const env = bundles
  ? { HOME: user, PATH: "/usr/bin:/bin:/usr/sbin" }
  : { ...process.env, PIGMENTO_HOME: join(user, ".pigmento") };

mkdirSync(join(project, "icons"), { recursive: true });
for (const name of ["house.svg", "bolt.svg"]) {
  copyFileSync(join(root, "tests/fixtures/svg", name), join(project, "icons", name));
}
mkdirSync(join(project, "icons/old"));
copyFileSync(join(project, "icons/house.svg"), join(project, "icons/old/house.svg"));
writeFileSync(join(project, "app.ts"), 'import "./icons/house.svg";\n');
writeFileSync(join(project, "package.json"), '{ "name": "shop" }\n');
writeFileSync(join(project, "app.css"), ".a { color: #b00020 }\n");

const [command, ...first] = bundles
  ? installFrom(bundles)
  : installPackage(resolve(given[0] ?? root));
const pigmento = (args, cwd = project) =>
  execFileSync(command, [...first, ...args], { cwd, env, encoding: "utf8" });
const isUp = () =>
  fetch(`http://127.0.0.1:${PORT}/api/page`).then(
    (res) => res.ok,
    () => false,
  );

const variant = join(root, "tests/fixtures/svg/house-variant.svg");
const matched = JSON.parse(pigmento(["match", variant, "--json"]));
assert.equal(matched.matches[0].relPath, "icons/house.svg");
assert.equal(matched.matches[0].usageCount, 1);

const start = ["--no-browser", "--port", String(PORT)];
try {
  const twice = [start, start].map((args) =>
    promisify(execFile)(command, [...first, ...args], { cwd: project, env }),
  );
  for (const { stdout } of await Promise.all(twice)) assert.match(stdout, /:\d+\/\?project=1\n/);
  pigmento(["stop"]);
  assert.equal(await isUp(), false, "two starts at once leave a page nobody can stop");

  assert.match(pigmento(start), /shop is open at\s+http:\/\/localhost:\d+\/\?project=1\n/);
  assert.match(pigmento(["--no-browser"]), /localhost:\d+\/\?project=1\n/);
  assert.match(
    pigmento(["--no-browser"], user),
    /Pigmento is open at\s+http:\/\/localhost:\d+\/\n/,
  );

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
  assert.match(pigmento(["plan"]), /Delete:\n- `icons\/old\/house\.svg`/);
  if (bundles) {
    installFrom(bundles);
    assert.equal(await isUp(), false, "an update leaves the old page running");
    assert.match(pigmento(["status"]), /shop/);
    refuseDamaged(bundles);
    refuseToReplace(bundles);
    assert.match(pigmento(start), /\?project=1\n/);
  }
} finally {
  pigmento(["stop"]);
}
assert.equal(await isUp(), false);
assert.match(pigmento(["stop"]), /isn’t running/);
const how = bundles ? "the installer" : `node ${process.version}`;
process.stdout.write(`pigmento works on ${process.platform} with ${how}\n`);
process.exit(0);

function installPackage(packed) {
  const tarball = packed.endsWith(".tgz")
    ? packed
    : join(packed, readdirSync(packed).find((f) => f.endsWith(".tgz")) ?? "missing.tgz");
  execSync("npm init -y", { cwd: work, stdio: "ignore" });
  execSync(`npm install --no-audit --no-fund "${tarball}"`, { cwd: work, stdio: "inherit" });
  return [process.execPath, join(work, "node_modules/pigmento/dist/cli.js")];
}

function runInstaller(folder, more = {}) {
  return spawnSync("sh", [join(folder, "install.sh")], {
    env: { ...env, PIGMENTO_DOWNLOADS: pathToFileURL(folder).href, ...more },
    encoding: "utf8",
  });
}

function installFrom(folder) {
  const { status, stderr } = runInstaller(folder);
  assert.equal(status, 0, stderr);
  assert.deepEqual(
    readdirSync(join(user, ".pigmento")).filter((name) => name.startsWith("new")),
    [],
  );
  return [join(user, ".local/bin/pigmento")];
}

function refuseDamaged(folder) {
  const damaged = join(work, "damaged");
  cpSync(folder, damaged, { recursive: true });
  for (const name of readdirSync(damaged)) {
    if (name.endsWith(".gz")) appendFileSync(join(damaged, name), "x");
  }
  const { status, stderr } = runInstaller(damaged);
  assert.equal(status, 1);
  assert.match(stderr, /arrived damaged/);
  assert.ok(existsSync(join(user, ".pigmento/app/bin/node")));
}

function refuseToReplace(folder) {
  const theirs = join(work, "code");
  mkdirSync(join(theirs, "app"), { recursive: true });
  writeFileSync(join(theirs, "app/notes.txt"), "keep me");
  const taken = runInstaller(folder, { PIGMENTO_HOME: theirs });
  assert.match(taken.stderr, /code\/app is already there/);
  assert.ok(existsSync(join(theirs, "app/notes.txt")));

  const linked = runInstaller(folder, { PIGMENTO_HOME: join(work, "elsewhere") });
  assert.match(linked.stderr, /\.local\/bin\/pigmento is already there/);
}

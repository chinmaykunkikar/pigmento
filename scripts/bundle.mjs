import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const NODE = "v24.24.0";
const NODE_DOWNLOADS = `https://nodejs.org/dist/${NODE}`;
const SYSTEMS = ["darwin-arm64", "darwin-x64", "linux-arm64", "linux-x64"];

const PLAIN = ["--no-xattrs", "--no-mac-metadata"];
const OWNED_BY_NOBODY = ["--uid=0", "--gid=0", "--uname=root", "--gname=root"];

assert.equal(process.platform, "darwin", "the downloads are built on a Mac");
const [packed, folder = "bundles", ...asked] = process.argv.slice(2);
assert.ok(
  packed?.endsWith(".tgz"),
  "usage: node scripts/bundle.mjs <package.tgz> [folder] [system…]",
);
assert.ok(!folder.endsWith(".tgz"), "give one package, not two");
const systems = asked.length > 0 ? asked : SYSTEMS;
for (const system of systems) assert.ok(SYSTEMS.includes(system), `no bundle for ${system}`);

const root = resolve(import.meta.dirname, "..");
const out = resolve(folder);
const work = await mkdtemp(join(tmpdir(), "pigmento-bundle-"));
await mkdir(out, { recursive: true });

const published = await readFile(download("SHASUMS256.txt"), "utf8");
const bundles = [];
for (const system of systems) bundles.push(await bundle(system));
await writeFile(join(out, "SHA256SUMS"), `${bundles.sort().join("\n")}\n`);
await copyFile(join(root, "install.sh"), join(out, "install.sh"));
await rm(work, { recursive: true });
for (const line of bundles) process.stdout.write(`${line}\n`);

async function bundle(system) {
  const [os, cpu] = system.split("-");
  const inside = join(work, system, "pigmento");
  await mkdir(join(inside, "bin"), { recursive: true });
  await addPackages(inside, os, cpu);
  await addNode(inside, system);
  await copyFile(join(root, "scripts/launcher.sh"), join(inside, "bin/pigmento"));
  await chmod(join(inside, "bin/pigmento"), 0o755);

  const file = `pigmento-${system}.tar.gz`;
  const from = ["-C", join(work, system), "pigmento"];
  run("tar", ["-czf", join(out, file), ...PLAIN, ...OWNED_BY_NOBODY, ...from]);
  return `${hash(await readFile(join(out, file)))}  ${file}`;
}

async function addPackages(inside, os, cpu) {
  await writeFile(join(inside, "package.json"), '{ "private": true }\n');
  const system = [`--os=${os}`, `--cpu=${cpu}`, ...(os === "linux" ? ["--libc=glibc"] : [])];
  const quiet = ["--no-audit", "--no-fund", "--ignore-scripts", "--no-bin-links"];
  run("npm", ["install", "--prefix", inside, ...system, ...quiet, resolve(packed)]);
  for (const trace of ["package.json", "package-lock.json", "node_modules/.package-lock.json"]) {
    await rm(join(inside, trace));
  }
  const prebuilds = join(inside, "node_modules/better-sqlite3/prebuilds");
  const mine = `${os}-${cpu}.node`;
  const all = await readdir(prebuilds);
  assert.ok(all.includes(mine), `better-sqlite3 has nothing for ${os}-${cpu}`);
  for (const other of all.filter((name) => name !== mine)) await rm(join(prebuilds, other));
  await rm(join(inside, "node_modules/better-sqlite3/deps"), { recursive: true });
}

async function addNode(inside, system) {
  const name = `node-${NODE}-${system}`;
  const file = download(`${name}.tar.gz`);
  const sum = hash(await readFile(file));
  assert.ok(published.includes(`${sum}  ${name}.tar.gz`), `${name} is damaged`);
  run("tar", ["-xzf", file, "-C", work, `${name}/bin/node`, `${name}/LICENSE`]);
  await copyFile(join(work, name, "bin/node"), join(inside, "bin/node"));
  await chmod(join(inside, "bin/node"), 0o755);
  await copyFile(join(work, name, "LICENSE"), join(inside, "NODE_LICENSE"));
}

function download(name) {
  const file = join(work, name);
  run("curl", ["-fsSL", "--retry", "3", `${NODE_DOWNLOADS}/${name}`, "-o", file]);
  return file;
}

function hash(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function run(command, args) {
  execFileSync(command, args, { stdio: ["ignore", "ignore", "inherit"] });
}

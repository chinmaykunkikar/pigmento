import { execFileSync } from "node:child_process";
import { chmod, cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";

const root = resolve(import.meta.dirname, "..");
const pkg = createRequire(import.meta.url)("../package.json");

// Externalize every runtime dependency by name (NOT esbuild's packages:'external',
// which also externalizes the @/ alias and leaves it unresolved). Native deps
// (better-sqlite3, sharp) must stay external; only our own first-party @/… code
// gets bundled.
const external = Object.keys(pkg.dependencies ?? {});

const dist = resolve(root, "dist");
const outfile = resolve(dist, "cli.js");

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

await build({
  entryPoints: [resolve(root, "scripts/pigmento.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  external,
  alias: { "@": root },
  banner: { js: "#!/usr/bin/env node" },
  define: {
    __PIGMENTO_VERSION__: JSON.stringify(pkg.version),
    __PIGMENTO_BUNDLED__: "true",
  },
  logLevel: "info",
});

await cp(resolve(root, "lib/db/migrations"), resolve(dist, "migrations"), { recursive: true });
await chmod(outfile, 0o755);

await buildPage();

async function buildPage() {
  const next = resolve(root, "node_modules/.bin/next");
  execFileSync(next, ["build", "--webpack"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PIGMENTO_PACKAGE: "1" },
  });
  const built = resolve(root, ".next-package");
  const standalone = resolve(built, "standalone");
  const app = resolve(dist, "app");
  await cp(standalone, app, {
    recursive: true,
    filter: (path) => path !== resolve(standalone, "node_modules"),
  });
  await cp(resolve(built, "static"), resolve(app, ".next-package/static"), { recursive: true });
  await copyLinkedPackagesFlat(
    resolve(standalone, "node_modules/.pnpm"),
    resolve(app, "node_modules"),
  );
  await forgetThisFolder(app);
}

async function forgetThisFolder(app) {
  for (const entry of await readdir(app, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(js|json|html|rsc)$/.test(entry.name)) continue;
    const file = resolve(entry.parentPath, entry.name);
    const text = await readFile(file, "utf8");
    if (text.includes(root)) await writeFile(file, text.replaceAll(root, "/pigmento"));
  }
}

async function copyLinkedPackagesFlat(store, target) {
  const INSTALLED_PER_MACHINE = /^(sharp|better-sqlite3|node-addon-api|detect-libc|semver|@img)$/;
  const seen = new Map();
  for (const folder of await readdir(store)) {
    const modules = resolve(store, folder, "node_modules");
    for (const name of await packagesIn(modules)) {
      if (INSTALLED_PER_MACHINE.test(name.split("/")[0])) continue;
      const from = resolve(modules, name);
      if (seen.has(name)) throw new Error(`two versions of ${name}: ${seen.get(name)}, ${from}`);
      seen.set(name, from);
      await cp(from, resolve(target, name), { recursive: true });
      const original = resolve(root, "node_modules/.pnpm", folder, "node_modules", name);
      for (const file of await readdir(original)) {
        if (/^licen[cs]e/i.test(file))
          await cp(resolve(original, file), resolve(target, name, file));
      }
    }
  }
}

async function packagesIn(modules) {
  const entries = await readdir(modules, { withFileTypes: true }).catch(() => []);
  const names = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (!entry.name.startsWith("@")) names.push(entry.name);
    else
      for (const scoped of await packagesIn(resolve(modules, entry.name)))
        names.push(`${entry.name}/${scoped}`);
  }
  return names;
}

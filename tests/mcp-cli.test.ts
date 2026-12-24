import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderBlock, runInit, upsertBlock } from "@/lib/mcp/init";

describe("init — marker block", () => {
  it("upsertBlock is idempotent", () => {
    const once = upsertBlock("# My project\n\nStuff.\n");
    expect(upsertBlock(once)).toBe(once);
    expect(once).toContain(renderBlock());
  });

  it("upsertBlock replaces an existing block in place", () => {
    const first = upsertBlock("");
    const edited = first.replace("(pigmento)", "(pigmento) EDITED");
    expect(upsertBlock(edited)).toBe(first);
  });

  it("upsertBlock replaces the block an older version wrote", () => {
    const old =
      "# Repo\n\n<!-- pigmento:start -->\n- list_drift\n- get_palette\n<!-- pigmento:end -->\n\nAfter.\n";
    expect(upsertBlock(old)).toBe(`# Repo\n\n${renderBlock()}\n\nAfter.\n`);
  });

  it("runInit creates AGENTS.md when neither exists, byte-identical on re-run", () => {
    const dir = mkdtempSync(join(tmpdir(), "pika-init-"));
    try {
      const r1 = runInit(dir);
      expect(r1.written).toHaveLength(1);
      const first = readFileSync(join(dir, "AGENTS.md"), "utf8");
      runInit(dir);
      expect(readFileSync(join(dir, "AGENTS.md"), "utf8")).toBe(first);
      expect(first).toContain("pigmento:start");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

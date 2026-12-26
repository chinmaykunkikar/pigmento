import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConfigSchema } from "@/lib/config/schema";
import type { Source } from "@/lib/db/schema";
import { runIndexer } from "@/lib/indexer/run";
import { findColour } from "@/lib/mcp/colours";
import { createTestDb, seedSource, type TestDb } from "./helpers/test-db";

const FILES = {
  "tokens.css": `@theme {
  --color-line: #e6e6e6;
  --color-text-strong: #1e2023;
  --color-ink: #1e2023;
  --color-veil: rgb(0 0 0 / 50%);
  --color-black: #000000;
  --color-spare: #ffcc00;
  --shadow-soft: rgb(0 0 0 / 30%);
}
.dark { --color-line: #333333; }
`,
  "vars.scss": "$danger: #b00020;\n",
  "alert.scss": '@use "vars";\n.a { color: vars.$danger }\n',
  "error.scss": '@use "vars";\n.b { color: vars.$danger }\n',
  "card.tsx": `export const Card = () => (
  <div className="border-line bg-veil text-text-strong">
    <b className="bg-text-strong text-black" />
  </div>
);
`,
  "row.tsx": `export const Row = () => (
  <hr className="border-line rounded-sm" />
);
export const Tag = () => <i className="text-text-strong bg-text-strong" />;
export const Bar = () => <i className="bg-text-strong bg-ink" />;
`,
  "old.css":
    ".x { border-color: #e7e7e7; box-shadow: 0 0 2px var(--shadow-soft) }\n.y { color: #00c2a8 }\n.z { color: #00c2a8 }\n",
};

describe("find_colour", () => {
  let t: TestDb;
  let dir: string;
  let source: Source;

  beforeAll(async () => {
    t = createTestDb();
    dir = mkdtempSync(join(tmpdir(), "pika-mcp-colour-"));
    for (const [path, content] of Object.entries(FILES)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), content);
    }
    source = seedSource(t.db, dir);
    const config = ConfigSchema.parse({ codeRoots: [] });
    await runIndexer({ db: t.db, source, config, full: true, progressWrite: () => {} });
  });

  afterAll(() => {
    t.cleanup();
    rmSync(dir, { recursive: true, force: true });
  });

  const ask = (colour: string, job?: "text" | "background" | "border" | "icon") => {
    const found = findColour(t.db, source, { colour, job });
    if (!found.ok) throw new Error(found.message);
    return found;
  };

  it("gives the name to write, where it is defined and a line that uses it", () => {
    const found = ask("border: 1px solid #e7e7e7;", "border");
    expect(found).toMatchObject({ verdict: "use-token", writeAs: "var(--color-line)" });
    expect(found.names).toEqual([
      {
        job: "border",
        name: "--color-line",
        writeAs: "var(--color-line)",
        uses: 2,
        inDark: "#333333",
        definedIn: "tokens.css:2",
        like: { at: "row.tsx:2", code: '<hr className="border-line rounded-sm" />' },
      },
    ]);
  });

  it("never offers a name that says it is for something else", () => {
    expect(ask("#1e2023", "text").writeAs).toBe("var(--color-text-strong)");
    expect(ask("#1e2023", "background").writeAs).toBe("var(--color-ink)");
  });

  it("holds back when no name is used for that job, or nothing uses the name", () => {
    expect(ask("#e6e6e6", "text")).toMatchObject({ verdict: "have", writeAs: null });
    expect(ask("#e6e6e6", "text").say).toContain("No name for this colour is used for text yet.");
    expect(ask("#ffcc00")).toMatchObject({ verdict: "have", writeAs: null });
    expect(ask("#ffcc00").names[0]?.name).toBe("--color-spare");
  });

  it("matches a see-through colour with a name at the same opacity", () => {
    expect(ask("rgba(0, 0, 0, 0.5)", "background").writeAs).toBe("var(--color-veil)");
    const other = ask("rgb(0 0 0 / 20%)", "text");
    expect(other.writeAs).toBeNull();
    expect(other.names[0]?.name).toBe("--color-black");
    expect(other.say).toContain("The name alone would lose your opacity.");
  });

  it("says where a Sass name works", () => {
    const found = ask("#b00020", "text");
    expect(found.writeAs).toBe("$danger");
    expect(found.say).toContain("works only in files that load it");
    expect(found.names[0]?.like?.code).toBe(".a { color: vars.$danger }");
  });

  it("gives the value in use when it has no name, and the closest ones when it is new", () => {
    expect(ask("#00c2a9")).toMatchObject({
      verdict: "near",
      writeAs: "#00c2a8",
      typedIn: ["old.css:2", "old.css:3"],
    });
    const added = ask("#7a1fa2");
    expect(added).toMatchObject({ verdict: "new", writeAs: null, names: [] });
    expect(added.closest).toHaveLength(5);
  });

  it("offers a see-through name only for its own job, and answers for one plain colour", () => {
    expect(ask("rgb(0 0 0 / 30%)", "text").writeAs).toBeNull();
    for (const colour of ["transparent", "color-mix(in srgb, #000 10%, white)", "#fff #000"]) {
      expect(findColour(t.db, source, { colour })).toMatchObject({ code: "invalid_input" });
    }
  });

  it("refuses what is not a colour, and a project whose colours were not read", () => {
    expect(findColour(t.db, source, { colour: "--color-line" })).toMatchObject({
      ok: false,
      code: "invalid_input",
    });
    const unread = seedSource(t.db, join(dir, "elsewhere"));
    expect(findColour(t.db, unread, { colour: "#fff" })).toMatchObject({ code: "not_indexed" });
  });
});

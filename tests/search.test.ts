import { describe, expect, it } from "vitest";
import type { StockImage } from "@/lib/db/queries/stock";
import type { Near, PictureMatch } from "@/lib/match/find";
import { mergeCopies, reviewUnused } from "@/lib/plan/build";
import { generatePrompt } from "@/lib/plan/prompt";
import { planAction, planFormatVersion } from "@/lib/plan/schema";
import {
  buildStock,
  buildStocks,
  type Meaning,
  sameMeaning,
  searchNames,
} from "@/lib/search/stock";
import { type Context, copiesOf, layOut, MANY } from "@/lib/search/views";
import { maybeText, usesText } from "@/lib/search/wording";

let nextId = 1;
function image(path: string, more: Partial<StockImage> = {}): StockImage {
  const id = nextId++;
  const rest = {
    size: 10,
    width: 24,
    height: 24,
    uses: 1,
    maybe: 0,
    pale: false,
    across: id,
    down: 0,
  };
  const kind = "icon" as const;
  return { id, path, kind, hash: `hash-${id}`, ...rest, ...more };
}

function contextOf(images: StockImage[], meanings: Meaning[] = []): Context {
  return { stocks: buildStocks(images), meanings, columns: 8, project: "repo" };
}

const names = (items: { name: string }[]) => items.map((i) => i.name);

describe("searching by name", () => {
  const { items } = buildStock([
    image("icons/arrow-left-circle.svg"),
    image("icons/arrow-left.svg"),
    image("icons/left-arrow-big.svg"),
    image("icons/सेटिंग्स.svg"),
    image("icons/Überprüfung.svg"),
    image("icons/shoppingCart.svg"),
  ]);

  it("puts the closest name first", () => {
    expect(names(searchNames("arrow left", items))).toEqual([
      "arrow-left.svg",
      "arrow-left-circle.svg",
      "left-arrow-big.svg",
    ]);
  });

  it("finds a name from a path, a part of a word, any script, and without its accents", () => {
    expect(names(searchNames("src/icons/arrow-left.svg", items))[0]).toBe("arrow-left.svg");
    expect(names(searchNames("cart", items))).toEqual(["shoppingCart.svg"]);
    expect(names(searchNames("सेटिंग्स", items))).toEqual(["सेटिंग्स.svg"]);
    expect(names(searchNames("uberprufung", items))).toEqual(["Überprüfung.svg"]);
  });

  it("finds a file by another word for the same thing", () => {
    const { items: bins } = buildStock([image("trash.svg"), image("cloud.svg")]);
    const meanings: Meaning[] = [[["trash"], ["garbage", "bin", "delete"]]];
    expect(names(sameMeaning("bin", bins, meanings))).toEqual(["trash.svg"]);
  });
});

describe("laying out a view", () => {
  it("shows a file once even when it belongs to two groups", () => {
    const context = contextOf([
      image("a/gear.svg", { hash: "same" }),
      image("b/gear.svg", { hash: "same" }),
      image("b/gear-outline.svg"),
    ]);
    const [item] = context.stocks.icon.items;
    if (!item) throw new Error("expected an item");
    const laid = layOut({ type: "pick", item, near: [] }, "icon", context);
    expect(laid.groups?.map((g) => [g.title, g.items.map((i) => i.path)])).toEqual([
      ["Exact copies", ["b/gear.svg"]],
      ["Other sizes and styles", ["b/gear-outline.svg"]],
    ]);
  });

  it("says how many it left out when there are too many copies", () => {
    const context = contextOf(
      Array.from({ length: 300 }, (_, i) => image(`app-${i}/index.svg`, { hash: "same" })),
    );
    const [item] = context.stocks.icon.items;
    if (!item) throw new Error("expected an item");
    const laid = layOut({ type: "pick", item, near: [] }, "icon", context);
    expect(laid.groups).toHaveLength(1);
    expect(laid.groups?.[0]).toMatchObject({ total: 299, count: `${MANY} of 299` });
  });

  it("keeps a long list on the grid instead of opening tiles", () => {
    const context = contextOf(Array.from({ length: MANY + 1 }, (_, i) => image(`arrow-${i}.svg`)));
    const laid = layOut({ type: "search", text: "arrow" }, "icon", context);
    expect(laid.groups).toBeNull();
    expect(laid.keep?.size).toBe(MANY + 1);
  });

  it("leads with the matched file, or offers the nearest shapes when nothing matched", () => {
    const context = contextOf([image("home.svg"), image("cloud.svg")]);
    const [home, cloud] = context.stocks.icon.items;
    if (!home || !cloud) throw new Error("expected two items");
    const match: PictureMatch = {
      of: "icon",
      kind: "near",
      lead: home.id,
      idea: null,
      recoloured: false,
      near: [
        [home.id, 0.08],
        [cloud.id, 0.5],
      ],
      named: [],
      related: [],
      pale: false,
      width: 24,
      height: 24,
    };
    const picture = { url: "blob:x", name: null };
    const found = layOut({ type: "check", check: { picture, match } }, "icon", context);
    expect(found.first).toBe(home);
    expect(found.groups?.[0]).toMatchObject({ title: "In repo", items: [home] });

    const unsure = { picture, match: { ...match, kind: "none" as const, lead: null } };
    const missed = layOut({ type: "check", check: unsure }, "icon", context);
    expect(missed.first).toBeNull();
    expect(missed.groups?.[0]).toMatchObject({ title: "Nearest shapes", items: [home, cloud] });
  });
});

describe("icons and pictures", () => {
  const context = contextOf([
    image("hero.svg"),
    image("hero.png", { kind: "picture" }),
    image("hero-mobile.png", { kind: "picture" }),
  ]);
  const [hero, mobile] = context.stocks.picture.items;

  it("searches one kind and says how many the other has", () => {
    const laid = layOut({ type: "search", text: "hero" }, "icon", context);
    expect(laid.groups?.flatMap((g) => names(g.items))).toEqual(["hero.svg"]);
    expect(laid.found).toEqual({ icon: 1, picture: 2 });
  });

  it("keeps a picture's look-alikes and names among pictures", () => {
    if (!hero || !mobile) throw new Error("expected two pictures");
    const view = { type: "pick" as const, item: hero, near: [[mobile.id, 0.2]] as Near };
    const laid = layOut(view, "picture", context);
    expect(laid.groups?.map((g) => [g.title, names(g.items)])).toEqual([
      ["Look-alikes", ["hero-mobile.png"]],
    ]);
  });
});

describe("uses", () => {
  it("keeps an image that might be used out of the unreferenced ones", () => {
    const { unused } = buildStock([
      image("used.svg"),
      image("maybe.svg", { uses: 0, maybe: 2 }),
      image("quiet.svg", { uses: 0 }),
    ]);
    expect(names(unused)).toEqual(["quiet.svg"]);
  });

  it("says how sure it is", () => {
    expect(usesText({ uses: 1200, maybe: 4 })).toBe("1,200 uses");
    expect(usesText({ uses: 0, maybe: 4 })).toBe("might be used");
    expect(usesText({ uses: 0, maybe: 0 })).toBe("no reference found");
    expect(maybeText({ uses: 0, maybe: 1 })).toBe("Might be used in 1 place");
    expect(maybeText({ uses: 3, maybe: 2 })).toBe("Might be used in 2 more places");
    expect(maybeText({ uses: 3, maybe: 50 })).toBe("Might be used in 50+ more places");
  });
});

describe("cleanup plan", () => {
  const { items } = buildStock([
    image("a/old.svg", { hash: "same", uses: 0 }),
    image("b/home.svg", { hash: "same", uses: 3 }),
  ]);

  it("keeps the copy the code uses most, whichever copy is open", () => {
    const action = mergeCopies([...items].reverse());
    expect(planAction.safeParse(action).success).toBe(true);
    expect(mergeCopies(items)).toMatchObject({ id: action.id, keep: { relPath: "b/home.svg" } });
    const prompt = generatePrompt({
      version: planFormatVersion,
      id: "plan-1",
      name: "Cleanup",
      sourceId: 1,
      sourceLabel: "repo",
      createdAt: 1,
      updatedAt: 1,
      actions: [action],
    });
    expect(prompt).toContain("Keep: `b/home.svg`");
    expect(prompt).toContain("Drop: `a/old.svg`");
  });

  it("tells the agent about lines that might mean a dropped file", () => {
    const { items: copies } = buildStock([
      image("a/home.svg", { hash: "same", uses: 2 }),
      image("b/home.svg", { hash: "same", uses: 1, maybe: 3 }),
    ]);
    const at = { createdAt: 1, updatedAt: 1, sourceId: 1, sourceLabel: "repo" };
    const actions = [mergeCopies(copies)];
    expect(
      generatePrompt({ version: planFormatVersion, id: "plan-2", name: "Cleanup", actions, ...at }),
    ).toContain(
      "Drop: `b/home.svg` (1 reference to rewrite; check 3 more that name this file but could mean another one)",
    );
  });

  it("never plans to merge a file into itself, even after the list was loaded again", () => {
    const images = [image("only.svg")];
    const [open] = buildStock(images).items;
    const reloaded = buildStock(images);
    if (!open) throw new Error("expected an item");
    expect(copiesOf(open, reloaded)).toEqual([]);
    expect(() => mergeCopies([open, ...reloaded.items])).toThrow();
  });

  it("asks for a review of a file nothing mentions", () => {
    const [unused] = items;
    if (!unused) throw new Error("expected an item");
    expect(planAction.safeParse(reviewUnused(unused)).success).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { nameLike, suggestPlace } from "@/lib/match/place";
import { type Evidence, learnWays } from "@/lib/match/ways";

const line = (image: string, written: string, code = "src/pages/home.vue"): Evidence => ({
  image,
  code,
  written,
});

const WAYS: [style: string, image: string, written: string, other: string, expected: string][] = [
  [
    "~assets/",
    "src/assets/icons/a.svg",
    "~assets/icons/a.svg",
    "src/assets/b.svg",
    "~assets/b.svg",
  ],
  ["@/", "src/assets/icons/a.svg", "@/assets/icons/a.svg", "src/ui/b.svg", "@/ui/b.svg"],
  ["~/", "assets/icons/a.svg", "~/assets/icons/a.svg", "assets/b.svg", "~/assets/b.svg"],
  ["the site's root", "public/a.svg", "/a.svg", "public/img/b.svg", "/img/b.svg"],
  ["the top folder", "a.svg", "@/a.svg", "icons/b.svg", "@/icons/b.svg"],
  ["a folder's name", "src/images/a.svg", "@images/a.svg", "src/images/x/b.svg", "@images/x/b.svg"],
  [
    "a package",
    "packages/ui/icons/a.svg",
    "@shop/ui/icons/a.svg",
    "packages/ui/b.svg",
    "@shop/ui/b.svg",
  ],
];

describe("the way a project writes a path", () => {
  it.each(WAYS)("follows %s", (_, image, written, other, expected) => {
    const spell = learnWays([line(image, written)]);
    expect(spell(image)).toBe(written);
    expect(spell(other)).toBe(expected);
  });

  it("gives nothing where the code uses relative paths", () => {
    const spell = learnWays([
      line("src/pages/a.svg", "./a.svg"),
      line("src/icons/b.svg", "../icons/b.svg"),
      line("src/pages/icons/c.svg", "icons/c.svg", "src/pages/home.css"),
      line("nodes/box/d.svg", "file:d.svg", "nodes/box/box.ts"),
      line("web/e.svg", "url:../e.svg", "web/app/main.tsx"),
    ]);
    for (const path of ["src/pages/a.svg", "src/icons/new.svg", "nodes/box/d.svg", "web/e.svg"]) {
      expect(spell(path)).toBeNull();
    }
  });

  it("prefers the way used closest to the image, then the most common one", () => {
    const spell = learnWays([
      line("web/public/a.svg", "/a.svg"),
      line("src/assets/a.svg", "~assets/a.svg"),
      line("src/assets/b.svg", "~assets/b.svg"),
      line("src/assets/c.svg", "@/assets/c.svg"),
    ]);
    expect(spell("web/public/new.svg")).toBe("/new.svg");
    expect(spell("src/assets/new.svg")).toBe("~assets/new.svg");
    expect(spell("src/assets/c.svg")).toBe("@/assets/c.svg");
    expect(spell("docs/new.svg")).toBeNull();
  });

  it("counts a file full of relative paths once, and prefers a way that works anywhere", () => {
    const flags = ["a", "b", "c"].map((name) =>
      line(`public/flags/${name}.svg`, `./${name}.svg`, "public/flags/index.html"),
    );
    const spell = learnWays([...flags, line("public/logo.svg", "/logo.svg")]);
    expect(spell("public/images/new.svg")).toBe("/images/new.svg");
    expect(spell("public/flags/d.svg")).toBeNull();
  });

  it("encodes what would break an address, and nothing else", () => {
    const spell = learnWays([
      line("public/icons/a.svg", "/icons/a.svg"),
      line("src/art/a.svg", "@/art/a.svg"),
    ]);
    expect(spell("public/icons/c# 100%@2x.svg")).toBe("/icons/c%23%20100%25@2x.svg");
    expect(spell("src/art/c# 1.svg")).toBe("@/art/c# 1.svg");
  });

  it("does not learn from tests, data files or one odd line", () => {
    const image = "nodes/grok/logo.svg";
    const spell = learnWays([
      line(image, "/logo.svg", "src/chat.ts"),
      line(image, "@/grok/logo.svg", "src/chat.test.ts"),
      line(image, "icons/grok/logo.svg", "src/nodes.json"),
    ]);
    expect(spell(image)).toBeNull();
  });

  it("never offers a bare file name", () => {
    const spell = learnWays([line("public/shots/a.png", "shots/a.png")]);
    expect(spell("public/shots/b.png")).toBe("shots/b.png");
    expect(spell("public/logo.png")).toBeNull();
  });
});

describe("a place for a new file", () => {
  const icons = ["arrow_left", "arrow_right", "log_out", "bell"].map((n) => `src/icons/${n}.svg`);
  const spread = ["a/x.svg", "b/x.svg", "c/x.svg", "d/x.svg"];
  const given = { name: "Mountain Range (1).svg", idea: null, coloured: false };

  it("uses the folder most of the nearest files share, and its naming", () => {
    expect(suggestPlace(given, [...icons, "a/x.svg"], icons)).toEqual({
      path: "src/icons/mountain_range.svg",
      named: true,
      agree: 4,
      of: 5,
      type: "SVG",
      coloured: false,
    });
  });

  it("stays silent when the nearest files don't agree, or are another type", () => {
    expect(suggestPlace(given, [...icons.slice(0, 3), ...spread], icons)).toBeNull();
    expect(suggestPlace(given, icons.slice(0, 2), icons)).toBeNull();
    expect(suggestPlace({ ...given, name: "photo.png" }, icons, icons)).toBeNull();
    const tests = icons.map((path) => `tests/${path}`);
    expect(suggestPlace(given, tests, tests)).toBeNull();
  });

  it("names a pasted picture after what it looks like, or gives only the folder", () => {
    const pathFor = (name: string, idea: string | null) =>
      suggestPlace({ name, idea, coloured: false }, icons, icons)?.path;
    expect(pathFor(".svg", "shopping cart")).toBe("src/icons/shopping_cart.svg");
    expect(pathFor(".svg", null)).toBe("src/icons/");
    expect(pathFor("Bell.svg", null)).toBe("src/icons/");
  });

  const NAMES: [given: string, neighbours: string[], expected: string | null][] = [
    ["bell_24dp_E3E3E3_FILL0_wght400_GRAD0_opsz24", ["a", "b"], "bell"],
    ["arrowLeft", ["log-out", "log-in", "sign-up"], "arrow-left"],
    ["arrow-left", ["LogOut", "LogIn", "Home"], "ArrowLeft"],
    ["bell", ["icon-home", "icon-user", "icon-cart"], "icon-bell"],
    ["apple-touch-icon", ["one_two", "three-four", "fiveSix"], "apple-touch-icon"],
    ["logo@2x", ["a", "b", "c"], "logo@2x"],
    ["content_copy_24dp_E3E3E3_FILL0_wght400_GRAD0_opsz24", ["a", "b"], "content_copy"],
    ["Bell copy 2", ["home", "user", "cart"], "bell"],
    ["Mountain", ["home", "user", "cart"], "mountain"],
    ["Mountain Range@2x", ["log-out", "log-in", "sign-up"], "mountain-range@2x"],
    ["wave", ["home", "user", "cart", "arrow-left", "arrow-right", "arrow-up"], "wave"],
    ["mdi:bell", ["a", "b"], "mdi-bell"],
    ["../../etc/bell", ["a", "b"], "etc-bell"],
    ["Чайник красный", ["log-out", "log-in", "sign-up"], "чайник-красный"],
    ["Rectangle 12", ["a", "b"], null],
    ["Property 1=Default, State=Hover", ["a", "b"], null],
    ["3f2a9b1c-77de-4c1a-9b1e-aa10bb20cc30", ["a", "b"], null],
    ["Group 123", ["a", "b"], null],
    ["Screenshot 2026-12-26 at 10.11.12", ["a", "b"], null],
  ];
  it.each(NAMES)("turns %s into the folder's style", (name, neighbours, expected) => {
    expect(nameLike(name, neighbours)).toBe(expected);
  });
});

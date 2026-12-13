// Run with: npm test. Reads the real compendium text and proves the content layer: parsing, activation, links.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { BlockParser } from "../src/book/BlockParser";
import { BookLibrary } from "../src/book/BookLibrary";
import { InlineParser } from "../src/book/InlineParser";
import { Roman } from "../src/book/Roman";
import { SECTIONS } from "../src/book/types";

const dir = join(import.meta.dirname, "../src/content/compendium");
const parts: Record<string, string> = {};
for (const f of readdirSync(dir).filter((f) => f.endsWith(".txt"))) parts[f] = readFileSync(join(dir, f), "utf8");

let passed = 0;
const test = (name: string, fn: () => void) => {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`FAIL ${name}`);
    throw e;
  }
};

const lib = BookLibrary.build(parts);

test("roman numerals round trip", () => {
  for (let i = 1; i <= 39; i++) assert.equal(Roman.toInt(Roman.fromInt(i)), i);
  assert.equal(Roman.toInt("VIII"), 8);
  assert.equal(Roman.toInt("IX"), 9);
});

test("the book has ten chapters and 118 theories, each with a game", () => {
  assert.equal(lib.chapters.length, 10);
  assert.equal(lib.theories.length, 118);
  assert.equal(new Set(lib.theories.map((t) => t.slug)).size, 118);
  assert.equal(new Set(lib.theories.map((t) => t.ref)).size, 118);
  lib.theories.forEach((t, i) => assert.equal(t.number, i + 1));
  for (const t of lib.theories) {
    assert.ok(t.playHref.startsWith("/g/"), t.slug);
    assert.equal(lib.forGame(t.gameSlug), t);
  }
});

test("chapter sizes match the compendium (chapter I has 12 entries)", () => {
  assert.equal(lib.chapter("map")!.total, 12);
  assert.equal(lib.chapters.reduce((n, c) => n + c.total, 0), 118);
});

test("the shipped text parses without warnings", () => {
  assert.deepEqual(lib.warnings, []);
});

test("entries I.1 to I.5 are ready and land on the right theories", () => {
  const want = ["what-is-a-game", "rationality-common-knowledge", "expected-utility", "normal-vs-extensive", "zero-sum"];
  want.forEach((slug, i) => {
    const t = lib.theory(slug)!;
    assert.ok(t.ready, slug);
    assert.equal(t.ref, `I.${i + 1}`);
    assert.equal(lib.ref("I", i + 1), t);
  });
  assert.equal(lib.readyCount, 44);
  assert.ok(lib.theory("positive-sum")!.ready);
  assert.equal(lib.ref("VIII", 10)!.slug.length > 0, true);
  const waiting = lib.theories.filter((x) => !x.ready);
  assert.equal(waiting.length, 118 - 44);
  assert.equal(waiting[0]!.state, "soon");
  assert.equal(waiting[0]!.content, null);
});

test("every ready theory has all nine parts filled", () => {
  for (const t of lib.theories.filter((x) => x.ready)) {
    const c = t.content!;
    assert.ok(c.definition.length > 30, t.slug + " definition");
    for (const key of ["explanation", "problem", "history", "limitations", "relationships"] as const) assert.ok(c[key].length > 0, `${t.slug} ${key}`);
    assert.ok(c.mathematics.blocks.length > 0, t.slug + " math");
    assert.ok(c.mathematics.worked, t.slug + " worked example");
    assert.equal(c.examples.length, 3, t.slug + " examples");
    assert.ok(c.sources.length >= 3, t.slug + " sources");
    assert.ok(["ESTABLISHED", "EMERGING", "PROPOSED"].includes(c.status), t.slug + " status");
    assert.ok(t.minutes >= 3, `${t.slug} reading time ${t.minutes}`);
  }
  assert.equal(SECTIONS.length, 9);
});

test("aliases come from the header", () => {
  assert.deepEqual(lib.theory("what-is-a-game")!.aliases, ["game", "strategic interaction", "game of strategy"]);
  assert.ok(lib.theory("rationality-common-knowledge")!.aliases.includes("CKR"));
});

test("sources: numbering, kinds, addresses", () => {
  const s = lib.theory("what-is-a-game")!.content!.sources;
  assert.equal(s.length, 11);
  s.forEach((x, i) => assert.equal(x.n, i + 1));
  assert.equal(s[0]!.kind, "PRIMARY");
  assert.equal(s[1]!.kind, "SECONDARY");
  assert.ok(s[0]!.urls[0]!.startsWith("https://press.princeton.edu"));
  assert.ok(!s[0]!.text.includes("http"));
  // source 7 carries two addresses and two labels in the print; the last label wins
  assert.equal(s[6]!.urls.length, 2);
  const z = lib.theory("zero-sum")!.content!.sources;
  assert.equal(z.length, 18);
  assert.equal(z[16]!.qualifier, "partisan source");
  assert.ok(z[3]!.urls[0]!.includes("PALACIOS%20HUERTA.pdf"), z[3]!.urls[0]);
});

test("examples carry their evidence label and fields", () => {
  const ex = lib.theory("what-is-a-game")!.content!.examples;
  assert.deepEqual(ex.map((e) => e.evidence), ["DOCUMENTED", "ILLUSTRATIVE", "ILLUSTRATIVE"]);
  assert.equal(ex[0]!.domain, "Everyday life/classroom");
  assert.ok(ex[0]!.fields.some((f) => f.label === "Where taught"));
  assert.ok(ex[1]!.fields.some((f) => f.label === "How the theory explains it"));
  assert.ok(ex[1]!.note.includes("textbook model"));
});

test("worked examples split from the theory and keep their tables", () => {
  const w = lib.theory("what-is-a-game")!.content!.mathematics;
  assert.ok(w.worked!.tag!.startsWith("ILLUSTRATIVE"));
  assert.ok(w.worked!.blocks.some((b) => b.kind === "table" || b.kind === "formula"));
  const nf = lib.theory("normal-vs-extensive")!.content!.mathematics.worked!;
  const tables = nf.blocks.filter((b) => b.kind === "table");
  assert.ok(tables.length >= 1);
  const t = tables[0]! as Extract<(typeof nf.blocks)[number], { kind: "table" }>;
  assert.deepEqual(t.head, ["", "Fight", "Acquiesce"]);
  assert.equal(t.rows.length, 2);
  assert.deepEqual(t.rows[0], ["In", "(0, 0)", "(2, 1)"]);
});

test("the symbols block becomes a two column table", () => {
  const m = lib.theory("what-is-a-game")!.content!.mathematics.blocks;
  const sym = m.find((b) => b.kind === "table");
  assert.ok(sym, "symbols table");
});

test("relationships become labelled fields with references", () => {
  const rel = lib.theory("what-is-a-game")!.content!.relationships;
  const f = rel.filter((b) => b.kind === "field");
  assert.ok(f.length >= 3);
  assert.equal((f[0] as { label: string }).label, "Generalises");
});

test("related theories resolve to real pages, never empty", () => {
  for (const t of lib.theories) {
    const r = lib.related(t);
    assert.ok(r.length >= 1, t.slug);
    for (const x of r) assert.ok(lib.theory(x.theory.slug), x.theory.slug);
  }
  const rel = lib.related(lib.theory("what-is-a-game")!).map((r) => r.theory.slug);
  assert.ok(rel.includes("expected-utility"));
  assert.ok(rel.includes("normal-vs-extensive"));
});

test("every printed [I.n] reference points at a theory that exists", () => {
  for (const t of lib.theories.filter((x) => x.ready)) {
    for (const b of [...t.content!.explanation, ...t.content!.relationships, ...t.content!.mathematics.blocks]) {
      const text = b.kind === "p" || b.kind === "field" ? b.text : "";
      for (const r of InlineParser.refs(text)) assert.ok(lib.ref(r.numeral, r.index), `${t.slug} -> [${r.numeral}.${r.index}]`);
    }
  }
});

test("chapter introduction is read and attached", () => {
  const intro = lib.chapter("map")!.intro!;
  assert.equal(intro.numeral, "I");
  assert.equal(intro.entryCount, 12);
  assert.ok(intro.blocks.length >= 2);
  assert.ok(BlockParser.plain(intro.blocks).includes("Before any game can be solved"));
});

test("inline: parenthetical sources become marks, bare ones keep the word", () => {
  const a = InlineParser.parse("A cited claim (source 5, SECONDARY). Another (sources 7, 8) and more.");
  assert.deepEqual(a.filter((t) => t.t === "mark").map((t) => (t as { ids: number[] }).ids), [[5], [7, 8]]);
  const b = InlineParser.parse("as quoted in source 4 and in the slides in sources 5 and 11");
  const src = b.filter((t) => t.t === "src") as { ids: number[]; joiners: string[] }[];
  assert.deepEqual(src.map((s) => s.ids), [[4], [5, 11]]);
  assert.deepEqual(src[1]!.joiners, ["and"]);
  const c = InlineParser.parse("(source 9; also the chapter at source 8)");
  assert.deepEqual((c.find((t) => t.t === "src") as { ids: number[] }).ids, [9, 8]);
});

test("inline: cross references, chapters, subscripts, symbols", () => {
  const t = InlineParser.parse("see [I.3] and Chapter II: u_i(s) with x_1..x_n, 5.477^2, a >= b -> c");
  assert.ok(t.some((x) => x.t === "xref" && x.index === 3));
  assert.ok(t.some((x) => x.t === "chap" && x.numeral === "II"));
  assert.ok(t.some((x) => x.t === "sub" && x.base === "u" && x.sub === "i"));
  assert.ok(t.some((x) => x.t === "sup" && x.sup === "2"));
  const plain = t.filter((x) => x.t === "text").map((x) => (x as { v: string }).v).join("");
  assert.ok(plain.includes("≥") && plain.includes("→"));
  assert.equal(InlineParser.parse("Chapter I of the book").find((x) => x.t === "chap")!.t, "chap");
  assert.equal((InlineParser.parse("Chapter VIII").find((x) => x.t === "chap") as { numeral: string }).numeral, "VIII");
});

test("every source number cited in the text exists in the list", () => {
  for (const t of lib.theories.filter((x) => x.ready)) {
    const c = t.content!;
    const max = c.sources.length;
    const blocks = [...c.explanation, ...c.problem, ...c.history, ...c.mathematics.blocks, ...(c.mathematics.worked?.blocks ?? []), ...c.relationships, ...c.limitations];
    for (const b of blocks) {
      const text = BlockParser.plain([b]);
      for (const id of InlineParser.sourceIds(text)) assert.ok(id >= 1 && id <= max, `${t.slug}: source ${id} of ${max}`);
    }
  }
});

test("a new part activates its theories without touching code", () => {
  const sample = readFileSync(join(dir, Object.keys(parts)[0]!), "utf8");
  // Rename the first entry's header to the sixth theory and add it as a second part.
  const six = sample
    .split(/\n={80}\n/)
    .find((b) => b.startsWith("[I.1]"))!
    .replace("[I.1] WHAT IS A GAME? (game; strategic interaction; game of strategy)", "[VII.3] ELLSBERG PARADOX (ambiguity aversion)");
  const lib2 = BookLibrary.build({ ...parts, "part-02.txt": `\n${"=".repeat(80)}\n${six}\n${"=".repeat(80)}\n` });
  assert.equal(lib2.readyCount, 45);
  assert.ok(lib2.theory("ellsberg-ambiguity")!.ready);
  assert.deepEqual(lib2.warnings, []);
  assert.ok(lib2.related(lib2.theory("ellsberg-ambiguity")!).length >= 1);
});

test("an unknown entry is reported, never thrown", () => {
  const bad = BookLibrary.build({ "x.txt": `\n${"=".repeat(80)}\n[I.99] NOT A THEORY (x)\nStatus: ESTABLISHED\n${"-".repeat(80)}\n1. ONE-SENTENCE DEFINITION\nSomething.\n${"=".repeat(80)}\n` });
  assert.ok(bad.warnings.some((w) => w.includes("matches no theory")));
  assert.equal(bad.readyCount, 0);
});

test("no file in the repo links to the old landing page", () => {
  const walk = (d: string): string[] =>
    readdirSync(d).flatMap((f) => {
      const p = join(d, f);
      if (f === "node_modules" || f === "dist" || f === ".git") return [];
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
  const root = join(import.meta.dirname, "..");
  const bad = [...walk(join(root, "src")), join(root, "index.html")]
    .filter((p) => /\.(ts|tsx|html|css)$/.test(p))
    .filter((p) => /hassanireza\.github\.io/i.test(readFileSync(p, "utf8")));
  assert.deepEqual(bad.map((p) => p.replace(root, "")), []);
});

console.log(`book tests: ${passed} passed`);

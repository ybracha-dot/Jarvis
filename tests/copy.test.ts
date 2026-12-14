import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { aiTells } from "@/lib/plain-writing";

describe("the wording check", () => {
  it("points at machine-sounding phrases and leaves ordinary sentences alone", () => {
    const bad = "I hope this email finds you well. It is important to note that we leverage a seamless, rich tapestry of options — not just fast, but also reliable — and I'd be happy to help.";
    const phrases = aiTells(bad).map((t) => t.phrase.toLowerCase()); for (const p of ["i hope this email finds you well", "it is important to note", "leverage", "seamless", "tapestry", "i'd be happy to"]) expect(phrases.some((x) => x.includes(p))).toBe(true);
    expect(aiTells("Thanks for confirming Wednesday. I'll send the budget by Friday and bring the printed outline.")).toEqual([]);
    expect(aiTells("Hi Dana, one question about the room: is it free at 4?")).toEqual([]);
  });
});

/** Jarvis's own screen text follows the same rule: it should not sound machine-written either. Only text a person reads is scanned. */
describe("the words Jarvis shows you", () => {
  const files: string[] = []; const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.tsx$/.test(e.name)) files.push(p); } };
  walk("src/components"); walk("src/app");
  it("has no stock AI phrases in the screens", () => {
    const hits: string[] = [];
    for (const f of files) for (const [i, line] of fs.readFileSync(f, "utf8").split("\n").entries()) {
      const text = [...line.matchAll(/>([^<>{}]{12,})</g)].map((m) => m[1]).concat([...line.matchAll(/"([^"\n]{20,})"/g)].map((m) => m[1])).join(" \n ");
      for (const t of aiTells(text)) if (!/em dashes in/.test(t.why)) hits.push(`${f}:${i + 1} “${t.phrase}” (${t.why})`);
    }
    expect(hits).toEqual([]);
  });
});

// A wording check, not a rewriter. It points at phrases that read as machine-written (after Wikipedia's "Signs of AI writing") so YOU can change them.
// It never edits your text and it does not claim to beat AI detectors: it is an editor's checklist. Pure and deterministic, so the browser and the tests share it.
export interface Tell { phrase: string; index: number; why: string; hint: string }

const PHRASES: { re: RegExp; why: string; hint: string }[] = [
  { re: /\bI hope this (?:email|message|note) finds you well\b/i, why: "stock opening", hint: "Start with the point." },
  { re: /\bit(?:'s| is) (?:important|worth|crucial|essential) to (?:note|mention|remember|understand)\b/i, why: "filler lead-in", hint: "Say the thing." },
  { re: /\bin (?:conclusion|summary)\b/i, why: "announces the ending", hint: "Just end." },
  { re: /\b(?:delve|delves|delving)\b/i, why: "a word machines overuse", hint: "Use “look at”." },
  { re: /\b(?:rich )?tapestry\b/i, why: "stock metaphor", hint: "Say what you mean plainly." },
  { re: /\b(?:a )?testament to\b/i, why: "stock praise", hint: "Give the fact." },
  { re: /\bnavigat(?:e|ing) the (?:complex )?(?:landscape|world) of\b/i, why: "stock metaphor", hint: "Name the actual task." },
  { re: /\bseamless(?:ly)?\b/i, why: "empty intensifier", hint: "Say what works." },
  { re: /\bleverag(?:e|es|ed|ing)\b/i, why: "inflated for “use”", hint: "Use “use”." },
  { re: /\b(?:plays?|played) a (?:crucial|pivotal|vital|key) role\b/i, why: "inflated importance", hint: "Say what it does." },
  { re: /\bgame[- ]changer\b/i, why: "hype", hint: "Say what changed." },
  { re: /\bI(?:'d| would) be (?:happy|delighted|thrilled) to\b/i, why: "stock eagerness", hint: "Just offer." },
  { re: /\bdon'?t hesitate to (?:reach out|contact)\b/i, why: "stock closing", hint: "“Tell me if…” is enough." },
  { re: /\bI wanted to (?:reach out|touch base|follow up)\b/i, why: "stock opening", hint: "Say why you are writing." },
  { re: /\bnot (?:just|only|merely) [^.,;!?]{2,40}[,;]? but (?:also )?/i, why: "“not X but Y” framing", hint: "State Y." },
  { re: /\bat the end of the day\b/i, why: "filler", hint: "Cut it." },
  { re: /\bever-(?:evolving|changing)\b/i, why: "stock phrase", hint: "Cut it." },
  { re: /\bin today'?s (?:fast-paced|digital|modern) (?:world|age)\b/i, why: "stock opening", hint: "Cut it." },
  { re: /\b(?:unlock|unleash) the (?:power|potential)\b/i, why: "hype", hint: "Say the result." },
];

export function aiTells(text: string): Tell[] {
  const out: Tell[] = [];
  for (const p of PHRASES) { const m = p.re.exec(text); if (m) out.push({ phrase: m[0], index: m.index, why: p.why, hint: p.hint }); }
  const words = text.split(/\s+/).filter(Boolean).length; const dashes = (text.match(/—/g) ?? []).length;
  if (dashes >= 2 && dashes / Math.max(words, 1) > 0.015) out.push({ phrase: "—", index: text.indexOf("—"), why: `${dashes} em dashes in ${words} words`, hint: "Use a full stop or a comma." });
  if (/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(text.split("\n").slice(0, 1).join(""))) out.push({ phrase: "emoji", index: 0, why: "emoji in a heading or opening line", hint: "Drop it." });
  return out.sort((a, b) => a.index - b.index);
}

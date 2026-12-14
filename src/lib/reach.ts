// How Jarvis reaches you when you are away from the desk, and how what you say back gets filed.
// Three rungs: the dashboard (you look), a notification (a quick yes or no), a phone call (urgent, or worth talking through).
// This module only DECIDES and PREPARES. It places no call and connects no calling service: the plan says what would happen, the packet is the
// complete written briefing a voice on the phone would need (it cannot open your files), and a pasted transcript is filed through the normal capture path.
// A call only ever goes to you. Nothing here sends, submits, pays or deletes, and nothing that cannot be undone is ever confirmed by voice.
import { Ctx, all, getSetting, setSetting, sha } from "./db";
import { collectObligations } from "./brief";
import { quietUntil } from "./notify";
import { ownerName } from "./evidence";
import { captureToJarvis } from "./capture";
import { fmtDateTime } from "./time";

export interface ReachSettings { callsEnabled: boolean; maxCallsPerDay: number; leadHours: number }
const DEFAULTS: ReachSettings = { callsEnabled: false, maxCallsPerDay: 2, leadHours: 24 };
export const reachSettings = (ctx: Ctx): ReachSettings => ({ ...DEFAULTS, ...getSetting<Partial<ReachSettings>>(ctx.db, "reach", {}) });
export function saveReachSettings(ctx: Ctx, o: Partial<ReachSettings>): ReachSettings {
  const cur = reachSettings(ctx); const next: ReachSettings = {
    callsEnabled: o.callsEnabled ?? cur.callsEnabled, maxCallsPerDay: Math.max(1, Math.min(5, Math.round(o.maxCallsPerDay ?? cur.maxCallsPerDay))), leadHours: Math.max(2, Math.min(48, Math.round(o.leadHours ?? cur.leadHours))) };
  setSetting(ctx.db, "reach", next); return next;
}

export type Rung = "dashboard" | "notification" | "call";
export interface ReachItem { key: string; title: string; due: string | null; dueLabel: string | null; hoursLeft: number | null; rung: Rung; why: string; call: "off" | "ready" | "held" | "daily-limit" | "not-due"; heldUntil: string | null }

/** For each thing you owe: which rung it has reached, and what a call would do right now. Every outcome has a stated reason. */
export function reachPlan(ctx: Ctx) {
  const now = ctx.now(); const cfg = reachSettings(ctx); const quiet = quietUntil(ctx, now);
  const finished = new Set(all(ctx.db, "SELECT obligation_key k FROM brief_feedback WHERE undone_at IS NULL AND kind IN ('done','dismiss')").map((r) => String(r.k)));
  const { obligations } = collectObligations(ctx);
  let callsLeft = cfg.maxCallsPerDay;
  const items: ReachItem[] = obligations.filter((o) => !finished.has(o.key) && o.due && Date.parse(o.due.at) > now.getTime() - 3 * 3600_000).sort((a, b) => Date.parse(a.due!.at) - Date.parse(b.due!.at)).map((o) => {
    const hours = Math.round((Date.parse(o.due!.at) - now.getTime()) / 360_000) / 10; const d = fmtDateTime(o.due!.at);
    const rung: Rung = hours <= cfg.leadHours ? "call" : hours <= 7 * 24 ? "notification" : "dashboard";
    const why = rung === "dashboard" ? `Due in ${Math.round(hours / 24)} days: it waits on the dashboard.` : rung === "notification" ? `Due in ${hours < 48 ? `${Math.round(hours)} hours` : `${Math.round(hours / 24)} days`}: a notification, not a call.` : `Due within ${cfg.leadHours} hours (${d}) and not marked done.`;
    let call: ReachItem["call"] = "not-due"; let heldUntil: string | null = null;
    if (rung === "call") {
      if (!cfg.callsEnabled) call = "off"; else if (quiet) { call = "held"; heldUntil = quiet.toISOString(); } else if (callsLeft <= 0) call = "daily-limit"; else { call = "ready"; callsLeft--; }
    }
    return { key: o.key, title: o.title, due: o.due!.at, dueLabel: d, hoursLeft: hours, rung, why, call, heldUntil };
  });
  const quietNote = quiet ? `Quiet time you set, until ${fmtDateTime(quiet.toISOString())}: no call is placed before then.` : null;
  return { settings: cfg, items, quiet: quiet ? quiet.toISOString() : null, quietNote, connected: false, status: cfg.callsEnabled ? "Calls are on, but no calling service is connected, so nothing is placed." : "Calls are off. Nothing is placed." };
}

/** The complete briefing for the voice on the other end. It cannot open your files or the internet, so everything it may rely on is written here, and what it must not claim is written too. */
export function callPacket(ctx: Ctx, o: { mode?: "alarm" | "morning"; keys?: string[] } = {}) {
  const plan = reachPlan(ctx); const me = ownerName(ctx); const mode = o.mode ?? "alarm";
  const pool = plan.items.filter((i) => (o.keys?.length ? o.keys.includes(i.key) : mode === "alarm" ? i.rung === "call" : true)).slice(0, 3);
  const obl = new Map(collectObligations(ctx).obligations.map((x) => [x.key, x]));
  const lines = pool.map((i, n) => { const x = obl.get(i.key); const next = x?.requirements[0]?.action ?? `Do: ${i.title}`; const src = x?.dueSource?.title ?? x?.sources[0]?.title ?? "your notes";
    return `${n + 1}. ${i.title}: due ${i.dueLabel}${i.hoursLeft != null ? ` (about ${i.hoursLeft < 48 ? `${Math.round(i.hoursLeft)} hours` : `${Math.round(i.hoursLeft / 24)} days`} from now)` : ""}. Next step: ${next}. Source: ${src}.`; });
  const why = mode === "alarm" ? "Something due within a day is not marked done." : "It is the morning briefing you asked for.";
  const text = [
    `You are the voice of Jarvis, calling ONE person: ${me}, on their own phone. Nobody else. Keep it under three minutes and speak plainly.`,
    "You cannot open files, email or the internet during this call. Everything you may rely on is written below. If asked something that is not here, say you do not have it and that it is in Jarvis.", "",
    `WHY YOU ARE CALLING`, why, "",
    lines.length ? "ITEMS (most urgent first)\n" + lines.join("\n") : "ITEMS\nNothing is due soon. Ask how the day looks and what they want to get done.", "",
    "WHAT TO ASK",
    "- For each item: is it on track, or should it be moved?",
    "- Then let them talk freely. Write down every task, promise and date they mention: what, who it is owed to, and by when.", "",
    "WHAT YOU MAY AND MAY NOT DO",
    "- You may take a yes or no and note what they want changed.",
    "- Never say anything was sent, submitted, paid or deleted. You cannot do those things.",
    "- Anything that cannot be undone (sending, submitting, paying, deleting) is confirmed by a tap in Jarvis, never by voice. Say: \"I'll put that in Jarvis for you to confirm.\"", "",
    "HOW TO END",
    "Read back, in one breath, the list of what you heard, ask \"Is that right?\", and say goodbye.",
  ].join("\n");
  return { text, words: text.split(/\s+/).length, items: pool.map((i) => i.key), mode, callsOnlyToYou: true };
}

// ---- what you said on the call ----
const IRREVERSIBLE = /\b(send|email|e-mail|submit|pay|transfer|wire|delete|forget|erase|cancel|unsubscribe|post|publish)\b/i;
const AGENT = /^(jarvis|claude|agent|assistant|ai|bot|bland)$/i;
export interface Heard { said: string; filed: "promise" | "note" | "needs-tap"; detail: string }
/** A pasted call transcript: only YOUR words are filed (the voice's are ignored), each through the ordinary capture path. A sentence that asks for something irreversible is never acted on: it is listed for a tap. */
export function ingestCallTranscript(ctx: Ctx, text: string) {
  if (text.trim().length < 10) throw new Error("Paste the transcript of the call.");
  const me = ownerName(ctx).split(/\s+/)[0]; const callId = sha(text).slice(0, 10);
  const mine: string[] = []; let who: "me" | "agent" | "unknown" = "unknown";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue;
    const m = /^(?:\[[^\]]*\]\s*)?([A-Za-z][\w .'-]{0,24}):\s*(.*)$/.exec(line);
    if (m) { const label = m[1].trim(); who = AGENT.test(label) ? "agent" : (new RegExp(`^(me|you|user|owner|caller|${me})$`, "i").test(label) ? "me" : "unknown"); if (who === "me") mine.push(m[2]); else if (who === "unknown") mine.push(m[2]); continue; }
    if (who !== "agent") mine.push(line);
  }
  const sentences = mine.join(" ").split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 3);
  const heard: Heard[] = [];
  for (const s of sentences) {
    if (IRREVERSIBLE.test(s)) { heard.push({ said: s, filed: "needs-tap", detail: "This could not be undone, so it is not done by voice. Do it in Jarvis with a tap." }); continue; }
    const r: any = captureToJarvis(ctx, { text: s, sourceKind: "phone-call", dedupKey: `call:${callId}:${sha(s).slice(0, 10)}`, via: "paste" } as any);
    heard.push({ said: s, filed: r.parsed?.kind === "commitment" || r.kind === "commitment" ? "promise" : "note", detail: r.message ?? "Saved." });
  }
  return { callId, heard, filed: heard.filter((h) => h.filed !== "needs-tap").length, needsTap: heard.filter((h) => h.filed === "needs-tap").length, onlyYourWords: true };
}

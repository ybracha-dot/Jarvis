import { describe, it, expect } from "vitest";
import { memCtx } from "./helpers";
import { all, get } from "@/lib/db";
import { importText } from "@/lib/evidence";
import { reachPlan, saveReachSettings, callPacket, ingestCallTranscript } from "@/lib/reach";
import { briefFeedback, collectObligations } from "@/lib/brief";
import { saveBriefConfig } from "@/lib/brief-config";

// Invented. "Now" is Tuesday, Nov 17, 10:00 AM Eastern.
const CLOCK = "2026-11-17T10:00:00-05:00";
function world() {
  const ctx = memCtx(CLOCK, "personal");
  importText(ctx, { kind: "note", title: "Essay 2 outline", text: "Essay 2 outline is due Wednesday, November 18 at 9:00 AM. Please bring a printed alphanumeric outline to class.", at: "2026-11-10T12:00:00.000Z", label: "Notes" });
  importText(ctx, { kind: "note", title: "Lab 3", text: "Lab 3 is due Friday, November 20 at 11:59 PM. Write a short report.", at: "2026-11-10T12:00:00.000Z", label: "Notes" });
  importText(ctx, { kind: "note", title: "Poster", text: "The poster is due Monday, November 23 at 5:00 PM. Print it.", at: "2026-11-10T12:00:00.000Z", label: "Notes" });
  importText(ctx, { kind: "note", title: "Thesis chapter", text: "The thesis chapter is due Monday, December 14 at 5:00 PM.", at: "2026-11-10T12:00:00.000Z", label: "Notes" });
  return ctx;
}

describe("which rung a deadline has reached, and why", () => {
  it("far off waits on the dashboard, a week out is a notification, within a day is call-worthy; every line says why", () => {
    const p = reachPlan(world()); const by = Object.fromEntries(p.items.map((i) => [i.title, i]));
    expect(by["Thesis chapter"]).toMatchObject({ rung: "dashboard", call: "not-due" }); expect(by["Poster"].rung).toBe("notification"); expect(by["Lab 3"].rung).toBe("notification"); expect(by["Essay 2 outline"]).toMatchObject({ rung: "call" });
    expect(p.items.every((i) => i.why.length > 10)).toBe(true); expect(by["Essay 2 outline"].why).toMatch(/within 24 hours.*not marked done/);
  });
  it("calls are OFF by default and say so; turning them on still connects nothing", () => {
    const ctx = world(); let p = reachPlan(ctx); expect(p.settings.callsEnabled).toBe(false); expect(p.items.find((i) => i.rung === "call")!.call).toBe("off"); expect(p.status).toMatch(/Calls are off/); expect(p.connected).toBe(false);
    saveReachSettings(ctx, { callsEnabled: true }); p = reachPlan(ctx); expect(p.items.find((i) => i.rung === "call")!.call).toBe("ready"); expect(p.status).toMatch(/no calling service is connected, so nothing is placed/);
  });
  it("a deadline you marked done or dismissed is never call-worthy", () => {
    const ctx = world(); saveReachSettings(ctx, { callsEnabled: true }); const k = collectObligations(ctx).obligations.find((o) => o.title === "Essay 2 outline")!.key;
    briefFeedback(ctx, { key: k, kind: "dismiss" }); expect(reachPlan(ctx).items.some((i) => i.title === "Essay 2 outline")).toBe(false);
  });
  it("quiet time you entered holds the call until it ends; the daily limit stops the rest", () => {
    const ctx = world(); saveReachSettings(ctx, { callsEnabled: true, leadHours: 48, maxCallsPerDay: 1 });
    importText(ctx, { kind: "note", title: "Quiz", text: "The quiz is due Wednesday, November 18 at 5:00 PM.", at: "2026-11-10T12:00:00.000Z", label: "Notes" });   // a second thing within 48 hours
    let p = reachPlan(ctx); expect(p.items.filter((i) => i.call === "ready")).toHaveLength(1); expect(p.items.filter((i) => i.call === "daily-limit")).toHaveLength(1);
    saveBriefConfig(ctx, { classes: [], shabbat: null, prayers: [{ label: "Prayer", days: [0, 1, 2, 3, 4, 5, 6], start: "09:30", end: "10:30" }] } as any);
    p = reachPlan(ctx); expect(p.quiet).toBeTruthy(); expect(p.quietNote).toMatch(/Quiet time you set.*no call is placed before then/); expect(p.items.filter((i) => i.rung === "call").every((i) => i.call === "held" && i.heldUntil)).toBe(true);
  });
});

describe("the briefing a phone voice would need", () => {
  it("is self-contained, only to you, lists the items with their next step and source, and forbids claiming anything was sent or done by voice", () => {
    const ctx = world(); const k = callPacket(ctx); expect(k.callsOnlyToYou).toBe(true); expect(k.items).toHaveLength(1);
    expect(k.text).toMatch(/calling ONE person: Yonathan/); expect(k.text).toMatch(/cannot open files, email or the internet/); expect(k.text).toMatch(/Essay 2 outline: due Wed, Nov 18, 9:00 AM/); expect(k.text).toMatch(/Next step: Bring a printed alphanumeric outline to class/);
    expect(k.text).toMatch(/Never say anything was sent, submitted, paid or deleted/); expect(k.text).toMatch(/confirmed by a tap in Jarvis, never by voice/); expect(k.words).toBeLessThan(400);
    expect(callPacket(ctx, { mode: "morning" }).items.length).toBeGreaterThan(1);                                   // the morning briefing lists the top few, not only the urgent ones
    expect(callPacket(ctx, { mode: "morning" }).items.length).toBeLessThanOrEqual(3);
  });
});

describe("what you said on the call", () => {
  it("files only YOUR words (never the voice's), a spoken promise becomes a promise, and an irreversible ask is listed for a tap, not done", () => {
    const ctx = world(); const t = ["Jarvis: Is the essay outline on track? I can also email Dana for you.", "Me: Yes it is on track. I owe the TAMID team three pitch angles by Thursday.", "Jarvis: Anything else?", "Me: Please email Dana the revised budget. And remember the printer is on the second floor."].join("\n");
    const r = ingestCallTranscript(ctx, t);
    expect(r.heard.map((h) => h.said).join(" ")).not.toMatch(/Is the essay outline on track|Anything else/);
    expect(r.heard.find((h) => /pitch angles/.test(h.said))).toMatchObject({ filed: "promise" });
    expect(r.heard.find((h) => /email Dana/.test(h.said))).toMatchObject({ filed: "needs-tap" }); expect(r.needsTap).toBe(1);
    expect(get(ctx.db, "SELECT COUNT(*) n FROM commitments WHERE action LIKE '%pitch angles%'")!.n).toBe(1);
    expect(get(ctx.db, "SELECT COUNT(*) n FROM captures WHERE source_kind='phone-call'")!.n).toBe(r.filed);          // the email request was NOT captured as an action
    expect(all(ctx.db, "SELECT text FROM captures WHERE source_kind='phone-call'").some((c: any) => /email Dana/.test(String(c.text)))).toBe(false);
    expect(get(ctx.db, "SELECT COUNT(*) n FROM deliveries")!.n).toBe(0);                                                // nothing was sent
  });
  it("filing the same transcript twice files nothing twice", () => {
    const ctx = world(); const t = "Me: I owe the TAMID team three pitch angles by Thursday."; ingestCallTranscript(ctx, t); ingestCallTranscript(ctx, t);
    expect(get(ctx.db, "SELECT COUNT(*) n FROM commitments WHERE action LIKE '%pitch angles%'")!.n).toBe(1); expect(get(ctx.db, "SELECT COUNT(*) n FROM captures WHERE source_kind='phone-call'")!.n).toBe(1);
  });
});

import { describe, it, expect, vi } from "vitest";

// A stand-in for Claude Code's mods API: just enough to drive the hooks and look at what they draw.
type Handler = (...a: any[]) => any;
async function host(responses: Record<string, any>, env: Record<string, string> = {}) {
  vi.resetModules();   // the mod keeps its state in module variables, as a reload would reset it
  // @ts-expect-error a plain JavaScript hooks module
  const { register } = await import("../mods/jarvis-today/hooks/register.js");
  const hooks: { ev: string; m: any; fn: Handler }[] = []; const fetched: string[] = []; const registered: any[] = []; const opened: any[] = []; let invalidated = 0; const timers: Handler[] = [];
  const mk = (n: string) => (o: any) => ({ el: n, ...o });
  const $ = {
    http: { fetch: async (url: string, init: any) => { fetched.push(`${url} cookie=${init?.headers?.cookie}`); const hit = Object.entries(responses).find(([k]) => url.endsWith(k)); if (!hit) return { ok: false, status: 404, text: "" }; return { ok: true, status: 200, text: JSON.stringify(hit[1]) }; } },
    env: { get: async (n: string) => env[n] }, command: { register: async (c: any) => { registered.push(c); } }, ui: { open: async (o: any) => { opened.push(o); }, invalidate: () => { invalidated++; }, resolve: () => ({ Box: mk("Box"), Text: mk("Text"), Button: mk("Button"), Link: mk("Link") }) },
    clock: { every: (_ms: number, f: Handler) => { timers.push(f); } },
  };
  register((ev: string, a: any, b?: Handler) => hooks.push({ ev, m: b ? a : null, fn: (b ?? a) as Handler }));
  const run = (ev: string, matcher: any, e: any = {}) => { const h = hooks.find((x) => x.ev === ev && JSON.stringify(x.m) === JSON.stringify(matcher))!; return h.fn($, e, async (x: any) => x); };
  return { hooks, $, run, fetched, registered, opened, timers, invalidated: () => invalidated };
}
const text = (t: any): string => (t == null ? "" : typeof t === "string" ? t : [t.children ?? [], t.label ?? ""].flat().map(text).join(""));
const BRIEF = { analysis: { leadText: "Essay 2 outline is due Wednesday.", priorities: [{ title: "Essay 2 outline", next: "Bring a printed outline to class", due: { label: "Wed, Nov 25, 9:00 AM", relative: "in 2 days" } }, { title: "Lab 3", next: "Do: Lab 3", due: null }], review: [{ id: "a" }, { id: "b" }] }, scheduler: { workerActive: true }, lastSuccessAt: "2026-11-23T13:00:00.000Z" };

describe("the Jarvis Today mod", () => {
  it("only watches the screen: it registers no prompt or tool hooks, so it never sees what you type or what Claude does", async () => {
    const h = await host({});
    expect(h.hooks.map((x) => x.ev).sort()).toEqual(["command.run", "session.start", "ui.render", "ui.render"]);
  });

  it("finds a Jarvis (and nothing else) on the local ports, reads the private brief read-only, and draws one band row", async () => {
    const h = await host({ "/api/health": { app: "jarvis" }, "/api/brief": BRIEF, "/api/today": { decisionsPending: 1 } });
    await h.run("session.start", null); await new Promise((r) => setTimeout(r, 20));
    expect(h.registered[0]).toMatchObject({ name: "jarvis" }); expect(h.timers).toHaveLength(1);
    expect(h.fetched.every((u) => u.startsWith("http://127.0.0.1:") && /\/api\/(health|brief|today) cookie=jarvis_mode=personal$/.test(u))).toBe(true);
    const band = text(await h.run("ui.render", { component: "AbovePrompt" }));
    expect(band).toMatch(/Jarvis Essay 2 outline due Wed, Nov 25, 9:00 AM \(in 2 days\)/); expect(band).toMatch(/1 decision waiting/); expect(band).toMatch(/2 sentences to check/);
    expect(band).not.toMatch(/no worker/);
  });

  it("the /jarvis pane lists the priorities with their next action, what needs you, and a link that opens private Today", async () => {
    const h = await host({ "/api/health": { app: "jarvis" }, "/api/brief": BRIEF, "/api/today": { decisionsPending: 0 } });
    await h.run("session.start", null); await new Promise((r) => setTimeout(r, 20));
    await h.run("command.run", { command: "jarvis" }); expect(h.opened[0]).toMatchObject({ id: "jarvis-today", closeOnEscape: true });
    const pane = await h.run("ui.render", { component: "Pane" }, { requestId: "jarvis-today" }); const s = text(pane);
    expect(s).toMatch(/1\. Essay 2 outline +Wed, Nov 25, 9:00 AM \(in 2 days\)/); expect(s).toMatch(/Bring a printed outline to class/); expect(s).toMatch(/2\. Lab 3 +no date/); expect(s).toMatch(/No decisions waiting/); expect(s).toMatch(/2 sentences Jarvis could not classify/); expect(s).toMatch(/read-only, local/);
    const link = JSON.stringify(pane).match(/"href":"([^"]+)"/)![1]; expect(link).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/open\/private$/);
    expect(JSON.stringify(await h.run("ui.render", { component: "Pane" }, { requestId: "someone-elses" }))).toBe(JSON.stringify({ requestId: "someone-elses" }));   // other mods' panes are left alone
  });

  it("another app on a port is not mistaken for Jarvis; with nothing running it says so instead of drawing stale numbers", async () => {
    const h = await host({ "/api/health": { app: "something-else" } });
    await h.run("session.start", null); await new Promise((r) => setTimeout(r, 20));
    expect(text(await h.run("ui.render", { component: "AbovePrompt" }))).toMatch(/Jarvis: not running \(node scripts\/jarvis\.mjs\)/);
    expect(h.fetched.some((u) => /\/api\/brief/.test(u))).toBe(false);                                         // it never asked a stranger for a brief
  });

  it("JARVIS_URL points it at one address only", async () => {
    const h = await host({ "/api/health": { app: "jarvis" }, "/api/brief": BRIEF, "/api/today": {} }, { JARVIS_URL: "http://127.0.0.1:3207/" });
    await h.run("session.start", null); await new Promise((r) => setTimeout(r, 20));
    expect(h.fetched.every((u) => u.startsWith("http://127.0.0.1:3207/api/"))).toBe(true);
  });
});

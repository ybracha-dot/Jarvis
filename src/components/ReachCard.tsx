"use client";
// Reaching you away from the desk: three rungs, the plan with a reason for every line, the written briefing a phone voice would need, and a place to file what you said back.
import { useState } from "react";
import { Phone, Bell, LayoutDashboard, Copy, Check } from "lucide-react";
import { api, useQuery, useAction } from "@/components/api";
import { Button, Badge, ErrorBox, cx } from "@/components/ui";

const RUNG = { dashboard: { label: "Dashboard", icon: LayoutDashboard, tone: "neutral" as const }, notification: { label: "Notification", icon: Bell, tone: "accent" as const }, call: { label: "Phone call", icon: Phone, tone: "amber" as const } };
const CALL: Record<string, string> = { off: "calls are off", ready: "would call now", held: "held for quiet time", "daily-limit": "daily limit reached", "not-due": "" };

export function ReachCard() {
  const q = useQuery<any>("/reach", { poll: 30000 });
  const [mode, setMode] = useState<"alarm" | "morning">("alarm"); const [packet, setPacket] = useState<any>(null); const [copied, setCopied] = useState(false); const [text, setText] = useState(""); const [filed, setFiled] = useState<any>(null);
  const save = useAction(async (b: any) => { await api("/reach/settings", { body: b }); });
  const make = useAction(async () => { setPacket(await api("/reach/packet", { body: { mode } })); setCopied(false); });
  const file = useAction(async () => { setFiled(await api("/reach/transcript", { body: { text } })); setText(""); });
  const d = q.data; if (!d) return null;
  const copy = async () => { try { await navigator.clipboard.writeText(packet.text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* blocked */ } };
  return (
    <section id="reach" data-testid="reach-card" className="rounded-2xl border border-line bg-surface p-5 space-y-5 lift">
      <div><h2 className="text-[19px] font-semibold tracking-tight">Reaching you away from your desk</h2>
        <p className="t-meta mt-1 max-w-[44rem]">Three rungs. The dashboard is where you look. A notification is for a quick yes or no. A phone call is for something urgent, or worth talking through. Jarvis only ever calls <b className="text-fg font-medium">you</b>.</p></div>

      <div className="rounded-xl border border-line bg-bg px-4 py-3 text-[14.5px]" data-testid="reach-status"><b className="font-medium">{d.status}</b> <span className="text-muted">No calling service is connected here, so nothing is placed from this page: it plans, prepares the briefing, and files what you say.</span></div>

      <div className="flex gap-4 flex-wrap items-end">
        <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={d.settings.callsEnabled} onChange={(e) => save.run({ callsEnabled: e.target.checked })} data-testid="reach-enable" />Plan a call when something is due within</label>
        <select aria-label="Hours before a deadline" className="rounded-lg bg-bg border border-line px-2.5 py-1.5 text-[15px]" value={d.settings.leadHours} onChange={(e) => save.run({ leadHours: Number(e.target.value) })} data-testid="reach-lead">{[6, 12, 24, 36, 48].map((h) => <option key={h} value={h}>{h} hours</option>)}</select>
        <label className="flex items-center gap-2 text-[15px]">at most<select aria-label="Calls per day" className="rounded-lg bg-bg border border-line px-2.5 py-1.5 text-[15px]" value={d.settings.maxCallsPerDay} onChange={(e) => save.run({ maxCallsPerDay: Number(e.target.value) })}>{[1, 2, 3, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select>per day</label>
      </div>
      {d.quietNote && <p className="t-meta text-amber" data-testid="reach-quiet">{d.quietNote}</p>}

      <div><h3 className="t-meta uppercase tracking-[0.1em] font-medium mb-1.5">What each thing has reached</h3>
        {d.items.length === 0 ? <p className="text-[15px] text-muted">Nothing with a deadline yet.</p> : <ul className="divide-y divide-line border-t border-line" data-testid="reach-plan">{d.items.map((i: any) => { const R = RUNG[i.rung as keyof typeof RUNG]; return (
          <li key={i.key} className="py-2.5 flex gap-3 items-start flex-wrap" data-testid="reach-item" data-rung={i.rung}>
            <R.icon className="size-4 mt-1 text-muted shrink-0" aria-hidden /><div className="min-w-0 flex-1 basis-60"><p className="text-[15.5px] font-medium break-words">{i.title}</p><p className="t-meta">{i.dueLabel} · {i.why}</p></div>
            <Badge tone={R.tone}>{R.label}</Badge>{CALL[i.call] && <span className={cx("t-meta", i.call === "ready" && "text-amber font-medium")}>{CALL[i.call]}</span>}
          </li>); })}</ul>}</div>

      <div className="space-y-2.5">
        <h3 className="t-meta uppercase tracking-[0.1em] font-medium">The briefing a phone voice would need</h3>
        <p className="t-meta max-w-[44rem]">The voice on a call cannot open your files, so everything it may rely on is written down, including what it must never claim. Paste this into whatever places the call.</p>
        <div className="flex gap-2 flex-wrap items-center"><select aria-label="Which call" className="rounded-lg bg-bg border border-line px-2.5 py-1.5 text-[15px]" value={mode} onChange={(e) => setMode(e.target.value as any)} data-testid="reach-mode"><option value="alarm">Deadline alarm (due within a day)</option><option value="morning">Morning briefing</option></select><Button size="sm" busy={make.busy} onClick={() => make.run()} data-testid="reach-packet">Write the briefing</Button></div>
        {packet && <div className="space-y-2" data-testid="reach-packet-body"><pre tabIndex={0} aria-label="The call briefing" className="mono text-[13px] whitespace-pre-wrap rounded-lg bg-bg border border-line p-3 max-h-80 overflow-auto select-all" data-testid="reach-packet-text">{packet.text}</pre><div className="flex items-center gap-3"><Button size="sm" onClick={copy}>{copied ? <><Check className="size-4" aria-hidden />Copied</> : <><Copy className="size-4" aria-hidden />Copy</>}</Button><span className="t-meta">{packet.words} words · only to you</span></div></div>}
      </div>

      <div className="space-y-2.5">
        <h3 className="t-meta uppercase tracking-[0.1em] font-medium">File what you said on a call</h3>
        <p className="t-meta max-w-[44rem]">Paste the transcript. Only your words are filed, each as a note or a promise you can undo. Anything that could not be undone (sending, paying, deleting) is never done by voice: it is listed for a tap.</p>
        <textarea aria-label="Call transcript" className="w-full min-h-28 rounded-lg bg-bg border border-line px-3 py-2 text-[15px]" value={text} onChange={(e) => setText(e.target.value)} placeholder={"Jarvis: Anything else on your mind?\nMe: I owe the TAMID team three pitch angles by Thursday. Also email Dana the revised budget."} data-testid="reach-transcript" />
        <Button size="sm" variant="primary" busy={file.busy} disabled={text.trim().length < 10} onClick={() => file.run()} data-testid="reach-file">File what I said</Button>
        {filed && <div className="rounded-xl border border-accent-dim bg-accent-soft p-3.5 space-y-1.5" data-testid="reach-filed"><p className="text-[14.5px] font-medium">{filed.filed} filed{filed.needsTap ? `, ${filed.needsTap} waiting for your tap` : ""}. Only your words were used.</p>
          <ul className="space-y-1 text-[14.5px]">{filed.heard.map((h: any, i: number) => <li key={i} data-kind={h.filed}><b className="font-medium">{h.filed === "promise" ? "Promise" : h.filed === "note" ? "Note" : "Needs your tap"}:</b> “{h.said}” <span className="text-muted">{h.filed === "needs-tap" ? h.detail : ""}</span></li>)}</ul></div>}
      </div>
      {(save.error || make.error || file.error) && <ErrorBox error={(save.error || make.error || file.error)!} />}
    </section>
  );
}

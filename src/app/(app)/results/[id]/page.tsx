"use client";
import { Suspense, use, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Copy, Check, RefreshCw, Square, ArrowLeft, ExternalLink, FileText } from "lucide-react";
import { api, useQuery, useAction } from "@/components/api";
import { Button, Card, Badge, Mono, SectionTitle, Spinner, ErrorBox, Notice, Field, inputCls, cx } from "@/components/ui";
import { AskPanel } from "@/components/AskPanel";
import { fmtDateTime } from "@/lib/time";
import { aiTells } from "@/lib/plain-writing";

const KIND: Record<string, string> = { draft: "Draft", brief: "Brief", answer: "Answer" };
const MODE: Record<string, { label: string; tone: "accent" | "amber" | "neutral" }> = { live: { label: "live", tone: "accent" }, imported: { label: "imported by you", tone: "neutral" }, fixture: { label: "fixture", tone: "amber" }, simulated: { label: "simulated", tone: "amber" }, unavailable: { label: "unavailable", tone: "neutral" } };
const render = (md: string) => md.split("\n").map((l, i) => { const parts = l.split(/(\*\*[^*]+\*\*)/g).map((p, j) => /^\*\*[^*]+\*\*$/.test(p) ? <b key={j} className="font-semibold">{p.slice(2, -2)}</b> : <span key={j}>{p}</span>); return l.trim() === "" ? <div key={i} className="h-3" /> : /^- /.test(l) ? <p key={i} className="text-[16px] leading-relaxed break-words pl-4 -indent-4"><span aria-hidden>• </span>{parts.map((x, k) => (k === 0 ? <span key={k}>{String((x.props as any).children).replace(/^- /, "")}</span> : x))}</p> : <p key={i} className="text-[16px] leading-relaxed break-words">{parts}</p>; });

export default function ResultPage({ params }: { params: Promise<{ id: string }> }) { const { id } = use(params); return <Suspense fallback={<Spinner />}><Result id={id} /></Suspense>; }

function Result({ id }: { id: string }) {
  const sp = useSearchParams(); const ver = sp.get("version");
  const q = useQuery<any>(`/results/${id}${ver ? `?version=${ver}` : ""}`, { poll: 1500 });
  const [instr, setInstr] = useState(""); const [copied, setCopied] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const revise = useAction(async () => { await api(`/asks/${q.data.request.id}/revise`, { body: { text: instr || "Draft it please." } }); setInstr(""); setMsg("Got it. Jarvis keeps what still applies and redoes only what changed. The page updates when the new version is ready."); });
  const cancel = useAction(async () => { await api(`/asks/${q.data.request.id}/cancel`, { body: {} }); });
  const refresh = useAction(async () => { await api(`/asks/${q.data.request.id}/refresh`, { body: {} }); setMsg("Re-checking the sources now. The earlier version stays."); });
  const resume = useAction(async () => { await api(`/asks/${q.data.request.id}/resume`, { body: {} }); });
  if (q.loading && !q.data) return <Spinner label="Opening the result" />;
  if (q.error && !q.data) return <ErrorBox error={q.error} onRetry={q.reload} offline={q.error.status === 0} />;
  const d = q.data; const r = d.receipt; const working = !["done", "failed", "cancelled"].includes(r.status);
  const err = [revise.error, cancel.error, refresh.error, resume.error].find(Boolean);
  const copy = async () => { try { await navigator.clipboard.writeText(d.body.replace(/\*\*/g, "")); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* blocked */ } };
  const blockedJob = r.blockers.length > 0;

  return (
    <div className="space-y-6 max-w-4xl">
      <Link href="/" className="inline-flex items-center gap-1.5 text-[14px] text-muted hover:text-fg"><ArrowLeft className="size-4" />Today</Link>
      <header className="space-y-2">
        <div className="flex items-center gap-2 flex-wrap"><Badge tone="accent">{KIND[d.kind] ?? d.kind}</Badge>{d.version > 0 && <Badge>version {d.version}{d.latestVersion !== d.version ? ` of ${d.latestVersion}` : ""}</Badge>}{d.projectName && <Link href={`/projects/${d.projectId}`}><Badge tone="neutral">{d.projectName}</Badge></Link>}{d.request.synthetic && <Badge tone="amber">synthetic source</Badge>}{d.analysis && <Badge tone={/^model-assisted/.test(d.mode) ? "accent" : "neutral"} data-testid="exec-mode">{d.mode}</Badge>}</div>
        <h1 className="t-title break-words" data-testid="result-title">{d.version > 0 ? d.title : d.request.text}</h1>
        <p className="text-[14px] text-muted">Asked {d.request.origin === "claude" ? "from Claude" : d.request.origin === "ask-voice" ? "by voice" : "in Jarvis"}: “{d.request.text}” · <Mono className="text-[13px]">{d.id}</Mono></p>
      </header>
      {err && <ErrorBox error={err as any} />}{msg && <Notice tone="accent">{msg}</Notice>}
      <section aria-label="Status" className={cx("rounded-xl border px-4 py-3 flex items-center gap-3 flex-wrap", blockedJob ? "border-amber-dim bg-amber-soft" : "border-line bg-surface")} data-testid="result-status">
        <b className="font-medium text-[15px]">{r.plain}</b>{r.step && working && <span className="text-[14px] text-muted">{r.step}</span>}
        {working && <Link className="text-[14px] text-accent ml-auto" href={d.links.status}>Watch in the Office</Link>}
        {working && <Button size="sm" variant="danger" busy={cancel.busy} onClick={() => cancel.run()}><Square className="size-4" />Cancel</Button>}
        {(r.status === "failed" || r.status === "cancelled") && <Button size="sm" variant="primary" busy={resume.busy} onClick={() => resume.run()}>Continue</Button>}
      </section>
      {d.outcomes?.length > 0 && <section aria-label="What you asked for" data-testid="requested-parts"><SectionTitle>What you asked for{d.completion !== "complete" && <Badge tone="amber" className="ml-2" data-testid="partly-done">partly done</Badge>}</SectionTitle>
        <ul className="rounded-xl border border-line bg-surface divide-y divide-line">{d.outcomes.map((o: any) => <li key={o.id} className="px-4 py-3 flex gap-3 items-start" data-testid="requested-part" data-status={o.status}><Badge tone={o.status === "done" ? "accent" : o.status === "partial" ? "amber" : "danger"} className="shrink-0 mt-0.5">{o.status === "done" ? "done" : o.status === "partial" ? "partly done" : "not done"}</Badge><div className="min-w-0"><p className="text-[15px] break-words">{o.text}</p><p className="text-[14px] text-muted break-words">{o.detail}</p></div></li>)}</ul></section>}
      {d.analysis?.reader && <p className="text-[14px] text-muted" data-testid="reader-meta">{d.analysis.reader.label} {d.analysis.reader.passages} passages, {d.analysis.reader.updates} items. Jarvis checked every quote, quantity and the correction chain before saving this. Who sent it is what Jarvis observed, not proof of an account.</p>}
      {d.completion && d.completion !== "complete" && d.version > 0 && !/^Reader submission/.test(d.mode ?? "") && <ReaderHandoff id={d.id} />}
      {blockedJob && <Card className="p-4 space-y-2" data-testid="result-question"><b className="text-[15px] text-amber">Jarvis needs one answer</b><p className="text-[15px]">{r.blockers[0]}</p><BlockedAsk /></Card>}
      {d.stale && <Notice>This version is out of date: {d.stale} Ask again to rebuild it from what is still authorized.</Notice>}
      {d.nextAction && <p className="text-[16px] leading-snug rounded-xl border border-accent-dim bg-accent-soft px-4 py-3" data-testid="result-next"><b className="font-semibold">Next: </b>{d.nextAction.text}</p>}
      {d.body && <section aria-label={KIND[d.kind]} className="rounded-2xl border border-line bg-surface metal p-5 md:p-6 space-y-1" data-testid="result-body">
        <div className="flex items-center gap-2 mb-2"><h2 className="text-[12px] uppercase tracking-[0.12em] text-muted font-medium flex-1">{KIND[d.kind]}. Nothing has been sent.</h2><Button size="sm" onClick={copy}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}{copied ? "Copied" : "Copy"}</Button></div>
        {d.analysis?.type === "table" && d.analysis.form === "table" && d.analysis.rows.length > 0 ? <><TableView a={d.analysis} />{render(d.body.split("\n").filter((l: string) => !/^\|/.test(l) && l !== "**Handoff table**").join("\n").trim())}</> : render(d.body)}</section>}
      {d.analysis && d.analysis.type !== "table" && d.analysis.type !== "brief" && <Calculation a={d.analysis} />}
      {d.analysis && d.analysis.type !== "brief" && !d.draft && d.analysis.recommendation?.nextAction && d.analysis.recommendation.nextAction.kind !== "none" && d.analysis.recommendation.kind !== "insufficient" && !(d.analysis.type === "plan" && d.analysis.recommendation.nextAction.kind === "ask_missing") && <div><Button busy={revise.busy} onClick={() => { setInstr("Draft it please."); revise.run(); }} data-testid="prepare-draft">Prepare the draft for that next step</Button></div>}
      {d.draft && <DraftEditor id={d.id} draft={d.draft} version={d.version} />}
      {d.flags.length > 0 && <section aria-label="Things to check"><SectionTitle>Check these</SectionTitle><ul className="space-y-2" data-testid="result-flags">{d.flags.map((f: any, i: number) => <li key={i} className="rounded-lg border border-amber-dim bg-amber-soft px-3.5 py-2.5 text-[15px] text-amber" data-flag={f.kind}>{f.text}{f.itemId && <> <Link className="underline underline-offset-2" href={`/evidence/${f.itemId}`}>Open the source</Link></>}</li>)}</ul></section>}
      {d.applied && (d.applied.applied.length > 0 || d.applied.unapplied.length > 0) && <section aria-label="Instructions"><SectionTitle>Your changes</SectionTitle><ul className="text-[15px] space-y-1" data-testid="result-applied">{d.applied.applied.map((a: string) => <li key={a}>✔ {a}</li>)}{d.applied.unapplied.map((a: string) => <li key={a} className="text-muted">Noted, not applied automatically: {a}</li>)}</ul></section>}
      {d.sources.length > 0 && <section aria-label="Sources"><SectionTitle>Where each claim came from</SectionTitle><ul className="space-y-2" data-testid="result-sources">{d.sources.map((s: any, i: number) => (
        <li key={i} className="rounded-xl border border-line bg-surface p-3.5"><div className="flex items-center gap-2 flex-wrap"><Badge tone="accent">{s.role}</Badge><Badge tone={MODE[s.mode]?.tone}>{s.sourceLabel} · {MODE[s.mode]?.label ?? s.mode}</Badge>{!s.live && <Badge tone="danger">no longer available</Badge>}</div>
          <p className="mt-1.5 text-[15px] font-medium break-words">{s.live ? <Link href={s.link} className="underline underline-offset-2 hover:text-accent">{s.title}</Link> : s.title}</p>
          {s.quote && <p className="text-[14px] text-muted mt-1 break-words">“{s.quote}”</p>}<p className="text-[13px] text-muted mt-1">{s.kind} · {fmtDateTime(s.at)} · revision {s.revision}</p></li>))}</ul></section>}
      {d.unavailable.length > 0 && <section aria-label="Not available"><SectionTitle>What Jarvis could not read</SectionTitle><ul className="space-y-2" data-testid="result-unavailable">{d.unavailable.map((u: any, i: number) => <li key={i} className="rounded-lg border border-line bg-surface px-3.5 py-2.5 text-[15px]"><b className="font-medium">{u.label}</b> <span className="text-muted">{u.message}</span> <Link href="/connections" className="text-accent underline underline-offset-2">Connections</Link></li>)}</ul>
        <div className="mt-2"><Button size="sm" busy={refresh.busy} onClick={() => refresh.run()} data-testid="result-refresh"><RefreshCw className="size-4" />Check again with what is available now</Button></div></section>}
      {d.reads.length > 0 && <section aria-label="What Jarvis read"><SectionTitle>What Jarvis read for this</SectionTitle><details className="rounded-xl border border-line bg-surface p-3.5" open data-testid="result-reads"><summary className="cursor-pointer text-[15px]">{d.reads.filter((x: any) => x.used).length} read, {d.reads.filter((x: any) => !x.used).length} skipped or not available</summary>
        <ul className="mt-3 space-y-2">{d.reads.map((x: any, i: number) => <li key={i} className="text-[14px]"><Badge tone={x.used ? "neutral" : "amber"} className="mr-2">{x.used ? x.kind : "not used"}</Badge><span className="break-words">{x.ref && x.kind !== "calendar" && x.kind !== "task" && x.kind !== "commitment" && x.kind !== "source" ? <Link className="underline underline-offset-2" href={`/evidence/${x.ref}`}>{x.label}</Link> : x.label}</span>{x.source && <span className="text-muted"> · {x.source}</span>}{x.note && <span className="text-muted"> · {x.note}</span>}</li>)}</ul></details></section>}
      <section aria-label="Change the request"><SectionTitle>Change the request</SectionTitle><Card className="p-4 space-y-2">
        <Field label="Tell Jarvis what to change" hint="For example: use the Wednesday decision and keep it to three sentences. It keeps the reads that still apply."><textarea className={cx(inputCls, "min-h-16")} value={instr} onChange={(e) => setInstr(e.target.value)} data-testid="revise-text" /></Field>
        <div className="flex gap-2 flex-wrap"><Button variant="primary" busy={revise.busy} disabled={instr.trim().length < 2} onClick={() => revise.run()} data-testid="revise-send">Apply the change</Button>{!d.unavailable.length && d.version > 0 && <Button busy={refresh.busy} onClick={() => refresh.run()}><RefreshCw className="size-4" />Rebuild from current sources</Button>}</div>
        <ol className="text-[13px] text-muted space-y-0.5 pt-1" data-testid="revision-list">{d.request.revisions.map((x: any) => <li key={x.revision}>r{x.revision}: {x.text} <span>({x.origin === "claude" ? "from Claude" : x.origin.startsWith("ask") ? "in Jarvis" : x.origin})</span></li>)}</ol></Card></section>
      {d.versions.length > 1 && <section aria-label="Versions"><SectionTitle>Earlier versions</SectionTitle><ul className="text-[14px] space-y-1" data-testid="version-list">{d.versions.map((v: any) => <li key={v.version}><Link className="underline underline-offset-2" href={`/results/${d.id}?version=${v.version}`}>Version {v.version}</Link> <span className="text-muted">· {fmtDateTime(v.at)} · {v.summary}{v.stale ? " · out of date" : ""}</span></li>)}</ul></section>}
    </div>
  );
}

function BlockedAsk() {
  const q = useQuery<any>("/office", { poll: 1500 });
  const j = q.data?.jobs.find((x: any) => x.status === "blocked" && x.result?.ask);
  return j ? <AskPanel jobId={j.id} ask={j.result.ask} /> : <p className="text-[14px] text-muted">Open the Office to answer.</p>;
}
export { ExternalLink, FileText };

const STATUS: Record<string, { tone: "accent" | "amber" | "danger" | "neutral"; label: string }> = { ok: { tone: "accent", label: "meets it" }, violated: { tone: "danger", label: "does not meet it" }, unknown: { tone: "amber", label: "cannot tell yet" }, unconfirmed: { tone: "amber", label: "unconfirmed" } };
const VERDICT: Record<string, { tone: "accent" | "amber" | "danger" | "neutral"; label: string }> = { works: { tone: "accent", label: "works" }, fails: { tone: "danger", label: "does not work" }, depends: { tone: "amber", label: "depends on something unconfirmed" } };
function ReaderHandoff({ id }: { id: string }) {
  const q = useQuery<any>(`/reader/handoff/${id}`); const h = q.data; const [copied, setCopied] = useState(false); if (!h) return null;
  return h.available
    ? <Card className="p-4 space-y-2" data-testid="reader-handoff"><b className="text-[15px] font-medium">Let Claude finish this</b><p className="text-[14px] text-muted">Jarvis's own reader could not settle everything. {h.shareableNotes} shareable note{h.shareableNotes === 1 ? "" : "s"} can be read by Claude{h.localOnlyNotes ? `; ${h.localOnlyNotes} local-only stay${h.localOnlyNotes === 1 ? "s" : ""} in Jarvis` : ""}. Paste this into a Claude chat with the Jarvis connector:</p><pre className="mono text-[13px] whitespace-pre-wrap rounded-lg bg-bg border border-line p-2.5 select-all" data-testid="reader-handoff-prompt">{h.prompt}</pre><Button size="sm" onClick={async () => { try { await navigator.clipboard.writeText(h.prompt); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* blocked */ } }}>{copied ? "Copied" : "Copy the prompt"}</Button></Card>
    : <Card className="p-4" data-testid="reader-handoff"><b className="text-[15px] font-medium">What would resolve this</b><p className="text-[14px] text-muted mt-1">{h.reason}</p></Card>;
}
function TableView({ a }: { a: any }) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (kind: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(kind); setTimeout(() => setCopied(null), 1500); } catch { /* blocked */ } };
  const srcs = (r: any) => [...new Map(r.cites.map((c: any) => [c.itemId + c.title, c])).values()] as any[];
  return (
    <div className="space-y-2" data-testid="handoff-table">
      <div className="overflow-x-auto rounded-xl border border-line"><table className="w-full text-[15px] min-w-[32rem]"><thead><tr className="text-left text-[13px] uppercase tracking-wider text-muted">{a.columns.map((c: string) => <th key={c} className="px-3 py-2 font-medium">{c}</th>)}<th className="px-3 py-2 font-medium">Source</th></tr></thead>
        <tbody>{a.rows.map((r: any, i: number) => <tr key={i} className="border-t border-line align-top" data-testid="table-row">{r.cells.map((x: string, j: number) => <td key={j} className="px-3 py-2 break-words">{x}</td>)}<td className="px-3 py-2 text-[13px]">{srcs(r).map((c: any) => <div key={c.itemId + c.title}><Link className="underline underline-offset-2" href={`/evidence/${c.itemId}?q=${encodeURIComponent((c.quote ?? "").slice(0, 80))}`}>{c.title}</Link></div>)}</td></tr>)}</tbody></table></div>
      <div className="flex gap-2 flex-wrap"><Button size="sm" onClick={() => copy("tsv", a.tsv)} data-testid="table-copy-tsv">{copied === "tsv" ? "Copied" : "Copy for a doc or sheet"}</Button><Button size="sm" onClick={() => copy("md", a.markdown)} data-testid="table-copy-md">{copied === "md" ? "Copied" : "Copy as Markdown"}</Button></div>
    </div>
  );
}
function PlanCalculation({ a }: { a: any }) {
  const link = (r: any) => r.itemId ? <Link className="underline underline-offset-2" href={`/evidence/${r.itemId}?q=${encodeURIComponent((r.quote ?? "").slice(0, 80))}`}>{r.title}</Link> : <span>{r.title}</span>;
  return (
    <section aria-label="Calculation" data-testid="calculation"><SectionTitle>The calculation</SectionTitle>
      <details className="rounded-xl border border-line bg-surface p-4" open>
        <summary className="cursor-pointer text-[15px]">What was used, the arithmetic, and each option ({a.options.length})</summary>
        <div className="mt-3 text-[14px]"><b className="font-medium">Inputs, from the quoted wording</b>
          <table className="w-full mt-1"><tbody>{a.inputs.map((r: any, i: number) => <tr key={i} className="border-t border-line align-top" data-testid="plan-input"><td className="py-1.5 pr-2">{r.label}{r.quote && <div className="text-[13px] text-muted break-words">“{r.quote}” · {link(r)}</div>}{!r.quote && <div className="text-[13px] text-muted">{r.title}</div>}</td><td className="py-1.5 text-right mono whitespace-nowrap">{r.value}</td><td className="py-1.5 pl-2 text-[13px] text-muted">{r.note}</td></tr>)}</tbody></table></div>
        {a.computation.length > 0 && <div className="mt-3 text-[14px]"><b className="font-medium">Arithmetic</b><ul className="mt-1 space-y-1" data-testid="plan-computation">{a.computation.map((c: string, i: number) => <li key={i} className="mono text-[13px] break-words">{c}</li>)}</ul></div>}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">{a.options.map((o: any) => (
          <div key={o.option} className="rounded-lg border border-line bg-bg p-3.5" data-testid="calc-option">
            <div className="flex items-center gap-2 flex-wrap"><b className="text-[16px] font-medium">{o.label}</b><Badge tone={VERDICT[o.verdict].tone}>{VERDICT[o.verdict].label}</Badge></div>
            {o.steps.length > 0 && <table className="w-full text-[14px] mt-2"><tbody>{o.steps.map((st: any, i: number) => <tr key={i} className="border-t border-line align-top"><td className="py-1.5 pr-2 mono whitespace-nowrap">{st.when}</td><td className="py-1.5">{st.what}</td></tr>)}</tbody></table>}
            <ul className="mt-2 space-y-1">{o.checks.map((c: string, i: number) => <li key={i} className="text-[14px] text-muted">{c}</li>)}</ul>
          </div>))}</div>
        {a.setAside.length > 0 && <details className="mt-3 text-[13px] text-muted"><summary className="cursor-pointer">Set aside, with the reason ({a.setAside.length})</summary><ul className="mt-1 space-y-1" data-testid="plan-set-aside">{a.setAside.map((r: any, i: number) => <li key={i} className="break-words"><b className="font-medium text-ink">{r.label}</b> {r.value && r.value !== "set aside" ? `(${r.value}) ` : ""}· {r.note} · {r.quote ? <>“{r.quote}” · </> : null}{link(r)}</li>)}</ul></details>}
      </details>
    </section>
  );
}
function Calculation({ a }: { a: any }) {
  if (a.type === "plan") return <PlanCalculation a={a} />;
  return (
    <section aria-label="Calculation" data-testid="calculation"><SectionTitle>The calculation</SectionTitle>
      <details className="rounded-xl border border-line bg-surface p-4" open>
        <summary className="cursor-pointer text-[15px]">How each total was built, from the quoted wording ({a.options.length} options)</summary>
        {a.constraints.length > 0 && <div className="mt-3 text-[14px]"><b className="font-medium">Your criteria:</b><ul className="mt-1 space-y-0.5">{a.constraints.map((c: any) => <li key={c.id} className="text-muted">{c.kind === "budget_max" ? `Budget ${c.amount}${c.allIn ? " all-in" : ""}` : c.kind === "deadline" ? `Finished before ${new Date(`${c.date}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}` : `At least ${c.qty} ${c.unit}`} <span>· “{c.quote}”{c.source.itemId ? <> · <Link className="underline underline-offset-2" href={`/evidence/${c.source.itemId}`}>{c.source.title}</Link></> : ` · ${c.source.title}`}</span></li>)}</ul></div>}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">{a.options.map((o: any) => (
          <div key={o.option} className="rounded-lg border border-line bg-bg p-3.5" data-testid="calc-option">
            <div className="flex items-center gap-2 flex-wrap"><b className="text-[16px] font-medium">{o.label}</b>{o.total && <Badge tone="neutral">{o.total.text}</Badge>}{o.unknown.length > 0 && <Badge tone="amber">{o.unknown.join(", ")} not stated</Badge>}</div>
            <table className="w-full text-[14px] mt-2"><tbody>{o.parts.map((p: any, i: number) => <tr key={i} className="border-t border-line align-top"><td className="py-1.5 pr-2">{p.itemId ? <Link className="underline underline-offset-2" href={`/evidence/${p.itemId}?q=${encodeURIComponent((p.quote ?? "").slice(0, 80))}`}>{p.label}</Link> : p.label}{p.quote && <div className="text-[13px] text-muted break-words">“{p.quote}”</div>}</td><td className="py-1.5 text-right mono whitespace-nowrap">{p.amount ?? "—"}</td><td className="py-1.5 pl-2 text-[13px] text-muted">{p.note}</td></tr>)}
              {o.total && <tr className="border-t-2 border-line"><td className="py-1.5 font-medium">Total</td><td className="py-1.5 text-right mono font-medium whitespace-nowrap">{o.total.text}</td><td /></tr>}</tbody></table>
            <ul className="mt-2 space-y-1">{o.checks.map((c: any, i: number) => <li key={i} className="text-[14px]"><Badge tone={STATUS[c.status].tone} className="mr-1.5">{STATUS[c.status].label}</Badge>{c.detail}</li>)}</ul>
            {o.history.length > 0 && <details className="mt-2 text-[13px] text-muted"><summary className="cursor-pointer">What changed: {o.history.length} earlier statement{o.history.length === 1 ? "" : "s"} replaced</summary><ul className="mt-1 space-y-1">{o.history.map((h: any) => <li key={h.id} className="break-words"><span className="line-through decoration-line-strong">{h.amount ?? h.date ?? h.name}</span> · {h.source.title}, {fmtDateTime(h.source.at)} · “{h.quote}” <Link className="underline underline-offset-2" href={`/evidence/${h.source.itemId}`}>original</Link></li>)}</ul></details>}
          </div>))}</div>
      </details>
    </section>
  );
}
function DraftEditor({ id, draft, version }: { id: string; draft: any; version: number }) {
  const [text, setText] = useState<string | null>(null); const [saved, setSaved] = useState(false); const [copied, setCopied] = useState(false);
  const save = useAction(async () => { await api(`/results/${id}/draft`, { body: { body: text ?? draft.body, version } }); setSaved(true); });
  return (
    <section aria-label="Draft" data-testid="draft-editor"><SectionTitle>Ready-to-edit draft. Nothing has been sent.</SectionTitle>
      <Card className="p-4 space-y-2"><p className="text-[14px]"><b className="font-medium">To:</b> {draft.to ?? "(choose a recipient)"} <span className="text-muted">· </span><b className="font-medium">Subject:</b> {draft.subject}{draft.edited && <Badge tone="neutral" className="ml-2">edited by you</Badge>}</p>
        <textarea aria-label="Draft text" className={cx(inputCls, "min-h-44 text-[15px]")} value={text ?? draft.body} onChange={(e) => { setText(e.target.value); setSaved(false); }} data-testid="draft-text" />
        <div className="flex gap-2 flex-wrap items-center"><Button variant="primary" busy={save.busy} disabled={text === null} onClick={() => save.run()} data-testid="draft-save">Save my edits</Button><Button onClick={async () => { try { await navigator.clipboard.writeText(text ?? draft.body); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* blocked */ } }}>{copied ? "Copied" : "Copy"}</Button>{saved && <span className="text-[14px] text-accent">Saved with this version. Rebuilding the answer makes a new version and keeps this one.</span>}</div>
        <WordingCheck text={text ?? draft.body} />
        {save.error && <ErrorBox error={save.error} />}</Card></section>
  );
}
/** A wording check for the draft, not a rewrite: it points at phrases that read as machine-written and leaves every change to you. */
function WordingCheck({ text }: { text: string }) {
  const tells = aiTells(text);
  return (
    <div className="rounded-lg bg-surface2 px-3 py-2.5 text-[14px] space-y-1" data-testid="wording-check" aria-live="polite">
      {tells.length === 0 ? <p className="text-muted">Wording check: nothing here reads as machine-written. It is an editor&apos;s checklist, not an AI detector.</p> : <>
        <p className="font-medium">Wording check: {tells.length} phrase{tells.length === 1 ? "" : "s"} to look at</p>
        <ul className="space-y-0.5" data-testid="wording-tells">{tells.map((t, i) => <li key={i}><b className="font-medium">“{t.phrase}”</b> <span className="text-muted">{t.why}. {t.hint}</span></li>)}</ul>
        <p className="text-muted text-[13px]">Nothing was changed. Rewrite them in your own words, or keep them.</p></>}
    </div>
  );
}

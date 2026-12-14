// Jarvis Today, inside Claude Code. READ-ONLY and LOCAL: it asks your own Jarvis (127.0.0.1) for the private brief and draws it.
// It registers no prompt or tool hooks, so it never sees what you type or what Claude does, and nothing it reads is ever sent to Claude.
const PANE = 'jarvis-today'
const PORTS = [3000, 3001, 3002, 3003, 3004]      // the launcher moves to the next port when 3000 is busy
const EVERY_MS = 60000

let base = null        // e.g. http://127.0.0.1:3000, once a Jarvis has answered
let snap = null        // { at, brief, today } or { error }
let busy = false

const getJson = async ($, url) => {
  const r = await $.http.fetch(url, { headers: { accept: 'application/json', cookie: 'jarvis_mode=personal' } })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return JSON.parse(r.text)
}

// A Jarvis answers /api/health with app: "jarvis". Anything else on a port is left alone.
const findBase = async ($) => {
  const fromEnv = await $.env.get('JARVIS_URL')
  const candidates = fromEnv ? [String(fromEnv).replace(/\/+$/, '')] : PORTS.map((p) => 'http://127.0.0.1:' + p)
  for (const c of candidates) {
    try { const h = await getJson($, c + '/api/health'); if (h && h.app === 'jarvis') return c } catch (_) { /* try the next */ }
  }
  return null
}

const refresh = async ($) => {
  if (busy) return
  busy = true
  try {
    if (!base) base = await findBase($)
    if (!base) { snap = { error: 'not running' }; return }
    const [brief, today] = await Promise.all([getJson($, base + '/api/brief'), getJson($, base + '/api/today')])
    snap = { at: Date.now(), brief, today }
  } catch (e) {
    base = null
    snap = { error: String((e && e.message) || e) }
  } finally {
    busy = false
    $.ui.invalidate('ui.render')
  }
}

// What the screen shows, kept apart from how it is drawn.
const summarize = (s) => {
  if (!s || s.error) return null
  const a = s.brief && s.brief.analysis
  const p = a && a.priorities && a.priorities[0]
  return {
    next: p ? { title: p.title, action: p.next, due: p.due ? p.due.label : null, relative: p.due ? p.due.relative : null } : null,
    priorities: ((a && a.priorities) || []).slice(0, 3).map((x) => ({ title: x.title, action: x.next, due: x.due ? x.due.label : 'no date', relative: x.due ? x.due.relative : '' })),
    decisions: (s.today && s.today.decisionsPending) || 0,
    review: ((a && a.review) || []).length,
    lead: a ? a.leadText : null,
    worker: !!(s.brief && s.brief.scheduler && s.brief.scheduler.workerActive),
    lastCheck: s.brief && s.brief.lastSuccessAt ? new Date(s.brief.lastSuccessAt) : null,
    hasBrief: !!a,
  }
}

export function register(on) {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'jarvis', description: 'Open the Jarvis Today pane (deadlines, decisions, sentences to check)' })
    refresh($)                                            // not awaited: the session starts at once
    $.clock.every(EVERY_MS, () => { refresh($) })
    return next(e)
  })

  on('command.run', { command: 'jarvis' }, async ($) => {
    await $.ui.open({ id: PANE, title: 'Jarvis Today', focus: true, closeOnEscape: true })
    refresh($)
    return {}
  })

  // One compact row above the prompt: the next thing due, and what is waiting for you.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const { Box, Text } = $.ui.resolve(e)
    if (!snap) return next(e)
    if (snap.error) return Box({ flexDirection: 'row', children: [Text({ dimColor: true, children: ['Jarvis: ' + (snap.error === 'not running' ? 'not running (node scripts/jarvis.mjs)' : 'unreachable') ] })] })
    const m = summarize(snap)
    const parts = [Text({ bold: true, children: ['Jarvis '] })]
    if (m.next) parts.push(Text({ children: [m.next.title + (m.next.due ? ' due ' + m.next.due : '') + (m.next.relative ? ' (' + m.next.relative + ')' : '')] }))
    else parts.push(Text({ dimColor: true, children: [m.hasBrief ? 'nothing due soon' : 'no brief yet'] }))
    if (m.decisions) parts.push(Text({ color: 'yellow', children: ['  · ' + m.decisions + ' decision' + (m.decisions === 1 ? '' : 's') + ' waiting'] }))
    if (m.review) parts.push(Text({ color: 'yellow', children: ['  · ' + m.review + ' sentence' + (m.review === 1 ? '' : 's') + ' to check'] }))
    if (!m.worker) parts.push(Text({ dimColor: true, children: ['  · no worker'] }))
    return Box({ flexDirection: 'row', children: parts })
  })

  // The pane: /jarvis
  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (e.requestId !== PANE) return next(e)
    const { Box, Text, Button, Link } = $.ui.resolve(e)
    const redraw = () => $.ui.invalidate('ui.render')
    const controls = Box({ flexDirection: 'row', columnGap: 3, children: [
      Button({ key: 'refresh', label: 'Refresh', hotkey: 'r', plain: true, onPress: () => { refresh($); redraw() } }),
      base ? Link({ key: 'open', href: base + '/open/private', label: 'Open Today in the browser' }) : Text({ dimColor: true, children: [' '] }),
    ] })
    if (!snap) return Box({ flexDirection: 'column', children: [Text({ children: ['Asking Jarvis…'] }), controls] })
    if (snap.error) return Box({ flexDirection: 'column', children: [Text({ bold: true, children: ['Jarvis is not reachable.'] }), Text({ dimColor: true, children: ['Start it with: node scripts/jarvis.mjs   (set JARVIS_URL if it is on another address)'] }), controls] })
    const m = summarize(snap)
    const rows = [
      Text({ bold: true, children: ['Today'] }),
      Text({ wrap: 'wrap', children: [m.lead || 'No brief yet. Open Today in Jarvis and press Build my first brief.'] }),
      Text({ children: [' '] }),
      ...(m.priorities.length ? m.priorities.map((p, i) => Box({ key: 'p' + i, flexDirection: 'column', children: [
        Text({ bold: true, children: [(i + 1) + '. ' + p.title + '   ' + p.due + (p.relative ? ' (' + p.relative + ')' : '')] }),
        Text({ dimColor: true, wrap: 'wrap', children: ['   ' + p.action] }),
      ] })) : [Text({ dimColor: true, children: ['Nothing is due soon.'] })]),
      Text({ children: [' '] }),
      Text({ color: m.decisions ? 'yellow' : undefined, dimColor: !m.decisions, children: [m.decisions ? m.decisions + ' decision' + (m.decisions === 1 ? '' : 's') + ' waiting for you (open Today to decide)' : 'No decisions waiting'] }),
      Text({ color: m.review ? 'yellow' : undefined, dimColor: !m.review, children: [m.review ? m.review + ' sentence' + (m.review === 1 ? '' : 's') + ' Jarvis could not classify (open Today to answer)' : 'No sentences to check'] }),
      Text({ dimColor: true, children: [(m.worker ? 'Worker running' : 'No worker running') + (m.lastCheck ? ' · last check ' + m.lastCheck.toLocaleTimeString() : '') + ' · read-only, local'] }),
      Text({ children: [' '] }),
      controls,
    ]
    return Box({ flexDirection: 'column', children: rows })
  })
}

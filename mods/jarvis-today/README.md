# Jarvis Today (a Claude Code mod)

A compact view of your private Jarvis inside Claude Code:
- **A band above the prompt**: your next deadline, plus "N decisions waiting" and "N sentences to check" when there are any.
- **`/jarvis`**: a pane with the day's lead sentence, the top three priorities with their next action, what needs you, the worker and last-check status, a Refresh button (`r`) and a link that opens private Today in the browser.

It refreshes once a minute. Jarvis's web Today page stays the main screen; this is the glance while you work.

## Try it (one session, nothing installed)
Start Jarvis (`node scripts/jarvis.mjs`), then in another terminal:
```bash
claude --plugin-dir ./mods/jarvis-today
```
Run `/plugin` to see it listed as an active mod, then `/jarvis`. Jarvis is found on `127.0.0.1` ports 3000 to 3004 (the launcher moves up a port if 3000 is busy). If it is somewhere else, set `JARVIS_URL=http://127.0.0.1:3207` before starting Claude Code.

## What it can and cannot do (read this before you use any mod)
A mod runs inside Claude Code with your permissions and is not sandboxed. This one is written to need very little, and you can check that yourself:
```bash
claude plugin validate ./mods/jarvis-today
```
- **It registers no prompt or tool hooks.** It never sees what you type or what Claude does. Its hooks are `session.start`, `command.run` (for `/jarvis`) and two `ui.render` hooks (the band and the pane).
- **Its only calls are** `$.http.fetch` (read-only GETs of `/api/health`, `/api/brief`, `/api/today` on 127.0.0.1), `$.env.get` (the one name `JARVIS_URL`), `$.clock.every`, `$.command.register`, and the UI calls. No files, no processes, no other network.
- **Nothing it reads is sent to Claude.** It draws the private brief on your screen only. Claude's own view of your Jarvis still goes through the connector and the share panel, which is deny-by-default.
- It only treats a port as Jarvis if `/api/health` answers `app: "jarvis"`.

Tested without Claude Code running: `tests/jarvis-today-mod.test.ts` drives the hooks with a stand-in for the mods API. Not yet tried in a live Claude Code session or the Desktop app.

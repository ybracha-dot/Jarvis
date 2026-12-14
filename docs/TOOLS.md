# Tools considered for Jarvis, and what was applied here

| Tool | Verdict | Applied |
|---|---|---|
| **Playwright** (Microsoft) | Use. | Already how Jarvis is checked: the browser suite (`npm run e2e`), the screenshots and `scripts/qa-inspect.ts` (axe, contrast, reachability, focus). Optional on your Mac: the Playwright plugin for Claude Code, so a session can open and click through Jarvis itself. Not added to the repo's config, because it would run a third-party package on first use. |
| **OmniRoute** | Skip. | Not used. It switches providers or accounts automatically, and routing subscription logins through a third-party program is the likeliest way to get an account flagged. |
| **Headroom** | Later, only if daily jobs get heavy. | Not used. A proxy that sees every prompt, for a small saving on ordinary chat. |
| **Humanizer** | Use the idea, not the skill. | `src/lib/plain-writing.ts`: a **wording check**, deterministic, no model. It points at stock machine-sounding phrases ("I hope this email finds you well", "it is important to note", "leverage", "seamless", "not just X but Y", too many em dashes) and changes nothing. It runs on every draft's editor (Result page, *Wording check*) and as a test over Jarvis's own screen text (`tests/copy.test.ts`). It is an editor's checklist, not an AI-detector bypass. |
| **Marketing Skills** | Not relevant. | Not used. |

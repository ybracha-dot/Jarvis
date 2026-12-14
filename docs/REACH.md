# Reaching you away from the desk (phone calls, safely)

Three rungs: the **dashboard** (you look), a **notification** (a quick yes or no), a **phone call** (urgent, or worth talking through). Settings → *Reaching you away from your desk*.

## What exists (nothing here places a call)
- **The plan**: every deadline shows the rung it has reached and why. Within `leadHours` (default 24) of a deadline that is not marked done or dismissed it is call-worthy; a week out is a notification; further is the dashboard. Calls are **off by default**; the quiet time you entered holds a call until it ends; a daily limit (default 2) stops the rest.
- **The briefing** (`POST /api/reach/packet`): the complete written script a phone voice needs. The voice on a call is a separate AI that cannot open your files, so every date, next step and source is in the text, along with what it must never claim (that anything was sent, submitted, paid or deleted) and that anything irreversible is confirmed by a tap in Jarvis, never by voice. It is addressed to you only.
- **Filing what you said** (`POST /api/reach/transcript`): paste a call transcript. Only your words are used (the voice's are ignored); each sentence goes through the ordinary capture path, so "I owe the TAMID team three pitch angles by Thursday" becomes a promise you can undo. A sentence asking for something irreversible ("email Dana the budget") is listed under *Needs your tap* and is **not** captured or acted on. Filing the same transcript twice files nothing twice.

## What is not built, and why
- **No calling service is connected.** Placing a call needs your account with a calling provider, paid credit, your phone number and an API key. Keep the key in a local settings file, never in a chat (it stays in the history and can place paid calls to anyone). Calls pass through the provider's servers (numbers, transcripts, recordings).
- Jarvis will only ever be set up to call **your own number**. AI-voice calls to other people need their prior express consent (FCC ruling, February 2024); cold calling is out of scope.
- A scheduled call only happens if the computer is on and the worker is running.
- A voice "yes" approving anything is deliberately not built. Today nothing in Jarvis is irreversible, and the rule is already encoded: irreversible requests are never done by voice.

## Tested
`tests/reach.test.ts` (7) and the `reach` browser journey (7 checks, axe clean).

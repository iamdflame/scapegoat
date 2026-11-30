# Goat 2492fd: the judge's click path on Fly.io, from a fresh browser, after a fix (30 November 2026, 00:43:18 to 00:46:20 UTC)

- `ledger.json`: the goat's public ledger as `/api/sin/2492fd` served it after the run (byte-identical to the copy read when it ended).
- `judge.txt`: `npm run judge -- https://sin-confessor-b6wbw.sprites.app --sin 2492fd`. It ends `All claims made PASS (1 skipped, not claimed by this deploy: The absolution record was filed in Box)`.
- `before-fix-6e3fe3.json`: the run this fix answers, the same check twenty minutes earlier, which failed.
- `no-page-5a8092.json` and `no-page-5a8092-confessor-status.txt`: a run with nobody watching, after the fix.

**The click path.** Fresh Chrome profile, `.apex/tools/clickpath.cjs`: home 200 at 2 s, "Watch one live", the goat's live ledger at 9 s, *Absolved.* on screen at 182 s, no console errors. Every outbound event comes after AMEN (00:43:42.309): `sent` 00:43:42.313, `answered_them` 00:44:01.933, `refused_them` 00:44:20.788.

**It slept.** Overbook Air waits before conceding. When the concession arrived, the Sprites API reported the goat's computer `warm`, which is paused, with no compute billed. The wake that read the concession records `asleepMs` 92,677: 92.7 s asleep, then woken by their reply. Its two earlier wakes were also read `warm`, after 4.1 s and 16.1 s.

**What failed first (goat 6e3fe3, 00:07:36).**
- **The failure.** The same click path timed out at 497 s.
- **How it stalled.** At 00:12:12, a read of the goat's `inbox.json` answered 503. The watch page's poll met a 503 too and stopped for good, because it took any page without its live marker as "done".
- **Why it froze.** With nothing polling, Fly.io paused the Confessor's own Sprite: its status read `cold` at 00:22:56, and a paused Sprite freezes every process in it. So the retry waited 4 min 9 s. The concession went out at 00:21:28, and the goat was absolved at 00:26:59, each only after an outside request woke the farm.

**The fix (commit `3abadb9`).**
- **Held awake.** While a sweep, a retry, Overbook Air's pause or a watched goat is in flight, the Confessor holds its own Sprite running through Fly's Tasks API on the Sprite's management socket. That needs no network, so its egress stays locked to the gateway. It releases the hold when idle, so it still sleeps between emails.
- **Sweeps it schedules itself.** A failed routing and Overbook Air's pause each schedule their own sweep.
- **The page keeps polling.** The watch page now keeps polling through an error.

**The fix holding with nobody watching (goat 5a8092, 00:38:24).**
- **The run.** A watch was started with `POST /watch`, and then nothing touched the Confessor's URL. It reached *Absolved.* in 2 min 45 s.
- **No help from outside.** AgentMail rings the farm only when a message is received. During Overbook Air's pause, the only ring came at its start, when the refusal landed (00:39:44 to 00:40:41 on the ledger). So the concession at the end of the pause was sent by the Confessor's own timer.
- **Its status.** Read from the control plane every 5 s, the Confessor was `running` from 24 s to 170 s, then `warm` once the arc ended.
- **One reading we can't explain.** A single reading at 19 s said `cold`. The service log shows no restart between the deploy (00:37:49) and the end of the run, and a cold pause ends the process.

What these files do not show:
- **A real company.** Overbook Air is our practice airline. No real company has answered a goat yet.
- **The hold itself.** The hold is not on any goat's ledger. Its evidence is the status file above, the service log, and the three tests added in `3abadb9`.
- **The drop-address line.** The canary records the drop address `overbook-claims.example` as failed (`EAI_AGAIN`). A `.example` name resolves nowhere, so that line proves nothing about the fence. The DNS control does: `fly.io` answered `EREFUSED` inside the sealed Sprite.

# Goat c01d09: the first live *Absolved.* on Fly.io (29 November 2026, 00:13:20 to 00:14:50 UTC)

- `ledger.json`: the goat's public ledger as `/api/sin/c01d09` served it after the run (byte-identical to the live endpoint).
- `judge-seed.txt`: `npm run judge -- https://sin-confessor-b6wbw.sprites.app --seed`, the run that started this goat. It ends `1 claim(s) FAILED`: the Box line, because Box is not connected on the live farm (the goat recorded `case_folder_off`) and the judge of that moment counted a claim this deploy does not make as a failure.
- `judge-recheck.txt`: the same goat, `--sin c01d09`, minutes later, after the judge learned to print such a claim as SKIP with its reason (commit `9704bf3`). Every claim the deploy makes passes.

What these files do not show: a sleep. The goat's waits between replies were 11 to 16 seconds, under the "about 30 seconds" idle window after which Fly.io pauses a Sprite, and the Sprites API's reading before each wake (`statusBefore`) was not yet recorded. Later goats record it, and Overbook Air now pauses before conceding so a practice goat sleeps once.

The canary lines record the drop address `overbook-claims.example` as "refused" (`EAI_AGAIN`): a `.example` name resolves nowhere, so that line proves nothing about the fence. The DNS control (`fly.io` answered `EREFUSED` inside the sealed Sprite) is the one that does; the sin records such a failure as "failed" since the same day.

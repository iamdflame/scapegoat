# Design review

Every round: what was shot, who judged it, the scores, what they said, and what changed. Judges are fresh agents that see only screenshots (no code), at maximum effort, scoring on the Awwwards criteria (Design 40%, Usability 30%, Creativity 20%, Content 10%) against anchors from the taste library: a Site of the Year (chungiyoo.com), a site at about the Honorable Mention floor (chaingpt.org, about 6.5) and an ordinary AI-built page for the same brief. Blind pairs put our capture against an award-winning site with the sides shuffled; the key stays out of the judges' folder.

The bar (studio skill): a trimmed jury mean of 7.5 or more with Design and Usability each 7.5 or more; blind pairs won or tied 4 of 10 on desktop and 2 of 5 on phone, and a clear win over the crowd-default mock; 2 of 3 fresh judges calling it a human studio's work; Lighthouse performance and accessibility 90 or more.

## Round 1 (28 November, the campaign rebuild, local captures)

**Blind pairs, desktop** (ours first, weighted):

| Against | Ours | Theirs | Result |
|---|---|---|---|
| daylightcomputer.com (SOTD/FWA) | 7.95 | 6.80 | won |
| jobyaviation.com (SOTD) | 7.40 | 6.85 | won |
| obsidianassembly.com (CSSDA) | 7.40 | 7.50 | lost by 0.10 |
| charlesleclerc.com (CSSDA) | 7.20 | 6.50 | won |
| the crowd-default mock | 7.95 | 5.85 | won clearly |

Caveat: our capture sat on the A side in all five boards, so position bias cannot be ruled out.

**Blind pairs, phone:** won 3 of 5. Superplastic 7.90 vs 5.40 (won), Poke 6.85 vs 7.15 (lost), the Getty's Gehry site 7.30 vs 5.50 (won), Tines 6.90 vs 7.90 (lost), Daylight 7.90 vs 7.70 (won).

**Jury and AI test (one judge):** 6.75 weighted (Design 6.5, Usability 6.5, Creativity 7.5, Content 7.0); the hero alone about 7.5. Verdict: an AI coding assistant steered by a strong brand idea, about 80% confident.

What they named, and what changed:
- Template chrome (middle-dot strings, mono step numbers, tracked-caps labels, raw key-value chips on the ledger): removed; labels are sentence-case captions; step numbers are set in the serif; the ledger says the fence's facts in plain sentences, with raw values one toggle away.
- The ledger's photograph printed another goat's ID on its ear tag: the band photographs are now the same images with the tag painted blank (design/tools/blank-tag.py), and the swinging tag beside the facts prints this goat's own Sprite.
- "Goat b665aa" mixed a serif and a mono: one typeface.
- Every section the same split (text left, goat right): the trick section now sets its headline behind the gate (a keyed cut-out of the fence still over the type); the hero now sets a giant headline behind the goat (a WebGL shader keys the hero's own video frames live and draws only the goat over the type).
- Icons in filled circles on the timeline: quiet ring markers.
- Phones: the email inside a tiny phone was unreadable (about 7px): each step now shows the real email at full size; the hero goat fades into the page; the copy pill is balanced and steps aside for forms.
- Imagery read as generated: one photographic grain over every photograph.
- The "Absolved" pill looked like the Copy button: now a quiet pill with a yellow check.

**Lighthouse (live, mobile then desktop):** performance 67 then 94 on mobile after the emails in the phones were loaded only when about to be seen (main-thread work 5.4 s to 2.5 s); desktop 98; accessibility 96 on both; best practices 100 and 96; SEO 100.

## Round 2 (28 November, live captures after round 1's fixes)

Pending: two fresh judges (art director, UX designer) on nine live captures.

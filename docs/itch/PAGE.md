# itch.io page

The page is live at https://josephparis.itch.io/sigil. As of 2026-12-25 it has an old build and no description, so these are edits to it.
Posting order, links and dates are in `docs/launch/posting-sheet.html`.
The uploaded build is the standalone target (`npm run build:itch`): no leaderboard, sign-in or feedback form.

## Fields
| Field | Value |
| --- | --- |
| Title | `Sigil` |
| Project URL | `sigil` (leave it; `scripts/itch-publish.mjs` targets it) |
| Short description | A roguelite card crawler built on Scoundrel by Zach Gage and Kurt Bieg. Forge your kit, pick Boons, face Trials you cannot see coming. |
| Classification | Games |
| Kind of project | HTML |
| Release status | Released |
| Pricing | No payments |
| Genre | Card Game |
| Tags | card-game, roguelike, roguelite, deckbuilding, singleplayer, turn-based, dungeon-crawler, dark-fantasy, solitaire (pick from itch's suggestions) |
| AI disclosure | Yes: **Code**, **Graphics** and **Text & Dialog** |
| Embed | 1280 x 900, fullscreen button on, mobile friendly on, auto-start off |
| Community | Comments on |
| Visibility | Public already |

AI disclosure: itch's staff say code from a language model counts, and the quality guidelines ask projects to tag it
(https://itch.io/t/4309690/generative-ai-disclosure-tagging and https://itch.io/docs/creators/quality-guidelines, read 2026-12-25).
Graphics is ticked because the spade skulls and the low and high stages of the other suits were drawn with an AI assistant.
Sound is left unticked: the music and bells are by people.

## Images (upload in this order)
`cover.png` (630x500) is the cover. Screenshots: `gameplay.gif`, `01-bow.png`, `02-forge.png`, `03-axe.png`,
`04-boon.png`, `05-trial.png`, `06-bane.png`, `07-binding.png`, `08-sanctuary.png`, `09-phone.png`.
`banner.png` (1200x400) is optional header art.

Every screen comes from a seeded run played by the simulator's careful policy, drawn by the real build.
Regenerate with `npm run itch:shots` (needs ffmpeg) and `node scripts/itch-cover.mjs`. No leaderboard is pictured.

## Description
```
Sigil is a solo roguelite card game. It grew out of Scoundrel, the solo card game by Zach Gage and Kurt Bieg.

The room works like Scoundrel: four cards, you play three, and a weapon that has killed something can only swing at monsters that rank the same or lower.

What Sigil adds:

- The Forge. Between descents, add cards to your kit, upgrade them or remove them.
- New weapons the Forge can offer: a bow that spends arrows, an axe you can throw, and Gravebane and Houndsbane, which hit harder against spades and clubs.
- Boons. Pick one of three after each descent. It stays for the rest of the run.
- Blind Trials. Each descent can change the deck or the rules, and you find out which only when you arrive.
- A score for how well you played. Getting deeper and keeping your health pay, and so does killing monsters without losing any, more so in a row. A run that dies still scores. Speed only breaks ties.

Earn ten sigils to escape. There is a short guided tutorial. Plays in the browser with no account, saves on your device, and works on a phone.

This itch copy has no online leaderboards. High-score boards and the board for the Daily dungeon are at https://sigildeck.com/?utm_source=itch&utm_medium=referral&utm_campaign=launch06

Made with a lot of help from an AI coding assistant.
Music by Kevin MacLeod (incompetech.com), CC BY 3.0. Bells are public domain. Card icons by Lorc, Delapouite and Sbed (game-icons.net), CC BY 3.0, some modified. Skulls drawn for Sigil.
```

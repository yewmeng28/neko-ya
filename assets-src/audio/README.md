# Source recordings

Put the original recordings here, named by what they are:

| File | What |
|---|---|
| `purr.*` | one clean, steady purr, 5 seconds or more, no meowing, voices or music in it |
| `meow-1.*`, `meow-2.*`, `meow-3.*` | short single meows (different pitches are best) |
| `chirp-1.*` | optional: a trill or chirp |

Any format ffmpeg can read works (`.ogg`, `.mp3`, `.flac`, `.wav`). Then run `npm run audio:prepare` (see `docs/AUDIO.md`).

## Licences

Record every file here as you add it. Only use **CC0 / public domain**, or **CC BY** (and credit the author). Never anything marked NC or ND.

| File | Source (page URL) | Author | Licence | Credit needed? |
|---|---|---|---|---|
| `purr.ogg` | https://commons.wikimedia.org/wiki/File:Whiskers%27_purr_edit.ogg | Adam Cuerden, edited by X! | Public domain | no |
| `meow-1.oga` | https://commons.wikimedia.org/wiki/File:Meow_of_a_pleading_cat.oga | Heismark | Public domain | no |
| `meow-2.ogg` (optional) | https://commons.wikimedia.org/wiki/File:Meow.ogg | Dcrosby (English Wikipedia) | CC BY-SA 3.0 | **yes**, and the processed audio stays CC BY-SA 3.0 |
| `alt-purr.ogg` (optional, an alternative purr; the "alt-" name keeps the script from using it) | https://commons.wikimedia.org/wiki/File:Felis_silvestris_catus_purrs.ogg | Tobias Puderer | CC BY-SA 3.0 | **yes**, same |

Considered and not used: `Meow_normalized.opus` (the same Dcrosby recording as `Meow.ogg`) and `Meow_domestic_cat.ogg` by Smser (GFDL, awkward for audio shipped inside a game). The original list of links you collected is in `audio_sources.md`.

If a CC BY-SA file is used, credit the author in the game's credits and keep `public/audio/`'s derived file under the same licence.

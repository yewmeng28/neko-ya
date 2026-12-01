# Cat sounds: using real recordings

The game ships with **synthesised** purrs, mews and chirps (`src/game/audio/AudioSystem.ts`) so it is never silent, but synthesised cat sounds never sound real. When recordings are present in `public/audio/` the game plays those instead and keeps the synthesised ones only as a fallback.

## What gets played

- **Purr:** one recording, looped seamlessly for as long as a cat purrs. Petting intensity only *shapes* it: louder, brighter and slightly faster as he enjoys it more (`purrSampleParams` in `audioParams.ts`). It fades out smoothly when petting stops.
- **Meows and chirps:** several recordings; one is picked at random but never the same twice in a row, with a small random pitch and volume so repeats never sound identical.

## Getting recordings

Use **CC0 / public domain** recordings, or **CC BY** ones (credit the author in `assets-src/audio/README.md`). Never anything marked NC or ND. Wikimedia Commons has a good selection; this searches it and prints each file's licence and download URL:

```bash
search() { curl -s -A "asset-search/1.0" -G "https://commons.wikimedia.org/w/api.php" \
  --data-urlencode "action=query" --data-urlencode "format=json" \
  --data-urlencode "generator=search" --data-urlencode "gsrsearch=$1 filetype:audio" \
  --data-urlencode "gsrnamespace=6" --data-urlencode "gsrlimit=25" \
  --data-urlencode "prop=imageinfo" --data-urlencode "iiprop=url|mime|size|extmetadata" |
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const f of Object.values(JSON.parse(s).query?.pages??{})){const i=f.imageinfo?.[0],m=i?.extmetadata??{};console.log([f.title,i?.mime,((i?.size??0)/1024|0)+"KB",m.LicenseShortName?.value,(m.Artist?.value??"").replace(/<[^>]+>/g,"").slice(0,30),i?.url].join(" | "))}})'; }

search "cat purring"
search "cat meow"
```

Download the ones you choose into `assets-src/audio/` with the names in that folder's README (`purr.ogg`, `meow-1.ogg`, ...), and fill in its licence table.

## Preparing them

```bash
brew install ffmpeg          # once: reads any audio format
npm run audio:prepare
```

The script (`scripts/prepare-audio.mjs`) converts each file to mono, trims silence, normalises loudness, fades the ends of the one-shots, and bakes a seamless crossfaded loop into the purr. It writes small 16-bit WAV files and a `manifest.json` into `public/audio/` (WAV decodes everywhere, including iPhone Safari), and prints a report with warnings, for example if the "purr" has no clear 20-30 Hz pulse (so it probably is not a clean purr), is under 2 seconds, or a meow is very long. Commit `public/audio/`.

The signal processing is in `src/game/audio/sampleProcess.ts` and is unit-tested.

## Checking it in the game

Open the game with `?debug`: the audio line says `recorded: purr yes, 3 meow, 0 chirp` when recordings loaded, and `synthesised` when it is using the fallback. Remember audio only starts after the first tap.

## Notes

- I cannot listen to audio, so choosing which recordings sound best is a job for your ears. Tune `purrSampleParams` in `audioParams.ts` (how loud, how bright, how fast) and the crossfade in the script to taste.
- The eating crunches and pouring are still synthesised (small, brief sounds where it matters little).

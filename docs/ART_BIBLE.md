# Neko-ya Art Bible

Status: **v0.1 (placeholder phase).** Placeholders are drawn in code (`src/game/art/placeholders.ts`) following these rules, so real art can replace them under the same texture keys (`src/game/art/keys.ts`).

## Resolution and scale

| Item | Value |
|---|---|
| Logical canvas | 360 × 640 (portrait) |
| Environment tile | 16 × 16 px |
| Cat frame (Phase 1) | 32 × 32 px per frame, origin bottom-centre, feet on the last row (y = 31) |
| Customer frame | 24 × 40 px |
| Furniture | multiples of 8 px |
| Food/drink icon | 16 × 16 px |
| UI icon | 16 × 16 px |

Scaling: Phaser `Scale.FIT`, `pixelArt: true`, `roundPixels: true`. On an iPhone 16 Pro (402 × 874 pt) the scale is about 1.12×, which is not an integer, so edges can look slightly uneven. **Open item:** evaluate a taller logical canvas or integer scale with letterbox once we can see it on the device.

## Outlines and shading

- 1 px outline in dark chocolate `#3b2a20` on props and characters. Tiles have no outline.
- Two-tone shading: base + one shade + one highlight. No gradients, no anti-aliasing, no dithering.
- Light comes from the **top-left** (window side). Highlights on top and left edges, shade on bottom and right.
- Cats get a soft 1 px outline in `#5a4032` on dark fur so Kuro stays readable.

## Palette

| Name | Hex | Use |
|---|---|---|
| outline | `#3b2a20` | outlines, deep shadow |
| outlineSoft | `#5a4032` | soft outlines |
| cream | `#f6ead3` | walls, UI |
| creamShade | `#e8d6b5` | wall shade |
| honey | `#d9a05b` | floor, wood |
| honeyLight | `#eabf80` | wood highlight |
| walnut | `#8a5a3b` | furniture |
| walnutDark | `#6a4229` | furniture shade |
| terracotta | `#c2674a` | accents |
| dustyPink | `#e0a0a0` | accents, cushions |
| sage | `#8fae7e` | plants |
| sageDark | `#62855a` | plant shade |
| glass / glassLight | `#bfe0e6` / `#e3f3f5` | windows |
| lampGlow | `#ffd98a` | warm light |
| steel / steelDark | `#b9b4ad` / `#7d7770` | kitchen equipment |

Cat fur ramps (base / light / dark stripe), defined per cat in `src/game/art/cats/<cat>.ts`:

| Cat | Base | Light | Dark |
|---|---|---|---|
| Mochi (orange tabby) | `#e39a4a` | `#f0b46c` | `#b86a2e` |
| Yuki (planned) | warm white with blue-grey shade | | |
| Kuro (planned) | near-black with a lifted `#4a3b36` highlight | | |

Cream (`#f6ead3`) is used for muzzle, chest, belly and paws on all cats.

## Cat style (the chosen direction: "version 1")

**Side-view cat, 32 × 32, small head, simple eyes.** Two other directions were tried and set aside:

- A **front-facing "big face" cat** modelled on a few third-party pixel-art cat references the owner supplied (used only as style guidance; the images are not kept in the repo).
- A **mix** of the side-view body with that big head.

The owner preferred version 1: the mix's large glossy eyes read as unsettling, and the side-view animation was nicer. The 48 px drafts (`yawn.txt`, `happy.txt`) remain in `src/game/art/cats/mochi/` but are not loaded.

Version 1's rules:
- Side view, facing right; sitting, loaf, walk, relaxed (kneading) and belly-up poses.
- A small head with a narrow neck and a curved throat, upright ears with pink insides, and a cream muzzle and chest.
- Eyes are small dark dots with a single shine pixel (2 × 2 at most); closed eyes are short lines.
- Curled tail, tabby stripes on the back and forehead, cream paws and belly.
- Flat shading (base, light, stripe), dark 1 px outline.

## Cat animation: frame by frame (Phase 1)

Every cat action is a short sequence of **fully drawn 32 × 32 frames**. There is no puppet/part rigging, rotation or scaling of sprites: motion comes only from the drawings, as in traditional pixel animation.

- **Source of truth:** one text file per animation in `src/game/art/cats/<cat>/<anim>.txt`. Frames are separated by `---`, one character per pixel (legend in `src/game/art/frames.ts`). Text files diff well in git and can be edited in any editor.
- **Preview:** `node scripts/render-frames.mjs <cat> [scale]` writes `.preview/<cat>-frames.png`, a contact sheet of every frame, so art can be reviewed without running the game.
- **Runtime:** `art/atlas.ts` packs the frames into one atlas texture (`cat:<id>`, frame names `<anim>_<n>`) and registers a Phaser animation `<id>:<anim>` for each. `entities/CatSprite.ts` plays them.
- **Replacing with real art:** an artist can supply a PNG atlas using the same frame names (e.g. exported from Aseprite or Piskel); only the atlas builder changes. No game code does.
- Cats face right and are mirrored for left.
- Every frame keeps the feet on the bottom row so animations can be swapped without the cat jumping.

## Character proportions

Cats: chibi, a large head with small triangular ears, a curled tail, and a cream chest and muzzle. We establish the template for Mochi first and derive Yuki and Kuro from the approved drawings.

Customers: 3-head proportions, 24 × 40 px, simple palette swaps for variety.

## Animation conventions

- Frame rates: idle breathing 2–3 fps, walk 8 fps, petting reactions 6–10 fps.
- Blinks and other small details are their own short animations, played over the base loop by game code, rather than separate layers.
- State changes switch animation; they never restart the same animation every frame.

## UI style

Cream panels with a 1 px chocolate outline and terracotta accents, rounded by clipping corner pixels. Text in a pixel font (to be chosen and licensed; monospace in the placeholder phase). Icons are 16 × 16, same outline rule as props.

## Rules

1. Do not mix smooth vector art with pixel art.
2. No new colours outside the palette without updating this file.
3. Do not generate multiple cat designs until the Mochi template is approved.

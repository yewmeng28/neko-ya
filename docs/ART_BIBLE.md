# Neko-ya Art Bible

Status: **v0.1 (placeholder phase).** Placeholders are drawn in code (`src/game/art/placeholders.ts`) following these rules, so real art can replace them under the same texture keys (`src/game/art/keys.ts`).

## Resolution and scale

| Item | Value |
|---|---|
| Logical canvas | 360 × 640 (portrait) |
| Environment tile | 16 × 16 px |
| Cat frame (Phase 1) | 48 × 48 px per frame, origin bottom-centre, feet at y = 44 |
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

Cat fur ramps (added in Phase 1) are drawn from the same family: Mochi orange tabby, Yuki warm white with blue-grey shade, Kuro near-black with a lifted `#4a3b36` highlight.

## Character proportions

Cats: chibi, head about 40 % of body height, large eyes (2 × 3 px), small triangular ears, a visible tail that is animated independently of the body. One shared body template is recoloured and patterned per cat. We establish the template for Mochi first and derive Yuki and Kuro from it.

Customers: 3-head proportions, 24 × 40 px, simple palette swaps for variety.

## Animation conventions

- Frame rates: idle breathing 2–3 fps, walk 8 fps, petting reactions 6–10 fps.
- Tail, ears and eyes are separate layers where practical, so blinking and tail swishes do not multiply sprite-sheet frames.
- State changes switch animation; they never restart the same animation every frame.

## UI style

Cream panels with a 1 px chocolate outline and terracotta accents, rounded by clipping corner pixels. Text in a pixel font (to be chosen and licensed; monospace in the placeholder phase). Icons are 16 × 16, same outline rule as props.

## Rules

1. Do not mix smooth vector art with pixel art.
2. No new colours outside the palette without updating this file.
3. Do not generate multiple cat designs until the Mochi template is approved.

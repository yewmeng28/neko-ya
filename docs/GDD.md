# NEKO-YA — Game Design Document & Implementation Brief

**Working title:** Neko-ya (ねこや)  
**Tagline:** A little café, a lot of whiskers.  
**Genre:** Cozy pixel-art café-for-cats management / cat collection simulator  
**Platform:** Mobile-first web game / installable PWA  
**Primary device:** iPhone (Safari / Add to Home Screen)  
**Hosting:** GitHub Pages  
**Backend:** None required  
**Persistence:** Local-first, IndexedDB  
**Engine:** Phaser 3 + TypeScript  
**UI:** HTML/CSS where appropriate; avoid introducing React unless the interface genuinely needs it.

> **Revision, 2026-12-04: the concept is now a café *for cats*.** The guests are cats, and every dish, drink, seat and upgrade is made for them. The resident cats (Mochi, Yuki and Kuro to begin with) are the café's friends *and its staff*. Sections 1, 4, 5, 8, 9, 10, 11, 12, 14 and 16 were rewritten for this; the rest of the document is unchanged. Earlier drafts had human customers; none of that was built.
>
> **Status:** Phases 0 and 1 are implemented; Phase 2 is mostly implemented, and Phase 3 (visiting cats) is under way (see the status notes in section 14).

---

# 1. Vision

Neko-ya is a cozy Japanese-inspired café **for cats**. The player owns and runs a small café whose guests are cats: neighbourhood cats wander in, find a seat that suits them, order from a menu made for them (tuna, salmon, warm milk, catnip tea) and leave little gifts when they are happy. The food, the drinks, the seats and every upgrade are all designed around what a cat would love.

A few resident cats live at the café: Mochi, Yuki and Kuro to begin with. They are the player's friends, and they are also the café's **staff**: a host, a barista and a runner, each suited to their personality. Friendship with a resident decides how much they will take on.

The cats are the emotional centre of the game.

They should not feel like static decorations or collectible icons. They should feel like little creatures with their own personalities, moods, routines and reactions.

The player should be able to:
- Tap a cat to interact with it.
- Gently stroke its head and back.
- Rub its belly when it rolls over.
- Hear it purr in response to petting.
- Watch it roll onto its back, knead its paws, stretch and slow-blink.
- Feed it treats and play with it.
- Build a friendship with each cat over time.
- Discover each cat's individual personality and favourite interactions.
- Serve visiting cats what they are craving, and make their seats ever more comfortable.

The café management provides the long-term gameplay and progression, while the cats provide the charm and emotional connection that make players want to return.

## Design principles

1. **Cozy, not stressful.** No harsh penalties, aggressive timers or punishing gameplay.
2. **Cats come first.** Cat interactions must feel satisfying before management systems become complicated.
3. **Short, rewarding sessions.** Players should be able to make meaningful progress in 5–15 minutes.
4. **A living environment.** Resident and visiting cats should move and behave independently.
5. **Progression without pressure.** The café grows through active play, not by punishing players for being offline.
6. **Mobile-first.** Every interaction must be comfortable on an iPhone touchscreen.
7. **Offline-friendly.** The game should work without an account or backend.
8. **Made for cats.** The player is the unseen human who looks after the café; everything on the menu, every seat and every upgrade exists for the cats. Nothing is aimed at human customers, and nothing a cat shouldn't eat is ever served.

---

# 2. Technology and Architecture

## Recommended stack

- **Phaser 3:** Main game engine, scenes, sprites, animations, input and game logic.
- **TypeScript:** Strong typing and maintainable game systems.
- **Vite:** Development server and production bundling.
- **HTML/CSS:** Menus, settings, overlays and management interfaces where appropriate.
- **IndexedDB:** Persistent local game saves.
- **GitHub Pages:** Free static hosting.
- **Service worker:** PWA installation and offline asset caching.

Use stable, compatible versions of dependencies. Do not introduce unnecessary libraries or paid services.

## Architecture principles

Keep the code modular. Avoid putting all game logic inside one large Phaser scene.

Suggested structure:

```text
src/
  main.ts
  game/
    config.ts
    scenes/
      BootScene.ts
      PreloadScene.ts
      MainMenuScene.ts
      CafeScene.ts
    entities/
      Cat.ts
      VisitorCat.ts
      Furniture.ts
    systems/
      CatBehaviourSystem.ts
      PettingSystem.ts
      VisitorSystem.ts
      CafeManagementSystem.ts
      EconomySystem.ts
      ProgressionSystem.ts
      AudioSystem.ts
    data/
      cats.ts
      visitors.ts
      recipes.ts
      furniture.ts
      upgrades.ts
    ui/
      HUD.ts
      CatProfilePanel.ts
      SettingsPanel.ts
      Navigation.ts
    save/
      SaveManager.ts
      SaveSchema.ts
  assets/
    sprites/
    tilesets/
    ui/
    audio/
  styles/
public/
  manifest.webmanifest
  icons/
docs/
  GDD.md
  ART_BIBLE.md
  ASSET_MANIFEST.md
```

The exact structure can evolve, but preserve separation between:
- Rendering and animation.
- Game state and business logic.
- Cat behaviour and interaction.
- Visitor behaviour.
- Save/load functionality.
- UI presentation.

Game state should not depend on sprite objects. For example, a cat's friendship level should remain intact even if its Phaser sprite is recreated.

## Rendering

Use a consistent pixel-art resolution and scale the game to fit portrait mobile screens.

Recommended initial logical canvas:
- 360 × 640 pixels, or another suitable portrait resolution.
- Integer scaling where possible to keep pixel art crisp.
- Responsive layout for different iPhone screen sizes.
- Respect safe areas around the notch, Dynamic Island and home indicator.

Do not assume that all devices have the same aspect ratio.

---

# 3. Art Direction — Pixel Art Bible

## Overall style

Neko-ya should have a warm, charming, Japanese-inspired pixel-art aesthetic.

Visual references in terms of mood:
- Stardew Valley: warm, detailed environments.
- Eastward: expressive pixel-art character design.
- Animal Restaurant: cute cats and cozy café atmosphere.
- A Japanese kissaten: warm wooden furniture, soft lighting, plants and decorative details.

These are mood references only. Do not copy their characters, assets, layouts or distinctive artwork.

## Colour palette

Use a restrained, harmonious palette:

- Warm cream and off-white for walls and UI.
- Honey brown and walnut for furniture.
- Muted terracotta and dusty pink for accents.
- Sage green for plants.
- Warm yellow/orange for interior lighting.
- Dark chocolate brown for outlines and shadows.

The café should feel welcoming and warm rather than overly saturated.

## Pixel-art consistency

Create `docs/ART_BIBLE.md` before producing large amounts of artwork.

It must define:
- Logical sprite resolution.
- Pixel scale and outline thickness.
- Palette and colour usage.
- Lighting direction.
- Shading conventions.
- Character proportions.
- Animation frame dimensions.
- Environment tile dimensions.
- UI icon style.

All sprites should share the same visual language.

Do not mix pixel art with smooth vector illustrations or unrelated art styles.

## Initial visual assets

Prioritise the following assets:

1. Café interior background.
2. Floor and wall tiles.
3. Counter and kitchen stations (cat-height).
4. Cat-height tables, cushions and perches.
5. Windows and plants.
6. Cat beds and cushions.
7. Cat tree and scratching post.
8. Three initial cat sprites.
9. Visiting-cat variations (coats, markings, collars).
10. Cat-safe food and drink icons.

Use reusable sprite sheets and animation atlases where practical.

## Asset sourcing

Do not assume Claude Code has internet access.

If original art generation is insufficient, use free-to-use assets from sources such as:
- Kenney.nl
- OpenGameArt.org
- itch.io free asset packs

Check each asset's licence and attribution requirements before using it.

Keep an asset manifest documenting:
- Asset name.
- Source.
- Licence.
- Attribution requirements.
- Where it is used.

Do not use copyrighted game assets.

If an asset is unavailable, create a clearly labelled placeholder rather than silently substituting an unrelated visual.

**Important:** Do not generate a large collection of inconsistent cat sprites. Establish one visual style and a reusable cat sprite template first.

---

# 4. Core Gameplay Loop

A typical play session should follow this structure.

## Morning preparation

The player enters the café and:
- Checks on the resident cats, and says good morning to the staff.
- Refills the food and water bowls.
- Tidies up fur and crumbs if necessary.
- Stocks ingredients at the counter.
- Checks the café's comfort.

## Open the café

Visiting cats begin arriving.

They:
1. Wander in from the street.
2. Find a seat that suits them.
3. Order: a thought bubble shows what they are craving.
4. Wait, napping or washing a paw (they never lose patience).
5. Are served.
6. Enjoy the café, and the company of the other cats.
7. Leave a gift (fish coins or a little treasure) when they are happy, and go.

The player prepares orders at the kitchen counter and serves them (see section 8). As the café grows, the staff take over the routine orders.

## Spend time with the cats

Between orders, the player can:
- Pet cats.
- Feed them treats.
- Play with toys.
- Clean their surroundings.
- Discover their favourite activities.
- Take photographs.

## Close the café

At the end of a session:
- Collect the gifts.
- Review visitor happiness.
- Review the residents' happiness, friendship progress and how the staff did.
- Receive experience points.
- Unlock rewards where applicable.

## Upgrade

Spend fish coins on:
- Cat-height furniture and seating.
- Better kitchen equipment.
- Recipes and ingredients.
- Decorations.
- Additional seats.
- Cat facilities.
- Staff training.
- Café expansions.

The player can reopen the café whenever they wish.

### Avoid punishing offline progression

Do not implement aggressive real-time depletion.

Cats should not starve, become ill or lose friendship simply because the player has not opened the game for a few days.

The initial game should primarily progress while the player is actively playing.

### No impatience

A waiting cat never loses patience, storms off or leaves a bad review. Waiting cats nap, groom or watch the room. Time spent petting a resident cat or in the kitchen is never "neglect".

---

# 5. Cats — The Heart of Neko-ya

Cats must have individual personalities and recognisable behaviour.

## Initial cats

Start with three cats.

### Mochi
- Appearance: Orange tabby.
- Personality: Playful and affectionate.
- Favourite activity: Chasing feather toys.
- Favourite treat: Tuna.
- Special behaviour: Frequently rolls over for belly rubs.
- Role at the café: **Host and entertainer** (see "Staff" below).

### Yuki
- Appearance: White cat with blue or grey accents.
- Personality: Calm and slightly shy.
- Favourite activity: Sleeping near windows.
- Favourite treat: Salmon.
- Special behaviour: Slow-blinks when comfortable and gradually warms up to the player.
- Role at the café: **Barista**, once she trusts the player.

### Kuro
- Appearance: Black cat.
- Personality: Curious and mischievous.
- Favourite activity: Exploring shelves and hiding behind furniture.
- Favourite treat: Chicken.
- Special behaviour: Occasionally bats at objects and approaches the player unexpectedly.
- Role at the café: **Runner**.

These are initial character concepts. Keep cat definitions data-driven so additional cats can be added without rewriting the behaviour system.

## Visiting cats (the customers)

Cats from the neighbourhood wander in as customers. A visitor uses the **same behaviour system as a resident**: the same needs, personality traits and autonomous behaviours, so they nap, groom, wander and react to petting in the same way. They are generated from data (coat, markings, collar, personality, favourite order, preferred seat) so a new kind of visitor is mostly a data entry. Visitor types are listed in section 8.

A visitor does not need to be saved individually. A **regular** (a visitor who keeps coming back) is, and may be adopted (section 9).

## Staff

The resident cats double as the café's staff. Each role suits a personality, and the traits already in the game drive how well they do it.

| Cat | Role | What they do |
|---|---|---|
| Mochi | Host and entertainer | Greets arriving cats, puts shy visitors at ease, and entertains waiting cats with the feather wand, which raises their satisfaction. |
| Yuki | Barista | Brews drinks slowly but well, and naps by the window between orders. |
| Kuro | Runner | Carries dishes to tables fastest, and sometimes gets distracted by something to bat at (charming, never a penalty). |

Rules:
- **Friendship unlocks roles.** A trial shift at about two hearts, a skilled worker at about four. A shy cat takes the job only once she trusts the player.
- **Staff have skill levels,** which training (paid for with coins) raises.
- **Staff are paid in treats and naps, not coins.** They have energy like any cat, so they need feeding and resting, and they can be rotated. Looking after them is part of the game, never a punishment.
- **Staff automate the routine.** The player starts hands-on, and staff take over the common orders as the café grows, leaving the player free for petting and special requests.
- **Cosmetics:** aprons and hats are unlocked as upgrades. *Implemented:* six pieces (barista cap, chef hat, party hat, apron, bandana, bow tie) bought with fish from the staff cat's profile (a *wardrobe* button), one piece on one cat at a time, drawn over the cat and following his head frame by frame (found from the ear tips, `systems/CatAnchors.ts`; `ui/CosmeticOverlay.ts`). Saved (save version 6). Code: `systems/Wardrobe.ts`, `data/cosmetics.ts`.
- **Later:** adopted strays can become staff with their own specialities.

## Cat data model

Each cat should have:
- Unique ID.
- Name.
- Breed or appearance type.
- Personality.
- Friendship level.
- Happiness.
- Hunger.
- Energy.
- Favourite food.
- Favourite toy.
- Favourite interaction.
- Unlocked behaviours.
- Current behaviour.
- Position in the café.
- Animation state.
- Staff role and skill level (resident cats).

Separate persistent attributes from temporary runtime state.

## Cat needs

Use three simple needs initially:

**Hunger**
- Reduced gradually during active gameplay.
- Restored by feeding.

**Happiness**
- Improved by petting, playing and a comfortable environment.
- Reduced slightly if neglected during an active session.

**Energy**
- Restored by sleeping.
- Consumed by active behaviours.

These values should influence behaviour, not create stressful obligations.

Do not make hunger or happiness decrease significantly while the game is closed.

## Cat autonomous behaviour

Cats should not simply stand in one place waiting for input.

Implement a state-based behaviour system with behaviours such as:
- Idle.
- Walking.
- Sitting.
- Sleeping.
- Grooming.
- Playing.
- Exploring.
- Eating.
- Drinking.
- Looking around.
- Approaching the player.
- Interacting with furniture.
- Interacting with visiting cats.

Behaviour selection should consider:
- Personality.
- Current needs.
- Nearby furniture.
- Other cats.
- Available space.
- Recent interactions.

Add randomised idle animations and pauses so cats do not look mechanical.

Use weighted behaviour selection rather than completely random animation changes.

---

# 6. Signature Mechanic — Petting and Cat Interaction

This is the most important feature in the initial prototype.

It must feel delightful on an actual iPhone, not merely work technically.

## Interaction model

The player should be able to:
1. Tap a cat to select it.
2. See a subtle indication that the cat is selected.
3. Drag a finger gently over the cat to pet it.
4. Receive immediate visual and audio feedback.
5. Continue petting to trigger more affectionate reactions.

Use Phaser pointer events.

Implement sufficiently large invisible touch hitboxes around cats so they are easy to select on mobile.

Do not require pixel-perfect tapping.

## Petting zones

Support different interaction zones:

| Zone | Interaction | Reaction |
|---|---|---|
| Head | Head scratches | Eyes close, ears move, purring |
| Chin | Chin scratches | Head tilts upward |
| Back | Back strokes | Relaxed body animation |
| Belly | Belly rub | Paws wiggle, stronger purring |
| Paws | Paw interaction | Cat may gently grab or pull away |

The interaction should recognise approximate finger movement and location rather than requiring precise coordinates.

## Signature animations

Every cat should eventually support:

1. Idle breathing.
2. Blinking.
3. Sitting.
4. Walking.
5. Sleeping.
6. Grooming.
7. Stretching.
8. Rolling onto its back.
9. Kneading paws.
10. Head nudge.
11. Happy tail movement.
12. Playful reaction.

For the initial prototype, prioritise:
- Idle.
- Blink.
- Sitting.
- Sleeping.
- Head scratches.
- Back strokes.
- Belly-up roll.
- Kneading paws.

## Belly-up roll behaviour

This should be a memorable interaction.

When a sufficiently comfortable cat enjoys being petted:
1. The cat begins showing relaxed body language.
2. It rolls onto its back.
3. Its paws move playfully.
4. Its tail swishes.
5. The player can rub its belly.
6. Continued petting triggers stronger purring and happy animations.
7. Eventually, the cat rolls back into a comfortable resting position.

Not every cat should behave identically.

Mochi should roll over relatively frequently.

Yuki should require more trust and may initially avoid belly rubs.

Kuro may roll over unexpectedly but sometimes playfully grab the player's finger.

## Personality-specific reactions

A cat should not always react positively to every interaction.

Examples:
- Affectionate cats enjoy longer strokes.
- Shy cats may move away initially.
- Playful cats may grab a finger.
- Sleepy cats may stretch before going back to sleep.
- Mischievous cats may interrupt petting to play.

Reactions should be charming rather than frustrating.

## Friendship system

Each cat has a friendship level represented by five hearts.

Friendship increases through:
- Petting.
- Feeding favourite treats.
- Playing.
- Spending time nearby.
- Discovering preferred interactions.

Friendship rewards can unlock:
- New animations.
- More affectionate behaviour.
- Lap jumping.
- Unique reactions.
- Special cat photographs.
- Small personal stories.

Example:

**Mochi — Friendship 3/5**

- Loves: Ear scratches.
- Likes: Tuna treats.
- Favourite toy: Feather wand.
- Special behaviour: Sometimes rolls over for belly rubs.
- Next reward: Occasionally jumps onto the player's lap.

Friendship should be distinct from short-term happiness.

---

# 7. Audio Design

Audio is a major part of the cat interaction experience.

## Cat sound effects

Implement individual sound effects for:
- Soft purring.
- Strong purring.
- Meowing.
- Happy chirping.
- Surprised meowing.
- Eating.
- Drinking.
- Sleeping or breathing.
- Playing.

## Dynamic purring

Purring should respond to the player's interaction.

Suggested behaviour:
1. First successful pet: quiet purring begins.
2. Continued petting: purring gradually becomes louder.
3. Belly rub: stronger, more enthusiastic purring.
4. Stop petting: purring fades naturally.
5. Cat moves away: purring stops.

Avoid restarting the same sound effect every frame.

Use looping audio with controlled volume and smooth transitions.

## Background audio

Include:
- Gentle café background music.
- Soft café ambience.
- Occasional environmental sounds.
- Cat sounds.

Provide separate volume controls for:
- Music.
- Ambient sounds.
- Cat sounds.

## iPhone audio compatibility

iOS Safari generally requires audio to be unlocked through a user interaction.

Implement an audio-unlock mechanism on the first appropriate tap or interaction.

Ensure:
- AudioContext is resumed after user interaction.
- Sounds do not play unexpectedly before audio is unlocked.
- Volume settings persist.
- Audio works after adding the PWA to the home screen.
- No unnecessary audio overlap occurs.

Test on a real iPhone.

---

# 8. Café Management

The café is run **for cats**. Every dish, drink and seat is made for them, and everything served is cat-safe: no chocolate, no coffee, no onion, and lactose-free milk.

Once the cat interaction prototype is working, café management builds on it. The cats' needs, personalities and behaviour are already in place; visiting cats reuse all of them.

## Visitor lifecycle

Each visiting cat should:
1. Wander in from outside.
2. Enter.
3. Find an available seat that suits their personality (see section 10).
4. Sit down.
5. Order: a thought bubble shows what they want.
6. Wait. They nap, groom or watch the room, and never leave angry.
7. Receive their order.
8. Enjoy their visit, and the company of the other cats, residents included.
9. Leave a gift.
10. Leave.

Visitors have simple state machines on top of the existing cat behaviour. Avoid overly complex pathfinding initially: use predefined walkable areas and simple movement targets (the café layout already provides these).

## Initial visitor types

| Visitor | Personality | Behaviour |
|---|---|---|
| Stray | Shy, cautious | Sits near exits and hiding spots, wants a quiet seat and simple food, warms up to regulars. Can be adopted over time. |
| Kitten | Playful | Chases toys, wants small portions and play, leaves small gifts quickly. |
| Elder cat | Slow, content | Wants a soft cushion and warm milk, stays a long time, leaves generous gifts. |
| Fancy cat | Particular | Wants premium dishes on a raised shelf, and gifts well when pleased. |
| Wanderer | Curious | Likes special menu items; new faces every day. |
| Regular | Familiar | Has a favourite order and a favourite seat; becomes a friend and may be adopted. |

Visitors have simple visual variations (coats, markings, collars) from the shared cat frames and palettes, and a few lines of dialogue (mews and thoughts).

## Visitor satisfaction

Influenced by:
- Waiting time (gently: a long wait only dulls the mood, never ruins it).
- Whether the order is right (a favourite is a delight).
- How well the seat suits their personality.
- Café cleanliness.
- The company of other cats and the resident staff.
- Menu variety.

Do not make satisfaction overly punishing. Satisfaction decides the size of the gift they leave.

## Initial menu

**Status: implemented as eighteen dishes** (six more combinations were added later: a grilled rice ball at level 2; chicken soup and a cat-grass latte at 3; custard taiyaki and a seared tuna bowl at 4; a smoky salmon chowder at 5, the last two through three stations). The six below are on the menu from level 1; six combinations join at levels 2 and 3 (seared salmon, chicken skewer, catnip milk tea at level 2; salmon broth, salmon rice bowl, cat-grass smoothie at level 3). Food, drinks and snacks are prepared differently and with their own tools: food on the cutting board (slice) and the grill (sear), drinks in the saucepot (warm, simmer, whisk), the tea kettle (steep) and the mixer (blend), snacks in the taiyaki iron (bake). A dish may be a *combination* that passes through several stations in turn (a rice bowl is simmered in the pot, then its salmon is sliced on the board; a milk tea is steeped in the kettle, then whisked with milk in the pot), and may use several ingredients. Visitors only order what is on the menu at the café's level. Code: `data/recipes.ts`, `data/menu.ts`, `systems/Kitchen.ts`.

Start with six cat-safe items:

| Item | Category |
|---|---|
| Tuna Tartare | Food |
| Salmon Bites | Food |
| Chicken Morsels | Food |
| Warm Milk (lactose-free) | Drink |
| Catnip Tea | Drink |
| Fish Taiyaki | Snack |

The residents' favourite treats (tuna, salmon, chicken) are on the menu, so favourites connect the café to the cats' friendship. Keep recipes data-driven. Later additions: cat-grass smoothie, bonito-flake rice ball, cream pudding, seasonal specials.

## The kitchen screen (preparation)

Preparation has its own screen, built the same way as the cat play screen. Tapping the counter zooms the camera in on it and opens a close-up "kitchen counter" scene with a back button.

- **Order tickets** along the top, each with the ordering cat's portrait.
- **Stations**, one per kind of recipe, each a short 3 to 6 second interaction rather than a cooking simulation:
  - Fish board: tap to slice (tuna, salmon).
  - Milk pot: pour, heat, tap when it steams (warm milk).
  - Tea kettle: add leaves, steep, pour (catnip tea).
  - Taiyaki iron: press and flip.
- **A serving shelf** where finished dishes wait.

Rules:
- No failure states and almost no timers. Orders queue and wait patiently, and half-made dishes wait for their next station. Only two steps are timed (see "Timed steps" below), and staff are never timed.
- Keep it simple enough to implement quickly.
- Every action is animated with pixel props (a knife and a whole fish, a milk jug and a glass pot, steam and bubbles, a teapot that steeps, a grill with flames, a mixer, a taiyaki iron); see `ui/StationArt.ts`. The animations are driven by a pure `ArtState` worked out from the job (`systems/ArtState.ts`), and play by themselves when a staff cat is making the dish.
- The staff appear at the counter: Yuki brews as a barista, and as staff gain skill they prepare the routine orders themselves.

## Serving

Back in the café, tap a waiting cat who has a ready dish to deliver it (the matching dish is taken from the serving shelf). Later, the runner carries dishes to tables for the player.

# 9. Economy and Progression

## Currency

Use **fish coins** (called "coins" in code) as the primary currency.

Cats never hand over money. They leave **gifts**: a few fish coins, or a little treasure (a shiny button, a feather) that is worth coins.

Earn coins through:
- Gifts from happy visitors, in proportion to how happy they are.
- Bigger gifts from regulars and from cats who are fond of the café.
- Café milestones.
- Special visitors.
- Daily active-play rewards, if appropriate.

Spend coins on:
- Cat-height furniture and seating.
- Recipes and ingredients.
- Kitchen equipment.
- Cat facilities.
- Decorations.
- Staff training.
- Café expansions.

Avoid introducing premium currency or real-money purchases in the initial game.

## Experience and levels

The café gains experience from:
- Serving visitors.
- Discovering recipes.
- Improving visitor happiness.
- Caring for the resident cats.
- Completing milestones.

Level-ups unlock:
- New furniture.
- Recipes.
- Cats (new visitor types).
- Café features.
- Room expansions.
- Staff roles.

## Staff upkeep

Staff are paid in treats and naps, not coins (section 5). Keeping them fed, rested and fond of the player is the "wage". Training them costs coins.

## Adoption

Visitors can become residents.

The player can:
1. Notice a shy visitor or a stray outside.
2. Leave their favourite food.
3. Gradually build trust.
4. Discover their personality.
5. Eventually adopt them as a resident (who may later take on a staff role).

Some rare cats may require particular furniture, café levels or environmental conditions.

Do not make adoption dependent on real-world waiting periods.

# 10. Furniture and Decoration

Everything is made for cats. Furniture is both decorative and functional: it decides which seats visitors can use, how comfortable they are, and how happy and rested the residents are.

Initial examples:

| Furniture | Effect |
|---|---|
| Cat-height table ("tuna bar") | A dining seat at the right height for visitors |
| Raised dining shelf | A premium seat that fancy cats love |
| Soft cushion | Comfortable for elders; improves energy recovery |
| Igloo bed | An enclosed seat where shy cats and strays feel safe |
| Window perch | A sunny seat that attracts curious cats (Yuki's favourite) |
| Cat tree balcony | High seats for playful cats like Kuro; improves happiness |
| Scratching post | Provides cat entertainment |
| Food bowl | Allows feeding |
| Water bowl | Allows drinking |
| Cat bed | Provides a sleeping location |
| Aquarium ("fish TV") | Improves visitor satisfaction |
| Cat-grass planter | Improves atmosphere, and is a snack |

**Seat preferences.** A cat's personality (and later age) decides which seats they like: shy cats prefer enclosed igloos, playful ones high perches, elders soft cushions. A seat that matches raises satisfaction, so upgrades have a purpose beyond looks.

Furniture should be represented by reusable data definitions.

Eventually allow:
- Placement.
- Rotation where appropriate.
- Moving.
- Removal.
- Different floor types.
- Different wall styles.
- Multiple room layouts.

Do not implement a complicated drag-and-drop furnishing editor in the first milestone.

The placeholder counter, coffee machine, tables and chairs in the current café scene are stand-ins from the earlier concept and will be redrawn at cat height.

---

# 11. Expansion Roadmap and Future Content

The game should have a clear progression path.

## Level 1 — Little Café

- One room.
- Two cat-height tables.
- One counter with a small kitchen.
- Three resident cats, who are also the first staff, plus visiting cats.
- Basic menu.
- Basic cat facilities.

## Level 2 — Growing Café

- More seating.
- Additional cats.
- Expanded menu.
- More furniture.
- Better kitchen equipment.

## Level 3 — Cat Garden

- Outdoor garden.
- New visitors.
- Garden decorations.
- New cats.
- Outdoor seating.

## Level 4 — Neko-ya Wonderland

- Multiple rooms.
- Premium facilities.
- Rare cats.
- More elaborate decoration.
- Special visitor events.

## Future biome expansions

Treat these as future content packs, not initial implementation requirements.

Potential areas:
- Tundra: snowy environment and winter-loving cats.
- Savannah: warm colours and exotic garden.
- Marshland: water features and lush plants.
- Floating Island: clouds, mountains and fantasy decorations.
- Fairy Forest: glowing plants and magical atmosphere.

Each biome should introduce:
- Unique visual assets.
- New furniture.
- New cats.
- Special visitors.
- Environmental interactions.

## Future features

- Cat scrapbook and photo mode.
- Seasonal events: cherry blossom, summer festival, Halloween, Christmas.
- Souvenir shop: plushies, postcards and keychains.
- Regular visitors with personal stories.
- Cat adoption stories.
- Additional recipes.
- More staff roles, and adopted strays as staff.
- Multiple café locations.

Keep these out of the MVP unless the core game is already polished.

---

# 12. UI and User Experience

## Main screen

The main screen should be the café itself.

The player should see:
- Cats moving around.
- Visiting cats arriving and sitting.
- Furniture and decorations.
- The counter and kitchen.
- A compact HUD.

The café should feel alive even when the player is not touching anything.

## Main navigation

Use four primary sections:

1. **Café** — Main gameplay.
2. **Cats** — Cat collection, profiles, friendship and the staff roster.
3. **Shop** — Furniture, upgrades and recipes.
4. **Album** — Cat photographs and discoveries.

## HUD

Keep the main HUD compact.

Display:
- Café level.
- Coins.
- Cats currently in the café.
- Navigation.

Do not cover the café or cats with large UI panels.

## Kitchen screen

Reached by tapping the counter in the café (not a navigation tab). See section 8 for what is on it: order tickets, preparation stations and the serving shelf, with a back button in the thumb zone.

## Cat profile panel

When selecting a cat, show:
- Name.
- Portrait.
- Friendship hearts.
- Happiness.
- Hunger.
- Energy.
- Favourite treat.
- Favourite toy.
- Personality description.
- Interaction options.

Use a friendly, illustrated visual style.

## Settings

Include:
- Music volume.
- Ambient volume.
- Cat sound volume.
- Audio mute.
- Animation preferences if needed.
- Export save.
- Import save.
- Reset game, with confirmation.

---

# 13. Save System and PWA

## Local persistence

Use IndexedDB for persistent game state.

The save should include:
- Player progression.
- Coins and experience.
- Café level.
- Owned furniture.
- Furniture placement.
- Unlocked recipes.
- Cat collection.
- Cat friendship.
- Cat needs.
- Current café state.
- Settings.

Implement a versioned save schema.

Include migration handling so future updates do not invalidate older saves.

## Backup and restore

Provide manual JSON export and import.

The player should be able to:
- Export their save to a JSON file.
- Import a previously exported save.
- Receive clear validation errors if the file is invalid.
- Confirm before overwriting an existing save.

Do not store important progress only in browser localStorage.

## PWA requirements

- Installable through iPhone Safari's Add to Home Screen.
- App icon and theme colours.
- Offline functionality after initial loading.
- Service worker caching for game assets.
- Portrait-oriented mobile layout.
- Touch-friendly controls.
- No account or login.
- No paid backend.

Use relative asset paths and configure Vite's base path correctly for GitHub Pages project deployment.

---

# 14. Implementation Roadmap

Build in phases. Each phase must result in a working, testable build.

Do not implement all systems at once.

## Phase 0 — Project foundation and art direction

**Status: implemented.**

Objectives:
- Initialise the TypeScript + Phaser + Vite project.
- Configure GitHub Pages deployment.
- Configure mobile viewport and PWA basics.
- Establish the pixel-art art bible.
- Create a basic café scene.
- Implement responsive portrait scaling.

Deliverables:
- Project runs locally.
- Project builds successfully.
- GitHub Pages deployment works.
- Basic café environment is visible on an iPhone.
- Art direction is documented.

Acceptance criteria:
- No major layout issues on iPhone.
- Pixel art remains crisp.
- Safe areas are respected.
- No horizontal scrolling.

## Phase 1 — Cat interaction prototype

**Status: implemented** (awaiting real-phone tuning).

**This is the most important early milestone. Prioritise quality over feature quantity.**

Build one cat, initially Mochi.

Implement:
- Cat sprite.
- Idle animation.
- Blinking.
- Sitting.
- Walking.
- Head scratches.
- Back strokes.
- Belly-up roll.
- Paw movement.
- Kneading.
- Purring.
- Meowing.
- Audio unlock.
- Touch hitboxes.
- Basic cat selection.

The prototype should have a simple café background.

Do not implement visiting cats, the kitchen or the economy yet.

Acceptance criteria:
- Player can select the cat reliably using touch.
- Player can pet the cat using a finger drag.
- Different petting zones trigger different reactions.
- Cat can roll onto its back.
- Continued belly rubbing triggers a distinct response.
- Purring starts, changes intensity and fades naturally.
- The cat can return to idle behaviour.
- Interaction works on a real iPhone in Safari.
- Audio works after the first user gesture.
- The experience feels pleasant rather than mechanical.

**Do not move on until this phase is genuinely enjoyable.**

## Phase 2 — Cat behaviour and collection

**Status: implemented** (awaiting real-phone tuning): Yuki and Kuro, personalities, needs, feeding, playing with the feather wand, friendship hearts and saving (including optional cloud saves), the cat profile panel and the initial adoption system.

**In-game guide:** a short paged "how to play" (nine cards) reached from the title screen and a **?** in the café. Its text is in `data/guide.ts`, and a test keeps it honest: every button it names must exist in the UI, and each page must fit on one card. Code: `ui/GuidePanel.ts`.

**Cat profile panel:** a card for any resident (portrait, name, role, hearts, happiness, fullness, energy, favourite treat, toy and activity, personality), reached from the play screen's *profile* button or the *cats* roster in the café. The roster lists the residents and the regulars. What it shows is worked out in `systems/Profile.ts`.

**Adoption:** a stranger who leaves at least 0.75 content is remembered as a *regular* with a name and a favourite dish (up to six are kept). Regulars return from time to time (45% of arrivals while some are known), usually ordering their favourite. Each visit adds trust (more for a happy visit, much more for the favourite dish); at 4 hearts a regular can be invited to stay, if the café has room (residents are capped at 2 plus the café level). They become a resident with the personality of their kind, their coat, and their favourite dish as their treat, starting at 2 hearts. Regulars and adopted cats are saved (save version 5). Not yet: a regular's own story lines, more than one favourite, adopted cats taking staff roles, and an album. Code: `systems/Regulars.ts`, `systems/Profile.ts`, `ui/CatProfilePanel.ts`.

Implement:
- Yuki and Kuro.
- Data-driven cat definitions.
- Personality differences.
- Autonomous behaviours.
- Cat needs.
- Feeding.
- Playing.
- Friendship.
- Cat profile panel.
- Initial adoption system.

Acceptance criteria:
- Cats behave independently.
- Personalities influence behaviour.
- Each cat has distinct reactions.
- Friendship persists after reloading.
- Cats can eat, sleep, play and interact with furniture.

## Phase 3 — Café environment and visiting cats

**Status: first slice implemented** (awaiting real-phone tuning): visitors arrive at random (a handful of kinds in several coats), walk up the aisle to a seat that suits them (soft cushions, quiet corners, table chairs), settle, order with a thought bubble, wait without ever becoming impatient (they watch the room or doze), and are served with a tap. They eat, linger, leave a gift of fish and walk out. Satisfaction is seat × dish × a gentle waiting mood. Since then: the kitchen, saved fish, petting visitors (a gentle pet cheers a seated cat, strays are shy the first time) and company (nearby cats lift a visitor's mood) have all been added. Code: `systems/Visitor.ts`, `systems/VisitorSpawner.ts`, `data/visitors.ts`, `data/menu.ts`.

Implement:
- Visitor spawning.
- Visitor movement.
- Seating, with personality-matched seat preferences.
- Ordering (thought bubbles).
- Waiting.
- Serving.
- Gifts.
- Visitor satisfaction.
- Basic dialogue.

Acceptance criteria:
- Visiting cats can enter and leave.
- Visitors find available seats, preferring ones that suit them.
- Orders are represented clearly.
- Player can serve visitors.
- Gifts are awarded correctly.
- Visitors do not become stuck or overlap excessively.
- Waiting visitors never become impatient or leave unhappy.

## Phase 4 — Kitchen, café management and economy

**Status: the kitchen screen, staff and the economy are implemented** (awaiting real-phone tuning): tap the counter in the café and the camera dives in to a close-up kitchen. Each visitor's order appears as a ticket with their portrait; tap it (or a station) to start. Four stations, each a short tap-and-wait recipe (fish board: slice; milk pot: pour, warm, pour out; tea kettle: add, steep, pour; taiyaki iron: press, bake, flip, bake, take out). Finished dishes wait on the serving shelf, and tapping the waiting cat in the café serves them from it. Nothing is timed except two steps (see below), and a missed step costs a little time, never the dish's ingredients. **Staff:** Yuki is the first staff cat. At 2 hearts she takes a trial shift (16 s a dish) and at 4 she is skilled (8 s): she stands at the counter and makes drink orders (warm milk, catnip tea) that have waited 3 seconds, so the player can always get there first. Working tires her a little; when tired or hungry she stops taking orders, naps or eats, and returns once recovered, always finishing a dish she has started. **Mochi is the host** (cheers arriving visitors, shy strays a little more) and **Kuro the runner** (carries a ready dish from the shelf to the waiting cat after a short delay); both need trust like Yuki, tire and get hungry, can be trained, and stand at their own posts. Staff code: `systems/Staff.ts`, `data/staff.ts`.

**Ways to act:** a step is one of five things: *tap* it a few times, *hold* the finger down (time counts only while it is down; pouring and pressing), *stir* by dragging a finger round the station (net rotation counts, so scribbling to and fro gets nowhere), *swipe* across it (slicing up and down, flipping upwards), or *wait* while it happens by itself. The wrong kind of action simply does nothing. Code: `systems/Prep.ts`, `data/recipes.ts`, and the gesture handling in `scenes/KitchenScene.ts`.

**Timed steps:** a tap step can carry a window (`timeout` in `data/recipes.ts`). Steaming milk not poured out in 4.5 s warms again; a taiyaki not flipped or taken out in 3.5 s starts afresh. The station's bar shows the time left and the station steams and glows when it is at risk. Staff are never timed.

**Economy: implemented** (awaiting real-phone tuning). Gifts of fish are the money; a dish uses ingredients (six, each a handful of portions; the shelves hold 8) which are restocked for fish at the kitchen's pantry. If the pantry is bare and the purse empty one portion is free, so the café can never stick. Four upgrades so far (bigger shelves twice, two levels of barista training). Serving earns experience (more from a happier cat); five café levels set how many cats may be in at once (2 to 6) and unlock visitor kinds (elders and wanderers at level 2, fancy cats at level 3). Fish, experience, stock and upgrades are saved (save version 3). Not yet: furniture and decoration purchases (Phase 5), recipes to discover, milestones, and daily rewards. Code: `systems/Economy.ts`, `data/ingredients.ts`, `data/upgrades.ts`. Code: `systems/Prep.ts`, `systems/Kitchen.ts`, `data/recipes.ts`, `scenes/KitchenScene.ts`.

Implement:
- The kitchen screen (zoom from the counter, order tickets, stations, serving shelf).
- Initial cat-safe recipes.
- Food and drink preparation.
- Inventory.
- Fish coins.
- Experience.
- Café levels.
- Basic upgrades.
- First staff roles (host, barista, runner), unlocked by friendship, with training.
- End-of-session summary.

Acceptance criteria:
- Orders consume appropriate ingredients.
- Successful orders earn gifts and experience.
- Upgrades persist.
- Staff roles unlock with friendship and can take over routine orders.
- Progression is balanced enough for a short play session.

## Phase 5 — Decoration and customisation

**Status: first slice implemented** (awaiting real-phone tuning). Furniture goes in eight fixed **slots** (two large table spots, four small floor spots, two window spots) rather than anywhere: simple on a phone, and the cats' routes are known to stay clear (a test fills every slot and checks). "Decorate" mode shows a marker on each slot; tapping one opens a panel to lift what is there, place something from the store, or buy (a new purchase goes straight into an empty slot). Nine pieces so far (the last two, a cat tree balcony and a cat-grass planter, need café level 2): tuna bar, raised dining shelf, soft cushion, igloo bed, window perch, scratching post (the residents' mood fades more slowly) and aquarium (visitors enjoy their stay a little more); some need a café level. Seat qualities (soft, quiet, enclosed, high, sunny, premium, table) come from the furniture and the slot, and visitor kinds like particular ones. Furniture in use cannot be lifted, and a resident standing where something is placed steps out of it. What is owned and where it stands is saved (save version 4). **Expanding the café (annex):** two purchases from the café's "expand" button (the annex room at level 2 for 80 fish, then a terrace corner at level 3 for 160). The annex is a second screen reached by an arrow at the edge of the café, with its own furniture spots (six, then nine), and each expansion makes room for one more guest at once and one more resident. Guests walk out of one room and into the other through a passage (a shared world: the annex lies to the right of the main room); the residents live in the main room. The same scene shows either room. Code: `data/cafeLayout.ts` (slots by room, `inboundRoute`), `systems/Room.ts`, `ui/ExpansionPanel.ts`.

**Residents use furniture too**: a free resident may walk to a free seat he likes (Yuki: sunny, quiet, enclosed and soft; Kuro: high, premium and sunny; Mochi: soft and table), sit or doze there for 14 to 30 seconds, and step down. A seat he has claimed cannot be taken by a visitor, or lifted. Touched, he hops down at once. Not yet: rotation and free placement, and floor and wall styles. Code: `systems/Room.ts`, `data/furniture.ts`, `ui/FurniturePanel.ts`.

Implement:
- Furniture shop (cat-height tables, cushions, igloo beds, perches, trees).
- Purchase and ownership.
- Furniture placement.
- Functional furniture effects, including seat preferences.
- Basic room customisation.
- Staff cosmetics.

Acceptance criteria:
- Purchased furniture persists.
- Furniture can be placed and moved.
- Cats use the furniture that suits them.
- Furniture effects are reflected in game state.

## Phase 6 — Save, PWA and polish

Implement:
- IndexedDB persistence.
- Save versioning and migration.
- JSON export/import.
- Offline support.
- PWA installation.
- Audio and settings.
- UI polish.
- Performance optimisation.

Acceptance criteria:
- Game state survives reloads.
- Save export/import works.
- Game launches offline after initial installation.
- Game works on iPhone Safari and installed PWA.
- No critical console errors.
- No major touch or audio issues.

## Phase 7 — Additional content

Only after the core game is stable:
- More cats.
- More recipes.
- More furniture.
- Garden expansion.
- Special visitors, more staff roles, and adopted strays as staff.
- Cat scrapbook.
- Seasonal events.
- Additional biomes.

---

# 15. Development and Testing Requirements

## Mobile testing

Test on an actual iPhone, not only desktop browser emulation.

Pay particular attention to:
- Touch input.
- Finger dragging.
- Audio unlock.
- Audio playback.
- Screen scaling.
- Safe areas.
- Performance.
- PWA installation.
- Offline startup.

## Performance

- Avoid unnecessarily large sprite sheets.
- Avoid excessive particle effects.
- Avoid expensive per-frame calculations.
- Use animation state changes rather than constantly restarting animations.
- Keep background activity lightweight.
- Ensure the game remains responsive on older supported iPhones.

## Code quality

- Use TypeScript types for important game entities.
- Keep game logic independent from rendering.
- Avoid monolithic scenes.
- Avoid unnecessary abstractions.
- Use reusable data-driven definitions for cats, recipes and furniture.
- Document non-obvious systems.
- Add tests for important pure business logic where practical.

## Development workflow

At the end of each phase:
1. Run the build.
2. Run relevant tests.
3. Fix errors before proceeding.
4. Summarise implemented features.
5. List outstanding issues.
6. Update project documentation.
7. Confirm the acceptance criteria.

Do not silently skip incomplete requirements.

---

# 16. Initial MVP Scope

The first complete playable version should contain:

**Cats**
- Three cats.
- Distinct personalities.
- Autonomous movement and idle behaviours.
- Petting, purring and belly-up roll.
- Feeding and playing.
- Friendship progression.

**Café**
- One room.
- Basic cat-height furniture.
- Visitor spawning and seating.
- Five visitor types.
- Six cat-safe menu items.
- The kitchen screen: basic order preparation and serving.
- Resident cats as staff (host, barista, runner), unlocked by friendship.

**Progression**
- Coins.
- Experience.
- Café levels.
- Furniture purchases.
- Basic cat adoption.

**Technical**
- IndexedDB save.
- JSON export/import.
- Installable PWA.
- Offline functionality.
- Mobile-first controls.

Do not attempt to build all future expansion features in the MVP.

---

# 17. Instructions to Claude Code — How to Start

You are acting as the lead game developer for Neko-ya.

Read this document in full and treat it as the source of truth for the project's design and implementation priorities.

Before writing substantial code:

1. Inspect the repository and identify its current structure.
2. If it is empty, initialise the project using the recommended stack.
3. Create `docs/GDD.md` containing this specification.
4. Create `docs/ART_BIBLE.md` describing the chosen pixel-art style.
5. Create `docs/ASSET_MANIFEST.md` to track assets and licences.
6. Propose the initial project structure.
7. Identify any technical risks, especially iPhone touch handling and audio playback.
8. Present a concise Phase 0 implementation plan.

Then begin implementation of Phase 0.

**Important development priorities:**

- Do not jump ahead to café management before the cat interaction prototype is enjoyable.
- Do not generate large quantities of artwork before establishing a consistent art direction.
- Do not use generic geometric shapes as final artwork. Temporary placeholders are acceptable during early development.
- Do not introduce a backend, authentication or paid service.
- Do not over-engineer the project.
- Do not implement future features prematurely.
- Prioritise actual iPhone usability over desktop convenience.
- Keep the game playable after every phase.

When implementing Phase 1, pay particular attention to the feel of petting. A cat that merely changes animation when tapped is not sufficient. The interaction should respond to the player's finger movement, show believable body language and produce satisfying purring audio.

If the required art or audio assets are unavailable, identify exactly what is needed and create a documented placeholder interface so assets can be replaced later without rewriting game logic.

**Start with Phase 0. Do not attempt to implement the entire game in one pass.**
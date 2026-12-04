> **Superseded.** This is the original brief, with human customers. The current design, a café *for cats*, is in [`docs/GDD.md`](docs/GDD.md).

# NEKO-YA — Game Design Document & Implementation Brief

**Working title:** Neko-ya (ねこや)  
**Tagline:** A little café, a lot of whiskers.  
**Genre:** Cozy pixel-art café management / cat collection simulator  
**Platform:** Mobile-first web game / installable PWA  
**Primary device:** iPhone (Safari / Add to Home Screen)  
**Hosting:** GitHub Pages  
**Backend:** None required  
**Persistence:** Local-first, IndexedDB  
**Engine:** Phaser 3 + TypeScript  
**UI:** HTML/CSS where appropriate; avoid introducing React unless the interface genuinely needs it.

---

# 1. Vision

Neko-ya is a cozy Japanese-inspired cat café simulator where the player owns and operates a small café filled with cats.

The player manages customers, prepares drinks and snacks, decorates the café, adopts new cats and gradually expands the business.

However, the cats are the emotional centre of the game.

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

The café management provides the long-term gameplay and progression, while the cats provide the charm and emotional connection that make players want to return.

## Design principles

1. **Cozy, not stressful.** No harsh penalties, aggressive timers or punishing gameplay.
2. **Cats come first.** Cat interactions must feel satisfying before management systems become complicated.
3. **Short, rewarding sessions.** Players should be able to make meaningful progress in 5–15 minutes.
4. **A living environment.** Cats and customers should move and behave independently.
5. **Progression without pressure.** The café grows through active play, not by punishing players for being offline.
6. **Mobile-first.** Every interaction must be comfortable on an iPhone touchscreen.
7. **Offline-friendly.** The game should work without an account or backend.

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
      Customer.ts
      Furniture.ts
    systems/
      CatBehaviourSystem.ts
      PettingSystem.ts
      CustomerSystem.ts
      CafeManagementSystem.ts
      EconomySystem.ts
      ProgressionSystem.ts
      AudioSystem.ts
    data/
      cats.ts
      customers.ts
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
- Customer behaviour.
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
3. Counter and coffee machine.
4. Tables and chairs.
5. Windows and plants.
6. Cat beds and cushions.
7. Cat tree and scratching post.
8. Three initial cat sprites.
9. Customer sprites.
10. Basic food and drink icons.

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
- Checks on the cats.
- Refills food and water bowls.
- Cleans up if necessary.
- Prepares ingredients.
- Checks the café's condition.

## Open the café

Customers begin arriving.

They:
1. Enter the café.
2. Find an available seat.
3. Place an order.
4. Wait for their food or drink.
5. Enjoy the café and interact with the cats.
6. Pay and leave.

The player prepares and serves orders.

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
- Collect earnings.
- Review customer satisfaction.
- Review cat happiness and friendship progress.
- Receive experience points.
- Unlock rewards where applicable.

## Upgrade

Spend earnings on:
- Furniture.
- Equipment.
- Recipes.
- Decorations.
- Additional seating.
- Cat facilities.
- Café expansions.

The player can reopen the café whenever they wish.

### Avoid punishing offline progression

Do not implement aggressive real-time depletion.

Cats should not starve, become ill or lose friendship simply because the player has not opened the game for a few days.

The initial game should primarily progress while the player is actively playing.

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

### Yuki
- Appearance: White cat with blue or grey accents.
- Personality: Calm and slightly shy.
- Favourite activity: Sleeping near windows.
- Favourite treat: Salmon.
- Special behaviour: Slow-blinks when comfortable and gradually warms up to the player.

### Kuro
- Appearance: Black cat.
- Personality: Curious and mischievous.
- Favourite activity: Exploring shelves and hiding behind furniture.
- Favourite treat: Chicken.
- Special behaviour: Occasionally bats at objects and approaches the player unexpectedly.

These are initial character concepts. Keep cat definitions data-driven so additional cats can be added without rewriting the behaviour system.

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
- Interacting with customers.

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

Once the cat interaction prototype is working, introduce café management.

## Customer lifecycle

Each customer should:
1. Spawn outside the café.
2. Enter.
3. Find an available seat.
4. Sit down.
5. Place an order.
6. Wait for service.
7. Receive their order.
8. Enjoy their visit.
9. Pay.
10. Leave.

Customers should have simple state machines.

Avoid overly complex pathfinding initially. Use predefined walkable areas and simple movement targets.

## Initial customer types

| Customer | Personality | Behaviour |
|---|---|---|
| Office worker | Busy | Prefers quick coffee |
| Student | Relaxed | Prefers affordable food |
| Cat enthusiast | Affectionate | Spends more time with cats |
| Tourist | Curious | Likes special menu items |
| Regular | Familiar | Has favourite drinks and cats |

Customers should have simple visual variations and dialogue.

## Customer satisfaction

Influenced by:
- Waiting time.
- Order accuracy.
- Café cleanliness.
- Furniture and comfort.
- Cat interactions.
- Menu variety.

Do not make satisfaction overly punishing.

## Initial menu

Start with six items:

| Item | Category |
|---|---|
| Iced Coffee | Drink |
| Matcha Latte | Drink |
| Strawberry Cake | Dessert |
| Taiyaki | Snack |
| Dango | Snack |
| Melon Pan | Snack |

Keep recipes data-driven.

## Food preparation

Use short, satisfying interactions rather than tedious cooking simulations.

Examples:
- Coffee: tap coffee machine, wait for brewing, collect.
- Matcha latte: select matcha, add milk, finish drink.
- Strawberry cake: select prepared slice and plate it.
- Taiyaki: select and serve.

The initial system should be simple enough to implement quickly.

Later, staff can automate common orders.

---

# 9. Economy and Progression

## Currency

Use coins as the primary currency.

Earn coins through:
- Customer orders.
- Tips.
- Café milestones.
- Special visitors.
- Daily active-play rewards, if appropriate.

Spend coins on:
- Furniture.
- Recipes.
- Equipment.
- Cat facilities.
- Decorations.
- Café expansions.

Avoid introducing premium currency or real-money purchases in the initial game.

## Experience and levels

The café gains experience from:
- Serving customers.
- Discovering recipes.
- Improving customer satisfaction.
- Caring for cats.
- Completing milestones.

Level-ups unlock:
- New furniture.
- Recipes.
- Cats.
- Café features.
- Room expansions.

## Adoption

New cats can arrive as strays outside the café.

The player can:
1. Notice a stray cat.
2. Leave food outside.
3. Gradually build trust.
4. Discover its personality.
5. Eventually adopt it.

Some rare cats may require particular furniture, café levels or environmental conditions.

Do not make adoption dependent on real-world waiting periods.

---

# 10. Furniture and Decoration

Furniture should be both decorative and functional.

Initial examples:

| Furniture | Effect |
|---|---|
| Cat tree | Improves cat happiness |
| Soft cushion | Improves energy recovery |
| Large window | Attracts curious cats |
| Premium table | Increases customer comfort |
| Aquarium | Improves customer satisfaction |
| Scratching post | Provides cat entertainment |
| Food bowl | Allows feeding |
| Water bowl | Allows drinking |
| Cat bed | Provides sleeping location |
| Indoor plant | Improves café atmosphere |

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

---

# 11. Expansion Roadmap and Future Content

The game should have a clear progression path.

## Level 1 — Little Café

- One room.
- Two customer tables.
- One counter.
- Three initial cats.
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
- Special customer events.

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
- Regular customers with personal stories.
- Cat adoption stories.
- Additional recipes.
- Staff hiring and automation.
- Multiple café locations.

Keep these out of the MVP unless the core game is already polished.

---

# 12. UI and User Experience

## Main screen

The main screen should be the café itself.

The player should see:
- Cats moving around.
- Customers entering and sitting.
- Furniture and decorations.
- The counter and kitchen.
- A compact HUD.

The café should feel alive even when the player is not touching anything.

## Main navigation

Use four primary sections:

1. **Café** — Main gameplay.
2. **Cats** — Cat collection, profiles and friendship.
3. **Shop** — Furniture, upgrades and recipes.
4. **Album** — Cat photographs and discoveries.

## HUD

Keep the main HUD compact.

Display:
- Café level.
- Coins.
- Current customer count.
- Navigation.

Do not cover the café or cats with large UI panels.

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

Do not implement customer management or the economy yet.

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

## Phase 3 — Café environment and customers

Implement:
- Customer spawning.
- Customer movement.
- Seating.
- Ordering.
- Waiting.
- Serving.
- Payment.
- Customer satisfaction.
- Basic dialogue.

Acceptance criteria:
- Customers can enter and leave.
- Customers find available seats.
- Orders are represented clearly.
- Player can serve customers.
- Revenue is awarded correctly.
- Customers do not become stuck or overlap excessively.

## Phase 4 — Café management and economy

Implement:
- Initial recipes.
- Food preparation.
- Inventory.
- Coins.
- Experience.
- Café levels.
- Basic upgrades.
- End-of-session summary.

Acceptance criteria:
- Orders consume appropriate ingredients.
- Successful orders award coins and experience.
- Upgrades persist.
- Progression is balanced enough for a short play session.

## Phase 5 — Decoration and customisation

Implement:
- Furniture shop.
- Purchase and ownership.
- Furniture placement.
- Functional furniture effects.
- Basic room customisation.

Acceptance criteria:
- Purchased furniture persists.
- Furniture can be placed and moved.
- Cats can interact with selected furniture.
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
- Special customers.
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
- Basic furniture.
- Customer spawning and seating.
- Five customer types.
- Six menu items.
- Basic order preparation and serving.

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
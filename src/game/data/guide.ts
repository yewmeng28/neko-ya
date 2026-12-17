/**
 * The in-game guide: a few short pages, shown from the title screen and from the café. Plain text, so it can be checked
 * (see guide.test.ts keeps it honest: every button and screen it names must exist, and each page must fit on one card).
 */
export interface GuidePage {
  title: string;
  /** Short paragraphs; the panel wraps them. */
  body: string[];
}

export const GUIDE: GuidePage[] = [
  {
    title: 'Welcome to Neko-ya',
    body: [
      'A little café for cats. Neighbourhood cats drop in for a bite, and three cats live here: Mochi, Yuki and Kuro.',
      'There is no rush. Guests never leave unhappy, and nothing is lost by taking your time. Only two dishes in the kitchen are timed, and if you miss one you simply try again.',
      'Your progress saves by itself.',
    ],
  },
  {
    title: 'Your cats',
    body: [
      'Tap a cat in the café to zoom in. Drag a finger over his head, chin or back to pet him. Slow strokes feel best.',
      'He may roll over for a belly rub. Try the wand for play, or a treat when he is hungry.',
      'Petting earns hearts. Tap "profile" to see his hearts, mood and favourites.',
    ],
  },
  {
    title: 'Visitors and orders',
    body: [
      'Cats arrive, pick a seat that suits them and show a thought bubble with what they would like.',
      'They wait happily and never leave on their own. A seat they like, the dish they ordered, a pet and other cats nearby all make them happier, and a happier cat leaves a bigger gift of fish.',
      'Tap a seated visitor who is not being served to give them a gentle pet. Strays are shy the first time.',
    ],
  },
  {
    title: 'The kitchen',
    body: [
      'Tap the counter to go into the kitchen. Tap an order, then its station, and do what it asks: tap, hold your finger down to pour or press, drag in circles to stir, swipe up and down to slice, or flick up to flip.',
      'Some dishes are combinations that visit two or three stations, and a half-made dish waits for you.',
      'Two steps are timed, so watch the bar: steaming milk cools if you do not pour it out, and taiyaki starts again if you miss the flip or the take-out. Staff are never timed.',
      'Finished dishes wait on the serving shelf. Back in the café, tap the waiting cat to serve them.',
    ],
  },
  {
    title: 'Staff',
    body: [
      'Cats you have won over can work for you: Yuki as barista (she brews drinks), Mochi as host (he cheers arriving guests) and Kuro as runner (he carries ready dishes to the waiting cats). 2 hearts for a trial shift, 4 for skilled.',
      'They tire and get hungry like any cat, so they rest and eat, then return. You can buy them training in the "pantry".',
      'Open a staff cat\'s profile and tap "wardrobe" for hats, an apron, a bandana or a bow tie.',
    ],
  },
  {
    title: 'Fish and the pantry',
    body: [
      'Visitors leave fish as gifts. Dishes use ingredients: open the "pantry" in the kitchen to restock and buy upgrades.',
      'Upgrades there include bigger shelves and training for your staff. If you run out of fish, a portion is on the house.',
      'Serving visitors raises the café level, which brings room for more cats, new kinds of visitor and new dishes.',
    ],
  },
  {
    title: 'Decorating',
    body: [
      'Tap "decorate", then a spot, to place, lift or buy furniture: cushions, igloos, perches, tables, a cat tree, a scratching post and more.',
      'Cats have tastes. Strays like igloos and quiet corners, kittens high perches, elders soft cushions, fancy cats the raised shelf.',
      'The residents hop onto furniture they like too.',
    ],
  },
  {
    title: 'Expanding the café',
    body: [
      'Tap "expand" to spend fish on an annex: a second room beside the café, with more spots for furniture and room for more guests and resident cats.',
      'Once it is built, an arrow appears at the right edge of the café. Tap it to walk through to the annex, and the arrow there brings you back. Guests sit in both rooms, and you can decorate and serve in either.',
    ],
  },
  {
    title: 'Regulars and adoption',
    body: [
      'A visitor who has a lovely time may be remembered by name and return. Serve their favourite dish to win their trust faster.',
      'Open "cats" to see everyone. Once a regular is fond enough, and the café has room, you can "invite to stay" and they become a resident.',
    ],
  },
  {
    title: 'Sound and settings',
    body: [
      'Tap the gear at the top-left of the café to set the volume of the café music, the ambience and the cat sounds, or to mute everything. Your choices are remembered.',
      'The same screen can reset the café to the very start. It asks you twice, and it cannot be undone.',
    ],
  },
  {
    title: 'Saving',
    body: [
      'The game saves on your device automatically, even if you close it.',
      'To keep your café on another phone, use "account & saves" on the title screen: sign in, or export and import a save file.',
      'Add the game to your Home Screen to play it like an app, even offline.',
    ],
  },
];

/** Words in the guide that name something on screen: the guide test checks each is really there. */
export const GUIDE_BUTTONS = ['profile', 'wardrobe', 'pantry', 'decorate', 'expand', 'cats', 'invite to stay', 'account & saves'] as const;

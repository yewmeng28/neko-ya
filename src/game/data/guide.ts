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
      'There is no rush and nothing can go wrong. Cats never leave unhappy, and nothing is ever lost by taking your time.',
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
      'They wait happily and never leave on their own. A seat they like, and the dish they ordered, means a bigger gift of fish.',
    ],
  },
  {
    title: 'The kitchen',
    body: [
      'Tap the counter to go into the kitchen. Tap an order, then its station: food is sliced and seared, drinks are warmed, steeped or blended, snacks are baked.',
      'Some dishes are combinations that visit two stations. There are no timers, and a half-made dish waits for you.',
      'Finished dishes wait on the serving shelf.',
      'Back in the café, tap the waiting cat to serve them.',
    ],
  },
  {
    title: 'Staff',
    body: [
      'Yuki can be your barista once she trusts you (2 hearts for a trial, 4 for skilled). She brews drinks while you do the rest.',
      'She gets tired and hungry like any cat, so she rests and eats, then returns. Look after her.',
      'Open her profile and tap "wardrobe" to buy hats and an apron, bandana or bow tie for the staff.',
    ],
  },
  {
    title: 'Fish and the pantry',
    body: [
      'Visitors leave fish as gifts. Dishes use ingredients: open the "pantry" in the kitchen to restock and buy upgrades.',
      'If you run out of fish, a portion is on the house. Serving visitors raises the café level, which brings room for more cats and new kinds of visitor.',
    ],
  },
  {
    title: 'Decorating',
    body: [
      'Tap "decorate", then a spot, to place, lift or buy furniture: cushions, igloos, perches, tables and more.',
      'Cats have tastes. Strays like igloos and quiet corners, kittens high perches, elders soft cushions, fancy cats the raised shelf.',
      'The residents hop onto furniture they like too.',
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
    title: 'Saving',
    body: [
      'The game saves on your device automatically, even if you close it.',
      'To keep your café on another phone, use "account & saves" on the title screen: sign in, or export and import a save file.',
      'Add the game to your Home Screen to play it like an app, even offline.',
    ],
  },
];

/** Words in the guide that name something on screen: the guide test checks each is really there. */
export const GUIDE_BUTTONS = ['profile', 'wardrobe', 'pantry', 'decorate', 'cats', 'invite to stay', 'account & saves'] as const;

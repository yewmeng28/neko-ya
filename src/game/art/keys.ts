/** Texture keys. Game code references these only; never raw file names. */
export const TEX = {
  floor: 'tile-floor',
  wall: 'tile-wall',
  wainscot: 'tile-wainscot',
  baseboard: 'tile-baseboard',
  window: 'prop-window',
  plant: 'prop-plant',
  counter: 'prop-counter',
  coffeeMachine: 'prop-coffee-machine',
  table: 'prop-table',
  chair: 'prop-chair',
  cushion: 'prop-cushion',
  rug: 'prop-rug',
  lamp: 'prop-lamp',
  bowlEmpty: 'prop-bowl-empty',
  bowlFoodHalf: 'prop-bowl-food-half',
  bowlFoodFull: 'prop-bowl-food-full',
  bowlWaterHalf: 'prop-bowl-water-half',
  bowlWaterFull: 'prop-bowl-water-full',
} as const;

export type TextureKey = (typeof TEX)[keyof typeof TEX];

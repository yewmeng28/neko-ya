/** Which way a cat should face to look at a point. Pure; the cat keeps its facing inside a small dead zone. */
export type Facing = 1 | -1;

export function facingToward(catX: number, targetX: number, current: Facing, deadzone: number): Facing {
  const dx = targetX - catX;
  if (Math.abs(dx) <= deadzone) return current;
  return dx > 0 ? 1 : -1;
}

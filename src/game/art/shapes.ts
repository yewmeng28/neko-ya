/** Pure pixel-shape helpers (no Phaser). */

/** A 1px-thick ellipse outline as rows of '#' (set) and '.' (clear). */
export function ellipseOutlineRows(w: number, h: number): string[] {
  const inside = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const dx = (x - (w - 1) / 2) / (w / 2);
    const dy = (y - (h - 1) / 2) / (h / 2);
    return dx * dx + dy * dy <= 1;
  };
  const rows: string[] = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) {
      const edge = inside(x, y) && (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1));
      row += edge ? '#' : '.';
    }
    rows.push(row);
  }
  return rows;
}

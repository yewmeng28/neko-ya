import { describe, expect, it } from 'vitest';

// Every scene's source, as text.
const scenes = import.meta.glob<string>('./*Scene.ts', { query: '?raw', import: 'default', eager: true });

describe('scenes survive being restarted', () => {
  // Phaser reuses the same scene object each time a scene restarts (scene.start), so a class field like
  // `private cats = []` is initialised once, not once per visit. A scene that pushes game objects into such a
  // field must empty it again on every start, or it keeps the destroyed objects from the last visit and calls
  // into them every frame. That froze the café after returning from the play screen.
  it('empties every array / map / set field again when it starts', () => {
    expect(Object.keys(scenes).length).toBeGreaterThanOrEqual(4); // the glob really found the scenes
    const problems: string[] = [];
    for (const [path, text] of Object.entries(scenes)) {
      const fields = [...text.matchAll(/^\s*private\s+(\w+)\b[^=\n;]*=\s*(\[\]|new (?:Map|Set)\b[^;\n]*);/gm)];
      for (const [, name, initial] of fields) {
        const reset = initial === '[]' ? `this.${name} = [];` : `this.${name} = new`;
        if (!text.includes(reset)) problems.push(`${path}: "${name}" is never reset when the scene starts`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('the check itself can fail (a field that is never reset is caught)', () => {
    const bad = 'class S { private things: number[] = []; create() { this.things.push(1); } }';
    const fields = [...bad.matchAll(/^\s*private\s+(\w+)\b[^=\n;]*=\s*(\[\]|new (?:Map|Set)\b[^;\n]*);/gm)];
    expect(fields.length).toBe(0); // class on one line is not matched by the line-based pattern...
    const multiLine = 'class S {\n  private things: number[] = [];\n  create() { this.things.push(1); }\n}';
    const found = [...multiLine.matchAll(/^\s*private\s+(\w+)\b[^=\n;]*=\s*(\[\]|new (?:Map|Set)\b[^;\n]*);/gm)];
    expect(found.map((m) => m[1])).toEqual(['things']);
    expect(multiLine.includes('this.things = [];')).toBe(false); // ...and a multi-line one that is never reset is reported
  });
});

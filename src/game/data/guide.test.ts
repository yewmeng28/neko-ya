import { describe, expect, it } from 'vitest';
import { GUIDE, GUIDE_BUTTONS } from './guide';

// Every scene and panel's source, as text, to check the guide names things that really exist.
const sources = import.meta.glob<string>(['../scenes/*.ts', '../ui/*.ts', '../../ui/*.ts'], { query: '?raw', import: 'default', eager: true });
const allSource = Object.values(sources).join('\n');

describe('the guide', () => {
  it('has a title and some text on every page, and no two pages share a title', () => {
    expect(GUIDE.length).toBeGreaterThanOrEqual(6);
    expect(new Set(GUIDE.map((p) => p.title)).size).toBe(GUIDE.length);
    for (const p of GUIDE) {
      expect(p.title.length, p.title).toBeGreaterThan(3);
      expect(p.body.length, p.title).toBeGreaterThan(0);
    }
  });
  it('each page fits on one card (about 600 characters)', () => {
    for (const p of GUIDE) {
      const chars = p.body.join(' ').length;
      expect(chars, p.title).toBeLessThanOrEqual(600);
      expect(p.title.length, p.title).toBeLessThanOrEqual(28);
    }
  });
  it('names every button it tells the player to tap, and each really exists', () => {
    const text = GUIDE.flatMap((p) => p.body).join(' ');
    for (const b of GUIDE_BUTTONS) {
      expect(text, `the guide mentions "${b}"`).toContain(`"${b}"`);
      expect(allSource, `a button labelled "${b}" exists`).toContain(b);
    }
  });
  it('covers every part of the game', () => {
    const text = GUIDE.map((p) => `${p.title} ${p.body.join(' ')}`).join(' ').toLowerCase();
    for (const topic of ['pet', 'treat', 'wand', 'visitor', 'kitchen', 'counter', 'staff', 'barista', 'host', 'runner', 'timed', 'stir', 'swipe', 'hold', 'volume', 'fish', 'level', 'furniture', 'adopt', 'regular', 'saves', 'heart']) {
      expect(text, topic).toContain(topic);
    }
  });
  it('is plain: no developer words', () => {
    const text = GUIDE.flatMap((p) => p.body).join(' ');
    for (const bad of ['IndexedDB', 'Supabase', 'debug', 'TUNING', 'localhost']) expect(text).not.toContain(bad);
  });
});

import { describe, expect, it } from 'vitest';

// Every source file under src/game, as text.
const sources = import.meta.glob<string>('./**/*.ts', { query: '?raw', import: 'default', eager: true });

describe('module structure', () => {
  // config.ts imports every scene. If a scene imports config.ts back, the browser's native ES modules
  // (the dev server) load them in a cycle, and anything a scene computes at load time from a config
  // constant is not initialised yet: the whole game fails with a blank screen. The production bundle
  // orders modules differently, so a build can pass while `npm run dev` is broken.
  it('nothing but main imports from config.ts', () => {
    const files = Object.entries(sources).filter(([path]) => !path.endsWith('config.ts') && !path.endsWith('.test.ts'));
    expect(files.length).toBeGreaterThan(20); // the glob really found the sources
    const offenders = files.filter(([, text]) => /from\s+'(\.\.?\/)+config'/.test(text)).map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});

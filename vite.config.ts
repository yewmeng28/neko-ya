import { configDefaults, defineConfig } from 'vitest/config';

// Relative base so the build works under any GitHub Pages project path.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1500 },
  // .preview/ is local scratch space (git-ignored): never pick up tests copied in there.
  test: { exclude: [...configDefaults.exclude, '.preview/**'] },
});

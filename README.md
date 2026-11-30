# Neko-ya (ねこや)

*A little café, a lot of whiskers.*

A cozy pixel-art cat café simulator, built as a mobile-first installable web game (PWA) with Phaser 3 + TypeScript + Vite. No backend, no account; saves stay on your device.

Design source of truth: [`docs/GDD.md`](docs/GDD.md). Art rules: [`docs/ART_BIBLE.md`](docs/ART_BIBLE.md). Assets and licences: [`docs/ASSET_MANIFEST.md`](docs/ASSET_MANIFEST.md).

## Develop

```bash
npm install
npm run dev      # served on your LAN (--host) so you can open it on an iPhone
npm test
npm run build    # type-check + production build into dist/
npm run preview
```

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds and publishes `dist/` to GitHub Pages. In the repo settings, set **Pages → Source: GitHub Actions** once. The Vite `base` is `./`, so it works at any project path.

## Status

Phase 0 (foundation): in progress. See the roadmap in the GDD.

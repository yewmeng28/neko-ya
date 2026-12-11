// Plays the real game in a headless browser and saves the screenshots shown in README.md.
// Run by CI on every deploy (see .github/workflows/deploy.yml); the images are written into the
// site build, so they are published to GitHub Pages together with the game and the README links to them.
//
// Usage:  node scripts/screenshots.mjs
// Env:    SHOT_OUT      output folder (default dist/screenshots)
//         SHOT_BROWSER  chromium (default), webkit or firefox
//         SHOT_CHANNEL  use an installed browser, e.g. "chrome", instead of Playwright's Chromium
//         SHOT_EXECUTABLE  path to a specific browser binary
//         SHOT_PORT     dev-server port (default 5199)
//
// It uses the Vite dev server (not the production build) because the title-screen shortcut
// (?scene=Cafe) and the animation gallery (?scene=Poses) are dev-only. ?e2e switches on a read-only
// hook (window.__neko) so the script can find Mochi and wait for him to roll over, instead of
// guessing with timers.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const OUT = process.env.SHOT_OUT ?? 'dist/screenshots';
const PORT = process.env.SHOT_PORT ?? '5199';
const BASE = `http://localhost:${PORT}`;
const W = 360; // the game's logical canvas
const H = 640;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --bypass-lock: Vite refuses a second dev server for the same project, which would stop this script
// whenever you already have `npm run dev` open. It makes no difference in CI.
// Run vite directly with Node, not through `npx`. npx is a wrapper: killing it can leave vite orphaned,
// still holding the stdout/stderr pipes below, and open pipes keep this script alive forever (the CI run
// finished its screenshots and then hung). With vite as our direct child, killing it ends it.
const server = spawn(process.execPath, [join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'), '--port', PORT, '--strictPort', '--bypass-lock'], {
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d));
server.stderr.on('data', (d) => (serverLog += d));

async function waitForServer(url, ms = 60_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(300);
  }
  throw new Error(`dev server did not start at ${url}\n--- vite output ---\n${serverLog}`);
}
const stop = () => server.kill('SIGKILL');
process.on('exit', stop);

// A watchdog: whatever goes wrong, the run ends. (CI also has its own step timeout.)
const WATCHDOG_MS = 4 * 60_000;
setTimeout(() => {
  console.error(`screenshots: gave up after ${WATCHDOG_MS / 1000}s`);
  stop();
  process.exit(1);
}, WATCHDOG_MS).unref();

let browser;
try {
  await waitForServer(BASE);
  mkdirSync(OUT, { recursive: true });

  browser = await { chromium, firefox, webkit }[process.env.SHOT_BROWSER ?? 'chromium'].launch({
    channel: process.env.SHOT_CHANNEL || undefined,
    executablePath: process.env.SHOT_EXECUTABLE || undefined,
  });
  // The game's logical canvas is 360x640, so this viewport gives an exact, crisp 1x canvas that the
  // 2x device scale factor doubles evenly.
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });

  /** Open a page and wait for the canvas. */
  async function open(path) {
    const page = await context.newPage();
    page.on('pageerror', (e) => console.warn('page error:', e.message));
    await page.goto(`${BASE}${path}`);
    await page.waitForSelector('#game canvas');
    return page;
  }
  const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` }).then(() => console.log(`saved ${name}.png`));

  /** Convert a point in the cat's 32px frame to page coordinates, aiming at wherever Mochi is right now. */
  async function frameToPage(page, fx, fy) {
    const box = await (await page.$('#game canvas')).boundingBox();
    const cat = await page.evaluate(() => window.__neko.cat());
    const s = box.width / W;
    const wx = cat.x + cat.facing * (fx - 16) * cat.scale;
    const wy = cat.y + (fy - 32) * cat.scale;
    return [box.x + wx * s, box.y + wy * s, s];
  }
  const HEAD = [20, 7]; // frame coordinates of the middle of his head...
  const BELLY = [12, 25]; // ...and of his belly when he is on his back

  /** Wiggle a finger around a point for `ms`, like scratching. `until` can stop it early. */
  async function scratch(page, target, ms, until) {
    const [x0, y0, s] = await frameToPage(page, ...target);
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    const end = Date.now() + ms;
    for (let i = 0; Date.now() < end; i++) {
      await page.mouse.move(x0 + Math.sin(i * 0.9) * 10 * s, y0 + Math.cos(i * 0.5) * 2 * s);
      await sleep(40);
      if (until && (await until())) break;
    }
  }

  // 0. Warm up. A cold Vite dev server can re-optimise dependencies and reload the first page it
  // serves, which would break a script that is already part-way through. Load once and let it settle.
  {
    const page = await open('/');
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await sleep(2500);
    await page.close();
  }

  // 1. Title screen.
  {
    const page = await open('/');
    await sleep(1200);
    await shot(page, 'title');
    await page.close();
  }

  // 2. The café, with Mochi sitting on the rug (he stays put for his first few seconds).
  //    Then tap him, exactly as a player does: the camera zooms in and the play screen opens.
  const page = await open('/?scene=Cafe&e2e');
  await sleep(1500);
  await shot(page, 'cafe');
  {
    const [x, y] = await frameToPage(page, 16, 16); // the middle of him
    await page.mouse.click(x, y);
    await page.waitForFunction(() => window.__neko?.scene?.() === 'Play', null, { timeout: 15_000 });
    await sleep(1000); // let the fade-in finish
    await shot(page, 'play');
  }

  // 3. Petting: a scratch on the head settles him into his happy kneading pose, with hearts floating up.
  //    Kept short (1.3 s): after about 1.7 s of strong petting he may roll over, which is the next shot.
  await scratch(page, HEAD, 1300);
  await shot(page, 'petting');

  // 4. The belly rub: keep petting until he rolls onto his back, then rub his belly.
  {
    const phase = () => page.evaluate(() => window.__neko.phase());
    await scratch(page, HEAD, 40_000, async () => (await phase()) === 'belly');
    if ((await phase()) !== 'belly') throw new Error('Mochi never rolled over');
    await page.mouse.up();
    await scratch(page, BELLY, 1800);
    await shot(page, 'belly');
    await page.mouse.up();
    await page.close();
  }

  /** Convert a logical canvas point (0..360, 0..640) to page coordinates. */
  async function canvasToPage(page, cx, cy) {
    const box = await (await page.$('#game canvas')).boundingBox();
    const s = box.width / W;
    return [box.x + cx * s, box.y + cy * s];
  }

  // 5. Every animation Mochi has, looping.
  {
    const page = await open('/?scene=Poses');
    await sleep(2500);
    await shot(page, 'gallery');
    await page.close();
  }

  // 6. The animated kitchen counter. Wait in the café until a first visitor has sat down and ordered (about 15 s), then tap the
  // counter to go in. Yuki, trusted enough to work as barista, takes a drink order herself if there is one.
  {
    const page = await open('/?scene=Cafe&hearts=3&fish=50');
    await sleep(20_000);
    const [cx, cy] = await canvasToPage(page, 272, 212); // the kitchen counter
    await page.mouse.click(cx, cy);
    await sleep(4000);
    await shot(page, 'kitchen');
    await page.close();
  }

  // 7. Decorate mode in the café, showing the furniture slots.
  {
    const page = await open('/?scene=Cafe&fish=50');
    await sleep(1200);
    const [dx, dy] = await canvasToPage(page, 46, 616); // the "decorate" button
    await page.mouse.click(dx, dy);
    await sleep(600);
    await shot(page, 'decorate');
    await page.close();
  }

  // 8. Yuki's profile card (hearts, mood, favourites, barista role and wardrobe).
  {
    const page = await open('/?scene=Play&cat=yuki&hearts=3');
    await sleep(1200);
    const [px, py] = await canvasToPage(page, W - 44, 28); // the "profile" button
    await page.mouse.click(px, py);
    await sleep(600);
    await shot(page, 'profile');
    await page.close();
  }

  // 9. Yuki's wardrobe: the staff's hats and neckwear, with her portrait wearing what she has on.
  {
    const page = await open('/?scene=Play&cat=yuki');
    await sleep(1200);
    const [px, py] = await canvasToPage(page, W - 44, 28); // the "profile" button
    await page.mouse.click(px, py);
    await sleep(500);
    const [wx, wy] = await canvasToPage(page, W / 2, 516); // the "wardrobe" button on her card
    await page.mouse.click(wx, wy);
    await sleep(600);
    await shot(page, 'wardrobe');
    await page.close();
  }

  // 10. The in-game guide, on its kitchen page (the book button, then "next" three times).
  {
    const page = await open('/?scene=Cafe');
    await sleep(1200);
    const [bx, by] = await canvasToPage(page, 22, 20); // the guide button, top-left
    await page.mouse.click(bx, by);
    await sleep(500);
    const [nx, ny] = await canvasToPage(page, W - 76, 560); // "next"
    for (let i = 0; i < 3; i++) {
      await page.mouse.click(nx, ny);
      await sleep(300);
    }
    await shot(page, 'guide');
    await page.close();
  }

  // 11. The settings panel: music, ambience and cat volumes, mute and reset (the gear button).
  {
    const page = await open('/?scene=Cafe');
    await sleep(1200);
    const [gx, gy] = await canvasToPage(page, 56, 20); // the gear, next to the guide button
    await page.mouse.click(gx, gy);
    await sleep(500);
    await shot(page, 'settings');
    await page.close();
  }
} finally {
  // Closing the browser must not be able to hang the run either.
  await Promise.race([browser?.close(), sleep(10_000)]).catch(() => undefined);
  stop();
}

// Exit explicitly. Nothing (an orphaned child, an open pipe, a stray timer) may keep the process alive
// after the screenshots are done.
process.exit(0);

#!/usr/bin/env node
/**
 * Render the pictures the NullHaven website uses for this project, from the current design.
 *
 *   node tools/site-images.mjs --out ../nullhaven/nullhaven-website/assets/img
 *
 * Writes five JPEGs, all drawn by the playground (no image generator):
 *
 *   banner-quiet-hours.jpg            1800×900  header slide and the top of the details
 *   lab-quiet-hours.jpg                672×896  the card on the bench
 *   shot-quiet-hours-times.jpg        1200×600  three times of day
 *   shot-quiet-hours-states.jpg       1200×600  awake, low battery, always-on
 *   shot-quiet-hours-playground.jpg   1200×600  the playground
 *
 * Run it again after the design changes, then rebuild the site.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
if (!opt('--out')) { console.error('\n✗ Say where to write:  node tools/site-images.mjs --out <folder>\n'); process.exit(1); }
const outDir = path.resolve(opt('--out'));
const design = JSON.parse(fs.readFileSync(path.resolve(opt('--design') || path.join(root, 'design.json')), 'utf8'));
const QUALITY = 88;

async function launch() {
  for (const t of [{ channel: 'chrome' }, {}]) { try { return await chromium.launch(t); } catch { /* next */ } }
  console.error('\n✗ Could not start a browser.  npx playwright install chromium\n'); process.exit(1);
}

const browser = await launch();
try {
  // ---- the playground draws the faces ----
  const play = await browser.newPage({ viewport: { width: 1600, height: 800 }, deviceScaleFactor: 0.75 });
  await play.goto(pathToFileURL(path.join(root, 'playground', 'index.html')).href);
  await play.waitForFunction(() => window.quietHours);
  await play.evaluate((d) => window.quietHours.applyDesign(d), design);

  const face = (h, m, { aod = false, battery = 82 } = {}) => play.evaluate(async ({ h, m, aod, battery }) => {
    const el = document.getElementById('battLevel');
    el.value = battery; el.dispatchEvent(new Event('input', { bubbles: true }));
    return 'data:image/png;base64,' + await window.quietHours.face(h, m, { size: 1200, aod });
  }, { h, m, aod, battery });

  // ---- one page lays them out and is photographed ----
  const sheet = await browser.newPage({ deviceScaleFactor: 1 });
  // A watch is a face in a case: a dark rim, lit a little from above.
  const watch = (src, d, x, y) => {
    const rim = Math.round(d * 0.035);
    return `<div style="position:absolute;left:${x - d / 2 - rim}px;top:${y - d / 2 - rim}px;width:${d + 2 * rim}px;height:${d + 2 * rim}px;
      border-radius:50%;background:linear-gradient(160deg,#2a2b2e 0%,#141516 38%,#0a0a0b 100%);
      box-shadow:inset 0 0 0 1px rgba(255,255,255,.07),0 30px 80px rgba(0,0,0,.8)">
      <img src="${src}" style="position:absolute;left:${rim}px;top:${rim}px;width:${d}px;height:${d}px;border-radius:50%">
    </div>`;
  };
  const shoot = async (name, w, h, body) => {
    await sheet.setViewportSize({ width: w, height: h });
    await sheet.setContent(`<body style="margin:0;background:#000;overflow:hidden">${body}</body>`);
    await sheet.screenshot({ path: path.join(outDir, name), type: 'jpeg', quality: QUALITY });
    console.log(`✓ ${name}  ${w}×${h}`);
  };
  fs.mkdirSync(outDir, { recursive: true });

  // The header puts its words bottom left and darkens that side, so the watch sits right.
  await shoot('banner-quiet-hours.jpg', 1800, 900, watch(await face(8, 12), 700, 1250, 440));
  await shoot('lab-quiet-hours.jpg', 672, 896, watch(await face(22, 32), 520, 336, 410));

  // The gallery crops a shot to its middle, so three across, not four, and kept inside.
  const row = (faces) => faces.map((src, i) => watch(src, 256, 600 + (i - 1) * 296, 300)).join('');
  await shoot('shot-quiet-hours-times.jpg', 1200, 600, row([await face(23, 5), await face(14, 30), await face(21, 52)]));
  await shoot('shot-quiet-hours-states.jpg', 1200, 600,
    row([await face(22, 32), await face(22, 32, { battery: 9 }), await face(22, 32, { aod: true })]));

  // ---- and the playground itself ----
  await play.evaluate(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('battLevel', 82);
    set('manual', '22:32');          // a fixed time, so the picture is the same every run
  });
  await play.screenshot({ path: path.join(outDir, 'shot-quiet-hours-playground.jpg'), type: 'jpeg', quality: QUALITY });
  console.log('✓ shot-quiet-hours-playground.jpg  1200×600');
} finally {
  await browser.close();
}

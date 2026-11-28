#!/usr/bin/env node
/**
 * Export every watch face image from your design, without opening the browser.
 *
 *   npm run export                      # uses ./design.json, writes assets/<design name>/
 *   npm run export -- --res 480         # different canvas size
 *   npm run export -- --design my.json  # another design file
 *   npm run export -- --out some/folder # custom output folder
 *   npm run export -- --showcase        # also refresh docs/images (strip + previews)
 *
 * It opens playground/index.html in a hidden browser, applies the design, renders the
 * same images the "Watch Face Studio pack" button makes, writes them to disk, and checks
 * every opacity rule against all 1,440 minutes of the day.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---- arguments ----
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const flag = (name) => args.includes(name);
if (flag('--help') || flag('-h')) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n\/\*\*?/, '').replace(/^ \* ?/gm, ''));
  process.exit(0);
}

const designPath = path.resolve(opt('--design') || path.join(root, 'design.json'));
if (!fs.existsSync(designPath)) fail(`No design file at ${designPath}.\nOpen the playground, click "Save design", and put design.json in the repo root.`);
const design = JSON.parse(fs.readFileSync(designPath, 'utf8'));
design.settings ||= {};
if (opt('--res')) design.settings.res = Number(opt('--res'));
const res = Number(design.settings.res || 450);
const outDir = path.resolve(opt('--out') || path.join(root, 'assets', design.name || `custom-${res}px`));

// ---- browser: use installed Google Chrome if there is one, otherwise Playwright's Chromium ----
async function launch() {
  const tries = [];
  if (process.env.CHROME_PATH) tries.push({ executablePath: process.env.CHROME_PATH });
  tries.push({ channel: 'chrome' }, {});
  for (const t of tries) { try { return await chromium.launch(t); } catch { /* try the next one */ } }
  fail('Could not start a browser.\nInstall one for Playwright with:  npx playwright install chromium');
}

function fail(msg) { console.error(`\n✗ ${msg}\n`); process.exit(1); }

const browser = await launch();
try {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.goto(pathToFileURL(path.join(root, 'playground', 'index.html')).href);
  await page.waitForFunction(() => window.quietHours);
  await page.evaluate((d) => window.quietHours.applyDesign(d), design);

  // ---- render + write the pack ----
  const files = await page.evaluate(() => window.quietHours.pack());
  fs.mkdirSync(outDir, { recursive: true });
  for (const f of fs.readdirSync(outDir)) {              // clear out the previous export
    if (/^(\d\d_.*|preview_.*)\.png$|^(opacity-rules\.txt|battery\.json)$/.test(f)) fs.rmSync(path.join(outDir, f));
  }
  for (const f of files) fs.writeFileSync(path.join(outDir, f.name), Buffer.from(f.base64, 'base64'));

  // ---- check every rule for every minute of the day ----
  const problems = await page.evaluate(() => {
    const { wfsRules, litWords, LAYERS } = window.quietHours;
    const rules = wfsRules(), key = Object.fromEntries(LAYERS), out = [];
    for (let h = 0; h < 24; h++) for (let m = 0; m < 60; m++) {
      const words = new Set(litWords(h, m)), h12 = h % 12 || 12;
      for (const [layer, rule] of Object.entries(rules)) {
        const expr = rule.replaceAll('[MIN]', m).replaceAll('[HOUR_1_12]', h12).replaceAll('floor', 'Math.floor');
        const got = Function(`return ${expr}`)() === 100;
        const want = layer.startsWith('dot') ? Number(layer.slice(3)) <= m % 5 : words.has(key[layer]);
        if (got !== want) out.push(`${layer} at ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
      }
    }
    return out;
  });
  if (problems.length) fail(`Rule check failed (${problems.length}):\n  ${problems.slice(0, 10).join('\n  ')}`);

  // ---- optional showcase images ----
  if (flag('--showcase')) {
    const img = path.join(root, 'docs', 'images');
    fs.mkdirSync(img, { recursive: true });
    const write = (name, b64) => fs.writeFileSync(path.join(img, name), Buffer.from(b64, 'base64'));
    write('showcase-strip.png', await page.evaluate(() => window.quietHours.strip()));
    write('face-half-past-ten.png', await page.evaluate(() => window.quietHours.face(22, 32)));
    write('face-always-on.png', await page.evaluate(() => window.quietHours.face(22, 32, { aod: true })));
  }

  if (pageErrors.length) console.warn(`! Page reported: ${pageErrors.join('; ')}`);
  const rel = path.relative(process.cwd(), outDir) || '.';
  console.log(`✓ Exported ${files.length} files (${res}×${res}) to ${rel}/`);
  console.log('✓ Opacity rules checked for all 1,440 minutes');
  if (flag('--showcase')) console.log(`✓ Showcase images updated in ${path.relative(process.cwd(), path.join(root, 'docs', 'images'))}/`);
} finally {
  await browser.close();
}

#!/usr/bin/env node
/**
 * Build a ready-to-open Watch Face Studio project from an exported image pack.
 *
 *   npm run wfs                          # assets/<design name>/ -> watch-face-studio/quiet_hours.wfs
 *   npm run wfs -- --pack assets/other   # another pack folder
 *   npm run wfs -- --out some/name.wfs   # another output file
 *   npm run wfs -- --hide x              # hide words by moving them off-screen instead of by opacity
 *   npm run wfs -- --aod-opacity 40      # always-on brightness in percent (default 50)
 *
 * Run `npm run export` first so the pack matches design.json.
 *
 * The project contains two groups:
 *   normal     background + one layer per word and dot, plus the battery indicator if the
 *              pack has one (ring, icon and percent)        (shown in normal mode only)
 *   always_on  the same word and dot layers, dimmed, no background (always-on mode only)
 * Every layer is named after its file (m_half, h_ten, dot3 ...; always-on copies end in _aod).
 *
 * How words are hidden. Watch Face Studio ADDS a tag expression to the layer's base value:
 *   opacity = clamp(base + expression, 0, 100)
 * so a rule ending in `?100:0` on a base of 100 is always 100 and the word never goes out.
 * This script keeps the base and writes `(<condition>)?0:-100` instead.
 *
 * If the output file already exists and would change, it is first copied to
 * watch-face-studio/backups/<name>_backup_<date>_<time>.wfs.
 *
 * The .wfs format is not documented. This follows what Watch Face Studio 1.9.9 itself saves
 * (project file version 1.120909) and the sample projects that ship with it: a zip holding
 * honeyface.json and res/drawable-nodpi/*.png, followed by the text "normal_watchface".
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROJECT_FILE_VERSION = '1.120909';
const TRAILER = 'normal_watchface';
const APP_LABEL = 'quiet hours';

// ---- arguments ----
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const flag = (name) => args.includes(name);
function fail(msg) { console.error(`\n✗ ${msg}\n`); process.exit(1); }
if (flag('--help') || flag('-h')) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n\/\*\*?/, '').replace(/^ \* ?/gm, ''));
  process.exit(0);
}

const designPath = path.resolve(opt('--design') || path.join(root, 'design.json'));
const design = fs.existsSync(designPath) ? JSON.parse(fs.readFileSync(designPath, 'utf8')) : {};
const packDir = path.resolve(opt('--pack') || path.join(root, 'assets', design.name || 'wfs-450'));
const outPath = path.resolve(opt('--out') || path.join(root, 'watch-face-studio', 'quiet_hours.wfs'));
const hide = opt('--hide') || 'opacity';
const aodPercent = Number(opt('--aod-opacity') || 50);

if (!['opacity', 'x'].includes(hide)) fail(`--hide must be "opacity" or "x", not "${hide}".`);
if (!(aodPercent > 0 && aodPercent <= 100)) fail('--aod-opacity must be between 1 and 100.');
if (path.extname(outPath) !== '.wfs') fail('The output file must end in .wfs');
const projectName = path.basename(outPath, '.wfs');
// Watch Face Studio refuses to open a project whose file name has any of these characters.
if (!projectName.trim() || projectName.length > 120 || /[{}[\]/?.,;:|)~`*^\-+<>!@#$%&\\=('"]/.test(projectName)) {
  fail(`Watch Face Studio can't open a project named "${projectName}".\nUse letters, digits, spaces and underscores only (no hyphens or dots), e.g. quiet_hours.wfs`);
}

// ---- read the pack ----
const rulesPath = path.join(packDir, 'opacity-rules.txt');
if (!fs.existsSync(rulesPath)) fail(`No opacity-rules.txt in ${packDir}.\nRun "npm run export" first.`);
const rules = [...fs.readFileSync(rulesPath, 'utf8').matchAll(/^(\d+_(\w+)\.png)\n\s+(.+)$/gm)]
  .map(([, file, name, rule]) => {
    const m = /^(.*)\?100:0$/.exec(rule.trim());
    if (!m) fail(`Can't read the rule for ${file}: ${rule}`);
    return { file, name, rule: rule.trim(), condition: m[1] };
  });
if (rules.length !== 23) fail(`Expected 23 rules in ${rulesPath}, found ${rules.length}.`);

const png = (file) => {
  const p = path.join(packDir, file);
  if (!fs.existsSync(p)) fail(`Missing ${file} in ${packDir}.\nRun "npm run export" first.`);
  const data = fs.readFileSync(p);
  if (data.readUInt32BE(0) !== 0x89504e47) fail(`${file} is not a PNG.`);
  return { data, width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
};
const backgroundFile = fs.readdirSync(packDir).find((f) => /^00_.*\.png$/.test(f));
if (!backgroundFile) fail(`No 00_background.png in ${packDir}.`);
const background = png(backgroundFile);
const size = background.width;
if (background.width !== background.height) fail(`${backgroundFile} is not square.`);
const previewFile = fs.readdirSync(packDir).find((f) => /^preview_.*\.png$/.test(f));
const preview = previewFile ? png(previewFile) : background;

// The battery indicator is optional: the export writes battery.json when it is switched on.
const batteryPath = path.join(packDir, 'battery.json');
const battery = fs.existsSync(batteryPath) ? JSON.parse(fs.readFileSync(batteryPath, 'utf8')) : null;

// ---- ids (derived from names, so rebuilding the same pack gives the same file) ----
let counter = 0;
const hex = (key) => crypto.createHash('sha1').update(`quiet-hours/${key}`).digest('hex');
function nodeId(key) {
  // The first four characters are a running number: Watch Face Studio builds its internal
  // layer names from the name plus the first four characters of the id.
  const h = (counter++).toString(16).padStart(4, '0') + hex(key).slice(4);
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20, 32)].join('_');
}
const barId = (key) => String(1 + (parseInt(hex(`bar/${key}`).slice(0, 6), 16) % 9998));

// ---- honeyface.json building blocks (same shape as the bundled samples) ----
const conditionalLine = (id, key) => ({
  id, activatedCondition: 'Time', isLoop: false, loopStartIdx: 0, loopBlockLength: 0, loopStartValue: 0, duration: 0,
  timeItems: id ? [{ id, barId: barId(key), start: 0, end: 86400 }] : [],
  timeLoop: [], batteryItems: [], batteryLoop: [], stepsItems: [], stepsLoop: [],
  hourItem: { id: '', barId: '', hourMode: 'none' },
  event: { id: '', barId: '', eventType: 'none' },
  weatherItems: [],
});

const WHITE = { r: 255, g: 255, b: 255 };
const baseCategories = ({ x = 0, y = 0, width = size, height = size, color = WHITE, alpha = 255, opacityExpression, xExpression, link = false }) => ({
  placement: {
    type: 'placement', isExpanded: true, enabled: true, visibility: true,
    properties: {
      position: { value: { x, y }, ...(xExpression ? { expression: { x: xExpression } } : {}) },
      movement: { value: 'normal' },
    },
  },
  dimension: {
    type: 'dimension', isExpanded: true, enabled: true, visibility: true,
    properties: {
      width: { value: width }, height: { value: height }, movement: { value: 'normal' },
      scale: { value: { x: 1, y: 1 } }, link: { value: link }, canToggleLink: { value: true },
    },
  },
  rotate: {
    type: 'rotate', isExpanded: true, enabled: true, visibility: true,
    properties: {
      rotation: { value: 0, min: 0, max: 360 }, movement: { value: 'normal' },
      movementDirection: { value: 'CW' }, pivot: { value: { x: 50, y: 50 } },
    },
  },
  matrix: {
    type: 'matrix', isExpanded: false, enabled: true, visibility: false,
    properties: { matrix: { value: { a: 1, c: 0, e: 0, b: 0, d: 1, f: 0 } } },
  },
  color: {
    type: 'color', isExpanded: true, enabled: true, visibility: true,
    properties: {
      // The base opacity is the alpha here (255 = 100%). The expression is added to it, in percent.
      color: { value: { r: color.r, g: color.g, b: color.b, a: alpha }, ...(opacityExpression ? { expression: opacityExpression } : {}) },
      movement: { value: 'normal' },
    },
  },
});

const actionCategory = () => ({
  type: 'action', isExpanded: false, enabled: true, visibility: true,
  properties: {
    enabled: { value: false }, interaction: { value: 'tap' }, actionType: { value: 'none' },
    action: { value: { type: 'none', display: 'None', value: 'none' } },
    actionOpenApp: { type: 'openApp', display: 'Open App', value: { type: 'system', appId: 'BATTERY_STATUS', customAppId: '', stringResId: '' } },
    actionChangeImage: { type: 'changeImage', display: 'Change Image', value: [] },
    actionChangeMultimedia: { type: 'changeMultimedia', display: 'Change Media', value: [] },
  },
});

const gyroAxis = () => ({
  enabled: false,
  negative: { range: -90, dimensionWidth: 100, dimensionHeight: 100, displacementX: 0, displacementY: 0, rotation: 0, opacity: 100 },
  positive: { range: 90, dimensionWidth: 100, dimensionHeight: 100, displacementX: 0, displacementY: 0, rotation: 0, opacity: 100 },
});

const gyroCategory = () => ({
  type: 'gyro', isExpanded: false, enabled: true, visibility: true,
  properties: { enabled: { value: false }, xAxis: { value: gyroAxis() }, yAxis: { value: gyroAxis() } },
});

const element = (key, name, type, visible, visibleOnAOD, categories, extra = {}) => {
  const id = nodeId(key);
  return {
    id, name, type, visible, visibleOnAOD, lock: false, pivotVisibility: true, applyThemeColor: false,
    conditionalLine: conditionalLine(id, key), categories, layerItemColor: 'Default', applyThemeColorType: 0, ...extra,
  };
};

// Each PNG is stored once and shared by the normal and always-on layers. The file name includes
// a hash of the image itself: Watch Face Studio keeps showing the old picture when a changed
// image comes back under the same name.
const resources = new Map();
function resourcePath(file, name, data) {
  if (!resources.has(file)) {
    const h = crypto.createHash('sha1').update(data).digest('hex');
    const uuid = [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20, 32)].join('_');
    resources.set(file, { entry: `res/drawable-nodpi/wfs_${name}_${uuid}.png`, data });
  }
  return `file://${resources.get(file).entry}`;
}

function imageLayer(key, name, file, data, options = {}) {
  return element(key, name, 'image', true, true, {
    ...baseCategories({ ...options, link: true }),
    image: {
      type: 'image', isExpanded: true, enabled: true, visibility: true,
      properties: {
        referenceInfo: { value: 0 },
        image: { value: resourcePath(file, name.replace(/_aod$/, ''), data) },
        displayName: { value: file },
        adjustmentColor: { value: { h: 0, s: 0, l: 0, a: 100 } },
      },
    },
    gyro: gyroCategory(),
    action: actionCategory(),
    style: { type: 'style', isExpanded: false, enabled: true, visibility: false, styleType: 'images', properties: { images: { value: [] } } },
  });
}

// A circular progress bar round the edge. Watch Face Studio adds the expression to the base value (0).
function ringLayer(key, name, color, alpha, valueExpression) {
  const { inset, thickness } = battery.ring, d = Math.round((size - 2 * inset) * 100) / 100;
  const base = baseCategories({ x: inset, y: inset, width: d, height: d, color, alpha, link: true });
  Object.assign(base.dimension.properties, { thickness: { value: thickness }, cap: { value: 'butt' } });
  base.color.properties.backgroundOpacity = { value: 0 }; // no track behind the ring
  return element(key, name, 'progressBar', true, true, {
    ...base,
    progressBarType: { type: 'progressBarType', isExpanded: true, enabled: true, visibility: true, properties: { barType: { value: 'circular' } } },
    range: {
      type: 'range', isExpanded: true, enabled: true, visibility: true,
      properties: {
        value: { value: 0, expression: valueExpression }, min: { value: 0 }, max: { value: 100 },
        useWeight: { value: false }, colors: { value: '#FFFFFF' }, interpolate: { value: false }, linearDirection: { value: 'right' },
        circularRangeStartAngle: { value: 0 }, circularRangeSweepAngle: { value: 360 }, circularDirection: { value: 'CW' },
        circularWidth: { value: d }, circularHeight: { value: d }, circularCenterX: { value: d / 2 }, circularCenterY: { value: d / 2 },
        circularLink: { value: true }, movement: { value: 'normal' }, movementDirection: { value: 'CW' },
      },
    },
    gyro: gyroCategory(),
    action: actionCategory(),
  }, {
    cachedDimension: {
      type: 'dimension', isExpanded: true, enabled: true, visibility: true,
      properties: {
        width: { value: 150 }, height: { value: 10 }, movement: { value: 'normal' }, scale: { value: { x: 1, y: 1 } },
        link: { value: false }, canToggleLink: { value: true }, cap: { value: 'butt' },
      },
    },
  });
}

// The battery percent, e.g. "82%". It uses the watch's own font.
function percentLayer(key, name, color, alpha, opacityExpression) {
  const t = battery.text, font = { type: 'system', value: 'SYNC_TO_DEVICE', name: 'Sync to Device' };
  return element(key, name, 'text', true, true, {
    ...baseCategories({ x: t.x, y: t.y, width: t.width, height: t.height, color, alpha, opacityExpression }),
    text: {
      type: 'text', isExpanded: true, enabled: true, visibility: true, supportExpression: true,
      properties: { text: { value: '([BATT_PER])%', expression: [{ format: 'expression', value: '[BATT_PER]', result: 82, resultFormat: 'number' }, { format: 'string', value: '%' }] } },
    },
    textAppearance: {
      type: 'textAppearance', isExpanded: true, enabled: true, visibility: true,
      properties: {
        referenceInfo: { value: 0 }, font: { value: { ...font } }, ttf: { value: { ...font } },
        bitmapFont: { value: { type: 'bitmap', value: 'Bitmap font 1', name: 'Bitmap font 1' } }, applyBitmapFontSize: { value: true },
        textSize: { value: Math.round(t.size) }, textAlign: { value: 'start' }, letterCase: { value: 'none' }, letterSpacing: { value: 0 },
        ellipsis: { value: false }, style: { value: { bold: false, italic: false, underline: false, strikeThrough: false } },
        effect: { value: { type: 'none', color: { r: 255, g: 255, b: 255, a: 255 } } },
      },
    },
    style: { type: 'style', isExpanded: false, enabled: true, visibility: false, styleType: 'ttfs', properties: { ttfs: { value: [] }, bitmapFonts: { value: [] } } },
    curvedText: {
      type: 'curvedText', isExpanded: true, enabled: true, visibility: true,
      properties: {
        enabled: { value: false }, width: { value: 100 }, height: { value: 100 }, startAngle: { value: 0 }, sweepAngle: { value: 180 },
        centerX: { value: 0 }, centerY: { value: 75 }, direction: { value: { type: 'CW' } }, link: { value: true },
      },
    },
    gyro: gyroCategory(),
    action: actionCategory(),
  });
}

const group = (key, name, visible, visibleOnAOD, child) =>
  element(key, name, 'group', visible, visibleOnAOD, { ...baseCategories({}), action: actionCategory() }, { child, collapse: true });

// ---- layers ----
const aodAlpha = Math.round(aodPercent / 100 * 255);
const hiddenBy = (condition) => (hide === 'x'
  ? { xExpression: `${condition}?0:1000` }       // x = 0 + expression
  : { opacityExpression: `${condition}?0:-100` }); // opacity = base + expression, clamped at 0

const wordLayers = (suffix, alpha) => rules.map((r) =>
  imageLayer(`${r.name}${suffix}`, `${r.name}${suffix}`, r.file, png(r.file).data, { alpha, ...hiddenBy(r.condition) }));

// Battery: one set of layers in the normal colour and one in the low colour. The ring switches
// through its value (0 = nothing drawn), the icon and the percent through their opacity.
const hexColor = (value) => ({ r: parseInt(value.slice(1, 3), 16), g: parseInt(value.slice(3, 5), 16), b: parseInt(value.slice(5, 7), 16) });
function batteryLayers() {
  if (!battery) return [];
  const alpha = Math.round(battery.opacity / 100 * 255), low = battery.lowBelow;
  const ok = `[BATT_PER]>=${low}`, isLow = `[BATT_PER]<${low}`;
  const icon = (key, file, when) => imageLayer(key, key, file, png(file).data, { alpha, opacityExpression: `(${when})?0:-100` });
  return [
    ringLayer('battery_ring', 'battery_ring', hexColor(battery.color), alpha, `[BATT_PER]*(${ok})`),
    ringLayer('battery_ring_low', 'battery_ring_low', hexColor(battery.lowColor), alpha, `[BATT_PER]*(${isLow})`),
    icon('battery_icon', battery.icon.file, ok),
    icon('battery_icon_low', battery.icon.lowFile, isLow),
    percentLayer('battery_percent', 'battery_percent', hexColor(battery.color), alpha, `(${ok})?0:-100`),
    percentLayer('battery_percent_low', 'battery_percent_low', hexColor(battery.lowColor), alpha, `(${isLow})?0:-100`),
  ];
}

const normalWords = wordLayers('', 255), aodWords = wordLayers('_aod', aodAlpha), batteryNodes = batteryLayers();
const scene = [{
  ...group('root', 'Root', true, true, [
    // first child = bottom layer
    group('normal', 'normal', true, false, [
      imageLayer('background', 'background', backgroundFile, background.data),
      ...normalWords,
      ...batteryNodes,
    ]),
    group('always_on', 'always_on', false, true, aodWords),
  ]),
  id: nodeId('root-id'),
  conditionalLine: conditionalLine('', 'root'),
}];

// ---- check: every layer shows at exactly the right minutes ----
const evaluate = (expr, h12, m) =>
  Number(Function(`return ${expr.replaceAll('[MIN]', m).replaceAll('[HOUR_1_12]', h12).replaceAll('floor', 'Math.floor')}`)());
const problems = [];
const check = (layers) => {
  for (const layer of layers) {
    const r = rules.find((x) => x.name === layer.name.replace(/_aod$/, ''));
    const { position } = layer.categories.placement.properties;
    const { color } = layer.categories.color.properties;
    for (let h = 0; h < 24; h++) for (let m = 0; m < 60; m++) {
      const h12 = h % 12 || 12;
      const want = evaluate(r.rule, h12, m) === 100;
      const base = color.value.a / 255 * 100;
      const opacity = Math.min(255, Math.max(0, Math.floor((base + (color.expression ? evaluate(color.expression, h12, m) : 0)) / 100 * 255)));
      const x = position.value.x + (position.expression ? evaluate(position.expression.x, h12, m) : 0);
      const got = opacity > 0 && x === 0;
      if (got !== want) problems.push(`${layer.name} at ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    }
  }
};
check(normalWords);
check(aodWords);
if (problems.length) fail(`Rule check failed (${problems.length}):\n  ${problems.slice(0, 10).join('\n  ')}`);

// ---- honeyface.json ----
const rgb = (hexColor, fallback) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hexColor || '');
  return m ? { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16), a: 255 } : fallback;
};
const canvasColor = (value) => ({
  type: 'color', isExpanded: true, visibility: true,
  properties: { color: { value }, movement: { value: 'normal' } },
});
const black = { r: 0, g: 0, b: 0, a: 255 };
const labelId = `ID_LABEL_${projectName.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`;

const honeyface = {
  projectFileVersion: PROJECT_FILE_VERSION,
  settings: {
    profileType: 'watch', clockType: 'analog', shape: 'circle', width: size, height: size,
    previewTime: '10:32:00', tickPerSecond: 15, stepGoal: 10000, hrMeasuringInterval: 60,
    customFonts: [], bitmapFonts: { 'Bitmap font 1': { size: 24, glyph: {} } },
    defaultFont: { type: 'system', value: 'SYNC_TO_DEVICE', name: 'Sync to Device' },
    defaultBitmapFont: { type: 'bitmap', value: 'Bitmap font 1', name: 'Bitmap font 1' },
    isCropped: true, stepGoalSyncToDevice: true,
  },
  stringResource: { default: { [labelId]: APP_LABEL } },
  background: [{
    applyThemeColor: false,
    categories: { color: canvasColor(rgb(design.settings?.background, black)), aodColor: canvasColor(black) },
  }],
  scene,
  themeColors: { themeColorList: [] },
  buildData: {
    appVersion: '1.0.0', appVersionCode: 1, watchType: 'Analog', previewImagePath: 'Default Image.jpg',
    previewImageDefault: false, previewImageTime: '10:32:00', systemPreviewTime: true, buildType: 'AAB',
    packageName: `com.watchfacestudio.${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    locationPath: '', buildKeyStorePath: '', buildKeyStorePassword: '', buildKeyAlias: '', buildKeyPassword: '',
    rememberPassword: false, appLabel: { stringResId: labelId }, isBuilding: false,
    buildResult: { result: '', apkPath: '', pkgName: '', message: '' },
    createNewKeyStoreResult: { result: '', message: '' }, buildProgress: 0, workspacePath: '',
  },
  styleGroup: { styleGroups: [], selectedGroupIndex: 0, selectedElements: [], selectionStart: { id: '' } },
  flavorGroup: { flavors: [], isActive: false, selectedFlavorElement: { flavorId: '' } },
};

// ---- zip ----
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(entries) {
  const DOS_TIME = 0, DOS_DATE = ((2025 - 1980) << 9) | (1 << 5) | 1; // fixed date keeps rebuilds identical
  const parts = [], central = [];
  let offset = 0;
  for (const { name, data = Buffer.alloc(0), compress = false } of entries) {
    const isDir = name.endsWith('/');
    const nameBuf = Buffer.from(name, 'utf8');
    const body = compress ? zlib.deflateRawSync(data, { level: 9 }) : data;
    const crc = crc32(data);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);                 // version needed
    common.writeUInt16LE(0x0800, 2);             // UTF-8 names
    common.writeUInt16LE(compress ? 8 : 0, 4);   // method
    common.writeUInt16LE(DOS_TIME, 6);
    common.writeUInt16LE(DOS_DATE, 8);
    common.writeUInt32LE(crc, 10);
    common.writeUInt32LE(body.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(nameBuf.length, 22);
    common.writeUInt16LE(0, 24);                 // extra length
    const localSig = Buffer.alloc(4); localSig.writeUInt32LE(0x04034b50);
    parts.push(localSig, common, nameBuf, body);
    const head = Buffer.alloc(6); head.writeUInt32LE(0x02014b50); head.writeUInt16LE((3 << 8) | 20, 4);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(((isDir ? 0o40755 : 0o100644) << 16 | (isDir ? 0x10 : 0)) >>> 0, 6); // external attributes
    tail.writeUInt32LE(offset, 10);
    central.push(head, common, tail, nameBuf);
    offset += 30 + nameBuf.length + body.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, centralBuf, end]);
}

const wfs = Buffer.concat([
  zip([
    { name: 'honeyface.json', data: Buffer.from(JSON.stringify(honeyface), 'utf8'), compress: true },
    { name: 'latest_preview.png', data: preview.data },
    { name: 'res/' },
    { name: 'res/drawable-nodpi/' },
    { name: 'res/drawable-nodpi/preview.png', data: preview.data },
    { name: 'res/drawable-nodpi/preview_circular.png', data: preview.data },
    ...[...resources.values()].map((r) => ({ name: r.entry, data: r.data })),
    { name: 'res/font/' },
    { name: 'res/raw/' },
  ]),
  Buffer.from(TRAILER, 'latin1'),
]);

// ---- write (back up the old file first) ----
const rel = (p) => path.relative(process.cwd(), p) || '.';
if (fs.existsSync(outPath) && fs.readFileSync(outPath).equals(wfs)) {
  console.log(`✓ ${rel(outPath)} is already up to date`);
} else {
  if (fs.existsSync(outPath)) {
    const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
    const backupDir = path.join(path.dirname(outPath), 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    let backup = path.join(backupDir, `${projectName}_backup_${stamp}.wfs`);
    for (let n = 2; fs.existsSync(backup); n++) backup = path.join(backupDir, `${projectName}_backup_${stamp}_${n}.wfs`);
    fs.copyFileSync(outPath, backup, fs.constants.COPYFILE_EXCL);
    console.log(`✓ Backed up the previous project to ${rel(backup)}`);
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, wfs);
  console.log(`✓ Built ${rel(outPath)} from ${rel(packDir)}/ (${size}×${size})`);
}
console.log(`✓ ${1 + rules.length} normal layers, ${rules.length} always-on layers at ${aodPercent}%, words hidden by ${hide === 'x' ? 'X position' : 'opacity'}`);
console.log('✓ Every word and dot layer checked for all 1,440 minutes');
console.log(battery ? `✓ Battery ring, icon and percent added (low colour below ${battery.lowBelow}%)` : '· No battery.json in the pack, so no battery indicator');
if (size !== 450) console.warn(`! This pack is ${size}×${size}. Watch Face Studio's round canvas is 450×450.`);

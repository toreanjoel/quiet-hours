# quiet hours

A lowercase word clock watch face for round Wear OS watches. It's built for the **Galaxy Watch 8 (40mm)** but works on any round Wear OS watch.

There are no digits. The face is a block of faint letters, and the words that say the time light up:

![quiet hours, showing "half past ten" with two minute dots (10:32)](docs/images/face-half-past-ten.png)

```
half past ten          10:30
quarter to five         4:45
twenty five past eight  8:25
seven                   7:00
```

- **Words only.** No "it is", no "o'clock", no am/pm.
- **Changes every 5 minutes.** Four small dots under the letters show the extra 1–4 minutes.
- **Always reads in order.** Every time reads left to right, top to bottom.
- **Battery at a glance.** A very thin ring round the edge shows the charge left, with a small icon and percent at the top. It turns slightly red below 15%.
- **Always-on mode** shows only the lit words, dimmed, to save battery.

![four sample times](docs/images/showcase-strip.png)

---

## What's in here

| Folder | What it is |
|---|---|
| `playground/` | A design playground. Open `index.html` in a browser to change colours, font, size and glow, preview any time, and export images. |
| `design.json` | Your saved design settings. The export command builds every image from this file. |
| `assets/wfs-450/` | A ready-made image pack at 450×450, the size of Watch Face Studio's round canvas: background, one image per word, one per dot, plus `opacity-rules.txt`. |
| `watch-face-studio/` | Step-by-step guide to building the face in Samsung's Watch Face Studio. |
| `docs/spec.md` | The full design spec: grid, time logic and visual style. |
| `tools/export.mjs` | `npm run export`: renders every image from `design.json` without opening a browser. |
| `tools/build-wfs.mjs` | `npm run wfs`: builds `watch-face-studio/quiet_hours.wfs`, a ready-to-open Watch Face Studio project, from the image pack. |
| `tools/check.py` | Checks that the grid and every opacity rule are correct for all 1,440 minutes of the day. |

---

## Install it on your watch

You build the face with **Watch Face Studio**, Samsung's free tool for Mac and Windows, and send it to your watch over Wi-Fi. It takes about 30–45 minutes the first time.

### You'll need

- A round Wear OS watch (Galaxy Watch 4 or newer, Pixel Watch, etc.)
- A Mac or Windows computer on the same Wi-Fi network as the watch
- This repo (Code → Download ZIP, or `git clone`)

### 1. Install Watch Face Studio

Download it from Samsung's developer site: <https://developer.samsung.com/watch-face-studio>

> **Mac users:** macOS will say *"Apple could not verify WatchFaceStudio.pkg is free of malware."* This is expected: Samsung doesn't notarise the installer. If you downloaded it from developer.samsung.com, click **Done**, go to **System Settings → Privacy & Security**, scroll to **Security** and click **Open Anyway**.

### 2. (Optional) Make it yours

Open `playground/index.html` in Chrome, Edge or Safari and change the colour, font, glow or size. Then either:

- click **Watch Face Studio pack (.zip)** to download the images, or
- click **Save design**, put `design.json` in the repo root, and run `npm run export` (see [Export from the command line](#export-from-the-command-line)).

If you're happy with the default white look, skip this and use `assets/wfs-450/`.

> Watch Face Studio's round canvas is always 450×450, whatever watch you have. It scales that canvas to the watch's real screen (438×438 on a Galaxy Watch 8 40mm), so the 450×450 pack works as it is. You only need to change **Watch resolution (px)** if you want images at another size.

### 3. Build the face in Watch Face Studio

The quick way: open the ready-made `watch-face-studio/quiet_hours.wfs` in Watch Face Studio and skip to step 4. If you changed the design, run `npm run wfs` first to rebuild it.

To build it by hand, follow **[watch-face-studio/BUILD.md](watch-face-studio/BUILD.md)**. In short:

1. Create a new project.
2. Add `00_background.png`, then every word and dot image on top, all at x = 0, y = 0.
3. Paste each layer's rule from `opacity-rules.txt` into its opacity field.

### 4. Put your watch in developer mode

On the watch:

1. **Settings → About watch → Software information**. Tap **Software version** about 7 times until you see "Developer mode turned on".
2. Go back to **Settings → Developer options** (at the bottom) and turn on **ADB debugging** and **Wireless debugging**.
3. Make sure the watch is on the **same Wi-Fi** as your computer. If it won't connect, turn Bluetooth off on the watch for a moment.

### 5. Send it to the watch

1. In Watch Face Studio, click **Run on Device**, then **+** to add a device.
2. On the watch, open **Wireless debugging → Pair new device**. Enter the IP address, port and pairing code it shows into Watch Face Studio.
3. Select the watch and run. The face appears on your watch. Long-press the current face to switch to it if it isn't selected automatically.

When you're done, turn **ADB debugging** and **Wireless debugging** off again. The face stays installed.

---

## Try it without a watch

Open `playground/index.html`. Use **Play** to cycle through times, **+1 / +5 min** to step, and **Always-on preview** to see the battery-saving mode. It works offline because the font is bundled.

## Export from the command line

Once it's set up, one command rebuilds every image from your saved design.

**One-time setup** (needs [Node.js](https://nodejs.org) 18 or newer):

```bash
npm install
```

If you don't have Google Chrome installed, also run `npx playwright install chromium`. If you do, it's used automatically.

**Every time you change the design:**

1. In the playground, click **Save design** and save `design.json` into the repo root, replacing the old one.
2. Run:

   ```bash
   npm run export
   ```

This writes the background, word and dot images and `opacity-rules.txt` into `assets/<name>/`, where `<name>` is the `"name"` in `design.json`. It replaces the previous export and checks every rule against all 1,440 minutes. Then re-import the images in Watch Face Studio.

Options:

```bash
npm run export -- --res 480          # a different canvas size
npm run export -- --design other.json
npm run export -- --out ~/Desktop/qh # write somewhere else
npm run showcase                     # export + refresh the images in docs/images/
```

**Load design** in the playground opens a `design.json` again, so you can keep several looks (e.g. `amber.json`, `white.json`) and switch between them.

## Check your changes

If you change the grid or the rules:

```bash
python3 tools/check.py
```

It confirms every word is where it should be, every time reads in order, and every opacity rule in `assets/*/opacity-rules.txt` is right for all 1,440 minutes.

## How the grid works

```
        u h a l f m r
      y q u a r t e r d
    t w e n t y r t e n m
    f i v e g p a s t t o
    t w e l v e x o n e q
    e l e v e n y f o u r
    t h r e e u e i g h t
    r s e v e n k t e n b
      n i n e p f i v e
        s i x m t w o
          ·  ·  ·  ·
```

Minute words sit at the top, "past" and "to" in the middle, and hours below. Because each group comes after the one before it, any time reads left to right, top to bottom. "five" and "ten" appear twice, once as minutes and once as hours, so times like "ten to ten" work. The other letters are random filler.

## Credits & licence

- Design and code: MIT licence, see [LICENSE](LICENSE).
- Font: [Inter](https://github.com/rsms/inter) by Rasmus Andersson, SIL Open Font License (`playground/fonts/OFL-Inter.txt`).
- Word clocks as an idea go back a long way. QLOCKTWO made them famous. This is an independent design with its own grid and is not affiliated with them.

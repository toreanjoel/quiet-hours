# Building quiet hours in Watch Face Studio

This takes about 20–30 minutes. You'll stack 24 images on top of each other and give each one a rule that says when it's visible.

Watch Face Studio's menus change a little between versions. If a button below has a slightly different name, look for the closest match.

## Shortcut: open the ready-made project

`quiet_hours.wfs` in this folder is the finished project: the background, every word and dot layer with its rule, and the always-on version. Open it in Watch Face Studio and go straight to [step 6](#6-run-it-on-your-watch).

The main canvas draws every layer at once, so all the words look lit there. To see the real face, use the **Run** preview and change its time.

After you change the design, rebuild the project:

```bash
npm run export
npm run wfs
```

`npm run wfs` first copies the existing `quiet_hours.wfs` to `backups/`. Changes you made inside Watch Face Studio are kept in that backup, but they are not carried over into the new file.

The ready-made project also has the battery indicator (ring, icon and percent). The rest of this page builds the word clock by hand and does not cover the battery layers.

## Before you start

- Install Watch Face Studio (see the main [README](../README.md)).
- Have the image pack ready: either `assets/wfs-450/`, or your own export from the playground.

## 1. Create the project

1. Open Watch Face Studio and create a **new project**. Pick a **round, digital** watch face and give it a name, e.g. `quiet hours`.
2. The round canvas is **450 × 450**, which matches `assets/wfs-450/`, so use that pack as it is. Watch Face Studio scales the canvas to your watch's real screen (438 × 438 on a Galaxy Watch 8 40mm).
   - For any other size, run `npm run export -- --res <size>` and use that pack instead. All images must match the canvas size exactly.
3. Delete any sample components the template added (clock, date, etc.).

## 2. Add the background

1. Add an **Image** component and choose `00_background.png`.
2. Set **X = 0, Y = 0** and the width and height to the full canvas size.
3. Leave its opacity at 100. The background is always visible.

## 3. Add the word and dot layers

For each file from `01_m_half.png` to `23_dot4.png`, in order:

1. Add an **Image** component and choose the file.
2. Set **X = 0, Y = 0** and the width and height to the full canvas size, the same as the background.
3. In its properties, find **Opacity**, open the **tag** editor, and paste the rule for that file from `opacity-rules.txt`. For example, `01_m_half.png` gets:

   ```
   (([MIN]>=30)*([MIN]<35))?100:0
   ```

Every image is the full face size with a transparent background, so they line up automatically. You never have to position a word by hand.

> **Tip:** name each layer after its file (e.g. `m_half`, `h_ten`, `dot3`). With 24 layers, it makes finding mistakes much easier.

### Layer order

Keep `00_background` at the **bottom**. The order of the other layers doesn't matter, because none of them overlap.

## 4. Check it in the preview

Use the preview panel and change the preview time. Check at least these:

| Time | Should show |
|---|---|
| 10:30 | half past ten |
| 10:33 | half past ten + 3 dots |
| 10:35 | twenty five to eleven |
| 11:45 | quarter to twelve |
| 12:40 | twenty to one |
| 9:50 | ten to ten |
| 7:00 | seven |

The hour changes to the *next* hour at :35. That's where mistakes usually show up.

## 5. Always-on display

Watch Face Studio lets you design a separate **Always On Display** version.

1. Switch to the always-on editing mode.
2. Add the same word and dot images (not the background), all at X = 0, Y = 0.
3. Use the same rules, but change `?100:0` to `?50:0` at the end, so lit words show at half brightness:

   ```
   (([MIN]>=30)*([MIN]<35))?50:0
   ```

The background stays black, so only the time is shown. That's good for battery and avoids screen burn-in.

## 6. Run it on your watch

See steps 4 and 5 in the main [README](../README.md): turn on developer mode, pair over Wi-Fi, then **Run on Device**.

## 7. Save the project here

Save your Watch Face Studio project into this folder, e.g. `watch-face-studio/project/`, and commit it. Then anyone who clones the repo can open it and run it, without repeating steps 1–5.

**Never commit signing keys.** If you later **Build** or **Publish** for Google Play, Watch Face Studio asks you to create a key or keystore. Keep it somewhere safe outside the repo, because anyone with it can publish updates as you. `.gitignore` already excludes the usual keystore files.

## Known differences from the playground

- **No fade.** Words switch on and off instantly, because Watch Face Studio doesn't animate opacity changes.
- **The glow is built into the images.** To change the glow or colour, save a new `design.json` from the playground, run `npm run export`, and replace the images in your project. The file names stay the same, so your opacity rules don't change.

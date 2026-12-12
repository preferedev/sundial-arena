# Sundial Arena

An original single-player tactical arena with local bots. The observatory, equipment, drones, textures, smoke, and sounds are generated in the browser. Three.js and the interface fonts ship with the build.

## Run

Use Node 22.12+ and a desktop browser with WebGL2, a mouse and keyboard.

```sh
npm ci
npm run dev
```

For production, run `npm run build` and serve `dist/` on a static host. The relative base supports GitHub Pages subpaths and Vercel. Use `npm run preview` for a local production preview.

## Play

Click **Enter range** to capture the mouse. Escape pauses. Press **M** to choose a mode, **B** to equip or buy items, and open Settings to adjust the crosshair and mouse sensitivity.

- **Flick range** tracks kills, headshot share, kills per minute and time from first hit to elimination.
- **Relay retake** gives Blue 40 seconds to reach A and hold E for five seconds.
- **Relay attack** gives Ember 90 seconds to eliminate Blue or arm A by holding E for two seconds. Defend it through the countdown. Both relay modes support 2v2 and 5v5.
- **Field lab** provides a pattern board and unlimited canisters with a throw preview.

Move with WASD, hold Shift to walk, C to crouch and Space to jump. Use 1–5 to equip a primary, sidearm or blade. Right-click with Orbit X to cycle zoom. R reloads, Q swaps back, F inspects. Choose 6–8 for Mist, Nova or Glint. Left click throws, right click tosses and J jump-throws.

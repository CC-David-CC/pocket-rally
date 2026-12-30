# Pocket Rally

Pick one of three original cars and drive six stages in a championship, a quick race against five rivals or a solo time attack. Complete three stages to unlock their mirror routes. A race win or twelve gates unlocks Polar paint. A championship podium unlocks Midnight. The three original overhead circuits and best-lap ghosts are available in **Classic circuits**.

## Driving

| Action | Stage | Classic circuit |
| --- | --- | --- |
| Steer | Arrows or A / D | Arrows or A / D |
| Gas | Automatic by default, ↑ or W for manual | ↑, W or Space |
| Brake | ↓ or S | ↓, S or Shift |
| Handbrake | Space | — |
| Turbo | Shift or X | — |
| Pause | Esc or P | Esc or P |
| Rewind | Z in solo time attack | — |

Slide into tight corners, pass rivals and thread gold gates for turbo. Red bends need a speed check. Each stage has three timed sectors. Rewinding marks a time attack as practice and protects the previous ghost. **C** changes camera on stages. **M** toggles sound. Touch buttons support simultaneous holds.

The cup awards 10, 7, 5, 3, 2 and 1 points. Ties go to wins, then podiums, then the last result. A cup keeps the same car and class through all six starts. The driver log shows badges, trophies and records.

## Saves

The workspace driver log keeps stage times and ghosts, classic best laps, paint unlocks, badges and the next cup grid. Guest progress lasts in this tab. Signed-in progress stays in the current browser. Use **Save and open** to write a separate WebOS checkpoint in guest Files or My files. Download guest files before closing the tab. Opening a file resets the selected event to its starting grid, paused. The original classic files are supported.

## Development

Use Node 24 and run these commands from this directory.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

`dist/` contains the desktop ESM entry, stylesheet and local assets. The game exports synchronous `mount(host)`. Use `node build.mjs --demo` and serve `dist/` over HTTP for a local demo without WebOS Files.

The simulation runs at 60 Hz. Canvas projects the authored road profiles, scenery and low-poly vehicles from the same track coordinates used by steering and collision detection. Dynamic Web Audio voices follow the engine, gear, nearest opponent, surface and tyres. Focus loss suspends play. The tests cover all cars on standard and mirror stages, cup rankings, practice rules, old files and malformed checkpoints.

See the [art and music credits](ASSETS.md) and [original design notes](design/README.md).

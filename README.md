# Pocket Rally — desktop integration

Pocket Rally is a three-track, three-lap time-trial game built on the standalone
rally rules model. It uses Phaser 4.2.1 for the responsive track view and keeps
vehicle, checkpoint, lap, penalty, ghost and medal state in the deterministic
model.

The app exports synchronous `mount(host)` and owns its Phaser instance,
listeners, audio context, resize observer and file subscription. It pauses on
focus loss and disposes idempotently. Desktop supports arrows/WASD plus Space
for gas and Shift for brake; phone-sized controls provide independent hold
buttons.

Choose **Resume**, then hold **Gas** to drive toward the next checkpoint.
Guest saves stay in this tab. Download the file from Files to keep a copy.
Signed-in players use My files through `host.storage.mirrorFileContext()`. The
versioned checkpoint contains persistent best-lap ghosts and medals, while an
active race is clearly restored at the start line and paused for explicit
resume. Files-route launches load directly without opening a second picker.
Save captures a paused snapshot and destination; changes made while storage is
pending remain unsaved, and closing during a save is guarded. Open rejects a
stale result if the race changes while its confirmation or file read is
pending. The desktop-window focus observer pauses on focus loss, workspace
switching, minimizing, or rolling up; browser blur and visibility changes also
pause the race.

## Browser compatibility

The December 15 WebOS guest preview passed on Linux Chromium using an NVIDIA
RTX PRO 6000 and using SwiftShader software rendering. Both tests included
keyboard and pointer input, a half-width window, maximizing, a guest save
and reopening by double-clicking the file in Files.

The driving test crossed a checkpoint, braked and reset to the track.
Reopening restored Circuit 2 and Quick steering at the starting line.
These tests used the matching Desktop and WebOS flight-and-rally review
branches. Signed-in sync, other adapters and physical phones still need
separate testing on this version.

## Tests

From this repository, run `npm ci --ignore-scripts`, `npm run typecheck` and
`npm test`. The driving test steers, accelerates and brakes through three laps
on each circuit with both handling presets. It checks every checkpoint, stays
on the road and reloads medals and best laps from the saved file.

## Remaining gates

No authored `rally-dash.riv` is supplied. The speed, lap and medal panel is rendered with
standard controls and does not close the Rive acceptance
gate. Physical-phone driving, full browser medal runs and performance/thermal evidence
remain unrun.

## Design requirements

The original [design brief, controls, save rules, artwork and acceptance plans](design/README.md) are retained as reference. They describe targets; the implementation and qualification status above takes precedence.

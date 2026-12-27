# TAF-Tracker

An eight-lane pattern sequencer for Node 24 or 26 and an 80×14 or larger terminal.
The bundled MIT TAF 1.3 runtime is the same subset as TAF-Paint 7b11722.
No npm install is required.

```sh
git clone https://github.com/lowtolerance/TAF-Tracker.git
cd TAF-Tracker
npm start -- "First Take"
```

Choose a cell with the mouse or arrows. Click the pitch strip or use
**Z S X D C V G B H N J M** for the chromatic octave starting at C.
Each entry advances one sixteenth note. Lanes 1–5 are sine, pulse, saw,
bass and bell. On lanes 6–8 any pitch triggers a kick, snare or hat.
Notes retrigger within the same lane and decay over up to four rows.

| Control | Action |
| --- | --- |
| 1–8 | Select lane |
| [ ] | Lower or raise octave |
| + − | Adjust tempo, 60–240 BPM |
| A | Append a 32-row pattern, up to eight |
| , . | Previous or next pattern |
| K L | Copy or paste a pattern |
| Backspace or Delete | Clear cell |
| U | Undo edit |
| Space | Play from the start or stop |
| W | Write editable .tracker.json and mono 22.05 kHz WAV |
| P then Y | Confirm public FM submission |
| Q | Exit, with a prompt for unsaved changes |

Run with the same title to reopen. Save replaces that project's files.
Playback uses Windows PowerShell SoundPlayer, macOS afplay or Linux ffplay.
WAV export works without a sound device. Use a terminal with SGR mouse
support for clicks. This version uses synthesized voices and linear pattern order.

## Nightline FM

Requires the station receiver enabled on nightlinebbs.com. Ask the sysop for
a private one-hour key bound to your artist name. In PowerShell 7 use

```powershell
$env:NIGHTLINE_FM_KEY = Read-Host -MaskInput 'FM key'
try { node main.js 'First Take' } finally { Remove-Item Env:NIGHTLINE_FM_KEY }
```

P then Y sends your title and pattern data over HTTPS. The station validates
and renders the track, spends the key once and lists it at /fm for on-demand
listening. Save locally first. Check the station before retrying a lost receipt.
No automatic airplay. The last 50 submissions are listed.

Run npm test for the terminal, synthesis and local HTTP integration tests.


## TAF 1.6 client support

Use `npm start -- --detect` at an interactive terminal to negotiate capabilities once.
Startup stays passive by default. Choose `--ansi` instead for keyboard-only CP437
or add `--keyboard-only` to disable pointer input. Add `--client-report` for a
redacted JSON report on stderr after exit. Use a literal `--` before filenames
matching options. Audio, file access and network permissions remain independent.
The vendored runtime source is pinned in `vendor/TAF-REVISION`. Embedded hosts
own their connection and should supply the scoped TAF app view directly.

### Local terminal settings

Pass `--bytes-per-second=2400` to give TAF an estimated **byte** budget per second. The session updates its suggested frame rate from actual writes and drain pressure. This is a rendering hint, not a transfer limit. `--reduced-motion` sets the caller's motion preference. Both work with passive `--ansi` and with opt-in `--detect`. Use `--` before literal filenames that resemble options. The offline terminal subset is pinned in [TAF-REVISION](vendor/TAF-REVISION).

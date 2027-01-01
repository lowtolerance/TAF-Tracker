# TAF-Tracker

An eight-lane pattern sequencer for Node 24 or 26. The grid fits a 48×14
terminal and expands at 80 columns. The MIT TAF 1.6 runtime is included.
No npm install is required.

```sh
git clone https://github.com/lowtolerance/TAF-Tracker.git
cd TAF-Tracker
npm start -- "First Take"
```

Choose a cell with the mouse or arrows. Click the pitch strip or use
**Z S X D C V G B H N J M** for the chromatic octave starting at C.
Each row is one sixteenth note. Lanes 1–5 are sine, pulse, saw,
bass and bell. On lanes 6–8 any pitch triggers a kick, snare or hat.
Notes retrigger within the same lane and decay over up to four rows.

| Control | Action |
| --- | --- |
| 1–8 | Select lane |
| Home / End, PgUp / PgDn | Jump to an edge or scroll a screen of rows |
| F | Cycle entry step through 1, 2, 4, 8 and 0 rows |
| [ ] | Lower or raise octave |
| + − | Adjust tempo, 60–240 BPM |
| A | Append a 32-row pattern, up to eight |
| , . | Previous or next pattern |
| K L | Copy or paste a pattern |
| Backspace or Delete | Clear cell |
| U / R | Undo or redo an edit |
| Space | Play from the start or stop |
| Enter | Audition just this pattern or stop |
| T / O | Mute or solo the selected lane for previews |
| ? | Show or close the controls |
| W | Write editable .tracker.json and mono 22.05 kHz WAV |
| P then Y | Confirm public FM submission |
| Q | Exit, with a prompt for unsaved changes |

Run with the same title to reopen. Save replaces that project's files.
Use step 0 to enter notes on several lanes at the same row. A solo overrides
the current mutes until you turn it off. Changing a mute leaves solo mode.
Monitoring only affects the next preview. Saves and confirmed FM submissions
always include every lane. Hosts can omit playback, save or FM services.
If the window shrinks below the grid size, W still saves and Q offers
to discard unsaved edits. Resize to see the full FM prompt before publishing.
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

With `--detect`, a client that supports RBI, such as Relay's experimental build, draws the app from
instructions. Add `--no-rbi` to stay in text, for example to copy from a Relay build without `VIEW1`.
Every other terminal gets the same output as before.

Pass `--bytes-per-second=2400` for adaptive drawing based on an estimated
link speed. File transfers keep their own limits. Use `--reduced-motion`
to set the caller's motion preference. Both work with passive `--ansi`
and with opt-in `--detect`.

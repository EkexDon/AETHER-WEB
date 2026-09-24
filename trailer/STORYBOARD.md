# AETHER-OS trailer — storyboard and recording notes

Everything in `public/media/` is recorded from the real AETHER-OS v0.2.0 UI
running in its browser preview (`npm run dev:mock` in the app repo) against
the app's built-in mock backend and demo vault. Nothing is mocked up or
painted over the app; the only additions are the recorder's post-production
layer (pointer, click ripples, key caps, lower-third captions, camera moves)
and the two title cards.

## Run it

```sh
cd trailer
npm install                 # Playwright only
npm run record              # cards + one take + render (≈ 12 min)
npm run record -- --only=take --no-render   # one part: cards | take
npm run render              # re-render public/media/ from .work/ without recording
```

- The recorder reuses a dev server that already answers on
  `http://127.0.0.1:1420/` (never stops it) and otherwise starts
  `npm run dev:mock` in `../../AETHER/AETHER-OS` (override with
  `AETHER_APP_DIR`, `AETHER_APP_URL`) and stops it afterwards. It refuses to
  record a page that is not in mock mode.
- Chromium: Playwright's own build if installed, else the newest cached
  `~/Library/Caches/ms-playwright/chromium-*` (or `CHROMIUM_PATH`).
- ffmpeg/ffprobe: `/opt/homebrew/bin` if present, else `PATH` (or `FFMPEG`,
  `FFPROBE`).
- `.work/` holds the raw frames (≈ 0.8 GB) and intermediates; it is
  git-ignored and safe to delete (`npm run render` needs it).

## How it is recorded

- **One take.** `lib/scenes.mjs` plays the whole storyboard in one
  continuous recording; the trailer (with captions) and the clean clips,
  hero loop and GIF (without) are all cut from it. If anything in the take
  fails, it is recorded again.
- **Capture.** Viewport 1440×900 CSS px at device scale factor 2, headless
  Chromium with `--force-device-scale-factor=2` (without it the screencast
  is 1x). Chrome DevTools `Page.startScreencast`, JPEG q93, every compositor
  frame with its capture timestamp; `render.mjs` assembles each segment with
  the real frame durations and resamples to constant 30 fps.
- **Pointer.** Drawn in post at 30 fps from the recorded input, onto the 2x
  capture before the camera, so it scales with the page it points at and
  stays smooth where the screencast delivers only 12–20 fps (Monaco, xterm,
  the graph canvas). Its path is a piecewise-linear overlay expression of
  the frame number, so it lands on the exact frame (a sendcmd-driven overlay
  ran several frames ahead of the page). While a drag runs the page draws the pointer and a
  lifted copy of the card instead, so both stay glued to what they drag.
  After clicking into a text field the pointer moves off the line, so it
  never covers what is typed.
- **Camera.** Post-production crops of the 2x capture, never past 1:1 in
  the 1920 px trailer (zoom ≤ 1.5, so nothing is upscaled). Most shots are
  composed on panel edges (the main column right of the sidebar, the note
  plus the agent panel, code over terminal); for every framing the page's
  visible line boxes are captured when the camera arrives and
  `snapCrop()` moves the crop's edges off any line of text or toolbar they
  would cut.
- **Captions and key caps** are rendered by Chromium as 1920×1200 PNGs with
  the app's bundled IBM Plex Sans and JetBrains Mono and composited after
  the camera, so they keep one size and place in every shot. A caption
  appears only once its subject is on screen and leaves before the cut.
- **Colour and encode.** BT.601 full range (JPEG) → BT.709 limited range,
  Lanczos scaling, 0.4 s crossfades between scenes, H.264 High (CRF 20,
  `+faststart`) and VP9 (CRF 33/34). No audio.
- **App state.** First-run wizard done, dark theme, teal accent, en-US, and
  a clock shifted to 10:24 on the current date (Home says "Good morning"),
  all set before the page loads. User preferences a returning user would
  have: three pinned notes, the agent panel 420 px wide, the IDE terminal
  400 px tall.
- **Demo data touch-ups** through the mock's own IPC (the app repo is not
  modified): the board task "Mock backend for browser preview" is renamed
  "Browser preview for design reviews", and the "Local-first Sync" note
  loses its `# Local-first Sync` heading, which the editor would show right
  under the identical note title.
- App scenes in the trailer play at 1.07x; the AI scenes play in real time.

## Scenes (trailer 84 s, 1920×1200, 30 fps)

| # | Scene | What happens on screen | Framing | Caption |
|---|-------|------------------------|---------|---------|
| 1 | intro | Card: mark draws, "AETHER-OS", "Your notes, your code, your AI. On your machine.", a real screenshot of Home | slow push-in | — |
| 2 | home | Whole window, then the main column; a line is added to today's note, a due task is ticked | main column | HOME · Your day at a glance: daily note, schedule and due tasks. |
| 3 | launcher | ⌘K, "local" (commands, notes and events in one list), refine to "local-first", ↵ opens the note | the palette, clear of the caption | LAUNCHER ⌘K · One search for commands, notes, events and files. |
| 4 | editor | A new first line "Decision: ship encrypted folder sync.", the `decision` tag in Properties, the note's task ticked | the note | NOTES · Plain Markdown files, with properties and tasks. |
| 5 | graph | The settled map, framed on its dense middle (set off camera through the graph's own pan/zoom); zoom into the hub, drag "AETHER-OS" so its links follow, hover "Local-first Sync" | the graph canvas | GRAPH · Every wikilink, mapped as a live graph. |
| 6 | ai-ask | ⌘J; "What did I decide about sync?" streams an answer that quotes the line typed in scene 4; the pointer reads along over the linked notes | note + agent panel | AI AGENT · Ask your vault. Answers link back to your notes. |
| 7 | ai-approve | "Run \`npm test\` in the demo app" → (cut) approval dialog (Dangerous, command, directory) → Approve → "Ran npm test · exit 0" | agent panel, then the dialog | AI AGENT · Anything risky waits for your approval. |
| 8 | tasks | Note Tasks board: tick a task (it moves to Done), drag another to In progress | the board | TASKS · Every checkbox from every note, on one board. (bottom right, over the empty Cancelled column) |
| 9 | ide | IDE: open `App.tsx` in Monaco, then `git status`, `ls src`, `cat src/utils/format.ts` in the embedded terminal | code over terminal | BUILD · Code editor, Git and a terminal, built in. (right, over the empty end of the code) |
| 10 | plugins | Enable "Random Note": the permission dialog lists exactly what it asks for → Enable plugin | main column, then the dialog | PLUGINS · Sandboxed plugins get only the permissions you grant. |
| 11 | history | History of the "AETHER-OS" note: side-by-side diff with the current file, Restore → confirm → "Note restored" | main column, then the window | HISTORY · Every save becomes a version. Compare and restore. |
| 12 | sync | Sync & Backup: Sync now ("Sync finished"), open the conflict and compare both versions | window, then the dialog | SYNC & BACKUP · End-to-end encrypted sync through any folder. No account. |
| 13 | themes | ⇧⌘L dark → light, ⇧⌘F focus mode, ⇧⌘L back to dark (into the dark outro) | window | THEMES · Light, dark and a distraction-free focus mode. |
| 14 | outro | Card: "Free · Local-first · macOS · Windows · Linux", "github.com/EkexDon/AETHER-OS", a real screenshot of the IDE | slow push-in | — |

Clean clips (no captions, 1280 px, 4–8 s; a longer take is sped up by at
most 15 % and its start trimmed): `launcher` (3), `editor` (4), `graph` (5),
`ai-agent` (6), `tasks` (8), `ide-terminal` (9), `plugins` (10), `themes`
(13). Hero loop (1600 px): palette → graph → the end of the AI answer →
task board, all dark, its tail crossfaded into its head so the loop has no
seam. GIF (960 px): palette → AI answer → task board, looped the same way.
The AI windows start late in the stream, so most of their time is the
finished, rendered answer. Posters: the hero loop's first frame (the
palette's results); the trailer poster is the finished answer next to the
note it quotes; clip posters are picked per clip (`POSTER_AT`), never on a
key cap or with the pointer over text.

## Deviations from the brief (and why)

- **No wikilink autocomplete in the editor.** The note editor (TipTap) has
  no `[[` suggestion popup in v0.2.0, so the editor scene shows typing, the
  Properties panel and a task instead.
- **The editor shows wikilinks as plain `[[…]]` text** — that is how the
  v0.2.0 editor renders them.
- **History uses the seeded "AETHER-OS" note, not the note edited in scene
  4.** Saving a note from the editor currently writes wikilinks back as
  `\[\[AETHER-OS\]\]` (tiptap-markdown escapes the brackets), which would
  show up in that note's diff. Reported to the orchestrator as an app bug;
  the trailer never shows a saved file's source.
- **AI answers come from the mock LLM.** They are grounded in the live demo
  vault the same way the real agent is (the answer quotes the decision typed
  in scene 4). The mock ends every answer with "_Answered by gemma2:2b (mock
  mode)._", which the real app never prints; the recorder drops exactly that
  line from the stream and nothing else. While an answer streams, the app
  shows raw Markdown until it finishes — that is the app's real behaviour,
  so the shots hold on the rendered answer afterwards.
- **One wait is cut.** Between "Run \`npm test\`…" and the approval dialog
  the agent spends about 1.5 s writing out its tool call as raw text; the
  trailer crossfades over it (`SCENE_CUTS` in `render.mjs`).
- **Terminal banner cleared.** The mock shell prints "AETHER mock shell";
  the recorder clears the screen (⌃L) off camera before the IDE scene. The
  mock terminal handles each keystroke through async IPC with random
  latency, so the recorder types there with at least 60 ms per key (faster
  typing arrives out of order in the mock only).

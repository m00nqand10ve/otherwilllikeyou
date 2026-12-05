> Other people will like you, but no one else will be like you.
>
> This game is adapted from the author's real experiences. We hope all of us are treated well.

# Our Story · A Pixel Narrative

[简体中文](README.md) · **English**

**▶ Play online · [otherwilllikeyou.vercel.app](https://otherwilllikeyou.vercel.app/)**

**▶ Desktop build · [Releases](https://github.com/m00nqand10ve/otherwilllikeyou/releases/latest)**

A non-commercial, fan-made pixel romance story. Act 1 is a phone shooter played in a
hallway and a bedroom; the screen then hands over to the school arc: the corridor, the
blackboard, the broadcast room, the evening broadcast, the CG by the white railing after
school, and then Act 3 — the third-act story layer and six ordinary school days — stopping
at the moment Yuno hands over the notebook in the corridor, and then Act 4, *The Things I
Don't Know*, which begins the next morning when he returns it. Between acts the story
returns several times to the town after school: walking home together, buying salt,
drawing a grid on the yard, the weekend minigames and a final request-song scene.

There is also a 3D trial of the town of Qinghe: walk the streets in first person, talk to
the characters, and sit down only when you are close enough to a stool or chair. It runs
from the same offline files as the 2D story and is reachable from the desktop build.

The whole game is static pages: **no build step, no server**. Double-click `index.html`
in Chrome to play from the start screen through to the latest ending.

## How to play

1. Double-click `index.html`. On the start screen, "开始完整故事" (Start the full story)
   clears local progress and starts from Act 1; if this device has progress, "继续上次"
   (Continue) continues from it. The chapter list below replays the opening of any act,
   with its own progress kept apart from the main save.
2. When Act 1 ends and the diary finishes, press `E`. The school arc loads into a
   full-screen frame inside the same page; the outer page never navigates away.
3. The school arc runs on: corridor → blackboard → broadcast room → evening broadcast →
   the corridor after the broadcast → the railing CG → the Act 3 story layer → six daily
   school chapters → the corridor ending. The final "回到开头" (Back to the start) link
   leaves the frame and returns to the start screen.

Common keys:

| Action | Key |
| --- | --- |
| Move | `WASD` / arrow keys |
| Interact / advance dialogue | `E` / `Enter` (dialogue also advances with `Space` or a click) |
| Pause (Act 1, school preview) | `Esc` |
| Restart the current act | `R` |

The blackboard and broadcast minigames have their own toolbars and rhythm mechanics;
prompts appear on screen. Inside a minigame `Space` is usually a hold/timing action
(charge a shot, push a box, tap the metronome), so follow the hint shown there.

## Layout

| Path | Contents |
| --- | --- |
| `index.html` | Full-story start screen: start fresh (clears local progress) / continue, plus a replay entry for each act |
| `prototype.html` | Act 1: hallway, bedroom, the phone shooter, closing diary; hosts the school arc in `#storyframe` |
| `school-preview.html` | School arc opening and corridor; entered after Act 1's diary |
| `act2/` | Blackboard and the transition to the broadcast room |
| `act3/` | Evening broadcast rhythm minigame |
| `act4/after-broadcast/` | The corridor after the broadcast; railing CG ending, then the Act 3 story layer |
| `act5/narrative/` | Act 3 story layer: the opening and the final corridor scene, handing over to Act 4 |
| `act5/` | Daily school chapters (separate entry: `daily.html`), six days and the chapter card |
| `act6/` | Act 4, *The Things I Don't Know*: ten story events, a request-song epilogue and eight daily minigames; `?daily=1` opens the daily hub |
| `town/` | The town after school: walking home, buying salt, chalk drawing, the weekend minigames and the request-song scene |
| `script/` | All story text (`our-story.script.js`), read through `shared/script-loader.js` |
| `shared/` | Shared script loading, save storage and campus route helpers |
| `assets/` | Pixel characters, scenes, CGs, tiles and Aseprite sources |
| `tools/` | Asset generation; `full-story-check.cjs` checks the start screen and chapter seams |
| `game/dust-corridor/` | The phone shooter inside Act 1 (built on claude-of-duty, MIT) |
| `game/qinghe-3d/` | 3D Qinghe town trial: first person, dialogue, sitting near a stool or chair |
| `desktop/` | Desktop wrapper (.NET + WebView2): the same static pages inside the system WebView2, no rewrite |

## Desktop build

[Releases](https://github.com/m00nqand10ve/otherwilllikeyou/releases/latest) includes a
Windows desktop installer. A small WebView2 shell runs the same static pages in this
repository — no Electron and no second copy of the game. The menu bar switches between the
2D story and the 3D town, fully offline.

The source lives in `desktop/`. The shell uses .NET Framework 4.8 and the Microsoft Edge
WebView2 runtime that ships with Windows 10/11 (normally installed with Edge). To rebuild:

```powershell
cd desktop
powershell -ExecutionPolicy Bypass -File .\build.ps1
powershell -ExecutionPolicy Bypass -File .\make-installer.ps1
```

## Tests

Node.js and a local Chrome are required (Playwright uses `channel: 'chrome'`). Install
the dependencies before the first run:

```bash
# from the repository root
cd game/dust-corridor
npm install
node tools/story-chain-check.mjs     # Act 1 → school arc → Act 3 story layer, end to end
node tools/act2-link-check.mjs       # Act 1 diary → in-page Act 2
node tools/return-check.mjs          # returning home and the diary after the phone shooter
node tools/act2-ui-check.mjs         # shared E / Esc / R across both acts
node tools/ui-parity-probe.mjs       # side-by-side UI screenshots
```

The blackboard, broadcast, Act 3 story, daily chapters, Act 4 and the town have their own
checks (from the repository root):

```bash
node act2/tools/check.cjs
node act3/tools/check.cjs
node act5/narrative/tools/check.cjs    # Act 3 opening + final corridor + hand-off to Act 4
node act5/tools/check.cjs
node act6/tools/check.cjs              # Act 4: eight daily minigames and the return to the story
node tools/town-check.cjs              # town scenes and the weekend minigames
node tools/script-check.cjs            # story-text key coverage
node tools/full-story-check.cjs        # start screen, continue, chapter replay, seams
```

## Assets and upstream

- Pixel characters, scenes and CGs are original to this project and released under MIT.
- The phone shooter in Act 1 is adapted from
  [claude-of-duty](https://github.com/Leonxlnx/claude-of-duty) (MIT). Its `LICENSE` and
  copyright notice are kept in `game/dust-corridor/LICENSE`.
- Uses Three.js at runtime; fonts are system fonts, and no font files are bundled.

## License

The code, documentation and original assets in this project are released under the MIT
License; see [LICENSE](LICENSE). Third-party components and assets keep their own
licenses and attribution requirements.

This is a non-commercial personal fan work; the characters and events are for
storytelling only and do not grant rights to any real person or commercial work.

# G1129: Granary Bolometer

G1129 is a 2D HTML5 Canvas arcade game in development. The player operates radiant bolometer sensors in terraced grain elevators, locating hidden heat sources in dark chambers while keeping grain moving through two competing output chutes.

> **Project status:** Phase 19 implementation. Both levels are playable: Level 1 is the hazard-free Training Room; Level 2 is a timed split-lane challenge requiring all heat sources mapped, both chute targets met, and hopper recovery when clogs occur. Phase 20 remains for final balancing, regression review, and release preparation.

## Game concept

The Training Room is a safe introduction: align the bolometer to reveal and map both configured heat sources while observing supply across two output chutes. The Split-Lane Challenge adds four hidden sources across two lanes, a sensor station in each lane, competing chute targets, configured auger hazards, and a 180-second countdown.

## Project architecture

The game is dependency-free and organized by responsibility. The runtime, renderer, input layer, operator movement, bolometer, mapping-objective, grain-supply, auger-hopper, and chute-allocation systems are implemented.

```text
granary-bolometer/
├── index.html          # Canvas host, accessible UI shell, stylesheet and script entry points
├── styles/
│   └── main.css        # Responsive layout, menus, HUD and overlays
├── src/
│   ├── main.js           # Startup, selected-level runtime, HUD, and game loop
│   ├── game.js           # Shared game-state lifecycle and transitions
│   ├── level-runtime.js  # Constructs gameplay systems from level data
│   ├── input.js          # Keyboard/pointer input mapping
│   ├── renderer.js       # Canvas drawing and world scaling
│   ├── environment.js    # Training Room and split-lane environment drawing
│   ├── menu-controller.js # Accessible state-specific menu actions
│   ├── levels/
│   │   ├── index.js      # Level registry and campaign order
│   │   ├── level-01.js   # Training Room configuration
│   │   └── level-02.js   # Split-Lane Challenge configuration
│   └── systems/          # Focused gameplay systems, including optional level timer
└── README.md
```

### File and folder responsibilities

- **HTML (`index.html`):** Provide the document structure, game canvas, accessible labels, and semantic containers for menus and status overlays. It should load the CSS and JavaScript entry point, not contain game rules.
- **CSS (`styles/`):** Handle page layout, responsive sizing, typography, menus, HUD, focus indicators, and state overlays. Canvas world rendering remains in JavaScript.
- **JavaScript (`src/`):** Own input, simulation, state transitions, level data, rendering coordination, and gameplay rules. `levels/index.js` defines campaign order; `level-runtime.js` constructs fresh systems for each selected level. `menu-controller.js` controls state-specific overlay actions and binds button handlers once.
- **Grain supply (`src/systems/grain-supply.js`):** Convert configured rates and elapsed seconds into incoming and transported tonnes, retaining the uncapped remainder in-system. Level 1's provisional rates are 18 tonnes/min incoming and 12 tonnes/min transport capacity; they are tuning values rather than project requirements.
- **Auger hoppers (`src/systems/auger-hopper.js`):** Configured hoppers clog after their configured amount of grain has moved since the last recovery. Any clogged hopper blocks the current shared transport flow. The operator can approach a clogged hopper and press E to recover it; a nearby clogged hopper takes priority over sensor-station deployment. The Training Room has no configured hoppers. Level 2 configures one hopper per lane with sequential thresholds.
- **Chute allocation (`src/systems/chute-allocation.js`):** Exactly two configured output chutes split only the grain actually transported by the shared supply system. Accessible percentage controls always total 100%. Level 1 starts at 50/50 with both targets unset. Level 2 targets 7.2 t/min north and 4.8 t/min south from the shared 12 t/min capacity; objective comparison tolerates differences up to 1e-9 t/min.
- **Level objectives (`src/systems/level-objectives.js`):** Combine configured mapping and balancing objectives independently of rendering. A level completes only when all configured objectives complete. Level 1 uses map-all only; Level 2 requires both map-all and balancing objectives.
- **Level timer (`src/systems/level-timer.js`):** Level 2 has a configurable 180-second countdown. It advances only while PLAYING, freezes when paused or the document is hidden, and triggers GAME_OVER only if objectives remain incomplete. Level 1 has no timer.
- **Assets (`assets/`):** Store only required, licensed art, audio, and fonts. Keep asset loading separate from simulation and provide graceful handling for missing optional media.
- **Documentation:** Keep this README aligned with what exists. Proposed paths above may be adjusted if implementation shows a simpler structure is more maintainable.

## Proposed game states

- **Menu:** Show the game title, accessible level selector, and Start Game action. No active level simulation runs.
- **Playing:** Advance the active level, accept player input, update hazards and throughput, and check objective/failure conditions.
- **Paused:** Escape or P pauses a playing level. Simulation freezes; Resume preserves progress, while Main Menu abandons and resets the current attempt before returning to the menu. Switching away from the tab still auto-pauses and resumes on return.
- **Level complete:** Level 1 completion freezes the Training Room and offers Continue to Level 2 or Replay Level 1.
- **Victory:** Completing both Level 2 objectives enters Victory, with actions to Replay Level 2 or start Level 1.
- **Game over:** Level 2 enters Game Over only when its timer expires before both objectives complete; restart starts a fresh Level 2 attempt.

State changes should be centralized so that pausing, restarting, and moving between levels reset or preserve only the intended data.

## Planned gameplay systems

- **Player:** The operator moves within chamber bounds and carries the bolometer; restarting resets position and velocity.
- **Radiant sensors:** The reusable bolometer rotates toward the mouse pointer or IJKL keyboard aim and emits a visible narrow scan cone. Level 1 keeps its default 440 logical-unit range; Level 2 configures a shorter 220-unit range to make lane positioning meaningful.
- **Heat sources:** The training setup has two data-driven hidden sources. A source must be within the 440-unit range and radius-aware alignment cone for 0.32 seconds before it is mapped; losing alignment resets incomplete scan progress, while mapped sources remain recorded.
- **Bolometer alignment:** Live lock feedback turns cyan on a valid target, shows a reticle and mapped-source marker, and updates the thermal-map HUD. Detection progress is evaluated against a level-configured mapping objective.
- **Heat-mapping objectives:** Levels define an objective id, title, description, completion label, objective type, and target sources. `map-all` requires every target source; `map-count` requires a configured number of targets. Validation prevents duplicate or unknown targets. Level 1 uses `map-all` for its two sources.
- **Auger hopper hazards:** Configured hoppers transition from operational to clogged after their configured amount of grain has moved since recovery. Clogs block the shared transport flow, display a persistent HUD warning and Canvas marker, and can be recovered by approaching the affected hopper and pressing E. E prioritizes the nearest in-range clogged hopper; when none is in range, the existing nearby sensor-station deployment remains available. Level 1 has no configured hoppers. Level 2 configures two sequential clogs; the countdown makes recovery delay consequential without adding a separate clog penalty.
- **Supply throughput:** The standalone grain-supply system tracks total incoming grain, total moved grain, the current moving rate, and uncapped in-system quantity using elapsed time. Supply updates only while the level is playing and resets with the level. Level 1 currently uses provisional values of 18 tonnes/min incoming, 12 tonnes/min maximum transport, and 0 tonnes initial in-system; these are tunable configuration, not official requirements. Clogs suspend transport while incoming grain continues to accumulate without a storage limit. The chute system allocates only the actual transported flow.
- **Two output chutes:** The configured north and south chutes receive allocated supply. Accessible percentage controls keep their combined allocation at exactly 100%, and the HUD shows current flow and each level-configured target. Level 1 starts at 50/50; both targets are null and display “Not configured.” Allocation does not itself complete an objective or trigger penalties.
- **Level objective evaluation:** Levels may configure mapping and target-flow balancing objectives. All configured objectives must complete for level completion; a balancing objective cannot complete when any required chute target is unset. Level 1 configures only the existing map-all objective, so it remains hazard-free and does not require balancing.
- **Two levels:** Level 1 is a controlled tutorial. Level 2 uses a visibly split-lane environment, four sources, shorter-range 220-unit sensing, a sensor station in each lane, two configured hopper hazards, both configured chute targets, and a countdown. The station placements make lane positioning meaningful while keeping each lane's targets reachable. Both levels reuse the same gameplay systems and can be selected directly from the menu.
- **Level 1 objective:** The Training Room completes when all configured heat sources are mapped. It has no balancing objective because its chute targets remain unset. The HUD count and meter reflect mapped sources only, and the completion overlay offers replay. It has no timer or hazards, so no failure condition is active; R restarts the level instantly.
- **Level 2 objective:** Map all four sources across both lanes and meet the north and south chute flow targets before the countdown expires. Reach the west/east stations with E to change sensing positions, recover clogged augers with E, and use the chute sliders to balance flow.

## Controls

Keyboard input is captured while the game view is focused. WASD or arrow keys move the operator, mouse or IJKL aim the bolometer, and Space or a primary click deploys from the main menu. Use the accessible range controls in the output panel to adjust each chute's allocation; changing either control sets the other to the complementary percentage. E recovers a nearby clogged hopper, or deploys at a nearby sensor station if no clogged hopper is in range. Escape or P pauses while playing:

| Input | Action |
| --- | --- |
| Arrow keys or WASD | Move the operator within the chamber bounds |
| Mouse movement | Aim; hold the beam on a source to map it |
| IJKL | Aim in cardinal/diagonal directions; hold steady to map |
| Left mouse button or Space | Deploy from the main menu; restart after completion |
| R | Restart the currently selected level attempt |
| E | Recover nearest in-range clogged hopper; otherwise deploy at nearby sensor station |
| Output panel sliders | Set either chute's allocation; the other receives the remaining percentage |
| Escape or P | Pause while playing |

The current scheme avoids movement conflicts: WASD/arrows move the operator, mouse/IJKL aim, and Space or primary click deploys from the main menu or restarts after completion. Choose either level from the menu selector. R restarts the active level. Escape or P pauses while playing; Resume returns to the same attempt without resetting it, while Main Menu abandons and resets the attempt. The output panel sliders adjust allocation without changing those bindings. E recovers the nearest in-range clogged hopper, or deploys the operator at a nearby sensor station when no clogged hopper is in range. Automatic tab-hidden pause and resume remain enabled.

## Development roadmap (20 phases)

Each phase should be reviewed before starting the next. This roadmap describes intended work, not completed features.

1. **Project inspection and foundation:** Inspect repository and history; document concept, architecture, states, systems, and roadmap. *(Complete.)*
2. **Requirements and acceptance criteria:** Resolve control, objective, failure, accessibility, and completion rules into testable requirements. *(Foundation documented.)*
3. **Runtime skeleton:** Add the HTML shell, responsive canvas host, CSS baseline, and JavaScript startup entry point. *(Complete: interface and Canvas rendering foundation; gameplay remains out of scope.)*
4. **Game state and loop:** Implement the fixed-step or otherwise stable update loop and centralized menu/playing/paused/end-state transitions. *(Engine loop and six-state manager implemented.)*
5. **Input layer:** Add keyboard and pointer handling, focus behavior, and proposed control mapping. *(Complete: focused keyboard commands and pointer coordinates are normalized to the logical Canvas.)*
6. **Canvas renderer:** Establish coordinate spaces, scaling, draw ordering, and a readable dark-chamber visual baseline. *(Complete: industrial environment rendered through layered background, midground, and foreground passes.)*
7. **Player interaction:** Implement the operator's movement or station interaction model according to finalized requirements. *(Complete: smooth two-axis movement with chamber bounds and a Canvas-rendered operator.)*
8. **Bolometer sensor system:** Implement reusable radiant-sensor aiming, alignment feedback, hidden-source detection, and thermal-map progress. *(Complete: mouse/IJKL aiming and two configurable training heat sources.)*
9. **Level 1 Training Room:** Implement a playable first level with a map-all-sources objective, completion state, briefing, and instant restart. *(Complete: both configured sources must be detected; this hazard-free room has no failure trigger.)*
10. **Level 1 gameplay polish and validation:** Improve acquisition feedback, objective clarity, completion/restart presentation, and detection/input reliability. *(Complete: 0.32-second stable-lock mapping, acquisition rings, persistent mapped markers, and Level 1 integration coverage.)*
11. **Level-specific sensor arrays:** Add per-level sensor stations, deployment and calibration parameters. *(Complete: Level 1 defines one validated Training Station, E deploys it within interaction range, and the bolometer uses station-specific range, cone, dwell, and turn-rate calibration.)*
12. **Heat mapping objectives:** Connect detected sources to level-specific mapping requirements and progression. *(Complete: validated `map-all` and `map-count` objective evaluation, Level 1 target configuration, objective HUD feedback, and objective-driven completion.)*
13. **Grain supply simulation:** Model supply flow and measurable throughput across the elevator. *(Complete: configurable elapsed-time grain accounting, incoming and moving-rate readouts, in-system quantity, and reset/pause-state integration. Level 1 calibration values are provisional.)*
14. **Auger hopper hazards:** Implement clog states, warnings, and player recovery interactions. *(Complete: configurable flow-threshold clogs block grain transport, provide HUD/Canvas warnings, and recover through context-sensitive E interaction. Level 1 remains configured without hazards.)*
15. **Competing output chutes:** Implement two destinations, allocation controls, and flow feedback. *(Complete: configurable north/south chutes split actual transported grain; accessible controls maintain a 100% total, current and target flow are shown, and Level 1 targets remain explicitly unconfigured.)*
16. **Level objectives and progression:** Connect mapping and balancing objectives to level completion, next-level flow, victory, and failure. *(Objective evaluation was completed in Phase 16; campaign progression and final outcomes were integrated with Level 2 in Phase 19.)*
17. **HUD and menus:** Build clear status, objective, pause, level-complete, victory, and game-over interfaces. *(Complete: mission and mapping HUD, grain/hopper/chute telemetry, pause/resume/main-menu controls, and state-specific overlays. Phase 19 adds level selection and active campaign actions.)*
18. **Audio and visual polish:** Add licensed/original feedback effects and improve readability, animation, and presentation. *(In progress: Phase 18.1 improves HUD contrast and small-screen chute readability, removes narrow-viewport overflow, and respects reduced-motion preferences for Canvas discovery effects. Phase 18.2 separates requested aim from the actual beam endpoint, renders the calibrated scan cone, scales sensor marks and mapped labels to Canvas size, and adds distinct local alignment/scanning feedback with a non-live scan meter. Phase 18.3 clarifies allocation versus flow, diagrams shared transport to both chutes, and distinguishes blocked zero flow. Original audio feedback remains pending.)*
19. **Balance and quality review:** Implemented Level 2, direct level selection, campaign progression, split-lane rendering, configured chute targets and hoppers, and a pause-aware countdown. Phase 20 remains for balance, regression, accessibility, and release review.
20. **Release preparation:** Verify both levels, document controls and known limitations, run final regression/browser checks, and prepare release notes.

## Development principles

- Keep the project small and dependency-free unless a concrete need justifies a dependency.
- Separate level configuration, simulation, input, and drawing so mechanics can be tuned without rewriting the renderer.
- Use clear feedback for sensor alignment, heat detection, hopper clogs, and chute throughput.
- Preserve existing project work and keep changes within this game folder.
- Update this README when implementation decisions replace proposals above.

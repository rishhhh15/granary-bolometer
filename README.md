# G1129: Granary Bolometer

G1129 is a 2D HTML5 Canvas arcade game in development. The player operates radiant bolometer sensors in terraced grain elevators, locating hidden heat sources in dark chambers while keeping grain moving through two competing output chutes.

> **Project status:** Phase 17 (HUD and menus). The Training Room retains its validated map-all objective, sensor station, grain-flow simulation, and hazard-free configuration. Level completion requires every objective configured for that level. Level 1 has no balancing objective and both chute target rates remain unset. Level 2, next-level progression, a victory trigger, and failure conditions are not implemented.

## Game concept

The Training Room is the first playable level: align the bolometer to reveal and map both configured heat sources while observing supply across two output chutes. It remains hazard-free. Level 2 is not implemented yet.

## Project architecture

The game is dependency-free and organized by responsibility. The runtime, renderer, input layer, operator movement, bolometer, mapping-objective, grain-supply, auger-hopper, and chute-allocation systems are implemented.

```text
granary-bolometer/
├── index.html          # Canvas host, accessible UI shell, stylesheet and script entry points
├── styles/
│   └── main.css        # Responsive layout, menus, HUD and overlays
├── src/
│   ├── main.js          # Startup and coordination of the game loop and state transitions
│   ├── game.js          # Session lifecycle and shared game rules
│   ├── input.js         # Keyboard/pointer input mapping
│   ├── renderer.js      # Canvas drawing, camera and visual effects
│   ├── levels.js        # Data/configuration for the two levels
│   ├── levels/         # Level configuration and objectives
│   │   └── level-01.js # Training Room heat sources and objective
│   ├── systems/         # Focused gameplay systems
│   │   ├── player.js    # Bounded operator movement and sensor mounting point
│   │   └── bolometer.js # Reusable aiming, heat detection and thermal-map progress
├── assets/
│   ├── images/          # Original or properly licensed raster artwork
│   ├── audio/           # Original or properly licensed sound effects and music
│   └── fonts/           # Properly licensed local fonts, if needed
└── README.md
```

### File and folder responsibilities

- **HTML (`index.html`):** Provide the document structure, game canvas, accessible labels, and semantic containers for menus and status overlays. It should load the CSS and JavaScript entry point, not contain game rules.
- **CSS (`styles/`):** Handle page layout, responsive sizing, typography, menus, HUD, focus indicators, and state overlays. Canvas world rendering remains in JavaScript.
- **JavaScript (`src/`):** Own input, simulation, state transitions, level data, rendering coordination, and gameplay rules. Keep systems small and communicate through explicit game/session data rather than coupling everything to the DOM. `menu-controller.js` controls state-specific overlay actions and binds button handlers once.
- **Grain supply (`src/systems/grain-supply.js`):** Convert configured rates and elapsed seconds into incoming and transported tonnes, retaining the uncapped remainder in-system. Level 1's provisional rates are 18 tonnes/min incoming and 12 tonnes/min transport capacity; they are tuning values rather than project requirements.
- **Auger hoppers (`src/systems/auger-hopper.js`):** Configured hoppers clog after their configured amount of grain has moved since the last recovery. Any clogged hopper blocks the current shared transport flow. The operator can approach a clogged hopper and press E to recover it; a nearby clogged hopper takes priority over sensor-station deployment. Clog thresholds are level tuning, not official requirements. The Training Room has no configured hoppers.
- **Chute allocation (`src/systems/chute-allocation.js`):** Exactly two configured output chutes split only the grain actually transported by the shared supply system. Their accessible percentage controls always total 100%; each chute reports current flow and its level-configured target, or “Not configured” when the target is null. Level 1 starts at a neutral 50/50 allocation with both targets unset; the allocation is a flow-control setting, not a balancing objective. A clogged hopper blocks transport to both chutes. No chute capacity, penalty, or failure behavior is implemented.
- **Level objectives (`src/systems/level-objectives.js`):** Combine configured mapping and balancing objectives independently of rendering. A level completes only when all its configured objectives complete. A configured balancing objective with any null target remains unconfigured and incomplete; configured targets are met only when measured current flow exactly matches each target. Level 1 configures only its existing map-all objective, so its completion behavior is unchanged.
- **Assets (`assets/`):** Store only required, licensed art, audio, and fonts. Keep asset loading separate from simulation and provide graceful handling for missing optional media.
- **Documentation:** Keep this README aligned with what exists. Proposed paths above may be adjusted if implementation shows a simpler structure is more maintainable.

## Proposed game states

- **Menu:** Show the game title and Start Game action. No active level simulation runs.
- **Playing:** Advance the active level, accept player input, update hazards and throughput, and check objective/failure conditions.
- **Paused:** Escape or P pauses a playing level. Simulation freezes; Resume preserves progress, while Main Menu abandons and resets the current attempt before returning to the menu. Switching away from the tab still auto-pauses and resumes on return.
- **Level complete:** Freeze the completed level, show the result, and offer Replay. No Next Level action is shown because Level 2 does not exist.
- **Victory:** A presentation screen is prepared with a replay route, but no victory trigger or final-game completion rule exists; normal gameplay cannot enter this state.
- **Game over:** A presentation screen is prepared with a restart route, but no failure conditions or triggers exist; normal gameplay cannot enter this state.

State changes should be centralized so that pausing, restarting, and moving between levels reset or preserve only the intended data.

## Planned gameplay systems

- **Player:** The operator moves within chamber bounds and carries the bolometer; restarting resets position and velocity.
- **Radiant sensors:** The reusable bolometer rotates toward the mouse pointer or IJKL keyboard aim, emits a visible narrow scan cone, and has a configurable 440 logical-unit range.
- **Heat sources:** The training setup has two data-driven hidden sources. A source must be within the 440-unit range and radius-aware alignment cone for 0.32 seconds before it is mapped; losing alignment resets incomplete scan progress, while mapped sources remain recorded.
- **Bolometer alignment:** Live lock feedback turns cyan on a valid target, shows a reticle and mapped-source marker, and updates the thermal-map HUD. Detection progress is evaluated against a level-configured mapping objective.
- **Heat-mapping objectives:** Levels define an objective id, title, description, completion label, objective type, and target sources. `map-all` requires every target source; `map-count` requires a configured number of targets. Validation prevents duplicate or unknown targets. Level 1 uses `map-all` for its two sources.
- **Auger hopper hazards:** Configured hoppers transition from operational to clogged after their configured amount of grain has moved since recovery. Clogs block the shared transport flow, display a persistent HUD warning and Canvas marker, and can be recovered by approaching the affected hopper and pressing E. E prioritizes the nearest in-range clogged hopper; when none is in range, the existing nearby sensor-station deployment remains available. Level 1 has no configured hoppers and remains hazard-free. Clogs add no timer, failure condition, or penalty.
- **Supply throughput:** The standalone grain-supply system tracks total incoming grain, total moved grain, the current moving rate, and uncapped in-system quantity using elapsed time. Supply updates only while the level is playing and resets with the level. Level 1 currently uses provisional values of 18 tonnes/min incoming, 12 tonnes/min maximum transport, and 0 tonnes initial in-system; these are tunable configuration, not official requirements. Clogs suspend transport while incoming grain continues to accumulate without a storage limit. The chute system allocates only the actual transported flow.
- **Two output chutes:** The configured north and south chutes receive allocated supply. Accessible percentage controls keep their combined allocation at exactly 100%, and the HUD shows current flow and each level-configured target. Level 1 starts at 50/50; both targets are null and display “Not configured.” Allocation does not itself complete an objective or trigger penalties.
- **Level objective evaluation:** Levels may configure mapping and target-flow balancing objectives. All configured objectives must complete for level completion; a balancing objective cannot complete when any required chute target is unset. Level 1 configures only the existing map-all objective, so it remains hazard-free and does not require balancing.
- **Two levels:** Use level data for distinct chamber/terrace layouts, source placements, hazard parameters, and objectives. Do not duplicate core simulation logic to create level differences.
- **Level 1 objective:** The Training Room completes when all configured heat sources are mapped. It has no balancing objective because its chute targets remain unset. The HUD count and meter reflect mapped sources only, and the completion overlay offers replay. It has no timer or hazards, so no failure condition is active; R restarts the level instantly.

Remaining scoring rules and failure conditions for later hazard-based levels will be established in their gameplay phases.

## Controls

Keyboard input is captured while the game view is focused. WASD or arrow keys move the operator, mouse or IJKL aim the bolometer, and Space or a primary click deploys from the main menu. Use the accessible range controls in the output panel to adjust each chute's allocation; changing either control sets the other to the complementary percentage. E recovers a nearby clogged hopper, or deploys at a nearby sensor station if no clogged hopper is in range. Escape or P pauses while playing:

| Input | Action |
| --- | --- |
| Arrow keys or WASD | Move the operator within the chamber bounds |
| Mouse movement | Aim; hold the beam on a source to map it |
| IJKL | Aim in cardinal/diagonal directions; hold steady to map |
| Left mouse button or Space | Deploy from the main menu; restart after completion |
| R | Restart the current Training Room attempt |
| E | Recover nearest in-range clogged hopper; otherwise deploy at nearby sensor station |
| Output panel sliders | Set either chute's allocation; the other receives the remaining percentage |
| Escape or P | Pause while playing |

The current scheme avoids movement conflicts: WASD/arrows move the operator, mouse/IJKL aim, and Space or primary click deploys from the main menu or restarts after completion. R restarts during play. Escape or P pauses while playing; Resume returns to the same attempt without resetting it, while Main Menu abandons and resets the attempt before returning to the start screen. The output panel sliders adjust allocation without changing those bindings. E recovers the nearest in-range clogged hopper, or deploys the operator at a nearby sensor station when no clogged hopper is in range. Automatic tab-hidden pause and resume remain enabled.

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
16. **Level objectives and progression:** Connect mapping and balancing objectives to level completion, next-level flow, victory, and failure. *(Partial: reusable objective evaluation gates level completion on every configured objective. Level 1 remains map-all only; Level 2, next-level progression, victory, and failure conditions remain unimplemented.)*
17. **HUD and menus:** Build clear status, objective, pause, level-complete, victory, and game-over interfaces. *(Complete: readable mission and mapping HUD, grain/hopper/chute telemetry, Start Game menu, pause/resume/main-menu controls, Level Complete with Replay, and prepared Victory/Game Over presentations. No score or timer values are invented. Level 2, next-level progression, victory triggers, and failure conditions remain unimplemented.)*
18. **Audio and visual polish:** Add licensed/original feedback effects and improve readability, animation, and presentation. *(In progress: Phase 18.1 improves HUD contrast and small-screen chute readability, removes narrow-viewport overflow, and respects reduced-motion preferences for Canvas discovery effects. Phase 18.2 separates requested aim from the actual beam endpoint, renders the calibrated scan cone, scales sensor marks and mapped labels to Canvas size, and adds distinct local alignment/scanning feedback with a non-live scan meter. Phase 18.3 clarifies allocation versus flow, diagrams shared transport to both chutes, and distinguishes blocked zero flow. Original audio feedback remains pending.)*
19. **Balance and quality review:** Tune both levels and review usability, accessibility, performance, and edge cases.
20. **Release preparation:** Verify the final build, document controls and known limitations, and prepare the release/commit notes.

## Development principles

- Keep the project small and dependency-free unless a concrete need justifies a dependency.
- Separate level configuration, simulation, input, and drawing so mechanics can be tuned without rewriting the renderer.
- Use clear feedback for sensor alignment, heat detection, hopper clogs, and chute throughput.
- Preserve existing project work and keep changes within this game folder.
- Update this README when implementation decisions replace proposals above.

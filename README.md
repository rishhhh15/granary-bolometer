# G1129: Granary Bolometer

G1129 is a planned 2D HTML5 Canvas arcade game. The player operates radiant bolometer sensors in terraced grain elevators, locating hidden heat sources in dark chambers while keeping grain moving through two competing output chutes.

> **Project status:** Phase 07 (player interaction). The HTML/CSS interface, Canvas engine, layered grain-elevator environment, keyboard/pointer input, and bounded operator movement are in place. Sensor aiming and level mechanics have not been implemented.

## Game concept

Each level asks the player to align bolometer sensors to reveal and map hidden heat sources, manage grain supply through a limited-capacity system, and deal with clogged auger hoppers. The player must balance throughput between two output chutes while meeting the level's objectives. The game is intended to have two distinct playable levels with different layouts and challenge parameters; their exact designs will be established during implementation.

## Proposed project architecture

Keep the game dependency-free and organized by responsibility as implementation begins. The following tree is a plan, not a description of files that already exist:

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
│   └── systems/         # Focused player, sensor, heat, hopper and chute logic
├── assets/
│   ├── images/          # Original or properly licensed raster artwork
│   ├── audio/           # Original or properly licensed sound effects and music
│   └── fonts/           # Properly licensed local fonts, if needed
└── README.md
```

### File and folder responsibilities

- **HTML (`index.html`):** Provide the document structure, game canvas, accessible labels, and semantic containers for menus and status overlays. It should load the CSS and JavaScript entry point, not contain game rules.
- **CSS (`styles/`):** Handle page layout, responsive sizing, typography, menus, HUD, focus indicators, and state overlays. Canvas world rendering remains in JavaScript.
- **JavaScript (`src/`):** Own input, simulation, state transitions, level data, rendering coordination, and gameplay rules. Keep systems small and communicate through explicit game/session data rather than coupling everything to the DOM.
- **Assets (`assets/`):** Store only required, licensed art, audio, and fonts. Keep asset loading separate from simulation and provide graceful handling for missing optional media.
- **Documentation:** Keep this README aligned with what exists. Proposed paths above may be adjusted if implementation shows a simpler structure is more maintainable.

## Proposed game states

- **Menu:** Show the game title and start or resume entry points. No active level simulation runs.
- **Playing:** Advance the active level, accept player input, update hazards and throughput, and check objective/failure conditions.
- **Paused:** Freeze simulation and provide a clear route back to playing or to the menu.
- **Level complete:** Freeze the completed level and show its result and a route to the next level or replay.
- **Victory:** Show completion after both levels' objectives are met, with a replay route.
- **Game over:** Show the failure outcome and a restart route. Define concrete failure conditions during gameplay design.

State changes should be centralized so that pausing, restarting, and moving between levels reset or preserve only the intended data.

## Planned gameplay systems

- **Player:** Represent the operator's controllable actions and interaction limits. The first implementation should keep movement and interaction rules consistent across levels.
- **Radiant sensors:** Aimable devices that emit a readable beam or scan to expose chamber information. Their reach, cadence, and interaction model remain design decisions for implementation.
- **Heat sources:** Hidden level entities revealed or mapped by sensor coverage. Give each source an explicit detection state and level objective relationship.
- **Bolometer alignment:** A focused interaction for adjusting sensor direction/position and reading alignment feedback. Alignment should be legible and should drive detection, rather than act as decorative UI.
- **Auger hopper hazards:** Hoppers can clog and disrupt supply flow. Track their operational/clogged state and provide understandable warning and recovery interactions once designed.
- **Supply throughput:** Track grain entering and moving through the elevator so that hopper behavior and chute allocation have a shared, understandable flow model.
- **Two output chutes:** Competing destinations that receive allocated supply. Level objectives should require balancing their throughput, with clear feedback about current and target flow.
- **Two levels:** Use level data for distinct chamber/terrace layouts, source placements, hazard parameters, and objectives. Do not duplicate core simulation logic to create level differences.

All numeric tuning, exact controls, scoring, and failure thresholds are intentionally undecided at this foundation phase.

## Proposed controls

Keyboard input is captured while the game view is focused. Movement and menu deployment are active; sensor and station actions remain planned for later phases:

| Input | Proposed action |
| --- | --- |
| Arrow keys or WASD | Move the operator within the chamber bounds |
| Mouse or arrow keys | Aim the selected radiant sensor |
| Left mouse button or Space | Deploy from the menu; future sensor/station activation |
| E | Interact with a nearby hopper or station |
| Escape or P | Pause or resume |

The final scheme should avoid conflicting actions, support keyboard use, and display its bindings in the menu or help overlay.

## Development roadmap (20 phases)

Each phase should be reviewed before starting the next. This roadmap describes intended work, not completed features.

1. **Project inspection and foundation:** Inspect repository and history; document concept, architecture, states, systems, and roadmap. *(Complete.)*
2. **Requirements and acceptance criteria:** Resolve control, objective, failure, accessibility, and completion rules into testable requirements. *(Foundation documented.)*
3. **Runtime skeleton:** Add the HTML shell, responsive canvas host, CSS baseline, and JavaScript startup entry point. *(Complete: interface and Canvas rendering foundation; gameplay remains out of scope.)*
4. **Game state and loop:** Implement the fixed-step or otherwise stable update loop and centralized menu/playing/paused/end-state transitions. *(Engine loop and six-state manager implemented.)*
5. **Input layer:** Add keyboard and pointer handling, focus behavior, and proposed control mapping. *(Complete: focused keyboard commands and pointer coordinates are normalized to the logical Canvas.)*
6. **Canvas renderer:** Establish coordinate spaces, scaling, draw ordering, and a readable dark-chamber visual baseline. *(Complete: industrial environment rendered through layered background, midground, and foreground passes.)*
7. **Player interaction:** Implement the operator's movement or station interaction model according to finalized requirements. *(Complete: smooth two-axis movement with chamber bounds and a Canvas-rendered operator.)*
8. **Level data model:** Define reusable level configuration and the two distinct chamber layouts.
9. **Terraced elevator geometry:** Render and interact with chamber and terrace structures from level data.
10. **Radiant sensor entities:** Add sensor placement, selection, and lifecycle.
11. **Bolometer alignment:** Implement aiming/alignment feedback and sensor activation rules.
12. **Heat-source detection:** Add hidden heat-source state, scan coverage, reveal/map feedback, and objective tracking.
13. **Grain supply simulation:** Model supply flow and measurable throughput across the elevator.
14. **Auger hopper hazards:** Implement clog states, warnings, and player recovery interactions.
15. **Competing output chutes:** Implement two destinations, allocation controls, and flow feedback.
16. **Level objectives and progression:** Connect mapping and balancing objectives to level completion, next-level flow, victory, and failure.
17. **HUD and menus:** Build clear status, objective, pause, level-complete, victory, and game-over interfaces.
18. **Audio and visual polish:** Add licensed/original feedback effects and improve readability, animation, and presentation.
19. **Balance and quality review:** Tune both levels and review usability, accessibility, performance, and edge cases.
20. **Release preparation:** Verify the final build, document controls and known limitations, and prepare the release/commit notes.

## Development principles

- Keep the project small and dependency-free unless a concrete need justifies a dependency.
- Separate level configuration, simulation, input, and drawing so mechanics can be tuned without rewriting the renderer.
- Use clear feedback for sensor alignment, heat detection, hopper clogs, and chute throughput.
- Preserve existing project work and keep changes within this game folder.
- Update this README when implementation decisions replace proposals above.

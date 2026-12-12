import { GAME_STATE } from './game.js';

const ACTIONS_BY_STATE = Object.freeze({
  [GAME_STATE.MENU]: Object.freeze(['start']),
  [GAME_STATE.PAUSED]: Object.freeze(['resume', 'mainMenu']),
  [GAME_STATE.LEVEL_COMPLETE]: Object.freeze(['replay']),
  [GAME_STATE.VICTORY]: Object.freeze(['victoryReplay']),
  [GAME_STATE.GAME_OVER]: Object.freeze(['gameOverRestart']),
  [GAME_STATE.PLAYING]: Object.freeze([]),
});

export const MENU_ACTION_IDS = Object.freeze([
  'start',
  'resume',
  'mainMenu',
  'replay',
  'victoryReplay',
  'gameOverRestart',
]);

export function getMenuActionsForState(state) {
  return ACTIONS_BY_STATE[state] ?? Object.freeze([]);
}

export function getMenuScreen(state, {
  levelNumber = 1,
  levelName = 'Training Room',
  objectiveDescription = 'Map every hidden heat source',
  detectedCount = 0,
  requiredCount = 0,
  completionLabel = 'Level objectives complete',
} = {}) {
  switch (state) {
    case GAME_STATE.MENU:
      return {
        kicker: `LEVEL ${String(levelNumber).padStart(2, '0')} / ${levelName.toUpperCase()}`,
        title: 'GRANARY BOLOMETER',
        body: `${objectiveDescription}. Align the bolometer and hold steady to scan.`,
      };
    case GAME_STATE.PAUSED:
      return {
        kicker: 'OPERATIONS SUSPENDED',
        title: 'PAUSED',
        body: 'Gameplay is frozen and progress is preserved. Resume to continue or return to the Main Menu.',
      };
    case GAME_STATE.LEVEL_COMPLETE:
      return {
        kicker: `LEVEL ${String(levelNumber).padStart(2, '0')} / COMPLETE`,
        title: 'LEVEL COMPLETE',
        body: `${detectedCount}/${requiredCount} targets mapped · ${completionLabel} · Replay to survey again.`,
      };
    case GAME_STATE.VICTORY:
      return {
        kicker: 'CAMPAIGN PRESENTATION',
        title: 'VICTORY',
        body: 'This screen is reserved. Level 2 and a final victory condition are not configured.',
      };
    case GAME_STATE.GAME_OVER:
      return {
        kicker: 'FAILURE PRESENTATION',
        title: 'GAME OVER',
        body: 'This screen is reserved. No failure conditions are configured.',
      };
    default:
      return null;
  }
}

/** Binds each menu action once and only runs it while its screen is active. */
export class MenuController {
  #buttons;
  #states;
  #startLevel;
  #returnToMenu;
  #listeners = new Map();

  constructor(buttons, states, { startLevel, returnToMenu } = {}) {
    if (!buttons || !states || typeof states.setState !== 'function'
      || typeof startLevel !== 'function' || typeof returnToMenu !== 'function') {
      throw new TypeError('MenuController requires buttons, game states, and start/menu actions.');
    }

    for (const action of MENU_ACTION_IDS) {
      if (!buttons[action] || typeof buttons[action].addEventListener !== 'function'
        || typeof buttons[action].removeEventListener !== 'function') {
        throw new TypeError(`MenuController requires a button for the ${action} action.`);
      }
    }

    this.#buttons = buttons;
    this.#states = states;
    this.#startLevel = startLevel;
    this.#returnToMenu = returnToMenu;

    for (const action of MENU_ACTION_IDS) {
      const listener = () => this.#activate(action);
      this.#listeners.set(action, listener);
      this.#buttons[action].addEventListener('click', listener);
    }

    this.render(states.state);
  }

  render(state) {
    const visibleActions = new Set(getMenuActionsForState(state));
    for (const action of MENU_ACTION_IDS) {
      this.#buttons[action].hidden = !visibleActions.has(action);
    }
  }

  #activate(action) {
    if (!getMenuActionsForState(this.#states.state).includes(action)) return;

    switch (action) {
      case 'start':
      case 'replay':
      case 'victoryReplay':
      case 'gameOverRestart':
        this.#startLevel();
        break;
      case 'resume':
        this.#states.setState(GAME_STATE.PLAYING);
        break;
      case 'mainMenu':
        this.#returnToMenu();
        break;
      default:
        throw new RangeError(`Unknown menu action: ${action}`);
    }
  }

  destroy() {
    for (const [action, listener] of this.#listeners) {
      this.#buttons[action].removeEventListener('click', listener);
    }
    this.#listeners.clear();
  }
}

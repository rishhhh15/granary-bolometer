import { GAME_STATE } from './game.js';

const ACTIONS_BY_STATE = Object.freeze({
  [GAME_STATE.MENU]: Object.freeze(['start']),
  [GAME_STATE.PAUSED]: Object.freeze(['resume', 'mainMenu']),
  [GAME_STATE.LEVEL_COMPLETE]: Object.freeze(['replay']),
  [GAME_STATE.VICTORY]: Object.freeze(['victoryReplay', 'returnToLevelOne']),
  [GAME_STATE.GAME_OVER]: Object.freeze(['gameOverRestart', 'returnToLevelOne']),
  [GAME_STATE.PLAYING]: Object.freeze([]),
});

export const MENU_ACTION_IDS = Object.freeze([
  'start',
  'resume',
  'mainMenu',
  'continue',
  'replay',
  'victoryReplay',
  'gameOverRestart',
  'returnToLevelOne',
]);

export function getMenuActionsForState(state, { hasNextLevel = true } = {}) {
  if (state === GAME_STATE.LEVEL_COMPLETE && hasNextLevel) {
    return Object.freeze(['continue', 'replay']);
  }
  return ACTIONS_BY_STATE[state] ?? Object.freeze([]);
}

export function getMenuScreen(state, {
  levelNumber = 1,
  levelName = 'Training Room',
  objective = null,
  objectiveDescription = 'Map every hidden heat source',
  detectedCount = 0,
  requiredCount = 0,
  completionLabel = 'Level objectives complete',
  nextLevelName = 'the next level',
  chuteTargetsMet = false,
} = {}) {
  switch (state) {
    case GAME_STATE.MENU:
      return {
        kicker: `LEVEL ${String(levelNumber).padStart(2, '0')} / ${levelName.toUpperCase()}`,
        title: 'GRANARY BOLOMETER',
        body: `${objective ?? objectiveDescription}. Align the bolometer and hold steady to scan.`,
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
        body: `${detectedCount}/${requiredCount} targets mapped · ${completionLabel}. Continue to ${nextLevelName} or replay this level.`,
      };
    case GAME_STATE.VICTORY:
      return {
        kicker: 'CAMPAIGN COMPLETE',
        title: 'VICTORY',
        body: chuteTargetsMet
          ? `${completionLabel}. Both chute targets met. Replay Level 2 or return to Level 1.`
          : `${completionLabel}. Replay Level 2 or return to Level 1.`,
      };
    case GAME_STATE.GAME_OVER:
      return {
        kicker: 'TIME LIMIT REACHED',
        title: 'GAME OVER',
        body: `${levelName} time expired before all objectives were complete. Restart this level or return to Level 1.`,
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
  #continueLevel;
  #returnToLevelOne;
  #returnToMenu;
  #context = { hasNextLevel: true };
  #listeners = new Map();

  constructor(buttons, states, {
    startLevel,
    continueLevel,
    returnToLevelOne,
    returnToMenu,
  } = {}) {
    if (!buttons || !states || typeof states.setState !== 'function'
      || typeof startLevel !== 'function' || typeof continueLevel !== 'function'
      || typeof returnToLevelOne !== 'function' || typeof returnToMenu !== 'function') {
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
    this.#continueLevel = continueLevel;
    this.#returnToLevelOne = returnToLevelOne;
    this.#returnToMenu = returnToMenu;

    for (const action of MENU_ACTION_IDS) {
      const listener = () => this.#activate(action);
      this.#listeners.set(action, listener);
      this.#buttons[action].addEventListener('click', listener);
    }

    this.render(states.state);
  }

  render(state, context = {}) {
    this.#context = { ...this.#context, ...context };
    const visibleActions = new Set(getMenuActionsForState(state, this.#context));
    for (const action of MENU_ACTION_IDS) {
      this.#buttons[action].hidden = !visibleActions.has(action);
    }
  }

  #activate(action) {
    if (!getMenuActionsForState(this.#states.state, this.#context).includes(action)) return;

    switch (action) {
      case 'start':
      case 'replay':
      case 'victoryReplay':
      case 'gameOverRestart':
        this.#startLevel();
        break;
      case 'continue':
        this.#continueLevel();
        break;
      case 'returnToLevelOne':
        this.#returnToLevelOne();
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

export const GAME_STATE = Object.freeze({
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  VICTORY: 'VICTORY',
  GAME_OVER: 'GAME_OVER',
});

const VALID_STATES = new Set(Object.values(GAME_STATE));

export function isGameplaySimulationActive(state) {
  return state === GAME_STATE.PLAYING;
}

export function runGameplayUpdate(state, update) {
  if (typeof update !== 'function') {
    throw new TypeError('Gameplay update must be a function.');
  }
  if (!isGameplaySimulationActive(state)) return false;

  update();
  return true;
}

/** Owns the current top-level game state and state transition notifications. */
export class GameStateManager {
  #state = GAME_STATE.MENU;
  #listeners = new Set();
  #pauseInputDown = false;

  get state() {
    return this.#state;
  }

  setState(nextState) {
    if (!VALID_STATES.has(nextState)) {
      throw new TypeError(`Unknown game state: ${String(nextState)}`);
    }

    if (nextState === this.#state) return false;

    const previousState = this.#state;
    this.#state = nextState;
    for (const listener of this.#listeners) {
      listener(nextState, previousState);
    }
    return true;
  }

  completeLevelIfReady(objectiveState) {
    if (this.#state !== GAME_STATE.PLAYING || objectiveState?.complete !== true) {
      return false;
    }
    return this.setState(GAME_STATE.LEVEL_COMPLETE);
  }

  handlePauseInput(isDown) {
    if (typeof isDown !== 'boolean') {
      throw new TypeError('Pause input state must be a boolean.');
    }

    const justPressed = isDown && !this.#pauseInputDown;
    this.#pauseInputDown = isDown;
    if (!justPressed || this.#state !== GAME_STATE.PLAYING) return false;
    return this.setState(GAME_STATE.PAUSED);
  }

  subscribe(listener) {
    if (typeof listener !== 'function') {
      throw new TypeError('State listener must be a function.');
    }

    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
}

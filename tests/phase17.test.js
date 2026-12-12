import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GAME_STATE,
  GameStateManager,
  runGameplayUpdate,
} from '../src/game.js';
import { InputController } from '../src/input.js';
import { LEVEL_01 } from '../src/levels/level-01.js';
import {
  getMenuActionsForState,
  getMenuScreen,
  MENU_ACTION_IDS,
  MenuController,
} from '../src/menu-controller.js';
import { AugerHopperSystem } from '../src/systems/auger-hopper.js';
import { BolometerSystem } from '../src/systems/bolometer.js';
import { ChuteAllocationSystem } from '../src/systems/chute-allocation.js';
import { GrainSupplySystem } from '../src/systems/grain-supply.js';
import { LevelObjectiveEvaluator } from '../src/systems/level-objectives.js';
import { Player } from '../src/systems/player.js';

class FakeButton extends EventTarget {
  hidden = true;
  listenerCount = 0;

  addEventListener(type, listener, options) {
    if (type === 'click') this.listenerCount += 1;
    super.addEventListener(type, listener, options);
  }

  removeEventListener(type, listener, options) {
    if (type === 'click') this.listenerCount -= 1;
    super.removeEventListener(type, listener, options);
  }

  click() {
    this.dispatchEvent(new Event('click'));
  }
}

function createMenu(states, startLevel, returnToMenu = () => {
  states.setState(GAME_STATE.MENU);
}) {
  const buttons = Object.fromEntries(
    MENU_ACTION_IDS.map((action) => [action, new FakeButton()]),
  );
  const controller = new MenuController(buttons, states, {
    startLevel,
    continueLevel: () => {},
    returnToLevelOne: () => {},
    returnToMenu,
  });
  return { buttons, controller };
}

function createInputRig() {
  const documentRef = new EventTarget();
  documentRef.hidden = false;
  const canvas = new EventTarget();
  canvas.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 960,
    height: 600,
  });
  canvas.focus = () => {
    documentRef.activeElement = canvas;
  };
  const eventTarget = new EventTarget();
  const input = new InputController(canvas, { eventTarget, documentRef });
  canvas.focus();

  function dispatch(type, code) {
    const event = new Event(type, { cancelable: true });
    Object.defineProperty(event, 'code', { value: code });
    eventTarget.dispatchEvent(event);
  }

  function dispatchPointer(type) {
    const event = new Event(type, { cancelable: true });
    for (const [name, value] of Object.entries({
      button: 0,
      clientX: 480,
      clientY: 300,
      pointerId: 1,
    })) {
      Object.defineProperty(event, name, { value });
    }
    canvas.dispatchEvent(event);
  }

  return {
    input,
    press(code) {
      dispatch('keydown', code);
    },
    release(code) {
      dispatch('keyup', code);
    },
    tapPointer() {
      dispatchPointer('pointerdown');
      dispatchPointer('pointerup');
    },
    blur() {
      eventTarget.dispatchEvent(new Event('blur'));
    },
    destroy() {
      input.destroy();
    },
  };
}

function createGameplayRig(states) {
  const player = new Player();
  const bolometer = new BolometerSystem(LEVEL_01);
  const grainSupply = new GrainSupplySystem(LEVEL_01.grainSupply);
  const hoppers = new AugerHopperSystem(LEVEL_01.hoppers);
  const chuteAllocation = new ChuteAllocationSystem(LEVEL_01.chuteAllocation);
  const objectives = new LevelObjectiveEvaluator(LEVEL_01);
  const updateCounts = {
    grain: 0,
    hoppers: 0,
    chutes: 0,
    player: 0,
    bolometer: 0,
    objectives: 0,
  };
  const controls = {
    movement: { x: 1, y: 0 },
    aim: { x: 0, y: -1, source: 'keyboard' },
    pointer: { x: 0, y: 0, inside: false },
  };

  for (const [name, system] of [
    ['grain', grainSupply],
    ['hoppers', hoppers],
    ['chutes', chuteAllocation],
    ['player', player],
    ['bolometer', bolometer],
  ]) {
    const update = system.update.bind(system);
    system.update = (...args) => {
      updateCounts[name] += 1;
      return update(...args);
    };
  }

  const evaluate = objectives.evaluate.bind(objectives);
  objectives.evaluate = (...args) => {
    updateCounts.objectives += 1;
    return evaluate(...args);
  };

  function update(deltaSeconds) {
    return runGameplayUpdate(states.state, () => {
      grainSupply.update(deltaSeconds, {
        transportBlocked: hoppers.hasCloggedHoppers(),
      });
      hoppers.update(grainSupply.getState());
      chuteAllocation.update(grainSupply.getState());
      player.update(deltaSeconds, controls.movement);
      bolometer.update(deltaSeconds, controls, player.getSensorOrigin());
      const sensor = bolometer.getState();
      objectives.evaluate({
        mapping: sensor.mapping,
        chutes: chuteAllocation.getState().chutes,
      });
    });
  }

  function reset() {
    player.reset();
    bolometer.reset(player.getSensorOrigin(), LEVEL_01.defaultStationId);
    grainSupply.reset();
    chuteAllocation.reset();
    hoppers.reset();
  }

  function snapshot() {
    return {
      player: player.getPosition(),
      bolometer: bolometer.getState(),
      grain: grainSupply.getState(),
      hoppers: hoppers.getState(),
      chutes: chuteAllocation.getState(),
    };
  }

  return { update, reset, snapshot, updateCounts };
}

test('Start Game transitions from the main menu and initializes Level 1 once', () => {
  const states = new GameStateManager();
  let resetCount = 0;
  const { buttons, controller } = createMenu(states, () => {
    resetCount += 1;
    states.setState(GAME_STATE.PLAYING);
  });

  assert.equal(buttons.start.hidden, false);
  buttons.start.click();

  assert.equal(states.state, GAME_STATE.PLAYING);
  assert.equal(resetCount, 1);
  controller.destroy();
});

for (const [label, code] of [['Escape', 'Escape'], ['P', 'KeyP']]) {
  test(`${label} pauses once on a key press and ignores held-key repeats`, () => {
    const states = new GameStateManager();
    states.setState(GAME_STATE.PLAYING);
    const rig = createInputRig();

    rig.press(code);
    assert.equal(rig.input.getState().actions.pause, true);
    assert.equal(states.handlePauseInput(rig.input.getState().actions.pause), true);
    assert.equal(states.state, GAME_STATE.PAUSED);
    assert.equal(states.handlePauseInput(rig.input.getState().actions.pause), false);
    assert.equal(states.state, GAME_STATE.PAUSED);

    rig.release(code);
    assert.equal(states.handlePauseInput(rig.input.getState().actions.pause), false);
    rig.destroy();
  });
}

test('quick discrete input taps survive between simulation frames and clear on blur', () => {
  const rig = createInputRig();

  rig.press('Escape');
  rig.release('Escape');
  assert.equal(rig.input.getState().actions.pause, true);
  assert.equal(rig.input.getState().actions.pause, false);

  rig.tapPointer();
  assert.equal(rig.input.getState().actions.activate, true);
  assert.equal(rig.input.getState().actions.activate, false);

  rig.press('KeyE');
  rig.blur();
  assert.equal(rig.input.getState().actions.interact, false);
  rig.destroy();
});

test('pause input only pauses PLAYING and leaves other states unchanged', () => {
  const states = new GameStateManager();

  assert.equal(states.handlePauseInput(true), false);
  assert.equal(states.state, GAME_STATE.MENU);
  states.handlePauseInput(false);
  states.setState(GAME_STATE.PAUSED);
  assert.equal(states.handlePauseInput(true), false);
  assert.equal(states.state, GAME_STATE.PAUSED);
});

test('Resume preserves real gameplay system progress without resetting the level', () => {
  const states = new GameStateManager();
  const gameplay = createGameplayRig(states);
  states.setState(GAME_STATE.PLAYING);
  gameplay.update(0.05);
  states.setState(GAME_STATE.PAUSED);
  const progressBeforePause = gameplay.snapshot();
  const countsBeforePause = { ...gameplay.updateCounts };
  const { buttons, controller } = createMenu(states, () => gameplay.reset());
  controller.render(GAME_STATE.PAUSED);

  assert.equal(buttons.resume.hidden, false);
  for (let frame = 0; frame < 5; frame += 1) gameplay.update(0.05);
  assert.deepEqual(gameplay.snapshot(), progressBeforePause);
  assert.deepEqual(gameplay.updateCounts, countsBeforePause);

  buttons.resume.click();

  assert.equal(states.state, GAME_STATE.PLAYING);
  assert.deepEqual(gameplay.snapshot(), progressBeforePause);
  assert.deepEqual(gameplay.updateCounts, countsBeforePause);
  gameplay.update(0.05);
  assert.ok(gameplay.snapshot().grain.totalIncomingTonnes > progressBeforePause.grain.totalIncomingTonnes);
  controller.destroy();
});

test('Main Menu abandons the attempt and resets gameplay systems', () => {
  const states = new GameStateManager();
  const gameplay = createGameplayRig(states);
  states.setState(GAME_STATE.PLAYING);
  gameplay.update(0.05);
  states.setState(GAME_STATE.PAUSED);
  const { buttons, controller } = createMenu(states, () => {
    gameplay.reset();
    states.setState(GAME_STATE.PLAYING);
  }, () => {
    gameplay.reset();
    states.setState(GAME_STATE.MENU);
  });
  controller.render(GAME_STATE.PAUSED);

  assert.ok(gameplay.snapshot().grain.totalIncomingTonnes > 0);
  buttons.mainMenu.click();

  assert.equal(states.state, GAME_STATE.MENU);
  assert.equal(gameplay.snapshot().grain.totalIncomingTonnes, 0);
  assert.equal(gameplay.snapshot().grain.totalMovedTonnes, 0);
  assert.deepEqual(gameplay.snapshot().player, { x: 440, y: 508 });
  assert.equal(gameplay.snapshot().bolometer.detectedCount, 0);
  assert.equal(gameplay.snapshot().chutes.chutes[0].currentFlowTonnesPerMinute, 0);
  assert.deepEqual(getMenuActionsForState(states.state), ['start']);
  controller.destroy();
});

test('the production gameplay update gate freezes every system while paused', () => {
  const states = new GameStateManager();
  const gameplay = createGameplayRig(states);
  states.setState(GAME_STATE.PLAYING);
  assert.equal(gameplay.update(0.05), true);

  const progressBeforePause = gameplay.snapshot();
  const countsBeforePause = { ...gameplay.updateCounts };
  assert.ok(Object.values(countsBeforePause).every((count) => count > 0));
  states.setState(GAME_STATE.PAUSED);
  for (let frame = 0; frame < 5; frame += 1) {
    assert.equal(gameplay.update(0.05), false);
  }

  assert.deepEqual(gameplay.snapshot(), progressBeforePause);
  assert.deepEqual(gameplay.updateCounts, countsBeforePause);
});

test('each menu screen exposes only its state-specific visible actions', () => {
  const states = new GameStateManager();
  const { buttons, controller } = createMenu(states, () => {});

  for (const state of Object.values(GAME_STATE)) {
    controller.render(state);
    const visibleActions = MENU_ACTION_IDS.filter((action) => !buttons[action].hidden);
    assert.deepEqual(visibleActions, getMenuActionsForState(state));
  }

  controller.destroy();
});

test('hidden menu buttons cannot trigger actions while another screen is active', () => {
  const states = new GameStateManager();
  let startCount = 0;
  const { buttons, controller } = createMenu(states, () => {
    startCount += 1;
  });

  assert.equal(buttons.resume.hidden, true);
  buttons.resume.click();
  assert.equal(startCount, 0);
  assert.equal(states.state, GAME_STATE.MENU);

  states.setState(GAME_STATE.PAUSED);
  controller.render(GAME_STATE.PAUSED);
  assert.equal(buttons.start.hidden, true);
  buttons.start.click();
  assert.equal(startCount, 0);
  assert.equal(states.state, GAME_STATE.PAUSED);

  controller.destroy();
});

test('Level Complete presents Continue and Replay actions', () => {
  const states = new GameStateManager();
  states.setState(GAME_STATE.LEVEL_COMPLETE);
  let resetCount = 0;
  const { buttons, controller } = createMenu(states, () => {
    resetCount += 1;
    states.setState(GAME_STATE.PLAYING);
  });
  controller.render(GAME_STATE.LEVEL_COMPLETE);

  assert.deepEqual(
    getMenuActionsForState(GAME_STATE.LEVEL_COMPLETE),
    ['continue', 'replay'],
  );
  assert.equal(buttons.continue.hidden, false);
  assert.equal(buttons.replay.hidden, false);
  assert.equal(getMenuScreen(GAME_STATE.LEVEL_COMPLETE, {
    detectedCount: 2,
    requiredCount: 2,
    completionLabel: 'Training Room mapping complete',
  }).body.includes('2/2 targets mapped'), true);
  assert.equal(MENU_ACTION_IDS.includes('nextLevel'), false);

  buttons.replay.click();
  assert.equal(states.state, GAME_STATE.PLAYING);
  assert.equal(resetCount, 1);
  controller.destroy();
});

test('Level 1 completion remains separate from the final Victory state', () => {
  const states = new GameStateManager();
  states.setState(GAME_STATE.PLAYING);

  assert.equal(states.completeLevelIfReady({ complete: true }), true);
  assert.equal(states.state, GAME_STATE.LEVEL_COMPLETE);
  assert.equal(states.state === GAME_STATE.VICTORY, false);
  assert.match(getMenuScreen(GAME_STATE.VICTORY).body, /Replay Level 2.*return to Level 1/);
  assert.deepEqual(
    getMenuActionsForState(GAME_STATE.VICTORY),
    ['victoryReplay', 'returnToLevelOne'],
  );
});

test('Game Over presentation explains the Level 2 timeout route', () => {
  const states = new GameStateManager();
  states.setState(GAME_STATE.PLAYING);

  assert.equal(states.completeLevelIfReady({ complete: false }), false);
  assert.equal(states.state, GAME_STATE.PLAYING);
  assert.match(getMenuScreen(GAME_STATE.GAME_OVER).body, /time expired/);
  assert.deepEqual(
    getMenuActionsForState(GAME_STATE.GAME_OVER),
    ['gameOverRestart', 'returnToLevelOne'],
  );
});

test('menu transitions do not attach duplicate button handlers', () => {
  const states = new GameStateManager();
  let startCount = 0;
  const { buttons, controller } = createMenu(states, () => {
    startCount += 1;
    states.setState(GAME_STATE.PLAYING);
  });

  for (const state of [
    GAME_STATE.MENU,
    GAME_STATE.PLAYING,
    GAME_STATE.PAUSED,
    GAME_STATE.MENU,
    GAME_STATE.LEVEL_COMPLETE,
  ]) {
    controller.render(state);
  }

  assert.deepEqual(
    Object.values(buttons).map((button) => button.listenerCount),
    MENU_ACTION_IDS.map(() => 1),
  );
  controller.render(GAME_STATE.MENU);
  buttons.start.click();
  assert.equal(startCount, 1);

  controller.destroy();
  assert.deepEqual(
    Object.values(buttons).map((button) => button.listenerCount),
    MENU_ACTION_IDS.map(() => 0),
  );
});

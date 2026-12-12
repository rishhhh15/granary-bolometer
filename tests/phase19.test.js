import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GAME_STATE,
  GameStateManager,
  runGameplayUpdate,
} from '../src/game.js';
import { getLevelById, getNextLevel, isFinalLevel, LEVELS } from '../src/levels/index.js';
import { LEVEL_01 } from '../src/levels/level-01.js';
import { LEVEL_02 } from '../src/levels/level-02.js';
import { createLevelRuntime } from '../src/level-runtime.js';
import {
  getMenuActionsForState,
  MENU_ACTION_IDS,
  MenuController,
} from '../src/menu-controller.js';
import { LevelTimer } from '../src/systems/level-timer.js';
import { Player } from '../src/systems/player.js';

class FakeButton extends EventTarget {
  hidden = true;

  click() {
    this.dispatchEvent(new Event('click'));
  }
}

function createButtons() {
  return Object.fromEntries(MENU_ACTION_IDS.map((action) => [action, new FakeButton()]));
}

test('the registry exposes both levels and preserves Level 1 calibration and hazards', () => {
  assert.deepEqual(LEVELS.map((level) => level.id), ['level-01', 'level-02']);
  assert.equal(getLevelById(LEVEL_02.id), LEVEL_02);
  assert.equal(getNextLevel(LEVEL_01.id), LEVEL_02);
  assert.equal(getNextLevel(LEVEL_02.id), null);
  assert.equal(isFinalLevel(LEVEL_01.id), false);
  assert.equal(isFinalLevel(LEVEL_02.id), true);

  assert.equal(LEVEL_01.sensorStations[0].calibration.range, 440);
  assert.equal(LEVEL_01.sensorStations[0].calibration.coneHalfAngleDegrees, 4);
  assert.equal(LEVEL_01.sensorStations[0].calibration.mapDwellSeconds, 0.32);
  assert.deepEqual(LEVEL_01.hoppers, []);
  assert.throws(() => getLevelById('unknown-level'), /Unknown level/);
});

test('Level 2 configures four hidden targets, two lane stations, two hazards, and both chute targets', () => {
  assert.equal(LEVEL_02.environmentLayout, 'split-lanes');
  assert.equal(LEVEL_02.heatSources.length, 4);
  assert.ok(LEVEL_02.heatSources.filter((source) => source.x < 480).length >= 2);
  assert.ok(LEVEL_02.heatSources.filter((source) => source.x > 480).length >= 2);
  assert.deepEqual(
    LEVEL_02.sensorStations.map((station) => station.id),
    ['west-lane-station', 'east-lane-station'],
  );
  assert.ok(LEVEL_02.sensorStations.every((station) => station.calibration.range === 220));
  for (const [stationIndex, laneSources] of [
    LEVEL_02.heatSources.filter((source) => source.x < 480),
    LEVEL_02.heatSources.filter((source) => source.x > 480),
  ].entries()) {
    const station = LEVEL_02.sensorStations[stationIndex];
    const otherLaneSources = LEVEL_02.heatSources
      .filter((source) => (source.x < 480) !== (stationIndex === 0));
    for (const source of laneSources) {
      assert.ok(Math.hypot(
        source.x - station.sensorOrigin.x,
        source.y - station.sensorOrigin.y,
      ) <= station.calibration.range);
    }
    for (const source of otherLaneSources) {
      assert.ok(Math.hypot(
        source.x - station.sensorOrigin.x,
        source.y - station.sensorOrigin.y,
      ) > station.calibration.range);
    }
  }
  assert.equal(LEVEL_02.playerSpawn.x, 350);
  assert.equal(LEVEL_02.timeLimitSeconds, 180);
  assert.deepEqual(
    LEVEL_02.chuteAllocation.chutes.map((chute) => chute.id),
    ['north', 'south'],
  );
  assert.deepEqual(
    LEVEL_02.chuteAllocation.chutes.map((chute) => chute.targetFlowTonnesPerMinute),
    [7.2, 4.8],
  );
  assert.deepEqual(LEVEL_02.hoppers.map((hopper) => hopper.id), ['west-auger', 'east-auger']);
});

test('runtime initialization uses the selected level and resets each level independently', () => {
  const training = createLevelRuntime(LEVEL_01);
  const challenge = createLevelRuntime(LEVEL_02);

  assert.deepEqual(training.player.getPosition(), { x: 440, y: 508 });
  assert.equal(training.bolometer.getState().totalSources, 2);
  assert.equal(training.hoppers.getState().length, 0);
  assert.equal(training.timer.getState().configured, false);

  assert.deepEqual(challenge.player.getPosition(), LEVEL_02.playerSpawn);
  assert.equal(challenge.bolometer.getState().totalSources, 4);
  assert.equal(challenge.bolometer.getState().availableStations.length, 2);
  assert.equal(challenge.hoppers.getState().length, 2);
  assert.equal(challenge.timer.getState().remainingSeconds, 180);

  challenge.player.update(0.05, { x: 1, y: 0 });
  challenge.grainSupply.update(5);
  challenge.chuteAllocation.setAllocationPercent('north', 60);
  challenge.timer.update(20);
  challenge.player.reset();
  challenge.grainSupply.reset();
  challenge.chuteAllocation.reset();
  challenge.hoppers.reset();
  challenge.bolometer.reset(challenge.player.getSensorOrigin(), LEVEL_02.defaultStationId);
  challenge.timer.reset();

  assert.deepEqual(challenge.player.getPosition(), LEVEL_02.playerSpawn);
  assert.equal(challenge.grainSupply.getState().totalIncomingTonnes, 0);
  assert.equal(challenge.chuteAllocation.getState().chutes[0].allocationPercent, 50);
  assert.equal(challenge.bolometer.getState().detectedCount, 0);
  assert.equal(challenge.timer.getState().remainingSeconds, 180);
  assert.equal(training.timer.getState().configured, false);
});

test('Level 2 hoppers clog in sequence and recover from their own throughput baselines', () => {
  const runtime = createLevelRuntime(LEVEL_02);
  runtime.hoppers.update({ totalMovedTonnes: 18 });
  assert.deepEqual(
    runtime.hoppers.getState().map((hopper) => hopper.state),
    ['clogged', 'operational'],
  );
  assert.equal(runtime.hoppers.hasCloggedHoppers(), true);
  assert.equal(runtime.hoppers.recover('west-auger', 18), true);

  runtime.hoppers.update({ totalMovedTonnes: 30 });
  assert.deepEqual(
    runtime.hoppers.getState().map((hopper) => hopper.state),
    ['operational', 'clogged'],
  );
  assert.equal(runtime.hoppers.recover('east-auger', 30), true);
  assert.equal(runtime.hoppers.hasCloggedHoppers(), false);
});

test('the operator can travel between both Level 2 lanes within the existing bounds', () => {
  const player = new Player({ spawn: LEVEL_02.playerSpawn });
  for (let frame = 0; frame < 60; frame += 1) {
    player.update(0.05, { x: 1, y: 0 });
  }
  const eastPosition = player.getPosition();
  assert.ok(eastPosition.x >= 600);
  assert.ok(eastPosition.x <= 671);

  for (let frame = 0; frame < 60; frame += 1) {
    player.update(0.05, { x: -1, y: 0 });
  }
  const westPosition = player.getPosition();
  assert.ok(westPosition.x <= 400);
  assert.ok(westPosition.x >= 289);
});

test('all Level 2 sources can be mapped from their configured lane stations', () => {
  const runtime = createLevelRuntime(LEVEL_02);
  const mapSource = (source) => {
    for (let frame = 0; frame < 80; frame += 1) {
      runtime.bolometer.update(0.05, {
        aim: { x: 0, y: 0, source: 'mouse' },
        pointer: { x: source.x, y: source.y, inside: true },
      }, runtime.bolometer.getState().origin);
      if (runtime.bolometer.getState().detectedSources.some(({ id }) => id === source.id)) {
        return;
      }
    }
    assert.fail(`Source ${source.id} was not mapped from its station.`);
  };

  for (const source of LEVEL_02.heatSources.filter((item) => item.x < 480)) {
    mapSource(source);
  }
  runtime.bolometer.deployToStation('east-lane-station');
  for (const source of LEVEL_02.heatSources.filter((item) => item.x > 480)) {
    mapSource(source);
  }

  const mapping = runtime.bolometer.getState().mapping;
  assert.equal(mapping.complete, true);
  assert.equal(mapping.detectedCount, 4);
});

test('configured Level 2 chute targets are achievable and tolerate floating-point noise', () => {
  const runtime = createLevelRuntime(LEVEL_02);
  runtime.chuteAllocation.setAllocationPercent('north', 60);
  for (const delta of [0.016, 0.05, 0.033, 0.025]) {
    runtime.grainSupply.update(delta);
    runtime.chuteAllocation.update(runtime.grainSupply.getState());
  }

  const chuteStates = runtime.chuteAllocation.getState().chutes;
  assert.ok(Math.abs(chuteStates[0].currentFlowTonnesPerMinute - 7.2) <= 1e-9);
  assert.ok(Math.abs(chuteStates[1].currentFlowTonnesPerMinute - 4.8) <= 1e-9);
  const objectives = runtime.objectives.evaluate({
    mapping: { complete: true, progress: 1 },
    chutes: chuteStates,
  });
  assert.equal(objectives.complete, true);

  const nearTarget = runtime.objectives.evaluate({
    mapping: { complete: true, progress: 1 },
    chutes: [
      { ...chuteStates[0], currentFlowTonnesPerMinute: 7.2 + 5e-10 },
      chuteStates[1],
    ],
  });
  assert.equal(nearTarget.complete, true);
  const outsideTolerance = runtime.objectives.evaluate({
    mapping: { complete: true, progress: 1 },
    chutes: [
      { ...chuteStates[0], currentFlowTonnesPerMinute: 7.2 + 1e-5 },
      chuteStates[1],
    ],
  });
  assert.equal(outsideTolerance.complete, false);
});

test('the configured countdown freezes while paused and expires only during gameplay', () => {
  const states = new GameStateManager();
  const timer = new LevelTimer(3);
  states.setState(GAME_STATE.PLAYING);
  runGameplayUpdate(states.state, () => timer.update(1));
  assert.equal(timer.getState().remainingSeconds, 2);

  states.setState(GAME_STATE.PAUSED);
  assert.equal(runGameplayUpdate(states.state, () => timer.update(2)), false);
  assert.equal(timer.getState().remainingSeconds, 2);

  states.setState(GAME_STATE.PLAYING);
  let expired = false;
  const didUpdate = runGameplayUpdate(states.state, () => {
    expired = timer.update(2);
  });
  assert.equal(didUpdate, true);
  assert.equal(expired, true);
  assert.equal(timer.getState().remainingSeconds, 0);
  assert.equal(states.failLevelIfExpired(expired), true);
  assert.equal(states.state, GAME_STATE.GAME_OVER);
  assert.equal(timer.update(0), true);
});

test('the countdown stops advancing after Level 2 enters Victory', () => {
  const states = new GameStateManager();
  const timer = new LevelTimer(10);
  states.setState(GAME_STATE.PLAYING);
  runGameplayUpdate(states.state, () => timer.update(2));
  assert.equal(timer.getState().remainingSeconds, 8);

  assert.equal(states.completeLevelIfReady({ complete: true }, GAME_STATE.VICTORY), true);
  assert.equal(runGameplayUpdate(states.state, () => timer.update(3)), false);
  assert.equal(timer.getState().remainingSeconds, 8);
});

test('Level 1 completion, Level 2 victory, and timeout failure use separate states', () => {
  const states = new GameStateManager();
  states.setState(GAME_STATE.PLAYING);
  assert.equal(states.completeLevelIfReady({ complete: true }), true);
  assert.equal(states.state, GAME_STATE.LEVEL_COMPLETE);

  states.setState(GAME_STATE.PLAYING);
  assert.equal(states.completeLevelIfReady({ complete: true }, GAME_STATE.VICTORY), true);
  assert.equal(states.state, GAME_STATE.VICTORY);

  states.setState(GAME_STATE.PLAYING);
  assert.equal(states.failLevelIfExpired(false), false);
  assert.equal(states.state, GAME_STATE.PLAYING);
  assert.equal(states.failLevelIfExpired(true), true);
  assert.equal(states.state, GAME_STATE.GAME_OVER);
  assert.equal(states.failLevelIfExpired(true), false);
});

test('menu actions continue the campaign, replay the active level, and return to Level 1', () => {
  const states = new GameStateManager();
  let selectedLevelId = LEVEL_01.id;
  const buttons = createButtons();
  const controller = new MenuController(buttons, states, {
    startLevel: () => states.setState(GAME_STATE.PLAYING),
    continueLevel: () => {
      selectedLevelId = getNextLevel(selectedLevelId).id;
      states.setState(GAME_STATE.PLAYING);
    },
    returnToLevelOne: () => {
      selectedLevelId = LEVEL_01.id;
      states.setState(GAME_STATE.PLAYING);
    },
    returnToMenu: () => states.setState(GAME_STATE.MENU),
  });

  assert.deepEqual(getMenuActionsForState(GAME_STATE.MENU), ['start']);
  states.setState(GAME_STATE.LEVEL_COMPLETE);
  controller.render(GAME_STATE.LEVEL_COMPLETE, { levelNumber: 1, hasNextLevel: true });
  assert.equal(buttons.continue.hidden, false);
  buttons.continue.click();
  assert.equal(selectedLevelId, LEVEL_02.id);
  assert.equal(states.state, GAME_STATE.PLAYING);

  states.setState(GAME_STATE.VICTORY);
  controller.render(GAME_STATE.VICTORY, { levelNumber: 2, hasNextLevel: false });
  assert.equal(buttons.victoryReplay.hidden, false);
  assert.equal(buttons.returnToLevelOne.hidden, false);
  buttons.returnToLevelOne.click();
  assert.equal(selectedLevelId, LEVEL_01.id);
  assert.equal(states.state, GAME_STATE.PLAYING);
  controller.destroy();
});

import test from 'node:test';
import assert from 'node:assert/strict';

import { GAME_STATE, GameStateManager } from '../src/game.js';
import { LEVEL_01 } from '../src/levels/level-01.js';
import { AugerHopperSystem } from '../src/systems/auger-hopper.js';
import { BolometerSystem } from '../src/systems/bolometer.js';
import { ChuteAllocationSystem } from '../src/systems/chute-allocation.js';
import { GrainSupplySystem } from '../src/systems/grain-supply.js';
import { evaluateMappingObjective } from '../src/systems/mapping-objective.js';
import { LevelObjectiveEvaluator } from '../src/systems/level-objectives.js';

const MAPPED = Object.freeze({ complete: true, progress: 1 });
const UNMAPPED = Object.freeze({ complete: false, progress: 0 });

const HOPPER = Object.freeze({
  id: 'phase16-hopper',
  label: 'TEST AUGER',
  x: 440,
  y: 508,
  interactionRadius: 48,
  clogAfterTonnes: 12,
});

function createLevelWithBalancingTargets({
  northTarget = 6,
  southTarget = 6,
} = {}) {
  return {
    id: 'test-level',
    name: 'Test Level',
    mappingObjective: {
      id: 'test-map',
      type: 'map-all',
      title: 'MAP SOURCES',
      description: 'Map every configured source',
      completionLabel: 'Test objectives complete',
      targetSourceIds: ['heat-01', 'heat-02'],
    },
    balancingObjective: {
      id: 'test-balance',
      title: 'BALANCE OUTPUT',
      description: 'Meet the configured chute flow targets',
      targetChuteIds: ['north', 'south'],
    },
    chuteAllocation: {
      initialAllocations: { north: 50, south: 50 },
      chutes: [
        { id: 'north', label: 'NORTH CHUTE', targetFlowTonnesPerMinute: northTarget },
        { id: 'south', label: 'SOUTH CHUTE', targetFlowTonnesPerMinute: southTarget },
      ],
    },
  };
}

function createChuteStates({
  northFlow = 6,
  southFlow = 6,
  northAllocation = 50,
  southAllocation = 50,
} = {}) {
  return [
    {
      id: 'north',
      currentFlowTonnesPerMinute: northFlow,
      allocationPercent: northAllocation,
    },
    {
      id: 'south',
      currentFlowTonnesPerMinute: southFlow,
      allocationPercent: southAllocation,
    },
  ];
}

function advanceSystems(grain, hoppers, chutes, deltaSeconds = 60) {
  grain.update(deltaSeconds, { transportBlocked: hoppers.hasCloggedHoppers() });
  hoppers.update(grain.getState());
  chutes.update(grain.getState());
}

test('all configured mapping and balancing objectives are required for level completion', () => {
  const evaluator = new LevelObjectiveEvaluator(createLevelWithBalancingTargets());
  const result = evaluator.evaluate({
    mapping: MAPPED,
    chutes: createChuteStates(),
  });

  assert.deepEqual(result.objectives.map((objective) => objective.complete), [true, true]);
  assert.equal(result.complete, true);
  assert.equal(result.completionLabel, 'Test objectives complete');
});

test('an incomplete mapping objective prevents completion when balancing is met', () => {
  const evaluator = new LevelObjectiveEvaluator(createLevelWithBalancingTargets());
  const result = evaluator.evaluate({
    mapping: UNMAPPED,
    chutes: createChuteStates(),
  });

  assert.deepEqual(result.objectives.map((objective) => objective.complete), [false, true]);
  assert.equal(result.complete, false);
});

test('unconfigured balancing targets remain incomplete instead of passing silently', () => {
  const evaluator = new LevelObjectiveEvaluator(createLevelWithBalancingTargets({
    northTarget: null,
    southTarget: null,
  }));
  const result = evaluator.evaluate({
    mapping: MAPPED,
    chutes: createChuteStates(),
  });
  const balancing = result.objectives.find((objective) => objective.type === 'balancing');

  assert.equal(balancing.configured, false);
  assert.equal(balancing.complete, false);
  assert.deepEqual(balancing.unconfiguredChuteIds, ['north', 'south']);
  assert.equal(result.complete, false);
});

test('a level with no configured objectives cannot complete vacuously', () => {
  const evaluator = new LevelObjectiveEvaluator({ id: 'empty-level' });
  const result = evaluator.evaluate({ mapping: MAPPED, chutes: createChuteStates() });

  assert.deepEqual(result.objectives, []);
  assert.equal(result.complete, false);
});

test('allocation percentages alone do not satisfy configured balancing targets', () => {
  const evaluator = new LevelObjectiveEvaluator(createLevelWithBalancingTargets());
  const result = evaluator.evaluate({
    mapping: MAPPED,
    chutes: createChuteStates({
      northFlow: 0,
      southFlow: 0,
      northAllocation: 50,
      southAllocation: 50,
    }),
  });

  assert.deepEqual(result.objectives.map((objective) => objective.complete), [true, false]);
  assert.equal(result.complete, false);
});

test('Level 1 retains its map-all completion and has no balancing completion requirement', () => {
  const bolometer = new BolometerSystem(LEVEL_01);
  const evaluator = new LevelObjectiveEvaluator(LEVEL_01);
  const initial = bolometer.getState();
  const completedMapping = evaluateMappingObjective(
    initial.mappingObjective,
    LEVEL_01.mappingObjective.targetSourceIds,
  );

  assert.deepEqual(
    LEVEL_01.chuteAllocation.chutes.map((chute) => chute.targetFlowTonnesPerMinute),
    [null, null],
  );
  assert.deepEqual(
    evaluator.evaluate({
      mapping: initial.mapping,
      chutes: [],
    }).objectives.map((objective) => objective.type),
    ['mapping'],
  );
  assert.equal(
    evaluator.evaluate({ mapping: completedMapping, chutes: [] }).complete,
    true,
  );
});

test('hopper clog blocks balancing flow and recovery allows the target to be met again', () => {
  const level = createLevelWithBalancingTargets();
  const evaluator = new LevelObjectiveEvaluator(level);
  const grain = new GrainSupplySystem({
    incomingRateTonnesPerMinute: 12,
    transportCapacityTonnesPerMinute: 12,
    initialInSystemTonnes: 0,
  });
  const hoppers = new AugerHopperSystem([HOPPER]);
  const chutes = new ChuteAllocationSystem(level.chuteAllocation);

  advanceSystems(grain, hoppers, chutes);
  assert.equal(hoppers.hasCloggedHoppers(), true);
  assert.equal(
    evaluator.evaluate({ mapping: MAPPED, chutes: chutes.getState().chutes }).complete,
    true,
  );

  advanceSystems(grain, hoppers, chutes);
  const blockedState = chutes.getState();
  assert.deepEqual(
    blockedState.chutes.map((chute) => chute.currentFlowTonnesPerMinute),
    [0, 0],
  );
  assert.equal(
    evaluator.evaluate({ mapping: MAPPED, chutes: blockedState.chutes }).complete,
    false,
  );
  assert.equal(
    grain.getState().totalIncomingTonnes,
    grain.getState().totalMovedTonnes + grain.getState().inSystemTonnes,
  );

  hoppers.recover(HOPPER.id, grain.getState().totalMovedTonnes);
  advanceSystems(grain, hoppers, chutes);
  assert.deepEqual(
    chutes.getState().chutes.map((chute) => chute.currentFlowTonnesPerMinute),
    [6, 6],
  );
  assert.equal(
    evaluator.evaluate({ mapping: MAPPED, chutes: chutes.getState().chutes }).complete,
    true,
  );
});

test('restart resets mapping, supply, hopper, allocation, and objective progress', () => {
  const bolometer = new BolometerSystem(LEVEL_01);
  const grain = new GrainSupplySystem(LEVEL_01.grainSupply);
  const hoppers = new AugerHopperSystem([HOPPER]);
  const chutes = new ChuteAllocationSystem(LEVEL_01.chuteAllocation);
  const evaluator = new LevelObjectiveEvaluator(LEVEL_01);

  chutes.setAllocationPercent('north', 80);
  advanceSystems(grain, hoppers, chutes, 60);
  assert.equal(hoppers.hasCloggedHoppers(), true);

  bolometer.reset(undefined, LEVEL_01.defaultStationId);
  grain.reset();
  hoppers.reset();
  chutes.reset();

  assert.equal(bolometer.getState().mapping.complete, false);
  assert.equal(grain.getState().totalMovedTonnes, 0);
  assert.equal(hoppers.hasCloggedHoppers(), false);
  assert.deepEqual(
    chutes.getState().chutes.map((chute) => chute.allocationPercent),
    [50, 50],
  );
  assert.equal(
    evaluator.evaluate({
      mapping: bolometer.getState().mapping,
      chutes: chutes.getState().chutes,
    }).complete,
    false,
  );
});

test('incomplete objectives do not cause failure; completion enters LEVEL_COMPLETE only', () => {
  const states = new GameStateManager();
  const evaluator = new LevelObjectiveEvaluator(LEVEL_01);
  states.setState(GAME_STATE.PLAYING);

  const incomplete = evaluator.evaluate({ mapping: UNMAPPED, chutes: [] });
  assert.equal(states.completeLevelIfReady(incomplete), false);
  assert.equal(states.state, GAME_STATE.PLAYING);

  const complete = evaluator.evaluate({
    mapping: { ...MAPPED, progress: 1 },
    chutes: [],
  });
  assert.equal(states.completeLevelIfReady(complete), true);
  assert.equal(states.state, GAME_STATE.LEVEL_COMPLETE);
  assert.notEqual(states.state, GAME_STATE.VICTORY);
  assert.notEqual(states.state, GAME_STATE.GAME_OVER);
});

test('balancing objective validation rejects unknown or duplicate target chutes', () => {
  const level = createLevelWithBalancingTargets();
  assert.throws(
    () => new LevelObjectiveEvaluator({
      ...level,
      balancingObjective: {
        ...level.balancingObjective,
        targetChuteIds: ['north', 'unknown'],
      },
    }),
    /references unknown chute/,
  );
  assert.throws(
    () => new LevelObjectiveEvaluator({
      ...level,
      balancingObjective: {
        ...level.balancingObjective,
        targetChuteIds: ['north', 'north'],
      },
    }),
    /unique target chute ids/,
  );
});

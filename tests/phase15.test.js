import test from 'node:test';
import assert from 'node:assert/strict';

import { LEVEL_01 } from '../src/levels/level-01.js';
import { AugerHopperSystem } from '../src/systems/auger-hopper.js';
import {
  ChuteAllocationSystem,
  formatChuteTargetFlow,
  validateChuteAllocationConfig,
} from '../src/systems/chute-allocation.js';
import { GrainSupplySystem } from '../src/systems/grain-supply.js';

const CHUTE_CONFIG = Object.freeze({
  initialAllocations: Object.freeze({ north: 50, south: 50 }),
  chutes: Object.freeze([
    Object.freeze({
      id: 'north',
      label: 'NORTH CHUTE',
      targetFlowTonnesPerMinute: null,
    }),
    Object.freeze({
      id: 'south',
      label: 'SOUTH CHUTE',
      targetFlowTonnesPerMinute: null,
    }),
  ]),
});

const HOPPER = Object.freeze({
  id: 'hopper-a',
  label: 'NORTH AUGER',
  x: 440,
  y: 508,
  interactionRadius: 48,
  clogAfterTonnes: 2,
});

const CLOSE_TOLERANCE = 1e-10;

function assertClose(actual, expected) {
  assert.ok(
    Math.abs(actual - expected) <= CLOSE_TOLERANCE,
    `Expected ${actual} to be close to ${expected}`,
  );
}

function createSupply(incomingRateTonnesPerMinute = 6, transportCapacityTonnesPerMinute = 12) {
  return new GrainSupplySystem({
    incomingRateTonnesPerMinute,
    transportCapacityTonnesPerMinute,
    initialInSystemTonnes: 0,
  });
}

function advanceSystems(grain, hoppers, chutes, deltaSeconds = 1) {
  grain.update(deltaSeconds, { transportBlocked: hoppers.hasCloggedHoppers() });
  hoppers.update(grain.getState());
  chutes.update(grain.getState());
}

test('Level 1 configures exactly two chutes with unset targets and a 100% initial allocation', () => {
  const config = validateChuteAllocationConfig(LEVEL_01.chuteAllocation);
  assert.deepEqual(config.chutes.map((chute) => chute.id), ['north', 'south']);
  assert.deepEqual(config.chutes.map((chute) => chute.targetFlowTonnesPerMinute), [null, null]);
  assert.deepEqual(config.initialAllocations, { north: 50, south: 50 });

  const state = new ChuteAllocationSystem(config).getState();
  assert.equal(state.totalAllocationPercent, 100);
  assert.equal(state.chutes[0].targetFlowTonnesPerMinute, null);
  assert.equal(state.chutes[1].targetFlowTonnesPerMinute, null);
});

test('chute configuration rejects invalid targets, percentages, and chute counts', () => {
  assert.throws(
    () => validateChuteAllocationConfig({
      ...CHUTE_CONFIG,
      chutes: CHUTE_CONFIG.chutes.slice(0, 1),
    }),
    /exactly two output chutes/,
  );
  assert.throws(
    () => validateChuteAllocationConfig({
      ...CHUTE_CONFIG,
      chutes: [CHUTE_CONFIG.chutes[0], { ...CHUTE_CONFIG.chutes[1], id: 'north' }],
    }),
    /unique, non-empty id/,
  );
  assert.throws(
    () => validateChuteAllocationConfig({
      ...CHUTE_CONFIG,
      chutes: [CHUTE_CONFIG.chutes[0], { ...CHUTE_CONFIG.chutes[1], targetFlowTonnesPerMinute: -1 }],
    }),
    /target flow must be null or a non-negative finite number/,
  );
  assert.throws(
    () => validateChuteAllocationConfig({
      ...CHUTE_CONFIG,
      initialAllocations: { north: 55, south: 40 },
    }),
    /total exactly 100 percent/,
  );
});

test('either allocation control sets complementary integer percentages totaling exactly 100', () => {
  const chutes = new ChuteAllocationSystem(CHUTE_CONFIG);
  chutes.setAllocationPercent('north', 73);
  assert.deepEqual(
    chutes.getState().chutes.map((chute) => chute.allocationPercent),
    [73, 27],
  );
  assert.equal(chutes.getState().totalAllocationPercent, 100);

  chutes.setAllocationPercent('south', 0);
  assert.deepEqual(
    chutes.getState().chutes.map((chute) => chute.allocationPercent),
    [100, 0],
  );
  assert.equal(chutes.getState().totalAllocationPercent, 100);

  for (const invalidPercent of [-1, 101, 12.5, Number.NaN]) {
    assert.throws(
      () => chutes.setAllocationPercent('north', invalidPercent),
      /integer from 0 to 100/,
    );
  }
  assert.throws(
    () => chutes.setAllocationPercent('west', 50),
    /Unknown output chute/,
  );
});

test('actual transported flow is split without changing grain or mass accounting', () => {
  const grain = createSupply(6, 12);
  const chutes = new ChuteAllocationSystem(CHUTE_CONFIG);
  chutes.setAllocationPercent('north', 30);
  grain.update(60);
  chutes.update(grain.getState());

  const state = chutes.getState();
  const grainState = grain.getState();
  assertClose(state.chutes[0].currentFlowTonnesPerMinute, 1.8);
  assertClose(state.chutes[1].currentFlowTonnesPerMinute, 4.2);
  assertClose(
    state.chutes.reduce((total, chute) => total + chute.currentFlowTonnesPerMinute, 0),
    grainState.movingThroughputTonnesPerMinute,
  );
  assertClose(state.chutes[0].totalMovedTonnes, 1.8);
  assertClose(state.chutes[1].totalMovedTonnes, 4.2);
  assertClose(
    state.chutes.reduce((total, chute) => total + chute.totalMovedTonnes, 0),
    grainState.totalMovedTonnes,
  );
  assertClose(
    grainState.totalIncomingTonnes,
    grainState.totalMovedTonnes + grainState.inSystemTonnes,
  );
});

test('current flow remains independent of null or configured target flow', () => {
  const configuredChutes = {
    ...CHUTE_CONFIG,
    chutes: [
      { ...CHUTE_CONFIG.chutes[0], targetFlowTonnesPerMinute: 4.5 },
      CHUTE_CONFIG.chutes[1],
    ],
  };
  const grain = createSupply(6, 12);
  const chutes = new ChuteAllocationSystem(configuredChutes);
  grain.update(60);
  chutes.update(grain.getState());

  const [north, south] = chutes.getState().chutes;
  assert.equal(north.targetFlowTonnesPerMinute, 4.5);
  assert.equal(south.targetFlowTonnesPerMinute, null);
  assertClose(north.currentFlowTonnesPerMinute, 3);
  assertClose(south.currentFlowTonnesPerMinute, 3);
  assert.equal(formatChuteTargetFlow(null), 'Not configured');
  assert.equal(formatChuteTargetFlow(4.5), '4.5 t/min');
});

test('hopper clogs stop both chute flows and recovery resumes allocation', () => {
  const grain = createSupply(60, 60);
  const hoppers = new AugerHopperSystem([HOPPER]);
  const chutes = new ChuteAllocationSystem(CHUTE_CONFIG);
  chutes.setAllocationPercent('north', 30);

  advanceSystems(grain, hoppers, chutes, 1);
  advanceSystems(grain, hoppers, chutes, 1);
  assert.equal(hoppers.hasCloggedHoppers(), true);

  advanceSystems(grain, hoppers, chutes, 1);
  const blockedState = chutes.getState();
  assert.deepEqual(
    blockedState.chutes.map((chute) => chute.currentFlowTonnesPerMinute),
    [0, 0],
  );
  assert.equal(grain.getState().totalIncomingTonnes, 3);
  assert.equal(grain.getState().totalMovedTonnes, 2);
  assert.equal(grain.getState().inSystemTonnes, 1);

  hoppers.recover(HOPPER.id, grain.getState().totalMovedTonnes);
  advanceSystems(grain, hoppers, chutes, 1);
  const resumedState = chutes.getState();
  assertClose(resumedState.chutes[0].currentFlowTonnesPerMinute, 18);
  assertClose(resumedState.chutes[1].currentFlowTonnesPerMinute, 42);
  assertClose(
    resumedState.chutes.reduce((total, chute) => total + chute.currentFlowTonnesPerMinute, 0),
    grain.getState().movingThroughputTonnesPerMinute,
  );
  assertClose(
    grain.getState().totalIncomingTonnes,
    grain.getState().totalMovedTonnes + grain.getState().inSystemTonnes,
  );
});

test('restart restores configured allocations and clears per-chute flow totals', () => {
  const grain = createSupply(6, 12);
  const chutes = new ChuteAllocationSystem(CHUTE_CONFIG);
  chutes.setAllocationPercent('north', 80);
  grain.update(60);
  chutes.update(grain.getState());

  grain.reset();
  chutes.reset();
  assert.deepEqual(
    chutes.getState().chutes.map((chute) => ({
      allocationPercent: chute.allocationPercent,
      currentFlowTonnesPerMinute: chute.currentFlowTonnesPerMinute,
      totalMovedTonnes: chute.totalMovedTonnes,
    })),
    [
      { allocationPercent: 50, currentFlowTonnesPerMinute: 0, totalMovedTonnes: 0 },
      { allocationPercent: 50, currentFlowTonnesPerMinute: 0, totalMovedTonnes: 0 },
    ],
  );

  grain.update(60);
  chutes.update(grain.getState());
  assertClose(chutes.getState().chutes[0].totalMovedTonnes, 3);
  assertClose(chutes.getState().chutes[1].totalMovedTonnes, 3);
});

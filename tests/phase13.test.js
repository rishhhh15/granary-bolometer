import test from 'node:test';
import assert from 'node:assert/strict';

import { LEVEL_01 } from '../src/levels/level-01.js';
import { BolometerSystem } from '../src/systems/bolometer.js';
import {
  GrainSupplySystem,
  validateGrainSupplyConfig,
} from '../src/systems/grain-supply.js';

const CLOSE_TOLERANCE = 1e-10;

function assertClose(actual, expected) {
  assert.ok(
    Math.abs(actual - expected) <= CLOSE_TOLERANCE,
    `Expected ${actual} to be close to ${expected}`,
  );
}

test('Level 1 has configurable provisional supply values', () => {
  assert.deepEqual(validateGrainSupplyConfig(LEVEL_01.grainSupply), {
    incomingRateTonnesPerMinute: 18,
    transportCapacityTonnesPerMinute: 12,
    initialInSystemTonnes: 0,
  });
});

test('grain flow preserves mass while transport is below incoming supply', () => {
  const grain = new GrainSupplySystem(LEVEL_01.grainSupply);
  grain.update(60);

  const state = grain.getState();
  assertClose(state.totalIncomingTonnes, 18);
  assertClose(state.totalMovedTonnes, 12);
  assertClose(state.inSystemTonnes, 6);
  assertClose(state.movingThroughputTonnesPerMinute, 12);
  assertClose(
    state.totalIncomingTonnes + LEVEL_01.grainSupply.initialInSystemTonnes,
    state.totalMovedTonnes + state.inSystemTonnes,
  );
});

test('movement is limited by available grain rather than creating inventory', () => {
  const grain = new GrainSupplySystem({
    incomingRateTonnesPerMinute: 6,
    transportCapacityTonnesPerMinute: 60,
    initialInSystemTonnes: 0,
  });
  grain.update(1);

  const state = grain.getState();
  assertClose(state.totalIncomingTonnes, 0.1);
  assertClose(state.totalMovedTonnes, 0.1);
  assertClose(state.inSystemTonnes, 0);
  assertClose(state.movingThroughputTonnesPerMinute, 6);
});

test('elapsed-time updates are consistent across equivalent time steps', () => {
  const oneStep = new GrainSupplySystem(LEVEL_01.grainSupply);
  const splitSteps = new GrainSupplySystem(LEVEL_01.grainSupply);
  oneStep.update(60);
  splitSteps.update(20);
  splitSteps.update(40);

  assert.deepEqual(splitSteps.getState(), oneStep.getState());
});

test('reset restores configured initial grain and clears accumulated totals', () => {
  const grain = new GrainSupplySystem({
    incomingRateTonnesPerMinute: 18,
    transportCapacityTonnesPerMinute: 12,
    initialInSystemTonnes: 3.5,
  });
  grain.update(60);
  grain.reset();

  assert.deepEqual(grain.getState(), {
    incomingRateTonnesPerMinute: 18,
    transportCapacityTonnesPerMinute: 12,
    movingThroughputTonnesPerMinute: 0,
    inSystemTonnes: 3.5,
    totalIncomingTonnes: 0,
    totalMovedTonnes: 0,
  });
});

test('supply configuration and elapsed time reject negative or non-finite values', () => {
  assert.throws(
    () => validateGrainSupplyConfig({
      incomingRateTonnesPerMinute: -1,
      transportCapacityTonnesPerMinute: 1,
    }),
    /Incoming grain rate/,
  );
  assert.throws(
    () => validateGrainSupplyConfig({
      incomingRateTonnesPerMinute: 1,
      transportCapacityTonnesPerMinute: Number.NaN,
    }),
    /Transport capacity/,
  );
  const grain = new GrainSupplySystem(LEVEL_01.grainSupply);
  assert.throws(() => grain.update(-1), /delta must be a non-negative finite number/);
  assert.throws(() => grain.update(Infinity), /delta must be a non-negative finite number/);
});

test('grain simulation updates do not alter bolometer or mapping state', () => {
  const bolometer = new BolometerSystem(LEVEL_01);
  const before = bolometer.getState();
  const grain = new GrainSupplySystem(LEVEL_01.grainSupply);
  grain.update(120);
  const after = bolometer.getState();

  assert.deepEqual(after.mapping, before.mapping);
  assert.deepEqual(after.mappingObjective, before.mappingObjective);
  assert.deepEqual(after.detectedSources, before.detectedSources);
  assert.deepEqual(after.origin, before.origin);
  assert.equal(after.activeStationId, before.activeStationId);
});

test('zero elapsed time does not change supply totals or in-system amount', () => {
  const grain = new GrainSupplySystem({
    incomingRateTonnesPerMinute: 18,
    transportCapacityTonnesPerMinute: 12,
    initialInSystemTonnes: 2,
  });
  grain.update(0);

  assert.deepEqual(grain.getState(), {
    incomingRateTonnesPerMinute: 18,
    transportCapacityTonnesPerMinute: 12,
    movingThroughputTonnesPerMinute: 0,
    inSystemTonnes: 2,
    totalIncomingTonnes: 0,
    totalMovedTonnes: 0,
  });
});

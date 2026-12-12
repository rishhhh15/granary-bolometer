import test from 'node:test';
import assert from 'node:assert/strict';

import { LEVEL_01 } from '../src/levels/level-01.js';
import { BolometerSystem } from '../src/systems/bolometer.js';
import { AugerHopperSystem } from '../src/systems/auger-hopper.js';
import { GrainSupplySystem } from '../src/systems/grain-supply.js';
import { getNearestOperatorInteraction } from '../src/systems/operator-interaction.js';

const HOPPER = Object.freeze({
  id: 'hopper-a',
  label: 'NORTH AUGER',
  x: 440,
  y: 508,
  interactionRadius: 48,
  clogAfterTonnes: 2,
});

function createFlowAndHoppers(hoppers = [HOPPER]) {
  return {
    grain: new GrainSupplySystem({
      incomingRateTonnesPerMinute: 60,
      transportCapacityTonnesPerMinute: 60,
      initialInSystemTonnes: 0,
    }),
    hoppers: new AugerHopperSystem(hoppers),
  };
}

function advanceFlow(grain, hoppers, seconds = 1) {
  grain.update(seconds, { transportBlocked: hoppers.hasCloggedHoppers() });
  hoppers.update(grain.getState());
}

test('Level 1 remains configured without any active hopper hazards', () => {
  assert.deepEqual(LEVEL_01.hoppers, []);
  const hoppers = new AugerHopperSystem(LEVEL_01.hoppers);
  assert.deepEqual(hoppers.getState(), []);
  assert.equal(hoppers.hasCloggedHoppers(), false);
});

test('hopper clogs after its configured quantity of simulated grain has moved', () => {
  const { grain, hoppers } = createFlowAndHoppers();
  advanceFlow(grain, hoppers);
  assert.equal(hoppers.getState()[0].state, 'operational');
  advanceFlow(grain, hoppers);

  assert.equal(hoppers.getState()[0].state, 'clogged');
  assert.equal(hoppers.hasCloggedHoppers(), true);
});

test('a clogged hopper warns through state and blocks transport without losing grain', () => {
  const { grain, hoppers } = createFlowAndHoppers();
  advanceFlow(grain, hoppers);
  advanceFlow(grain, hoppers);
  advanceFlow(grain, hoppers);

  const hopperState = hoppers.getState()[0];
  const grainState = grain.getState();
  assert.equal(hopperState.state, 'clogged');
  assert.match(
    hoppers.getWarning({ x: 440, y: 508 }).message,
    /AUGER CLOGGED.*PRESS E TO RECOVER NORTH AUGER/,
  );
  assert.match(
    hoppers.getWarning({ x: 600, y: 508 }).message,
    /APPROACH AFFECTED HOPPER AND PRESS E/,
  );
  assert.equal(grainState.movingThroughputTonnesPerMinute, 0);
  assert.equal(grainState.totalIncomingTonnes, 3);
  assert.equal(grainState.totalMovedTonnes, 2);
  assert.equal(grainState.inSystemTonnes, 1);
  assert.equal(
    grainState.totalIncomingTonnes,
    grainState.totalMovedTonnes + grainState.inSystemTonnes,
  );
});

test('nearby recovery clears the clog and resumes throughput from the recovery point', () => {
  const { grain, hoppers } = createFlowAndHoppers();
  advanceFlow(grain, hoppers);
  advanceFlow(grain, hoppers);
  advanceFlow(grain, hoppers);

  const nearHopper = hoppers.getNearestCloggedHopper({ x: 440, y: 508 });
  assert.equal(nearHopper?.id, HOPPER.id);
  assert.equal(hoppers.getNearestCloggedHopper({ x: 600, y: 508 }), null);
  assert.equal(hoppers.recover(nearHopper.id, grain.getState().totalMovedTonnes), true);
  assert.equal(hoppers.hasCloggedHoppers(), false);

  advanceFlow(grain, hoppers);
  assert.equal(grain.getState().movingThroughputTonnesPerMinute, 60);
  assert.equal(hoppers.getState()[0].state, 'operational');
});

test('reset restores hopper state and permits a fresh flow-based clog trigger', () => {
  const { grain, hoppers } = createFlowAndHoppers();
  advanceFlow(grain, hoppers);
  advanceFlow(grain, hoppers);
  assert.equal(hoppers.hasCloggedHoppers(), true);

  grain.reset();
  hoppers.reset();
  assert.equal(hoppers.hasCloggedHoppers(), false);
  assert.equal(grain.getState().totalMovedTonnes, 0);
  advanceFlow(grain, hoppers);
  assert.equal(hoppers.getState()[0].state, 'operational');
});

test('hopper definitions reject duplicates and invalid flow thresholds', () => {
  assert.throws(
    () => new AugerHopperSystem([HOPPER, HOPPER]),
    /unique, non-empty id/,
  );
  assert.throws(
    () => new AugerHopperSystem([{ ...HOPPER, clogAfterTonnes: 0 }]),
    /positive clog-flow threshold/,
  );
});

test('operational hoppers do not produce a clog warning', () => {
  const hoppers = new AugerHopperSystem([HOPPER]);
  assert.equal(hoppers.getWarning({ x: 440, y: 508 }), null);
});

test('E selects a nearby clogged hopper before the existing station interaction', () => {
  const hoppers = new AugerHopperSystem([HOPPER]);
  const bolometer = new BolometerSystem(LEVEL_01);
  const position = { x: 440, y: 508 };

  assert.equal(
    getNearestOperatorInteraction(position, { hoppers, bolometer }).type,
    'station',
  );
  hoppers.update({ totalMovedTonnes: HOPPER.clogAfterTonnes });
  const interaction = getNearestOperatorInteraction(position, { hoppers, bolometer });
  assert.equal(interaction.type, 'hopper');
  assert.equal(interaction.target.id, HOPPER.id);

  hoppers.recover(HOPPER.id, HOPPER.clogAfterTonnes);
  assert.equal(
    getNearestOperatorInteraction(position, { hoppers, bolometer }).type,
    'station',
  );
});

test('grain and hopper updates leave sensor stations and mapping objective intact', () => {
  const bolometer = new BolometerSystem(LEVEL_01);
  const before = bolometer.getState();
  const { grain, hoppers } = createFlowAndHoppers();
  advanceFlow(grain, hoppers, 2);
  const after = bolometer.getState();

  assert.deepEqual(after.activeStation, before.activeStation);
  assert.deepEqual(after.mapping, before.mapping);
  assert.deepEqual(after.mappingObjective, before.mappingObjective);
  assert.deepEqual(after.detectedSources, before.detectedSources);
});

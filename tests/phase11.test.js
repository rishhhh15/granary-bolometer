import test from 'node:test';
import assert from 'node:assert/strict';

import { LEVEL_01 } from '../src/levels/level-01.js';
import {
  BolometerSystem,
  DEFAULT_SENSOR_CALIBRATION,
  validateSensorCalibration,
  validateSensorStations,
} from '../src/systems/bolometer.js';
import {
  evaluateMappingObjective,
  validateMappingObjective,
} from '../src/systems/mapping-objective.js';

test('Level 1 preserves the two heat sources and default calibration', () => {
  assert.equal(LEVEL_01.heatSources.length, 2);
  assert.deepEqual(
    LEVEL_01.heatSources.map((source) => source.id),
    ['heat-01', 'heat-02'],
  );
  assert.deepEqual(LEVEL_01.sensorStations[0].calibration, DEFAULT_SENSOR_CALIBRATION);
  assert.equal(LEVEL_01.sensorStations[0].calibration.range, 440);
  assert.equal(LEVEL_01.sensorStations[0].calibration.coneHalfAngleDegrees, 4);
  assert.equal(LEVEL_01.sensorStations[0].calibration.mapDwellSeconds, 0.32);
});

test('sensor calibration validation accepts defaults and rejects invalid values', () => {
  assert.deepEqual(validateSensorCalibration({}), DEFAULT_SENSOR_CALIBRATION);
  assert.throws(
    () => validateSensorCalibration({ range: 0 }),
    /Sensor range must be positive/,
  );
  assert.throws(
    () => validateSensorCalibration({ coneHalfAngleDegrees: 90 }),
    /cone half-angle/,
  );
  assert.throws(
    () => validateSensorCalibration({ mapDwellSeconds: 0 }),
    /dwell time/,
  );
});

test('sensor station validation rejects duplicates and malformed stations', () => {
  const station = LEVEL_01.sensorStations[0];
  assert.equal(validateSensorStations([station]).length, 1);
  assert.throws(
    () => validateSensorStations([station, station]),
    /unique, non-empty id/,
  );
  assert.throws(
    () => validateSensorStations([{ ...station, x: -1 }]),
    /inside the logical Canvas/,
  );
});

test('bolometer deploys to Level 1 station with station calibration', () => {
  const bolometer = new BolometerSystem(LEVEL_01);
  const state = bolometer.getState();
  assert.equal(state.activeStationId, 'training-station-a');
  assert.equal(state.range, 440);
  assert.equal(state.calibration.coneHalfAngleDegrees, 4);
  assert.equal(state.calibration.mapDwellSeconds, 0.32);
  assert.deepEqual(state.origin, { x: 453, y: 479 });
});

test('station deployment clears incomplete lock state and reset restores the source', () => {
  const bolometer = new BolometerSystem(LEVEL_01);
  const stateBefore = bolometer.getState();
  assert.ok(stateBefore.availableStations.some((station) => station.id === 'training-station-a'));

  bolometer.deployToStation('training-station-a');
  assert.equal(bolometer.getState().lockedSourceIds.length, 0);
  bolometer.reset(undefined, 'training-station-a');
  assert.equal(bolometer.getState().detectedCount, 0);
  assert.throws(
    () => bolometer.deployToStation('missing-station'),
    /Unknown sensor station/,
  );
});

test('nearest station lookup uses the configured interaction radius', () => {
  const bolometer = new BolometerSystem(LEVEL_01);
  assert.equal(
    bolometer.getNearestStation({ x: 440, y: 508 })?.id,
    'training-station-a',
  );
  assert.equal(
    bolometer.getNearestStation({ x: 100, y: 100 }),
    null,
  );
});

test('default 0.32-second dwell still maps one heat source only after steady aim', () => {
  const bolometer = new BolometerSystem(LEVEL_01);
  const source = LEVEL_01.heatSources[0];
  const input = {
    aim: { x: 0, y: 0, source: 'mouse' },
    pointer: { x: source.x, y: source.y, inside: true, primaryDown: false },
  };

  const state = bolometer.getState();
  bolometer.angle = Math.atan2(source.y - state.origin.y, source.x - state.origin.x);
  bolometer.update(0.05, input, state.origin);
  bolometer.update(0.05, input, state.origin);
  bolometer.update(0.05, input, state.origin);
  bolometer.update(0.05, input, state.origin);
  bolometer.update(0.05, input, state.origin);
  bolometer.update(0.05, input, state.origin);
  bolometer.update(0.05, input, state.origin);
  assert.equal(bolometer.getState().detectedCount, 1);

  bolometer.reset(undefined, 'training-station-a');
  assert.equal(bolometer.getState().detectedCount, 0);
});

test('Level 1 exposes a validated map-all objective for every heat source', () => {
  const bolometer = new BolometerSystem(LEVEL_01);
  const state = bolometer.getState();
  assert.equal(state.mappingObjective.id, 'training-map-all');
  assert.equal(state.mappingObjective.type, 'map-all');
  assert.equal(state.mappingObjective.requiredCount, 2);
  assert.equal(state.mapping.requiredCount, 2);
  assert.equal(state.mapping.detectedCount, 0);
  assert.equal(state.mapping.complete, false);
});

test('mapping objective completion follows level configuration instead of sensor totals', () => {
  const bolometer = new BolometerSystem(LEVEL_01);
  const objective = bolometer.getState().mappingObjective;
  const initial = evaluateMappingObjective(objective, []);
  assert.deepEqual(initial, {
    detectedCount: 0,
    requiredCount: 2,
    progress: 0,
    complete: false,
  });

  const partial = evaluateMappingObjective(objective, ['heat-01']);
  assert.equal(partial.complete, false);
  assert.equal(partial.progress, 0.5);

  const complete = evaluateMappingObjective(objective, ['heat-01', 'heat-02']);
  assert.equal(complete.complete, true);
  assert.equal(complete.progress, 1);
});

test('map-count objectives support future configurable targets', () => {
  const objective = validateMappingObjective({
    id: 'survey-two',
    type: 'map-count',
    title: 'SURVEY',
    description: 'Map two of three sources',
    targetSourceIds: ['heat-01', 'heat-02'],
    requiredCount: 1,
  }, LEVEL_01.heatSources);

  assert.equal(evaluateMappingObjective(objective, ['heat-01']).complete, true);
  assert.equal(
    evaluateMappingObjective(objective, ['heat-01', 'heat-02']).progress,
    1,
  );
  assert.equal(evaluateMappingObjective(objective, []).complete, false);
});

test('mapping objective validation rejects unknown or duplicate targets', () => {
  assert.throws(
    () => validateMappingObjective({
      id: 'bad-target',
      type: 'map-all',
      title: 'BAD',
      description: 'Bad target',
      targetSourceIds: ['missing-source'],
    }, LEVEL_01.heatSources),
    /unknown heat source/,
  );
  assert.throws(
    () => validateMappingObjective({
      id: 'bad-count',
      type: 'map-count',
      title: 'BAD',
      description: 'Bad count',
      targetSourceIds: ['heat-01'],
      requiredCount: 2,
    }, LEVEL_01.heatSources),
    /invalid required count/,
  );
});

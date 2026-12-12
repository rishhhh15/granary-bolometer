import test from 'node:test';
import assert from 'node:assert/strict';

import { LEVEL_01 } from '../src/levels/level-01.js';
import {
  BolometerSystem,
  DEFAULT_SENSOR_CALIBRATION,
} from '../src/systems/bolometer.js';

const TEST_SOURCE = Object.freeze({
  id: 'test-source',
  label: 'TEST SOURCE',
  x: 580,
  y: 350,
  radius: 12,
});

function createBolometer({
  coneHalfAngleDegrees = DEFAULT_SENSOR_CALIBRATION.coneHalfAngleDegrees,
  reducedMotion = false,
  source = TEST_SOURCE,
} = {}) {
  const calibration = {
    ...DEFAULT_SENSOR_CALIBRATION,
    coneHalfAngleDegrees,
  };
  return new BolometerSystem({
    heatSources: [source],
    sensorStations: [{
      id: 'test-station',
      x: 480,
      y: 500,
      sensorOrigin: { x: 480, y: 450 },
      facingAngle: -Math.PI / 2,
      calibration,
    }],
    defaultStationId: 'test-station',
    reducedMotion,
  });
}

function createRecordingContext(cssWidth = 960) {
  const calls = {
    arcs: [],
    lineTo: [],
    lineWidths: [],
    fonts: [],
    fillText: [],
    dashPatterns: [],
  };
  const gradient = { addColorStop() {} };
  const context = new Proxy({
    canvas: {
      getBoundingClientRect: () => ({ width: cssWidth }),
    },
    arc(...args) {
      calls.arcs.push(args);
    },
    lineTo(...args) {
      calls.lineTo.push(args);
    },
    lineWidth: 1,
    font: '',
    fillText(...args) {
      calls.fillText.push(args);
    },
    measureText(text) {
      const fontSize = Number.parseFloat(this.font) || 1;
      return { width: text.length * fontSize * 0.6 };
    },
    setLineDash(pattern) {
      calls.dashPatterns.push(pattern);
    },
    createLinearGradient() {
      return gradient;
    },
    createRadialGradient() {
      return gradient;
    },
  }, {
    get(target, property) {
      return property in target ? target[property] : () => {};
    },
    set(target, property, value) {
      target[property] = value;
      if (property === 'lineWidth') calls.lineWidths.push(value);
      if (property === 'font') calls.fonts.push(value);
      return true;
    },
  });

  return { context, calls };
}

function getHoldInput() {
  return {
    aim: { x: 0, y: 0, source: 'keyboard' },
    pointer: { x: 0, y: 0, inside: false },
  };
}

function alignToSource(bolometer, source = TEST_SOURCE) {
  const origin = bolometer.getState().origin;
  bolometer.angle = Math.atan2(source.y - origin.y, source.x - origin.x);
  return origin;
}

test('visual cone uses calibrated geometry while Level 1 calibration remains unchanged', () => {
  const defaultBolometer = createBolometer();
  const wideConeBolometer = createBolometer({ coneHalfAngleDegrees: 12 });
  const defaultContext = createRecordingContext();
  const wideConeContext = createRecordingContext();

  defaultBolometer.draw(defaultContext.context);
  wideConeBolometer.draw(wideConeContext.context);

  const defaultConeWidth = Math.abs(
    defaultContext.calls.lineTo[1][0] - defaultContext.calls.lineTo[0][0],
  );
  const wideConeWidth = Math.abs(
    wideConeContext.calls.lineTo[1][0] - wideConeContext.calls.lineTo[0][0],
  );
  const levelOneCalibration = LEVEL_01.sensorStations[0].calibration;

  assert.ok(wideConeWidth > defaultConeWidth * 2.8);
  assert.equal(levelOneCalibration.range, 440);
  assert.equal(levelOneCalibration.coneHalfAngleDegrees, 4);
  assert.equal(levelOneCalibration.mapDwellSeconds, 0.32);
});

test('mouse request and current beam endpoint are visibly distinct while turning', () => {
  const bolometer = createBolometer();
  const pointer = { x: 600, y: 300 };
  const origin = bolometer.getState().origin;
  const requestedAngle = Math.atan2(pointer.y - origin.y, pointer.x - origin.x);

  bolometer.update(0.05, {
    aim: { x: 0, y: 0, source: 'mouse' },
    pointer: { ...pointer, inside: true },
  }, origin);

  const state = bolometer.getState();
  const { context, calls } = createRecordingContext();
  bolometer.draw(context);

  assert.notEqual(state.angle, requestedAngle);
  assert.ok(calls.arcs.some(([x, y, radius]) => (
    x === pointer.x && y === pointer.y && radius === 9
  )));
  assert.ok(calls.arcs.some(([x, y, radius]) => (
    x === state.endpoint.x && y === state.endpoint.y && radius === 8
  )));
  assert.ok(calls.dashPatterns.some(([dash, gap]) => dash === 4 && gap === 5));

  bolometer.angle = requestedAngle;
  bolometer.update(0, {
    aim: { x: 0, y: 0, source: 'mouse' },
    pointer: { ...pointer, inside: true },
  }, origin);
  const alignedContext = createRecordingContext();
  bolometer.draw(alignedContext.context);
  assert.equal(alignedContext.calls.dashPatterns.length, 0);
  assert.ok(alignedContext.calls.arcs.some(([x, y, radius]) => (
    x === bolometer.getState().endpoint.x && y === bolometer.getState().endpoint.y && radius === 8
  )));
});

test('scan feedback distinguishes searching, alignment, scanning, and lock loss', () => {
  const bolometer = createBolometer();
  const origin = alignToSource(bolometer);
  const input = getHoldInput();

  assert.match(bolometer.getState().feedback, /^SEARCHING/);
  bolometer.update(0, input, origin);
  assert.match(bolometer.getState().feedback, /^ALIGNMENT/);

  bolometer.update(0.05, input, origin);
  const partialState = bolometer.getState();
  assert.ok(partialState.scanProgress > 0 && partialState.scanProgress < 1);
  assert.match(partialState.feedback, /^SCANNING/);

  const { context, calls } = createRecordingContext(240);
  bolometer.draw(context);
  const progressArc = calls.arcs.find(([x, y, , start]) => (
    x === TEST_SOURCE.x && y === TEST_SOURCE.y && start === -Math.PI / 2
  ));
  assert.ok(progressArc);
  assert.ok(Math.abs(
    progressArc[4] - progressArc[3] - Math.PI * 2 * partialState.scanProgress,
  ) < 1e-10);
  assert.ok(calls.lineWidths.some((width) => width >= 6));

  bolometer.angle = -Math.PI / 2;
  bolometer.update(0.05, input, origin);
  const lostLockState = bolometer.getState();
  assert.equal(lostLockState.lockedSourceIds.length, 0);
  assert.equal(lostLockState.scanProgress, 0);
  assert.equal(lostLockState.detectedCount, 0);
  assert.match(lostLockState.feedback, /^SEARCHING/);
});

test('a steady 0.32-second scan completes mapping and confirms discovery', () => {
  const bolometer = createBolometer({ reducedMotion: true });
  const origin = alignToSource(bolometer);
  const input = getHoldInput();

  for (let frame = 0; frame < 6; frame += 1) {
    bolometer.update(0.05, input, origin);
  }
  assert.equal(bolometer.getState().detectedCount, 0);
  assert.equal(bolometer.getState().calibration.mapDwellSeconds, 0.32);

  bolometer.update(0.02, input, origin);
  const mappedState = bolometer.getState();
  assert.equal(mappedState.detectedCount, 1);
  assert.equal(mappedState.scanProgress, 0);
  assert.match(mappedState.feedback, /^SOURCE MAPPED/);

  const { context, calls } = createRecordingContext(240);
  bolometer.draw(context);
  const mappedRing = calls.arcs.find(([x, y]) => (
    x === TEST_SOURCE.x && y === TEST_SOURCE.y
  ));
  assert.ok(mappedRing);
  assert.equal(mappedRing[2], 28);
  assert.ok(calls.fonts.includes('36px monospace'));
  assert.ok(calls.fillText.some(([text]) => text === TEST_SOURCE.label));
});

test('reduced-motion discovery marker remains steady without changing mapping', () => {
  const animated = createBolometer();
  const reduced = createBolometer({ reducedMotion: true });
  const source = TEST_SOURCE;

  for (const bolometer of [animated, reduced]) {
    const origin = alignToSource(bolometer);
    const input = getHoldInput();
    for (let frame = 0; frame < 7; frame += 1) {
      bolometer.update(0.05, input, origin);
    }
  }

  const animatedContext = createRecordingContext();
  const reducedContext = createRecordingContext();
  animated.draw(animatedContext.context);
  reduced.draw(reducedContext.context);
  const getRingRadius = (calls) => calls.arcs.find(([x, y]) => (
    x === source.x && y === source.y
  ))?.[2];

  assert.equal(animated.getState().detectedCount, 1);
  assert.equal(reduced.getState().detectedCount, 1);
  assert.notEqual(getRingRadius(animatedContext.calls), 16);
  assert.equal(getRingRadius(reducedContext.calls), 16);
});

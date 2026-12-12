import test from 'node:test';
import assert from 'node:assert/strict';

import { BolometerSystem } from '../src/systems/bolometer.js';

function createBolometer(reducedMotion) {
  const bolometer = new BolometerSystem({
    heatSources: [{ id: 'test-source', x: 100, y: 100, radius: 12 }],
    reducedMotion,
  });
  const input = {
    aim: { x: 1, y: 0, source: 'keyboard' },
    pointer: { x: 0, y: 0, inside: false },
  };

  for (let frame = 0; frame < 30; frame += 1) {
    bolometer.update(0.05, input, { x: 0, y: 100 });
  }

  return bolometer;
}

function getDetectedRingRadius(bolometer) {
  const arcs = [];
  const gradient = { addColorStop() {} };
  const context = new Proxy({
    arc(...args) {
      arcs.push(args);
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
  });

  bolometer.draw(context);
  const sourceRing = arcs.find(([x, y]) => x === 100 && y === 100);
  assert.ok(sourceRing, 'draws a ring around the detected source');
  return sourceRing[2];
}

test('reduced motion steadies Canvas discovery rings without changing mapping', () => {
  const animated = createBolometer(false);
  const reduced = createBolometer(true);
  const mapping = animated.getState().mapping;

  assert.equal(mapping.detectedCount, 1);
  assert.deepEqual(reduced.getState().mapping, mapping);
  assert.notEqual(getDetectedRingRadius(animated), 16);
  assert.equal(getDetectedRingRadius(reduced), 16);

  animated.setReducedMotion(true);
  assert.equal(getDetectedRingRadius(animated), 16);
  assert.deepEqual(animated.getState().mapping, mapping);
});

test('bolometer rejects invalid reduced-motion preferences', () => {
  assert.throws(
    () => new BolometerSystem({ reducedMotion: 'yes' }),
    /Reduced-motion preference must be a boolean/,
  );
  const bolometer = createBolometer(false);
  assert.throws(
    () => bolometer.setReducedMotion('yes'),
    /Reduced-motion preference must be a boolean/,
  );
});

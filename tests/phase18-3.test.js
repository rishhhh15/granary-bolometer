import test from 'node:test';
import assert from 'node:assert/strict';

import { getChuteFlowStatus } from '../src/chute-presentation.js';

test('chute status distinguishes flowing, idle, and clogged zero-flow states', () => {
  assert.equal(getChuteFlowStatus(3.2, false), 'FLOWING');
  assert.equal(getChuteFlowStatus(0, false), 'IDLE');
  assert.equal(getChuteFlowStatus(0, true), 'BLOCKED');
});

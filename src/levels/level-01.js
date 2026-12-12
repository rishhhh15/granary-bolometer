import { TRAINING_HEAT_SOURCES } from '../systems/bolometer.js';

/** Level 1 is a safe sensor calibration room with no timed or hazard failure state. */
export const LEVEL_01 = Object.freeze({
  id: 'level-01',
  number: 1,
  name: 'Training Room',
  objective: 'Map every hidden heat source',
  heatSources: TRAINING_HEAT_SOURCES,
});

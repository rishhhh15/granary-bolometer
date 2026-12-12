import { TRAINING_HEAT_SOURCES } from '../systems/bolometer.js';

/** Level 1 is a safe sensor calibration room with no timed or hazard failure state. */
export const LEVEL_01 = Object.freeze({
  id: 'level-01',
  number: 1,
  name: 'Training Room',
  environmentLayout: 'training',
  playerSpawn: Object.freeze({ x: 440, y: 508 }),
  timeLimitSeconds: null,
  objective: 'Map every hidden heat source',
  heatSources: TRAINING_HEAT_SOURCES,
  mappingObjective: Object.freeze({
    id: 'training-map-all',
    type: 'map-all',
    title: 'THERMAL SURVEY',
    description: 'Map every hidden heat source',
    completionLabel: 'Training Room mapping complete',
    targetSourceIds: Object.freeze(['heat-01', 'heat-02']),
  }),
  grainSupply: Object.freeze({
    incomingRateTonnesPerMinute: 18,
    transportCapacityTonnesPerMinute: 12,
    initialInSystemTonnes: 0,
  }),
  chuteAllocation: Object.freeze({
    initialAllocations: Object.freeze({
      north: 50,
      south: 50,
    }),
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
  }),
  hoppers: Object.freeze([]),
  defaultStationId: 'training-station-a',
  sensorStations: Object.freeze([
    Object.freeze({
      id: 'training-station-a',
      label: 'TRAINING STATION A',
      x: 440,
      y: 508,
      sensorOrigin: Object.freeze({ x: 453, y: 479 }),
      facingAngle: -Math.PI / 2,
      interactionRadius: 64,
      calibration: Object.freeze({
        range: 440,
        coneHalfAngleDegrees: 4,
        mapDwellSeconds: 0.32,
        keyboardTurnRate: 3.6,
        mouseTurnRate: 8.5,
      }),
    }),
  ]),
});

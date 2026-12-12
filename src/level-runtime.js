import { Player } from './systems/player.js';
import { BolometerSystem } from './systems/bolometer.js';
import { GrainSupplySystem } from './systems/grain-supply.js';
import { AugerHopperSystem } from './systems/auger-hopper.js';
import { ChuteAllocationSystem } from './systems/chute-allocation.js';
import { LevelObjectiveEvaluator } from './systems/level-objectives.js';
import { LevelTimer } from './systems/level-timer.js';

export function createLevelRuntime(level, { reducedMotion = false } = {}) {
  if (!level || typeof level !== 'object') {
    throw new TypeError('Level configuration is required.');
  }
  if (typeof reducedMotion !== 'boolean') {
    throw new TypeError('Reduced-motion preference must be a boolean.');
  }

  return {
    player: new Player({ spawn: level.playerSpawn }),
    bolometer: new BolometerSystem({ ...level, reducedMotion }),
    grainSupply: new GrainSupplySystem(level.grainSupply),
    hoppers: new AugerHopperSystem(level.hoppers),
    chuteAllocation: new ChuteAllocationSystem(level.chuteAllocation),
    objectives: new LevelObjectiveEvaluator(level),
    timer: new LevelTimer(level.timeLimitSeconds),
  };
}

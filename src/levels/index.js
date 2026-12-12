import { LEVEL_01 } from './level-01.js';
import { LEVEL_02 } from './level-02.js';

export const LEVELS = Object.freeze([LEVEL_01, LEVEL_02]);

export function getLevelById(levelId) {
  const level = LEVELS.find((item) => item.id === levelId);
  if (!level) throw new RangeError(`Unknown level: ${levelId}`);
  return level;
}

export function getNextLevel(levelId) {
  const currentIndex = LEVELS.findIndex((item) => item.id === levelId);
  if (currentIndex < 0) throw new RangeError(`Unknown level: ${levelId}`);
  return LEVELS[currentIndex + 1] ?? null;
}

export function isFinalLevel(levelId) {
  return LEVELS[LEVELS.length - 1].id === levelId;
}

function validateNonNegativeFinite(value, fieldName) {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${fieldName} must be a non-negative finite number.`);
  }
  return value;
}

export function validateGrainSupplyConfig(config) {
  if (!config || typeof config !== 'object') {
    throw new TypeError('Grain supply configuration is required.');
  }

  return Object.freeze({
    incomingRateTonnesPerMinute: validateNonNegativeFinite(
      config.incomingRateTonnesPerMinute,
      'Incoming grain rate',
    ),
    transportCapacityTonnesPerMinute: validateNonNegativeFinite(
      config.transportCapacityTonnesPerMinute,
      'Transport capacity',
    ),
    initialInSystemTonnes: validateNonNegativeFinite(
      config.initialInSystemTonnes ?? 0,
      'Initial in-system grain',
    ),
  });
}

/** Tracks grain entering the elevator, transported grain, and uncapped in-system quantity. */
export class GrainSupplySystem {
  constructor(config) {
    this.config = validateGrainSupplyConfig(config);
    this.reset();
  }

  update(deltaSeconds, { transportBlocked = false } = {}) {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
      throw new RangeError('Grain supply delta must be a non-negative finite number.');
    }

    if (deltaSeconds === 0) {
      this.movingThroughputTonnesPerMinute = 0;
      return;
    }

    const incomingTonnes = this.config.incomingRateTonnesPerMinute * deltaSeconds / 60;
    const availableTonnes = this.inSystemTonnes + incomingTonnes;
    const transportLimitTonnes = transportBlocked
      ? 0
      : this.config.transportCapacityTonnesPerMinute * deltaSeconds / 60;
    const movedTonnes = Math.min(availableTonnes, transportLimitTonnes);

    this.totalIncomingTonnes += incomingTonnes;
    this.totalMovedTonnes += movedTonnes;
    this.inSystemTonnes = availableTonnes - movedTonnes;
    this.movingThroughputTonnesPerMinute = movedTonnes * 60 / deltaSeconds;
  }

  reset() {
    this.inSystemTonnes = this.config.initialInSystemTonnes;
    this.totalIncomingTonnes = 0;
    this.totalMovedTonnes = 0;
    this.movingThroughputTonnesPerMinute = 0;
  }

  getState() {
    return {
      incomingRateTonnesPerMinute: this.config.incomingRateTonnesPerMinute,
      transportCapacityTonnesPerMinute: this.config.transportCapacityTonnesPerMinute,
      movingThroughputTonnesPerMinute: this.movingThroughputTonnesPerMinute,
      inSystemTonnes: this.inSystemTonnes,
      totalIncomingTonnes: this.totalIncomingTonnes,
      totalMovedTonnes: this.totalMovedTonnes,
    };
  }
}

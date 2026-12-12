function validatePercentage(value, fieldName) {
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    throw new RangeError(`${fieldName} must be an integer from 0 to 100.`);
  }
  return value;
}

export function validateChuteAllocationConfig(config) {
  if (!config || typeof config !== 'object') {
    throw new TypeError('Chute allocation configuration is required.');
  }
  if (!Array.isArray(config.chutes) || config.chutes.length !== 2) {
    throw new TypeError('Chute allocation requires exactly two output chutes.');
  }

  const ids = new Set();
  const chutes = config.chutes.map((chute) => {
    if (!chute || typeof chute.id !== 'string' || !chute.id || ids.has(chute.id)) {
      throw new TypeError('Each output chute requires a unique, non-empty id.');
    }
    if (typeof chute.label !== 'string' || !chute.label) {
      throw new TypeError(`Output chute ${chute.id} requires a non-empty label.`);
    }
    if (chute.targetFlowTonnesPerMinute !== null
      && (!Number.isFinite(chute.targetFlowTonnesPerMinute)
        || chute.targetFlowTonnesPerMinute < 0)) {
      throw new RangeError(
        `Output chute ${chute.id} target flow must be null or a non-negative finite number.`,
      );
    }

    ids.add(chute.id);
    return Object.freeze({
      id: chute.id,
      label: chute.label,
      targetFlowTonnesPerMinute: chute.targetFlowTonnesPerMinute,
    });
  });

  const initialAllocations = config.initialAllocations;
  if (!initialAllocations || typeof initialAllocations !== 'object'
    || Object.keys(initialAllocations).length !== chutes.length
    || chutes.some((chute) => !Object.hasOwn(initialAllocations, chute.id))) {
    throw new TypeError('Initial allocations must define both configured output chutes.');
  }

  const validatedAllocations = Object.fromEntries(chutes.map((chute) => [
    chute.id,
    validatePercentage(initialAllocations[chute.id], `${chute.label} allocation`),
  ]));
  if (Object.values(validatedAllocations).reduce((total, value) => total + value, 0) !== 100) {
    throw new RangeError('Initial output chute allocations must total exactly 100 percent.');
  }

  return Object.freeze({
    chutes: Object.freeze(chutes),
    initialAllocations: Object.freeze(validatedAllocations),
  });
}

export function formatChuteTargetFlow(targetFlowTonnesPerMinute) {
  if (targetFlowTonnesPerMinute === null) return 'Not configured';
  if (!Number.isFinite(targetFlowTonnesPerMinute) || targetFlowTonnesPerMinute < 0) {
    throw new RangeError('Chute target flow must be null or a non-negative finite number.');
  }
  return `${targetFlowTonnesPerMinute.toFixed(1)} t/min`;
}

/** Splits only grain already transported by the shared grain-supply system. */
export class ChuteAllocationSystem {
  #config;
  #lastTotalMovedTonnes = 0;
  #allocationPercentages = new Map();
  #currentFlowByChute = new Map();
  #totalMovedByChute = new Map();

  constructor(config) {
    this.#config = validateChuteAllocationConfig(config);
    this.reset();
  }

  setAllocationPercent(chuteId, percentage) {
    const chuteIndex = this.#config.chutes.findIndex((chute) => chute.id === chuteId);
    if (chuteIndex < 0) throw new RangeError(`Unknown output chute: ${chuteId}`);
    const allocation = validatePercentage(percentage, 'Allocation');
    const otherChute = this.#config.chutes[1 - chuteIndex];

    this.#allocationPercentages.set(chuteId, allocation);
    this.#allocationPercentages.set(otherChute.id, 100 - allocation);
  }

  update(grainSupplyState) {
    const totalMovedTonnes = grainSupplyState?.totalMovedTonnes;
    const movingThroughputTonnesPerMinute = grainSupplyState?.movingThroughputTonnesPerMinute;
    if (!Number.isFinite(totalMovedTonnes) || totalMovedTonnes < 0
      || !Number.isFinite(movingThroughputTonnesPerMinute)
      || movingThroughputTonnesPerMinute < 0) {
      throw new TypeError('Chute allocation requires valid grain-supply throughput state.');
    }
    if (totalMovedTonnes < this.#lastTotalMovedTonnes) {
      throw new RangeError('Grain-supply totals decreased; reset chute allocation before updating.');
    }

    const movedSinceUpdate = totalMovedTonnes - this.#lastTotalMovedTonnes;
    let allocatedMovedTonnes = 0;
    let allocatedThroughputTonnesPerMinute = 0;

    this.#config.chutes.forEach((chute, index) => {
      const percentage = this.#allocationPercentages.get(chute.id);
      const isLastChute = index === this.#config.chutes.length - 1;
      const movedTonnes = isLastChute
        ? movedSinceUpdate - allocatedMovedTonnes
        : movedSinceUpdate * percentage / 100;
      const currentFlowTonnesPerMinute = isLastChute
        ? movingThroughputTonnesPerMinute - allocatedThroughputTonnesPerMinute
        : movingThroughputTonnesPerMinute * percentage / 100;

      allocatedMovedTonnes += movedTonnes;
      allocatedThroughputTonnesPerMinute += currentFlowTonnesPerMinute;
      this.#totalMovedByChute.set(
        chute.id,
        this.#totalMovedByChute.get(chute.id) + movedTonnes,
      );
      this.#currentFlowByChute.set(chute.id, currentFlowTonnesPerMinute);
    });

    this.#lastTotalMovedTonnes = totalMovedTonnes;
  }

  reset() {
    this.#lastTotalMovedTonnes = 0;
    this.#allocationPercentages = new Map(Object.entries(this.#config.initialAllocations));
    this.#currentFlowByChute = new Map(this.#config.chutes.map((chute) => [chute.id, 0]));
    this.#totalMovedByChute = new Map(this.#config.chutes.map((chute) => [chute.id, 0]));
  }

  getState() {
    const chutes = this.#config.chutes.map((chute) => ({
      id: chute.id,
      label: chute.label,
      allocationPercent: this.#allocationPercentages.get(chute.id),
      targetFlowTonnesPerMinute: chute.targetFlowTonnesPerMinute,
      currentFlowTonnesPerMinute: this.#currentFlowByChute.get(chute.id),
      totalMovedTonnes: this.#totalMovedByChute.get(chute.id),
    }));

    return {
      chutes,
      totalAllocationPercent: chutes.reduce(
        (total, chute) => total + chute.allocationPercent,
        0,
      ),
    };
  }
}

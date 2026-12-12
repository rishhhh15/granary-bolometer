export class LevelTimer {
  #durationSeconds;
  #remainingSeconds;

  constructor(durationSeconds = null) {
    if (durationSeconds !== null
      && (!Number.isFinite(durationSeconds) || durationSeconds <= 0)) {
      throw new RangeError('Level timer duration must be positive or null.');
    }
    this.#durationSeconds = durationSeconds;
    this.reset();
  }

  update(deltaSeconds) {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
      throw new RangeError('Level timer delta must be a non-negative finite number.');
    }
    if (this.#remainingSeconds === null) return false;
    this.#remainingSeconds = Math.max(0, this.#remainingSeconds - deltaSeconds);
    return this.#remainingSeconds === 0;
  }

  reset() {
    this.#remainingSeconds = this.#durationSeconds;
  }

  getState() {
    return {
      configured: this.#durationSeconds !== null,
      durationSeconds: this.#durationSeconds,
      remainingSeconds: this.#remainingSeconds,
      expired: this.#remainingSeconds === 0,
    };
  }
}

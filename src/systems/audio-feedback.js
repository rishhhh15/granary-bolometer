const MASTER_GAIN = 0.12;
const NOTE_ATTACK_SECONDS = 0.012;

const AUDIO_CUES = Object.freeze({
  discovery: Object.freeze({
    frequencies: Object.freeze([740, 988]),
    duration: 0.11,
    spacing: 0.085,
    peak: 0.32,
    waveform: 'sine',
  }),
  chuteBalance: Object.freeze({
    frequencies: Object.freeze([523, 659]),
    duration: 0.13,
    spacing: 0.1,
    peak: 0.3,
    waveform: 'triangle',
  }),
  hopperRecovery: Object.freeze({
    frequencies: Object.freeze([392, 587]),
    duration: 0.12,
    spacing: 0.09,
    peak: 0.3,
    waveform: 'sine',
  }),
  levelComplete: Object.freeze({
    frequencies: Object.freeze([587, 740, 880]),
    duration: 0.15,
    spacing: 0.11,
    peak: 0.28,
    waveform: 'triangle',
  }),
  victory: Object.freeze({
    frequencies: Object.freeze([523, 659, 784, 1047]),
    duration: 0.16,
    spacing: 0.12,
    peak: 0.28,
    waveform: 'sine',
  }),
  gameOver: Object.freeze({
    frequencies: Object.freeze([440, 349, 262]),
    duration: 0.17,
    spacing: 0.13,
    peak: 0.25,
    waveform: 'triangle',
  }),
});

function getDefaultAudioContextFactory() {
  const AudioContextConstructor = globalThis.AudioContext
    ?? globalThis.webkitAudioContext;
  return typeof AudioContextConstructor === 'function'
    ? () => new AudioContextConstructor()
    : null;
}

/** Creates short synthesized cues only after a user gesture unlocks Web Audio. */
export class AudioFeedbackSystem {
  #audioContextFactory;
  #context = null;
  #masterGain = null;
  #muted = false;
  #disposed = false;

  constructor({ audioContextFactory = getDefaultAudioContextFactory() } = {}) {
    if (audioContextFactory !== null && typeof audioContextFactory !== 'function') {
      throw new TypeError('Audio context factory must be a function or null.');
    }
    this.#audioContextFactory = audioContextFactory;
  }

  async unlock() {
    if (this.#disposed) throw new Error('Audio feedback has been disposed.');
    if (this.#muted || !this.#audioContextFactory) return false;

    if (!this.#context) {
      const context = this.#audioContextFactory();
      if (!context || typeof context.createGain !== 'function'
        || typeof context.createOscillator !== 'function'
        || typeof context.resume !== 'function') {
        throw new TypeError('Audio context factory returned an invalid context.');
      }

      const masterGain = context.createGain();
      masterGain.gain.value = MASTER_GAIN;
      masterGain.connect(context.destination);
      this.#context = context;
      this.#masterGain = masterGain;
    }

    if (this.#context.state !== 'running') await this.#context.resume();
    return this.#context.state === 'running';
  }

  setMuted(muted) {
    if (typeof muted !== 'boolean') {
      throw new TypeError('Muted state must be a boolean.');
    }
    this.#muted = muted;
    if (this.#context && this.#masterGain) {
      this.#masterGain.gain.setTargetAtTime(
        muted ? 0 : MASTER_GAIN,
        this.#context.currentTime,
        0.02,
      );
    }
  }

  toggleMuted() {
    this.setMuted(!this.#muted);
    return this.#muted;
  }

  play(cueName) {
    if (!Object.prototype.hasOwnProperty.call(AUDIO_CUES, cueName)) {
      throw new RangeError(`Unknown audio cue: ${cueName}`);
    }
    const cue = AUDIO_CUES[cueName];
    if (this.#disposed || this.#muted || this.#context?.state !== 'running') {
      return false;
    }

    try {
      const startTime = this.#context.currentTime;
      for (const [index, frequency] of cue.frequencies.entries()) {
        const noteStart = startTime + index * cue.spacing;
        const oscillator = this.#context.createOscillator();
        const envelope = this.#context.createGain();
        oscillator.type = cue.waveform;
        oscillator.frequency.setValueAtTime(frequency, noteStart);
        envelope.gain.setValueAtTime(0.0001, noteStart);
        envelope.gain.exponentialRampToValueAtTime(
          cue.peak,
          noteStart + NOTE_ATTACK_SECONDS,
        );
        envelope.gain.exponentialRampToValueAtTime(
          0.0001,
          noteStart + cue.duration,
        );
        oscillator.connect(envelope);
        envelope.connect(this.#masterGain);
        oscillator.start(noteStart);
        oscillator.stop(noteStart + cue.duration);
      }
      return true;
    } catch (error) {
      console.warn(`Audio cue "${cueName}" could not be scheduled:`, error);
      return false;
    }
  }

  getState() {
    return {
      supported: this.#audioContextFactory !== null,
      muted: this.#muted,
      ready: this.#context?.state === 'running',
    };
  }

  dispose() {
    this.#disposed = true;
    const context = this.#context;
    this.#context = null;
    this.#masterGain = null;
    if (context && context.state !== 'closed' && typeof context.close === 'function') {
      return context.close();
    }
    return Promise.resolve();
  }
}

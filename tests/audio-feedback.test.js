import test from 'node:test';
import assert from 'node:assert/strict';

import { AudioFeedbackSystem } from '../src/systems/audio-feedback.js';

class FakeAudioParam {
  value = 0;
  scheduled = [];

  setValueAtTime(value, time) {
    this.scheduled.push({ type: 'set', value, time });
  }

  exponentialRampToValueAtTime(value, time) {
    this.scheduled.push({ type: 'ramp', value, time });
  }

  setTargetAtTime(value, time, constant) {
    this.scheduled.push({ type: 'target', value, time, constant });
  }
}

class FakeNode {
  connections = [];

  connect(node) {
    this.connections.push(node);
  }
}

class FakeGain extends FakeNode {
  gain = new FakeAudioParam();
}

class FakeOscillator extends FakeNode {
  frequency = new FakeAudioParam();
  type = '';
  starts = [];
  stops = [];

  start(time) {
    this.starts.push(time);
  }

  stop(time) {
    this.stops.push(time);
  }
}

class FakeAudioContext {
  state = 'suspended';
  currentTime = 2;
  destination = {};
  gainNodes = [];
  oscillators = [];
  resumeCount = 0;
  rejectResume = false;

  createGain() {
    const node = new FakeGain();
    this.gainNodes.push(node);
    return node;
  }

  createOscillator() {
    const node = new FakeOscillator();
    this.oscillators.push(node);
    return node;
  }

  async resume() {
    this.resumeCount += 1;
    if (this.rejectResume) throw new Error('Audio activation was rejected.');
    this.state = 'running';
  }

  async close() {
    this.state = 'closed';
  }
}

test('audio is lazy until unlocked and synthesizes original discovery cues', async () => {
  let contextCreations = 0;
  let context;
  const audio = new AudioFeedbackSystem({
    audioContextFactory: () => {
      contextCreations += 1;
      context = new FakeAudioContext();
      return context;
    },
  });

  assert.deepEqual(audio.getState(), { supported: true, muted: false, ready: false });
  assert.equal(audio.play('discovery'), false);
  assert.equal(contextCreations, 0);

  assert.equal(await audio.unlock(), true);
  assert.equal(contextCreations, 1);
  assert.equal(context.resumeCount, 1);
  assert.equal(audio.play('discovery'), true);
  assert.equal(context.oscillators.length, 2);
  assert.deepEqual(context.oscillators.map((oscillator) => (
    oscillator.frequency.scheduled[0].value
  )), [740, 988]);
  assert.ok(context.oscillators.every((oscillator) => oscillator.stops.length === 1));
  await audio.dispose();
});

test('mute suppresses cues and updates the master gain before unmuting', async () => {
  let context;
  const audio = new AudioFeedbackSystem({
    audioContextFactory: () => {
      context = new FakeAudioContext();
      return context;
    },
  });
  await audio.unlock();
  const [masterGain] = context.gainNodes;

  assert.equal(audio.toggleMuted(), true);
  assert.equal(masterGain.gain.scheduled.at(-1).value, 0);
  assert.equal(audio.play('victory'), false);
  assert.equal(context.oscillators.length, 0);

  assert.equal(audio.toggleMuted(), false);
  assert.equal(masterGain.gain.scheduled.at(-1).value, 0.12);
  for (const cue of [
    'discovery',
    'chuteBalance',
    'hopperRecovery',
    'levelComplete',
    'victory',
    'gameOver',
  ]) {
    assert.equal(audio.play(cue), true);
  }
  assert.ok(context.oscillators.length > 10);
  await audio.dispose();
});

test('unsupported audio and invalid mute/cue inputs are handled explicitly', async () => {
  const audio = new AudioFeedbackSystem({ audioContextFactory: null });

  assert.deepEqual(audio.getState(), { supported: false, muted: false, ready: false });
  assert.equal(await audio.unlock(), false);
  assert.equal(audio.play('discovery'), false);
  assert.throws(() => audio.setMuted('yes'), /Muted state must be a boolean/);
  assert.throws(() => audio.play('unknown'), /Unknown audio cue/);
  assert.throws(() => audio.play('toString'), /Unknown audio cue/);
  await audio.dispose();
});

test('audio unlock exposes autoplay rejection and can retry on a later gesture', async () => {
  let context;
  const audio = new AudioFeedbackSystem({
    audioContextFactory: () => {
      context = new FakeAudioContext();
      context.rejectResume = true;
      return context;
    },
  });

  await assert.rejects(audio.unlock(), /Audio activation was rejected/);
  assert.equal(audio.getState().ready, false);
  context.rejectResume = false;
  assert.equal(await audio.unlock(), true);
  assert.equal(context.resumeCount, 2);
  await audio.dispose();
});

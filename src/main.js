import { GAME_STATE, GameStateManager } from './game.js';
import { InputController } from './input.js';
import { CanvasRenderer, WORLD_HEIGHT, WORLD_WIDTH } from './renderer.js';
import { Player } from './systems/player.js';

const MAX_DELTA_SECONDS = 0.05;

function initializeGame() {
  const canvas = document.querySelector('#game-canvas');
  if (!canvas) throw new Error('Required game canvas #game-canvas was not found.');

  const renderer = new CanvasRenderer(canvas, { debugGrid: false });
  const input = new InputController(canvas);
  const states = new GameStateManager();
  const player = new Player();
  let animationFrame = 0;
  let previousTime = null;
  let autoPaused = false;
  let running = true;

  function renderCurrentState() {
    const actors = states.state === GAME_STATE.PLAYING ? [player] : [];
    renderer.render(states.state, { actors });
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.resize(rect.width * pixelRatio, rect.height * pixelRatio);
    renderCurrentState();
  }

  function update(deltaSeconds) {
    const controls = input.getState();
    if (states.state === GAME_STATE.MENU && controls.actions.activate) {
      states.setState(GAME_STATE.PLAYING);
    }
    if (states.state === GAME_STATE.PLAYING) player.update(deltaSeconds, controls.movement);
  }

  function frame(timestamp) {
    if (!running || document.hidden) return;

    const deltaSeconds = previousTime === null
      ? 0
      : Math.min((timestamp - previousTime) / 1000, MAX_DELTA_SECONDS);
    previousTime = timestamp;

    update(deltaSeconds);
    renderCurrentState();
    animationFrame = window.requestAnimationFrame(frame);
  }

  function startLoop() {
    if (animationFrame || !running || document.hidden) return;
    previousTime = null;
    animationFrame = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    previousTime = null;
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      autoPaused = states.state === GAME_STATE.PLAYING;
      if (autoPaused) states.setState(GAME_STATE.PAUSED);
      stopLoop();
      return;
    }

    if (autoPaused) {
      states.setState(GAME_STATE.PLAYING);
      autoPaused = false;
    }
    startLoop();
  }

  const observer = typeof ResizeObserver === 'function'
    ? new ResizeObserver(resizeCanvas)
    : null;
  observer?.observe(canvas);
  window.addEventListener('resize', resizeCanvas, { passive: true });
  document.addEventListener('visibilitychange', handleVisibilityChange);
  states.subscribe(renderCurrentState);

  resizeCanvas();
  startLoop();

  // A small internal hook lets development checks switch states and disable the grid.
  // It does not add player-facing controls or start gameplay systems.
  window.granaryEngine = Object.freeze({
    get state() { return states.state; },
    get coordinateSystem() { return Object.freeze({ width: WORLD_WIDTH, height: WORLD_HEIGHT }); },
    getInputState() { return input.getState(); },
    getPlayerPosition() { return player.getPosition(); },
    setState(nextState) { return states.setState(nextState); },
    setDebugGrid(enabled) {
      renderer.debugGrid = Boolean(enabled);
      renderCurrentState();
    },
    destroy() {
      running = false;
      stopLoop();
      observer?.disconnect();
      input.destroy();
      window.removeEventListener('resize', resizeCanvas);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      delete window.granaryEngine;
    },
  });
}

try {
  initializeGame();
} catch (error) {
  console.error('Granary Bolometer failed to initialize:', error);
  const canvas = document.querySelector('#game-canvas');
  if (canvas) {
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = '#101311';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#e9a744';
      context.font = '16px monospace';
      context.fillText('CANVAS INITIALIZATION FAILED', 24, 40);
    }
  }
}

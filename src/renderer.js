import { renderEnvironment } from './environment.js';

export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 600;

const COLORS = Object.freeze({
  grid: 'rgba(108, 212, 206, 0.14)',
  gridMajor: 'rgba(108, 212, 206, 0.24)',
  text: '#8eaa99',
});

/** Coordinates environment rendering and the optional development overlay. */
export class CanvasRenderer {
  constructor(canvas, { debugGrid = true } = {}) {
    if (!(canvas instanceof HTMLCanvasElement)) {
      throw new TypeError('CanvasRenderer requires an HTMLCanvasElement.');
    }

    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('The browser could not create a 2D canvas context.');

    this.canvas = canvas;
    this.context = context;
    this.debugGrid = debugGrid;
  }

  resize(pixelWidth, pixelHeight) {
    const width = Math.max(1, Math.round(pixelWidth));
    const height = Math.max(1, Math.round(pixelHeight));

    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;

    this.context.setTransform(width / WORLD_WIDTH, 0, 0, height / WORLD_HEIGHT, 0, 0);
  }

  render(_state, {
    actors = [],
    activeStation = null,
    stations = [],
    hoppers = [],
    environmentLayout = 'training',
  } = {}) {
    const ctx = this.context;
    ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    renderEnvironment(ctx, {
      activeStation,
      stations,
      hoppers,
      layout: environmentLayout,
    });
    for (const actor of actors) actor.draw(ctx);
    this.#drawDebugGrid(ctx);
    if (this.debugGrid) this.#drawCoordinates(ctx);
  }

  #drawDebugGrid(ctx) {
    if (!this.debugGrid) return;

    ctx.save();
    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD_WIDTH; x += 48) {
      const major = x % 192 === 0;
      ctx.strokeStyle = major ? COLORS.gridMajor : COLORS.grid;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, WORLD_HEIGHT);
      ctx.stroke();
      if (major && x < WORLD_WIDTH) this.#drawGridLabel(ctx, `${x}`, x + 5, 13);
    }

    for (let y = 0; y <= WORLD_HEIGHT; y += 48) {
      const major = y % 192 === 0;
      ctx.strokeStyle = major ? COLORS.gridMajor : COLORS.grid;
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(WORLD_WIDTH, y + 0.5);
      ctx.stroke();
      if (major && y < WORLD_HEIGHT) this.#drawGridLabel(ctx, `${y}`, 5, y + 12);
    }
    ctx.restore();
  }

  #drawGridLabel(ctx, label, x, y) {
    ctx.fillStyle = 'rgba(147, 190, 171, 0.62)';
    ctx.font = '9px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y);
  }

  #drawCoordinates(ctx) {
    ctx.fillStyle = COLORS.text;
    ctx.globalAlpha = 0.68;
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('WORLD 960 × 600', WORLD_WIDTH - 14, WORLD_HEIGHT - 13);
    ctx.globalAlpha = 1;
  }
}

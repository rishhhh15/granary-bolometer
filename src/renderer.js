export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 600;

const COLORS = Object.freeze({
  background: '#101612',
  wall: '#18211a',
  wallLight: '#263127',
  wallDark: '#121915',
  edge: '#475347',
  grain: '#a1783b',
  grid: 'rgba(108, 212, 206, 0.14)',
  gridMajor: 'rgba(108, 212, 206, 0.24)',
  text: '#8eaa99',
});

/** Draws the static chamber scene and development coordinate overlay. */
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

  render(_state) {
    const ctx = this.context;
    ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.#drawBackground(ctx);
    this.#drawArchitecture(ctx);
    this.#drawDebugGrid(ctx);
    this.#drawCoordinates(ctx);
  }

  #drawBackground(ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    gradient.addColorStop(0, '#151d18');
    gradient.addColorStop(0.68, COLORS.background);
    gradient.addColorStop(1, '#0d120f');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    const ambient = ctx.createRadialGradient(480, 305, 40, 480, 305, 440);
    ambient.addColorStop(0, 'rgba(102, 126, 86, 0.12)');
    ambient.addColorStop(1, 'rgba(102, 126, 86, 0)');
    ctx.fillStyle = ambient;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }

  #drawArchitecture(ctx) {
    // Layered, inactive elevator terraces establish the room without implying gameplay.
    ctx.fillStyle = COLORS.wallDark;
    ctx.fillRect(0, 426, WORLD_WIDTH, 174);

    this.#drawTerrace(ctx, 0, 298, 188, 302);
    this.#drawTerrace(ctx, 772, 270, 188, 330);
    this.#drawTerrace(ctx, 126, 370, 115, 230);
    this.#drawTerrace(ctx, 719, 352, 115, 248);

    ctx.beginPath();
    ctx.moveTo(294, 600);
    ctx.lineTo(320, 178);
    ctx.quadraticCurveTo(480, 112, 640, 178);
    ctx.lineTo(666, 600);
    ctx.closePath();
    ctx.fillStyle = COLORS.wall;
    ctx.fill();
    ctx.strokeStyle = COLORS.edge;
    ctx.globalAlpha = 0.46;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Quiet structural seams reinforce the terraced silo form.
    ctx.strokeStyle = 'rgba(127, 147, 119, 0.13)';
    ctx.lineWidth = 1;
    for (const y of [236, 310, 390, 478, 548]) {
      ctx.beginPath();
      ctx.moveTo(330 + (y - 236) * 0.02, y);
      ctx.lineTo(630 - (y - 236) * 0.02, y);
      ctx.stroke();
    }

    ctx.fillStyle = '#1b211b';
    ctx.fillRect(0, 566, WORLD_WIDTH, 34);
    ctx.fillStyle = COLORS.grain;
    ctx.globalAlpha = 0.34;
    ctx.fillRect(0, 566, WORLD_WIDTH, 2);
    ctx.globalAlpha = 1;
  }

  #drawTerrace(ctx, x, y, width, height) {
    ctx.fillStyle = COLORS.wallDark;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = COLORS.wallLight;
    ctx.fillRect(x, y, width, 3);
    ctx.strokeStyle = 'rgba(113, 132, 108, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);

    ctx.fillStyle = 'rgba(126, 145, 117, 0.08)';
    for (let bandY = y + 24; bandY < y + height; bandY += 52) {
      ctx.fillRect(x + 10, bandY, width - 20, 1);
    }

    ctx.fillStyle = '#202a21';
    ctx.fillRect(x + 12, y + 14, width - 24, 5);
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

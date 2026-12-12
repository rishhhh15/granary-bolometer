export const PLAYER_BOUNDS = Object.freeze({
  left: 272,
  right: 688,
  top: 202,
  bottom: 526,
});

const PLAYER_SPEED = 188;
const INPUT_RESPONSE = 15;
const HALF_WIDTH = 17;
const HALF_HEIGHT = 49;
const DEFAULT_SPAWN = Object.freeze({ x: 440, y: 508 });

function clampStationCoordinate(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** Operator movement and drawing, expressed in the Canvas logical coordinate space. */
export class Player {
  constructor({ spawn = DEFAULT_SPAWN } = {}) {
    this.spawn = this.#validateSpawn(spawn);
    this.x = this.spawn.x;
    this.y = this.spawn.y;
    this.velocityX = 0;
    this.velocityY = 0;
    this.facing = 1;
  }

  #validateSpawn(spawn) {
    if (!spawn || !Number.isFinite(spawn.x) || !Number.isFinite(spawn.y)
      || spawn.x < PLAYER_BOUNDS.left + HALF_WIDTH
      || spawn.x > PLAYER_BOUNDS.right - HALF_WIDTH
      || spawn.y < PLAYER_BOUNDS.top + HALF_HEIGHT
      || spawn.y > PLAYER_BOUNDS.bottom - 2) {
      throw new RangeError('Player spawn must be within the playable movement bounds.');
    }
    return Object.freeze({ x: spawn.x, y: spawn.y });
  }

  update(deltaSeconds, movement) {
    const delta = Math.max(0, Math.min(deltaSeconds, 0.05));
    let directionX = Math.max(-1, Math.min(1, movement?.x ?? 0));
    let directionY = Math.max(-1, Math.min(1, movement?.y ?? 0));
    const directionLength = Math.hypot(directionX, directionY);
    if (directionLength > 1) {
      directionX /= directionLength;
      directionY /= directionLength;
    }

    const targetVelocityX = directionX * PLAYER_SPEED;
    const targetVelocityY = directionY * PLAYER_SPEED;
    const response = 1 - Math.exp(-INPUT_RESPONSE * delta);
    this.velocityX += (targetVelocityX - this.velocityX) * response;
    this.velocityY += (targetVelocityY - this.velocityY) * response;

    if (Math.abs(directionX) > 0.01) this.facing = Math.sign(directionX);
    this.x += this.velocityX * delta;
    this.y += this.velocityY * delta;

    const minX = PLAYER_BOUNDS.left + HALF_WIDTH;
    const maxX = PLAYER_BOUNDS.right - HALF_WIDTH;
    const minY = PLAYER_BOUNDS.top + HALF_HEIGHT;
    const maxY = PLAYER_BOUNDS.bottom - 2;

    if (this.x < minX) { this.x = minX; this.velocityX = 0; }
    if (this.x > maxX) { this.x = maxX; this.velocityX = 0; }
    if (this.y < minY) { this.y = minY; this.velocityY = 0; }
    if (this.y > maxY) { this.y = maxY; this.velocityY = 0; }
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(Math.round(this.x), Math.round(this.y));
    ctx.scale(this.facing, 1);

    // Soft contact shadow keeps the small operator grounded against the industrial scene.
    const shadow = ctx.createRadialGradient(0, -1, 1, 0, -1, 17);
    shadow.addColorStop(0, 'rgba(0, 0, 0, 0.64)');
    shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(0, -1, 17, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boots and trousers.
    ctx.fillStyle = '#111713';
    ctx.beginPath();
    ctx.roundRect(-8, -9, 7, 8, 2);
    ctx.roundRect(1, -9, 7, 8, 2);
    ctx.fill();
    ctx.fillStyle = '#485348';
    ctx.beginPath();
    ctx.roundRect(-7, -20, 6, 12, 2);
    ctx.roundRect(1, -20, 6, 12, 2);
    ctx.fill();
    ctx.fillStyle = '#899280';
    ctx.fillRect(-7, -10, 6, 1);
    ctx.fillRect(1, -10, 6, 1);

    // Tool harness and amber utility pack.
    ctx.fillStyle = '#1b241e';
    ctx.beginPath();
    ctx.roundRect(5, -34, 10, 18, 3);
    ctx.fill();
    ctx.strokeStyle = '#647062';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#a87635';
    ctx.fillRect(10, -30, 4, 7);
    ctx.fillStyle = '#ffc56a';
    ctx.fillRect(11, -28, 2, 3);

    // Work jacket silhouette with reflective seams and arm articulation.
    ctx.fillStyle = '#28342b';
    ctx.beginPath();
    ctx.roundRect(-9, -35, 18, 19, 5);
    ctx.fill();
    ctx.strokeStyle = '#7d8977';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#d5a14e';
    ctx.fillRect(-8, -25, 16, 2);
    ctx.fillStyle = '#121813';
    ctx.fillRect(-1, -34, 2, 17);
    ctx.fillStyle = '#697665';
    ctx.beginPath();
    ctx.roundRect(-13, -33, 5, 14, 2);
    ctx.roundRect(8, -33, 5, 14, 2);
    ctx.fill();
    ctx.fillStyle = '#d4a24d';
    ctx.fillRect(-13, -25, 5, 2);
    ctx.fillRect(8, -25, 5, 2);

    // Head, ear protection and safety helmet.
    ctx.fillStyle = '#b27c52';
    ctx.beginPath();
    ctx.ellipse(0, -40, 5.5, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#28312a';
    ctx.beginPath();
    ctx.ellipse(0, -44, 7, 4.4, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(7, -42);
    ctx.quadraticCurveTo(0, -39, -7, -42);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e5ad50';
    ctx.fillRect(-6, -43, 12, 2);
    ctx.fillStyle = '#81d8d0';
    ctx.fillRect(-6, -41, 2, 2);

    ctx.restore();
  }

  getPosition() {
    return { x: this.x, y: this.y };
  }

  reset() {
    this.x = this.spawn.x;
    this.y = this.spawn.y;
    this.velocityX = 0;
    this.velocityY = 0;
    this.facing = 1;
  }

  deployToStation(station) {
    if (!station) throw new TypeError('A sensor station is required.');
    this.x = clampStationCoordinate(station.x, PLAYER_BOUNDS.left, PLAYER_BOUNDS.right);
    this.y = clampStationCoordinate(station.y, PLAYER_BOUNDS.top, PLAYER_BOUNDS.bottom);
    this.velocityX = 0;
    this.velocityY = 0;
    this.facing = Math.cos(station.facingAngle) >= 0 ? 1 : -1;
  }

  getSensorOrigin() {
    return { x: this.x + this.facing * 13, y: this.y - 29 };
  }
}

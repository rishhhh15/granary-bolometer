import { WORLD_HEIGHT, WORLD_WIDTH } from '../renderer.js';

export const TRAINING_HEAT_SOURCES = Object.freeze([
  Object.freeze({ id: 'heat-01', label: 'THERMAL POCKET 01', x: 316, y: 253, radius: 12 }),
  Object.freeze({ id: 'heat-02', label: 'THERMAL POCKET 02', x: 648, y: 249, radius: 12 }),
]);

const DEFAULT_RANGE = 440;
const CONE_HALF_ANGLE = 4 * Math.PI / 180;
const KEYBOARD_TURN_RATE = 3.6;
const MOUSE_TURN_RATE = 8.5;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function shortestAngleDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function validateHeatSources(sources) {
  if (!Array.isArray(sources)) throw new TypeError('Heat sources must be provided as an array.');
  const ids = new Set();
  return sources.map((source) => {
    if (!source || typeof source.id !== 'string' || !source.id || ids.has(source.id)) {
      throw new TypeError('Each heat source requires a unique, non-empty id.');
    }
    if (!Number.isFinite(source.x) || !Number.isFinite(source.y)
      || source.x < 0 || source.x > WORLD_WIDTH || source.y < 0 || source.y > WORLD_HEIGHT) {
      throw new RangeError(`Heat source ${source.id} must be inside the logical Canvas bounds.`);
    }
    ids.add(source.id);
    return {
      id: source.id,
      label: source.label ?? source.id.toUpperCase(),
      x: source.x,
      y: source.y,
      radius: Math.max(1, source.radius ?? 10),
      detected: false,
    };
  });
}

/** A reusable aimable bolometer with persistent discovery of configured heat sources. */
export class BolometerSystem {
  #sources;
  #origin = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT * 0.75 };
  #pointer = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, inside: false };
  #aimSource = 'mouse';
  #currentLocks = [];

  constructor({ heatSources = TRAINING_HEAT_SOURCES, range = DEFAULT_RANGE } = {}) {
    if (!Number.isFinite(range) || range <= 0) throw new RangeError('Sensor range must be positive.');
    this.#sources = validateHeatSources(heatSources);
    this.range = range;
    this.angle = -Math.PI / 2;
  }

  update(deltaSeconds, input, origin) {
    const delta = clamp(Number.isFinite(deltaSeconds) ? deltaSeconds : 0, 0, 0.05);
    if (origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)) {
      this.#origin.x = clamp(origin.x, 0, WORLD_WIDTH);
      this.#origin.y = clamp(origin.y, 0, WORLD_HEIGHT);
    }

    this.#aimSource = input?.aim?.source === 'keyboard' ? 'keyboard' : 'mouse';
    this.#pointer = {
      x: clamp(input?.pointer?.x ?? this.#pointer.x, 0, WORLD_WIDTH),
      y: clamp(input?.pointer?.y ?? this.#pointer.y, 0, WORLD_HEIGHT),
      inside: Boolean(input?.pointer?.inside),
    };

    let targetAngle = null;
    let turnRate = MOUSE_TURN_RATE;
    if (this.#aimSource === 'keyboard') {
      const aimX = clamp(input?.aim?.x ?? 0, -1, 1);
      const aimY = clamp(input?.aim?.y ?? 0, -1, 1);
      if (aimX || aimY) {
        targetAngle = Math.atan2(aimY, aimX);
        turnRate = KEYBOARD_TURN_RATE;
      }
    } else if (this.#pointer.inside) {
      const dx = this.#pointer.x - this.#origin.x;
      const dy = this.#pointer.y - this.#origin.y;
      if (Math.hypot(dx, dy) > 1) targetAngle = Math.atan2(dy, dx);
    }

    if (targetAngle !== null) {
      const deltaAngle = shortestAngleDelta(this.angle, targetAngle);
      this.angle += clamp(deltaAngle, -turnRate * delta, turnRate * delta);
      this.angle = Math.atan2(Math.sin(this.angle), Math.cos(this.angle));
    }

    this.#currentLocks = [];
    const directionX = Math.cos(this.angle);
    const directionY = Math.sin(this.angle);
    const coneWidth = Math.tan(CONE_HALF_ANGLE);
    for (const source of this.#sources) {
      const dx = source.x - this.#origin.x;
      const dy = source.y - this.#origin.y;
      const alongBeam = dx * directionX + dy * directionY;
      const acrossBeam = Math.abs(-dx * directionY + dy * directionX);
      const withinBeam = alongBeam > 0
        && alongBeam <= this.range
        && acrossBeam <= source.radius + alongBeam * coneWidth;

      if (withinBeam) {
        source.detected = true;
        this.#currentLocks.push(source.id);
      }
    }
  }

  getFeedback() {
    if (this.#currentLocks.length) {
      const labels = this.#sources
        .filter((source) => this.#currentLocks.includes(source.id))
        .map((source) => source.label);
      return `THERMAL LOCK · ${labels.join(' / ')}`;
    }
    const discovered = this.#sources.filter((source) => source.detected).length;
    if (discovered) return `${discovered}/${this.#sources.length} SOURCES MAPPED · SWEEP FOR MORE`;
    return 'SCANNING · ALIGN BEAM WITH A HEAT SOURCE';
  }

  reset(origin = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT * 0.75 }) {
    this.#origin.x = clamp(origin.x, 0, WORLD_WIDTH);
    this.#origin.y = clamp(origin.y, 0, WORLD_HEIGHT);
    this.angle = -Math.PI / 2;
    this.#currentLocks = [];
    this.#aimSource = 'mouse';
    for (const source of this.#sources) source.detected = false;
  }

  getState() {
    const detectedSources = this.#sources
      .filter((source) => source.detected)
      .map(({ id, label, x, y }) => ({ id, label, x, y }));
    const endpoint = this.getRayEndpoint();
    return {
      origin: { ...this.#origin },
      endpoint,
      angle: this.angle,
      aimSource: this.#aimSource,
      range: this.range,
      detectedCount: detectedSources.length,
      totalSources: this.#sources.length,
      progress: this.#sources.length ? detectedSources.length / this.#sources.length : 0,
      lockedSourceIds: [...this.#currentLocks],
      detectedSources,
      feedback: this.getFeedback(),
    };
  }

  getRayEndpoint() {
    const directionX = Math.cos(this.angle);
    const directionY = Math.sin(this.angle);
    let distance = this.range;
    if (directionX > 0) distance = Math.min(distance, (WORLD_WIDTH - this.#origin.x) / directionX);
    else if (directionX < 0) distance = Math.min(distance, -this.#origin.x / directionX);
    if (directionY > 0) distance = Math.min(distance, (WORLD_HEIGHT - this.#origin.y) / directionY);
    else if (directionY < 0) distance = Math.min(distance, -this.#origin.y / directionY);
    distance = Math.max(0, distance);
    return {
      x: clamp(this.#origin.x + directionX * distance, 0, WORLD_WIDTH),
      y: clamp(this.#origin.y + directionY * distance, 0, WORLD_HEIGHT),
    };
  }

  draw(ctx) {
    const { x: originX, y: originY } = this.#origin;
    const endpoint = this.getRayEndpoint();
    const locked = this.#currentLocks.length > 0;
    const beamColor = locked ? '108, 212, 206' : '233, 167, 68';
    const directionX = Math.cos(this.angle);
    const directionY = Math.sin(this.angle);
    const endDistance = Math.hypot(endpoint.x - originX, endpoint.y - originY);
    const coneLeft = this.#conePoint(this.angle - CONE_HALF_ANGLE, endDistance);
    const coneRight = this.#conePoint(this.angle + CONE_HALF_ANGLE, endDistance);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(coneLeft.x, coneLeft.y);
    ctx.lineTo(coneRight.x, coneRight.y);
    ctx.closePath();
    const coneGradient = ctx.createLinearGradient(originX, originY, endpoint.x, endpoint.y);
    coneGradient.addColorStop(0, `rgba(${beamColor}, 0.12)`);
    coneGradient.addColorStop(1, `rgba(${beamColor}, 0.025)`);
    ctx.fillStyle = coneGradient;
    ctx.fill();

    ctx.strokeStyle = `rgba(${beamColor}, 0.76)`;
    ctx.lineWidth = locked ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(endpoint.x, endpoint.y);
    ctx.stroke();

    for (const source of this.#sources) {
      if (source.detected) this.#drawDetectedSource(ctx, source, locked && this.#currentLocks.includes(source.id));
    }

    this.#drawAimIndicator(ctx, beamColor);
    this.#drawSensorHardware(ctx, directionX, directionY);
    ctx.restore();
  }

  #conePoint(angle, distance) {
    return {
      x: clamp(this.#origin.x + Math.cos(angle) * distance, 0, WORLD_WIDTH),
      y: clamp(this.#origin.y + Math.sin(angle) * distance, 0, WORLD_HEIGHT),
    };
  }

  #drawDetectedSource(ctx, source, locked) {
    const color = locked ? '#8af0e7' : '#e8ad54';
    const glow = ctx.createRadialGradient(source.x, source.y, 2, source.x, source.y, 30);
    glow.addColorStop(0, locked ? 'rgba(108, 212, 206, 0.4)' : 'rgba(233, 167, 68, 0.24)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(source.x - 30, source.y - 30, 60, 60);

    ctx.strokeStyle = color;
    ctx.lineWidth = locked ? 2 : 1.4;
    ctx.beginPath();
    ctx.arc(source.x, source.y, source.radius + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(source.x - 7, source.y);
    ctx.lineTo(source.x + 7, source.y);
    ctx.moveTo(source.x, source.y - 7);
    ctx.lineTo(source.x, source.y + 7);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = '9px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(source.label, source.x + 16, source.y - 10);
  }

  #drawAimIndicator(ctx, beamColor) {
    const point = this.#aimSource === 'mouse' && this.#pointer.inside
      ? this.#pointer
      : this.getRayEndpoint();
    const color = this.#currentLocks.length ? '#8af0e7' : `rgba(${beamColor}, 0.9)`;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 9, 0.15, Math.PI * 0.85);
    ctx.moveTo(point.x + Math.cos(Math.PI * 1.15) * 9, point.y + Math.sin(Math.PI * 1.15) * 9);
    ctx.arc(point.x, point.y, 9, Math.PI * 1.15, Math.PI * 1.85);
    ctx.moveTo(point.x - 14, point.y);
    ctx.lineTo(point.x - 5, point.y);
    ctx.moveTo(point.x + 5, point.y);
    ctx.lineTo(point.x + 14, point.y);
    ctx.moveTo(point.x, point.y - 14);
    ctx.lineTo(point.x, point.y - 5);
    ctx.moveTo(point.x, point.y + 5);
    ctx.lineTo(point.x, point.y + 14);
    ctx.stroke();
  }

  #drawSensorHardware(ctx, directionX, directionY) {
    const { x, y } = this.#origin;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.angle);
    ctx.fillStyle = '#111813';
    ctx.beginPath();
    ctx.roundRect(-7, -8, 31, 16, 4);
    ctx.fill();
    ctx.strokeStyle = '#9ca896';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#39473c';
    ctx.fillRect(-4, -5, 13, 10);
    ctx.fillStyle = this.#currentLocks.length ? '#78e1d8' : '#edb451';
    ctx.fillRect(11, -3, 11, 6);
    ctx.fillStyle = '#d8e1d1';
    ctx.fillRect(19, -2, 3, 4);
    ctx.restore();

    // The emitter's highlight makes the aim direction readable at a glance.
    ctx.fillStyle = this.#currentLocks.length ? '#8af0e7' : '#ffc568';
    ctx.beginPath();
    ctx.arc(x + directionX * 20, y + directionY * 20, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

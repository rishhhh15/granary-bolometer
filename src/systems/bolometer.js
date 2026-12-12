import { WORLD_HEIGHT, WORLD_WIDTH } from '../renderer.js';
import {
  evaluateMappingObjective,
  validateMappingObjective,
} from './mapping-objective.js';

export const TRAINING_HEAT_SOURCES = Object.freeze([
  Object.freeze({ id: 'heat-01', label: 'THERMAL POCKET 01', x: 316, y: 253, radius: 12 }),
  Object.freeze({ id: 'heat-02', label: 'THERMAL POCKET 02', x: 648, y: 249, radius: 12 }),
]);

const DEFAULT_RANGE = 440;
const MAP_DWELL_SECONDS = 0.32;
const KEYBOARD_TURN_RATE = 3.6;
const MOUSE_TURN_RATE = 8.5;

export const DEFAULT_SENSOR_CALIBRATION = Object.freeze({
  range: DEFAULT_RANGE,
  coneHalfAngleDegrees: 4,
  mapDwellSeconds: MAP_DWELL_SECONDS,
  keyboardTurnRate: KEYBOARD_TURN_RATE,
  mouseTurnRate: MOUSE_TURN_RATE,
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function shortestAngleDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function getWorldUnitsPerCssPixel(ctx) {
  const width = ctx.canvas?.getBoundingClientRect?.()?.width;
  return Number.isFinite(width) && width > 0
    ? WORLD_WIDTH / width
    : 1;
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
    const radius = source.radius ?? 10;
    if (!Number.isFinite(radius) || radius <= 0) {
      throw new RangeError(`Heat source ${source.id} requires a positive finite radius.`);
    }
    ids.add(source.id);
    return {
      id: source.id,
      label: source.label ?? source.id.toUpperCase(),
      x: source.x,
      y: source.y,
      radius: Math.max(1, radius),
      detected: false,
    };
  });
}

export function validateSensorCalibration(calibration = {}) {
  const merged = {
    range: calibration.range ?? DEFAULT_SENSOR_CALIBRATION.range,
    coneHalfAngleDegrees: calibration.coneHalfAngleDegrees
      ?? DEFAULT_SENSOR_CALIBRATION.coneHalfAngleDegrees,
    mapDwellSeconds: calibration.mapDwellSeconds
      ?? DEFAULT_SENSOR_CALIBRATION.mapDwellSeconds,
    keyboardTurnRate: calibration.keyboardTurnRate
      ?? DEFAULT_SENSOR_CALIBRATION.keyboardTurnRate,
    mouseTurnRate: calibration.mouseTurnRate
      ?? DEFAULT_SENSOR_CALIBRATION.mouseTurnRate,
  };
  if (!Number.isFinite(merged.range) || merged.range <= 0) {
    throw new RangeError('Sensor range must be positive.');
  }
  if (!Number.isFinite(merged.coneHalfAngleDegrees)
    || merged.coneHalfAngleDegrees <= 0 || merged.coneHalfAngleDegrees >= 90) {
    throw new RangeError('Sensor cone half-angle must be between 0 and 90 degrees.');
  }
  if (!Number.isFinite(merged.mapDwellSeconds) || merged.mapDwellSeconds <= 0) {
    throw new RangeError('Sensor map dwell time must be positive.');
  }
  if (!Number.isFinite(merged.keyboardTurnRate) || merged.keyboardTurnRate <= 0
    || !Number.isFinite(merged.mouseTurnRate) || merged.mouseTurnRate <= 0) {
    throw new RangeError('Sensor turn rates must be positive.');
  }
  return Object.freeze(merged);
}

export function validateSensorStations(stations) {
  if (!Array.isArray(stations)) {
    throw new TypeError('Sensor stations must be provided as an array.');
  }
  const ids = new Set();
  return stations.map((station) => {
    if (!station || typeof station.id !== 'string' || !station.id || ids.has(station.id)) {
      throw new TypeError('Each sensor station requires a unique, non-empty id.');
    }
    if (!Number.isFinite(station.x) || !Number.isFinite(station.y)
      || station.x < 0 || station.x > WORLD_WIDTH
      || station.y < 0 || station.y > WORLD_HEIGHT) {
      throw new RangeError(`Sensor station ${station.id} must be inside the logical Canvas bounds.`);
    }
    const sensorOrigin = station.sensorOrigin ?? { x: station.x, y: station.y };
    if (!Number.isFinite(sensorOrigin.x) || !Number.isFinite(sensorOrigin.y)
      || sensorOrigin.x < 0 || sensorOrigin.x > WORLD_WIDTH
      || sensorOrigin.y < 0 || sensorOrigin.y > WORLD_HEIGHT) {
      throw new RangeError(`Sensor station ${station.id} requires a valid sensor origin.`);
    }
    if (!Number.isFinite(station.facingAngle)) {
      throw new RangeError(`Sensor station ${station.id} requires a finite facing angle.`);
    }
    const interactionRadius = station.interactionRadius ?? 64;
    if (!Number.isFinite(interactionRadius) || interactionRadius <= 0) {
      throw new RangeError(`Sensor station ${station.id} requires a positive interaction radius.`);
    }
    ids.add(station.id);
    return Object.freeze({
      id: station.id,
      label: station.label ?? station.id.toUpperCase(),
      x: station.x,
      y: station.y,
      sensorOrigin: Object.freeze({ x: sensorOrigin.x, y: sensorOrigin.y }),
      facingAngle: station.facingAngle,
      interactionRadius,
      calibration: validateSensorCalibration(station.calibration),
    });
  });
}

/** A reusable aimable bolometer with persistent discovery of configured heat sources. */
export class BolometerSystem {
  #sources;
  #stations = [];
  #activeStationId = null;
  #origin = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT * 0.75 };
  #pointer = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, inside: false };
  #aimSource = 'mouse';
  #currentLocks = [];
  #scanProgress = new Map();
  #mappedNotice = [];
  #mappedNoticeSeconds = 0;
  #elapsedSeconds = 0;
  #reducedMotion;

  constructor({
    heatSources = TRAINING_HEAT_SOURCES,
    range,
    sensorStations = [],
    defaultStationId = null,
    mappingObjective = null,
    reducedMotion = false,
  } = {}) {
    if (typeof reducedMotion !== 'boolean') {
      throw new TypeError('Reduced-motion preference must be a boolean.');
    }
    this.#reducedMotion = reducedMotion;
    this.#sources = validateHeatSources(heatSources);
    this.mappingObjective = validateMappingObjective(
      mappingObjective ?? {
        id: 'map-all-sources',
        type: 'map-all',
        title: 'HEAT MAPPING',
        description: 'Map every hidden heat source',
        targetSourceIds: heatSources.map((source) => source.id),
      },
      this.#sources,
    );
    this.#stations = validateSensorStations(sensorStations);
    const legacyCalibration = validateSensorCalibration(
      range === undefined ? DEFAULT_SENSOR_CALIBRATION : { range },
    );
    const defaultStation = defaultStationId
      ? this.#stations.find((station) => station.id === defaultStationId)
      : this.#stations[0];
    if (defaultStationId && !defaultStation) {
      throw new RangeError(`Unknown default sensor station: ${defaultStationId}`);
    }
    this.calibration = defaultStation?.calibration ?? legacyCalibration;
    this.range = this.calibration.range;
    this.#activeStationId = defaultStation?.id ?? null;
    this.angle = defaultStation?.facingAngle ?? -Math.PI / 2;
    if (defaultStation) {
      this.#origin = { ...defaultStation.sensorOrigin };
    }
  }

  update(deltaSeconds, input, origin) {
    const delta = clamp(Number.isFinite(deltaSeconds) ? deltaSeconds : 0, 0, 0.05);
    this.#elapsedSeconds += delta;
    this.#mappedNoticeSeconds = Math.max(0, this.#mappedNoticeSeconds - delta);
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
    let turnRate = this.calibration.mouseTurnRate;
    if (this.#aimSource === 'keyboard') {
      const aimX = clamp(input?.aim?.x ?? 0, -1, 1);
      const aimY = clamp(input?.aim?.y ?? 0, -1, 1);
      if (aimX || aimY) {
        targetAngle = Math.atan2(aimY, aimX);
        turnRate = this.calibration.keyboardTurnRate;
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

    const locks = [];
    const newlyMapped = [];
    const directionX = Math.cos(this.angle);
    const directionY = Math.sin(this.angle);
    const coneWidth = Math.tan(this.calibration.coneHalfAngleDegrees * Math.PI / 180);
    for (const source of this.#sources) {
      const dx = source.x - this.#origin.x;
      const dy = source.y - this.#origin.y;
      const alongBeam = dx * directionX + dy * directionY;
      const acrossBeam = Math.abs(-dx * directionY + dy * directionX);
      const distance = Math.hypot(dx, dy);
      const withinBeam = alongBeam > 0
        && distance <= this.range
        && acrossBeam <= source.radius + alongBeam * coneWidth;

      if (withinBeam) {
        locks.push(source.id);
        if (!source.detected) {
          const progress = Math.min(1, (
            this.#scanProgress.get(source.id) ?? 0
          ) + delta / this.calibration.mapDwellSeconds);
          this.#scanProgress.set(source.id, progress);
          if (progress === 1) {
            source.detected = true;
            this.#scanProgress.delete(source.id);
            newlyMapped.push(source.label);
          }
        }
      } else {
        this.#scanProgress.delete(source.id);
      }
    }
    this.#currentLocks = locks;
    if (newlyMapped.length) {
      this.#mappedNotice = newlyMapped;
      this.#mappedNoticeSeconds = 1.8;
    }
  }

  getFeedback() {
    if (this.#mappedNoticeSeconds > 0) {
      const count = this.#sources.filter((source) => source.detected).length;
      return `SOURCE MAPPED · ${count}/${this.#sources.length} · ${this.#mappedNotice.join(' / ')}`;
    }
    if (this.#currentLocks.length) {
      const unmapped = this.#sources
        .filter((source) => this.#currentLocks.includes(source.id) && !source.detected);
      if (unmapped.length) {
        const scanning = unmapped.some((source) => (this.#scanProgress.get(source.id) ?? 0) > 0);
        const mappedCount = this.#sources.filter((source) => source.detected).length;
        return scanning
          ? `SCANNING · HOLD AIM STEADY TO MAP · ${mappedCount}/${this.#sources.length} MAPPED`
          : `ALIGNMENT · HOLD AIM STEADY TO START SCAN · ${mappedCount}/${this.#sources.length} MAPPED`;
      }
      const labels = this.#sources
        .filter((source) => this.#currentLocks.includes(source.id))
        .map((source) => source.label);
      return `THERMAL LOCK · ${labels.join(' / ')}`;
    }
    const discovered = this.#sources.filter((source) => source.detected).length;
    if (discovered) {
      const progress = `${discovered}/${this.#sources.length} SOURCES MAPPED`;
      return discovered < this.#sources.length ? `${progress} · SWEEP FOR MORE` : progress;
    }
    return 'SEARCHING · ALIGN BEAM WITH A HEAT SOURCE';
  }

  #getScanProgress() {
    return Math.max(0, ...this.#currentLocks.map((id) => this.#scanProgress.get(id) ?? 0));
  }

  setReducedMotion(reducedMotion) {
    if (typeof reducedMotion !== 'boolean') {
      throw new TypeError('Reduced-motion preference must be a boolean.');
    }
    this.#reducedMotion = reducedMotion;
  }

  reset(origin = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT * 0.75 }, stationId = this.#activeStationId) {
    const station = stationId
      ? this.#stations.find((item) => item.id === stationId)
      : null;
    if (stationId && !station) {
      throw new RangeError(`Unknown sensor station: ${stationId}`);
    }
    if (station) {
      this.#activeStationId = station.id;
      this.calibration = station.calibration;
      this.range = station.calibration.range;
      this.#origin = { ...station.sensorOrigin };
      this.angle = station.facingAngle;
    } else {
      this.#origin.x = clamp(origin.x, 0, WORLD_WIDTH);
      this.#origin.y = clamp(origin.y, 0, WORLD_HEIGHT);
      this.angle = -Math.PI / 2;
    }
    this.#currentLocks = [];
    this.#scanProgress.clear();
    this.#mappedNotice = [];
    this.#mappedNoticeSeconds = 0;
    this.#elapsedSeconds = 0;
    this.#aimSource = 'mouse';
    for (const source of this.#sources) source.detected = false;
  }

  getState() {
    const detectedSources = this.#sources
      .filter((source) => source.detected)
      .map(({ id, label, x, y }) => ({ id, label, x, y }));
    const mapping = evaluateMappingObjective(
      this.mappingObjective,
      detectedSources.map((source) => source.id),
    );
    const endpoint = this.getRayEndpoint();
    return {
      origin: { ...this.#origin },
      endpoint,
      angle: this.angle,
      aimSource: this.#aimSource,
      range: this.range,
      calibration: { ...this.calibration },
      activeStationId: this.#activeStationId,
      activeStation: this.getActiveStation(),
      availableStations: this.getStations(),
      mappingObjective: { ...this.mappingObjective, targetSourceIds: [...this.mappingObjective.targetSourceIds] },
      mapping,
      detectedCount: detectedSources.length,
      totalSources: this.#sources.length,
      progress: this.#sources.length ? detectedSources.length / this.#sources.length : 0,
      scanProgress: this.#getScanProgress(),
      lockedSourceIds: [...this.#currentLocks],
      detectedSources,
      feedback: this.getFeedback(),
    };
  }

  getStations() {
    return this.#stations.map((station) => ({
      id: station.id,
      label: station.label,
      x: station.x,
      y: station.y,
      sensorOrigin: { ...station.sensorOrigin },
      facingAngle: station.facingAngle,
      interactionRadius: station.interactionRadius,
      calibration: { ...station.calibration },
    }));
  }

  getActiveStation() {
    const station = this.#stations.find((item) => item.id === this.#activeStationId);
    return station ? {
      id: station.id,
      label: station.label,
      x: station.x,
      y: station.y,
      sensorOrigin: { ...station.sensorOrigin },
      facingAngle: station.facingAngle,
      interactionRadius: station.interactionRadius,
      calibration: { ...station.calibration },
    } : null;
  }

  deployToStation(stationId, origin = null) {
    const station = this.#stations.find((item) => item.id === stationId);
    if (!station) throw new RangeError(`Unknown sensor station: ${stationId}`);
    this.#activeStationId = station.id;
    this.calibration = station.calibration;
    this.range = station.calibration.range;
    this.#origin = origin
      ? {
        x: clamp(origin.x, 0, WORLD_WIDTH),
        y: clamp(origin.y, 0, WORLD_HEIGHT),
      }
      : { ...station.sensorOrigin };
    this.angle = station.facingAngle;
    this.#currentLocks = [];
    this.#scanProgress.clear();
    return this.getActiveStation();
  }

  getNearestStation(operatorPosition, maxDistance = Infinity) {
    if (!operatorPosition || !Number.isFinite(operatorPosition.x)
      || !Number.isFinite(operatorPosition.y)) return null;
    let nearest = null;
    let nearestDistance = Infinity;
    for (const station of this.#stations) {
      const distance = Math.hypot(
        operatorPosition.x - station.x,
        operatorPosition.y - station.y,
      );
      if (distance <= station.interactionRadius
        && distance <= maxDistance
        && distance < nearestDistance) {
        nearest = station;
        nearestDistance = distance;
      }
    }
    return nearest ? {
      id: nearest.id,
      label: nearest.label,
      x: nearest.x,
      y: nearest.y,
      facingAngle: nearest.facingAngle,
      distance: nearestDistance,
      interactionRadius: nearest.interactionRadius,
    } : null;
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
    const visualScale = getWorldUnitsPerCssPixel(ctx);
    const directionX = Math.cos(this.angle);
    const directionY = Math.sin(this.angle);
    const endDistance = Math.hypot(endpoint.x - originX, endpoint.y - originY);
    const coneHalfAngle = this.calibration.coneHalfAngleDegrees * Math.PI / 180;
    const coneLeft = this.#conePoint(this.angle - coneHalfAngle, endDistance);
    const coneRight = this.#conePoint(this.angle + coneHalfAngle, endDistance);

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
    ctx.lineWidth = (locked ? 2.4 : 1.5) * visualScale;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(endpoint.x, endpoint.y);
    ctx.stroke();

    for (const source of this.#sources) {
      if (source.detected) {
        this.#drawDetectedSource(
          ctx,
          source,
          locked && this.#currentLocks.includes(source.id),
          visualScale,
        );
      } else if (this.#currentLocks.includes(source.id)) {
        this.#drawScanProgress(
          ctx,
          source,
          this.#scanProgress.get(source.id) ?? 0,
          visualScale,
        );
      }
    }

    this.#drawAimIndicator(ctx, beamColor, visualScale, endpoint);
    this.#drawSensorHardware(ctx, directionX, directionY);
    ctx.restore();
  }

  #conePoint(angle, distance) {
    return {
      x: clamp(this.#origin.x + Math.cos(angle) * distance, 0, WORLD_WIDTH),
      y: clamp(this.#origin.y + Math.sin(angle) * distance, 0, WORLD_HEIGHT),
    };
  }

  #drawDetectedSource(ctx, source, locked, visualScale) {
    const color = locked ? '#8af0e7' : '#e8ad54';
    const pulse = this.#reducedMotion
      ? 1
      : 0.94 + (Math.sin(this.#elapsedSeconds * 5) + 1) * 0.08;
    const glowRadius = 30 * visualScale;
    const glow = ctx.createRadialGradient(
      source.x,
      source.y,
      2 * visualScale,
      source.x,
      source.y,
      glowRadius,
    );
    glow.addColorStop(0, locked ? 'rgba(108, 212, 206, 0.48)' : 'rgba(233, 167, 68, 0.32)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(
      source.x - glowRadius,
      source.y - glowRadius,
      glowRadius * 2,
      glowRadius * 2,
    );

    ctx.strokeStyle = color;
    ctx.lineWidth = (locked ? 2 : 1.4) * visualScale;
    ctx.beginPath();
    ctx.arc(source.x, source.y, (source.radius + 4 * visualScale) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(source.x - 7 * visualScale, source.y);
    ctx.lineTo(source.x + 7 * visualScale, source.y);
    ctx.moveTo(source.x, source.y - 7 * visualScale);
    ctx.lineTo(source.x, source.y + 7 * visualScale);
    ctx.stroke();
    const labelX = source.x + (source.radius + 8 * visualScale);
    const labelY = source.y - (source.radius + 5 * visualScale);
    const fontSize = 9 * visualScale;
    ctx.font = `${fontSize}px monospace`;
    ctx.textAlign = 'left';
    const measuredWidth = typeof ctx.measureText === 'function'
      ? ctx.measureText(source.label)?.width
      : null;
    const labelWidth = Number.isFinite(measuredWidth)
      ? measuredWidth
      : source.label.length * fontSize * 0.6;
    const paddingX = 3 * visualScale;
    const paddingY = 2 * visualScale;
    ctx.fillStyle = 'rgba(16, 19, 17, 0.9)';
    ctx.fillRect(
      labelX - paddingX,
      labelY - fontSize - paddingY,
      labelWidth + paddingX * 2,
      fontSize + paddingY * 2,
    );
    ctx.strokeStyle = color;
    ctx.lineWidth = visualScale;
    ctx.strokeRect(
      labelX - paddingX,
      labelY - fontSize - paddingY,
      labelWidth + paddingX * 2,
      fontSize + paddingY * 2,
    );
    ctx.fillStyle = color;
    ctx.fillText(source.label, labelX, labelY);
  }

  #drawScanProgress(ctx, source, progress, visualScale) {
    ctx.save();
    ctx.strokeStyle = '#ffc568';
    ctx.lineWidth = 1.5 * visualScale;
    ctx.globalAlpha = 0.55 + progress * 0.45;
    ctx.beginPath();
    ctx.arc(
      source.x,
      source.y,
      source.radius + 7 * visualScale,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * progress,
    );
    ctx.stroke();
    ctx.fillStyle = 'rgba(233, 167, 68, 0.12)';
    ctx.beginPath();
    ctx.arc(source.x, source.y, source.radius * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  #drawAimIndicator(ctx, beamColor, visualScale, endpoint) {
    const requestedPoint = this.#aimSource === 'mouse' && this.#pointer.inside
      ? this.#pointer
      : null;
    const point = requestedPoint ?? endpoint;
    const directionX = Math.cos(this.angle);
    const directionY = Math.sin(this.angle);
    const endDistance = Math.hypot(endpoint.x - this.#origin.x, endpoint.y - this.#origin.y);
    const requestedDx = requestedPoint ? requestedPoint.x - this.#origin.x : 0;
    const requestedDy = requestedPoint ? requestedPoint.y - this.#origin.y : 0;
    const alongBeam = clamp(
      requestedDx * directionX + requestedDy * directionY,
      0,
      endDistance,
    );
    const nearestBeamPoint = {
      x: this.#origin.x + directionX * alongBeam,
      y: this.#origin.y + directionY * alongBeam,
    };
    const directionMismatch = requestedPoint && Math.hypot(
      requestedPoint.x - nearestBeamPoint.x,
      requestedPoint.y - nearestBeamPoint.y,
    ) > 16 * visualScale;
    const endpointSeparated = requestedPoint && Math.hypot(
      requestedPoint.x - endpoint.x,
      requestedPoint.y - endpoint.y,
    ) > 16 * visualScale;

    if (directionMismatch) {
      ctx.save();
      ctx.strokeStyle = 'rgba(233, 167, 68, 0.42)';
      ctx.lineWidth = visualScale;
      ctx.setLineDash([4 * visualScale, 5 * visualScale]);
      ctx.beginPath();
      ctx.moveTo(nearestBeamPoint.x, nearestBeamPoint.y);
      ctx.lineTo(requestedPoint.x, requestedPoint.y);
      ctx.stroke();
      ctx.restore();
    }
    if (endpointSeparated) {
      ctx.strokeStyle = `rgba(${beamColor}, 0.82)`;
      ctx.fillStyle = `rgba(${beamColor}, 0.9)`;
      ctx.lineWidth = visualScale;
      ctx.beginPath();
      ctx.arc(endpoint.x, endpoint.y, 5 * visualScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(endpoint.x, endpoint.y, 8 * visualScale, 0, Math.PI * 2);
      ctx.stroke();
    }
    const color = requestedPoint
      ? '#ffc568'
      : this.#currentLocks.length ? '#8af0e7' : `rgba(${beamColor}, 0.9)`;
    ctx.strokeStyle = color;
    ctx.lineWidth = visualScale;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 9 * visualScale, 0.15, Math.PI * 0.85);
    ctx.moveTo(
      point.x + Math.cos(Math.PI * 1.15) * 9 * visualScale,
      point.y + Math.sin(Math.PI * 1.15) * 9 * visualScale,
    );
    ctx.arc(point.x, point.y, 9 * visualScale, Math.PI * 1.15, Math.PI * 1.85);
    ctx.moveTo(point.x - 14 * visualScale, point.y);
    ctx.lineTo(point.x - 5 * visualScale, point.y);
    ctx.moveTo(point.x + 5 * visualScale, point.y);
    ctx.lineTo(point.x + 14 * visualScale, point.y);
    ctx.moveTo(point.x, point.y - 14 * visualScale);
    ctx.lineTo(point.x, point.y - 5 * visualScale);
    ctx.moveTo(point.x, point.y + 5 * visualScale);
    ctx.lineTo(point.x, point.y + 14 * visualScale);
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

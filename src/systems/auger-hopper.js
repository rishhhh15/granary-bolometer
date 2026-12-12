import { WORLD_HEIGHT, WORLD_WIDTH } from '../renderer.js';

const HOPPER_STATE = Object.freeze({
  OPERATIONAL: 'operational',
  CLOGGED: 'clogged',
});

function validateHoppers(hoppers) {
  if (!Array.isArray(hoppers)) {
    throw new TypeError('Auger hoppers must be provided as an array.');
  }

  const ids = new Set();
  return hoppers.map((hopper) => {
    if (!hopper || typeof hopper.id !== 'string' || !hopper.id || ids.has(hopper.id)) {
      throw new TypeError('Each auger hopper requires a unique, non-empty id.');
    }
    if (!Number.isFinite(hopper.x) || !Number.isFinite(hopper.y)
      || hopper.x < 0 || hopper.x > WORLD_WIDTH
      || hopper.y < 0 || hopper.y > WORLD_HEIGHT) {
      throw new RangeError(`Auger hopper ${hopper.id} must be inside the logical Canvas bounds.`);
    }
    const interactionRadius = hopper.interactionRadius ?? 64;
    if (!Number.isFinite(interactionRadius) || interactionRadius <= 0) {
      throw new RangeError(`Auger hopper ${hopper.id} requires a positive interaction radius.`);
    }
    if (!Number.isFinite(hopper.clogAfterTonnes) || hopper.clogAfterTonnes <= 0) {
      throw new RangeError(`Auger hopper ${hopper.id} requires a positive clog-flow threshold.`);
    }

    ids.add(hopper.id);
    return {
      id: hopper.id,
      label: hopper.label ?? hopper.id.toUpperCase(),
      x: hopper.x,
      y: hopper.y,
      interactionRadius,
      clogAfterTonnes: hopper.clogAfterTonnes,
      state: HOPPER_STATE.OPERATIONAL,
      movedTonnesAtLastRecovery: 0,
    };
  });
}

/** Tracks flow-triggered hopper clogs and operator recovery. */
export class AugerHopperSystem {
  #hoppers;

  constructor(hoppers = []) {
    this.#hoppers = validateHoppers(hoppers);
  }

  update(grainSupplyState) {
    const totalMovedTonnes = grainSupplyState?.totalMovedTonnes;
    if (!Number.isFinite(totalMovedTonnes) || totalMovedTonnes < 0) {
      throw new TypeError('Auger hopper updates require a valid grain-supply state.');
    }

    for (const hopper of this.#hoppers) {
      if (hopper.state !== HOPPER_STATE.OPERATIONAL) continue;
      const movedSinceRecovery = totalMovedTonnes - hopper.movedTonnesAtLastRecovery;
      if (movedSinceRecovery >= hopper.clogAfterTonnes) {
        hopper.state = HOPPER_STATE.CLOGGED;
      }
    }
  }

  recover(hopperId, totalMovedTonnes) {
    const hopper = this.#hoppers.find((item) => item.id === hopperId);
    if (!hopper) throw new RangeError(`Unknown auger hopper: ${hopperId}`);
    if (!Number.isFinite(totalMovedTonnes) || totalMovedTonnes < 0) {
      throw new TypeError('Hopper recovery requires a valid total moved grain quantity.');
    }
    if (hopper.state !== HOPPER_STATE.CLOGGED) return false;

    hopper.state = HOPPER_STATE.OPERATIONAL;
    hopper.movedTonnesAtLastRecovery = totalMovedTonnes;
    return true;
  }

  getNearestCloggedHopper(operatorPosition) {
    if (!operatorPosition || !Number.isFinite(operatorPosition.x)
      || !Number.isFinite(operatorPosition.y)) return null;

    let nearest = null;
    let nearestDistance = Infinity;
    for (const hopper of this.#hoppers) {
      if (hopper.state !== HOPPER_STATE.CLOGGED) continue;
      const distance = Math.hypot(
        operatorPosition.x - hopper.x,
        operatorPosition.y - hopper.y,
      );
      if (distance <= hopper.interactionRadius && distance < nearestDistance) {
        nearest = hopper;
        nearestDistance = distance;
      }
    }
    return nearest ? {
      id: nearest.id,
      label: nearest.label,
      x: nearest.x,
      y: nearest.y,
      distance: nearestDistance,
      interactionRadius: nearest.interactionRadius,
    } : null;
  }

  getWarning(operatorPosition) {
    const cloggedHoppers = this.#hoppers
      .filter((hopper) => hopper.state === HOPPER_STATE.CLOGGED);
    if (!cloggedHoppers.length) return null;

    const recoveryTarget = this.getNearestCloggedHopper(operatorPosition);
    const labels = cloggedHoppers.map((hopper) => hopper.label).join(', ');
    return {
      message: recoveryTarget
        ? `AUGER CLOGGED · ${labels} · PRESS E TO RECOVER ${recoveryTarget.label}`
        : `AUGER CLOGGED · ${labels} · APPROACH AFFECTED HOPPER AND PRESS E`,
      recoveryTargetId: recoveryTarget?.id ?? null,
    };
  }

  hasCloggedHoppers() {
    return this.#hoppers.some((hopper) => hopper.state === HOPPER_STATE.CLOGGED);
  }

  reset() {
    for (const hopper of this.#hoppers) {
      hopper.state = HOPPER_STATE.OPERATIONAL;
      hopper.movedTonnesAtLastRecovery = 0;
    }
  }

  getState() {
    return this.#hoppers.map((hopper) => ({
      id: hopper.id,
      label: hopper.label,
      x: hopper.x,
      y: hopper.y,
      interactionRadius: hopper.interactionRadius,
      clogAfterTonnes: hopper.clogAfterTonnes,
      state: hopper.state,
    }));
  }
}

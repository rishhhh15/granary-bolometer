import { WORLD_HEIGHT, WORLD_WIDTH } from './renderer.js';

const KEY_BINDINGS = Object.freeze({
  moveUp: ['KeyW', 'ArrowUp'],
  moveDown: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  aimUp: ['KeyI'],
  aimDown: ['KeyK'],
  aimLeft: ['KeyJ'],
  aimRight: ['KeyL'],
  activate: ['Space'],
  restart: ['KeyR'],
  interact: ['KeyE'],
  pause: ['Escape', 'KeyP'],
});

const PREVENT_DEFAULT_CODES = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const ONE_SHOT_ACTION_BY_CODE = new Map([
  ['Space', 'activate'],
  ['KeyR', 'restart'],
  ['KeyE', 'interact'],
  ['Escape', 'pause'],
  ['KeyP', 'pause'],
]);
const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function isEditableTarget(target) {
  return typeof Element !== 'undefined' && target instanceof Element && (
    EDITABLE_TAGS.has(target.tagName) || target.isContentEditable
  );
}

function isBoundCode(code) {
  return Object.values(KEY_BINDINGS).some((codes) => codes.includes(code));
}

/** Captures focused keyboard commands and pointer coordinates in logical canvas space. */
export class InputController {
  #canvas;
  #eventTarget;
  #document;
  #worldWidth;
  #worldHeight;
  #pressedCodes = new Set();
  #pendingActionPresses = new Set();
  #aimSource = 'mouse';
  #pointer = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, inside: false, primaryDown: false };

  constructor(canvas, {
    eventTarget = window,
    documentRef = document,
    worldWidth = WORLD_WIDTH,
    worldHeight = WORLD_HEIGHT,
  } = {}) {
    if (!canvas || typeof canvas.getBoundingClientRect !== 'function') {
      throw new TypeError('InputController requires a focusable canvas element.');
    }
    if (!(worldWidth > 0) || !(worldHeight > 0)) {
      throw new RangeError('Input coordinate dimensions must be positive.');
    }

    this.#canvas = canvas;
    this.#eventTarget = eventTarget;
    this.#document = documentRef;
    this.#worldWidth = worldWidth;
    this.#worldHeight = worldHeight;

    this.#eventTarget.addEventListener('keydown', this.#onKeyDown);
    this.#eventTarget.addEventListener('keyup', this.#onKeyUp);
    this.#eventTarget.addEventListener('blur', this.#onBlur);
    this.#document.addEventListener('visibilitychange', this.#onVisibilityChange);
    this.#canvas.addEventListener('pointermove', this.#onPointerMove);
    this.#canvas.addEventListener('pointerdown', this.#onPointerDown);
    this.#canvas.addEventListener('pointerup', this.#onPointerUp);
    this.#canvas.addEventListener('pointercancel', this.#onPointerUp);
    this.#canvas.addEventListener('pointerleave', this.#onPointerLeave);
  }

  #canvasHasFocus(event) {
    return event.target === this.#canvas || this.#document.activeElement === this.#canvas;
  }

  #onKeyDown = (event) => {
    if (!this.#canvasHasFocus(event) || isEditableTarget(event.target) || !isBoundCode(event.code)) return;
    if (!this.#pressedCodes.has(event.code)) {
      this.#pressedCodes.add(event.code);
      const action = ONE_SHOT_ACTION_BY_CODE.get(event.code);
      if (action) this.#pendingActionPresses.add(action);
    }
    if (KEY_BINDINGS.aimUp.includes(event.code)
      || KEY_BINDINGS.aimDown.includes(event.code)
      || KEY_BINDINGS.aimLeft.includes(event.code)
      || KEY_BINDINGS.aimRight.includes(event.code)) {
      this.#aimSource = 'keyboard';
    }
    if (PREVENT_DEFAULT_CODES.has(event.code)) event.preventDefault();
  };

  #onKeyUp = (event) => {
    if (!this.#pressedCodes.has(event.code)) return;
    this.#pressedCodes.delete(event.code);
    if (PREVENT_DEFAULT_CODES.has(event.code)) event.preventDefault();
  };

  #onBlur = () => this.#clearHeldInput();

  #onVisibilityChange = () => {
    if (this.#document.hidden) this.#clearHeldInput();
  };

  #onPointerMove = (event) => {
    this.#aimSource = 'mouse';
    this.#updatePointer(event);
  };

  #onPointerDown = (event) => {
    this.#aimSource = 'mouse';
    this.#updatePointer(event);
    if (event.button !== 0) return;
    this.#pointer.primaryDown = true;
    this.#canvas.focus?.({ preventScroll: true });
    try {
      this.#canvas.setPointerCapture?.(event.pointerId);
    } catch {
      // Pointer capture is optional; ordinary pointer events still update aim coordinates.
    }
  };

  #onPointerUp = (event) => {
    const wasPrimaryDown = this.#pointer.primaryDown;
    this.#updatePointer(event);
    if (event.button === 0 || event.type === 'pointercancel') {
      this.#pointer.primaryDown = false;
    }
    if (event.type === 'pointercancel') {
      this.#pendingActionPresses.delete('activate');
    } else if (event.button === 0 && wasPrimaryDown) {
      this.#pendingActionPresses.add('activate');
    }
  };

  #onPointerLeave = (event) => {
    if (this.#pointer.primaryDown) return;
    this.#updatePointer(event);
    this.#pointer.inside = false;
  };

  #updatePointer(event) {
    const rect = this.#canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const normalizedX = (event.clientX - rect.left) / rect.width;
    const normalizedY = (event.clientY - rect.top) / rect.height;
    this.#pointer.x = Math.max(0, Math.min(this.#worldWidth, normalizedX * this.#worldWidth));
    this.#pointer.y = Math.max(0, Math.min(this.#worldHeight, normalizedY * this.#worldHeight));
    this.#pointer.inside = normalizedX >= 0 && normalizedX <= 1 && normalizedY >= 0 && normalizedY <= 1;
  }

  #clearHeldInput() {
    this.#pressedCodes.clear();
    this.#pendingActionPresses.clear();
    this.#pointer.primaryDown = false;
  }

  getState() {
    const isPressed = (action) => KEY_BINDINGS[action].some((code) => this.#pressedCodes.has(code));
    const isActionPressed = (action) => (
      isPressed(action) || this.#pendingActionPresses.has(action)
    );
    let moveX = Number(isPressed('moveRight')) - Number(isPressed('moveLeft'));
    let moveY = Number(isPressed('moveDown')) - Number(isPressed('moveUp'));
    const magnitude = Math.hypot(moveX, moveY);
    if (magnitude > 1) {
      moveX /= magnitude;
      moveY /= magnitude;
    }

    const aimX = Number(isPressed('aimRight')) - Number(isPressed('aimLeft'));
    const aimY = Number(isPressed('aimDown')) - Number(isPressed('aimUp'));

    const state = {
      movement: { x: moveX, y: moveY },
      aim: { x: aimX, y: aimY, source: this.#aimSource },
      actions: {
        activate: isActionPressed('activate') || this.#pointer.primaryDown,
        restart: isActionPressed('restart'),
        interact: isActionPressed('interact'),
        pause: isActionPressed('pause'),
      },
      pointer: {
        x: this.#pointer.x,
        y: this.#pointer.y,
        inside: this.#pointer.inside,
        primaryDown: this.#pointer.primaryDown,
      },
    };
    this.#pendingActionPresses.clear();
    return state;
  }

  destroy() {
    this.#clearHeldInput();
    this.#eventTarget.removeEventListener('keydown', this.#onKeyDown);
    this.#eventTarget.removeEventListener('keyup', this.#onKeyUp);
    this.#eventTarget.removeEventListener('blur', this.#onBlur);
    this.#document.removeEventListener('visibilitychange', this.#onVisibilityChange);
    this.#canvas.removeEventListener('pointermove', this.#onPointerMove);
    this.#canvas.removeEventListener('pointerdown', this.#onPointerDown);
    this.#canvas.removeEventListener('pointerup', this.#onPointerUp);
    this.#canvas.removeEventListener('pointercancel', this.#onPointerUp);
    this.#canvas.removeEventListener('pointerleave', this.#onPointerLeave);
  }
}

// game/src/input.js

export const P1_KEYS = {
  left: 'KeyA',
  right: 'KeyD',
  jump: 'KeyW',
  crouch: 'KeyS',
  block: 'KeyS',
  light: 'KeyF',
  heavy: 'KeyG',
  special: 'KeyH',
  dash: 'ShiftLeft',
};

export const P2_KEYS = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  jump: 'ArrowUp',
  crouch: 'ArrowDown',
  block: 'ArrowDown',
  light: 'Comma',
  heavy: 'Period',
  special: 'Slash',
  dash: 'ShiftRight',
};

const INTERNAL_WIDTH = 1280;
const INTERNAL_HEIGHT = 720;
const DOUBLE_TAP_WINDOW = 12;

const PREVENT_SCROLL_CODES = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
  'Slash',
]);

export class Input {
  constructor(canvas) {
    this.canvas = canvas || null;
    this.down = new Set();
    this.justPressed = new Set();
    this.clickCallbacks = new Set();
    this.attached = false;

    this.mouse = {
      x: 0,
      y: 0,
      clicked: false,
      clickX: 0,
      clickY: 0,
    };

    this.frame = 0;
    this._lastTap = {
      p1: { left: -999, right: -999 },
      p2: { left: -999, right: -999 },
    };

    this._onKeyDown = (e) => {
      const code = e.code;
      if (PREVENT_SCROLL_CODES.has(code)) {
        e.preventDefault();
      }
      if (!e.repeat && !this.down.has(code)) {
        this.justPressed.add(code);
      }
      this.down.add(code);
    };

    this._onKeyUp = (e) => {
      const code = e.code;
      if (PREVENT_SCROLL_CODES.has(code)) {
        e.preventDefault();
      }
      this.down.delete(code);
    };

    this._onBlur = () => {
      this.down.clear();
      this.justPressed.clear();
      this.mouse.clicked = false;
    };

    this._onMouseMove = (e) => {
      const pos = this._toCanvasCoords(e.clientX, e.clientY);
      this.mouse.x = pos.x;
      this.mouse.y = pos.y;
    };

    this._onClick = (e) => {
      const pos = this._toCanvasCoords(e.clientX, e.clientY);
      this.mouse.x = pos.x;
      this.mouse.y = pos.y;
      this.mouse.clickX = pos.x;
      this.mouse.clickY = pos.y;
      this.mouse.clicked = true;

      for (const cb of this.clickCallbacks) {
        if (cb.length === 1) {
          cb({ x: pos.x, y: pos.y, clickX: pos.x, clickY: pos.y });
        } else {
          cb(pos.x, pos.y, this.mouse);
        }
      }
    };

    this.attach();
  }

  _toCanvasCoords(clientX, clientY) {
    if (!this.canvas || typeof this.canvas.getBoundingClientRect !== 'function') {
      return { x: clientX, y: clientY };
    }
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? INTERNAL_WIDTH / rect.width : 1;
    const scaleY = rect.height > 0 ? INTERNAL_HEIGHT / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  onClick(cb) {
    if (typeof cb === 'function') {
      this.clickCallbacks.add(cb);
    }
    return () => {
      this.clickCallbacks.delete(cb);
    };
  }

  attach(canvas) {
    if (canvas) {
      this.canvas = canvas;
    }
    if (this.attached) return;

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('keydown', this._onKeyDown, { passive: false });
      window.addEventListener('keyup', this._onKeyUp, { passive: false });
      window.addEventListener('blur', this._onBlur);
    }

    if (this.canvas && typeof this.canvas.addEventListener === 'function') {
      this.canvas.addEventListener('mousemove', this._onMouseMove);
      this.canvas.addEventListener('click', this._onClick);
    }

    this.attached = true;
  }

  detach() {
    if (!this.attached) return;

    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('blur', this._onBlur);
    }

    if (this.canvas && typeof this.canvas.removeEventListener === 'function') {
      this.canvas.removeEventListener('mousemove', this._onMouseMove);
      this.canvas.removeEventListener('click', this._onClick);
    }

    this.down.clear();
    this.justPressed.clear();
    this.mouse.clicked = false;
    this.attached = false;
  }

  isDown(code) {
    return this.down.has(code);
  }

  pressed(code) {
    return this.justPressed.has(code);
  }

  anyKey() {
    if (this.justPressed.size > 0) {
      this.justPressed.clear();
      return true;
    }
    return false;
  }

  _pollPlayer(keys, tapState) {
    const left = this.down.has(keys.left);
    const right = this.down.has(keys.right);
    const crouch = this.down.has(keys.crouch);
    const block = this.down.has(keys.block);

    const leftJust = this.justPressed.has(keys.left);
    const rightJust = this.justPressed.has(keys.right);
    const shiftHeld = this.down.has(keys.dash);
    const shiftJust = this.justPressed.has(keys.dash);

    let doubleTapDash = false;

    if (leftJust) {
      if (this.frame - tapState.left <= DOUBLE_TAP_WINDOW) {
        doubleTapDash = true;
        tapState.left = -999;
      } else {
        tapState.left = this.frame;
      }
      tapState.right = -999;
    }

    if (rightJust) {
      if (this.frame - tapState.right <= DOUBLE_TAP_WINDOW) {
        doubleTapDash = true;
        tapState.right = -999;
      } else {
        tapState.right = this.frame;
      }
      tapState.left = -999;
    }

    const shiftDash =
      (shiftHeld && (leftJust || rightJust)) ||
      (shiftJust && (left || right));

    const lightJust = this.justPressed.has(keys.light);
    const heavyJust = this.justPressed.has(keys.heavy);
    // Throw = Light+Heavy together; pressing one while the other is held
    // also counts, so the chord does not need a same-frame press.
    const throwPressed =
      (lightJust && this.down.has(keys.heavy)) ||
      (heavyJust && this.down.has(keys.light));

    return {
      left,
      right,
      jump: this.justPressed.has(keys.jump),
      crouch,
      block,
      light: lightJust,
      heavy: heavyJust,
      special: this.justPressed.has(keys.special),
      throw: throwPressed,
      dash: shiftDash || doubleTapDash,
    };
  }

  poll() {
    this.frame += 1;

    const p1 = this._pollPlayer(P1_KEYS, this._lastTap.p1);
    const p2 = this._pollPlayer(P2_KEYS, this._lastTap.p2);

    this.justPressed.clear();
    this.mouse.clicked = false;

    return { p1, p2 };
  }
}

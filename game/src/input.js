// Input: one source of truth for keys and mouse, built to survive the
// classic lost-input bugs — a keyup eaten while Alt is held, a window
// blur, a stuck direction key. Pressing a direction clears its opposite;
// any modifier press or blur empties the whole set.
import { KEYS } from './config.js';

const OPPOSITE = { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft', KeyA: 'KeyD', KeyD: 'KeyA' };

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: canvas.width / 2, y: canvas.height / 2 - 160, down: false };
    this.pulseQueued = false; // a pulse pressed during hit-stop waits, never vanishes
    this.clicked = false; // a click this frame (for menus / restart)
    this.pressed = new Set(); // edge-triggered keys, consumed by the loop
    this.onKey = null; // (code) => void, set by main.js for pause/mute/restart

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      // A modifier press eats keyups: clear the set rather than stick.
      if (e.metaKey || e.ctrlKey || e.altKey) this.keys.clear();
      const opp = OPPOSITE[e.code];
      if (opp) this.keys.delete(opp);
      this.keys.add(e.code);
      this.pressed.add(e.code);
      if (this.onKey) this.onKey(e.code);
      if (KEYS.pulse.includes(e.code) || KEYS.start.includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.keys.clear();
    });

    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      this.mouse.x = (e.clientX - rect.left) * scaleX;
      this.mouse.y = (e.clientY - rect.top) * scaleY;
      // Re-sync the button state from the event: a mouseup outside the
      // window would otherwise leave the button stuck down.
      this.mouse.down = (e.buttons & 1) === 1;
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mouse.down = true;
      this.pulseQueued = true;
      this.clicked = true;
      if (e.button === 0) e.preventDefault();
    });
    canvas.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });
    canvas.addEventListener('mouseleave', () => {
      this.mouse.down = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  held(codeList) {
    return codeList.some((c) => this.keys.has(c));
  }

  consumePressed(codeList) {
    for (const c of codeList) {
      if (this.pressed.has(c)) {
        this.pressed.delete(c);
        return true;
      }
    }
    return false;
  }

  endFrame() {
    this.clicked = false;
    this.pressed.clear();
  }
}

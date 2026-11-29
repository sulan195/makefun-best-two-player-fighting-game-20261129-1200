// game/src/particles.js

const MAX_PARTICLES = 600;
const TWO_PI = Math.PI * 2;

function pickRng(fallback, ...candidates) {
  for (const c of candidates) {
    if (typeof c === 'function') return c;
  }
  return typeof fallback === 'function' ? fallback : Math.random;
}

export class Particles {
  constructor(defaultRng = Math.random) {
    this.list = [];
    this.defaultRng = typeof defaultRng === 'function' ? defaultRng : Math.random;
  }

  _push(particle) {
    if (this.list.length >= MAX_PARTICLES) {
      this.list.shift();
    }
    this.list.push(particle);
  }

  spawnSparks(x, y, color = '#ff9a2e', count = 14, power = 7, rng = this.defaultRng) {
    const rand = pickRng(this.defaultRng, color, count, power, rng);
    const sparkColor = typeof color === 'string' ? color : '#ff9a2e';
    const sparkCount = typeof count === 'number' ? Math.max(1, Math.floor(count)) : 14;
    const sparkPower = typeof power === 'number' ? power : 7;

    // Subtle impact flash ring
    this._push({
      kind: 'ring',
      x,
      y,
      radius: 6,
      startRadius: 6,
      endRadius: 24 + sparkPower * 2.4,
      lineWidth: 2.5,
      color: sparkColor,
      life: 0,
      maxLife: 9,
      alpha: 1,
    });

    for (let i = 0; i < sparkCount; i++) {
      const angle = rand() * TWO_PI;
      const speed = (0.45 + rand() * 0.85) * sparkPower;
      this._push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        length: 9 + sparkPower * (0.9 + rand() * 0.9),
        width: 1.6 + rand() * 1.8,
        gravity: 0.28,
        drag: 0.91,
        color: sparkColor,
        coreColor: '#fff7e0',
        life: 0,
        maxLife: 11 + Math.floor(rand() * 10),
        alpha: 1,
      });
    }
  }

  spawnBlockSpark(x, y, rng = this.defaultRng) {
    const rand = pickRng(this.defaultRng, rng);
    const guardCyan = '#7be6ff';
    const guardWhite = '#eefcff';

    // Crisp guard shockwave ring
    this._push({
      kind: 'ring',
      x,
      y,
      radius: 8,
      startRadius: 8,
      endRadius: 46,
      lineWidth: 3.5,
      color: guardCyan,
      life: 0,
      maxLife: 13,
      alpha: 1,
    });

    // Cross guard glint
    this._push({
      kind: 'glint',
      x,
      y,
      size: 22,
      angle: (rand() - 0.5) * 0.5,
      color: guardWhite,
      accentColor: guardCyan,
      life: 0,
      maxLife: 10,
      alpha: 1,
    });

    // Deflected steel sparks
    for (let i = 0; i < 12; i++) {
      const angle = rand() * TWO_PI;
      const speed = 2.8 + rand() * 5.2;
      this._push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        length: 10 + rand() * 8,
        width: 2,
        gravity: 0.14,
        drag: 0.9,
        color: i % 2 === 0 ? guardCyan : guardWhite,
        coreColor: '#ffffff',
        life: 0,
        maxLife: 10 + Math.floor(rand() * 8),
        alpha: 1,
      });
    }
  }

  spawnDamageNumber(x, y, text, color = '#ffd24a', rng = this.defaultRng) {
    const rand = pickRng(this.defaultRng, color, rng);
    const fill = typeof color === 'string' ? color : '#ffd24a';
    const label = String(text ?? '');
    const numericVal = Number(label.replace(/[^0-9.]/g, ''));
    const fontSize = !Number.isNaN(numericVal) && numericVal >= 20 ? 32 : 25;

    this._push({
      kind: 'text',
      x: x + (rand() - 0.5) * 18,
      y: y - 10,
      vx: (rand() - 0.5) * 0.9,
      vy: -2.7,
      text: label,
      color: fill,
      fontSize,
      life: 0,
      maxLife: 42,
      alpha: 1,
    });
  }

  spawnBurst(x, y, color = '#ff5e1a', rng = this.defaultRng) {
    const rand = pickRng(this.defaultRng, color, rng);
    const burstColor = typeof color === 'string' ? color : '#ff5e1a';

    // Primary KO shockwave ring
    this._push({
      kind: 'ring',
      x,
      y,
      radius: 14,
      startRadius: 14,
      endRadius: 195,
      lineWidth: 7,
      color: burstColor,
      life: 0,
      maxLife: 28,
      alpha: 1,
    });

    // Secondary hot inner ring
    this._push({
      kind: 'ring',
      x,
      y,
      radius: 8,
      startRadius: 8,
      endRadius: 120,
      lineWidth: 4,
      color: '#ffe8a3',
      life: 0,
      maxLife: 20,
      alpha: 1,
    });

    // Radiating high-power KO sparks
    const palette = [burstColor, '#ffae2b', '#fff1c9'];
    for (let i = 0; i < 38; i++) {
      const angle = (i / 38) * TWO_PI + (rand() - 0.5) * 0.22;
      const speed = 4.5 + rand() * 11.5;
      this._push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.2,
        length: 16 + rand() * 18,
        width: 2.2 + rand() * 2.2,
        gravity: 0.22,
        drag: 0.94,
        color: palette[i % palette.length],
        coreColor: '#ffffff',
        life: 0,
        maxLife: 22 + Math.floor(rand() * 18),
        alpha: 1,
      });
    }

    // Glowing molten KO embers
    for (let i = 0; i < 20; i++) {
      const angle = rand() * TWO_PI;
      const speed = 1.6 + rand() * 5.8;
      this._push({
        kind: 'ember',
        x: x + (rand() - 0.5) * 16,
        y: y + (rand() - 0.5) * 16,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.4,
        buoyancy: -0.04,
        drag: 0.95,
        swayPhase: rand() * TWO_PI,
        swayAmp: 0.25 + rand() * 0.35,
        radius: 3 + rand() * 3.8,
        color: i % 2 === 0 ? burstColor : '#ffc44d',
        life: 0,
        maxLife: 32 + Math.floor(rand() * 22),
        alpha: 1,
      });
    }
  }

  spawnEmber(x, y, rng = this.defaultRng) {
    const rand = pickRng(this.defaultRng, rng);
    const warmColor = rand() > 0.38 ? '#ff781f' : '#ffc247';

    this._push({
      kind: 'ember',
      x: x + (rand() - 0.5) * 12,
      y,
      vx: (rand() - 0.5) * 0.75,
      vy: -(0.75 + rand() * 1.35),
      buoyancy: -0.012,
      drag: 0.99,
      swayPhase: rand() * TWO_PI,
      swayAmp: 0.18 + rand() * 0.28,
      radius: 1.8 + rand() * 2.6,
      color: warmColor,
      life: 0,
      maxLife: 54 + Math.floor(rand() * 44),
      alpha: 1,
    });
  }

  spawnForgeGlow(x, y, rng = this.defaultRng) {
    const rand = pickRng(this.defaultRng, rng);

    // Rising forge heat aura ring
    this._push({
      kind: 'ring',
      x,
      y: y - 40,
      radius: 18,
      startRadius: 18,
      endRadius: 56,
      lineWidth: 2.5,
      color: '#ff9d2e',
      life: 0,
      maxLife: 16,
      alpha: 0.85,
    });

    // Surging golden-amber aura embers
    for (let i = 0; i < 6; i++) {
      const offsetX = (rand() - 0.5) * 58;
      const offsetY = -rand() * 76;
      this._push({
        kind: 'ember',
        x: x + offsetX,
        y: y + offsetY,
        vx: (rand() - 0.5) * 0.9,
        vy: -(1.9 + rand() * 2.2),
        buoyancy: -0.025,
        drag: 0.97,
        swayPhase: rand() * TWO_PI,
        swayAmp: 0.25 + rand() * 0.25,
        radius: 2.4 + rand() * 2.6,
        color: i % 2 === 0 ? '#ffb636' : '#ff6914',
        life: 0,
        maxLife: 20 + Math.floor(rand() * 14),
        alpha: 1,
      });
    }
  }

  update() {
    let writeIdx = 0;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      p.life += 1;
      if (p.life >= p.maxLife) {
        continue;
      }

      const t = p.life / p.maxLife;

      if (p.kind === 'spark') {
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.alpha = 1 - t;
      } else if (p.kind === 'ember') {
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.buoyancy;
        p.x += p.vx + Math.sin(p.life * 0.12 + p.swayPhase) * p.swayAmp;
        p.y += p.vy;
        p.alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      } else if (p.kind === 'ring') {
        const eased = 1 - (1 - t) * (1 - t);
        p.radius = p.startRadius + (p.endRadius - p.startRadius) * eased;
        p.alpha = 1 - t;
      } else if (p.kind === 'glint') {
        p.angle += 0.06;
        p.alpha = 1 - t;
      } else if (p.kind === 'text') {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.92;
        p.vy *= 0.92;
        if (p.vy > -0.55) p.vy = -0.55;
        p.alpha = t < 0.62 ? 1 : 1 - (t - 0.62) / 0.38;
      }

      this.list[writeIdx++] = p;
    }
    this.list.length = writeIdx;
  }

  draw(ctx) {
    if (!ctx || this.list.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // First pass: rings, sparks, glints, and embers
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      if (p.kind === 'text' || p.alpha <= 0) continue;

      if (p.kind === 'ring') {
        ctx.globalAlpha = Math.max(0, p.alpha * 0.85);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.75, p.lineWidth * p.alpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, TWO_PI);
        ctx.stroke();
      } else if (p.kind === 'spark') {
        const speed = Math.hypot(p.vx, p.vy) || 1;
        const dx = p.vx / speed;
        const dy = p.vy / speed;
        const len = p.length * (0.45 + 0.55 * p.alpha);
        const tailX = p.x - dx * len;
        const tailY = p.y - dy * len;
        const headX = p.x + dx * len * 0.3;
        const headY = p.y + dy * len * 0.3;

        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.width;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(headX, headY);
        ctx.stroke();

        ctx.strokeStyle = p.coreColor;
        ctx.lineWidth = Math.max(0.8, p.width * 0.45);
        ctx.beginPath();
        ctx.moveTo(p.x - dx * len * 0.4, p.y - dy * len * 0.4);
        ctx.lineTo(headX, headY);
        ctx.stroke();
      } else if (p.kind === 'glint') {
        const arm = p.size * (0.7 + 0.5 * (1 - p.alpha));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.strokeStyle = p.accentColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-arm, 0);
        ctx.lineTo(arm, 0);
        ctx.moveTo(0, -arm);
        ctx.lineTo(0, arm);
        ctx.stroke();

        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-arm * 0.65, 0);
        ctx.lineTo(arm * 0.65, 0);
        ctx.moveTo(0, -arm * 0.65);
        ctx.lineTo(0, arm * 0.65);
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'ember') {
        const r = Math.max(0.5, p.radius * (0.5 + 0.5 * p.alpha));
        ctx.globalAlpha = Math.max(0, p.alpha * 0.28);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 2.1, 0, TWO_PI);
        ctx.fill();

        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = '#fff5d6';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.45, 0, TWO_PI);
        ctx.fill();
      }
    }

    // Second pass: floating damage numbers rendered crisp on top
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      if (p.kind !== 'text' || p.alpha <= 0) continue;

      const popScale = p.life < 6 ? 1 + (6 - p.life) * 0.055 : 1;
      const px = Math.round(p.fontSize * popScale);
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.font = `900 ${px}px "Trebuchet MS", Impact, sans-serif`;

      ctx.strokeStyle = '#140a06';
      ctx.lineWidth = 5;
      ctx.strokeText(p.text, p.x, p.y);

      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }

    ctx.restore();
  }

  clear() {
    this.list.length = 0;
  }
}

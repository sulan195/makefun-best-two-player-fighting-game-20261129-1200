import { STAGE, COLORS } from './config.js';

const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const DEFAULT_BRAM = {
  name: 'BRAM',
  title: 'Ember Smith',
  colors: { body: '#8a2f1d', trim: '#ffb347', glow: '#ff6a00', skin: '#e8b48a' },
  width: 92,
  height: 190
};

const DEFAULT_VESK = {
  name: 'VESK',
  title: 'Gale Smith',
  colors: { body: '#0f4c5c', trim: '#5eead4', glow: '#2dd4ff', skin: '#e8c9a0' },
  width: 70,
  height: 178
};

const MENU_ITEMS = ['2 PLAYERS', 'VS CPU', 'HOW TO PLAY'];

const hudTracker = new WeakMap();

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function setBoldFont(ctx, px) {
  ctx.font = `bold ${px}px ${FONT_STACK}`;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function hexToRgba(hex, alpha) {
  if (!hex || typeof hex !== 'string' || hex[0] !== '#') {
    return `rgba(255, 157, 0, ${alpha})`;
  }
  const raw = hex.slice(1);
  const full = raw.length === 3
    ? raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2]
    : raw;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(255, 157, 0, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1)})`;
}

function getFighterTracker(fighter) {
  if (!fighter || typeof fighter !== 'object') {
    return { ghostHp: 100, peakHp: 100, holdFrames: 0, lastHp: 100 };
  }
  let entry = hudTracker.get(fighter);
  const hp = typeof fighter.hp === 'number' ? fighter.hp : 100;
  if (!entry) {
    const initialMax = fighter.maxHp || fighter.def?.maxHp || Math.max(100, hp);
    entry = {
      ghostHp: hp,
      peakHp: initialMax,
      holdFrames: 0,
      lastHp: hp
    };
    hudTracker.set(fighter, entry);
    return entry;
  }
  const cap = fighter.maxHp || fighter.def?.maxHp || Math.max(entry.peakHp, hp, 100);
  entry.peakHp = cap;

  if (hp > entry.ghostHp || hp > entry.lastHp + 0.01) {
    entry.ghostHp = hp;
    entry.holdFrames = 0;
  } else if (hp < entry.lastHp - 0.01) {
    entry.holdFrames = 16;
  } else if (entry.ghostHp > hp) {
    if (entry.holdFrames > 0) {
      entry.holdFrames -= 1;
    } else {
      const diff = entry.ghostHp - hp;
      entry.ghostHp = Math.max(hp, entry.ghostHp - Math.max(0.45, diff * 0.12));
    }
  }
  entry.lastHp = hp;
  return entry;
}

function resolveWinnerName(winner, fighters) {
  const p1 = fighters?.[0];
  const p2 = fighters?.[1];
  if (winner && typeof winner === 'object') {
    return (winner.def?.name || winner.name || 'CHAMPION').toUpperCase();
  }
  if (typeof winner === 'string') {
    const up = winner.trim().toUpperCase();
    if (up === 'P1' || up === 'PLAYER 1') return (p1?.def?.name || 'BRAM').toUpperCase();
    if (up === 'P2' || up === 'PLAYER 2') return (p2?.def?.name || 'VESK').toUpperCase();
    if (up === 'DRAW' || up === 'TIE' || up === 'NONE') return 'DRAW';
    if (up.length > 0) return up;
  }
  if (typeof winner === 'number') {
    if (winner === 0) return (p1?.def?.name || 'BRAM').toUpperCase();
    if (winner === 2) return (p2?.def?.name || 'VESK').toUpperCase();
    if (winner === 1) {
      if ((p2?.roundsWon ?? 0) > (p1?.roundsWon ?? 0) || (p2?.hp ?? 0) > (p1?.hp ?? 0)) {
        return (p2?.def?.name || 'VESK').toUpperCase();
      }
      if ((p1?.roundsWon ?? 0) > (p2?.roundsWon ?? 0) || (p1?.hp ?? 0) > (p2?.hp ?? 0)) {
        return (p1?.def?.name || 'BRAM').toUpperCase();
      }
      return (p2?.def?.name || 'VESK').toUpperCase();
    }
  }
  if (p1 && p2) {
    if ((p1.hp ?? 0) > (p2.hp ?? 0)) return (p1.def?.name || 'BRAM').toUpperCase();
    if ((p2.hp ?? 0) > (p1.hp ?? 0)) return (p2.def?.name || 'VESK').toUpperCase();
    if ((p1.roundsWon ?? 0) > (p2.roundsWon ?? 0)) return (p1.def?.name || 'BRAM').toUpperCase();
    if ((p2.roundsWon ?? 0) > (p1.roundsWon ?? 0)) return (p2.def?.name || 'VESK').toUpperCase();
  }
  return 'DRAW';
}

function drawSkyAndDistantSilhouettes(ctx, time) {
  const w = STAGE.width;
  const h = STAGE.height;
  const floorY = STAGE.floorY;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, floorY + 70);
  skyGrad.addColorStop(0, COLORS.skyTop);
  skyGrad.addColorStop(0.52, COLORS.skyMid);
  skyGrad.addColorStop(1, COLORS.skyLow);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  const pulse = 0.88 + 0.12 * Math.sin(time * 2.1);
  const horizonGlow = ctx.createRadialGradient(w * 0.5, floorY + 30, 30, w * 0.5, floorY - 20, 620);
  horizonGlow.addColorStop(0, hexToRgba(COLORS.lavaBright, 0.34 * pulse));
  horizonGlow.addColorStop(0.42, hexToRgba(COLORS.lava, 0.22 * pulse));
  horizonGlow.addColorStop(1, 'rgba(26, 15, 46, 0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 0, w, floorY + 60);

  for (let i = 0; i < 4; i++) {
    const bandY = 82 + i * 58 + Math.sin(time * 0.45 + i * 1.6) * 8;
    ctx.fillStyle = 'rgba(20, 10, 30, 0.22)';
    ctx.beginPath();
    ctx.moveTo(0, bandY + 26);
    for (let x = 0; x <= w; x += 80) {
      const wave = Math.sin(x * 0.006 + time * (0.35 + i * 0.07) + i * 2.1) * 14;
      ctx.lineTo(x, bandY + wave);
    }
    ctx.lineTo(w, bandY + 46);
    ctx.lineTo(0, bandY + 46);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#22112d';
  ctx.beginPath();
  ctx.moveTo(0, floorY + 40);
  const farPoints = [
    [0, 360], [90, 325], [170, 345], [270, 290], [340, 290], [360, 230],
    [390, 230], [405, 305], [485, 275], [555, 315], [615, 252], [665, 252],
    [720, 312], [795, 272], [875, 305], [892, 224], [922, 224], [940, 295],
    [1035, 330], [1140, 308], [1280, 350]
  ];
  for (let i = 0; i < farPoints.length; i++) {
    ctx.lineTo(farPoints[i][0], farPoints[i][1]);
  }
  ctx.lineTo(w, floorY + 40);
  ctx.closePath();
  ctx.fill();

  const distantStacks = [375, 640, 907];
  for (let s = 0; s < distantStacks.length; s++) {
    const sx = distantStacks[s];
    const baseTop = s === 1 ? 250 : 224;
    for (let p = 0; p < 6; p++) {
      const rise = ((time * 0.38 + p * 0.17 + s * 0.31) % 1);
      const px = sx + Math.sin(time * 0.9 + p * 1.4 + s) * (12 + rise * 28) + rise * 22;
      const py = baseTop - rise * 115;
      const pr = 12 + rise * 28;
      ctx.fillStyle = `rgba(38, 20, 48, ${(1 - rise) * 0.34})`;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = '#291627';
  ctx.fillRect(280, 372, 720, 24);
  for (let i = 0; i < 6; i++) {
    const pillarX = 305 + i * 124;
    ctx.fillRect(pillarX, 396, 28, 225);
    if (i < 5) {
      ctx.beginPath();
      ctx.moveTo(pillarX + 28, 445);
      ctx.quadraticCurveTo(pillarX + 76, 396, pillarX + 124, 445);
      ctx.lineTo(pillarX + 124, 396);
      ctx.lineTo(pillarX + 28, 396);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawDistantGear(ctx, 455, 368, 46, 10, time * 0.28, '#2b1829');
  drawDistantGear(ctx, 825, 368, 46, 10, -time * 0.28, '#2b1829');

  ctx.fillStyle = '#261425';
  ctx.beginPath();
  ctx.moveTo(568, 374);
  ctx.lineTo(590, 295);
  ctx.lineTo(690, 295);
  ctx.lineTo(712, 374);
  ctx.closePath();
  ctx.fill();

  const slitGlow = 0.55 + 0.35 * Math.sin(time * 5.2);
  ctx.fillStyle = hexToRgba(COLORS.forge, slitGlow);
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(602 + i * 18, 322, 6, 22);
  }
}

function drawDistantGear(ctx, cx, cy, r, teeth, angle, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.28;
    const a2 = a0 + step * 0.55;
    const a3 = a0 + step * 0.83;
    ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
    ctx.lineTo(Math.cos(a1) * (r + 10), Math.sin(a1) * (r + 10));
    ctx.lineTo(Math.cos(a2) * (r + 10), Math.sin(a2) * (r + 10));
    ctx.lineTo(Math.cos(a3) * r, Math.sin(a3) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = COLORS.skyMid;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSingleFurnaceTower(ctx, centerX, side, time) {
  const phaseOffset = side < 0 ? 0 : 2.15;
  const flicker = 0.86 + 0.14 * (
    0.6 * Math.sin(time * 8.4 + phaseOffset) +
    0.4 * Math.sin(time * 14.7 + phaseOffset * 1.7)
  );

  ctx.save();
  ctx.translate(centerX, 0);

  const crownGlow = ctx.createRadialGradient(0, 88, 8, 0, 88, 120);
  crownGlow.addColorStop(0, hexToRgba(COLORS.lavaBright, 0.5 * flicker));
  crownGlow.addColorStop(0.45, hexToRgba(COLORS.lava, 0.25 * flicker));
  crownGlow.addColorStop(1, 'rgba(255, 90, 0, 0)');
  ctx.fillStyle = crownGlow;
  ctx.fillRect(-130, 0, 260, 210);

  for (let i = -2; i <= 2; i++) {
    const fx = i * 16;
    const fh = 32 + 16 * Math.sin(time * 10.5 + i * 1.9 + phaseOffset);
    ctx.fillStyle = i === 0 ? COLORS.lavaBright : COLORS.lava;
    ctx.beginPath();
    ctx.moveTo(fx - 13, 98);
    ctx.quadraticCurveTo(fx - 6, 98 - fh * 0.6, fx + Math.sin(time * 9 + i) * 5, 98 - fh);
    ctx.quadraticCurveTo(fx + 8, 98 - fh * 0.55, fx + 13, 98);
    ctx.closePath();
    ctx.fill();
  }

  const bodyGrad = ctx.createLinearGradient(-115, 0, 115, 0);
  bodyGrad.addColorStop(0, '#1a1d24');
  bodyGrad.addColorStop(0.3, COLORS.metal);
  bodyGrad.addColorStop(0.7, '#353a47');
  bodyGrad.addColorStop(1, '#181a21');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-62, 95);
  ctx.lineTo(62, 95);
  ctx.lineTo(76, 210);
  ctx.lineTo(106, 480);
  ctx.lineTo(122, STAGE.height);
  ctx.lineTo(-122, STAGE.height);
  ctx.lineTo(-106, 480);
  ctx.lineTo(-76, 210);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#1f222b';
  ctx.beginPath();
  ctx.moveTo(-68, 102);
  ctx.lineTo(-84, 62);
  ctx.lineTo(-52, 92);
  ctx.lineTo(52, 92);
  ctx.lineTo(84, 62);
  ctx.lineTo(68, 102);
  ctx.closePath();
  ctx.fill();

  const bandYs = [132, 206, 278, 462, 540];
  for (let b = 0; b < bandYs.length; b++) {
    const by = bandYs[b];
    const halfW = lerp(66, 112, (by - 95) / 520);
    ctx.fillStyle = '#1e212a';
    ctx.fillRect(-halfW - 5, by, (halfW + 5) * 2, 14);
    ctx.strokeStyle = 'rgba(255, 179, 71, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-halfW - 5, by, (halfW + 5) * 2, 14);

    ctx.fillStyle = '#505668';
    for (let rx = -halfW + 8; rx <= halfW - 8; rx += 22) {
      ctx.beginPath();
      ctx.arc(rx, by + 7, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const mouthW = 62;
  const mouthTop = 304;
  const mouthBot = 446;

  const mouthAura = ctx.createRadialGradient(0, 385, 18, 0, 385, 165);
  mouthAura.addColorStop(0, hexToRgba(COLORS.lavaBright, 0.62 * flicker));
  mouthAura.addColorStop(0.45, hexToRgba(COLORS.lava, 0.32 * flicker));
  mouthAura.addColorStop(1, 'rgba(255, 90, 0, 0)');
  ctx.fillStyle = mouthAura;
  ctx.beginPath();
  ctx.arc(0, 385, 165, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#171920';
  ctx.beginPath();
  ctx.moveTo(-mouthW - 14, mouthBot + 10);
  ctx.lineTo(-mouthW - 14, mouthTop + 52);
  ctx.arc(0, mouthTop + 52, mouthW + 14, Math.PI, 0, false);
  ctx.lineTo(mouthW + 14, mouthBot + 10);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-mouthW, mouthBot);
  ctx.lineTo(-mouthW, mouthTop + 52);
  ctx.arc(0, mouthTop + 52, mouthW, Math.PI, 0, false);
  ctx.lineTo(mouthW, mouthBot);
  ctx.closePath();
  ctx.clip();

  const innerGrad = ctx.createLinearGradient(0, mouthTop, 0, mouthBot);
  innerGrad.addColorStop(0, '#6b1400');
  innerGrad.addColorStop(0.45, COLORS.lava);
  innerGrad.addColorStop(0.82, COLORS.lavaBright);
  innerGrad.addColorStop(1, '#fff3e0');
  ctx.fillStyle = innerGrad;
  ctx.fillRect(-mouthW, mouthTop, mouthW * 2, mouthBot - mouthTop);

  for (let f = 0; f < 9; f++) {
    const xNorm = (f / 8) * 2 - 1;
    const fx = xNorm * (mouthW - 8);
    const wave1 = Math.sin(time * 9.2 + f * 1.35 + phaseOffset);
    const wave2 = Math.sin(time * 15.4 - f * 2.05 + phaseOffset);
    const flameH = 58 + (1 - Math.abs(xNorm) * 0.45) * 52 + (wave1 * 14 + wave2 * 8);
    const tipSway = wave1 * 9;

    ctx.fillStyle = f % 2 === 0 ? COLORS.lavaBright : COLORS.forge;
    ctx.beginPath();
    ctx.moveTo(fx - 16, mouthBot + 4);
    ctx.quadraticCurveTo(fx - 8, mouthBot - flameH * 0.55, fx + tipSway, mouthBot - flameH);
    ctx.quadraticCurveTo(fx + 10, mouthBot - flameH * 0.5, fx + 16, mouthBot + 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 243, 224, 0.78)';
    ctx.beginPath();
    ctx.moveTo(fx - 8, mouthBot + 4);
    ctx.quadraticCurveTo(fx - 3, mouthBot - flameH * 0.32, fx + tipSway * 0.5, mouthBot - flameH * 0.56);
    ctx.quadraticCurveTo(fx + 4, mouthBot - flameH * 0.3, fx + 8, mouthBot + 4);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#181a22';
  for (let gx = -44; gx <= 44; gx += 22) {
    ctx.fillRect(gx - 3.5, mouthTop, 7, 68 + ((Math.abs(gx) === 22) ? 16 : 8));
    ctx.beginPath();
    const tipY = mouthTop + 82 + ((Math.abs(gx) === 22) ? 14 : 6);
    ctx.moveTo(gx - 3.5, tipY - 12);
    ctx.lineTo(gx, tipY);
    ctx.lineTo(gx + 3.5, tipY - 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const spillGrad = ctx.createLinearGradient(0, mouthBot, 0, STAGE.height);
  spillGrad.addColorStop(0, COLORS.lavaBright);
  spillGrad.addColorStop(0.5, COLORS.lava);
  spillGrad.addColorStop(1, COLORS.lavaBright);
  ctx.fillStyle = '#161820';
  ctx.fillRect(-18, mouthBot + 4, 36, STAGE.height - mouthBot);
  ctx.fillStyle = spillGrad;
  ctx.fillRect(-11, mouthBot + 4, 22, STAGE.height - mouthBot);

  ctx.fillStyle = '#fff3e0';
  for (let d = 0; d < 5; d++) {
    const prog = ((time * 0.85 + d * 0.2 + phaseOffset * 0.1) % 1);
    const dy = lerp(mouthBot + 10, STAGE.height - 15, prog);
    const dw = 5 + 3 * Math.sin(time * 8 + d * 2);
    ctx.beginPath();
    ctx.ellipse(0, dy, dw, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = hexToRgba(COLORS.gold, 0.35 * flicker);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (side < 0) {
    ctx.moveTo(62, 95);
    ctx.lineTo(76, 210);
    ctx.lineTo(106, 480);
    ctx.lineTo(122, STAGE.height);
  } else {
    ctx.moveTo(-62, 95);
    ctx.lineTo(-76, 210);
    ctx.lineTo(-106, 480);
    ctx.lineTo(-122, STAGE.height);
  }
  ctx.stroke();

  ctx.restore();
}

function drawLavaAtBottom(ctx, time) {
  const w = STAGE.width;
  const h = STAGE.height;
  const lavaTop = STAGE.floorY + 42;

  const glowPulse = 0.88 + 0.12 * Math.sin(time * 3.1);
  const upGlow = ctx.createLinearGradient(0, STAGE.floorY - 85, 0, h);
  upGlow.addColorStop(0, 'rgba(255, 90, 0, 0)');
  upGlow.addColorStop(0.45, hexToRgba(COLORS.lava, 0.28 * glowPulse));
  upGlow.addColorStop(0.76, hexToRgba(COLORS.lava, 0.72 * glowPulse));
  upGlow.addColorStop(1, COLORS.lavaBright);
  ctx.fillStyle = upGlow;
  ctx.fillRect(0, STAGE.floorY - 85, w, h - (STAGE.floorY - 85));

  const lavaGrad = ctx.createLinearGradient(0, lavaTop - 10, 0, h);
  lavaGrad.addColorStop(0, COLORS.lavaBright);
  lavaGrad.addColorStop(0.28, COLORS.lava);
  lavaGrad.addColorStop(0.75, '#b82900');
  lavaGrad.addColorStop(1, '#ff7b00');

  ctx.fillStyle = lavaGrad;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 32) {
    const wy = lavaTop +
      Math.sin(x * 0.014 + time * 2.4) * 5 +
      Math.sin(x * 0.031 - time * 3.7) * 3;
    ctx.lineTo(x, wy);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 9; i++) {
    const vx = ((i * 157 + Math.sin(time * 0.5 + i) * 35) % (w + 120)) - 60;
    const vy = lavaTop + 18 + (i % 3) * 18 + Math.sin(time * 1.9 + i * 1.7) * 4;
    const vw = 54 + (i % 4) * 18;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(58, 16, 12, 0.65)' : hexToRgba(COLORS.lavaBright, 0.75);
    ctx.beginPath();
    ctx.ellipse(vx, vy, vw * 0.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let b = 0; b < 14; b++) {
    const bx = 55 + b * 89 + Math.sin(time * 0.9 + b * 2.3) * 18;
    const cycle = (Math.sin(time * (1.5 + (b % 4) * 0.32) + b * 1.91) + 1) * 0.5;
    const by = lavaTop + 10 + (b % 3) * 19 - cycle * 9;
    const br = 3 + cycle * 9.5;

    if (cycle < 0.86) {
      ctx.fillStyle = COLORS.lavaBright;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff3e0';
      ctx.beginPath();
      ctx.arc(bx - br * 0.28, by - br * 0.28, br * 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const popT = (cycle - 0.86) / 0.14;
      ctx.strokeStyle = hexToRgba(COLORS.lavaBright, 1 - popT);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(bx, by, br * (1 + popT * 0.9), br * 0.45 * (1 + popT * 0.9), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawChainSpan(ctx, x1, y1, x2, y2, sag, links, time, swayPhase) {
  const sway = Math.sin(time * 1.4 + swayPhase) * 4;
  for (let i = 0; i <= links; i++) {
    const t = i / links;
    const cx = lerp(x1, x2, t);
    const cy = lerp(y1, y2, t) + Math.sin(t * Math.PI) * (sag + sway);
    const nextT = Math.min(1, t + 1 / links);
    const nx = lerp(x1, x2, nextT);
    const ny = lerp(y1, y2, nextT) + Math.sin(nextT * Math.PI) * (sag + sway);
    const ang = Math.atan2(ny - cy, nx - cx);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.strokeStyle = '#191b22';
    ctx.lineWidth = 6;
    if (i % 2 === 0) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 5.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#4c5366';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    } else {
      ctx.fillStyle = COLORS.metal;
      roundRectPath(ctx, -8, -3, 16, 6, 3);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(COLORS.lava, 0.38);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawBridgePlatform(ctx, time) {
  const w = STAGE.width;
  const floorY = STAGE.floorY;

  drawChainSpan(ctx, 115, 225, 360, floorY + 6, 46, 22, time, 0.2);
  drawChainSpan(ctx, 1165, 225, 920, floorY + 6, 46, 22, time, 1.9);
  drawChainSpan(ctx, 90, 390, 215, floorY + 8, 28, 13, time, 0.8);
  drawChainSpan(ctx, 1190, 390, 1065, floorY + 8, 28, 13, time, 2.5);

  const dropXs = [250, 510, 770, 1030];
  for (let i = 0; i < dropXs.length; i++) {
    drawChainSpan(ctx, dropXs[i], floorY + 34, dropXs[i] + Math.sin(time * 1.5 + i) * 5, STAGE.height + 6, 0, 9, time, i);
  }

  ctx.fillStyle = '#1e2129';
  ctx.fillRect(0, floorY + 24, w, 18);

  ctx.strokeStyle = '#252934';
  ctx.lineWidth = 10;
  for (let ax = 80; ax < w; ax += 224) {
    ctx.beginPath();
    ctx.moveTo(ax, floorY + 72);
    ctx.quadraticCurveTo(ax + 112, floorY + 26, ax + 224, floorY + 72);
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = hexToRgba(COLORS.lava, 0.45);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ax + 8, floorY + 74);
    ctx.quadraticCurveTo(ax + 112, floorY + 30, ax + 216, floorY + 74);
    ctx.stroke();
    ctx.restore();
  }

  const deckGrad = ctx.createLinearGradient(0, floorY - 6, 0, floorY + 28);
  deckGrad.addColorStop(0, COLORS.bridgeEdge);
  deckGrad.addColorStop(0.26, COLORS.bridge);
  deckGrad.addColorStop(1, '#2b1c15');
  ctx.fillStyle = deckGrad;
  ctx.fillRect(0, floorY - 4, w, 30);

  ctx.fillStyle = hexToRgba(COLORS.gold, 0.25);
  ctx.fillRect(0, floorY - 4, w, 3);

  const plankCount = 32;
  const plankW = w / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const px = i * plankW;
    const toneShift = ((i * 7) % 3) - 1;
    ctx.fillStyle = toneShift > 0
      ? 'rgba(255, 210, 160, 0.06)'
      : toneShift < 0
        ? 'rgba(12, 6, 4, 0.18)'
        : 'rgba(0, 0, 0, 0)';
    if (toneShift !== 0) {
      ctx.fillRect(px + 2, floorY - 3, plankW - 4, 24);
    }

    ctx.fillStyle = '#20130d';
    ctx.fillRect(px, floorY - 4, 3, 28);

    const seamGlow = 0.2 + 0.16 * Math.sin(time * 3.5 + i * 0.9);
    ctx.fillStyle = hexToRgba(COLORS.lava, seamGlow);
    ctx.fillRect(px + 1, floorY + 12, 1.5, 12);

    ctx.strokeStyle = 'rgba(32, 18, 12, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px + 6, floorY + 7 + (i % 2) * 4);
    ctx.lineTo(px + plankW - 5, floorY + 8 + ((i + 1) % 2) * 3);
    ctx.stroke();
  }

  const girderY = floorY + 21;
  const girderGrad = ctx.createLinearGradient(0, girderY, 0, girderY + 18);
  girderGrad.addColorStop(0, '#3a404f');
  girderGrad.addColorStop(0.5, COLORS.metal);
  girderGrad.addColorStop(1, '#191b22');
  ctx.fillStyle = girderGrad;
  ctx.fillRect(0, girderY, w, 18);

  ctx.fillStyle = hexToRgba(COLORS.lava, 0.58);
  ctx.fillRect(0, girderY + 16, w, 2.5);

  for (let rx = 20; rx < w; rx += 40) {
    if (rx % 160 === 20) {
      ctx.fillStyle = '#222630';
      ctx.fillRect(rx - 9, girderY - 2, 18, 20);
    }
    const rivetYs = [girderY + 5, girderY + 13];
    for (let j = 0; j < rivetYs.length; j++) {
      const ry = rivetYs[j];
      ctx.fillStyle = '#12141a';
      ctx.beginPath();
      ctx.arc(rx, ry + 1, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#5d657a';
      ctx.beginPath();
      ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = hexToRgba(COLORS.gold, 0.65);
      ctx.beginPath();
      ctx.arc(rx - 0.8, ry - 0.8, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawWallBrazierPost(ctx, STAGE.leftWall - 18, floorY, time, 0);
  drawWallBrazierPost(ctx, STAGE.rightWall + 18, floorY, time, 1.7);
}

function drawWallBrazierPost(ctx, x, floorY, time, phase) {
  ctx.save();
  ctx.translate(x, floorY);

  ctx.fillStyle = '#1d2028';
  roundRectPath(ctx, -15, -66, 30, 68, 4);
  ctx.fill();
  ctx.strokeStyle = '#474e61';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = COLORS.gold;
  ctx.fillRect(-16, -48, 32, 5);
  ctx.fillRect(-17, -14, 34, 5);

  ctx.fillStyle = COLORS.metal;
  ctx.beginPath();
  ctx.moveTo(-22, -66);
  ctx.lineTo(22, -66);
  ctx.lineTo(14, -52);
  ctx.lineTo(-14, -52);
  ctx.closePath();
  ctx.fill();

  const fl = 0.85 + 0.15 * Math.sin(time * 11 + phase);
  const glow = ctx.createRadialGradient(0, -76, 4, 0, -76, 48);
  glow.addColorStop(0, hexToRgba(COLORS.lavaBright, 0.65 * fl));
  glow.addColorStop(0.5, hexToRgba(COLORS.lava, 0.28 * fl));
  glow.addColorStop(1, 'rgba(255, 90, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -76, 48, 0, Math.PI * 2);
  ctx.fill();

  for (let i = -1; i <= 1; i++) {
    const fh = (i === 0 ? 28 : 19) + Math.sin(time * 12 + i * 2.2 + phase) * 5;
    ctx.fillStyle = i === 0 ? COLORS.lavaBright : COLORS.lava;
    ctx.beginPath();
    ctx.moveTo(i * 7 - 8, -66);
    ctx.quadraticCurveTo(i * 7 - 3, -66 - fh * 0.6, i * 6 + Math.sin(time * 9 + i) * 3, -66 - fh);
    ctx.quadraticCurveTo(i * 7 + 4, -66 - fh * 0.55, i * 7 + 8, -66);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawStage(ctx, time) {
  drawSkyAndDistantSilhouettes(ctx, time);
  drawSingleFurnaceTower(ctx, 175, -1, time);
  drawSingleFurnaceTower(ctx, STAGE.width - 175, 1, time);
  drawLavaAtBottom(ctx, time);
  drawBridgePlatform(ctx, time);
}

function drawTaperedLimb(ctx, x1, y1, x2, y2, w1, w2, fill, outline = '#140d12') {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.beginPath();
  ctx.moveTo(x1 + nx * w1 * 0.5, y1 + ny * w1 * 0.5);
  ctx.lineTo(x2 + nx * w2 * 0.5, y2 + ny * w2 * 0.5);
  ctx.arc(x2, y2, w2 * 0.5, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
  ctx.lineTo(x1 - nx * w1 * 0.5, y1 - ny * w1 * 0.5);
  ctx.arc(x1, y1, w1 * 0.5, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
  ctx.closePath();

  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

function computeFighterPose(f, isVesk, time) {
  const sf = f.stateFrame || 0;
  const state = f.state || 'idle';
  const move = f.move || 'light';
  const phase = f.movePhase || 'active';

  const baseHipY = isVesk ? -88 : -92;
  const torsoLen = isVesk ? 54 : 58;

  const pose = {
    hipX: 0,
    hipY: baseHipY,
    torsoLean: 0.05,
    headTilt: 0,
    backFootX: -22,
    backFootY: 0,
    frontFootX: 24,
    frontFootY: 0,
    kneeLift: 0,
    frontHandX: isVesk ? 30 : 24,
    frontHandY: isVesk ? -114 : -112,
    backHandX: isVesk ? -16 : -4,
    backHandY: isVesk ? -118 : -98,
    weaponAngle: isVesk ? -0.18 : -0.68,
    offWeaponAngle: 2.55,
    offHandX: -20,
    offHandY: -122,
    swingArc: null,
    guardShield: false,
    koProgress: 0,
    torsoLen
  };

  if (state === 'idle') {
    const bob = Math.sin(time * 4.2) * 3.5;
    const breathe = Math.cos(time * 4.2) * 0.03;
    pose.hipY = baseHipY + bob;
    pose.torsoLean = (isVesk ? 0.08 : 0.05) + breathe;
    pose.frontHandY += bob * 1.15;
    pose.backHandY += bob * 1.05;
    pose.offHandY += bob * 1.1;
    pose.weaponAngle += Math.sin(time * 4.2) * 0.04;
    pose.offWeaponAngle += Math.cos(time * 4.2) * 0.05;
  } else if (state === 'walk') {
    const dir = (f.vx || 0) * (f.facing || 1) < -0.1 ? -1 : 1;
    const cycle = sf * 0.24 * dir;
    const stride = Math.sin(cycle) * (isVesk ? 26 : 22);
    const liftA = Math.max(0, -Math.cos(cycle)) * 12;
    const liftB = Math.max(0, Math.cos(cycle)) * 12;
    pose.hipY = baseHipY - Math.abs(Math.sin(cycle)) * 4;
    pose.torsoLean = dir > 0 ? 0.14 : -0.06;
    pose.backFootX = -8 - stride;
    pose.backFootY = -liftA;
    pose.frontFootX = 10 + stride;
    pose.frontFootY = -liftB;
    pose.frontHandX += Math.sin(cycle) * -6;
    pose.frontHandY += Math.abs(Math.cos(cycle)) * 3;
    pose.backHandX += Math.sin(cycle) * -4;
    pose.offHandX = -18 + Math.sin(cycle) * 8;
  } else if (state === 'jump') {
    const vy = f.vy || 0;
    const airborneTilt = clamp(vy * 0.012, -0.18, 0.22);
    pose.hipY = baseHipY + 14;
    pose.torsoLean = 0.14 + airborneTilt;
    pose.backFootX = -18;
    pose.backFootY = -30;
    pose.frontFootX = 18;
    pose.frontFootY = -38;
    pose.kneeLift = 18;
    pose.frontHandX = isVesk ? 28 : 20;
    pose.frontHandY = -126;
    pose.backHandX = -8;
    pose.backHandY = -112;
    pose.weaponAngle = isVesk ? 0.18 : -0.95;
    pose.offWeaponAngle = 2.75;
  } else if (state === 'crouch') {
    pose.hipY = baseHipY + 36;
    pose.torsoLean = 0.28;
    pose.backFootX = -26;
    pose.frontFootX = 28;
    pose.frontHandX = isVesk ? 30 : 26;
    pose.frontHandY = pose.hipY - 26;
    pose.backHandX = -2;
    pose.backHandY = pose.hipY - 18;
    pose.offHandX = -16;
    pose.offHandY = pose.hipY - 28;
    pose.weaponAngle = isVesk ? 0.04 : -0.35;
    pose.offWeaponAngle = 2.88;
  } else if (state === 'block' || state === 'blockstun') {
    const recoil = state === 'blockstun' ? 1 : 0;
    const jolt = recoil ? Math.sin(sf * 1.6) * 2.5 : 0;
    pose.hipX = recoil ? -8 + jolt : -3;
    pose.hipY = baseHipY + (recoil ? 8 : 5);
    pose.torsoLean = recoil ? -0.15 : -0.06;
    pose.headTilt = 0.12;
    pose.backFootX = -30;
    pose.frontFootX = 18;
    pose.guardShield = true;

    if (isVesk) {
      pose.frontHandX = 24;
      pose.frontHandY = -126;
      pose.weaponAngle = -1.18;
      pose.offHandX = 20;
      pose.offHandY = -112;
      pose.offWeaponAngle = -2.02;
    } else {
      pose.frontHandX = 28;
      pose.frontHandY = -132;
      pose.backHandX = 24;
      pose.backHandY = -94;
      pose.weaponAngle = -1.48;
    }
  } else if (state === 'hitstun') {
    const shake = sf < 8 ? Math.sin(sf * 2.4) * 4 : 0;
    pose.hipX = -12 + shake;
    pose.hipY = baseHipY + 8;
    pose.torsoLean = -0.38;
    pose.headTilt = -0.28;
    pose.backFootX = -28;
    pose.frontFootX = 20;
    pose.frontFootY = -6;
    pose.frontHandX = 6;
    pose.frontHandY = -134;
    pose.backHandX = -26;
    pose.backHandY = -118;
    pose.offHandX = -32;
    pose.offHandY = -128;
    pose.weaponAngle = -2.05;
    pose.offWeaponAngle = 2.25;
  } else if (state === 'ko') {
    pose.koProgress = clamp(sf < 1 ? 1 : sf / 10, 0.82, 1);
  } else if (state === 'win') {
    const pulse = Math.sin(time * 4.5) * 4;
    pose.hipY = baseHipY - 2;
    pose.torsoLean = -0.08;
    pose.headTilt = -0.12;
    pose.backFootX = -24;
    pose.frontFootX = 24;
    if (isVesk) {
      pose.frontHandX = 14;
      pose.frontHandY = -168 + pulse;
      pose.weaponAngle = -Math.PI * 0.5;
      pose.offHandX = -24;
      pose.offHandY = -112;
      pose.offWeaponAngle = 2.35;
    } else {
      pose.frontHandX = 8;
      pose.frontHandY = -172 + pulse;
      pose.backHandX = -6;
      pose.backHandY = -148 + pulse;
      pose.weaponAngle = -Math.PI * 0.52;
    }
  } else if (state === 'attack') {
    const pRamp = 1 - Math.exp(-sf * 0.34);
    if (move === 'light') {
      if (phase === 'startup') {
        pose.torsoLean = -0.06;
        pose.frontHandX = lerp(20, 4, pRamp);
        pose.frontHandY = -118;
        pose.backHandX = -18;
        pose.backHandY = -114;
        pose.weaponAngle = isVesk ? -0.04 : -0.12;
      } else if (phase === 'active') {
        pose.hipX = 10;
        pose.torsoLean = 0.24;
        pose.frontFootX = 36;
        pose.frontHandX = isVesk ? 58 : 48;
        pose.frontHandY = -118;
        pose.backHandX = isVesk ? -18 : 16;
        pose.backHandY = -116;
        pose.weaponAngle = 0.02;
        pose.offHandX = -28;
        pose.offHandY = -124;
        pose.offWeaponAngle = 2.85;
        pose.swingArc = {
          type: 'thrust',
          x: isVesk ? 132 : 115,
          y: -118,
          len: isVesk ? 98 : 78,
          special: false
        };
      } else {
        pose.hipX = lerp(10, 0, pRamp);
        pose.torsoLean = lerp(0.24, 0.06, pRamp);
        pose.frontFootX = lerp(36, 24, pRamp);
        pose.frontHandX = lerp(isVesk ? 58 : 48, 26, pRamp);
        pose.frontHandY = -116;
        pose.backHandX = lerp(12, -4, pRamp);
        pose.backHandY = -104;
        pose.weaponAngle = lerp(0.02, isVesk ? -0.18 : -0.58, pRamp);
      }
    } else if (move === 'heavy') {
      if (phase === 'startup') {
        pose.hipX = -6;
        pose.torsoLean = lerp(0.05, -0.26, pRamp);
        pose.frontHandX = lerp(22, -14, pRamp);
        pose.frontHandY = lerp(-114, -172, pRamp);
        pose.backHandX = lerp(-4, -26, pRamp);
        pose.backHandY = lerp(-98, -152, pRamp);
        pose.weaponAngle = lerp(-0.8, -2.38, pRamp);
        pose.offHandX = -10;
        pose.offHandY = -164;
        pose.offWeaponAngle = -2.15;
      } else if (phase === 'active') {
        pose.hipX = 14;
        pose.hipY = baseHipY + 8;
        pose.torsoLean = 0.38;
        pose.frontFootX = 40;
        pose.frontHandX = 46;
        pose.frontHandY = -92;
        pose.backHandX = 20;
        pose.backHandY = -102;
        pose.weaponAngle = 0.34;
        pose.offHandX = 36;
        pose.offHandY = -106;
        pose.offWeaponAngle = 0.16;
        pose.swingArc = {
          type: 'arc',
          cx: 12,
          cy: -120,
          radius: isVesk ? 128 : 134,
          startAngle: -2.25,
          endAngle: 0.42,
          width: isVesk ? 22 : 32,
          special: false
        };
      } else {
        pose.hipX = lerp(14, 2, pRamp);
        pose.hipY = lerp(baseHipY + 8, baseHipY, pRamp);
        pose.torsoLean = lerp(0.38, 0.08, pRamp);
        pose.frontFootX = lerp(40, 24, pRamp);
        pose.frontHandX = lerp(46, 26, pRamp);
        pose.frontHandY = lerp(-92, -112, pRamp);
        pose.backHandX = lerp(20, -4, pRamp);
        pose.backHandY = lerp(-102, -98, pRamp);
        pose.weaponAngle = lerp(0.34, isVesk ? -0.18 : -0.68, pRamp);
      }
    } else if (move === 'sweep') {
      pose.hipY = baseHipY + 42;
      pose.backFootX = -28;
      pose.frontFootX = 38;
      if (phase === 'startup') {
        pose.torsoLean = 0.22;
        pose.frontHandX = -6;
        pose.frontHandY = -58;
        pose.backHandX = -22;
        pose.backHandY = -62;
        pose.weaponAngle = 2.45;
      } else if (phase === 'active') {
        pose.hipX = 16;
        pose.torsoLean = 0.44;
        pose.frontFootX = 46;
        pose.frontHandX = 46;
        pose.frontHandY = -44;
        pose.backHandX = 18;
        pose.backHandY = -52;
        pose.weaponAngle = 0.16;
        pose.offHandX = -18;
        pose.offHandY = -74;
        pose.offWeaponAngle = 2.75;
        pose.swingArc = {
          type: 'sweep',
          cx: 18,
          cy: -26,
          rx: isVesk ? 138 : 126,
          ry: 24,
          special: false
        };
      } else {
        pose.hipX = lerp(16, 0, pRamp);
        pose.hipY = lerp(baseHipY + 42, baseHipY + 24, pRamp);
        pose.torsoLean = lerp(0.44, 0.2, pRamp);
        pose.frontHandX = lerp(46, 26, pRamp);
        pose.frontHandY = lerp(-44, -76, pRamp);
        pose.backHandX = lerp(18, -2, pRamp);
        pose.backHandY = lerp(-52, -72, pRamp);
        pose.weaponAngle = lerp(0.16, -0.25, pRamp);
      }
    } else {
      if (phase === 'startup') {
        pose.hipX = -10;
        pose.hipY = baseHipY + 10;
        pose.torsoLean = -0.28;
        pose.frontHandX = -16;
        pose.frontHandY = isVesk ? -124 : -164;
        pose.backHandX = -28;
        pose.backHandY = isVesk ? -114 : -144;
        pose.offHandX = -20;
        pose.offHandY = -106;
        pose.weaponAngle = isVesk ? -0.18 : -2.45;
        pose.offWeaponAngle = isVesk ? -0.12 : -2.45;
      } else if (phase === 'active') {
        pose.hipX = 22;
        pose.hipY = baseHipY + 6;
        pose.torsoLean = 0.42;
        pose.frontFootX = 46;
        pose.backFootX = -32;
        if (isVesk) {
          pose.frontHandX = 62;
          pose.frontHandY = -114;
          pose.weaponAngle = -0.02;
          pose.offHandX = 52;
          pose.offHandY = -96;
          pose.offWeaponAngle = 0.04;
          pose.swingArc = {
            type: 'specialThrust',
            x: 155,
            y: -106,
            len: 165,
            special: true
          };
        } else {
          pose.frontHandX = 52;
          pose.frontHandY = -98;
          pose.backHandX = 26;
          pose.backHandY = -106;
          pose.weaponAngle = 0.18;
          pose.swingArc = {
            type: 'arc',
            cx: 16,
            cy: -116,
            radius: 148,
            startAngle: -2.55,
            endAngle: 0.55,
            width: 46,
            special: true
          };
        }
      } else {
        pose.hipX = lerp(22, 2, pRamp);
        pose.torsoLean = lerp(0.42, 0.08, pRamp);
        pose.frontFootX = lerp(46, 24, pRamp);
        pose.frontHandX = lerp(54, 26, pRamp);
        pose.frontHandY = lerp(-102, -112, pRamp);
        pose.backHandX = lerp(24, -4, pRamp);
        pose.backHandY = lerp(-106, -98, pRamp);
        pose.weaponAngle = lerp(0.12, isVesk ? -0.18 : -0.68, pRamp);
      }
    }
  }

  return pose;
}

function solveKnee(hipX, hipY, footX, footY, thighLen, shinLen) {
  const dx = footX - hipX;
  const dy = footY - hipY;
  const dist = clamp(Math.hypot(dx, dy), 12, thighLen + shinLen - 2);
  const baseAng = Math.atan2(dy, dx);
  const cosAngle = clamp(
    (thighLen * thighLen + dist * dist - shinLen * shinLen) / (2 * thighLen * dist),
    -1,
    1
  );
  const kneeAng = baseAng - Math.acos(cosAngle);
  return {
    x: hipX + Math.cos(kneeAng) * thighLen,
    y: hipY + Math.sin(kneeAng) * thighLen
  };
}

function solveElbow(shX, shY, handX, handY, upperLen, foreLen, bendDir = 1) {
  const dx = handX - shX;
  const dy = handY - shY;
  const dist = clamp(Math.hypot(dx, dy), 10, upperLen + foreLen - 1);
  const baseAng = Math.atan2(dy, dx);
  const cosAngle = clamp(
    (upperLen * upperLen + dist * dist - foreLen * foreLen) / (2 * upperLen * dist),
    -1,
    1
  );
  const elbowAng = baseAng + bendDir * Math.acos(cosAngle);
  return {
    x: shX + Math.cos(elbowAng) * upperLen,
    y: shY + Math.sin(elbowAng) * upperLen
  };
}

function drawWeaponEmberHints(ctx, tipX, tipY, colors, time) {
  for (let i = 0; i < 8; i++) {
    const cycle = (time * (1.55 + (i % 3) * 0.35) + i * 0.137) % 1;
    const angle = i * 0.92 + time * 3.1;
    const ex = tipX + Math.cos(angle) * (10 + cycle * 22);
    const ey = tipY - cycle * 38 + Math.sin(angle * 1.5) * 8;
    const r = (1 - cycle) * 4.2 + 1.2;

    ctx.fillStyle = i % 2 === 0 ? '#fff3e0' : colors.trim;
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(ex, ey, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
}

function drawBramHammer(ctx, handX, handY, angle, colors, forgeRatio, forgeFull, time) {
  const headDist = 76;
  const pommelDist = -52;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const headX = handX + cosA * headDist;
  const headY = handY + sinA * headDist;

  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(angle);

  if (forgeRatio > 0.01) {
    const pulse = forgeFull ? (0.85 + 0.15 * Math.sin(time * 12)) : 1;
    const auraR = (28 + forgeRatio * 38) * pulse;
    const aura = ctx.createRadialGradient(headDist, 0, 6, headDist, 0, auraR);
    aura.addColorStop(0, hexToRgba('#fff3e0', 0.45 * forgeRatio * pulse));
    aura.addColorStop(0.45, hexToRgba(colors.glow, (0.35 + 0.45 * forgeRatio) * pulse));
    aura.addColorStop(1, hexToRgba(colors.glow, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(headDist, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#4a2c1d';
  ctx.strokeStyle = '#140c08';
  ctx.lineWidth = 2.4;
  roundRectPath(ctx, pommelDist, -5, headDist + 6 - pommelDist, 10, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colors.trim;
  ctx.fillRect(pommelDist - 4, -7.5, 9, 15);
  ctx.fillRect(-12, -5.5, 5, 11);
  ctx.fillRect(24, -5.5, 5, 11);

  ctx.save();
  ctx.translate(headDist, 0);
  if (forgeRatio > 0.05) {
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 8 + forgeRatio * 22;
  }

  ctx.fillStyle = '#2d313d';
  ctx.strokeStyle = '#12141a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-18, -24);
  ctx.lineTo(18, -24);
  ctx.lineTo(23, -17);
  ctx.lineTo(23, 17);
  ctx.lineTo(18, 24);
  ctx.lineTo(-18, 24);
  ctx.lineTo(-23, 17);
  ctx.lineTo(-23, -17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#50576b';
  ctx.fillRect(-16, -27, 32, 5);
  ctx.fillRect(-16, 22, 32, 5);

  ctx.fillStyle = colors.trim;
  ctx.fillRect(-23, -4, 46, 8);

  if (forgeRatio > 0.01) {
    ctx.fillStyle = hexToRgba(colors.glow, 0.22 + 0.65 * forgeRatio);
    roundRectPath(ctx, -20, -22, 40, 44, 4);
    ctx.fill();

    ctx.strokeStyle = forgeFull ? '#fff3e0' : hexToRgba(colors.trim, 0.35 + 0.65 * forgeRatio);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-11, -15);
    ctx.lineTo(11, -15);
    ctx.moveTo(0, -15);
    ctx.lineTo(0, 15);
    ctx.moveTo(-11, 15);
    ctx.lineTo(11, 15);
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();

  if (forgeFull) {
    drawWeaponEmberHints(ctx, headX, headY, colors, time);
  }
}

function drawVeskSpear(ctx, handX, handY, angle, colors, forgeRatio, forgeFull, time, isPrimary) {
  const tipDist = isPrimary ? 86 : 74;
  const buttDist = -52;
  const bladeLen = 36;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const tipX = handX + cosA * (tipDist + bladeLen * 0.5);
  const tipY = handY + sinA * (tipDist + bladeLen * 0.5);

  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(angle);

  if (forgeRatio > 0.01) {
    const pulse = forgeFull ? (0.85 + 0.15 * Math.sin(time * 13 + (isPrimary ? 0 : 1.5))) : 1;
    const auraR = (22 + forgeRatio * 30) * pulse;
    const aura = ctx.createRadialGradient(tipDist + 14, 0, 3, tipDist + 14, 0, auraR);
    aura.addColorStop(0, hexToRgba('#ffffff', 0.45 * forgeRatio * pulse));
    aura.addColorStop(0.5, hexToRgba(colors.glow, (0.32 + 0.48 * forgeRatio) * pulse));
    aura.addColorStop(1, hexToRgba(colors.glow, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(tipDist + 14, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  const tasselWave = Math.sin(time * 11 + (isPrimary ? 0 : 2)) * 5;
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tipDist - 6, 2);
  ctx.quadraticCurveTo(tipDist - 18, 12 + tasselWave, tipDist - 28, 8 + tasselWave * 1.3);
  ctx.stroke();

  ctx.fillStyle = '#1f3640';
  ctx.strokeStyle = '#0c161c';
  ctx.lineWidth = 2;
  roundRectPath(ctx, buttDist, -3, tipDist - buttDist, 6, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colors.trim;
  ctx.fillRect(-8, -3.5, 14, 7);
  ctx.beginPath();
  ctx.moveTo(buttDist, -3.5);
  ctx.lineTo(buttDist - 10, 0);
  ctx.lineTo(buttDist, 3.5);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(tipDist, 0);
  if (forgeRatio > 0.05) {
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 7 + forgeRatio * 20;
  }

  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.moveTo(-4, -9);
  ctx.lineTo(6, -3);
  ctx.lineTo(6, 3);
  ctx.lineTo(-4, 9);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#b9d8e2';
  ctx.strokeStyle = '#102129';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(12, -8.5);
  ctx.lineTo(bladeLen, 0);
  ctx.lineTo(12, 8.5);
  ctx.lineTo(0, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (forgeRatio > 0.01) {
    ctx.fillStyle = hexToRgba(colors.glow, 0.25 + 0.65 * forgeRatio);
    ctx.beginPath();
    ctx.moveTo(2, -3.5);
    ctx.lineTo(12, -7.5);
    ctx.lineTo(bladeLen - 1, 0);
    ctx.lineTo(12, 7.5);
    ctx.lineTo(2, 3.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = forgeFull ? '#ffffff' : colors.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(3, 0);
    ctx.lineTo(bladeLen - 4, 0);
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();

  if (forgeFull && isPrimary) {
    drawWeaponEmberHints(ctx, tipX, tipY, colors, time);
  }
}

function drawAttackSwingTrail(ctx, swingArc, colors, forgeRatio, time) {
  if (!swingArc) return;
  ctx.save();
  const boost = swingArc.special ? 1 : 0.6 + 0.4 * forgeRatio;

  if (swingArc.type === 'arc') {
    const steps = swingArc.special ? 3 : 2;
    for (let s = 0; s < steps; s++) {
      ctx.strokeStyle = s === steps - 1
        ? hexToRgba('#fff3e0', 0.85 * boost)
        : hexToRgba(s === 0 ? colors.glow : colors.trim, (0.45 + s * 0.22) * boost);
      ctx.lineWidth = swingArc.width * (1 - s * 0.34);
      ctx.lineCap = 'round';
      if (swingArc.special) {
        ctx.shadowColor = colors.glow;
        ctx.shadowBlur = 22;
      }
      ctx.beginPath();
      ctx.arc(
        swingArc.cx,
        swingArc.cy,
        swingArc.radius - s * 6,
        swingArc.startAngle + s * 0.22,
        swingArc.endAngle
      );
      ctx.stroke();
    }
    if (swingArc.special) {
      const tipX = swingArc.cx + Math.cos(swingArc.endAngle) * swingArc.radius;
      const tipY = swingArc.cy + Math.sin(swingArc.endAngle) * swingArc.radius;
      const burst = ctx.createRadialGradient(tipX, tipY, 4, tipX, tipY, 54);
      burst.addColorStop(0, '#fff3e0');
      burst.addColorStop(0.45, hexToRgba(colors.glow, 0.8));
      burst.addColorStop(1, hexToRgba(colors.glow, 0));
      ctx.fillStyle = burst;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 54, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (swingArc.type === 'thrust' || swingArc.type === 'specialThrust') {
    const isSpec = swingArc.type === 'specialThrust';
    if (isSpec) {
      ctx.shadowColor = colors.glow;
      ctx.shadowBlur = 24;
    }
    const startX = swingArc.x - swingArc.len;
    const grad = ctx.createLinearGradient(startX, swingArc.y, swingArc.x + 28, swingArc.y);
    grad.addColorStop(0, hexToRgba(colors.glow, 0));
    grad.addColorStop(0.55, hexToRgba(colors.glow, isSpec ? 0.85 : 0.65));
    grad.addColorStop(1, '#ffffff');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(startX, swingArc.y - (isSpec ? 22 : 10));
    ctx.lineTo(swingArc.x + 30, swingArc.y);
    ctx.lineTo(startX, swingArc.y + (isSpec ? 22 : 10));
    ctx.closePath();
    ctx.fill();

    if (isSpec) {
      ctx.strokeStyle = hexToRgba(colors.trim, 0.85);
      ctx.lineWidth = 3;
      for (let r = 0; r < 4; r++) {
        const rx = startX + 32 + r * 34 + ((time * 180) % 24);
        ctx.beginPath();
        ctx.ellipse(rx, swingArc.y, 9, 24 - r * 3, 0.15, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (swingArc.type === 'sweep') {
    ctx.strokeStyle = hexToRgba(colors.glow, 0.72);
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(swingArc.cx, swingArc.cy, swingArc.rx, swingArc.ry, 0, -0.35, 1.45);
    ctx.stroke();

    ctx.strokeStyle = hexToRgba('#fff3e0', 0.82);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(swingArc.cx, swingArc.cy, swingArc.rx - 4, swingArc.ry - 3, 0, -0.15, 1.35);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBramCharacter(ctx, f, pose, colors, forgeRatio, forgeFull, time) {
  if (pose.koProgress > 0) {
    ctx.save();
    ctx.translate(0, -14);
    drawBramHammer(ctx, -46, 2, -2.96, colors, forgeRatio, forgeFull, time);
    drawTaperedLimb(ctx, -10, -6, 56, 2, 24, 20, '#3a221b');
    drawTaperedLimb(ctx, -4, 2, 66, 6, 24, 20, '#4a2c22');
    ctx.fillStyle = '#252833';
    roundRectPath(ctx, 54, -14, 22, 24, 4);
    ctx.fill();
    ctx.fillStyle = colors.body;
    ctx.strokeStyle = '#140c0a';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -64, -26, 74, 34, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.trim;
    ctx.fillRect(-16, -26, 7, 34);
    drawTaperedLimb(ctx, -48, -8, -82, 4, 20, 16, colors.skin);
    ctx.fillStyle = '#2b2f3a';
    ctx.beginPath();
    ctx.arc(-74, -14, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d9cfb8';
    ctx.beginPath();
    ctx.moveTo(-78, -26);
    ctx.quadraticCurveTo(-94, -44, -84, -50);
    ctx.quadraticCurveTo(-76, -38, -70, -28);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  const hipX = pose.hipX;
  const hipY = pose.hipY;
  const shoulderX = hipX + Math.sin(pose.torsoLean) * pose.torsoLen;
  const shoulderY = hipY - Math.cos(pose.torsoLean) * pose.torsoLen;

  const thighLen = 46;
  const shinLen = 46;
  const backKnee = solveKnee(hipX - 10, hipY, pose.backFootX, pose.backFootY, thighLen, shinLen);
  const frontKnee = solveKnee(hipX + 10, hipY, pose.frontFootX, pose.frontFootY, thighLen, shinLen);

  drawTaperedLimb(ctx, hipX - 10, hipY, backKnee.x, backKnee.y, 26, 21, '#3b2119');
  drawTaperedLimb(ctx, backKnee.x, backKnee.y, pose.backFootX, pose.backFootY - 8, 21, 18, '#2b2e39');
  ctx.fillStyle = '#22252e';
  ctx.strokeStyle = '#121318';
  ctx.lineWidth = 2.2;
  roundRectPath(ctx, pose.backFootX - 12, pose.backFootY - 14, 30, 14, 5);
  ctx.fill();
  ctx.stroke();

  const backShX = shoulderX - 18;
  const backShY = shoulderY + 6;
  const backElbow = solveElbow(backShX, backShY, pose.backHandX, pose.backHandY, 34, 32, 1);
  drawTaperedLimb(ctx, backShX, backShY, backElbow.x, backElbow.y, 21, 17, '#c7936b');
  drawTaperedLimb(ctx, backElbow.x, backElbow.y, pose.backHandX, pose.backHandY, 18, 15, '#2b2f3a');

  drawTaperedLimb(ctx, hipX + 10, hipY, frontKnee.x, frontKnee.y, 27, 22, '#522b20');
  drawTaperedLimb(ctx, frontKnee.x, frontKnee.y, pose.frontFootX, pose.frontFootY - 8, 22, 19, '#323644');
  ctx.fillStyle = '#272b36';
  roundRectPath(ctx, pose.frontFootX - 12, pose.frontFootY - 15, 32, 15, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colors.trim;
  ctx.fillRect(pose.frontFootX + 8, pose.frontFootY - 10, 11, 6);

  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(pose.torsoLean);

  ctx.fillStyle = colors.skin;
  ctx.strokeStyle = '#160d0a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-26, 2);
  ctx.lineTo(-42, -pose.torsoLen + 4);
  ctx.quadraticCurveTo(0, -pose.torsoLen - 10, 42, -pose.torsoLen + 4);
  ctx.lineTo(28, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colors.body;
  ctx.beginPath();
  ctx.moveTo(-24, 4);
  ctx.lineTo(-30, -pose.torsoLen + 14);
  ctx.lineTo(32, -pose.torsoLen + 14);
  ctx.lineTo(26, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#5c1f12';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-22, -pose.torsoLen + 16);
  ctx.lineTo(-30, -pose.torsoLen + 2);
  ctx.moveTo(22, -pose.torsoLen + 16);
  ctx.lineTo(30, -pose.torsoLen + 2);
  ctx.stroke();

  ctx.fillStyle = '#323746';
  ctx.beginPath();
  ctx.arc(34, -pose.torsoLen + 8, 15, Math.PI * 0.85, Math.PI * 2.15);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  const apronSway = Math.sin(time * 4 + (f.vx || 0) * 0.1) * 2.5;
  ctx.fillStyle = colors.body;
  ctx.strokeStyle = '#160d0a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-26, 0);
  ctx.lineTo(27, 0);
  ctx.lineTo(31 + apronSway, 42);
  ctx.lineTo(-27 + apronSway, 42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-25 + apronSway, 38);
  ctx.lineTo(29 + apronSway, 38);
  ctx.stroke();

  ctx.fillStyle = '#261814';
  ctx.fillRect(-28, -5, 56, 10);
  ctx.fillStyle = colors.trim;
  roundRectPath(ctx, -2, -7, 16, 14, 2);
  ctx.fill();

  ctx.save();
  ctx.translate(2, -pose.torsoLen - 8);
  ctx.rotate(pose.headTilt);

  ctx.fillStyle = '#3d1d14';
  ctx.strokeStyle = '#140a08';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-8, 2);
  ctx.lineTo(18, 0);
  ctx.lineTo(22, 20);
  ctx.lineTo(10, 28);
  ctx.lineTo(-2, 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colors.trim;
  ctx.fillRect(6, 17, 10, 4);

  ctx.fillStyle = '#cbbba0';
  ctx.strokeStyle = '#1a1410';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-10, -14);
  ctx.quadraticCurveTo(-34, -22, -30, -44);
  ctx.quadraticCurveTo(-20, -28, -2, -20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#2d323e';
  ctx.strokeStyle = '#111319';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, -8, 19, Math.PI, 0, false);
  ctx.lineTo(19, 6);
  ctx.lineTo(-18, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colors.trim;
  ctx.fillRect(-19, -8, 39, 5);
  ctx.fillRect(12, -8, 6, 14);

  ctx.fillStyle = forgeFull ? '#fff3e0' : colors.glow;
  ctx.fillRect(3, -3, 10, 3.5);

  ctx.fillStyle = '#efe0c4';
  ctx.strokeStyle = '#1a1410';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(4, -14);
  ctx.quadraticCurveTo(28, -20, 34, -44);
  ctx.quadraticCurveTo(18, -32, -4, -20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
  ctx.restore();

  drawBramHammer(ctx, pose.frontHandX, pose.frontHandY, pose.weaponAngle, colors, forgeRatio, forgeFull, time);

  const frontShX = shoulderX + 20;
  const frontShY = shoulderY + 6;
  const frontElbow = solveElbow(frontShX, frontShY, pose.frontHandX, pose.frontHandY, 35, 33, 1);
  drawTaperedLimb(ctx, frontShX, frontShY, frontElbow.x, frontElbow.y, 22, 18, colors.skin);
  drawTaperedLimb(ctx, frontElbow.x, frontElbow.y, pose.frontHandX, pose.frontHandY, 19, 16, '#343948');
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.arc(pose.frontHandX, pose.frontHandY, 8, 0, Math.PI * 2);
  ctx.fill();

  if (pose.guardShield) {
    ctx.strokeStyle = hexToRgba(colors.trim, 0.72);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(38, -110, 48, -0.85, 0.85);
    ctx.stroke();
  }

  drawAttackSwingTrail(ctx, pose.swingArc, colors, forgeRatio, time);
}

function drawVeskCharacter(ctx, f, pose, colors, forgeRatio, forgeFull, time) {
  if (pose.koProgress > 0) {
    ctx.save();
    ctx.translate(0, -10);
    drawVeskSpear(ctx, -38, 2, -3.02, colors, forgeRatio, forgeFull, time, false);
    drawVeskSpear(ctx, 12, 4, -0.06, colors, forgeRatio, forgeFull, time, true);
    drawTaperedLimb(ctx, -8, -4, 52, 0, 15, 11, '#0b3844');
    drawTaperedLimb(ctx, -2, 2, 62, 4, 15, 11, colors.body);
    ctx.fillStyle = colors.body;
    ctx.strokeStyle = '#08181f';
    ctx.lineWidth = 2.2;
    roundRectPath(ctx, -56, -18, 58, 22, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.trim;
    ctx.fillRect(-16, -18, 8, 24);
    ctx.fillStyle = colors.skin;
    ctx.beginPath();
    ctx.arc(-68, -10, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.trim;
    ctx.fillRect(-81, -15, 26, 5);
    ctx.restore();
    return;
  }

  const hipX = pose.hipX;
  const hipY = pose.hipY;
  const shoulderX = hipX + Math.sin(pose.torsoLean) * pose.torsoLen;
  const shoulderY = hipY - Math.cos(pose.torsoLean) * pose.torsoLen;

  const windWave1 = Math.sin(time * 7.2) * 10 - (f.vx || 0) * (f.facing || 1) * 1.4;
  const windWave2 = Math.cos(time * 8.6) * 12;
  ctx.save();
  ctx.fillStyle = colors.trim;
  ctx.strokeStyle = '#09242c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hipX - 6, hipY - 2);
  ctx.quadraticCurveTo(hipX - 38, hipY + 8 + windWave1 * 0.5, hipX - 72, hipY - 4 + windWave1);
  ctx.lineTo(hipX - 66, hipY + 10 + windWave1);
  ctx.quadraticCurveTo(hipX - 34, hipY + 20 + windWave1 * 0.4, hipX - 4, hipY + 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hexToRgba(colors.glow, 0.78);
  ctx.beginPath();
  ctx.moveTo(hipX - 6, hipY + 4);
  ctx.quadraticCurveTo(hipX - 30, hipY + 26 + windWave2 * 0.4, hipX - 58, hipY + 24 + windWave2);
  ctx.lineTo(hipX - 50, hipY + 34 + windWave2);
  ctx.quadraticCurveTo(hipX - 24, hipY + 32, hipX - 2, hipY + 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const backShX = shoulderX - 10;
  const backShY = shoulderY + 6;
  const offElbow = solveElbow(backShX, backShY, pose.offHandX, pose.offHandY, 30, 29, -1);
  drawTaperedLimb(ctx, backShX, backShY, offElbow.x, offElbow.y, 13, 10, '#cbb08a');
  drawTaperedLimb(ctx, offElbow.x, offElbow.y, pose.offHandX, pose.offHandY, 11, 9, colors.body);
  drawVeskSpear(ctx, pose.offHandX, pose.offHandY, pose.offWeaponAngle, colors, forgeRatio, forgeFull, time, false);

  const thighLen = 44;
  const shinLen = 45;
  const backKnee = solveKnee(hipX - 7, hipY, pose.backFootX, pose.backFootY, thighLen, shinLen);
  const frontKnee = solveKnee(hipX + 7, hipY, pose.frontFootX, pose.frontFootY, thighLen, shinLen);

  drawTaperedLimb(ctx, hipX - 7, hipY, backKnee.x, backKnee.y, 16, 12, '#0a3541');
  drawTaperedLimb(ctx, backKnee.x, backKnee.y, pose.backFootX, pose.backFootY - 6, 12, 9.5, '#1b2b34');
  ctx.fillStyle = '#18252d';
  roundRectPath(ctx, pose.backFootX - 8, pose.backFootY - 10, 23, 10, 4);
  ctx.fill();

  drawTaperedLimb(ctx, hipX + 7, hipY, frontKnee.x, frontKnee.y, 17, 12.5, colors.body);
  drawTaperedLimb(ctx, frontKnee.x, frontKnee.y, pose.frontFootX, pose.frontFootY - 6, 13, 10, '#223844');
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(frontKnee.x + 2, frontKnee.y + 4);
  ctx.lineTo(pose.frontFootX + 2, pose.frontFootY - 10);
  ctx.stroke();
  ctx.fillStyle = '#18252d';
  ctx.strokeStyle = '#091318';
  roundRectPath(ctx, pose.frontFootX - 8, pose.frontFootY - 11, 24, 11, 4);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(pose.torsoLean);

  ctx.fillStyle = colors.body;
  ctx.strokeStyle = '#08171e';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-14, 4);
  ctx.lineTo(-21, -pose.torsoLen + 4);
  ctx.quadraticCurveTo(0, -pose.torsoLen - 6, 21, -pose.torsoLen + 4);
  ctx.lineTo(14, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-14, -pose.torsoLen + 6);
  ctx.lineTo(12, -4);
  ctx.moveTo(14, -pose.torsoLen + 6);
  ctx.lineTo(-4, -18);
  ctx.stroke();

  ctx.fillStyle = colors.trim;
  roundRectPath(ctx, -16, -6, 32, 11, 4);
  ctx.fill();
  ctx.strokeStyle = '#082028';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.save();
  ctx.translate(2, -pose.torsoLen - 12);
  ctx.rotate(pose.headTilt);

  const hbWave = Math.sin(time * 9.5) * 8;
  ctx.fillStyle = colors.trim;
  ctx.strokeStyle = '#082028';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-10, -6);
  ctx.quadraticCurveTo(-34, -12 + hbWave * 0.5, -56, -4 + hbWave);
  ctx.lineTo(-50, 4 + hbWave);
  ctx.quadraticCurveTo(-30, -2 + hbWave * 0.4, -10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colors.skin;
  ctx.strokeStyle = '#141a1e';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, -3, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#092c36';
  ctx.beginPath();
  ctx.moveTo(-14, -6);
  ctx.quadraticCurveTo(-18, -24, -2, -22);
  ctx.quadraticCurveTo(6, -26, 14, -14);
  ctx.lineTo(-12, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colors.trim;
  roundRectPath(ctx, -15, -10, 30, 6, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = forgeFull ? '#ffffff' : colors.glow;
  ctx.fillRect(5, -2, 6, 3);

  ctx.restore();
  ctx.restore();

  drawVeskSpear(ctx, pose.frontHandX, pose.frontHandY, pose.weaponAngle, colors, forgeRatio, forgeFull, time, true);

  const frontShX = shoulderX + 11;
  const frontShY = shoulderY + 6;
  const frontElbow = solveElbow(frontShX, frontShY, pose.frontHandX, pose.frontHandY, 30, 29, 1);
  drawTaperedLimb(ctx, frontShX, frontShY, frontElbow.x, frontElbow.y, 14, 11, colors.skin);
  drawTaperedLimb(ctx, frontElbow.x, frontElbow.y, pose.frontHandX, pose.frontHandY, 12, 9.5, colors.body);
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.arc(pose.frontHandX, pose.frontHandY, 5.5, 0, Math.PI * 2);
  ctx.fill();

  if (pose.guardShield) {
    ctx.strokeStyle = hexToRgba(colors.glow, 0.78);
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(32, -114, 44, -0.9, 0.9);
    ctx.stroke();
  }

  drawAttackSwingTrail(ctx, pose.swingArc, colors, forgeRatio, time);
}

export function drawGame(ctx, game = {}) {
  if (!ctx) return;

  const time = typeof game.time === 'number' ? game.time : 0;
  const shakeX = typeof game.shakeX === 'number' ? game.shakeX : 0;
  const shakeY = typeof game.shakeY === 'number' ? game.shakeY : 0;
  const mode = String(game.mode || '').toLowerCase();

  const isMenu = mode === 'menu' || mode === 'title' || mode === 'start' || (!game.match && !mode);
  const isHowTo =
    mode === 'howto' ||
    mode === 'how-to' ||
    mode === 'how_to' ||
    mode === 'help' ||
    mode === 'movelist' ||
    mode === 'moves' ||
    mode === 'controls' ||
    Boolean(game.showHowTo || game.showMoves || game.moveListOpen);
  const isPaused = mode === 'pause' || mode === 'paused' || Boolean(game.paused);

  ctx.save();
  ctx.clearRect(0, 0, STAGE.width, STAGE.height);

  ctx.save();
  if (shakeX !== 0 || shakeY !== 0) {
    ctx.translate(shakeX, shakeY);
  }

  drawStage(ctx, time);

  if (game.match && Array.isArray(game.match.fighters)) {
    const fighters = game.match.fighters;
    const p1 = fighters[0];
    const p2 = fighters[1];
    const p1Active = p1 && typeof p1.isAttackingActive === 'function' && p1.isAttackingActive();
    const p2Active = p2 && typeof p2.isAttackingActive === 'function' && p2.isAttackingActive();

    if (p1Active && !p2Active) {
      if (p2) drawFighter(ctx, p2, time);
      if (p1) drawFighter(ctx, p1, time);
    } else {
      if (p1) drawFighter(ctx, p1, time);
      if (p2) drawFighter(ctx, p2, time);
    }
  }

  if (game.particles && typeof game.particles.draw === 'function') {
    game.particles.draw(ctx);
  }

  ctx.restore();

  if (game.flash) {
    let flashAlpha = 0;
    let flashColor = '#fff3e0';
    if (typeof game.flash === 'number' && game.flash > 0) {
      flashAlpha = game.flash > 1 ? clamp(game.flash / 12, 0, 0.55) : clamp(game.flash, 0, 0.75);
    } else if (typeof game.flash === 'object' && game.flash.alpha > 0) {
      flashAlpha = clamp(game.flash.alpha, 0, 0.75);
      if (game.flash.color) flashColor = game.flash.color;
    }
    if (flashAlpha > 0.005) {
      ctx.fillStyle = hexToRgba(flashColor, flashAlpha);
      ctx.fillRect(0, 0, STAGE.width, STAGE.height);
    }
  }

  if (game.match && !isMenu) {
    drawHUD(ctx, game.match, time);
  }

  if (isMenu) {
    drawMenu(ctx, game);
  }
  if (isPaused && !isMenu) {
    drawPauseOverlay(ctx, game);
  }
  if (isHowTo) {
    drawHowTo(ctx);
  }

  ctx.restore();
}
export function drawFighter(ctx, f, time = 0) {
  if (!f) return;
  const def = f.def || DEFAULT_BRAM;
  const isVesk = def.name === 'VESK' || (typeof def.width === 'number' && def.width < 80);
  const fallback = isVesk ? DEFAULT_VESK : DEFAULT_BRAM;
  const colors = {
    body: def.colors?.body || fallback.colors.body,
    trim: def.colors?.trim || fallback.colors.trim,
    glow: def.colors?.glow || fallback.colors.glow,
    skin: def.colors?.skin || fallback.colors.skin
  };

  const x = typeof f.x === 'number' ? f.x : STAGE.width * 0.5;
  const y = typeof f.y === 'number' ? f.y : STAGE.floorY;
  const facing = f.facing === -1 ? -1 : 1;
  const forgeVal = clamp(typeof f.forge === 'number' ? f.forge : 0, 0, 100);
  const forgeRatio = forgeVal / 100;
  const forgeFull = forgeVal >= 100;

  const heightAboveFloor = Math.max(0, STAGE.floorY - y);
  const shadowScale = clamp(1 - heightAboveFloor / 260, 0.35, 1);
  const shadowRx = (f.state === 'ko' ? 68 : (isVesk ? 38 : 50)) * shadowScale;
  ctx.save();
  ctx.fillStyle = `rgba(10, 5, 8, ${0.46 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(x, STAGE.floorY + 2, shadowRx, 9 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);

  if (forgeFull && f.state !== 'ko') {
    const auraPulse = 0.75 + 0.25 * Math.sin(time * 9);
    const footAura = ctx.createRadialGradient(0, -16, 6, 0, -16, 68);
    footAura.addColorStop(0, hexToRgba(colors.glow, 0.34 * auraPulse));
    footAura.addColorStop(1, hexToRgba(colors.glow, 0));
    ctx.fillStyle = footAura;
    ctx.beginPath();
    ctx.ellipse(0, -8, 64, 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const pose = computeFighterPose(f, isVesk, time);
  if (isVesk) {
    drawVeskCharacter(ctx, f, pose, colors, forgeRatio, forgeFull, time);
  } else {
    drawBramCharacter(ctx, f, pose, colors, forgeRatio, forgeFull, time);
  }

  if (f.state === 'hitstun' && (f.stateFrame || 0) < 4 && (f.stateFrame || 0) % 2 === 0) {
    ctx.fillStyle = 'rgba(255, 243, 224, 0.28)';
    ctx.beginPath();
    ctx.ellipse(pose.hipX, pose.hipY - 26, isVesk ? 38 : 50, 82, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawFighterHudSide(ctx, fighter, isLeft, animTime) {
  const def = fighter?.def || (isLeft ? DEFAULT_BRAM : DEFAULT_VESK);
  const tracker = getFighterTracker(fighter);
  const maxHp = tracker.peakHp || 100;
  const rawHp = clamp(typeof fighter?.hp === 'number' ? fighter.hp : maxHp, 0, maxHp);
  const explicitGhost = typeof fighter?.ghostHp === 'number'
    ? fighter.ghostHp
    : typeof fighter?.chipHp === 'number'
      ? fighter.chipHp
      : tracker.ghostHp;
  const ghostHp = clamp(Math.max(rawHp, explicitGhost), 0, maxHp);

  const hpRatio = rawHp / maxHp;
  const ghostRatio = ghostHp / maxHp;
  const forgeVal = clamp(typeof fighter?.forge === 'number' ? fighter.forge : 0, 0, 100);
  const forgeRatio = forgeVal / 100;
  const forgeFull = forgeVal >= 100;

  const barW = 492;
  const barH = 28;
  const barY = 50;
  const barX = isLeft ? 54 : STAGE.width - 54 - barW;
  const hpColor = isLeft ? COLORS.hpP1 : COLORS.hpP2;

  const nameText = (def.name || (isLeft ? 'BRAM' : 'VESK')).toUpperCase();
  const titleText = def.title || (isLeft ? 'Ember Smith' : 'Gale Smith');

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  if (isLeft) {
    ctx.textAlign = 'left';
    setBoldFont(ctx, 24);
    ctx.fillStyle = '#09060d';
    ctx.fillText(nameText, barX + 2, 40);
    ctx.fillStyle = COLORS.text;
    ctx.fillText(nameText, barX, 38);

    const nameW = ctx.measureText(nameText).width;
    setBoldFont(ctx, 15);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(`•  ${titleText.toUpperCase()}`, barX + nameW + 12, 37);
  } else {
    ctx.textAlign = 'right';
    const rightEdge = barX + barW;
    setBoldFont(ctx, 24);
    ctx.fillStyle = '#09060d';
    ctx.fillText(nameText, rightEdge + 2, 40);
    ctx.fillStyle = COLORS.text;
    ctx.fillText(nameText, rightEdge, 38);

    const nameW = ctx.measureText(nameText).width;
    setBoldFont(ctx, 15);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(`${titleText.toUpperCase()}  •`, rightEdge - nameW - 12, 37);
  }

  ctx.fillStyle = COLORS.hudBg;
  roundRectPath(ctx, barX - 4, barY - 4, barW + 8, barH + 8, 6);
  ctx.fill();

  const lowHpPulse = hpRatio > 0 && hpRatio < 0.25 ? (0.55 + 0.45 * Math.sin(animTime * 10)) : 0;
  ctx.strokeStyle = lowHpPulse > 0 ? hexToRgba(COLORS.hpP1, 0.5 + 0.5 * lowHpPulse) : COLORS.gold;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.fillStyle = 'rgba(18, 12, 24, 0.92)';
  roundRectPath(ctx, barX, barY, barW, barH, 4);
  ctx.fill();

  const ghostW = barW * ghostRatio;
  const fillW = barW * hpRatio;
  const ghostDrawX = isLeft ? (barX + barW - ghostW) : barX;
  const fillDrawX = isLeft ? (barX + barW - fillW) : barX;

  if (ghostW > 0.5) {
    ctx.fillStyle = 'rgba(255, 206, 112, 0.88)';
    roundRectPath(ctx, ghostDrawX, barY + 2, ghostW, barH - 4, 3);
    ctx.fill();
  }

  if (fillW > 0.5) {
    const hpGrad = ctx.createLinearGradient(0, barY, 0, barY + barH);
    hpGrad.addColorStop(0, '#ffffff');
    hpGrad.addColorStop(0.18, hpColor);
    hpGrad.addColorStop(1, isLeft ? '#9e1d14' : '#0b6d8c');
    ctx.fillStyle = hpGrad;
    roundRectPath(ctx, fillDrawX, barY + 2, fillW, barH - 4, 3);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(10, 8, 16, 0.35)';
  ctx.lineWidth = 1.5;
  for (let s = 1; s < 10; s++) {
    const sx = barX + (barW * s) / 10;
    ctx.beginPath();
    ctx.moveTo(sx, barY + 2);
    ctx.lineTo(sx, barY + barH - 2);
    ctx.stroke();
  }

  const forgeW = 336;
  const forgeH = 13;
  const forgeY = barY + barH + 12;
  const forgeX = isLeft ? barX : (barX + barW - forgeW);

  ctx.fillStyle = COLORS.hudBg;
  roundRectPath(ctx, forgeX - 2, forgeY - 2, forgeW + 4, forgeH + 4, 4);
  ctx.fill();
  ctx.strokeStyle = forgeFull ? COLORS.lavaBright : COLORS.metal;
  ctx.lineWidth = forgeFull ? 2.2 : 1.6;
  ctx.stroke();

  if (forgeRatio > 0.005) {
    const fw = forgeW * forgeRatio;
    const fx = isLeft ? forgeX : (forgeX + forgeW - fw);
    const fGrad = ctx.createLinearGradient(fx, forgeY, fx + fw, forgeY);
    fGrad.addColorStop(0, COLORS.lava);
    fGrad.addColorStop(0.6, COLORS.forge);
    fGrad.addColorStop(1, COLORS.lavaBright);
    if (forgeFull) {
      ctx.shadowColor = COLORS.forge;
      ctx.shadowBlur = 14;
    }
    ctx.fillStyle = fGrad;
    roundRectPath(ctx, fx, forgeY, fw, forgeH, 3);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  if (forgeFull) {
    const pulse = 0.72 + 0.28 * Math.sin(animTime * 9.5);
    ctx.save();
    const labelX = isLeft ? (forgeX + 8) : (forgeX + forgeW - 8);
    ctx.textAlign = isLeft ? 'left' : 'right';
    ctx.textBaseline = 'top';
    setBoldFont(ctx, 15);
    ctx.shadowColor = COLORS.lava;
    ctx.shadowBlur = 12 * pulse;
    ctx.fillStyle = `rgba(255, 243, 224, ${0.78 + 0.22 * pulse})`;
    ctx.fillText('FORGE READY', labelX, forgeY + forgeH + 5);
    ctx.restore();
  } else {
    ctx.textAlign = isLeft ? 'left' : 'right';
    ctx.textBaseline = 'top';
    setBoldFont(ctx, 13);
    ctx.fillStyle = COLORS.muted;
    const labelX = isLeft ? (forgeX + 4) : (forgeX + forgeW - 4);
    ctx.fillText(`FORGE ${Math.floor(forgeVal)}%`, labelX, forgeY + forgeH + 5);
  }

  const roundsWon = fighter?.roundsWon || 0;
  for (let r = 0; r < 2; r++) {
    const pipX = isLeft
      ? (barX + barW - 12 - r * 26)
      : (barX + 12 + r * 26);
    const pipY = forgeY + 7;
    const won = r < roundsWon;

    ctx.beginPath();
    ctx.arc(pipX, pipY, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = won ? COLORS.gold : COLORS.hudBg;
    if (won) {
      ctx.shadowColor = COLORS.forge;
      ctx.shadowBlur = 10;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = won ? '#fff3e0' : COLORS.muted;
    ctx.lineWidth = 2;
    ctx.stroke();

    if (won) {
      ctx.fillStyle = '#fff3e0';
      ctx.beginPath();
      ctx.arc(pipX - 2.2, pipY - 2.2, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawCenterTimer(ctx, match, animTime) {
  const cx = STAGE.width * 0.5;
  const cy = 62;
  const seconds = Math.max(0, Math.ceil((match?.timerFrames ?? 0) / 60));
  const urgent = seconds < 10;

  ctx.save();
  ctx.fillStyle = COLORS.hudBg;
  ctx.strokeStyle = urgent ? COLORS.hpP1 : COLORS.gold;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 38, cy - 34);
  ctx.lineTo(cx + 38, cy - 34);
  ctx.lineTo(cx + 50, cy - 18);
  ctx.lineTo(cx + 44, cy + 28);
  ctx.lineTo(cx, cy + 40);
  ctx.lineTo(cx - 44, cy + 28);
  ctx.lineTo(cx - 50, cy - 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const roundNum = match?.round || 1;
  setBoldFont(ctx, 12);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COLORS.muted;
  ctx.fillText(`RND ${roundNum}`, cx, cy - 17);

  const pulseScale = urgent ? (1 + 0.06 * Math.sin(animTime * 12)) : 1;
  ctx.translate(cx, cy + 12);
  ctx.scale(pulseScale, pulseScale);
  setBoldFont(ctx, 44);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const txt = String(seconds).padStart(2, '0');
  ctx.fillStyle = '#09060e';
  ctx.fillText(txt, 2, 3);
  if (urgent) {
    ctx.shadowColor = COLORS.hpP1;
    ctx.shadowBlur = 14;
    ctx.fillStyle = COLORS.hpP1;
  } else {
    ctx.fillStyle = COLORS.text;
  }
  ctx.fillText(txt, 0, 0);
  ctx.restore();
}

function drawSplashBanner(ctx, headline, subline, accentColor, fontSize = 76, alpha = 1, scale = 1) {
  const cx = STAGE.width * 0.5;
  const cy = STAGE.height * 0.43;

  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const bandH = subline ? 132 : 106;
  const bandGrad = ctx.createLinearGradient(-560, 0, 560, 0);
  bandGrad.addColorStop(0, 'rgba(10, 8, 16, 0)');
  bandGrad.addColorStop(0.16, 'rgba(10, 8, 16, 0.88)');
  bandGrad.addColorStop(0.84, 'rgba(10, 8, 16, 0.88)');
  bandGrad.addColorStop(1, 'rgba(10, 8, 16, 0)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(-580, -bandH * 0.5, 1160, bandH);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-460, -bandH * 0.5);
  ctx.lineTo(460, -bandH * 0.5);
  ctx.moveTo(-460, bandH * 0.5);
  ctx.lineTo(460, bandH * 0.5);
  ctx.stroke();

  setBoldFont(ctx, fontSize);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const textY = subline ? -14 : 2;

  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#09060e';
  ctx.lineWidth = 10;
  ctx.strokeText(headline, 0, textY, 1140);

  const textGrad = ctx.createLinearGradient(0, textY - fontSize * 0.5, 0, textY + fontSize * 0.5);
  textGrad.addColorStop(0, '#fff3e0');
  textGrad.addColorStop(0.55, COLORS.lavaBright);
  textGrad.addColorStop(1, accentColor);
  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 18;
  ctx.fillStyle = textGrad;
  ctx.fillText(headline, 0, textY, 1140);
  ctx.shadowBlur = 0;

  if (subline) {
    setBoldFont(ctx, 20);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(subline, 0, 38, 1060);
  }

  ctx.restore();
}

export function drawHUD(ctx, match, time) {
  if (!match) return;
  const animTime = typeof time === 'number'
    ? time
    : ((match.phaseFrame || 0) + Math.max(0, 5940 - (match.timerFrames || 0))) / 60;

  const p1 = match.fighters?.[0];
  const p2 = match.fighters?.[1];

  drawFighterHudSide(ctx, p1, true, animTime);
  drawFighterHudSide(ctx, p2, false, animTime);
  drawCenterTimer(ctx, match, animTime);

  const phase = match.phase;
  const pf = match.phaseFrame || 0;
  const roundNum = match.round || 1;

  if (phase === 'intro') {
    if (pf < 52) {
      const pop = clamp(pf / 10, 0.75, 1);
      drawSplashBanner(ctx, `ROUND ${roundNum}`, 'READY YOUR WEAPONS', COLORS.gold, 74, 1, pop);
    } else {
      const fightFrame = pf - 52;
      const pop = 1 + Math.max(0, 1 - fightFrame / 8) * 0.22;
      drawSplashBanner(ctx, 'FIGHT!', null, COLORS.lava, 92, 1, pop);
    }
  } else if (phase === 'fight' && pf < 26) {
    const fade = 1 - pf / 26;
    drawSplashBanner(ctx, 'FIGHT!', null, COLORS.lava, 92, fade, 1 + (1 - fade) * 0.14);
  } else if (phase === 'ko') {
    const slam = pf < 8 ? lerp(1.45, 1, pf / 8) : 1;
    const bothDown = p1 && p2 && (p1.hp ?? 1) <= 0 && (p2.hp ?? 1) <= 0;
    drawSplashBanner(ctx, 'K.O.!', bothDown ? 'DOUBLE KNOCKOUT' : null, COLORS.hpP1, 96, 1, slam);
  } else if (phase === 'roundEnd') {
    const winnerName = resolveWinnerName(match.roundWinner ?? match.winner, match.fighters);
    const bannerText = winnerName === 'DRAW'
      ? 'ROUND DRAW'
      : `${winnerName} WINS THE ROUND`;
    const accent = winnerName === 'VESK' ? COLORS.hpP2 : COLORS.gold;
    drawSplashBanner(ctx, bannerText, null, accent, 66, 1, clamp(pf / 8, 0.88, 1));
  } else if (phase === 'matchEnd') {
    const winnerName = resolveWinnerName(match.winner ?? match.roundWinner, match.fighters);
    const bannerText = winnerName === 'DRAW'
      ? 'MATCH DRAW'
      : `${winnerName} WINS THE MATCH`;
    const accent = winnerName === 'VESK' ? COLORS.hpP2 : COLORS.lava;
    drawSplashBanner(
      ctx,
      bannerText,
      'CHAMPION OF THE TWIN FURNACES  •  ENTER / SPACE / CLICK FOR MENU',
      accent,
      66,
      1,
      clamp(pf / 10, 0.88, 1)
    );
  }
}

export function drawMenu(ctx, game = {}) {
  const w = STAGE.width;
  const h = STAGE.height;
  const cx = w * 0.5;
  const time = typeof game?.time === 'number' ? game.time : 0;

  if (!game?.match?.fighters?.length) {
    const showcaseBram = {
      def: DEFAULT_BRAM,
      x: 235,
      y: STAGE.floorY,
      vx: 0,
      vy: 0,
      facing: 1,
      hp: 100,
      forge: 100,
      state: 'idle',
      stateFrame: 0,
      move: null,
      movePhase: null,
      roundsWon: 0
    };
    const showcaseVesk = {
      def: DEFAULT_VESK,
      x: w - 235,
      y: STAGE.floorY,
      vx: 0,
      vy: 0,
      facing: -1,
      hp: 100,
      forge: 100,
      state: 'idle',
      stateFrame: 0,
      move: null,
      movePhase: null,
      roundsWon: 0
    };
    drawFighter(ctx, showcaseBram, time);
    drawFighter(ctx, showcaseVesk, time);
  }

  ctx.save();

  const vig = ctx.createRadialGradient(cx, h * 0.45, 140, cx, h * 0.5, 760);
  vig.addColorStop(0, 'rgba(10, 8, 16, 0.52)');
  vig.addColorStop(1, 'rgba(10, 8, 16, 0.84)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  setBoldFont(ctx, 92);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#09060e';
  ctx.lineWidth = 12;
  ctx.strokeText('EMBERCLASH', cx, 148);

  const titleGrad = ctx.createLinearGradient(0, 68, 0, 155);
  titleGrad.addColorStop(0, '#fff3e0');
  titleGrad.addColorStop(0.45, COLORS.lavaBright);
  titleGrad.addColorStop(0.8, COLORS.forge);
  titleGrad.addColorStop(1, COLORS.lava);
  ctx.shadowColor = COLORS.lava;
  ctx.shadowBlur = 24;
  ctx.fillStyle = titleGrad;
  ctx.fillText('EMBERCLASH', cx, 148);
  ctx.shadowBlur = 0;

  setBoldFont(ctx, 26);
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('Duel of the Twin Furnaces', cx, 192);

  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 240, 212);
  ctx.lineTo(cx + 240, 212);
  ctx.stroke();

  setBoldFont(ctx, 20);
  ctx.fillStyle = COLORS.hpP1;
  ctx.fillText('BRAM', 235, 248);
  setBoldFont(ctx, 14);
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('EMBER SMITH', 235, 268);

  setBoldFont(ctx, 20);
  ctx.fillStyle = COLORS.hpP2;
  ctx.fillText('VESK', w - 235, 248);
  setBoldFont(ctx, 14);
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('GALE SMITH', w - 235, 268);

  const rawIdx = typeof game?.menuIndex === 'number'
    ? game.menuIndex
    : typeof game?.selected === 'number'
      ? game.selected
      : 0;
  const activeIdx = ((rawIdx % MENU_ITEMS.length) + MENU_ITEMS.length) % MENU_ITEMS.length;

  const btnW = 380;
  const btnH = 58;
  const startY = 262;
  const gapY = 74;

  for (let i = 0; i < MENU_ITEMS.length; i++) {
    const selected = i === activeIdx;
    const bx = cx - btnW * 0.5;
    const by = startY + i * gapY;
    const pulse = selected ? (0.85 + 0.15 * Math.sin(time * 7)) : 1;

    ctx.save();
    if (selected) {
      ctx.shadowColor = COLORS.lava;
      ctx.shadowBlur = 18 * pulse;
      const selGrad = ctx.createLinearGradient(bx, by, bx + btnW, by + btnH);
      selGrad.addColorStop(0, 'rgba(138, 47, 29, 0.92)');
      selGrad.addColorStop(0.5, 'rgba(196, 78, 20, 0.92)');
      selGrad.addColorStop(1, 'rgba(138, 47, 29, 0.92)');
      ctx.fillStyle = selGrad;
    } else {
      ctx.fillStyle = COLORS.hudBg;
    }

    roundRectPath(ctx, bx, by, btnW, btnH, 8);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = selected ? COLORS.lavaBright : COLORS.metal;
    ctx.lineWidth = selected ? 3 : 2;
    ctx.stroke();

    setBoldFont(ctx, 26);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = selected ? COLORS.text : COLORS.muted;
    const label = selected ? `▶  ${MENU_ITEMS[i]}  ◀` : MENU_ITEMS[i];
    ctx.fillText(label, cx, by + btnH * 0.5 + 1);
    ctx.restore();
  }

  const cardW = 940;
  const cardH = 122;
  const cardX = cx - cardW * 0.5;
  const cardY = 532;

  ctx.fillStyle = COLORS.hudBg;
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.metal;
  ctx.lineWidth = 2;
  ctx.stroke();

  setBoldFont(ctx, 16);
  ctx.fillStyle = COLORS.gold;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('CONTROLS SUMMARY  •  W/S OR ↑/↓ + ENTER OR MOUSE CLICK TO SELECT', cx, cardY + 26);

  setBoldFont(ctx, 16);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.hpP1;
  ctx.fillText('P1 (BRAM):', cardX + 28, cardY + 58);
  ctx.fillStyle = COLORS.text;
  ctx.fillText('WASD Move/Jump/Crouch  •  F Light  G Heavy  H Forge Burst  •  S+F Low Sweep  •  S Block', cardX + 132, cardY + 58);

  ctx.fillStyle = COLORS.hpP2;
  ctx.fillText('P2 (VESK):', cardX + 28, cardY + 88);
  ctx.fillStyle = COLORS.text;
  ctx.fillText('Arrows Move/Jump/Crouch  •  , Light  . Heavy  / Forge Burst  •  Down+, Low Sweep  •  Down Block', cardX + 132, cardY + 88);

  setBoldFont(ctx, 14);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('ESC / P: Pause Match   •   TAB: Move List', cx, cardY + 111);

  setBoldFont(ctx, 15);
  ctx.fillStyle = COLORS.muted;
  ctx.textAlign = 'center';
  ctx.fillText('original game — no network, keyboard + mouse', cx, 696);

  ctx.restore();
}

export function drawHowTo(ctx) {
  const w = STAGE.width;
  const h = STAGE.height;
  const cx = w * 0.5;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 8, 16, 0.90)';
  ctx.fillRect(0, 0, w, h);

  const px = 60;
  const py = 36;
  const pw = w - 120;
  const ph = h - 72;

  ctx.fillStyle = 'rgba(20, 14, 28, 0.96)';
  roundRectPath(ctx, px, py, pw, ph, 12);
  ctx.fill();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 3;
  ctx.stroke();

  setBoldFont(ctx, 38);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('HOW TO PLAY & MOVE LIST', px + 32, py + 52);

  setBoldFont(ctx, 16);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('ESC / ENTER / SPACE / CLICK TO CLOSE', px + pw - 32, py + 48);

  const infoY = py + 72;
  const infoH = 114;
  const boxGap = 24;
  const boxW = (pw - 64 - boxGap) * 0.5;

  ctx.fillStyle = COLORS.hudBg;
  roundRectPath(ctx, px + 32, infoY, boxW, infoH, 8);
  ctx.fill();
  ctx.strokeStyle = COLORS.metal;
  ctx.lineWidth = 2;
  ctx.stroke();

  setBoldFont(ctx, 20);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.lavaBright;
  ctx.fillText('MATCH RULES — FIRST TO 2 ROUNDS', px + 48, infoY + 30);

  setBoldFont(ctx, 15);
  ctx.fillStyle = COLORS.text;
  ctx.fillText('• First fighter to win 2 rounds claims the match (Best of 3).', px + 48, infoY + 58);
  ctx.fillText('• KO your rival or hold higher HP when the center timer hits 00.', px + 48, infoY + 82);
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('• Hold S (P1) / Down (P2) to block — crouch-block stops sweeps; chip damage trails.', px + 48, infoY + 104);

  const box2X = px + 32 + boxW + boxGap;
  ctx.fillStyle = COLORS.hudBg;
  roundRectPath(ctx, box2X, infoY, boxW, infoH, 8);
  ctx.fill();
  ctx.strokeStyle = COLORS.forge;
  ctx.lineWidth = 2;
  ctx.stroke();

  setBoldFont(ctx, 20);
  ctx.fillStyle = COLORS.forge;
  ctx.fillText('THE FORGE METER (0–100%)', box2X + 16, infoY + 30);

  setBoldFont(ctx, 15);
  ctx.fillStyle = COLORS.text;
  ctx.fillText('• Landing strikes and pressuring guards heats your Forge Meter.', box2X + 16, infoY + 58);
  ctx.fillText('• Weapon glow intensifies as Forge rises from 0 to 100.', box2X + 16, infoY + 82);
  ctx.fillStyle = COLORS.lavaBright;
  ctx.fillText('• At 100% (FORGE READY), embers erupt & unleash your Special move!', box2X + 16, infoY + 104);

  const tableY = infoY + infoH + 24;
  const tableH = 402;

  const p1Rows = [
    ['W / A / S / D', 'Forge Footwork', 'Move, Jump (W), Crouch (S)'],
    ['S', 'Anvil Guard', 'Hold — Blocks Light & Heavy (crouch: blocks low)'],
    ['F', 'Iron Pommel Jab (Light)', 'Short — Fast startup check'],
    ['G', 'Crag Splitter (Heavy)', 'Mid Arc — Overhead hammer slam'],
    ['S + F', 'Cinder Low Sweep (Sweep)', 'Mid-Low — Knocks down standing foes'],
    ['H', 'Molten Eruption (Special)', 'Mid-Long — Blazing Forge cleave']
  ];

  const p2Rows = [
    ['↑ / ← / ↓ / →', 'Gale Footwork', 'Move, Jump (↑), Crouch (↓)'],
    ['Down', 'Cross-Spear Ward', 'Hold — Twin-spear X-block (crouch: blocks low)'],
    [',', 'Zephyr Needle (Light)', 'Mid-Long — Quick lead-spear poke'],
    ['.', 'Tempest Crescent (Heavy)', 'Long Arc — Overhead twin slash'],
    ['Down + ,', 'Draft Cutter (Sweep)', 'Long-Low — Sliding deck sweep'],
    ['/', 'Gale Cyclone (Special)', 'Far — Piercing Forge lance surge']
  ];

  drawPlayerMoveTable(
    ctx,
    px + 32,
    tableY,
    boxW,
    tableH,
    'PLAYER 1 — BRAM (EMBER SMITH)',
    COLORS.hpP1,
    p1Rows
  );

  drawPlayerMoveTable(
    ctx,
    box2X,
    tableY,
    boxW,
    tableH,
    'PLAYER 2 — VESK (GALE SMITH)',
    COLORS.hpP2,
    p2Rows
  );

  setBoldFont(ctx, 15);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('TIP: BRAM excels at heavy close-range crushers; VESK controls space with superior spear reach.', cx, py + ph - 14);

  ctx.restore();
}

function drawPlayerMoveTable(ctx, x, y, w, h, heading, accent, rows) {
  ctx.save();
  ctx.fillStyle = COLORS.hudBg;
  roundRectPath(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.fillStyle = hexToRgba(accent, 0.2);
  roundRectPath(ctx, x + 2, y + 2, w - 4, 42, 6);
  ctx.fill();

  setBoldFont(ctx, 20);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accent;
  ctx.fillText(heading, x + 16, y + 24);

  const colKeyX = x + 14;
  const colMoveX = x + 148;
  const colRangeX = x + 356;
  const headY = y + 62;

  setBoldFont(ctx, 14);
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('KEYS', colKeyX, headY);
  ctx.fillText('MOVE NAME', colMoveX, headY);
  ctx.fillText('RANGE & ROLE', colRangeX, headY);

  ctx.strokeStyle = COLORS.metal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 12, headY + 14);
  ctx.lineTo(x + w - 12, headY + 14);
  ctx.stroke();

  const rowStart = headY + 38;
  const rowStep = 52;
  for (let i = 0; i < rows.length; i++) {
    const ry = rowStart + i * rowStep;
    const isSpecial = i === rows.length - 1;
    if (i % 2 === 1) {
      ctx.fillStyle = 'rgba(255, 243, 224, 0.04)';
      ctx.fillRect(x + 6, ry - 22, w - 12, 44);
    }

    ctx.fillStyle = isSpecial ? hexToRgba(COLORS.forge, 0.28) : '#232632';
    roundRectPath(ctx, colKeyX, ry - 15, 122, 30, 5);
    ctx.fill();
    ctx.strokeStyle = isSpecial ? COLORS.forge : '#4c5368';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    setBoldFont(ctx, 14);
    ctx.textAlign = 'center';
    ctx.fillStyle = isSpecial ? COLORS.lavaBright : COLORS.text;
    ctx.fillText(rows[i][0], colKeyX + 61, ry);

    ctx.textAlign = 'left';
    setBoldFont(ctx, 15);
    ctx.fillStyle = isSpecial ? COLORS.lavaBright : COLORS.text;
    ctx.fillText(rows[i][1], colMoveX, ry, 198);

    setBoldFont(ctx, 14);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(rows[i][2], colRangeX, ry, w - (colRangeX - x) - 12);
  }

  ctx.restore();
}

function drawPauseOverlay(ctx, game) {
  const w = STAGE.width;
  const h = STAGE.height;
  const cx = w * 0.5;
  const cy = h * 0.5;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 8, 16, 0.72)';
  ctx.fillRect(0, 0, w, h);

  const boxW = 520;
  const boxH = 250;
  ctx.fillStyle = 'rgba(22, 15, 32, 0.95)';
  roundRectPath(ctx, cx - boxW * 0.5, cy - boxH * 0.5, boxW, boxH, 12);
  ctx.fill();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 3;
  ctx.stroke();

  setBoldFont(ctx, 68);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COLORS.text;
  ctx.fillText('PAUSED', cx, cy - 32);

  setBoldFont(ctx, 20);
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('ESC / P — RESUME DUEL', cx, cy + 22);

  setBoldFont(ctx, 18);
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('TAB / H — MOVE LIST   •   M / BACKSPACE — MAIN MENU', cx, cy + 62);

  if (typeof game?.menuIndex === 'number') {
    setBoldFont(ctx, 15);
    ctx.fillStyle = COLORS.lavaBright;
    ctx.fillText('ENTER / CLICK TO CONFIRM', cx, cy + 98);
  }

  ctx.restore();
}


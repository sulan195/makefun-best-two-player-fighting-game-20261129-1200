import { STAGE, COLORS, FIGHTERS } from './config.js';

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

const DEFAULT_SABLE = {
  name: 'SABLE',
  title: 'Harbour Chainwright',
  colors: { body: '#37503f', trim: '#e8b34a', glow: '#ffd23e', skin: '#c98d64' },
  width: 84,
  height: 126
};

const DEFAULT_JUNO = {
  name: 'JUNO',
  title: 'Twin-Flash Dancer',
  colors: { body: '#5b2144', trim: '#f0abfc', glow: '#e879f9', skin: '#eec39f' },
  width: 46,
  height: 124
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

  const slitGlow = 0.24 + 0.15 * Math.sin(time * 5.2);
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
  crownGlow.addColorStop(0, hexToRgba(COLORS.lavaBright, 0.32 * flicker));
  crownGlow.addColorStop(0.45, hexToRgba(COLORS.lava, 0.16 * flicker));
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

  // Panel fix 29 Nov 2026: dim the background fire and darken the wall behind
  // BRAM (left tower) so the fighters separate from the backdrop; break the
  // mirror symmetry between the two towers.
  const bodyGrad = ctx.createLinearGradient(-115, 0, 115, 0);
  if (side < 0) {
    bodyGrad.addColorStop(0, '#121419');
    bodyGrad.addColorStop(0.3, '#2a2e38');
    bodyGrad.addColorStop(0.7, '#262a33');
    bodyGrad.addColorStop(1, '#121419');
  } else {
    bodyGrad.addColorStop(0, '#1a1d24');
    bodyGrad.addColorStop(0.3, COLORS.metal);
    bodyGrad.addColorStop(0.7, '#353a47');
    bodyGrad.addColorStop(1, '#181a21');
  }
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
  mouthAura.addColorStop(0, hexToRgba(COLORS.lavaBright, 0.42 * flicker));
  mouthAura.addColorStop(0.45, hexToRgba(COLORS.lava, 0.2 * flicker));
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
    const flameH = (46 + (1 - Math.abs(xNorm) * 0.45) * 42 + (wave1 * 14 + wave2 * 8)) * (side < 0 ? 1 : 0.88);
    const tipSway = wave1 * 9;

    ctx.fillStyle = f % 2 === 0 ? COLORS.lavaBright : COLORS.forge;
    ctx.beginPath();
    ctx.moveTo(fx - 16, mouthBot + 4);
    ctx.quadraticCurveTo(fx - 8, mouthBot - flameH * 0.55, fx + tipSway, mouthBot - flameH);
    ctx.quadraticCurveTo(fx + 10, mouthBot - flameH * 0.5, fx + 16, mouthBot + 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 243, 224, 0.55)';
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
  // Panel fix 29 Nov 2026: right tower sits slightly off-mirror so the stage
  // does not read as a mirrored pair (left flames also burn taller/darker).
  drawSingleFurnaceTower(ctx, STAGE.width - 163, 1, time);
  // Rev4 asymmetry (both panels still read the stage as a mirror pair):
  // the left furnace burns low under a soot shade, and a loading chain
  // with a hanging cauldron exists on the right side only.
  ctx.fillStyle = 'rgba(8, 5, 10, 0.22)';
  roundRectPath(ctx, 92, 118, 170, 336, 10);
  ctx.fill();
  drawChainSpan(ctx, 918, 34, 1188, 34, 30, 15, time, 0.7);
  const cauldronSway = Math.sin(time * 0.9 + 0.7) * 4;
  // Rev6 (Opus panel): the cauldron drops below the HUD band — rim at
  // y~204, belly at y~232. Rev5 hung it at y 120-148, where the FORGE
  // label and the GUARD bar struck straight through it.
  ctx.strokeStyle = '#3d3037';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(1053, 58);
  ctx.lineTo(1053 + cauldronSway, 196);
  ctx.stroke();
  ctx.strokeStyle = '#4a3a42';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(1053 + cauldronSway, 203, 8, Math.PI * 0.8, Math.PI * 2.15);
  ctx.stroke();
  ctx.fillStyle = '#171019';
  ctx.strokeStyle = '#4a3a42';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(1053 + cauldronSway, 232, 42, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0c0810';
  ctx.beginPath();
  ctx.ellipse(1053 + cauldronSway, 204, 36, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hexToRgba(COLORS.lava, 0.5 + 0.18 * Math.sin(time * 2.3));
  ctx.beginPath();
  ctx.ellipse(1053 + cauldronSway, 204, 29, 5.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Rev5 asymmetry, second layer: a snapped hoist chain dangling from the
  // LEFT tower only, ending in an empty hook above the bridge.
  // Rev6: chain and hook enlarged so the snapped end actually reads.
  drawChainSpan(ctx, 262, 118, 262, 254, 0, 12, time, 1.9);
  ctx.strokeStyle = '#4a3a42';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.arc(262, 274, 19, Math.PI * 0.75, Math.PI * 1.95);
  ctx.stroke();
  // Drifting ambient embers over the bridge (deterministic sine field).
  for (let i = 0; i < 14; i++) {
    const ex = 90 + ((i * 173) % 1100) + Math.sin(time * 0.6 + i * 1.7) * 16;
    const ey = 470 - ((time * 14 + i * 47) % 300) + Math.sin(time * 1.3 + i) * 6;
    ctx.fillStyle = hexToRgba(COLORS.lava, 0.14 + 0.12 * Math.sin(time * 2 + i * 2.3));
    ctx.beginPath();
    ctx.arc(ex, ey, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  drawLavaAtBottom(ctx, time);
  drawBridgePlatform(ctx, time);
  // Lava-light sheen along the deck's front edge (floor reflection cue).
  const sheen = ctx.createLinearGradient(0, 598, 0, 628);
  sheen.addColorStop(0, 'rgba(255,150,50,0.20)');
  sheen.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 598, STAGE.width, 30);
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

const RIG_BASE = {
  bram: { hipY: -92, torsoLen: 58, frontHand: [24, -112], backHand: [-4, -98], weaponAngle: -0.68 },
  vesk: { hipY: -88, torsoLen: 54, frontHand: [30, -114], backHand: [-16, -118], weaponAngle: -0.18 },
  sable: { hipY: -84, torsoLen: 50, frontHand: [30, -104], backHand: [-10, -96], weaponAngle: -0.5 },
  juno: { hipY: -76, torsoLen: 48, frontHand: [26, -100], backHand: [-14, -104], weaponAngle: -0.3 }
};

function computeFighterPose(f, rig, time) {
  const isVesk = rig === 'vesk';
  const sf = f.stateFrame || 0;
  const state = f.state || 'idle';
  const move = f.move || 'light';
  const phase = f.movePhase || 'active';

  const base = RIG_BASE[rig] || RIG_BASE.bram;
  const baseHipY = base.hipY;
  const torsoLen = base.torsoLen;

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
    frontHandX: base.frontHand[0],
    frontHandY: base.frontHand[1],
    backHandX: base.backHand[0],
    backHandY: base.backHand[1],
    weaponAngle: base.weaponAngle,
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
    } else if (move === 'throw') {
      if (phase === 'startup') {
        pose.torsoLean = 0.12;
        pose.frontHandX = lerp(24, 34, pRamp);
        pose.frontHandY = -104;
        pose.backHandX = lerp(-4, 16, pRamp);
        pose.backHandY = -100;
        pose.weaponAngle = 0.55;
      } else if (phase === 'active') {
        pose.hipX = 12;
        pose.torsoLean = 0.32;
        pose.frontFootX = 38;
        pose.frontHandX = 50;
        pose.frontHandY = -100;
        pose.backHandX = 36;
        pose.backHandY = -96;
        pose.weaponAngle = 0.85;
      } else {
        pose.hipX = lerp(12, 0, pRamp);
        pose.torsoLean = lerp(0.32, 0.06, pRamp);
        pose.frontHandX = lerp(50, 26, pRamp);
        pose.frontHandY = -106;
        pose.backHandX = lerp(36, -4, pRamp);
        pose.backHandY = -100;
        pose.weaponAngle = lerp(0.85, isVesk ? -0.18 : -0.58, pRamp);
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

  if (rig === 'sable' || rig === 'juno') {
    applyRigPose(pose, f, rig);
  }
  return pose;
}

// Per-rig pose overrides for the two new fighters. The shared pose solver
// gives them BRAM-flavoured body mechanics; this pass re-poses hands,
// weapon angles and swing arcs so each rig attacks with its own weapon.
function applyRigPose(pose, f, rig) {
  const state = f.state || 'idle';
  const move = f.move || 'light';
  const phase = f.movePhase || 'active';
  const sf = f.stateFrame || 0;
  const pRamp = 1 - Math.exp(-sf * 0.34);

  if (rig === 'sable') {
    if (state === 'block' || state === 'blockstun') {
      pose.frontHandX = 30; pose.frontHandY = -116;
      pose.backHandX = 18; pose.backHandY = -88;
      pose.weaponAngle = -1.3;
    } else if (state === 'hitstun') {
      pose.frontHandX = 2; pose.frontHandY = -124;
      pose.weaponAngle = -1.95;
    } else if (state === 'win') {
      pose.frontHandX = 14; pose.frontHandY = -158;
      pose.backHandX = -34; pose.backHandY = -104;
      pose.weaponAngle = -1.52;
    } else if (state === 'jump') {
      pose.weaponAngle = -0.7;
    } else if (state === 'crouch') {
      pose.weaponAngle = -0.1;
    } else if (state === 'attack') {
      if (move === 'light') {
        if (phase === 'startup') {
          pose.frontHandX = lerp(28, 8, pRamp); pose.frontHandY = -106;
          pose.weaponAngle = lerp(-0.5, -0.15, pRamp);
        } else if (phase === 'active') {
          pose.hipX = 10; pose.torsoLean = 0.26;
          pose.frontHandX = 54; pose.frontHandY = -102; pose.weaponAngle = 0.08;
          pose.swingArc = { type: 'thrust', x: 118, y: -102, len: 82, special: false };
        } else {
          pose.frontHandX = lerp(54, 30, pRamp);
          pose.weaponAngle = lerp(0.08, -0.5, pRamp);
        }
      } else if (move === 'heavy') {
        if (phase === 'startup') {
          pose.frontHandX = lerp(28, -12, pRamp);
          pose.frontHandY = lerp(-104, -156, pRamp);
          pose.weaponAngle = lerp(-0.6, -2.25, pRamp);
        } else if (phase === 'active') {
          pose.hipX = 14; pose.torsoLean = 0.36;
          pose.frontHandX = 44; pose.frontHandY = -82; pose.weaponAngle = 0.44;
          pose.swingArc = { type: 'arc', cx: 10, cy: -108, radius: 120, startAngle: -2.3, endAngle: 0.52, width: 30, special: false };
        } else {
          pose.frontHandX = lerp(44, 28, pRamp);
          pose.frontHandY = lerp(-82, -104, pRamp);
          pose.weaponAngle = lerp(0.44, -0.5, pRamp);
        }
      } else if (move === 'sweep') {
        if (phase === 'active') {
          pose.frontHandX = 46; pose.frontHandY = -42; pose.weaponAngle = 0.32;
          pose.swingArc = { type: 'sweep', cx: 16, cy: -24, rx: 128, ry: 22, special: false };
        }
      } else if (move === 'special') {
        if (phase === 'startup') {
          pose.frontHandX = -14; pose.frontHandY = -148; pose.weaponAngle = -2.42;
        } else if (phase === 'active') {
          pose.hipX = 20; pose.torsoLean = 0.4;
          pose.frontHandX = 52; pose.frontHandY = -88; pose.weaponAngle = 0.3;
          pose.swingArc = { type: 'arc', cx: 14, cy: -110, radius: 136, startAngle: -2.52, endAngle: 0.56, width: 42, special: true };
        } else {
          pose.frontHandX = lerp(52, 28, pRamp);
          pose.weaponAngle = lerp(0.3, -0.5, pRamp);
        }
      } else if (move === 'throw') {
        if (phase === 'active') {
          pose.frontHandX = 48; pose.frontHandY = -96;
          pose.backHandX = 34; pose.backHandY = -92;
          pose.weaponAngle = 0.95;
        }
      }
    }
    return;
  }

  // juno
  if (state === 'block' || state === 'blockstun') {
    pose.frontHandX = 24; pose.frontHandY = -114;
    pose.offHandX = 16; pose.offHandY = -100;
    pose.weaponAngle = -0.92; pose.offWeaponAngle = -1.95;
  } else if (state === 'hitstun') {
    pose.weaponAngle = -1.85; pose.offWeaponAngle = 2.1;
  } else if (state === 'win') {
    pose.frontHandX = 12; pose.frontHandY = -156;
    pose.offHandX = -22; pose.offHandY = -118;
    pose.weaponAngle = -1.42; pose.offWeaponAngle = 2.5;
  } else if (state === 'jump') {
    pose.weaponAngle = -0.5;
  } else if (state === 'attack') {
    if (move === 'light') {
      if (phase === 'startup') {
        pose.frontHandX = lerp(24, 10, pRamp); pose.frontHandY = -104; pose.weaponAngle = -0.1;
      } else if (phase === 'active') {
        pose.hipX = 8; pose.torsoLean = 0.22;
        pose.frontHandX = 50; pose.frontHandY = -102; pose.weaponAngle = 0.06;
        pose.swingArc = { type: 'thrust', x: 94, y: -102, len: 60, special: false };
      } else {
        pose.frontHandX = lerp(50, 26, pRamp);
        pose.weaponAngle = lerp(0.06, -0.3, pRamp);
      }
    } else if (move === 'heavy') {
      if (phase === 'startup') {
        pose.frontHandX = lerp(24, -6, pRamp);
        pose.frontHandY = lerp(-102, -150, pRamp);
        pose.weaponAngle = lerp(-0.5, -2.1, pRamp);
      } else if (phase === 'active') {
        pose.hipX = 12; pose.torsoLean = 0.34;
        pose.frontHandX = 44; pose.frontHandY = -94; pose.weaponAngle = 0.52;
        pose.offHandX = 30; pose.offHandY = -92; pose.offWeaponAngle = 0.5;
        pose.swingArc = { type: 'arc', cx: 10, cy: -106, radius: 96, startAngle: -2.1, endAngle: 0.62, width: 20, special: false };
      } else {
        pose.frontHandX = lerp(44, 26, pRamp);
        pose.weaponAngle = lerp(0.52, -0.3, pRamp);
      }
    } else if (move === 'sweep') {
      if (phase === 'active') {
        pose.frontHandX = 30; pose.frontHandY = -50; pose.weaponAngle = 0.4;
        pose.swingArc = { type: 'sweep', cx: 20, cy: -22, rx: 108, ry: 20, special: false };
      }
    } else if (move === 'special') {
      if (phase === 'startup') {
        pose.frontHandX = -10; pose.frontHandY = -140; pose.weaponAngle = -2.3;
      } else if (phase === 'active') {
        pose.hipX = 20; pose.torsoLean = 0.4;
        pose.frontHandX = 56; pose.frontHandY = -100; pose.weaponAngle = 0.12;
        pose.swingArc = { type: 'specialThrust', x: 126, y: -100, len: 128, special: true };
      } else {
        pose.frontHandX = lerp(56, 26, pRamp);
        pose.weaponAngle = lerp(0.12, -0.3, pRamp);
      }
    } else if (move === 'throw') {
      if (phase === 'active') {
        pose.frontHandX = 42; pose.frontHandY = -94;
        pose.backHandX = 26; pose.backHandY = -90;
      }
    }
  }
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
  const headDist = 100;
  const pommelDist = -56;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const headX = handX + cosA * headDist;
  const headY = handY + sinA * headDist;

  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(angle);

  if (forgeRatio > 0.01) {
    const pulse = forgeFull ? (0.85 + 0.15 * Math.sin(time * 12)) : 1;
    const auraR = (58 + forgeRatio * 54) * pulse;
    const aura = ctx.createRadialGradient(headDist, 0, 12, headDist, 0, auraR);
    aura.addColorStop(0, hexToRgba('#fff3e0', clamp(0.48 * forgeRatio * pulse, 0, 1)));
    aura.addColorStop(0.48, hexToRgba(colors.glow, clamp((0.35 + 0.45 * forgeRatio) * pulse, 0, 1)));
    aura.addColorStop(1, hexToRgba(colors.glow, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(headDist, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Heavy charred-oak haft
  ctx.fillStyle = '#4a2c1d';
  ctx.strokeStyle = '#140c08';
  ctx.lineWidth = 2.6;
  roundRectPath(ctx, pommelDist, -7, headDist + 10 - pommelDist, 14, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#663d28';
  ctx.fillRect(pommelDist + 6, -4.5, headDist - pommelDist - 6, 3);

  // Heavy pommel cap and thicker handle bands
  ctx.fillStyle = '#2d313d';
  ctx.strokeStyle = '#140c08';
  ctx.lineWidth = 2.2;
  roundRectPath(ctx, pommelDist - 7, -11, 14, 22, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colors.trim;
  ctx.fillRect(pommelDist - 3, -9.5, 7, 19);

  roundRectPath(ctx, -18, -8.5, 9, 17, 1.5);
  ctx.fill();
  ctx.stroke();

  roundRectPath(ctx, 12, -8.5, 9, 17, 1.5);
  ctx.fill();
  ctx.stroke();

  // Reinforced neck bolster collar
  ctx.fillStyle = colors.trim;
  roundRectPath(ctx, 22, -11.5, 9, 23, 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(headDist, 0);

  // Rear shaft stop collar (behind the head)
  ctx.fillStyle = '#3a4052';
  ctx.strokeStyle = '#12141a';
  ctx.lineWidth = 2.4;
  roundRectPath(ctx, -52, -8, 8, 16, 2);
  ctx.fill();
  ctx.stroke();

  if (forgeRatio > 0.05) {
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 12 + forgeRatio * 26;
  }

  // Rev5 (panel penutup): the head is rebuilt as an unmistakable war hammer —
  // a narrow eye block on a longer haft, striking masses at both ends of a
  // cross-haft bar, bright face plates on the outer ends, and a forward beak
  // spike. The old near-square 92x96 block read as a shield, not a hammer.
  ctx.fillStyle = '#4a5168';
  ctx.strokeStyle = '#111319';
  ctx.lineWidth = 3;
  roundRectPath(ctx, -17, -38, 34, 76, 5);
  ctx.fill();
  ctx.stroke();

  // Striking masses at both ends of the cross bar
  ctx.fillStyle = '#525a70';
  roundRectPath(ctx, -25, -62, 50, 32, 5);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, -25, 30, 50, 32, 5);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Chamfered steel facet sheen on the eye block
  ctx.fillStyle = '#5a6278';
  ctx.beginPath();
  ctx.moveTo(-14, -35);
  ctx.lineTo(14, -35);
  ctx.lineTo(14, 0);
  ctx.lineTo(-14, 0);
  ctx.closePath();
  ctx.fill();

  // Bright hardened striking faces on the outer ends of the masses
  ctx.fillStyle = '#7d86a3';
  ctx.strokeStyle = '#111319';
  ctx.lineWidth = 2.4;
  roundRectPath(ctx, -27, -68, 54, 10, 2.5);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, -27, 58, 54, 10, 2.5);
  ctx.fill();
  ctx.stroke();

  // Forward beak spike — the silhouette cue that says "war hammer"
  ctx.fillStyle = '#6f7794';
  ctx.strokeStyle = '#111319';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(14, -12);
  ctx.lineTo(60, 0);
  ctx.lineTo(14, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rear peen counterweight block
  ctx.fillStyle = '#3a4052';
  roundRectPath(ctx, -31, -13, 15, 26, 3);
  ctx.fill();
  ctx.stroke();

  // Thick waist trim band across the eye
  ctx.fillStyle = colors.trim;
  ctx.fillRect(-17, -7.5, 34, 15);
  ctx.strokeStyle = '#140c08';
  ctx.lineWidth = 2;
  ctx.strokeRect(-17, -7.5, 34, 15);

  // Recessed forge cheek plate
  ctx.fillStyle = '#1b1e28';
  ctx.strokeStyle = '#101218';
  ctx.lineWidth = 2.2;
  roundRectPath(ctx, -15, -34, 30, 68, 4);
  ctx.fill();
  ctx.stroke();

  if (forgeRatio > 0.01) {
    ctx.fillStyle = hexToRgba(colors.glow, clamp(0.16 + 0.56 * forgeRatio, 0, 1));
    roundRectPath(ctx, -15, -34, 30, 68, 4);
    ctx.fill();

    // Glowing striking-face heat vents
    const seamColor = forgeFull ? '#fff3e0' : hexToRgba(colors.glow, clamp(0.35 + 0.65 * forgeRatio, 0, 1));
    ctx.fillStyle = seamColor;
    ctx.fillRect(-20, -52, 40, 3.5);
    ctx.fillRect(-20, 48.5, 40, 3.5);
  }

  // Rev6 (Opus panel): the old anvil-face inlay read as two facing gold
  // triangles — an hourglass — at thumbnail size. Replaced with a single
  // horizontal forge band and one diamond rune at its center.
  const pulseGlow = forgeFull ? (0.88 + 0.12 * Math.sin(time * 14)) : 1;
  const inlayAlpha = clamp((0.28 + 0.72 * forgeRatio) * pulseGlow, 0, 1);
  ctx.save();
  if (forgeRatio > 0.15) {
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 6 + forgeRatio * 18;
  }
  ctx.fillStyle = forgeFull
    ? '#fff3e0'
    : hexToRgba(colors.glow, inlayAlpha);
  ctx.fillRect(-13, -3.5, 26, 7);
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(6.5, 0);
  ctx.lineTo(0, 10);
  ctx.lineTo(-6.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Steel rivets on the striking masses + spike edge highlight.
  // Rev6 root-cause fix: the four rivet arcs used to share ONE path —
  // canvas joins each new arc to the previous subpath's end with a
  // straight line, and the filled web between the four rivets painted
  // two facing gold triangles (the "hourglass" the panels kept flagging
  // on the hammer cheek; the old anvil inlay only hid its pinch point).
  // moveTo before each arc starts a clean subpath instead.
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  for (const [rx, ry] of [[-15, -46], [15, -46], [-15, 46], [15, 46]]) {
    ctx.moveTo(rx + 2.5, ry);
    ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.strokeStyle = hexToRgba('#fff3e0', 0.65);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(18, -9);
  ctx.lineTo(54, -1);
  ctx.stroke();

  ctx.restore();
  ctx.restore();

  if (forgeFull) {
    drawWeaponEmberHints(ctx, headX, headY, colors, time);
  }
}
function drawVeskSpear(ctx, handX, handY, angle, colors, forgeRatio, forgeFull, time, isPrimary) {
  const tipDist = isPrimary ? 86 : 74;
  const buttDist = -52;
  const bladeLen = 52;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const tipX = handX + cosA * (tipDist + bladeLen * 0.5);
  const tipY = handY + sinA * (tipDist + bladeLen * 0.5);

  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(angle);

  if (forgeRatio > 0.01) {
    const pulse = forgeFull ? (0.88 + 0.12 * Math.sin(time * 13 + (isPrimary ? 0 : 1.5))) : 1;
    const auraR = (9 + forgeRatio * 12) * pulse;
    ctx.save();
    ctx.translate(tipDist + bladeLen * 0.44, 0);
    ctx.scale(1.85, 0.48);
    const aura = ctx.createRadialGradient(0, 0, 1.5, 0, 0, auraR);
    aura.addColorStop(0, hexToRgba('#ffffff', 0.22 * forgeRatio * pulse));
    aura.addColorStop(0.45, hexToRgba(colors.glow, (0.16 + 0.28 * forgeRatio) * pulse));
    aura.addColorStop(1, hexToRgba(colors.glow, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tasselWave = Math.sin(time * 11 + (isPrimary ? 0 : 2)) * 5;
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(tipDist - 6, 1.8);
  ctx.quadraticCurveTo(tipDist - 18, 11 + tasselWave, tipDist - 28, 7.5 + tasselWave * 1.3);
  ctx.stroke();

  ctx.fillStyle = '#1f3640';
  ctx.strokeStyle = '#0c161c';
  ctx.lineWidth = 1.7;
  roundRectPath(ctx, buttDist, -2.2, tipDist - buttDist, 4.4, 1.8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colors.trim;
  ctx.fillRect(-8, -2.8, 14, 5.6);
  ctx.beginPath();
  ctx.moveTo(buttDist, -2.8);
  ctx.lineTo(buttDist - 12, 0);
  ctx.lineTo(buttDist, 2.8);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(tipDist, 0);
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 10;
  if (forgeRatio > 0.05) {
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 3 + forgeRatio * 9;
  }

  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.moveTo(-4, -6.5);
  ctx.lineTo(8, -2.2);
  ctx.lineTo(8, 2.2);
  ctx.lineTo(-4, 6.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#b9d8e2';
  ctx.strokeStyle = '#102129';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(0, -2.5);
  ctx.lineTo(11, -5.2);
  ctx.lineTo(bladeLen, 0);
  ctx.lineTo(11, 5.2);
  ctx.lineTo(0, 2.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(3, -0.5);
  ctx.lineTo(bladeLen - 5, 0);
  ctx.stroke();

  if (forgeRatio > 0.01) {
    ctx.fillStyle = hexToRgba(colors.glow, 0.14 + 0.34 * forgeRatio);
    ctx.beginPath();
    ctx.moveTo(3, -1.8);
    ctx.lineTo(12, -3.4);
    ctx.lineTo(bladeLen - 2, 0);
    ctx.lineTo(12, 3.4);
    ctx.lineTo(3, 1.8);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = forgeFull ? '#ffffff' : colors.glow;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(3, 0);
    ctx.lineTo(bladeLen - 3, 0);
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
  const fRatio = clamp(forgeRatio || 0, 0, 1);
  const tNow = time || 0;
  const boost = swingArc.special ? 1 : 0.6 + 0.4 * fRatio;

  const fillCrescentSmear = (cx, cy, aStart, aEnd, rOuterStart, rOuterEnd, maxWidth, fillStyle) => {
    const segs = 20;
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ang = lerp(aStart, aEnd, t);
      const rOut = lerp(rOuterStart, rOuterEnd, t);
      const px = cx + Math.cos(ang) * rOut;
      const py = cy + Math.sin(ang) * rOut;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = segs - 1; i >= 2; i--) {
      const t = i / segs;
      const ang = lerp(aStart, aEnd, t);
      const taper = Math.pow((1 - t) / 0.9, 0.82);
      const rOut = lerp(rOuterStart, rOuterEnd, t);
      const rIn = Math.max(4, rOut - maxWidth * taper);
      ctx.lineTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
    }
    ctx.closePath();
    ctx.fill();
  };

  if (swingArc.type === 'arc') {
    const cx = swingArc.cx;
    const cy = swingArc.cy;
    let span = swingArc.endAngle - swingArc.startAngle;
    if (span < -Math.PI) span += Math.PI * 2;
    if (Math.abs(span) < 0.08) span = span < 0 ? -0.08 : 0.08;
    const aStart = swingArc.startAngle;
    const aEnd = aStart + span;
    const pulse = 1 + 0.04 * Math.sin(tNow * 24);

    if (swingArc.special) {
      const specR = swingArc.radius + 6;
      const specW = Math.max(swingArc.width * 1.38, 22) * pulse;
      const tailX = cx + Math.cos(aStart) * specR;
      const tailY = cy + Math.sin(aStart) * specR;
      const tipX = cx + Math.cos(aEnd) * specR;
      const tipY = cy + Math.sin(aEnd) * specR;
      const safeTipX = Math.abs(tipX - tailX) + Math.abs(tipY - tailY) < 1 ? tailX + 1 : tipX;

      ctx.shadowColor = colors.glow;
      ctx.shadowBlur = 24;

      const outerGrad = ctx.createLinearGradient(tailX, tailY, safeTipX, tipY);
      outerGrad.addColorStop(0, hexToRgba(colors.glow, 0.34));
      outerGrad.addColorStop(0.45, hexToRgba(colors.glow, 0.9));
      outerGrad.addColorStop(1, hexToRgba(colors.glow, 0.98));
      fillCrescentSmear(cx, cy, aStart - span * 0.04, aEnd, specR, specR, specW, outerGrad);

      const midGrad = ctx.createLinearGradient(tailX, tailY, safeTipX, tipY);
      midGrad.addColorStop(0, hexToRgba(colors.trim, 0.45));
      midGrad.addColorStop(0.55, hexToRgba(colors.trim, 0.92));
      midGrad.addColorStop(1, hexToRgba('#fff3e0', 0.96));
      fillCrescentSmear(
        cx,
        cy,
        aStart + span * 0.07,
        aEnd,
        specR - specW * 0.11,
        specR,
        specW * 0.72,
        midGrad
      );

      const burstR = 44 + 4 * Math.sin(tNow * 28);
      const burst = ctx.createRadialGradient(tipX, tipY, 2, tipX, tipY, burstR);
      burst.addColorStop(0, hexToRgba('#fff3e0', 0.92));
      burst.addColorStop(0.4, hexToRgba(colors.glow, 0.72));
      burst.addColorStop(1, hexToRgba(colors.glow, 0));
      ctx.fillStyle = burst;
      ctx.beginPath();
      ctx.arc(tipX, tipY, burstR, 0, Math.PI * 2);
      ctx.fill();

      const coreGrad = ctx.createLinearGradient(tailX, tailY, safeTipX, tipY);
      coreGrad.addColorStop(0, hexToRgba('#fff3e0', 0.55));
      coreGrad.addColorStop(0.5, hexToRgba('#fff3e0', 0.96));
      coreGrad.addColorStop(1, '#ffffff');
      fillCrescentSmear(
        cx,
        cy,
        aStart + span * 0.16,
        aEnd,
        specR - specW * 0.22,
        specR,
        specW * 0.44,
        coreGrad
      );
    } else {
      const baseR = swingArc.radius;
      const baseW = Math.max(swingArc.width, 12) * pulse;
      const tailX = cx + Math.cos(aStart) * baseR;
      const tailY = cy + Math.sin(aStart) * baseR;
      const tipX = cx + Math.cos(aEnd) * baseR;
      const tipY = cy + Math.sin(aEnd) * baseR;
      const safeTipX = Math.abs(tipX - tailX) + Math.abs(tipY - tailY) < 1 ? tailX + 1 : tipX;

      ctx.shadowColor = colors.glow;
      ctx.shadowBlur = 10 * boost;

      const edgeGrad = ctx.createLinearGradient(tailX, tailY, safeTipX, tipY);
      edgeGrad.addColorStop(0, hexToRgba(colors.glow, 0.34 * boost));
      edgeGrad.addColorStop(0.45, hexToRgba(colors.glow, 0.86 * boost));
      edgeGrad.addColorStop(1, hexToRgba(colors.glow, 0.96 * boost));
      fillCrescentSmear(cx, cy, aStart, aEnd, baseR, baseR, baseW, edgeGrad);

      const coreGrad = ctx.createLinearGradient(tailX, tailY, safeTipX, tipY);
      coreGrad.addColorStop(0, hexToRgba('#fff3e0', 0.42 * boost));
      coreGrad.addColorStop(0.55, hexToRgba('#fff3e0', 0.9 * boost));
      coreGrad.addColorStop(1, hexToRgba('#fff3e0', 0.98 * boost));
      fillCrescentSmear(
        cx,
        cy,
        aStart + span * 0.12,
        aEnd,
        baseR - baseW * 0.18,
        baseR,
        baseW * 0.52,
        coreGrad
      );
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
      const cy = swingArc.y;
      const pulse = Math.sin(tNow * 22) * 2.5;
      const hornX = swingArc.x + 6;
      const hornH = 46 + pulse;
      const innerApexX = swingArc.x + 26;
      const outerApexX = swingArc.x + 62 + pulse;
      const innerCtrlX = hornX + (innerApexX - hornX) / 0.75;
      const outerCtrlX = hornX + (outerApexX - hornX) / 0.75;

      const aura = ctx.createRadialGradient(
        swingArc.x + 42,
        cy,
        4,
        swingArc.x + 42,
        cy,
        56
      );
      aura.addColorStop(0, hexToRgba(colors.glow, 0.65));
      aura.addColorStop(0.6, hexToRgba(colors.glow, 0.25));
      aura.addColorStop(1, hexToRgba(colors.glow, 0));
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(swingArc.x + 42, cy, 56, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = colors.glow;
      ctx.shadowBlur = 28;

      const sickleGrad = ctx.createLinearGradient(innerApexX - 8, cy, outerApexX, cy);
      sickleGrad.addColorStop(0, hexToRgba(colors.glow, 0.94));
      sickleGrad.addColorStop(0.52, hexToRgba(colors.glow, 0.98));
      sickleGrad.addColorStop(0.8, hexToRgba(colors.trim, 0.98));
      sickleGrad.addColorStop(1, '#fff3e0');

      ctx.fillStyle = sickleGrad;
      ctx.beginPath();
      ctx.moveTo(hornX, cy - hornH);
      ctx.bezierCurveTo(
        outerCtrlX,
        cy - hornH * 0.55,
        outerCtrlX,
        cy + hornH * 0.55,
        hornX,
        cy + hornH
      );
      ctx.bezierCurveTo(
        innerCtrlX,
        cy + hornH * 0.55,
        innerCtrlX,
        cy - hornH * 0.55,
        hornX,
        cy - hornH
      );
      ctx.closePath();
      ctx.fill();

      const edgeInnerApexX = outerApexX - 12;
      const edgeInnerCtrlX = hornX + (edgeInnerApexX - hornX) / 0.75;
      ctx.fillStyle = hexToRgba('#fff3e0', 0.96);
      ctx.beginPath();
      ctx.moveTo(hornX, cy - hornH);
      ctx.bezierCurveTo(
        outerCtrlX,
        cy - hornH * 0.55,
        outerCtrlX,
        cy + hornH * 0.55,
        hornX,
        cy + hornH
      );
      ctx.bezierCurveTo(
        edgeInnerCtrlX,
        cy + hornH * 0.55,
        edgeInnerCtrlX,
        cy - hornH * 0.55,
        hornX,
        cy - hornH
      );
      ctx.closePath();
      ctx.fill();
    }
  } else if (swingArc.type === 'sweep') {
    const cx = swingArc.cx;
    const cy = swingArc.cy;
    const rx = Math.max(swingArc.rx, 6);
    const ry = Math.max(swingArc.ry, 4);
    const x0 = cx + Math.cos(-0.35) * rx;
    const y0 = cy + Math.sin(-0.35) * ry;
    const x1 = cx + Math.cos(1.48) * rx;
    const y1 = cy + Math.sin(1.48) * ry;

    ctx.lineCap = 'butt';

    const glowGrad = ctx.createLinearGradient(x0, y0, x1, y1);
    glowGrad.addColorStop(0, hexToRgba(colors.glow, 0));
    glowGrad.addColorStop(0.18, hexToRgba(colors.glow, 0.52 * boost));
    glowGrad.addColorStop(0.58, hexToRgba(colors.glow, 0.8 * boost));
    glowGrad.addColorStop(0.88, hexToRgba(colors.glow, 0.58 * boost));
    glowGrad.addColorStop(1, hexToRgba(colors.glow, 0));

    ctx.strokeStyle = glowGrad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, -0.35, 1.48);
    ctx.stroke();

    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, -0.24, 1.34);
    ctx.stroke();

    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, -0.12, 1.18);
    ctx.stroke();

    const coreGrad = ctx.createLinearGradient(x0, y0, x1, y1);
    coreGrad.addColorStop(0, hexToRgba('#fff3e0', 0));
    coreGrad.addColorStop(0.24, hexToRgba('#fff3e0', 0.72 * boost));
    coreGrad.addColorStop(0.68, hexToRgba('#fff3e0', 0.92 * boost));
    coreGrad.addColorStop(0.92, hexToRgba('#fff3e0', 0.78 * boost));
    coreGrad.addColorStop(1, hexToRgba('#fff3e0', 0));

    ctx.strokeStyle = coreGrad;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(rx - 4, 3), Math.max(ry - 3, 2), 0, -0.14, 1.32);
    ctx.stroke();

    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(rx - 4, 3), Math.max(ry - 3, 2), 0, -0.24, 1.44);
    ctx.stroke();
  }

  ctx.restore();
}
// Filled energy guard shield (panel fix: the old 3-4px arc line did not
// read as a block at thumbnail size). A wide translucent band with a
// bright rim, drawn in front of the blocking fighter.
function drawGuardShield(ctx, colors, cx, cy, r) {
  ctx.save();
  // Rev6 (Opus panel): the Rev5 cream crescent read as a second slash arc
  // and its bright core never showed. The guard is now a filled,
  // semi-opaque CYAN dome — the same family as the GUARD bar and the
  // block sparks — with a bright cyan rim, so it can only read as an
  // energy shield, never as a weapon trail.
  const domeGrad = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
  domeGrad.addColorStop(0, 'rgba(238, 252, 255, 0.32)');
  domeGrad.addColorStop(0.62, 'rgba(123, 230, 255, 0.28)');
  domeGrad.addColorStop(1, 'rgba(123, 230, 255, 0.10)');
  // Rev7 (Opus round 2): the Rev6 half-dome was closed with closePath, so
  // its body-side edge was the diameter — a hard vertical line that cut
  // across the blocker's torso and read as a clipping bug. The fill is
  // now a FULL ellipse (no straight edge anywhere); the back half wraps
  // the body in faint energy and gets only a whisper of a rim.
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.92, r, 0, 0, Math.PI * 2);
  ctx.fillStyle = domeGrad;
  ctx.fill();

  // Inner sheen band so the dome reads as a curved surface, not a sticker.
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.78, -Math.PI / 2, Math.PI / 2);
  ctx.arc(cx, cy, r * 0.6, Math.PI / 2, -Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = 'rgba(238, 252, 255, 0.18)';
  ctx.fill();

  ctx.save();
  ctx.shadowColor = '#7be6ff';
  ctx.shadowBlur = 13;
  ctx.strokeStyle = 'rgba(238, 252, 255, 0.95)';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.92, r, 0, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(123, 230, 255, 0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.79, r * 0.86, 0, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  // Rev7: faint back rim — the ellipse's body-side edge is defined by a
  // soft curve, never a cut line.
  ctx.strokeStyle = 'rgba(123, 230, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.92, r, 0, Math.PI / 2, Math.PI * 1.5);
  ctx.stroke();
  ctx.restore();
}

function drawBramCharacter(ctx, f, pose, colors, forgeRatio, forgeFull, time) {
  if (pose.koProgress > 0) {
    ctx.save();
    ctx.translate(0, -10);
    // Rev6 (Opus panel): the hammer lies DROPPED on the floor past the
    // head — haft along the floor, head resting on its cheek (the
    // vertical squash sells the cheek-flat lie). It is drawn first,
    // behind the body, and lands clear of the torso: an earlier Rev6
    // placement put the head (and its forge aura) on top of the torso,
    // which buried the whole fallen pose under the glow. Rev5's upright
    // hammer read as a standing tower.
    ctx.fillStyle = 'rgba(8, 4, 6, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-117, 12, 55, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(-216, -2);
    ctx.rotate(-0.1);
    ctx.scale(1, 0.55);
    drawBramHammer(ctx, 0, 0, 0, colors, forgeRatio, forgeFull, time);
    ctx.restore();
    // Rev6: legs folded hard at the knee — thigh cocked up, shin dropped
    // ~80 degrees off the thigh line; the second leg sprawls with a soft
    // bend. Rev5's shallow fold still read as two straight planks.
    drawTaperedLimb(ctx, 2, -4, 34, -31, 24, 20, '#3a221b');
    drawTaperedLimb(ctx, 34, -31, 66, -2, 20, 17, '#2b2e39');
    ctx.fillStyle = '#252833';
    roundRectPath(ctx, 60, -10, 23, 12, 4);
    ctx.fill();
    drawTaperedLimb(ctx, -2, 2, 36, -6, 24, 20, '#4a2c22');
    drawTaperedLimb(ctx, 36, -6, 70, 4, 20, 17, '#323644');
    ctx.fillStyle = '#252833';
    roundRectPath(ctx, 64, -2, 23, 12, 4);
    ctx.fill();
    // Torso: standing-thickness slab (42 vs Rev5's 34), twisted ~12
    // degrees as it fell.
    ctx.save();
    ctx.translate(-28, -8);
    ctx.rotate(-0.21);
    ctx.fillStyle = colors.body;
    ctx.strokeStyle = '#140c0a';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -46, -21, 92, 42, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.trim;
    ctx.fillRect(8, -21, 7, 42);
    ctx.restore();
    // One arm flopped out limp past the shoulder.
    drawTaperedLimb(ctx, -56, -12, -78, -1, 20, 16, colors.skin);
    drawTaperedLimb(ctx, -78, -1, -97, 7, 16, 13, colors.skin);
    ctx.fillStyle = '#232733';
    ctx.beginPath();
    ctx.arc(-99, 8, 8, 0, Math.PI * 2);
    ctx.fill();
    // Helm + horn, resting at the torso's head end.
    ctx.fillStyle = '#2b2f3a';
    ctx.strokeStyle = '#140c0a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(-82, -13, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d9cfb8';
    ctx.beginPath();
    ctx.moveTo(-86, -25);
    ctx.quadraticCurveTo(-102, -43, -92, -49);
    ctx.quadraticCurveTo(-84, -37, -78, -27);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  const rimColor = hexToRgba('#fff3e0', 0.8);

  const hipX = pose.hipX;
  const hipY = pose.hipY;
  const shoulderX = hipX + Math.sin(pose.torsoLean) * pose.torsoLen;
  const shoulderY = hipY - Math.cos(pose.torsoLean) * pose.torsoLen;

  const thighLen = 46;
  const shinLen = 46;
  const backKnee = solveKnee(hipX - 13, hipY, pose.backFootX, pose.backFootY, thighLen, shinLen);
  const frontKnee = solveKnee(hipX + 13, hipY, pose.frontFootX, pose.frontFootY, thighLen, shinLen);

  // Thicker back leg + heavy iron-shod boot (+35% width)
  drawTaperedLimb(ctx, hipX - 13, hipY, backKnee.x, backKnee.y, 35, 28, '#3b2119');
  drawTaperedLimb(ctx, backKnee.x, backKnee.y, pose.backFootX, pose.backFootY - 8, 28, 24, '#2b2e39');
  ctx.fillStyle = '#22252e';
  ctx.strokeStyle = '#121318';
  ctx.lineWidth = 2.4;
  roundRectPath(ctx, pose.backFootX - 15, pose.backFootY - 17, 38, 17, 6);
  ctx.fill();
  ctx.stroke();

  // Thicker back arm + armored fist (+36% width)
  const backShX = shoulderX - 24;
  const backShY = shoulderY + 6;
  const backElbow = solveElbow(backShX, backShY, pose.backHandX, pose.backHandY, 37, 35, 1);
  drawTaperedLimb(ctx, backShX, backShY, backElbow.x, backElbow.y, 29, 23, '#b8835c');
  drawTaperedLimb(ctx, backElbow.x, backElbow.y, pose.backHandX, pose.backHandY, 25, 21, '#2b2f3a');
  ctx.fillStyle = '#232733';
  ctx.strokeStyle = '#121318';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(pose.backHandX, pose.backHandY, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Thicker front leg + armored knee guard + steel-toed boot (+36% width)
  drawTaperedLimb(ctx, hipX + 13, hipY, frontKnee.x, frontKnee.y, 37, 30, '#522b20');
  drawTaperedLimb(ctx, frontKnee.x, frontKnee.y, pose.frontFootX, pose.frontFootY - 8, 30, 26, '#323644');

  ctx.fillStyle = '#3a4052';
  ctx.strokeStyle = '#121318';
  ctx.lineWidth = 2.2;
  roundRectPath(ctx, frontKnee.x - 9, frontKnee.y - 9, 20, 16, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#272b36';
  roundRectPath(ctx, pose.frontFootX - 15, pose.frontFootY - 18, 40, 18, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colors.trim;
  ctx.fillRect(pose.frontFootX + 10, pose.frontFootY - 12, 14, 7);

  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(pose.torsoLean);

  // Heavy squared rear shoulder steel guard for wide block silhouette
  ctx.fillStyle = '#272c3a';
  ctx.strokeStyle = '#12141b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-75, -pose.torsoLen + 13);
  ctx.lineTo(-73, -pose.torsoLen - 8);
  ctx.lineTo(-61, -pose.torsoLen - 13);
  ctx.lineTo(-37, -pose.torsoLen - 10);
  ctx.lineTo(-35, -pose.torsoLen + 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Massive slab-chested blacksmith torso (~+55% wider block, -68..68)
  ctx.fillStyle = colors.skin;
  ctx.strokeStyle = '#160d0a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-46, 4);
  ctx.quadraticCurveTo(-66, -pose.torsoLen * 0.42, -68, -pose.torsoLen + 6);
  ctx.lineTo(-58, -pose.torsoLen - 7);
  ctx.quadraticCurveTo(0, -pose.torsoLen - 13, 58, -pose.torsoLen - 7);
  ctx.lineTo(68, -pose.torsoLen + 6);
  ctx.quadraticCurveTo(67, -pose.torsoLen * 0.42, 48, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Extra-wide heavy blacksmith chest apron bib
  ctx.fillStyle = colors.body;
  ctx.strokeStyle = '#160d0a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-44, 4);
  ctx.lineTo(-52, -pose.torsoLen + 13);
  ctx.lineTo(54, -pose.torsoLen + 13);
  ctx.lineTo(46, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wide heavy leather harness straps + brass buckles
  ctx.strokeStyle = '#5c1f12';
  ctx.lineWidth = 12.5;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(-40, -pose.torsoLen + 16);
  ctx.lineTo(-55, -pose.torsoLen - 7);
  ctx.moveTo(42, -pose.torsoLen + 16);
  ctx.lineTo(57, -pose.torsoLen - 7);
  ctx.stroke();

  ctx.fillStyle = colors.trim;
  ctx.fillRect(-46, -pose.torsoLen + 12, 13, 6);
  ctx.fillRect(35, -pose.torsoLen + 12, 13, 6);

  // Forged iron chest plate detail on bib
  ctx.fillStyle = '#2d3240';
  ctx.strokeStyle = '#140c0a';
  ctx.lineWidth = 2;
  roundRectPath(ctx, -24, -pose.torsoLen + 21, 50, 16, 3);
  ctx.fill();
  ctx.stroke();

  // Wide heavy leather forge apron skirt
  const apronSway = Math.sin(time * 4 + (f.vx || 0) * 0.1) * 2.5;
  ctx.fillStyle = colors.body;
  ctx.strokeStyle = '#160d0a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-46, 0);
  ctx.lineTo(48, 0);
  ctx.lineTo(54 + apronSway, 45);
  ctx.lineTo(-50 + apronSway, 45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Apron pocket & trim hem
  ctx.fillStyle = '#2c1913';
  roundRectPath(ctx, 10 + apronSway * 0.5, 13, 24, 17, 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-47 + apronSway, 40);
  ctx.lineTo(51 + apronSway, 40);
  ctx.stroke();

  // Extra-wide heavy forge belt & buckle
  ctx.fillStyle = '#261814';
  ctx.strokeStyle = '#140a08';
  ctx.lineWidth = 2.2;
  roundRectPath(ctx, -49, -7, 100, 15, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colors.trim;
  roundRectPath(ctx, -5, -11, 26, 22, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#261814';
  roundRectPath(ctx, 1, -5.5, 14, 11, 1.5);
  ctx.fill();

  // Warm rim light along torso & apron front edge
  ctx.save();
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(66, -pose.torsoLen + 7);
  ctx.quadraticCurveTo(65, -pose.torsoLen * 0.42, 47, -8);
  ctx.moveTo(47, 9);
  ctx.lineTo(52 + apronSway, 43);
  ctx.stroke();
  ctx.restore();

  // Head: flat-topped rectangular forge great-helm + wide brim + heavy cheek plates
  ctx.save();
  ctx.translate(3, -pose.torsoLen - 10);
  ctx.rotate(pose.headTilt);

  // Grizzled hair mass tucked below rear helm neck-guard
  ctx.fillStyle = '#cbbba0';
  ctx.strokeStyle = '#1a1410';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-26, 0);
  ctx.lineTo(-33, 13);
  ctx.lineTo(-23, 19);
  ctx.lineTo(-17, 14);
  ctx.lineTo(-11, 18);
  ctx.lineTo(-7, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Heavy braided blacksmith beard mass below visor
  ctx.fillStyle = '#3d1d14';
  ctx.strokeStyle = '#140a08';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-12, 4);
  ctx.lineTo(23, 2);
  ctx.lineTo(27, 20);
  ctx.lineTo(20, 31);
  ctx.lineTo(11, 26);
  ctx.lineTo(2, 31);
  ctx.lineTo(-8, 21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colors.trim;
  roundRectPath(ctx, 5, 17, 16, 5.5, 1.5);
  ctx.fill();
  ctx.stroke();

  // Rectangular dark-steel bucket helm skull (vertical walls, flat roof, zero taper)
  ctx.fillStyle = '#282d3a';
  ctx.strokeStyle = '#101218';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-27, 9);
  ctx.lineTo(-27, -25);
  ctx.lineTo(26, -25);
  ctx.lineTo(26, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Heavy flat-topped anvil crown slab (wide flat horizontal top edge, no point)
  ctx.fillStyle = '#383f52';
  ctx.strokeStyle = '#101218';
  ctx.lineWidth = 2.4;
  roundRectPath(ctx, -29, -26, 57, 7.5, 1.5);
  ctx.fill();
  ctx.stroke();

  // Rev5: crenellated crown rim — a forge-castle battlement silhouette no
  // other fighter shares, readable even at contact-sheet thumbnail size.
  roundRectPath(ctx, -27, -33.5, 12, 8, 1.5);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, -6, -33.5, 12, 8, 1.5);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, 15, -33.5, 12, 8, 1.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colors.trim;
  ctx.fillRect(-26, -23.8, 51, 2.6);

  // Bolted squared steel visor plate over face
  ctx.fillStyle = '#3a4154';
  ctx.strokeStyle = '#101218';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-11, -11);
  ctx.lineTo(27, -11);
  ctx.lineTo(27, 10);
  ctx.lineTo(-8, 10);
  ctx.lineTo(-11, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Heavy side cheek plates (rear-side jowl plate + front jaw flange for rectangular head block)
  ctx.fillStyle = '#2f3648';
  ctx.strokeStyle = '#101218';
  ctx.lineWidth = 2.4;
  roundRectPath(ctx, -30, -9, 22, 24, 2);
  ctx.fill();
  ctx.stroke();

  roundRectPath(ctx, 20, -1, 9, 15, 2);
  ctx.fill();
  ctx.stroke();

  // Wide horizontal forged-steel brim line projecting past both sides
  ctx.fillStyle = '#41495e';
  ctx.strokeStyle = '#101218';
  ctx.lineWidth = 2.4;
  roundRectPath(ctx, -34, -13, 68, 5.2, 1.5);
  ctx.fill();
  ctx.stroke();

  // Cheek-plate & visor rivets + vertical breather vents.
  // Rev6: moveTo before each arc — arcs sharing one path get joined by
  // straight canvas lines whose fill webs between the dots (same
  // root cause as the hammer-cheek hourglass fix above).
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  for (const [rx, ry, rr] of [[-24, -2, 2.2], [-24, 9, 2.2], [-13, -2, 2.3], [24.5, 6, 2]]) {
    ctx.moveTo(rx + rr, ry);
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.fillStyle = '#12151e';
  ctx.fillRect(4, 1.5, 2.6, 6.2);
  ctx.fillRect(9.5, 1.5, 2.6, 6.2);
  ctx.fillRect(15, 1.5, 2.6, 6.2);

  // Narrow glowing eye slit (forge color when forgeFull, trim otherwise)
  ctx.fillStyle = '#101219';
  ctx.fillRect(1, -7.5, 23, 5.5);

  const eyeGlowColor = forgeFull ? colors.glow : colors.trim;
  ctx.save();
  ctx.shadowColor = eyeGlowColor;
  ctx.shadowBlur = forgeFull ? 12 : 6;
  ctx.fillStyle = eyeGlowColor;
  ctx.fillRect(3, -6.2, 19, 3);
  if (forgeFull) {
    ctx.fillStyle = '#fff3e0';
    ctx.fillRect(6, -5.5, 13, 1.6);
  }
  ctx.restore();

  // Warm rim light on flat helm top, wide brim edge & squared visor front
  ctx.save();
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(8, -25);
  ctx.lineTo(27, -25);
  ctx.lineTo(27, -19);
  ctx.moveTo(23, -12);
  ctx.lineTo(33, -12);
  ctx.lineTo(33, -8.5);
  ctx.moveTo(26.5, -7);
  ctx.lineTo(26.5, 12);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
  ctx.restore();

  drawBramHammer(ctx, pose.frontHandX, pose.frontHandY, pose.weaponAngle, colors, forgeRatio, forgeFull, time);

  // Thicker front arm (+36% width)
  const frontShX = shoulderX + 26;
  const frontShY = shoulderY + 6;
  const frontElbow = solveElbow(frontShX, frontShY, pose.frontHandX, pose.frontHandY, 38, 36, 1);
  drawTaperedLimb(ctx, frontShX, frontShY, frontElbow.x, frontElbow.y, 30, 25, colors.skin);

  // Rim light along front upper arm
  {
    const uDx = frontElbow.x - frontShX;
    const uDy = frontElbow.y - frontShY;
    const uLen = Math.hypot(uDx, uDy) || 1;
    let uNx = uDy / uLen;
    let uNy = -uDx / uLen;
    if (uNx * 0.85 - uNy * 0.53 < 0) {
      uNx = -uNx;
      uNy = -uNy;
    }
    ctx.save();
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(frontShX + uNx * 13.5, frontShY + uNy * 13.5);
    ctx.lineTo(frontElbow.x + uNx * 11, frontElbow.y + uNy * 11);
    ctx.stroke();
    ctx.restore();
  }

  // Bigger, squarer steel pauldron (~r31 block, flatter top, wider lame underneath)
  {
    const upperArmAngle = Math.atan2(frontElbow.y - frontShY, frontElbow.x - frontShX);
    const armLift = clamp(upperArmAngle - Math.PI * 0.5, -1.35, 0.65);
    const pauldronRot = pose.torsoLean * 0.7 + armLift * 0.25;

    ctx.save();
    ctx.translate(frontShX + 8, frontShY - 4);
    ctx.rotate(pauldronRot);

    // Wider lower overlapping upper-arm steel lame
    ctx.fillStyle = '#232836';
    ctx.strokeStyle = '#101218';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-27, 6);
    ctx.lineTo(31, 5);
    ctx.lineTo(27, 20);
    ctx.quadraticCurveTo(2, 25, -24, 19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main ~r31 squared flat-topped steel pauldron slab
    ctx.fillStyle = '#2f3546';
    ctx.strokeStyle = '#101218';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-30, 10);
    ctx.lineTo(-29, -15);
    ctx.lineTo(-20, -25);
    ctx.lineTo(24, -25);
    ctx.lineTo(33, -14);
    ctx.lineTo(34, 10);
    ctx.quadraticCurveTo(2, 16, -30, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Squared upper steel bevel sheen
    ctx.fillStyle = '#434b62';
    ctx.beginPath();
    ctx.moveTo(-23, -12);
    ctx.lineTo(-17, -21);
    ctx.lineTo(21, -21);
    ctx.lineTo(27, -12);
    ctx.lineTo(20, -6);
    ctx.lineTo(-16, -6);
    ctx.closePath();
    ctx.fill();

    // Trim edge & rivets
    ctx.strokeStyle = colors.trim;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-28, 9);
    ctx.quadraticCurveTo(2, 15, 32, 9);
    ctx.stroke();

    ctx.fillStyle = colors.trim;
    ctx.beginPath();
    for (const [rx, ry] of [[-18, 5], [-5, 7.5], [9, 7.5], [22, 5]]) {
      ctx.moveTo(rx + 2.4, ry);
      ctx.arc(rx, ry, 2.4, 0, Math.PI * 2);
    }
    ctx.fill();

    // Warm rim light on squared pauldron flat top & front bevel
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, -23.5);
    ctx.lineTo(23, -23.5);
    ctx.lineTo(31.5, -13.5);
    ctx.lineTo(32.5, 8);
    ctx.stroke();

    ctx.restore();
  }

  // Thicker front forearm gauntlet + armored hand
  drawTaperedLimb(ctx, frontElbow.x, frontElbow.y, pose.frontHandX, pose.frontHandY, 26, 22, '#343948');

  // Rim light along front forearm
  {
    const fDx = pose.frontHandX - frontElbow.x;
    const fDy = pose.frontHandY - frontElbow.y;
    const fLen = Math.hypot(fDx, fDy) || 1;
    let fNx = fDy / fLen;
    let fNy = -fDx / fLen;
    if (fNx * 0.85 - fNy * 0.53 < 0) {
      fNx = -fNx;
      fNy = -fNy;
    }
    ctx.save();
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(frontElbow.x + fNx * 11.5, frontElbow.y + fNy * 11.5);
    ctx.lineTo(pose.frontHandX + fNx * 9.5, pose.frontHandY + fNy * 9.5);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = '#282d3a';
  ctx.strokeStyle = '#101218';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(pose.frontHandX, pose.frontHandY, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.arc(pose.frontHandX + 2, pose.frontHandY - 1, 6.5, 0, Math.PI * 2);
  ctx.fill();

  if (pose.guardShield) {
    drawGuardShield(ctx, colors, 40, -108, 78);
  }

  drawAttackSwingTrail(ctx, pose.swingArc, colors, forgeRatio, time);
}
function drawVeskCharacter(ctx, f, pose, colors, forgeRatio, forgeFull, time) {
  if (pose.koProgress > 0) {
    ctx.save();
    ctx.translate(0, -10);
    // Rev6 (Opus panel): spears DROPPED flat on the floorboards, clear of
    // the hands — the primary slid past the feet, the spare across the
    // front. Rev5 left one cocked at head height.
    drawVeskSpear(ctx, -6, 7, -0.04, colors, forgeRatio, forgeFull, time, true);
    if (pose.weaponDropped) {
      drawVeskSpear(ctx, -30, 13, 0.05, colors, forgeRatio, forgeFull, time, false);
    }

    // Rev6: legs folded hard at the knee — thigh cocked up, shin dropped
    // back down; second leg sprawled with a soft bend. The Rev3 fold was
    // too shallow and still read as a plank.
    drawTaperedLimb(ctx, 0, -2, 30, -27, 12, 10, '#0b3844');
    drawTaperedLimb(ctx, 30, -27, 55, -2, 10, 8.5, '#0b3844');
    drawTaperedLimb(ctx, -4, 3, 32, -13, 12.5, 10, colors.body);
    drawTaperedLimb(ctx, 32, -13, 59, 2, 10, 8.8, colors.body);

    // Torso: 30 thick (Rev3 plank was 18.5), twisted ~11 degrees as it fell.
    ctx.save();
    ctx.translate(-26, -7);
    ctx.rotate(-0.19);
    ctx.fillStyle = colors.body;
    ctx.strokeStyle = '#08181f';
    ctx.lineWidth = 2.1;
    roundRectPath(ctx, -31, -15, 62, 30, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.trim;
    ctx.fillRect(9, -15, 7, 30);
    ctx.restore();

    const koWave = Math.sin(time * 5.5) * 1.8;
    ctx.fillStyle = '#040b0f';
    ctx.beginPath();
    ctx.moveTo(-56, -16);
    ctx.lineTo(-71, -19);
    ctx.lineTo(-73, -7);
    ctx.lineTo(-56, -5);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 4;
    ctx.fillStyle = colors.glow;
    ctx.fillRect(-66.5, -16.5, 3.2, 1.8);
    ctx.fillRect(-61.8, -15.2, 2.8, 1.7);
    ctx.restore();

    // One arm flopped out limp past the shoulder.
    drawTaperedLimb(ctx, -50, -4, -68, 4, 9, 7, '#cbb08a');
    drawTaperedLimb(ctx, -68, 4, -83, 9, 7, 5.5, colors.body);

    ctx.save();
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 10;
    ctx.fillStyle = colors.body;
    ctx.strokeStyle = '#08181f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-54, 4);
    ctx.quadraticCurveTo(-72, 6, -93, -4 + koWave);
    ctx.quadraticCurveTo(-78, -17 + koWave * 0.4, -67, -16);
    ctx.lineTo(-64, -7);
    ctx.lineTo(-55, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = colors.trim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-67, -15);
    ctx.quadraticCurveTo(-78, -15 + koWave * 0.4, -90, -3.5 + koWave);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
    return;
  }

  const hipX = pose.hipX;
  const hipY = pose.hipY - 5;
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

  const backShX = shoulderX - 8.5;
  const backShY = shoulderY + 5;
  const offElbow = solveElbow(backShX, backShY, pose.offHandX, pose.offHandY, 32.5, 31.5, -1);
  drawTaperedLimb(ctx, backShX, backShY, offElbow.x, offElbow.y, 10, 7.8, '#cbb08a');
  drawTaperedLimb(ctx, offElbow.x, offElbow.y, pose.offHandX, pose.offHandY, 8.2, 6.5, colors.body);
  drawVeskSpear(ctx, pose.offHandX, pose.offHandY, pose.offWeaponAngle, colors, forgeRatio, forgeFull, time, false);

  const thighLen = 48;
  const shinLen = 49;
  const backKnee = solveKnee(hipX - 5.5, hipY, pose.backFootX, pose.backFootY, thighLen, shinLen);
  const frontKnee = solveKnee(hipX + 5.5, hipY, pose.frontFootX, pose.frontFootY, thighLen, shinLen);

  drawTaperedLimb(ctx, hipX - 5.5, hipY, backKnee.x, backKnee.y, 12.5, 9.2, '#0a3541');
  drawTaperedLimb(ctx, backKnee.x, backKnee.y, pose.backFootX, pose.backFootY - 6, 9.2, 7, '#1b2b34');
  ctx.fillStyle = '#18252d';
  roundRectPath(ctx, pose.backFootX - 7, pose.backFootY - 8.5, 21, 8.5, 3.5);
  ctx.fill();

  drawTaperedLimb(ctx, hipX + 5.5, hipY, frontKnee.x, frontKnee.y, 13.2, 9.6, colors.body);
  drawTaperedLimb(ctx, frontKnee.x, frontKnee.y, pose.frontFootX, pose.frontFootY - 6, 9.8, 7.4, '#223844');
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(frontKnee.x + 1.5, frontKnee.y + 4);
  ctx.lineTo(pose.frontFootX + 1.5, pose.frontFootY - 9);
  ctx.stroke();
  ctx.fillStyle = '#18252d';
  ctx.strokeStyle = '#091318';
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, pose.frontFootX - 7, pose.frontFootY - 9, 22, 9, 3.5);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(pose.torsoLean);

  ctx.fillStyle = colors.body;
  ctx.strokeStyle = '#08171e';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-11.5, 4);
  ctx.quadraticCurveTo(-9.5, -pose.torsoLen * 0.42, -17.5, -pose.torsoLen + 4);
  ctx.quadraticCurveTo(0, -pose.torsoLen - 5, 17.5, -pose.torsoLen + 4);
  ctx.quadraticCurveTo(9.5, -pose.torsoLen * 0.42, 11.5, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-12.5, -pose.torsoLen + 6);
  ctx.lineTo(9.5, -4);
  ctx.moveTo(12.5, -pose.torsoLen + 6);
  ctx.lineTo(-3.5, -17);
  ctx.stroke();

  ctx.fillStyle = colors.trim;
  roundRectPath(ctx, -13.5, -5, 27, 9.5, 3.5);
  ctx.fill();
  ctx.strokeStyle = '#082028';
  ctx.lineWidth = 1.7;
  ctx.stroke();

  ctx.save();
  ctx.translate(2, -pose.torsoLen - 11);
  ctx.rotate(pose.headTilt);
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 10;

  const cowlWave = Math.sin(time * 8.2) * 3.8 - clamp((f.vx || 0) * (f.facing || 1) * 0.45, -5, 5);
  const cowlTipBob = Math.cos(time * 11.4) * 2.2;
  const peakX = -33 - Math.abs(cowlWave) * 0.25;
  const peakY = -21 + cowlWave + cowlTipBob;

  ctx.fillStyle = '#0a2b35';
  ctx.strokeStyle = '#07161d';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(-11, 9);
  ctx.lineTo(11, 8);
  ctx.lineTo(9.5, 1);
  ctx.lineTo(-10, 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#040b0f';
  ctx.strokeStyle = '#07161d';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(12, -9);
  ctx.quadraticCurveTo(12.4, -1, 9.5, 5.5);
  ctx.lineTo(-1, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = colors.glow;
  ctx.shadowBlur = forgeFull ? 8 : 4.5;
  ctx.fillStyle = colors.glow;
  ctx.beginPath();
  ctx.moveTo(2.4, -2.6);
  ctx.lineTo(6.8, -3.6);
  ctx.lineTo(6.3, -1.3);
  ctx.lineTo(2.8, -1.1);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(8.5, -3.8);
  ctx.lineTo(11.4, -3.3);
  ctx.lineTo(11.0, -1.4);
  ctx.lineTo(8.3, -1.7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = colors.body;
  ctx.strokeStyle = '#07161d';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(10.5, 6.5);
  ctx.lineTo(-12, 8);
  ctx.quadraticCurveTo(-15, -5 + cowlWave * 0.35, peakX, peakY);
  ctx.quadraticCurveTo(-7, -21 + cowlWave * 0.4, 16, -9);
  ctx.lineTo(1.5, -6.5);
  ctx.lineTo(0.5, 4.8);
  ctx.lineTo(11.2, 4.0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#082832';
  ctx.beginPath();
  ctx.moveTo(-11, 6.5);
  ctx.quadraticCurveTo(-14.5, -4 + cowlWave * 0.35, peakX + 3.5, peakY + 1.5);
  ctx.quadraticCurveTo(-10, -8 + cowlWave * 0.25, 0.2, 4.5);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(1.8, -6.3);
  ctx.lineTo(15.2, -8.9);
  ctx.quadraticCurveTo(-6, -19.8 + cowlWave * 0.4, peakX + 4.5, peakY + 1.1);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0.8, 5.2);
  ctx.lineTo(10.6, 4.6);
  ctx.stroke();

  ctx.restore();
  ctx.restore();

  if (pose.weaponDropped) {
    drawVeskSpear(ctx, 48, -1.5, -0.1, colors, forgeRatio, forgeFull, time, true);
  } else {
    drawVeskSpear(ctx, pose.frontHandX, pose.frontHandY, pose.weaponAngle, colors, forgeRatio, forgeFull, time, true);
  }

  const frontShX = shoulderX + 9;
  const frontShY = shoulderY + 5;
  const frontElbow = solveElbow(frontShX, frontShY, pose.frontHandX, pose.frontHandY, 32.5, 31.5, 1);
  drawTaperedLimb(ctx, frontShX, frontShY, frontElbow.x, frontElbow.y, 10.8, 8.4, colors.skin);
  drawTaperedLimb(ctx, frontElbow.x, frontElbow.y, pose.frontHandX, pose.frontHandY, 8.8, 6.8, colors.body);
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.arc(pose.frontHandX, pose.frontHandY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  if (pose.guardShield) {
    drawGuardShield(ctx, colors, 34, -110, 76);
  }

  drawAttackSwingTrail(ctx, pose.swingArc, colors, forgeRatio, time);
}
function drawSableAnchor(ctx, handX, handY, angle, colors, forgeRatio, forgeFull, time, extended) {
  const chainLen = extended ? 46 : 26;
  const shaftLen = 44;
  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(angle);
  if (forgeFull) {
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 16;
  }
  // Chain from the fist
  ctx.strokeStyle = '#20242e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(chainLen, 0);
  ctx.stroke();
  ctx.fillStyle = '#454e63';
  for (let i = 0; i < 4; i++) {
    const lx = 6 + i * (chainLen / 4);
    ctx.beginPath();
    ctx.arc(lx, i % 2 ? 2.5 : -2.5, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Anchor shaft + stock (head scaled up ~1.4x in rev4: Neon found the
  // original mini anchor unreadable next to BRAM's hammer).
  const sx = chainLen;
  ctx.fillStyle = '#2c3140';
  ctx.strokeStyle = '#101218';
  ctx.lineWidth = 2.4;
  roundRectPath(ctx, sx, -6, shaftLen, 12, 4);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, sx + 6, -16, 10, 32, 3);
  ctx.fill();
  ctx.stroke();
  // Flukes. Rev8 (AI Studio panel): the old arms were short, thin and the
  // same near-black as the backdrop, so the head read as a plain T bar.
  // Wider sweep, a dark rim pass under a lighter steel core, and bigger
  // palm tips make the ⚓ silhouette read at thumbnail size.
  ctx.lineCap = 'round';
  for (const [strokeStyle, lineWidth] of [['#101218', 15.5], ['#4a5268', 9.5]]) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(sx + shaftLen - 4, 0);
    ctx.quadraticCurveTo(sx + shaftLen + 23, -9, sx + shaftLen + 16, -36);
    ctx.moveTo(sx + shaftLen - 4, 0);
    ctx.quadraticCurveTo(sx + shaftLen + 23, 9, sx + shaftLen + 16, 36);
    ctx.stroke();
  }
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.arc(sx + shaftLen + 16, -36, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sx + shaftLen + 16, 36, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  if (forgeRatio > 0.03) {
    drawWeaponEmberHints(ctx, sx + shaftLen + 6, 0, colors, time);
  }
  ctx.restore();
}

function drawJunoDagger(ctx, x, y, angle, colors, forgeFull, reverse) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + (reverse ? Math.PI : 0));
  if (forgeFull) {
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 12;
  }
  ctx.fillStyle = '#241722';
  roundRectPath(ctx, -12, -3, 13, 6, 2);
  ctx.fill();
  ctx.fillStyle = colors.trim;
  roundRectPath(ctx, 0, -6, 4, 12, 2);
  ctx.fill();
  const bladeGrad = ctx.createLinearGradient(4, 0, 36, 0);
  bladeGrad.addColorStop(0, '#e8e4ee');
  bladeGrad.addColorStop(1, colors.glow);
  ctx.fillStyle = bladeGrad;
  ctx.strokeStyle = '#17101c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(4, -4.5);
  ctx.lineTo(30, -1.2);
  ctx.lineTo(36, 0);
  ctx.lineTo(30, 1.2);
  ctx.lineTo(4, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawSableCharacter(ctx, f, pose, colors, forgeRatio, forgeFull, time) {
  if (pose.koProgress > 0) {
    ctx.save();
    ctx.translate(0, -10);
    // Rev6 (Opus panel): anchor DROPPED on the boards in front of the body,
    // chain slack — Rev5 left it still cocked at the fist.
    drawSableAnchor(ctx, -20, 6, -0.32, colors, forgeRatio, forgeFull, time, false);
    // Rev6: legs folded at the knee (Rev5's were two straight planks) and
    // the torso at standing thickness with a fall twist.
    drawTaperedLimb(ctx, 0, -2, 32, -28, 22, 18, '#2e2a24');
    drawTaperedLimb(ctx, 32, -28, 62, -2, 18, 15, '#23262f');
    drawTaperedLimb(ctx, -4, 3, 34, -9, 22, 18, '#3a332a');
    drawTaperedLimb(ctx, 34, -9, 66, 4, 18, 15, '#2e2a24');
    ctx.save();
    ctx.translate(-16, -7);
    ctx.rotate(-0.2);
    ctx.fillStyle = colors.body;
    ctx.strokeStyle = '#10160f';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -42, -19, 84, 38, 14);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // One arm flopped out limp past the shoulder.
    drawTaperedLimb(ctx, -48, -6, -68, 2, 19, 15, colors.body);
    drawTaperedLimb(ctx, -68, 2, -84, 8, 15, 12, colors.skin);
    ctx.fillStyle = colors.skin;
    ctx.strokeStyle = '#10160f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(-72, -11, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#22392b';
    ctx.beginPath();
    ctx.arc(-72, -15, 17.5, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fill();
    ctx.restore();
    return;
  }

  const hipX = pose.hipX;
  const hipY = pose.hipY;
  const shoulderX = hipX + Math.sin(pose.torsoLean) * pose.torsoLen;
  const shoulderY = hipY - Math.cos(pose.torsoLean) * pose.torsoLen;

  const backKnee = solveKnee(hipX - 17, hipY, pose.backFootX, pose.backFootY, 38, 38);
  const frontKnee = solveKnee(hipX + 17, hipY, pose.frontFootX, pose.frontFootY, 38, 38);

  drawTaperedLimb(ctx, hipX - 17, hipY, backKnee.x, backKnee.y, 32, 25, '#2e2a24');
  drawTaperedLimb(ctx, backKnee.x, backKnee.y, pose.backFootX, pose.backFootY - 7, 25, 21, '#23262f');
  ctx.fillStyle = '#1d2027';
  ctx.strokeStyle = '#0f1116';
  ctx.lineWidth = 2.2;
  roundRectPath(ctx, pose.backFootX - 14, pose.backFootY - 15, 36, 15, 5);
  ctx.fill();
  ctx.stroke();

  // Back arm holding the spare chain coil
  const backShX = shoulderX - 20;
  const backShY = shoulderY + 6;
  const backElbow = solveElbow(backShX, backShY, pose.backHandX, pose.backHandY, 34, 32, 1);
  drawTaperedLimb(ctx, backShX, backShY, backElbow.x, backElbow.y, 27, 21, colors.body);
  drawTaperedLimb(ctx, backElbow.x, backElbow.y, pose.backHandX, pose.backHandY, 22, 18, colors.skin);
  ctx.strokeStyle = '#454e63';
  ctx.lineWidth = 3;
  for (let r = 0; r < 3; r++) {
    ctx.beginPath();
    ctx.arc(pose.backHandX - 4, pose.backHandY + 6, 5.5 + r * 3.6, 0, Math.PI * 2);
    ctx.stroke();
  }


  drawTaperedLimb(ctx, hipX + 17, hipY, frontKnee.x, frontKnee.y, 34, 27, '#3a332a');
  drawTaperedLimb(ctx, frontKnee.x, frontKnee.y, pose.frontFootX, pose.frontFootY - 7, 27, 23, '#2a2e39');
  ctx.fillStyle = '#22252e';
  ctx.strokeStyle = '#0f1116';
  ctx.lineWidth = 2.2;
  roundRectPath(ctx, pose.frontFootX - 14, pose.frontFootY - 16, 38, 16, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colors.trim;
  ctx.fillRect(pose.frontFootX + 8, pose.frontFootY - 11, 12, 6);

  // Torso: a broad harbour-worker's hull in a moss-green coat
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(pose.torsoLean);

  ctx.fillStyle = colors.body;
  ctx.strokeStyle = '#10160f';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-52, 6);
  ctx.quadraticCurveTo(-63, -pose.torsoLen * 0.5, -50, -pose.torsoLen + 2);
  ctx.quadraticCurveTo(0, -pose.torsoLen - 13, 50, -pose.torsoLen + 2);
  ctx.quadraticCurveTo(63, -pose.torsoLen * 0.5, 52, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Iron pauldrons (panels rev4: bare coat shoulders read as plain
  // cartoon next to BRAM's armour).
  ctx.fillStyle = '#3a4052';
  ctx.strokeStyle = '#101218';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-47, -pose.torsoLen + 9, 13.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(47, -pose.torsoLen + 9, 13.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.arc(-47, -pose.torsoLen + 9, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(47, -pose.torsoLen + 9, 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = hexToRgba('#ffffff', 0.07);
  ctx.beginPath();
  ctx.ellipse(6, -pose.torsoLen * 0.42, 34, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  // Coat collar + brass buttons
  ctx.fillStyle = '#22392b';
  ctx.beginPath();
  ctx.moveTo(-30, -pose.torsoLen + 4);
  ctx.lineTo(30, -pose.torsoLen + 4);
  ctx.lineTo(18, -pose.torsoLen + 16);
  ctx.lineTo(-18, -pose.torsoLen + 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colors.trim;
  for (let b = 0; b < 3; b++) {
    ctx.beginPath();
    ctx.arc(0, -pose.torsoLen + 24 + b * 11, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rope belt with a sailor's knot
  ctx.strokeStyle = '#8a6d1f';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-50, 1);
  ctx.lineTo(50, 1);
  ctx.stroke();
  ctx.fillStyle = '#8a6d1f';
  ctx.beginPath();
  ctx.arc(14, 3, 6, 0, Math.PI * 2);
  ctx.fill();

  // Head: round, bandana, big beard, gold earring
  ctx.save();
  ctx.translate(2, -pose.torsoLen - 6);
  ctx.rotate(pose.headTilt);
  ctx.fillStyle = '#241a12';
  ctx.strokeStyle = '#120c07';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-15, -2);
  ctx.quadraticCurveTo(-18, 16, -6, 21);
  ctx.quadraticCurveTo(2, 25, 10, 21);
  ctx.quadraticCurveTo(19, 15, 15, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colors.skin;
  ctx.beginPath();
  ctx.arc(1, -8, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const tailSway = Math.sin(time * 3.4) * 3;
  ctx.fillStyle = '#22392b';
  ctx.beginPath();
  ctx.arc(1, -11, 20.5, Math.PI * 1.03, Math.PI * 1.97);
  ctx.quadraticCurveTo(-16, -22, -19, -12);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-18, -14);
  ctx.lineTo(-27 - tailSway, 2);
  ctx.lineTo(-19, 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.arc(-15, 3, 3.2, 0, Math.PI * 2);
  ctx.fill();
  // Stern harbour-master face (panels rev4): angled brow, flat mouth,
  // iron brow band — the cartoon smile is gone.
  ctx.fillStyle = '#17110c';
  ctx.beginPath();
  ctx.arc(10, -9, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#17110c';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(1, -15);
  ctx.lineTo(16, -11.5);
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(6, -2);
  ctx.lineTo(14, -2);
  ctx.stroke();
  ctx.strokeStyle = '#3a4052';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(1, -8, 18.6, Math.PI * 1.14, Math.PI * 1.86);
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  // Rev8 (AI Studio panel): dedicated far arm for standing/win poses. The
  // pose-driven back arm hangs from a shoulder joint at x-20 with a 66-unit
  // reach, but SABLE's coat bulges to ±63 — it can never clear the
  // silhouette, so he read as one-armed (pauldron, no arm). This arm is
  // drawn over the coat's edge from the pauldron itself: sleeve down the
  // outside, skin forearm, clenched fist with the spare chain coil.
  if (f.state === 'idle' || f.state === 'win') {
    const pauldronX = hipX - 47;
    const pauldronY = hipY - pose.torsoLen + 9;
    const farElbowX = pauldronX - 17;
    const farElbowY = pauldronY + 26;
    const farFistX = pauldronX - 10;
    const farFistY = pauldronY + 54;
    drawTaperedLimb(ctx, pauldronX, pauldronY, farElbowX, farElbowY, 24, 19, colors.body);
    drawTaperedLimb(ctx, farElbowX, farElbowY, farFistX, farFistY, 19, 15, colors.skin);
    ctx.fillStyle = colors.skin;
    ctx.strokeStyle = '#140c07';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(farFistX, farFistY, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#454e63';
    ctx.lineWidth = 3;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.arc(farFistX - 4, farFistY + 6, 5.5 + r * 3.6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Front arm: rolled sleeve, thick forearm, wrapped fist on the chain
  const frontShX = shoulderX + 20;
  const frontShY = shoulderY + 4;
  const frontElbow = solveElbow(frontShX, frontShY, pose.frontHandX, pose.frontHandY, 34, 32, 1);
  drawTaperedLimb(ctx, frontShX, frontShY, frontElbow.x, frontElbow.y, 28, 22, colors.body);
  drawTaperedLimb(ctx, frontElbow.x, frontElbow.y, pose.frontHandX, pose.frontHandY, 23, 19, colors.skin);
  ctx.fillStyle = colors.skin;
  ctx.strokeStyle = '#140c07';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(pose.frontHandX, pose.frontHandY, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(pose.frontHandX, pose.frontHandY, 9, -0.6, 1.4);
  ctx.stroke();

  drawSableAnchor(
    ctx,
    pose.frontHandX,
    pose.frontHandY,
    pose.weaponAngle,
    colors,
    forgeRatio,
    forgeFull,
    time,
    f.state === 'attack' && pose.swingArc !== null
  );

  if (pose.guardShield) {
    drawGuardShield(ctx, colors, 42, -100, 82);
  }

  drawAttackSwingTrail(ctx, pose.swingArc, colors, forgeRatio, time);
}

function drawJunoCharacter(ctx, f, pose, colors, forgeRatio, forgeFull, time) {
  if (pose.koProgress > 0) {
    ctx.save();
    ctx.translate(0, -10);
    // Rev6 (Opus panel): both daggers DROPPED flat on the boards, clear of
    // the hands — Rev5 left them floating at body height.
    drawJunoDagger(ctx, -78, 10, -0.1, colors, forgeFull, false);
    drawJunoDagger(ctx, 62, 10, 0.12, colors, forgeFull, true);
    // Rev6: legs folded at the knee (Rev5's were straight planks); torso
    // thicker (32 vs 26) with a fall twist.
    drawTaperedLimb(ctx, 0, -2, 30, -25, 15, 12, '#2c1626');
    drawTaperedLimb(ctx, 30, -25, 57, -1, 12, 10, '#3a1c31');
    drawTaperedLimb(ctx, -4, 3, 33, -11, 15, 12, '#3a1c31');
    drawTaperedLimb(ctx, 33, -11, 62, 3, 12, 10, '#2c1626');
    ctx.save();
    ctx.translate(-21, -6);
    ctx.rotate(-0.2);
    ctx.fillStyle = colors.body;
    ctx.strokeStyle = '#170a12';
    ctx.lineWidth = 2.4;
    roundRectPath(ctx, -31, -16, 62, 32, 10);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // One arm flopped out limp past the shoulder.
    drawTaperedLimb(ctx, -42, -4, -60, 4, 11, 9, colors.body);
    drawTaperedLimb(ctx, -60, 4, -75, 9, 9, 7, colors.skin);
    ctx.fillStyle = colors.skin;
    ctx.strokeStyle = '#170a12';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-63, -9, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  const hipX = pose.hipX;
  const hipY = pose.hipY;
  const shoulderX = hipX + Math.sin(pose.torsoLean) * pose.torsoLen;
  const shoulderY = hipY - Math.cos(pose.torsoLen) * pose.torsoLen;

  const backKnee = solveKnee(hipX - 9, hipY, pose.backFootX, pose.backFootY, 40, 42);
  const frontKnee = solveKnee(hipX + 9, hipY, pose.frontFootX, pose.frontFootY, 40, 42);

  drawTaperedLimb(ctx, hipX - 9, hipY, backKnee.x, backKnee.y, 17, 13, '#2c1626');
  drawTaperedLimb(ctx, backKnee.x, backKnee.y, pose.backFootX, pose.backFootY - 6, 13, 10, '#3a1c31');
  ctx.fillStyle = '#241722';
  ctx.strokeStyle = '#12060d';
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, pose.backFootX - 10, pose.backFootY - 13, 27, 12, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colors.trim;
  ctx.fillRect(pose.backFootX - 10, pose.backFootY - 13, 27, 3.2);

  // Back arm -> off-hand dagger (reverse grip)
  const backShX = shoulderX - 13;
  const backShY = shoulderY + 4;
  const backElbow = solveElbow(backShX, backShY, pose.offHandX, pose.offHandY, 28, 26, -1);
  drawTaperedLimb(ctx, backShX, backShY, backElbow.x, backElbow.y, 12, 9, colors.body);
  drawTaperedLimb(ctx, backElbow.x, backElbow.y, pose.offHandX, pose.offHandY, 10, 8, colors.skin);

  drawTaperedLimb(ctx, hipX + 9, hipY, frontKnee.x, frontKnee.y, 18, 14, '#3a1c31');
  drawTaperedLimb(ctx, frontKnee.x, frontKnee.y, pose.frontFootX, pose.frontFootY - 6, 14, 11, '#2c1626');
  ctx.fillStyle = '#241722';
  ctx.strokeStyle = '#12060d';
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, pose.frontFootX - 10, pose.frontFootY - 13, 28, 12, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colors.trim;
  ctx.fillRect(pose.frontFootX - 10, pose.frontFootY - 13, 28, 3.2);

  // Scarf flowing behind the torso
  const scarfSway = Math.sin(time * 5.5) * 5;
  ctx.fillStyle = hexToRgba(colors.glow, 0.45);
  ctx.beginPath();
  ctx.moveTo(shoulderX - 8, shoulderY + 2);
  ctx.quadraticCurveTo(shoulderX - 30, shoulderY + 10 + scarfSway, shoulderX - 44 - scarfSway, shoulderY + 26 + scarfSway);
  ctx.quadraticCurveTo(shoulderX - 26, shoulderY + 16, shoulderX - 6, shoulderY + 14);
  ctx.closePath();
  ctx.fill();

  // Torso: slim wrap top with a diagonal sash
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(pose.torsoLean);
  ctx.fillStyle = colors.body;
  ctx.strokeStyle = '#170a12';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-27, 5);
  ctx.quadraticCurveTo(-33, -pose.torsoLen * 0.5, -26, -pose.torsoLen + 3);
  ctx.quadraticCurveTo(0, -pose.torsoLen - 9, 26, -pose.torsoLen + 3);
  ctx.quadraticCurveTo(33, -pose.torsoLen * 0.5, 27, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-27, 5);
  ctx.quadraticCurveTo(-33, -pose.torsoLen * 0.5, -26, -pose.torsoLen + 3);
  ctx.quadraticCurveTo(0, -pose.torsoLen - 9, 26, -pose.torsoLen + 3);
  ctx.quadraticCurveTo(33, -pose.torsoLen * 0.5, 27, 5);
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-24, -pose.torsoLen + 8);
  ctx.lineTo(22, 6);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#241722';
  ctx.fillRect(-28, -3, 56, 8);
  ctx.fillStyle = colors.trim;
  ctx.fillRect(-4, -4.5, 11, 11);

  // Head: sharp face, headband, high ponytail
  ctx.save();
  ctx.translate(2, -pose.torsoLen - 5);
  ctx.rotate(pose.headTilt);
  const ponySway = Math.sin(time * 6) * 4;
  drawTaperedLimb(ctx, -5, -20, -17 - ponySway, 8 + ponySway * 0.4, 10, 4.5, '#2a1220');
  ctx.fillStyle = colors.skin;
  ctx.strokeStyle = '#170a12';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(1, -6, 16.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2a1220';
  ctx.beginPath();
  ctx.arc(1, -9, 16.8, Math.PI * 1.04, Math.PI * 1.96);
  ctx.quadraticCurveTo(-10, -19, -13, -11);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.arc(1, -8, 15.6, Math.PI * 1.18, Math.PI * 1.62);
  ctx.stroke();
  // Visor slit in VESK's style (panels rev4: the single dot eye read
  // as a geometric-primitive face).
  ctx.fillStyle = '#1c0f18';
  ctx.beginPath();
  ctx.moveTo(-9, -11);
  ctx.lineTo(15, -12.5);
  ctx.lineTo(16, -5);
  ctx.lineTo(-8, -3.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colors.glow;
  ctx.fillRect(2, -8.6, 11, 2.2);
  ctx.strokeStyle = '#170a12';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(6, 3);
  ctx.lineTo(12, 3);
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  // Front arm + lead dagger
  const frontShX = shoulderX + 13;
  const frontShY = shoulderY + 4;
  const frontElbow = solveElbow(frontShX, frontShY, pose.frontHandX, pose.frontHandY, 30, 28, 1);
  drawTaperedLimb(ctx, frontShX, frontShY, frontElbow.x, frontElbow.y, 13, 10, colors.body);
  drawTaperedLimb(ctx, frontElbow.x, frontElbow.y, pose.frontHandX, pose.frontHandY, 10, 8, colors.skin);
  ctx.fillStyle = colors.skin;
  ctx.beginPath();
  ctx.arc(pose.frontHandX, pose.frontHandY, 6.5, 0, Math.PI * 2);
  ctx.fill();

  drawJunoDagger(ctx, pose.offHandX, pose.offHandY, pose.offWeaponAngle, colors, forgeFull, true);
  drawJunoDagger(ctx, pose.frontHandX, pose.frontHandY, pose.weaponAngle, colors, forgeFull, false);

  if (pose.guardShield) {
    drawGuardShield(ctx, colors, 34, -102, 72);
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
// Visual scale for fighters (panel revision 29 Nov 2026): characters render 1.5x
// around their feet so silhouettes read at 720p. Logic (hitboxes, ranges) is unchanged.
const VISUAL_SCALE = 1.5;

export function drawFighter(ctx, f, time = 0) {
  if (!f) return;
  const def = f.def || DEFAULT_BRAM;
  // Rev3 root-cause fix (01:40 WIB): name is the ONLY classifier. The old
  // `def.width < 80` fallback misclassified BRAM as VESK because the live
  // config gives BRAM width 66 (DEFAULT_BRAM is 92) — so every live BRAM
  // render went through drawVeskCharacter (slim body, pointed hood, twin
  // spears) in BRAM's colors. That was the "BRAM holds spears" bug in every
  // screenshot. VESK's own config width is 52, so the heuristic was never
  // needed: name 'VESK' is authoritative.
  const rig =
    def.name === 'VESK'
      ? 'vesk'
      : def.name === 'SABLE'
        ? 'sable'
        : def.name === 'JUNO'
          ? 'juno'
          : 'bram';
  const isVesk = rig === 'vesk';
  const fallback =
    rig === 'vesk'
      ? DEFAULT_VESK
      : rig === 'sable'
        ? DEFAULT_SABLE
        : rig === 'juno'
          ? DEFAULT_JUNO
          : DEFAULT_BRAM;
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
  const shadowRx =
    (f.state === 'ko'
      ? 68
      : rig === 'vesk'
        ? 38
        : rig === 'sable'
          ? 60
          : rig === 'juno'
            ? 32
            : 50) *
    shadowScale *
    VISUAL_SCALE;
  ctx.save();
  ctx.fillStyle = `rgba(10, 5, 8, ${0.46 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(x, STAGE.floorY + 2, shadowRx, 9 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * VISUAL_SCALE, VISUAL_SCALE);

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

  if (f.state === 'win') {
    // Rev5: victory sheen — a warm golden halo behind the winner so the
    // match-end frame celebrates them instead of an idle stance.
    const winGlow = ctx.createRadialGradient(0, -110, 10, 0, -110, 170);
    winGlow.addColorStop(0, 'rgba(255,190,70,0.34)');
    winGlow.addColorStop(1, 'rgba(255,190,70,0)');
    ctx.fillStyle = winGlow;
    ctx.beginPath();
    ctx.arc(0, -110, 170, 0, Math.PI * 2);
    ctx.fill();
  }

  const pose = computeFighterPose(f, rig, time);
  if (rig === 'vesk') {
    drawVeskCharacter(ctx, f, pose, colors, forgeRatio, forgeFull, time);
  } else if (rig === 'sable') {
    drawSableCharacter(ctx, f, pose, colors, forgeRatio, forgeFull, time);
  } else if (rig === 'juno') {
    drawJunoCharacter(ctx, f, pose, colors, forgeRatio, forgeFull, time);
  } else {
    drawBramCharacter(ctx, f, pose, colors, forgeRatio, forgeFull, time);
  }

  // GUARD! callout while a hit is being blocked (panel fix: blocking was
  // unreadable). blockstunFlash is set by Fighter.takeHit; staged shots
  // set the blockstun field directly.
  if (
    f.state !== 'ko' &&
    (f.state === 'blockstun' || (f.blockstunFlash || 0) > 0 || (f.blockstun || 0) > 0)
  ) {
    ctx.save();
    if (facing === -1) ctx.scale(-1, 1);
    setBoldFont(ctx, 15);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#09060e';
    ctx.lineWidth = 4;
    ctx.strokeText('GUARD!', 8, -198);
    ctx.fillStyle = '#fff3e0';
    ctx.fillText('GUARD!', 8, -198);
    ctx.restore();
  }

  if (f.state === 'hitstun' && (f.stateFrame || 0) < 4 && (f.stateFrame || 0) % 2 === 0) {
    ctx.fillStyle = 'rgba(255, 243, 224, 0.28)';
    ctx.beginPath();
    ctx.ellipse(
      pose.hipX,
      pose.hipY - 26,
      rig === 'vesk' ? 38 : rig === 'sable' ? 56 : rig === 'juno' ? 32 : 50,
      82,
      0,
      0,
      Math.PI * 2
    );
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
    ctx.fillStyle = '#D6D3D1';
    const labelX = isLeft ? (forgeX + 4) : (forgeX + forgeW - 4);
    ctx.fillText(`FORGE ${Math.floor(forgeVal)}%`, labelX, forgeY + forgeH + 5);
  }

  // Guard meter: a slim bar under the Forge meter. Blocking drains it;
  // empty means the next blocked hit causes a GUARD BREAK.
  if (typeof fighter?.guard === 'number') {
    const guardRatio = clamp(fighter.guard / 100, 0, 1);
    const guardW = 200;
    const guardH = 10;
    const guardY = forgeY + forgeH + 30;
    const guardX = isLeft ? barX : barX + barW - guardW;
    ctx.fillStyle = COLORS.hudBg;
    roundRectPath(ctx, guardX - 2, guardY - 2, guardW + 4, guardH + 4, 3);
    ctx.fill();
    if (guardRatio > 0.005) {
      const gw = guardW * guardRatio;
      const gx = isLeft ? guardX : guardX + guardW - gw;
      ctx.save();
      if (guardRatio < 0.3) {
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 9;
      }
      ctx.fillStyle = guardRatio < 0.3 ? '#ef4444' : '#8fb8c9';
      roundRectPath(ctx, gx, guardY, gw, guardH, 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.textAlign = isLeft ? 'left' : 'right';
    ctx.textBaseline = 'top';
    setBoldFont(ctx, 9);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText('GUARD', isLeft ? guardX + 1 : guardX + guardW - 1, guardY + guardH + 3);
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

function drawSplashBanner(ctx, headline, subline, accentColor, fontSize = 76, alpha = 1, scale = 1, cyRatio = 0.43) {
  const cx = STAGE.width * 0.5;
  const cy = STAGE.height * cyRatio;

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

  // Soft dark gradient behind the top HUD strip (Neon rev4 fix: a
  // background chain end grazed P2's title text).
  const topGrad = ctx.createLinearGradient(0, 0, 0, 100);
  topGrad.addColorStop(0, 'rgba(8, 6, 12, 0.5)');
  topGrad.addColorStop(1, 'rgba(8, 6, 12, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, STAGE.width, 100);

  drawFighterHudSide(ctx, p1, true, animTime);
  drawFighterHudSide(ctx, p2, false, animTime);
  drawCenterTimer(ctx, match, animTime);

  // Combo counter + finisher name, fed by Match.comboInfo.
  if (Array.isArray(match.comboInfo)) {
    for (let i = 0; i < 2; i++) {
      const info = match.comboInfo[i];
      if (!info || info.frames <= 0 || info.count < 2) continue;
      const isLeft = i === 0;
      ctx.save();
      ctx.globalAlpha = clamp(info.frames / 18, 0, 1);
      ctx.translate(isLeft ? 58 : STAGE.width - 58, 198);
      const pop = info.frames > 67 ? Math.min(1.8, 1 + (info.frames - 67) * 0.03) : 1;
      ctx.scale(pop, pop);
      ctx.textAlign = isLeft ? 'left' : 'right';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      setBoldFont(ctx, 30);
      ctx.strokeStyle = '#09060e';
      ctx.lineWidth = 6;
      const hitText = `${info.count} HITS`;
      ctx.strokeText(hitText, 0, 0);
      ctx.fillStyle = COLORS.gold;
      ctx.fillText(hitText, 0, 0);
      if (info.finisherName) {
        setBoldFont(ctx, 19);
        ctx.lineWidth = 5;
        ctx.strokeText(`${info.finisherName}!`, 0, 31);
        ctx.fillStyle = COLORS.lavaBright;
        ctx.fillText(`${info.finisherName}!`, 0, 31);
      }
      ctx.restore();
    }
  }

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
    // Winner banners ride high (panel fix: at 0.43 the band decapitated
    // the winner's victory pose).
    drawSplashBanner(ctx, bannerText, null, accent, 66, 1, clamp(pf / 8, 0.88, 1), 0.295);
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
      clamp(pf / 10, 0.88, 1),
      0.295
    );
  }
}

export const ROSTER_ORDER = ['BRAM', 'VESK', 'SABLE', 'JUNO'];

const SELECT_STATS = {
  BRAM: { weapon: 'FORGE HAMMER', pwr: 5, spd: 2, rng: 2, hp: 3 },
  VESK: { weapon: 'TWIN SPEARS', pwr: 3, spd: 4, rng: 5, hp: 3 },
  SABLE: { weapon: 'CHAIN & ANCHOR', pwr: 4, spd: 1, rng: 3, hp: 5 },
  JUNO: { weapon: 'TWIN DAGGERS', pwr: 2, spd: 5, rng: 1, hp: 2 }
};

const SELECT_CARD = { y: 452, h: 168, w: 272, gap: 16, x0: 72 };

export function selectCardRect(index) {
  return {
    x: SELECT_CARD.x0 + index * (SELECT_CARD.w + SELECT_CARD.gap),
    y: SELECT_CARD.y,
    w: SELECT_CARD.w,
    h: SELECT_CARD.h
  };
}

function drawStatRow(ctx, x, y, label, value, color) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  setBoldFont(ctx, 10);
  ctx.fillStyle = COLORS.muted;
  ctx.fillText(label, x, y);
  for (let s = 0; s < 5; s++) {
    ctx.fillStyle = s < value ? color : 'rgba(61, 48, 55, 0.9)';
    ctx.fillRect(x + 40 + s * 21, y - 3.5, 16, 7);
  }
}

export function drawSelect(ctx, game = {}) {
  const w = STAGE.width;
  const cx = w * 0.5;
  const time = typeof game?.time === 'number' ? game.time : 0;
  const sel = game.select || {};
  const forMode = sel.forMode === 'cpu' ? 'cpu' : 'versus';
  const p1Idx = typeof sel.p1Idx === 'number' ? sel.p1Idx : 0;
  const p2Idx = typeof sel.p2Idx === 'number' ? sel.p2Idx : 1;

  drawStage(ctx, time);

  const previews = Array.isArray(game.selectPreview) ? game.selectPreview : [];
  for (const pf of previews) {
    if (pf) drawFighter(ctx, pf, time);
  }

  ctx.save();
  ctx.fillStyle = 'rgba(10, 8, 16, 0.34)';
  ctx.fillRect(0, 0, w, 150);
  ctx.fillStyle = 'rgba(10, 8, 16, 0.45)';
  ctx.fillRect(0, 428, w, STAGE.height - 428);

  setBoldFont(ctx, 42);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#09060e';
  ctx.lineWidth = 9;
  ctx.strokeText('CHOOSE YOUR FIGHTER', cx, 72);
  const titleGrad = ctx.createLinearGradient(0, 34, 0, 76);
  titleGrad.addColorStop(0, '#fff3e0');
  titleGrad.addColorStop(1, COLORS.forge);
  ctx.fillStyle = titleGrad;
  ctx.fillText('CHOOSE YOUR FIGHTER', cx, 72);

  setBoldFont(ctx, 16);
  ctx.fillStyle = COLORS.gold;
  ctx.fillText(
    forMode === 'cpu'
      ? 'VS CPU — PLAYER 1 PICKS • THE CPU DRAWS ITS FIGHTER AT RANDOM'
      : 'TWO PLAYERS — EACH DUELLIST LOCKS A FIGHTER',
    cx,
    102
  );

  if (typeof sel.framesLeft === 'number') {
    setBoldFont(ctx, 12);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(`AUTO-LOCK IN ${Math.max(0, Math.ceil(sel.framesLeft / 60))}`, cx, 126);
  }

  // Names over the two preview fighters
  const nameSpots = [
    { x: 430, idx: p1Idx, color: COLORS.hpP1, tag: 'P1' },
    { x: 850, idx: p2Idx, color: COLORS.hpP2, tag: forMode === 'cpu' ? 'CPU' : 'P2' }
  ];
  for (const spot of nameSpots) {
    const def = FIGHTERS[ROSTER_ORDER[spot.idx]] || DEFAULT_BRAM;
    ctx.textAlign = 'center';
    setBoldFont(ctx, 25);
    ctx.fillStyle = spot.color;
    ctx.fillText(`${spot.tag} — ${def.name}`, spot.x, 224);
    setBoldFont(ctx, 13);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(def.title.toUpperCase(), spot.x, 244);
  }

  for (let i = 0; i < ROSTER_ORDER.length; i++) {
    const key = ROSTER_ORDER[i];
    const def = FIGHTERS[key];
    const stats = SELECT_STATS[key];
    const rect = selectCardRect(i);
    const isP1 = i === p1Idx;
    const isP2 = i === p2Idx;
    const locked = (isP1 && sel.p1Locked) || (isP2 && sel.p2Locked);

    ctx.fillStyle = locked ? 'rgba(24, 18, 10, 0.94)' : COLORS.hudBg;
    roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 10);
    ctx.fill();

    if (isP1) {
      ctx.strokeStyle = sel.p1Locked ? COLORS.gold : COLORS.hpP1;
      ctx.lineWidth = 3.4;
      roundRectPath(ctx, rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6, 11);
      ctx.stroke();
    }
    if (isP2) {
      ctx.strokeStyle = sel.p2Locked ? COLORS.gold : COLORS.hpP2;
      ctx.lineWidth = 3.4;
      const inset = isP1 ? 4 : -3;
      roundRectPath(ctx, rect.x + inset, rect.y + inset, rect.w - inset * 2, rect.h - inset * 2, 10);
      ctx.stroke();
    }

    const tx = rect.x + 16;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    setBoldFont(ctx, 21);
    ctx.fillStyle = def.colors.trim;
    ctx.fillText(def.name, tx, rect.y + 27);
    setBoldFont(ctx, 10.5);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(def.title.toUpperCase(), tx, rect.y + 43);
    setBoldFont(ctx, 12);
    ctx.fillStyle = COLORS.text;
    ctx.fillText(stats.weapon, tx, rect.y + 62);

    drawStatRow(ctx, tx, rect.y + 84, 'PWR', stats.pwr, def.colors.glow);
    drawStatRow(ctx, tx, rect.y + 101, 'SPD', stats.spd, def.colors.glow);
    drawStatRow(ctx, tx, rect.y + 118, 'RNG', stats.rng, def.colors.glow);
    drawStatRow(ctx, tx, rect.y + 135, 'HP', stats.hp, def.colors.glow);

    setBoldFont(ctx, 9.5);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText('COMBO', tx, rect.y + 156);
    setBoldFont(ctx, 12.5);
    ctx.fillStyle = COLORS.gold;
    const comboLabel = `${def.COMBO.name}  ${def.COMBO.seq
      .map((k) => (k === 'light' ? 'L' : k === 'heavy' ? 'H' : 'S'))
      .join('→')}`;
    ctx.fillText(comboLabel, tx + 44, rect.y + 156);

    if (isP1) {
      ctx.fillStyle = COLORS.hpP1;
      roundRectPath(ctx, rect.x + 8, rect.y - 13, 40, 20, 5);
      ctx.fill();
      setBoldFont(ctx, 12);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff3e0';
      ctx.fillText('P1', rect.x + 28, rect.y + 2);
    }
    if (isP2) {
      ctx.fillStyle = COLORS.hpP2;
      roundRectPath(ctx, rect.x + rect.w - 48, rect.y - 13, 40, 20, 5);
      ctx.fill();
      setBoldFont(ctx, 12);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff3e0';
      ctx.fillText(forMode === 'cpu' ? 'CPU' : 'P2', rect.x + rect.w - 28, rect.y + 2);
    }
    if (locked) {
      ctx.fillStyle = COLORS.gold;
      roundRectPath(ctx, rect.x + rect.w - 76, rect.y + rect.h - 26, 66, 19, 5);
      ctx.fill();
      setBoldFont(ctx, 11.5);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#140d12';
      ctx.fillText('READY', rect.x + rect.w - 43, rect.y + rect.h - 12);
    }
  }

  // Footer hints on a dark bar (Neon rev4 fix: the bare red/cyan text
  // drowned in the lava and chain pattern below the cards). The first
  // row is the combat legend (AI Studio rev4 fix: the combo recipes on
  // the cards use L/H/S letters, so the button mapping must be visible
  // on this screen, not only in How to Play).
  ctx.fillStyle = 'rgba(10, 10, 14, 0.82)';
  ctx.fillRect(0, 620, w, STAGE.height - 620);
  ctx.textBaseline = 'alphabetic';
  setBoldFont(ctx, 12.5);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.text;
  ctx.fillText('P1 COMBAT:  F LIGHT  •  G HEAVY  •  S+F SWEEP  •  F+G THROW  •  H FORGE', 72, 646);
  ctx.textAlign = 'right';
  ctx.fillText('P2 COMBAT:  , LIGHT  •  . HEAVY  •  ↓+, SWEEP  •  ,+. THROW  •  / FORGE', w - 72, 646);
  setBoldFont(ctx, 13.5);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.hpP1;
  ctx.fillText('P1:  A/D MOVE  •  F LOCK  •  G UNLOCK', 72, 676);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.hpP2;
  ctx.fillText(
    forMode === 'cpu' ? 'CPU PICKS WHEN P1 LOCKS' : 'P2:  ←/→ MOVE  •  , LOCK  •  . UNLOCK',
    w - 72,
    676
  );

  const ready =
    forMode === 'cpu' ? sel.p1Locked : sel.p1Locked && sel.p2Locked;
  if (ready) {
    const pulse = 0.8 + 0.2 * Math.sin(time * 8);
    ctx.textAlign = 'center';
    setBoldFont(ctx, 21);
    ctx.fillStyle = `rgba(251, 191, 36, ${pulse})`;
    ctx.fillText('PRESS ENTER — FIGHT!', cx, 678);
  }

  ctx.restore();
}

export function drawShowdown(ctx, game = {}) {
  const cx = STAGE.width * 0.5;
  const sd = game.showdown || {};
  ctx.save();
  ctx.fillStyle = 'rgba(8, 6, 12, 0.45)';
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  setBoldFont(ctx, 64);
  ctx.strokeStyle = '#09060e';
  ctx.lineWidth = 10;
  const p1Name = sd.p1Name || 'BRAM';
  const p2Name = sd.p2Name || 'VESK';
  ctx.strokeText(p1Name, cx - 300, 300);
  ctx.fillStyle = COLORS.hpP1;
  ctx.fillText(p1Name, cx - 300, 300);
  ctx.strokeText(p2Name, cx + 300, 300);
  ctx.fillStyle = COLORS.hpP2;
  ctx.fillText(p2Name, cx + 300, 300);
  setBoldFont(ctx, 84);
  ctx.strokeText('VS', cx, 300);
  const grad = ctx.createLinearGradient(0, 258, 0, 342);
  grad.addColorStop(0, '#fff3e0');
  grad.addColorStop(1, COLORS.lava);
  ctx.fillStyle = grad;
  ctx.fillText('VS', cx, 300);
  setBoldFont(ctx, 30);
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('— CLASH! —', cx, 372);
  ctx.restore();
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
  ctx.fillText('P1:', cardX + 28, cardY + 58);
  ctx.fillStyle = COLORS.text;
  ctx.fillText('WASD Move/Jump/Crouch  •  F Light  G Heavy  H Burst  •  F+G Throw  •  S Block', cardX + 76, cardY + 58);

  ctx.fillStyle = COLORS.hpP2;
  ctx.fillText('P2:', cardX + 28, cardY + 88);
  ctx.fillStyle = COLORS.text;
  ctx.fillText('Arrows Move/Jump/Crouch  •  , Light  . Heavy  / Burst  •  ,+. Throw  •  Down Block', cardX + 76, cardY + 88);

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
  ctx.fillText('• Blocking drains your GUARD meter — an empty guard means GUARD BREAK. Throws beat guard.', px + 48, infoY + 104);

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
  ctx.fillText('• Chain landed hits into a combo — finish your sequence for a named FINISHER.', box2X + 16, infoY + 58);
  ctx.fillText('• Weapon glow intensifies as Forge rises from 0 to 100.', box2X + 16, infoY + 82);
  ctx.fillStyle = COLORS.lavaBright;
  ctx.fillText('• At 100% (FORGE READY), embers erupt & unleash your Special move!', box2X + 16, infoY + 104);

  const tableY = infoY + infoH + 24;
  const tableH = 402;

  const p1Rows = [
    ['W / A / S / D', 'Move / Jump / Crouch', 'Jump-ins cross over — attacks auto-face'],
    ['S (hold)', 'Guard', 'Blocks mid & overhead; crouch-guard blocks low'],
    ['F', 'Light', 'Fast check — the combo starter'],
    ['G', 'Heavy', 'Slow power hit — overheads beat crouch-guard'],
    ['S + F', 'Sweep', 'Low — beats a standing guard'],
    ['F + G', 'THROW', 'Unblockable grab — the answer to turtles'],
    ['H', 'Forge Burst (Special)', 'Needs FORGE READY (100%)']
  ];

  const p2Rows = [
    ['↑ / ← / ↓ / →', 'Move / Jump / Crouch', 'Jump-ins cross over — attacks auto-face'],
    ['Down (hold)', 'Guard', 'Blocks mid & overhead; crouch-guard blocks low'],
    [',', 'Light', 'Fast check — the combo starter'],
    ['.', 'Heavy', 'Slow power hit — overheads beat crouch-guard'],
    ['Down + ,', 'Sweep', 'Low — beats a standing guard'],
    [', + .', 'THROW', 'Unblockable grab — the answer to turtles'],
    ['/', 'Forge Burst (Special)', 'Needs FORGE READY (100%)']
  ];

  drawPlayerMoveTable(
    ctx,
    px + 32,
    tableY,
    boxW,
    tableH,
    'PLAYER 1 — CONTROLS',
    COLORS.hpP1,
    p1Rows
  );

  drawPlayerMoveTable(
    ctx,
    box2X,
    tableY,
    boxW,
    tableH,
    'PLAYER 2 — CONTROLS',
    COLORS.hpP2,
    p2Rows
  );

  setBoldFont(ctx, 15);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('ROSTER — BRAM: forge hammer • VESK: twin spears • SABLE: chain & anchor • JUNO: twin daggers. Combos are listed on the select screen.', cx, py + ph - 14);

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
  const rowStep = rows.length > 6 ? 44 : 52;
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


import { STAGE } from './config.js';
import { createFighterPair } from './fighters.js';
import { Match, CpuBrain } from './combat.js';
import { Particles } from './particles.js';
import {
  drawGame,
  drawMenu,
  drawHowTo,
  drawSelect,
  drawShowdown,
  selectCardRect,
  ROSTER_ORDER,
} from './render.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { applyShot } from './shots.js';

const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;
const FIXED_DT = 1 / 60;
const MAX_ACCUM_DT = 0.1;

const MENU_ITEM_WIDTH = 420;
const MENU_ITEM_HEIGHT = 44;
const MENU_ITEM_X = (CANVAS_WIDTH - MENU_ITEM_WIDTH) / 2;
const MENU_ITEM_YS = [380, 440, 500];

const PAUSE_BTN_WIDTH = 360;
const PAUSE_BTN_HEIGHT = 48;
const PAUSE_BTN_X = (CANVAS_WIDTH - PAUSE_BTN_WIDTH) / 2;
const PAUSE_BTN_YS = [336, 402];

function nextSeededUnit(game) {
  game.seed = (Math.imul(game.seed >>> 0, 1664525) + 1013904223) >>> 0;
  return game.seed / 4294967296;
}

function emptyFighterInput() {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    light: false,
    heavy: false,
    special: false,
    block: false,
  };
}

function normalizePair(raw) {
  if (Array.isArray(raw)) {
    return [raw[0] || emptyFighterInput(), raw[1] || emptyFighterInput()];
  }
  if (raw && typeof raw === 'object') {
    return [
      raw.p1 || raw[0] || emptyFighterInput(),
      raw.p2 || raw[1] || emptyFighterInput(),
    ];
  }
  return [emptyFighterInput(), emptyFighterInput()];
}

function toMatchInput(raw) {
  const r = raw || emptyFighterInput();
  let move = null;
  if (typeof r.move === 'string' && r.move) move = r.move;
  else if (r.special) move = 'special';
  else if (r.throw) move = 'throw';
  else if (r.heavy) move = 'heavy';
  else if (r.crouch && r.light) move = 'sweep';
  else if (r.light) move = 'light';
  return {
    move,
    block: !!r.block,
    left: !!r.left,
    right: !!r.right,
    jump: !!(r.jump || r.up),
    crouch: !!(r.crouch || r.down),
    dash: !!r.dash,
  };
}

function buildMatchInputs(p1Input, p2Input) {
  const pair = [toMatchInput(p1Input), toMatchInput(p2Input)];
  pair.p1 = pair[0];
  pair.p2 = pair[1];
  return pair;
}

function getChestCoords(fighter, fallbackX) {
  const groundRef = STAGE?.groundY ?? STAGE?.floorY ?? STAGE?.floor ?? 580;
  const x = typeof fighter?.x === 'number' ? fighter.x : fallbackX;
  let y = groundRef - 72;
  if (typeof fighter?.chestY === 'number') {
    y = fighter.chestY;
  } else if (typeof fighter?.y === 'number') {
    const h = typeof fighter?.height === 'number' ? fighter.height : 120;
    y = fighter.y > 320 ? fighter.y - h * 0.6 : fighter.y + h * 0.4;
  }
  return { x, y };
}

function extractMoveKey(ev, attacker) {
  const raw =
    ev?.moveKind ||
    ev?.moveType ||
    (typeof ev?.move === 'string'
      ? ev.move
      : ev?.move?.kind || ev?.move?.type || ev?.move?.id || ev?.move?.name) ||
    (typeof attacker?.move === 'string'
      ? attacker.move
      : attacker?.move?.kind || attacker?.move?.name) ||
    'light';
  return String(raw).toLowerCase();
}

function stepParticles(particles) {
  if (!particles || typeof particles.update !== 'function') return;
  if (particles.update.length >= 1) {
    particles.update(FIXED_DT);
  } else {
    particles.update();
  }
}

function hitMenuIndex(mx, my) {
  if (mx < MENU_ITEM_X || mx > MENU_ITEM_X + MENU_ITEM_WIDTH) return -1;
  for (let i = 0; i < MENU_ITEM_YS.length; i++) {
    const y = MENU_ITEM_YS[i];
    if (my >= y && my <= y + MENU_ITEM_HEIGHT) return i;
  }
  for (let i = 0; i < MENU_ITEM_YS.length; i++) {
    const cy = MENU_ITEM_YS[i];
    if (my >= cy - MENU_ITEM_HEIGHT / 2 && my <= cy + MENU_ITEM_HEIGHT / 2) {
      return i;
    }
  }
  return -1;
}

function hitPauseIndex(mx, my) {
  if (mx < PAUSE_BTN_X || mx > PAUSE_BTN_X + PAUSE_BTN_WIDTH) return -1;
  for (let i = 0; i < PAUSE_BTN_YS.length; i++) {
    const y = PAUSE_BTN_YS[i];
    if (my >= y && my <= y + PAUSE_BTN_HEIGHT) return i;
  }
  return -1;
}

function drawPauseOverlay(ctx, game) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 6, 10, 0.74)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const panelW = 440;
  const panelH = 292;
  const panelX = (CANVAS_WIDTH - panelW) / 2;
  const panelY = 214;

  ctx.fillStyle = '#161118';
  ctx.strokeStyle = '#ff6b24';
  ctx.lineWidth = 2.5;
  ctx.fillRect(panelX, panelY, panelW, panelH);
  ctx.strokeRect(panelX, panelY, panelW, panelH);

  ctx.fillStyle = '#ff9d42';
  ctx.fillRect(panelX + 16, panelY + 12, panelW - 32, 3);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 38px Impact, "Arial Black", sans-serif';
  ctx.fillStyle = '#fff3e6';
  ctx.fillText('PAUSED', CANVAS_WIDTH / 2, panelY + 64);

  const labels = ['RESUME', 'QUIT TO MENU'];
  for (let i = 0; i < labels.length; i++) {
    const bx = PAUSE_BTN_X;
    const by = PAUSE_BTN_YS[i];
    const active = game.pauseIndex === i;

    ctx.fillStyle = active ? '#ff6b24' : '#261d29';
    ctx.strokeStyle = active ? '#ffd28a' : '#6e493a';
    ctx.lineWidth = active ? 2.5 : 1.5;
    ctx.fillRect(bx, by, PAUSE_BTN_WIDTH, PAUSE_BTN_HEIGHT);
    ctx.strokeRect(bx, by, PAUSE_BTN_WIDTH, PAUSE_BTN_HEIGHT);

    ctx.font = 'bold 20px "Trebuchet MS", Arial, sans-serif';
    ctx.fillStyle = active ? '#140d12' : '#f5dfd0';
    ctx.fillText(labels[i], CANVAS_WIDTH / 2, by + PAUSE_BTN_HEIGHT / 2 + 1);
  }

  ctx.font = '13px monospace';
  ctx.fillStyle = '#b99c8d';
  ctx.fillText(
    'ENTER: SELECT   |   P / ESC: RESUME   |   M: MUTE',
    CANVAS_WIDTH / 2,
    panelY + panelH - 24
  );
  ctx.restore();
}

export function startGame(canvas) {
  if (!canvas && typeof document !== 'undefined') {
    canvas = document.querySelector('canvas');
  }
  if (!canvas) {
    throw new Error('EMBERCLASH startGame requires a canvas element.');
  }
  if (canvas.__emberclashInstance) {
    return canvas.__emberclashInstance;
  }

  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  if (typeof canvas.setAttribute === 'function' && !canvas.hasAttribute('tabindex')) {
    canvas.setAttribute('tabindex', '0');
  }
  if (canvas.style) {
    canvas.style.outline = 'none';
  }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const ctx = canvas.getContext('2d');
  const initialPair = createFighterPair();
  const fighters = Array.isArray(initialPair)
    ? initialPair
    : [initialPair.p1 || initialPair[0], initialPair.p2 || initialPair[1]];

  const particles = new Particles();
  const sound = new SoundBank();
  const input = new Input(canvas);
  const cpu1 = new CpuBrain(1);
  const cpu2 = new CpuBrain(2);

  let shakeMag = 0;
  let slowmoCounter = 0;
  let prevMatchPhase = null;
  const forgeFullPlayed = [false, false];

  const game = {
    mode: 'menu',
    paused: false,
    time: 0,
    frame: 0,
    shakeX: 0,
    shakeY: 0,
    flash: 0,
    menuIndex: 0,
    seed: 1,
    canvas,
    ctx,
    fighters,
    p1: fighters[0],
    p2: fighters[1],
    match: null,
    particles,
    sound,
    input,
    cpuBrains: [cpu1, cpu2],
    muted: false,
    pauseIndex: 0,
    demo: false,
    shot: null,
    frozen: false,
    bannerText: '',
    select: null,
    selectPreview: null,
    showdown: null,
    picks: ['BRAM', 'VESK'],
    menuIdle: 0,
    demoIndex: 0,
  };

  function playSound(name) {
    if (game.muted || game.frozen) return;
    try {
      sound?.ensure?.();
      sound?.play?.(name);
    } catch (_) {
      // Ignore unsupported cue names or locked audio contexts
    }
  }

  function addShake(amount) {
    if (amount > shakeMag) {
      shakeMag = amount;
    } else {
      shakeMag = Math.min(24, shakeMag + amount * 0.35);
    }
  }

  function resolveDefender(ev) {
    if (ev?.defender) return ev.defender;
    if (ev?.target) return ev.target;
    if (typeof ev?.defenderIndex === 'number') {
      return game.fighters[ev.defenderIndex] || game.fighters[1];
    }
    if (ev?.attacker === game.fighters[0]) return game.fighters[1];
    if (ev?.attacker === game.fighters[1]) return game.fighters[0];
    return game.fighters[1];
  }

  function resolveAttacker(ev, defender) {
    if (ev?.attacker) return ev.attacker;
    if (ev?.source) return ev.source;
    if (typeof ev?.attackerIndex === 'number') {
      return game.fighters[ev.attackerIndex] || game.fighters[0];
    }
    return defender === game.fighters[0] ? game.fighters[1] : game.fighters[0];
  }

  function handleMatchEvent(eventOrType, maybePayload) {
    if (game.frozen) return;
    const ev =
      typeof eventOrType === 'string'
        ? { ...(maybePayload || {}), type: eventOrType }
        : eventOrType || {};
    const type = String(ev.type || ev.kind || ev.event || '').toLowerCase();

    if (type === 'hit' || type === 'attackhit' || type === 'specialhit') {
      const defender = resolveDefender(ev);
      const attacker = resolveAttacker(ev, defender);
      const chest = getChestCoords(defender, CANVAS_WIDTH * 0.5);
      const x = typeof ev.x === 'number' ? ev.x : chest.x;
      const y = typeof ev.y === 'number' ? ev.y : chest.y;
      const moveKey = extractMoveKey(ev, attacker);
      const damage =
        ev.damage ??
        ev.amount ??
        (typeof ev.move === 'object' ? ev.move?.damage : undefined) ??
        10;

      try {
        particles?.spawnSparks?.(x, y);
        if (moveKey.includes('heavy') || moveKey.includes('special')) {
          // Rev6: the heavy-hit second burst shares the exact contact
          // center — the old (dir*8, -8) offset split flash and ring onto
          // two centers. Presentation only; no logic change.
          particles?.spawnSparks?.(x, y);
        }
        // Damage number sits up-right of the victim's head (panel fix 29 Nov 2026:
        // it used to overlap the face at y-22).
        particles?.spawnDamageNumber?.(x + 42, y - 64, Math.max(1, Math.round(damage)));
        if (ev.finisher) {
          particles?.spawnDamageNumber?.(
            x + 42,
            y - 100,
            `${ev.finisher}!`,
            attacker?.def?.colors?.glow || '#ffd24a'
          );
          particles?.spawnBurst?.(x, y);
        }
        if (ev.throw) {
          particles?.spawnBurst?.(x, y);
        }
      } catch (_) {}

      if (
        moveKey.includes('special') ||
        moveKey.includes('burst') ||
        moveKey.includes('forge')
      ) {
        playSound('forge');
        addShake(11);
        game.flash = Math.max(game.flash, 0.24);
        if (!(game.match?.hitstopFrames > 0) && game.match) {
          game.match.hitstopFrames = 10;
        }
      } else if (moveKey.includes('heavy') || moveKey.includes('strong')) {
        playSound('heavy');
        addShake(7.5);
        if (!(game.match?.hitstopFrames > 0) && game.match) {
          game.match.hitstopFrames = 7;
        }
      } else {
        playSound('hit');
        addShake(4);
        if (!(game.match?.hitstopFrames > 0) && game.match) {
          game.match.hitstopFrames = 4;
        }
      }
      return;
    }

    if (type === 'block' || type === 'guard') {
      const defender = resolveDefender(ev);
      const chest = getChestCoords(defender, CANVAS_WIDTH * 0.5);
      const guardOffset = (defender?.facing || 1) * 16;
      const x = typeof ev.x === 'number' ? ev.x : chest.x + guardOffset;
      const y = typeof ev.y === 'number' ? ev.y : chest.y;

      try {
        particles?.spawnBlockSpark?.(x, y);
      } catch (_) {}
      playSound('block');
      addShake(3);
      if (!(game.match?.hitstopFrames > 0) && game.match) {
        game.match.hitstopFrames = 4;
      }
      return;
    }

    if (type === 'guardbreak') {
      const defender = resolveDefender(ev);
      const chest = getChestCoords(defender, CANVAS_WIDTH * 0.5);
      const x = typeof ev.x === 'number' ? ev.x : chest.x;
      const y = typeof ev.y === 'number' ? ev.y : chest.y;

      try {
        particles?.spawnBlockSpark?.(x, y);
        particles?.spawnSparks?.(x, y);
        particles?.spawnDamageNumber?.(x + 30, y - 88, 'GUARD BREAK!', '#ef4444');
      } catch (_) {}
      playSound('heavy');
      addShake(9);
      game.flash = Math.max(game.flash, 0.3);
      return;
    }

    if (type === 'ko' || type === 'knockout') {
      const defender = ev.loser || ev.defender || resolveDefender(ev);
      const chest = getChestCoords(defender, CANVAS_WIDTH * 0.5);
      const x = typeof ev.x === 'number' ? ev.x : chest.x;
      const y = typeof ev.y === 'number' ? ev.y : chest.y;

      try {
        particles?.spawnBurst?.(x, y);
        particles?.spawnSparks?.(x, y);
      } catch (_) {}
      playSound('ko');
      game.flash = 1.0;
      addShake(18);
      slowmoCounter = 40;
      if (game.match) {
        game.match.slowmoFrames = 40;
      }
      return;
    }

    if (type === 'forge' || type === 'forgeready' || type === 'forge_ready') {
      const target = ev.fighter || ev.attacker || null;
      const idx =
        typeof ev.fighterIndex === 'number'
          ? ev.fighterIndex
          : target === game.fighters[1]
          ? 1
          : target === game.fighters[0]
          ? 0
          : -1;
      if (idx >= 0) {
        if (!forgeFullPlayed[idx]) {
          forgeFullPlayed[idx] = true;
          playSound('forge');
        }
      } else {
        playSound('forge');
      }
    }
  }

  function syncForgeReady() {
    for (let i = 0; i < 2; i++) {
      const f = game.fighters[i];
      const forgeVal = Number(f?.forge || 0);
      if (forgeVal < 100) {
        forgeFullPlayed[i] = false;
      } else if (!forgeFullPlayed[i]) {
        forgeFullPlayed[i] = true;
        playSound('forge');
        try {
          const chest = getChestCoords(f, CANVAS_WIDTH * 0.5);
          particles?.spawnEmber?.(chest.x, chest.y);
        } catch (_) {}
      }
    }
  }

  game.match = new Match(fighters, handleMatchEvent);

  function startMatch(targetMode, isDemo = false, picks = null) {
    const nextPair = picks
      ? createFighterPair(picks[0], picks[1])
      : createFighterPair();
    const nextFighters = Array.isArray(nextPair)
      ? nextPair
      : [nextPair.p1 || nextPair[0], nextPair.p2 || nextPair[1]];
    const nextMatch = new Match(nextFighters, handleMatchEvent);

    try {
      particles?.clear?.();
    } catch (_) {}

    game.fighters = nextFighters;
    game.p1 = nextFighters[0];
    game.p2 = nextFighters[1];
    game.match = nextMatch;
    game.mode = targetMode;
    game.demo = Boolean(isDemo);
    game.picks = picks ? [picks[0], picks[1]] : ['BRAM', 'VESK'];
    game.menuIdle = 0;
    game.paused = false;
    game.pauseIndex = 0;
    game.shakeX = 0;
    game.shakeY = 0;
    game.flash = 0;
    game.bannerText = '';
    shakeMag = 0;
    slowmoCounter = 0;
    forgeFullPlayed[0] = (nextFighters[0]?.forge || 0) >= 100;
    forgeFullPlayed[1] = (nextFighters[1]?.forge || 0) >= 100;

    nextMatch.startRound();
  }

  const DEMO_PAIRS = [
    ['SABLE', 'JUNO'],
    ['BRAM', 'VESK'],
    ['BRAM', 'SABLE'],
    ['VESK', 'JUNO'],
    ['BRAM', 'JUNO'],
    ['VESK', 'SABLE'],
  ];

  function startDemoMatch() {
    const picks = DEMO_PAIRS[game.demoIndex % DEMO_PAIRS.length];
    game.demoIndex += 1;
    startMatch('cpu', true, picks);
  }

  function refreshSelectPreview() {
    const s = game.select;
    if (!s) return;
    const pair = createFighterPair(ROSTER_ORDER[s.p1Idx], ROSTER_ORDER[s.p2Idx]);
    pair[0].x = 330;
    pair[1].x = 950;
    game.selectPreview = pair;
  }

  function enterSelect(forMode) {
    game.mode = 'select';
    game.demo = false;
    game.paused = false;
    game.select = {
      forMode,
      p1Idx: 0,
      p2Idx: 1,
      p1Locked: false,
      p2Locked: false,
      framesLeft: 900,
    };
    game.menuIdle = 0;
    refreshSelectPreview();
  }

  function lockP1() {
    const s = game.select;
    if (!s || s.p1Locked) return;
    s.p1Locked = true;
    if (s.forMode === 'cpu') {
      // CPU draw: 85% a different fighter, 15% a mirror match.
      let idx;
      if (nextSeededUnit(game) < 0.15) {
        idx = s.p1Idx;
      } else {
        const others = [0, 1, 2, 3].filter((i) => i !== s.p1Idx);
        idx = others[Math.floor(nextSeededUnit(game) * others.length)];
      }
      s.p2Idx = idx;
      s.p2Locked = true;
      refreshSelectPreview();
    }
  }

  function confirmSelect() {
    const s = game.select;
    if (!s) return;
    const picks = [ROSTER_ORDER[s.p1Idx], ROSTER_ORDER[s.p2Idx]];
    const forMode = s.forMode;
    game.select = null;
    game.selectPreview = null;
    startMatch(forMode, false, picks);
    game.mode = 'showdown';
    game.showdown = {
      p1Name: game.fighters[0].def.name,
      p2Name: game.fighters[1].def.name,
      frames: 45,
      forMode,
    };
  }

  function tickSelect() {
    const s = game.select;
    if (!s) return;
    for (const pf of game.selectPreview || []) {
      pf.stateFrame = (pf.stateFrame || 0) + 1;
    }
    // VS CPU: the CPU card roulettes until P1 locks in.
    if (s.forMode === 'cpu' && !s.p1Locked && game.frame % 8 === 0) {
      s.p2Idx = (s.p2Idx + 1) % ROSTER_ORDER.length;
      refreshSelectPreview();
    }
    s.framesLeft -= 1;
    if (s.framesLeft <= 0) {
      if (!s.p1Locked) lockP1();
      if (s.forMode === 'versus') s.p2Locked = true;
    }
  }

  function quitToMenu() {
    game.paused = false;
    game.pauseIndex = 0;
    game.demo = false;
    game.select = null;
    game.selectPreview = null;
    game.showdown = null;
    game.menuIdle = 0;
    game.mode = 'menu';
    game.shakeX = 0;
    game.shakeY = 0;
    game.flash = 0;
    shakeMag = 0;
    slowmoCounter = 0;
    try {
      particles?.clear?.();
    } catch (_) {}
  }

  function activateMenuSelection(index) {
    if (index === 0) {
      enterSelect('versus');
    } else if (index === 1) {
      enterSelect('cpu');
    } else if (index === 2) {
      game.mode = 'howto';
    }
  }

  function toggleMute() {
    game.muted = !game.muted;
    try {
      sound?.setMuted?.(game.muted);
    } catch (_) {}
  }

  function toLogicalCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  function isFightMode() {
    return (
      game.mode === 'versus' ||
      game.mode === 'cpu' ||
      game.mode === 'fight' ||
      game.mode === 'shot'
    );
  }

  const onMouseMove = (e) => {
    if (game.frozen) return;
    const { x, y } = toLogicalCoords(e.clientX, e.clientY);
    if (game.mode === 'menu') {
      const idx = hitMenuIndex(x, y);
      if (idx !== -1) {
        game.menuIndex = idx;
      }
    } else if (isFightMode() && game.paused) {
      const pIdx = hitPauseIndex(x, y);
      if (pIdx !== -1) {
        game.pauseIndex = pIdx;
      }
    }
  };

  const onMouseDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    try {
      canvas.focus({ preventScroll: true });
    } catch (_) {}
    try {
      sound?.ensure?.();
    } catch (_) {}

    if (game.frozen) return;
    game.menuIdle = 0;
    const { x, y } = toLogicalCoords(e.clientX, e.clientY);

    if (game.mode === 'menu') {
      const idx = hitMenuIndex(x, y);
      if (idx !== -1) {
        game.menuIndex = idx;
        activateMenuSelection(idx);
      }
      return;
    }

    if (game.mode === 'select') {
      const s = game.select;
      if (s) {
        let cardIdx = -1;
        for (let i = 0; i < ROSTER_ORDER.length; i++) {
          const r = selectCardRect(i);
          if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
            cardIdx = i;
            break;
          }
        }
        if (cardIdx !== -1) {
          if (!s.p1Locked) {
            if (s.p1Idx === cardIdx) lockP1();
            else {
              s.p1Idx = cardIdx;
              refreshSelectPreview();
            }
          } else if (s.forMode === 'versus' && !s.p2Locked) {
            if (s.p2Idx === cardIdx) s.p2Locked = true;
            else {
              s.p2Idx = cardIdx;
              refreshSelectPreview();
            }
          }
        } else if (s.p1Locked && (s.forMode === 'cpu' || s.p2Locked)) {
          confirmSelect();
        }
      }
      return;
    }

    if (game.mode === 'howto') {
      game.mode = 'menu';
      return;
    }

    if (isFightMode() && game.demo) {
      quitToMenu();
      return;
    }

    if (isFightMode() && game.paused) {
      const pIdx = hitPauseIndex(x, y);
      if (pIdx === 0) {
        game.paused = false;
      } else if (pIdx === 1) {
        quitToMenu();
      }
    }
  };

  const onKeyDown = (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code || '';
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    try {
      sound?.ensure?.();
    } catch (_) {}

    if (!e.repeat && code === 'KeyM') {
      toggleMute();
      return;
    }

    if (game.frozen) return;
    game.menuIdle = 0;

    if (game.mode === 'select') {
      if (e.repeat) return;
      const s = game.select;
      if (!s) return;
      if (code === 'Escape') {
        quitToMenu();
        return;
      }
      // Player 1: A/D move, F lock, G unlock
      if (!s.p1Locked) {
        if (code === 'KeyA') {
          s.p1Idx = (s.p1Idx + ROSTER_ORDER.length - 1) % ROSTER_ORDER.length;
          refreshSelectPreview();
        } else if (code === 'KeyD') {
          s.p1Idx = (s.p1Idx + 1) % ROSTER_ORDER.length;
          refreshSelectPreview();
        } else if (code === 'KeyF') {
          lockP1();
        }
      } else if (code === 'KeyG') {
        s.p1Locked = false;
        if (s.forMode === 'cpu') s.p2Locked = false;
      }
      // Player 2 (versus): arrows move, Comma lock, Period unlock
      if (s.forMode === 'versus') {
        if (!s.p2Locked) {
          if (code === 'ArrowLeft') {
            s.p2Idx = (s.p2Idx + ROSTER_ORDER.length - 1) % ROSTER_ORDER.length;
            refreshSelectPreview();
          } else if (code === 'ArrowRight') {
            s.p2Idx = (s.p2Idx + 1) % ROSTER_ORDER.length;
            refreshSelectPreview();
          } else if (code === 'Comma') {
            s.p2Locked = true;
          }
        } else if (code === 'Period') {
          s.p2Locked = false;
        }
      }
      if (
        code === 'Enter' &&
        s.p1Locked &&
        (s.forMode === 'cpu' || s.p2Locked)
      ) {
        confirmSelect();
      }
      return;
    }

    if (game.mode === 'menu') {
      if (code === 'ArrowUp' || code === 'KeyW') {
        game.menuIndex = (game.menuIndex + 2) % 3;
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        game.menuIndex = (game.menuIndex + 1) % 3;
      } else if (!e.repeat && (code === 'Enter' || code === 'Space')) {
        activateMenuSelection(game.menuIndex);
      }
      return;
    }

    if (game.mode === 'howto') {
      if (
        !e.repeat &&
        (code === 'Escape' ||
          code === 'Enter' ||
          code === 'Space' ||
          code === 'Backspace')
      ) {
        game.mode = 'menu';
      }
      return;
    }

    if (isFightMode()) {
      if (e.repeat) return;

      if (game.demo && (code === 'Enter' || code === 'Escape')) {
        quitToMenu();
        return;
      }

      if (game.paused) {
        if (
          code === 'ArrowUp' ||
          code === 'KeyW' ||
          code === 'ArrowDown' ||
          code === 'KeyS'
        ) {
          game.pauseIndex = game.pauseIndex === 0 ? 1 : 0;
        } else if (code === 'KeyP' || code === 'Escape') {
          game.paused = false;
        } else if (code === 'KeyQ') {
          quitToMenu();
        } else if (code === 'Enter' || code === 'Space') {
          if (game.pauseIndex === 0) {
            game.paused = false;
          } else {
            quitToMenu();
          }
        }
        return;
      }

      if (code === 'KeyP' || code === 'Escape') {
        game.paused = true;
        game.pauseIndex = 0;
        return;
      }

      if (code === 'KeyR' && game.match?.phase === 'matchEnd') {
        startMatch(game.mode === 'cpu' ? 'cpu' : 'versus', game.demo, game.picks);
      }
    }
  };

  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown);
  }

  const search =
    typeof window !== 'undefined' && window.location
      ? window.location.search
      : '';
  const params = new URLSearchParams(search);
  const shotParam = params.get('shot');
  const demoParam = params.get('demo');

  if (shotParam) {
    // Optional ?pair=SABLE,JUNO stages the shot with a different roster
    // pairing (used by the rev4 dossier: burst/block/ko show the new
    // fighters, the cover keeps the BRAM/VESK rivalry).
    const pairParam = params.get('pair');
    if (pairParam) {
      try {
        const [ka, kb] = pairParam.split(',').map((s) => s.trim().toUpperCase());
        const pair = createFighterPair(ka, kb);
        game.fighters = pair;
        game.p1 = pair[0];
        game.p2 = pair[1];
        game.match = new Match(pair, handleMatchEvent);
      } catch (_) {
        // Unknown pair keys: keep the default BRAM/VESK staging.
      }
    }
    game.match.startRound();
    applyShot(game, shotParam);
    game.shot = shotParam;
    game.frozen = true;
  } else if (demoParam === '1' || demoParam === 'true') {
    startDemoMatch();
  }

  function decayEffects() {
    if (shakeMag > 0.2) {
      const rx = nextSeededUnit(game) * 2 - 1;
      const ry = nextSeededUnit(game) * 2 - 1;
      game.shakeX = rx * shakeMag;
      game.shakeY = ry * shakeMag * 0.78;
      shakeMag *= 0.84;
      if (shakeMag <= 0.2) {
        shakeMag = 0;
        game.shakeX = 0;
        game.shakeY = 0;
      }
    } else {
      game.shakeX *= 0.8;
      game.shakeY *= 0.8;
      if (Math.abs(game.shakeX) < 0.2) game.shakeX = 0;
      if (Math.abs(game.shakeY) < 0.2) game.shakeY = 0;
    }

    if (game.flash > 0) {
      game.flash = Math.max(0, game.flash * 0.86 - 0.018);
    }
  }

  function stepSimulation() {
    if (game.frozen) return;

    if (game.mode === 'menu' || game.mode === 'howto') {
      game.frame += 1;
      game.time = game.frame * FIXED_DT;
      decayEffects();
      if (game.mode === 'menu') {
        // Attract mode: 10 idle seconds on the title screen starts a
        // rotating CPU demo showcasing the whole roster.
        game.menuIdle += 1;
        if (game.menuIdle >= 600) {
          startDemoMatch();
        }
      }
      return;
    }

    if (game.mode === 'select') {
      game.frame += 1;
      game.time = game.frame * FIXED_DT;
      decayEffects();
      tickSelect();
      return;
    }

    if (game.mode === 'showdown') {
      game.frame += 1;
      game.time = game.frame * FIXED_DT;
      decayEffects();
      game.showdown.frames -= 1;
      if (game.showdown.frames <= 0) {
        game.mode = game.showdown.forMode;
        game.showdown = null;
      }
      return;
    }

    if (game.paused) {
      return;
    }

    game.frame += 1;
    game.time = game.frame * FIXED_DT;
    decayEffects();

    const match = game.match;
    if (!match) return;

    if (game.frame % 7 === 0) {
      try {
        const emberX = 36 + nextSeededUnit(game) * (CANVAS_WIDTH - 72);
        const emberY = (STAGE?.groundY ?? STAGE?.floorY ?? 600) + 16;
        particles?.spawnEmber?.(emberX, emberY);
      } catch (_) {}
    }

    if (match.hitstopFrames > 0) {
      match.hitstopFrames -= 1;
      stepParticles(particles);
      return;
    }

    if (match.slowmoFrames > 0 && slowmoCounter === 0) {
      slowmoCounter = match.slowmoFrames;
    }

    if (slowmoCounter > 0) {
      const shouldStep = slowmoCounter % 3 === 0;
      slowmoCounter -= 1;
      match.slowmoFrames = slowmoCounter;
      if (!shouldStep) {
        if (slowmoCounter % 2 === 0) {
          stepParticles(particles);
        }
        return;
      }
    }

    const polled = normalizePair(input?.poll?.());
    let p1In = polled[0];
    let p2In = polled[1];

    if (game.demo) {
      p1In =
        cpu1.decide(game.fighters[0], game.fighters[1], game.frame) ||
        emptyFighterInput();
      // Rev9: P2's brain runs one frame out of phase in demo mode. Two
      // identical deterministic brains fed the same frame counter play in
      // perfect lockstep symmetry and can draw mirror rounds forever.
      p2In =
        cpu2.decide(game.fighters[1], game.fighters[0], game.frame + 1) ||
        emptyFighterInput();
    } else if (game.mode === 'cpu') {
      p2In =
        cpu2.decide(game.fighters[1], game.fighters[0], game.frame) ||
        emptyFighterInput();
    }

    const savedSlowmo = match.slowmoFrames;
    if (slowmoCounter > 0) {
      match.slowmoFrames = 0;
    }

    match.update(buildMatchInputs(p1In, p2In));

    // Rev8 (AI Studio panel): the moment a round is decided (roundEnd /
    // matchEnd), wipe all impact particles so the KO'd fighter's silhouette
    // stays clean under the victory banner — Rev7 left a hitspark frozen on
    // the fallen fighter's waist in the win frame. The KO burst itself still
    // plays through the slow-mo 'ko' phase before this fires.
    if (
      match.phase !== prevMatchPhase &&
      (match.phase === 'roundEnd' || match.phase === 'matchEnd')
    ) {
      try {
        particles?.clearImpact?.();
      } catch (_) {}
    }
    prevMatchPhase = match.phase;

    if (match.slowmoFrames > 0 && slowmoCounter === 0) {
      slowmoCounter = match.slowmoFrames;
    } else if (slowmoCounter > 0) {
      match.slowmoFrames = Math.max(savedSlowmo, slowmoCounter);
    }

    syncForgeReady();
    stepParticles(particles);

    if (game.demo && match.phase === 'matchEnd' && match.phaseFrame > 180) {
      startDemoMatch();
    }
  }

  function renderFrame() {
    if (!ctx) return;
    ctx.save();
    if (game.mode === 'menu') {
      drawMenu(ctx, game);
    } else if (game.mode === 'select') {
      drawSelect(ctx, game);
    } else if (game.mode === 'howto') {
      drawHowTo(ctx, game);
    } else {
      drawGame(ctx, game);
      if (game.mode === 'showdown') {
        drawShowdown(ctx, game);
      }
      if (game.paused) {
        drawPauseOverlay(ctx, game);
      }
    }
    ctx.restore();
  }

  let lastTimestamp = null;
  let accumulator = 0;

  function onAnimationFrame(timestamp) {
    if (lastTimestamp === null) {
      lastTimestamp = timestamp;
    }
    const elapsed = Math.min(
      MAX_ACCUM_DT,
      Math.max(0, (timestamp - lastTimestamp) / 1000)
    );
    lastTimestamp = timestamp;

    if (!game.frozen) {
      accumulator += elapsed;
      while (accumulator >= FIXED_DT) {
        stepSimulation();
        accumulator -= FIXED_DT;
      }
    }

    renderFrame();
    if (game.frozen && typeof window !== 'undefined') window.__shotReady = true;
    requestAnimationFrame(onAnimationFrame);
  }

  try {
    canvas.focus({ preventScroll: true });
  } catch (_) {}

  renderFrame();
  if (game.frozen && typeof window !== 'undefined') window.__shotReady = true;
  requestAnimationFrame(onAnimationFrame);

  canvas.__emberclashInstance = game;
  if (typeof window !== 'undefined') {
    window.__emberclash = game;
  }

  return game;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  setTimeout(() => {
    if (!window.__emberclash) {
      const autoCanvas =
        document.getElementById('game') ||
        document.getElementById('canvas') ||
        document.querySelector('canvas');
      if (autoCanvas) {
        startGame(autoCanvas);
      }
    }
  }, 0);
}

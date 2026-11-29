import { STAGE } from './config.js';

function createDeterministicRng(seedInput) {
  let state = 2166136261 >>> 0;
  const text = String(seedInput || 'emberclash');
  for (let i = 0; i < text.length; i++) {
    state ^= text.charCodeAt(i);
    state = Math.imul(state, 16777619) >>> 0;
  }
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function resolveFighters(game) {
  const list =
    (Array.isArray(game?.fighters) && game.fighters) ||
    (Array.isArray(game?.match?.fighters) && game.match.fighters) ||
    [game?.p1 || game?.match?.p1, game?.p2 || game?.match?.p2].filter(Boolean);

  let bram =
    list.find((f) =>
      String(f?.id || f?.key || f?.name || '')
        .toUpperCase()
        .includes('BRAM')
    ) || list[0];
  let vesk =
    list.find((f) =>
      String(f?.id || f?.key || f?.name || '')
        .toUpperCase()
        .includes('VESK')
    ) || list[1];

  if (bram && bram === vesk && list.length > 1) {
    vesk = list[1];
  }
  return { bram, vesk };
}

function resolveGroundY(bram, vesk) {
  if (typeof STAGE?.groundY === 'number') return STAGE.groundY;
  if (typeof STAGE?.floorY === 'number') return STAGE.floorY;
  if (typeof STAGE?.floor === 'number') return STAGE.floor;
  if (typeof bram?.groundY === 'number') return bram.groundY;
  if (typeof bram?.y === 'number' && bram.y > 100) return bram.y;
  if (typeof vesk?.y === 'number' && vesk.y > 100) return vesk.y;
  return 580;
}

function getActiveStateFrame(fighter, moveName, fallbackFrame) {
  const startup =
    fighter?.moves?.[moveName]?.startup ??
    fighter?.def?.moves?.[moveName]?.startup ??
    fighter?.config?.moves?.[moveName]?.startup;
  if (typeof startup === 'number' && startup >= 0) {
    return startup + 2;
  }
  return fallbackFrame;
}

function configureFighter(fighter, props) {
  if (!fighter || typeof fighter !== 'object') return;
  try {
    fighter.x = props.x;
    fighter.y = props.y;
    fighter.vx = 0;
    fighter.vy = 0;
    fighter.state = props.state;
    fighter.stateFrame = props.stateFrame;
    fighter.move = props.move ?? null;
    fighter.movePhase = props.movePhase ?? null;
    fighter.hp = props.hp;
    fighter.forge = props.forge;
    fighter.roundsWon = props.roundsWon ?? 0;
    fighter.facing = props.facing;
    fighter.onGround = props.onGround !== false;
    fighter.crouching = Boolean(props.crouching);
    fighter.crouch = Boolean(props.crouching);
    fighter.blocking = Boolean(props.blocking);
    fighter.hitstun = props.hitstun ?? 0;
    fighter.hitstunFrames = props.hitstun ?? 0;
    fighter.blockstunFrames = props.blockstun ?? 0;
    if ('moveHit' in fighter) {
      fighter.moveHit = Boolean(props.moveHit);
    }
  } catch (_) {
    // Guard against read-only getters on Fighter implementations
  }
}

function advanceParticles(particles, ticks) {
  if (!particles || typeof particles.update !== 'function') return;
  for (let i = 0; i < ticks; i++) {
    try {
      if (particles.update.length >= 1) {
        particles.update(1 / 60);
      } else {
        particles.update();
      }
    } catch (_) {
      break;
    }
  }
}

function assignMatchWinner(match, bram) {
  if (!match) return;
  const ctorSource = String(match.constructor || '');
  const usesStringName = /this\.winner\s*=\s*[^;\n]*\.name/.test(ctorSource);

  if (usesStringName) {
    match.winner = bram?.name || 'BRAM';
    match.roundWinner = bram?.name || 'BRAM';
    return;
  }

  if (bram && typeof bram === 'object') {
    if (bram.toString === Object.prototype.toString) {
      try {
        Object.defineProperty(bram, 'toString', {
          value() {
            return this.name || 'BRAM';
          },
          configurable: true,
          enumerable: false,
        });
      } catch (_) {}
    }
    match.winner = bram;
    match.roundWinner = bram;
  } else {
    match.winner = 'BRAM';
    match.roundWinner = 'BRAM';
  }
}

export function applyShot(game, name) {
  if (!game || typeof game !== 'object') return game;

  const shotKey = String(name || 'cover').trim().toLowerCase();
  const originalRandom = Math.random;

  try {
    Math.random = createDeterministicRng(shotKey);

    const { match, particles } = game;
    const { bram, vesk } = resolveFighters(game);
    const groundY = resolveGroundY(bram, vesk);

    try {
      game.mode = 'fight';
      game.paused = false;
      game.time = 1.5;
      game.frame = 90;
      game.shakeX = 0;
      game.shakeY = 0;
      game.flash = 0;
      game.bannerText = '';
    } catch (_) {}

    try {
      particles?.clear?.();
    } catch (_) {}

    try {
      if (match) {
        match.phase = 'fight';
        match.phaseFrame = 30;
        match.hitstopFrames = 0;
        match.slowmoFrames = 0;
        match.winner = null;
        match.roundWinner = null;
      }
    } catch (_) {}

    switch (shotKey) {
      case 'burst': {
        try {
          if (match) {
            match.round = 2;
            match.phase = 'fight';
            match.phaseFrame = 30;
            match.timerFrames = 32 * 60;
          }
          configureFighter(bram, {
            x: 520,
            y: groundY,
            state: 'attack',
            stateFrame: getActiveStateFrame(bram, 'special', 14),
            move: 'special',
            movePhase: 'active',
            hp: 64,
            forge: 100,
            roundsWon: 1,
            facing: 1,
            onGround: true,
            moveHit: true,
          });
          configureFighter(vesk, {
            x: 720,
            y: groundY,
            state: 'hitstun',
            stateFrame: 6,
            move: null,
            movePhase: null,
            hp: 34,
            forge: 45,
            roundsWon: 0,
            facing: -1,
            onGround: true,
            hitstun: 16,
          });
          game.flash = 0.14;
          game.shakeX = 2;
          game.shakeY = -1;

          const chestY = groundY - 74;
          particles?.spawnBurst?.(720, chestY);
          particles?.spawnBurst?.(709, chestY - 8);
          particles?.spawnSparks?.(715, chestY);
          particles?.spawnDamageNumber?.(720, chestY - 38, 28);
          particles?.spawnEmber?.(520, groundY - 64);
          advanceParticles(particles, 3);
        } catch (_) {}
        break;
      }

      case 'block': {
        try {
          if (match) {
            match.round = 1;
            match.phase = 'fight';
            match.phaseFrame = 30;
            match.timerFrames = 51 * 60;
          }
          configureFighter(bram, {
            x: 515,
            y: groundY,
            state: 'block',
            stateFrame: 8,
            move: null,
            movePhase: null,
            hp: 88,
            forge: 30,
            roundsWon: 0,
            facing: 1,
            onGround: true,
            crouching: true,
            blocking: true,
            blockstun: 10,
          });
          configureFighter(vesk, {
            x: 715,
            y: groundY,
            state: 'attack',
            stateFrame: getActiveStateFrame(vesk, 'heavy', 13),
            move: 'heavy',
            movePhase: 'active',
            hp: 90,
            forge: 35,
            roundsWon: 0,
            facing: -1,
            onGround: true,
            moveHit: true,
          });

          const guardX = 615;
          const guardY = groundY - 56;
          particles?.spawnBlockSpark?.(guardX, guardY);
          particles?.spawnBlockSpark?.(guardX + 6, guardY - 6);
          particles?.spawnSparks?.(guardX, guardY);
          particles?.spawnEmber?.(420, groundY - 12);
          advanceParticles(particles, 3);
        } catch (_) {}
        break;
      }

      case 'ko': {
        try {
          if (match) {
            match.round = 3;
            match.phase = 'matchEnd';
            match.phaseFrame = 60;
            match.timerFrames = 12 * 60;
            assignMatchWinner(match, bram);
            match.bannerText = 'BRAM WINS';
            match.banner = 'BRAM WINS';
          }
          game.bannerText = 'BRAM WINS';

          configureFighter(bram, {
            x: 540,
            y: groundY,
            state: 'win',
            stateFrame: 40,
            move: null,
            movePhase: null,
            hp: 41,
            forge: 60,
            roundsWon: 2,
            facing: 1,
            onGround: true,
          });
          configureFighter(vesk, {
            x: 740,
            y: groundY,
            state: 'ko',
            stateFrame: 50,
            move: null,
            movePhase: null,
            hp: 0,
            forge: 80,
            roundsWon: 1,
            facing: -1,
            onGround: true,
          });

          particles?.spawnBurst?.(740, groundY - 26);
          particles?.spawnSparks?.(726, groundY - 22);
          particles?.spawnEmber?.(540, groundY - 62);
          particles?.spawnEmber?.(880, groundY - 18);
          advanceParticles(particles, 5);
        } catch (_) {}
        break;
      }

      case 'cover':
      default: {
        try {
          if (match) {
            match.round = 1;
            match.phase = 'fight';
            match.phaseFrame = 30;
            match.timerFrames = 47 * 60;
          }
          configureFighter(bram, {
            x: 510,
            y: groundY,
            state: 'attack',
            stateFrame: getActiveStateFrame(bram, 'heavy', 13),
            move: 'heavy',
            movePhase: 'active',
            hp: 72,
            forge: 55,
            roundsWon: 0,
            facing: 1,
            onGround: true,
          });
          configureFighter(vesk, {
            x: 770,
            y: groundY,
            state: 'attack',
            stateFrame: getActiveStateFrame(vesk, 'light', 8),
            move: 'light',
            movePhase: 'active',
            hp: 68,
            forge: 70,
            roundsWon: 0,
            facing: -1,
            onGround: true,
          });

          const clashX = 640;
          const clashY = groundY - 76;
          particles?.spawnSparks?.(clashX, clashY);
          particles?.spawnSparks?.(clashX - 8, clashY - 10);
          particles?.spawnSparks?.(clashX + 8, clashY + 8);
          particles?.spawnEmber?.(310, groundY - 14);
          particles?.spawnEmber?.(970, groundY - 20);
          advanceParticles(particles, 3);
        } catch (_) {}
        break;
      }
    }
  } catch (_) {
    // Ensure applyShot never throws even if a host contract field is missing
  } finally {
    Math.random = originalRandom;
  }

  return game;
}

import { STAGE } from './config.js';

const initialPoseMap = new WeakMap();
const getPoseWrapMap = new WeakMap();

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

function safeSet(target, key, value) {
  if (!target || typeof target !== 'object') return;
  try {
    let cursor = target;
    while (cursor) {
      const desc = Object.getOwnPropertyDescriptor(cursor, key);
      if (desc) {
        if ('value' in desc && !desc.writable) return;
        if (desc.get && !desc.set) return;
        break;
      }
      cursor = Object.getPrototypeOf(cursor);
    }
    target[key] = value;
  } catch (_) {
    // Guard against frozen objects or strict read-only getters
  }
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

function resolveStageBounds() {
  const width = typeof STAGE?.width === 'number' ? STAGE.width : 1280;
  const wallInset =
    typeof STAGE?.wallMargin === 'number'
      ? STAGE.wallMargin
      : typeof STAGE?.margin === 'number'
      ? STAGE.margin
      : typeof STAGE?.padding === 'number'
      ? STAGE.padding
      : 60;

  const leftWall =
    typeof STAGE?.left === 'number'
      ? STAGE.left
      : typeof STAGE?.wallLeft === 'number'
      ? STAGE.wallLeft
      : typeof STAGE?.minX === 'number'
      ? STAGE.minX
      : typeof STAGE?.leftWall === 'number'
      ? STAGE.leftWall
      : wallInset;

  const rightWall =
    typeof STAGE?.right === 'number'
      ? STAGE.right
      : typeof STAGE?.wallRight === 'number'
      ? STAGE.wallRight
      : typeof STAGE?.maxX === 'number'
      ? STAGE.maxX
      : typeof STAGE?.rightWall === 'number'
      ? STAGE.rightWall
      : width - wallInset;

  const marginFromWall = 96;
  return {
    width,
    minX: leftWall + marginFromWall,
    maxX: rightWall - marginFromWall,
  };
}

function stagePairPositions(desiredLeftX, desiredRightX, minGap = 380) {
  const { minX, maxX } = resolveStageBounds();
  let leftX = Math.max(minX, Math.min(maxX - minGap, desiredLeftX));
  let rightX = Math.max(leftX + minGap, Math.min(maxX, desiredRightX));
  if (rightX - leftX < minGap) {
    const mid = (minX + maxX) * 0.5;
    leftX = Math.max(minX, Math.round(mid - minGap * 0.5));
    rightX = Math.min(maxX, leftX + minGap);
  }
  return { leftX, rightX };
}

function getMoveStartup(fighter, moveName) {
  const startup =
    fighter?.moves?.[moveName]?.startup ??
    fighter?.def?.moves?.[moveName]?.startup ??
    fighter?.config?.moves?.[moveName]?.startup;
  return typeof startup === 'number' && startup >= 0 ? startup : null;
}

function getActiveStateFrame(fighter, moveName, fallbackFrame) {
  const startup = getMoveStartup(fighter, moveName);
  if (startup !== null) {
    return startup + 2;
  }
  return fallbackFrame;
}

function getEarlyActiveStateFrame(fighter, moveName, fallbackFrame) {
  const startup = getMoveStartup(fighter, moveName);
  if (startup !== null) {
    return startup + 1;
  }
  return fallbackFrame;
}

function resolveDodgeState(fighter, game) {
  const src =
    String(fighter?.constructor || '') +
    '\n' +
    String(game?.constructor || '') +
    '\n' +
    String(game?.renderer?.constructor || '');
  const candidates = ['dodge', 'backdash', 'evade', 'dash'];
  for (let i = 0; i < candidates.length; i++) {
    const name = candidates[i];
    const pattern = new RegExp(`['"]${name}['"]`);
    if (pattern.test(src)) return name;
  }
  return 'dodge';
}

function applyPoseField(targetPose, key, value) {
  if (!targetPose || typeof targetPose !== 'object') return;
  const existing = targetPose[key];
  if (existing && typeof existing === 'object') return;
  if (typeof value === 'boolean' && typeof existing === 'number') {
    safeSet(targetPose, key, value ? 1 : 0);
    return;
  }
  safeSet(targetPose, key, value);
}

function applyFighterPose(fighter, game, poseSpec) {
  if (!fighter || typeof fighter !== 'object') return;

  if (!initialPoseMap.has(fighter)) {
    const hasPoseObj = Boolean(fighter.pose && typeof fighter.pose === 'object');
    initialPoseMap.set(fighter, {
      hadPose: hasPoseObj,
      snapshot: hasPoseObj ? { ...fighter.pose } : null,
    });
  }

  const initInfo = initialPoseMap.get(fighter);
  if (initInfo.hadPose && fighter.pose && typeof fighter.pose === 'object') {
    const snap = initInfo.snapshot;
    for (const k of Object.keys(snap)) {
      safeSet(fighter.pose, k, snap[k]);
    }
    for (const k of Object.keys(fighter.pose)) {
      if (!(k in snap)) {
        try {
          delete fighter.pose[k];
        } catch (_) {}
      }
    }
  } else {
    safeSet(fighter, 'pose', null);
  }
  safeSet(fighter, 'poseOverride', null);

  const syncMethods = ['updatePose', 'syncPose', 'refreshPose', 'computePose', 'buildPose'];
  for (let i = 0; i < syncMethods.length; i++) {
    const fn = fighter[syncMethods[i]];
    if (typeof fn === 'function') {
      try {
        const res = fn.call(fighter, 0);
        if (res && typeof res === 'object' && (!fighter.pose || typeof fighter.pose !== 'object')) {
          safeSet(fighter, 'pose', { ...res });
        }
        break;
      } catch (_) {}
    }
  }

  if (!poseSpec) {
    const wrapState = getPoseWrapMap.get(fighter);
    if (wrapState) wrapState.overrides = null;
    return;
  }

  const src =
    String(fighter?.constructor || '') + '\n' + String(game?.renderer?.constructor || '');
  const usesPixelLean = /\b(?:torsoLean|bodyLean|lean)\s*[:=]\s*-?(?:[4-9]|\d{2,})(?:\.\d+)?\b/.test(
    src
  );

  let basePose =
    fighter.pose && typeof fighter.pose === 'object' ? fighter.pose : null;
  if (!basePose && typeof fighter.getPose === 'function') {
    try {
      const wrapState = getPoseWrapMap.get(fighter);
      const rawPose = wrapState ? wrapState.orig.call(fighter) : fighter.getPose();
      if (rawPose && typeof rawPose === 'object') {
        basePose = { ...rawPose };
      }
    } catch (_) {}
  }

  const usesUpZero =
    Boolean(basePose && typeof basePose.weaponAngle === 'number') &&
    fighter.state === 'win' &&
    basePose.weaponAngle > -0.65;

  const overrides = {};

  if (typeof poseSpec.leanRad === 'number') {
    const leanVal = usesPixelLean ? poseSpec.leanRad * 45 : poseSpec.leanRad;
    overrides.lean = leanVal;
    overrides.torsoLean = leanVal;
    overrides.bodyLean = leanVal;
  }

  if (typeof poseSpec.weaponAngleFromX === 'number') {
    const resolvedWeaponAngle = usesUpZero
      ? poseSpec.weaponAngleFromX + Math.PI * 0.5
      : poseSpec.weaponAngleFromX;
    overrides.weaponAngle = resolvedWeaponAngle;
    overrides.weaponRot = resolvedWeaponAngle;
  }

  if (typeof poseSpec.weaponTiltRad === 'number') {
    overrides.weaponTilt = poseSpec.weaponTiltRad;
    overrides.victoryTilt = poseSpec.weaponTiltRad;
  }

  if (typeof poseSpec.armAngleFromX === 'number') {
    const resolvedArmAngle = usesUpZero
      ? poseSpec.armAngleFromX + Math.PI * 0.5
      : poseSpec.armAngleFromX;
    overrides.armAngle = resolvedArmAngle;
    overrides.frontArmAngle = resolvedArmAngle;
    overrides.leadArmAngle = resolvedArmAngle;
  }

  if ('guardShield' in poseSpec) {
    overrides.guardShield = Boolean(poseSpec.guardShield);
  }

  if ('dropWeapon' in poseSpec) {
    overrides.dropWeapon = Boolean(poseSpec.dropWeapon);
  }

  if ('forgeGlow' in poseSpec) {
    overrides.forgeGlow = Boolean(poseSpec.forgeGlow);
  }

  if ('dodging' in poseSpec) {
    overrides.dodging = Boolean(poseSpec.dodging);
  }

  const targetPose =
    fighter.pose && typeof fighter.pose === 'object'
      ? fighter.pose
      : basePose
      ? { ...basePose }
      : {};

  for (const [k, v] of Object.entries(overrides)) {
    applyPoseField(targetPose, k, v);
  }

  safeSet(fighter, 'pose', targetPose);
  safeSet(fighter, 'poseOverride', { ...overrides });

  if (typeof fighter.getPose === 'function') {
    let wrapState = getPoseWrapMap.get(fighter);
    if (!wrapState) {
      const orig = fighter.getPose;
      wrapState = { orig, overrides: null };
      getPoseWrapMap.set(fighter, wrapState);
      safeSet(fighter, 'getPose', function wrappedGetPose(...args) {
        const computed = wrapState.orig.apply(this, args);
        if (!computed || typeof computed !== 'object' || !wrapState.overrides) {
          return computed;
        }
        const merged = { ...computed };
        for (const [k, v] of Object.entries(wrapState.overrides)) {
          applyPoseField(merged, k, v);
        }
        return merged;
      });
    }
    wrapState.overrides = overrides;
  }
}

function configureFighter(fighter, props, game) {
  if (!fighter || typeof fighter !== 'object') return;

  const ctorSrc = String(fighter?.constructor || '');
  const moveMap = fighter?.moves || fighter?.def?.moves || fighter?.config?.moves || null;
  const moveDef = props.move && moveMap ? moveMap[props.move] : null;
  const moveExpectsObject =
    Boolean(moveDef && typeof moveDef === 'object') &&
    /this\.move\.(?:startup|active|recovery|damage|range|name|id|key)\b/.test(ctorSrc);

  safeSet(fighter, 'x', props.x);
  safeSet(fighter, 'y', props.y);
  safeSet(fighter, 'vx', props.vx ?? 0);
  safeSet(fighter, 'vy', props.vy ?? 0);
  safeSet(fighter, 'state', props.state);
  safeSet(fighter, 'stateFrame', props.stateFrame);
  if ('stateTime' in fighter) {
    safeSet(fighter, 'stateTime', (props.stateFrame ?? 0) / 60);
  }
  safeSet(fighter, 'move', moveExpectsObject ? moveDef : props.move ?? null);
  if ('moveName' in fighter) {
    safeSet(fighter, 'moveName', props.move ?? null);
  }
  if ('moveKey' in fighter) {
    safeSet(fighter, 'moveKey', props.move ?? null);
  }
  if ('currentMove' in fighter) {
    const expectsObj = typeof fighter.currentMove === 'object';
    safeSet(fighter, 'currentMove', expectsObj ? moveDef : props.move ?? null);
  }
  safeSet(fighter, 'movePhase', props.movePhase ?? null);
  safeSet(fighter, 'hp', props.hp);
  safeSet(fighter, 'forge', props.forge);
  if ('forgeMeter' in fighter) {
    safeSet(fighter, 'forgeMeter', props.forge);
  }
  safeSet(fighter, 'roundsWon', props.roundsWon ?? 0);
  safeSet(fighter, 'facing', props.facing);
  safeSet(fighter, 'onGround', props.onGround !== false);
  if ('grounded' in fighter) {
    safeSet(fighter, 'grounded', props.onGround !== false);
  }
  safeSet(fighter, 'crouching', Boolean(props.crouching));
  safeSet(fighter, 'crouch', Boolean(props.crouching));
  safeSet(fighter, 'blocking', Boolean(props.blocking));
  if ('isBlocking' in fighter) {
    safeSet(fighter, 'isBlocking', Boolean(props.blocking));
  }
  if ('dodging' in fighter) {
    safeSet(fighter, 'dodging', Boolean(props.dodging));
  }
  if ('dodgeFrames' in fighter) {
    safeSet(fighter, 'dodgeFrames', props.dodgeFrames ?? 0);
  }
  safeSet(fighter, 'hitstun', props.hitstun ?? 0);
  safeSet(fighter, 'hitstunFrames', props.hitstun ?? 0);
  safeSet(fighter, 'blockstun', props.blockstun ?? 0);
  safeSet(fighter, 'blockstunFrames', props.blockstun ?? 0);
  if ('moveHit' in fighter) {
    safeSet(fighter, 'moveHit', Boolean(props.moveHit));
  }
  safeSet(fighter, 'dropWeapon', Boolean(props.dropWeapon));
  if ('guardShield' in fighter) {
    safeSet(fighter, 'guardShield', Boolean(props.pose?.guardShield));
  }
  if ('forgeGlow' in fighter) {
    const glowVal =
      typeof fighter.forgeGlow === 'number'
        ? props.forgeGlow
          ? 1
          : 0
        : Boolean(props.forgeGlow);
    safeSet(fighter, 'forgeGlow', glowVal);
  }
  if ('forgeReady' in fighter) {
    safeSet(fighter, 'forgeReady', Boolean(props.forge >= 100 || props.forgeGlow));
  }
  if ('weaponTilt' in fighter) {
    safeSet(fighter, 'weaponTilt', props.pose?.weaponTiltRad ?? 0);
  }

  applyFighterPose(fighter, game, props.pose || null);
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

  const rawKey = String(name || 'cover')
    .trim()
    .toLowerCase()
    .replace(/^[1-4]-/, '');
  const shotKey =
    rawKey === 'burst' || rawKey === 'block' || rawKey === 'ko' ? rawKey : 'cover';
  const originalRandom = Math.random;

  try {
    Math.random = createDeterministicRng(shotKey);

    const { match, particles } = game;
    const { bram, vesk } = resolveFighters(game);
    const groundY = resolveGroundY(bram, vesk);

    safeSet(game, 'mode', 'fight');
    safeSet(game, 'paused', false);
    safeSet(game, 'time', 1.5);
    safeSet(game, 'frame', 90);
    safeSet(game, 'shakeX', 0);
    safeSet(game, 'shakeY', 0);
    safeSet(game, 'flash', 0);
    safeSet(game, 'bannerText', '');

    try {
      particles?.clear?.();
    } catch (_) {}

    if (match) {
      safeSet(match, 'phase', 'fight');
      safeSet(match, 'phaseFrame', 30);
      safeSet(match, 'hitstopFrames', 0);
      safeSet(match, 'slowmoFrames', 0);
      safeSet(match, 'winner', null);
      safeSet(match, 'roundWinner', null);
      safeSet(match, 'bannerText', '');
      safeSet(match, 'banner', '');
    }

    switch (shotKey) {
      case 'burst': {
        try {
          if (match) {
            safeSet(match, 'round', 2);
            safeSet(match, 'phase', 'fight');
            safeSet(match, 'phaseFrame', 30);
            safeSet(match, 'timerFrames', 32 * 60);
          }

          const { leftX: bramX, rightX: veskX } = stagePairPositions(430, 830, 380);

          configureFighter(
            bram,
            {
              x: bramX,
              y: groundY,
              state: 'attack',
              stateFrame: getActiveStateFrame(bram, 'special', 14),
              move: 'special',
              movePhase: 'active',
              hp: 64,
              forge: 12,
              roundsWon: 1,
              facing: 1,
              onGround: true,
              moveHit: true,
              forgeGlow: false,
              dropWeapon: false,
              pose: {
                leanRad: 0.22,
              },
            },
            game
          );

          configureFighter(
            vesk,
            {
              x: veskX,
              y: groundY,
              state: 'hitstun',
              stateFrame: 5,
              move: null,
              movePhase: null,
              hp: 34,
              forge: 45,
              roundsWon: 0,
              facing: -1,
              onGround: true,
              hitstun: 18,
              dropWeapon: false,
              pose: {
                leanRad: -0.32,
              },
            },
            game
          );

          safeSet(game, 'flash', 0.16);
          safeSet(game, 'shakeX', 3);
          safeSet(game, 'shakeY', -2);

          const chestY = groundY - 110;
          const impactX = veskX - 24;
          particles?.spawnBurst?.(impactX, chestY);
          particles?.spawnBurst?.(veskX - 6, chestY - 12);
          particles?.spawnSparks?.(impactX - 8, chestY + 4);
          particles?.spawnSparks?.(veskX + 8, chestY - 8);
          particles?.spawnDamageNumber?.(veskX, chestY - 62, 28);
          particles?.spawnEmber?.(bramX + 140, groundY - 96);
          particles?.spawnEmber?.(bramX + 44, groundY - 82);
          advanceParticles(particles, 2);
        } catch (_) {}
        break;
      }

      case 'block': {
        try {
          if (match) {
            safeSet(match, 'round', 1);
            safeSet(match, 'phase', 'fight');
            safeSet(match, 'phaseFrame', 30);
            safeSet(match, 'timerFrames', 51 * 60);
          }

          const { leftX: bramX, rightX: veskX } = stagePairPositions(435, 820, 380);

          configureFighter(
            bram,
            {
              x: bramX,
              y: groundY,
              state: 'block',
              stateFrame: 6,
              move: null,
              movePhase: null,
              hp: 88,
              forge: 30,
              roundsWon: 0,
              facing: 1,
              onGround: true,
              crouching: true,
              blocking: true,
              blockstun: 12,
              dropWeapon: false,
              pose: {
                guardShield: true,
                leanRad: -0.08,
                armAngleFromX: -0.55,
              },
            },
            game
          );

          configureFighter(
            vesk,
            {
              x: veskX,
              y: groundY,
              state: 'attack',
              stateFrame: getEarlyActiveStateFrame(vesk, 'heavy', 11),
              move: 'heavy',
              movePhase: 'active',
              hp: 90,
              forge: 35,
              roundsWon: 0,
              facing: -1,
              onGround: true,
              moveHit: true,
              dropWeapon: false,
              pose: {
                leanRad: 0.16,
                armAngleFromX: 0.1,
                weaponAngleFromX: 0.16,
              },
            },
            game
          );

          const guardX = bramX + 100;
          const guardY = groundY - 86;
          particles?.spawnBlockSpark?.(guardX, guardY);
          particles?.spawnBlockSpark?.(guardX + 8, guardY - 8);
          particles?.spawnSparks?.(guardX + 4, guardY - 4);
          particles?.spawnEmber?.(bramX - 95, groundY - 18);
          advanceParticles(particles, 2);
        } catch (_) {}
        break;
      }

      case 'ko': {
        try {
          if (match) {
            safeSet(match, 'round', 3);
            safeSet(match, 'phase', 'matchEnd');
            safeSet(match, 'phaseFrame', 60);
            safeSet(match, 'timerFrames', 12 * 60);
            assignMatchWinner(match, bram);
            safeSet(match, 'bannerText', 'BRAM WINS');
            safeSet(match, 'banner', 'BRAM WINS');
          }
          safeSet(game, 'bannerText', 'BRAM WINS');

          const { leftX: bramX, rightX: veskX } = stagePairPositions(380, 840, 380);
          const tiltUpLeftRad = (40 * Math.PI) / 180;

          configureFighter(
            bram,
            {
              x: bramX,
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
              dropWeapon: false,
              pose: {
                leanRad: -0.24,
                armAngleFromX: -Math.PI * 0.5 - (36 * Math.PI) / 180,
                weaponAngleFromX: -Math.PI * 0.5 - tiltUpLeftRad,
                weaponTiltRad: -tiltUpLeftRad,
              },
            },
            game
          );

          configureFighter(
            vesk,
            {
              x: veskX,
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
              dropWeapon: true,
              pose: {
                dropWeapon: true,
              },
            },
            game
          );

          particles?.spawnBurst?.(veskX, groundY - 28);
          particles?.spawnSparks?.(veskX - 18, groundY - 22);
          particles?.spawnEmber?.(bramX - 16, groundY - 96);
          particles?.spawnEmber?.(veskX + 95, groundY - 20);
          advanceParticles(particles, 5);
        } catch (_) {}
        break;
      }

      case 'cover':
      default: {
        try {
          if (match) {
            safeSet(match, 'round', 1);
            safeSet(match, 'phase', 'fight');
            safeSet(match, 'phaseFrame', 30);
            safeSet(match, 'timerFrames', 47 * 60);
          }

          const { leftX: bramX, rightX: veskX } = stagePairPositions(475, 895, 380);
          const veskDodgeState = resolveDodgeState(vesk, game);

          const earlyHeavyFrame = getEarlyActiveStateFrame(bram, 'heavy', 10);
          const heavyMove =
            bram?.moves?.heavy ||
            bram?.moveData?.heavy ||
            bram?.moveDefs?.heavy ||
            bram?.moveTable?.heavy ||
            bram?.attacks?.heavy ||
            bram?.def?.moves?.heavy ||
            bram?.charDef?.moves?.heavy ||
            bram?.config?.moves?.heavy;
          const heavyStartup = heavyMove?.startup ?? heavyMove?.startupFrames;
          const heavyActive = heavyMove?.active ?? heavyMove?.activeFrames;
          const lateHeavyOffset =
            Number.isFinite(heavyActive) && heavyActive >= 2
              ? Math.max(1, Math.min(heavyActive - 2, Math.floor(heavyActive * 0.75)))
              : 2;
          const bramHeavyStateFrame =
            Number.isFinite(heavyStartup) && Number.isFinite(heavyActive) && heavyActive >= 2
              ? (earlyHeavyFrame >= heavyStartup ? heavyStartup : 0) + lateHeavyOffset
              : (Number.isFinite(earlyHeavyFrame) ? earlyHeavyFrame : 10) + 2;

          // Rev3 (root cause found 01:30 WIB): render.js NEVER reads the
          // poseSpec overrides (weaponAngleFromX etc.) — the pose comes only
          // from state/move/phase/stateFrame. So the wind-up is staged via
          // the heavy STARTUP phase: stateFrame 6 -> pRamp 0.87 ->
          // weaponAngle -2.17, hammer raised high overhead/behind BRAM,
          // head fully visible (no swing arc in startup to hide it).
          configureFighter(
            bram,
            {
              x: bramX,
              y: groundY,
              state: 'attack',
              stateFrame: 6,
              move: 'heavy',
              movePhase: 'startup',
              hp: 78,
              forge: 100,
              roundsWon: 0,
              facing: 1,
              onGround: true,
              forgeGlow: true,
              dropWeapon: false,
              pose: {
                leanRad: -0.1,
                armAngleFromX: -1.9,
                weaponAngleFromX: -2.2,
                forgeGlow: true,
              },
            },
            game
          );

          configureFighter(
            vesk,
            {
              x: veskX,
              y: groundY,
              state: veskDodgeState,
              stateFrame: 6,
              move: null,
              movePhase: null,
              hp: 68,
              forge: 60,
              roundsWon: 0,
              facing: -1,
              onGround: true,
              dodging: true,
              dodgeFrames: 10,
              dropWeapon: false,
              pose: {
                leanRad: -0.28,
                armAngleFromX: -0.26,
                weaponAngleFromX: -0.18,
                offWeaponAngle: -2.5,
                dodging: true,
              },
            },
            game
          );

          safeSet(game, 'flash', 0.05);
          safeSet(game, 'shakeX', 1);
          safeSet(game, 'shakeY', -1);

          particles?.spawnBurst?.(bramX - 75, groundY - 255);
          particles?.spawnSparks?.(bramX - 60, groundY - 240);
          particles?.spawnEmber?.(bramX - 18, groundY - 96);
          particles?.spawnEmber?.(bramX - 34, groundY - 138);
          particles?.spawnEmber?.(bramX + 74, groundY - 44);
          particles?.spawnSparks?.(veskX - 38, groundY - 16);
          particles?.spawnEmber?.(veskX + 26, groundY - 22);
          advanceParticles(particles, 2);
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

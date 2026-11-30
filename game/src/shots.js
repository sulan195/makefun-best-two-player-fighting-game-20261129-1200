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

  let bram = list.find((f) =>
    String(f?.id || f?.key || f?.name || '')
      .toUpperCase()
      .includes('BRAM')
  );
  let vesk = list.find((f) =>
    String(f?.id || f?.key || f?.name || '')
      .toUpperCase()
      .includes('VESK')
  );

  // Non-BRAM/VESK pairings (rev4 dossier shots) stage positionally:
  // bram = left fighter, vesk = right fighter.
  if (!bram || !vesk || bram === vesk) {
    bram = list[0];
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
            // Rev7 (Opus round 2): this SABLE/JUNO burst frame is the new
            // cover — stage SABLE's combo counter so the shot carries the
            // "3 HITS / ANCHOR CRUSH!" text the old BRAM cover had.
            safeSet(match, 'comboInfo', [
              { count: 3, finisherName: 'ANCHOR CRUSH', frames: 80 },
              { count: 0, finisherName: null, frames: 0 },
            ]);
          }

          const { leftX: bramX, rightX: veskX } = stagePairPositions(470, 725, 300);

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
          // Rev6 (Opus panel): ONE contact center. Rev5 stacked bursts and
          // spark rings at three different points, so the flash and the
          // ring never shared a center.
          particles?.spawnBurst?.(impactX, chestY);
          particles?.spawnBurst?.(impactX, chestY);
          particles?.spawnSparks?.(impactX, chestY);
          particles?.spawnSparks?.(impactX, chestY);
          particles?.spawnDamageNumber?.(veskX, chestY - 62, bram?.def?.MOVES?.special?.damage ?? 28);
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

          const { leftX: bramX, rightX: veskX } = stagePairPositions(500, 790, 290);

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
              crouching: false,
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

          safeSet(bram, 'guard', 55);

          // Rev5: align the block burst with the guard shield's actual center
          // (local (40,-94) x VISUAL_SCALE 1.5 -> world (+60,-141)).
          // Rev6: SABLE's dome center moved to local (42,-100) -> (+63,-150).
          // Rev7 (Opus round 2): the bursts sat on the dome CENTER — the
          // blocker's chest — while JUNO's blade lands on the dome's RIM.
          // Move every block effect to the upper-front rim point: center +
          // r(123 world) at -0.6 rad toward the attacker.
          const rimX = bramX + 63 + 102;
          const rimY = groundY - 150 - 70;
          particles?.spawnBlockSpark?.(rimX, rimY);
          particles?.spawnBlockSpark?.(rimX, rimY);
          particles?.spawnSparks?.(rimX, rimY);
          particles?.spawnEmber?.(bramX - 95, groundY - 18);
          advanceParticles(particles, 2);
        } catch (_) {}
        break;
      }

      case 'ko': {
        try {
          const winnerName = String(bram?.def?.name || bram?.name || 'BRAM').toUpperCase();
          if (match) {
            safeSet(match, 'round', 3);
            safeSet(match, 'phase', 'matchEnd');
            safeSet(match, 'phaseFrame', 60);
            safeSet(match, 'timerFrames', 12 * 60);
            assignMatchWinner(match, bram);
            safeSet(match, 'bannerText', `${winnerName} WINS`);
            safeSet(match, 'banner', `${winnerName} WINS`);
          }
          safeSet(game, 'bannerText', `${winnerName} WINS`);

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

          // Rev8 (AI Studio panel + Opus round 2): NO impact burst on the
          // fallen fighter in the victory frame — Rev6/7 staged a burst +
          // sparks at the corpse's waist that read as a hitspark frozen
          // mid-explosion under the WINS banner. The KO pose now stands
          // clean; only ambient stage embers remain.
          particles?.spawnEmber?.(bramX - 16, groundY - 96);
          particles?.spawnEmber?.(veskX + 95, groundY - 20);
          advanceParticles(particles, 3);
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

          // Rev4 cover (both panels + Carbon converged): no more static
          // standoff. BRAM's ANVIL BREAKER finisher is caught at the
          // impact frame — hammer mid-arc, VESK reeling, a filled burst
          // at the contact point, the finisher damage number up, and the
          // HUD combo counter staged on the match.
          const { leftX: bramX, rightX: veskX } = stagePairPositions(515, 862, 250);

          if (match) {
            safeSet(match, 'comboInfo', [
              { count: 3, finisherName: 'ANVIL BREAKER', frames: 80 },
              { count: 0, finisherName: null, frames: 0 },
            ]);
          }

          configureFighter(
            bram,
            {
              x: bramX,
              y: groundY,
              state: 'attack',
              stateFrame: getActiveStateFrame(bram, 'heavy', 18),
              move: 'heavy',
              movePhase: 'active',
              hp: 78,
              forge: 100,
              roundsWon: 0,
              facing: 1,
              onGround: true,
              moveHit: true,
              forgeGlow: true,
              dropWeapon: false,
              pose: {
                leanRad: 0.3,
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
              hp: 62,
              forge: 45,
              roundsWon: 0,
              facing: -1,
              onGround: true,
              hitstun: 22,
              dropWeapon: false,
              pose: {
                leanRad: -0.34,
              },
            },
            game
          );

          safeSet(game, 'flash', 0.14);
          safeSet(game, 'shakeX', 4);
          safeSet(game, 'shakeY', -3);

          // Rev8 (AI Studio panel): the burst used to sit at bramX + 228 —
          // the center of the hammer head — leaving a visible air gap to
          // VESK's body. The contact point is where the hammer's spike
          // actually meets the hurtbox: VESK's facing edge (veskX - 22,
          // hurtbox half-width 26) at spike-tip height.
          const contactX = veskX - 22;
          const contactY = groundY - 110;
          // Rev6 (Opus panel): every impact effect sits on the ONE contact
          // point — Rev5 scattered bursts along the chain and put the
          // spark ring on the victim's chest, off-center from the flash.
          particles?.spawnBurst?.(contactX, contactY);
          particles?.spawnBurst?.(contactX, contactY);
          particles?.spawnSparks?.(contactX, contactY);
          particles?.spawnSparks?.(contactX, contactY);
          particles?.spawnDamageNumber?.(veskX + 6, contactY - 58, 15);
          particles?.spawnEmber?.(bramX - 18, groundY - 96);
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

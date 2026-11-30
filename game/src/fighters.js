// game/src/fighters.js

import { FIGHTERS, STAGE, TIMING, ALT_COLORS } from './config.js';

const GRAVITY = 0.65;
const GROUND_FRICTION = 0.82;
const VELOCITY_EPSILON = 0.05;

function normalizeStep(dt) {
  if (dt === undefined || dt === null) {
    return 1;
  }
  if (!Number.isFinite(dt) || dt <= 0) {
    return 0;
  }
  if (dt < 0.1) {
    const scaled = dt * 60;
    const rounded = Math.round(scaled);
    return Math.abs(scaled - rounded) < 1e-5 ? rounded : scaled;
  }
  return dt;
}

export class Fighter {
  constructor(defKey, x, facing, defOverride = null) {
    const def = defOverride || FIGHTERS[defKey];
    if (!def) {
      throw new Error(`Unknown fighter definition: ${defKey}`);
    }

    this.defKey = defKey;
    this.key = defKey;
    this.def = def;
    this.name = def.name;
    this.title = def.title;
    this.width = def.width;
    this.height = def.height;
    this.maxHp = def.hp;

    this.spawnX = x;
    this.spawnFacing = facing === -1 ? -1 : 1;

    this.x = x;
    this.y = STAGE.floorY;
    this.vx = 0;
    this.vy = 0;
    this.facing = this.spawnFacing;

    this.hp = def.hp;
    this.forge = 0;
    this.guard = TIMING.guardMax;
    this.guardRegenTimer = 0;
    this.blockstunFlash = 0;
    this.canCancel = false;

    this.state = 'idle';
    this.stateFrame = 0;
    this.phaseFrame = 0;
    this.stunFrames = 0;

    this.move = null;
    this.movePhase = null;
    this.hasHit = false;
    this.onGround = true;
    this.crouching = false;

    this.roundsWon = 0;
    this.attackId = 0;
  }

  canAct() {
    return (
      this.onGround &&
      (this.state === 'idle' || this.state === 'walk' || this.state === 'crouch')
    );
  }

  isCrouching() {
    return (
      this.state === 'crouch' ||
      ((this.state === 'block' || this.state === 'blockstun') && this.crouching) ||
      (this.state === 'attack' && this.move === 'sweep')
    );
  }

  currentMove() {
    return this.move ? this.def.MOVES[this.move] || null : null;
  }

  hasArmor() {
    if (this.state !== 'attack') {
      return false;
    }
    if (this.movePhase !== 'startup' && this.movePhase !== 'active') {
      return false;
    }
    const moveDef = this.currentMove();
    return Boolean(moveDef && moveDef.armor);
  }

  isAttackingActive() {
    return (
      this.state === 'attack' &&
      this.movePhase === 'active' &&
      this.move !== null
    );
  }

  gainForge(amount) {
    if (!Number.isFinite(amount) || amount === 0) {
      return this.forge;
    }
    this.forge = Math.max(0, Math.min(TIMING.forgeMax, this.forge + amount));
    return this.forge;
  }

  walk(dir) {
    if (!this.canAct()) {
      return false;
    }
    if (!dir) {
      this.vx = 0;
      if (this.state === 'walk') {
        this.state = 'idle';
        this.stateFrame = 0;
      }
      return true;
    }
    this.crouching = false;
    this.vx = (dir > 0 ? 1 : -1) * this.def.walkSpeed;
    if (this.state !== 'walk') {
      this.state = 'walk';
      this.stateFrame = 0;
    }
    return true;
  }

  jump(dir = 0) {
    if (!this.canAct()) {
      return false;
    }
    this.crouching = false;
    this.onGround = false;
    this.state = 'jump';
    this.stateFrame = 0;
    this.vy = this.def.jumpVel;
    if (dir !== 0) {
      this.vx = (dir > 0 ? 1 : -1) * this.def.walkSpeed;
    }
    return true;
  }

  setCrouch(active) {
    const wantCrouch = Boolean(active);
    if (this.state === 'block') {
      this.crouching = wantCrouch;
      return true;
    }
    if (wantCrouch) {
      if (!this.canAct()) {
        return false;
      }
      this.crouching = true;
      this.vx = 0;
      if (this.state !== 'crouch') {
        this.state = 'crouch';
        this.stateFrame = 0;
      }
      return true;
    }
    this.crouching = false;
    if (this.state === 'crouch') {
      this.state = 'idle';
      this.stateFrame = 0;
    }
    return true;
  }

  faceOpponent(opponent) {
    if (!opponent || typeof opponent.x !== 'number' || opponent.x === this.x) {
      return;
    }
    if (
      this.onGround &&
      (this.state === 'idle' ||
        this.state === 'walk' ||
        this.state === 'crouch' ||
        this.state === 'block')
    ) {
      this.facing = opponent.x > this.x ? 1 : -1;
    }
  }

  startMove(key) {
    const moveDef = this.def.MOVES[key];
    if (!moveDef) {
      return false;
    }

    const groundedAllowed =
      this.onGround &&
      (this.state === 'idle' || this.state === 'walk' || this.state === 'crouch');
    const airLightAllowed =
      !this.onGround && this.state === 'jump' && key === 'light';

    if (!groundedAllowed && !airLightAllowed) {
      return false;
    }

    if (key === 'special') {
      if (this.forge < TIMING.forgeMax) {
        return false;
      }
      this.forge = 0;
    }

    if (this.onGround) {
      this.vx = 0;
    }

    this.crouching = key === 'sweep';
    this.state = 'attack';
    this.move = key;
    this.movePhase = 'startup';
    this.stateFrame = 0;
    this.phaseFrame = 0;
    this.stunFrames = 0;
    this.hasHit = false;
    this.canCancel = false;
    this.attackId += 1;
    return true;
  }

  startBlock(crouch) {
    if (!this.onGround) {
      return false;
    }
    if (
      this.state !== 'idle' &&
      this.state !== 'walk' &&
      this.state !== 'crouch' &&
      this.state !== 'block'
    ) {
      return false;
    }

    if (typeof crouch === 'boolean') {
      this.crouching = crouch;
    } else if (crouch && typeof crouch === 'object') {
      this.crouching = Boolean(crouch.crouch);
    } else {
      this.crouching =
        this.state === 'crouch' || (this.state === 'block' && this.crouching);
    }

    if (this.state !== 'block') {
      this.state = 'block';
      this.stateFrame = 0;
    }
    this.vx = 0;
    this.move = null;
    this.movePhase = null;
    return true;
  }

  endBlock() {
    if (this.state !== 'block') {
      return false;
    }
    this.state = this.crouching ? 'crouch' : 'idle';
    this.stateFrame = 0;
    return true;
  }

  takeHit(move, attacker) {
    if (this.state === 'ko' || this.hp <= 0) {
      return 'ko';
    }

    const resolvedMove =
      typeof move === 'string'
        ? (attacker && attacker.def && attacker.def.MOVES[move]) ||
          this.def.MOVES[move]
        : move;

    if (!resolvedMove) {
      return 'hit';
    }

    const damage = typeof resolvedMove.damage === 'number' ? resolvedMove.damage : 0;
    const knockback =
      typeof resolvedMove.knockback === 'number' ? resolvedMove.knockback : 5;
    const height = resolvedMove.height || 'mid';

    let pushDir = -this.facing;
    if (attacker) {
      if (typeof attacker.x === 'number' && attacker.x !== this.x) {
        pushDir = this.x > attacker.x ? 1 : -1;
      } else if (attacker.facing === 1 || attacker.facing === -1) {
        pushDir = attacker.facing;
      }
    }

    const inBlockState =
      this.onGround && (this.state === 'block' || this.state === 'blockstun');
    const crouchBlocking = inBlockState && this.isCrouching();
    // Throws/grabs are unblockable — they are the answer to turtling.
    const isBlocked =
      !resolvedMove.grab &&
      inBlockState &&
      (height === 'low' ? crouchBlocking : true);

    if (isBlocked) {
      // Guard meter: blocking drains guard; an empty guard breaks and
      // leaves the defender wide open (chip still cannot kill).
      const drain =
        typeof resolvedMove.guardDrain === 'number'
          ? resolvedMove.guardDrain
          : damage <= 5
            ? 8
            : damage <= 11
              ? 14
              : 20;
      this.guard = Math.max(0, this.guard - drain);
      this.guardRegenTimer = 0;
      if (this.guard <= 0) {
        this.guard = TIMING.guardMax;
        this.state = 'hitstun';
        this.stateFrame = 0;
        this.phaseFrame = 0;
        this.stunFrames = TIMING.guardBreakStun;
        this.move = null;
        this.movePhase = null;
        this.hasHit = false;
        this.crouching = false;
        this.vx = pushDir * knockback * 0.8;
        return 'guardbreak';
      }
      const chip = damage > 0 ? TIMING.chipDamage : 0;
      this.hp = Math.max(1, this.hp - chip);
      this.state = 'blockstun';
      this.stateFrame = 0;
      this.stunFrames = TIMING.blockstun;
      this.blockstunFlash = 16;
      this.move = null;
      this.movePhase = null;
      this.hasHit = false;
      this.vx = pushDir * knockback * 0.6;

      return 'block';
    }

    if (resolvedMove.grab) {
      // A landed throw: long stun, full knockback, no armor check.
      this.hp = Math.max(0, this.hp - damage);
      if (this.hp <= 0) {
        this.hp = 0;
        this.state = 'ko';
        this.stateFrame = 0;
        this.phaseFrame = 0;
        this.stunFrames = 0;
        this.move = null;
        this.movePhase = null;
        this.hasHit = false;
        this.crouching = false;
        this.vx = pushDir * Math.max(knockback, 6);
        if (this.onGround) {
          this.vy = -5.5;
          this.onGround = false;
        }
        return 'ko';
      }
      this.state = 'hitstun';
      this.stateFrame = 0;
      this.phaseFrame = 0;
      this.stunFrames = 26;
      this.move = null;
      this.movePhase = null;
      this.hasHit = false;
      this.crouching = false;
      this.vx = pushDir * knockback;
      return 'hit';
    }

    // Forge gain is applied exactly once, by Match.resolveHits() (the single
    // source: attacker +forgeGain on hit, +forgeGain+2 when blocked,
    // defender +4 when blocking). takeHit must not add it again.
    this.hp = Math.max(0, this.hp - damage);

    if (this.hp <= 0) {
      this.hp = 0;
      this.state = 'ko';
      this.stateFrame = 0;
      this.phaseFrame = 0;
      this.stunFrames = 0;
      this.move = null;
      this.movePhase = null;
      this.hasHit = false;
      this.crouching = false;
      this.vx = pushDir * Math.max(knockback, 6);
      if (this.onGround) {
        this.vy = -5.5;
        this.onGround = false;
      }
      return 'ko';
    }

    if (this.hasArmor()) {
      this.vx = pushDir * knockback * 0.25;
      return 'hit';
    }

    const isHeavyHit =
      (typeof resolvedMove.hitstop === 'number' &&
        resolvedMove.hitstop >= TIMING.hitstopHeavy) ||
      height === 'low' ||
      height === 'overhead' ||
      damage >= 7;

    const hitstun =
      typeof resolvedMove.hitstun === 'number'
        ? resolvedMove.hitstun
        : isHeavyHit
          ? TIMING.hitstunHeavy
          : TIMING.hitstunLight;

    this.state = 'hitstun';
    this.stateFrame = 0;
    this.phaseFrame = 0;
    this.stunFrames = hitstun;
    this.move = null;
    this.movePhase = null;
    this.hasHit = false;
    this.crouching = false;
    this.vx = pushDir * knockback;

    return 'hit';
  }

  update(dt) {
    const step = normalizeStep(dt);
    if (step <= 0) {
      return;
    }

    if (this.vy < 0) {
      this.onGround = false;
    }

    const wasOnGround = this.onGround;
    this.stateFrame += step;

    if (this.state === 'attack') {
      const moveDef = this.currentMove();
      if (!moveDef) {
        this.state = this.onGround ? 'idle' : 'jump';
        this.stateFrame = 0;
        this.phaseFrame = 0;
        this.move = null;
        this.movePhase = null;
        this.hasHit = false;
      } else {
        const activeStart = moveDef.startup;
        const recoveryStart = moveDef.startup + moveDef.active;
        const totalFrames = recoveryStart + moveDef.recovery;

        if (this.stateFrame >= totalFrames) {
          this.state = this.onGround ? 'idle' : 'jump';
          this.stateFrame = 0;
          this.phaseFrame = 0;
          this.move = null;
          this.movePhase = null;
          this.hasHit = false;
          this.canCancel = false;
          this.crouching = false;
        } else if (this.stateFrame >= recoveryStart) {
          this.movePhase = 'recovery';
          this.phaseFrame = this.stateFrame - recoveryStart;
        } else if (this.stateFrame >= activeStart) {
          this.movePhase = 'active';
          this.phaseFrame = this.stateFrame - activeStart;
        } else {
          this.movePhase = 'startup';
          this.phaseFrame = this.stateFrame;
        }
      }
    } else if (this.state === 'hitstun') {
      const duration = this.stunFrames || TIMING.hitstunLight;
      if (this.stateFrame >= duration) {
        this.state = this.onGround ? 'idle' : 'jump';
        this.stateFrame = 0;
        this.stunFrames = 0;
      }
    } else if (this.state === 'blockstun') {
      const duration = this.stunFrames || TIMING.blockstun;
      if (this.stateFrame >= duration) {
        this.state = this.crouching ? 'crouch' : 'idle';
        this.stateFrame = 0;
        this.stunFrames = 0;
      }
    }

    // Sliding attacks (JUNO's slide kick / flurry rush, VESK's deck sweep)
    // carry the fighter forward through startup and active frames.
    if (this.state === 'attack' && this.onGround) {
      const slideDef = this.currentMove();
      if (
        slideDef &&
        typeof slideDef.slide === 'number' &&
        slideDef.slide > 0 &&
        (this.movePhase === 'startup' || this.movePhase === 'active')
      ) {
        this.x += this.facing * slideDef.slide * step;
      }
    }

    // Guard meter refills once the fighter has spent a while not blocking.
    if (this.state === 'block' || this.state === 'blockstun') {
      this.guardRegenTimer = 0;
    } else if (this.guard < TIMING.guardMax) {
      this.guardRegenTimer += step;
      if (this.guardRegenTimer > TIMING.guardRegenDelay) {
        this.guard = Math.min(
          TIMING.guardMax,
          this.guard + TIMING.guardRegenRate * step
        );
      }
    }
    if (this.blockstunFlash > 0) {
      this.blockstunFlash = Math.max(0, this.blockstunFlash - step);
    }

    this.x += this.vx * step;

    if (this.onGround && this.state !== 'walk') {
      this.vx *= Math.pow(GROUND_FRICTION, step);
      if (Math.abs(this.vx) < VELOCITY_EPSILON) {
        this.vx = 0;
      }
    }

    if (!this.onGround || this.vy !== 0) {
      this.y += this.vy * step;
      this.vy += GRAVITY * step;
    }

    if (this.y >= STAGE.floorY) {
      this.y = STAGE.floorY;
      this.vy = 0;
      this.onGround = true;

      if (!wasOnGround) {
        if (this.state === 'jump') {
          this.state = 'idle';
          this.stateFrame = 0;
          this.vx = 0;
        } else if (this.state === 'attack') {
          this.state = 'idle';
          this.stateFrame = 0;
          this.phaseFrame = 0;
          this.move = null;
          this.movePhase = null;
          this.hasHit = false;
          this.crouching = false;
          this.vx = 0;
        }
      }
    } else {
      this.onGround = false;
    }

    const halfWidth = this.width * 0.5;
    const minX = STAGE.leftWall + halfWidth;
    const maxX = STAGE.rightWall - halfWidth;
    if (this.x < minX) {
      this.x = minX;
      if (this.vx < 0) {
        this.vx = 0;
      }
    } else if (this.x > maxX) {
      this.x = maxX;
      if (this.vx > 0) {
        this.vx = 0;
      }
    }
  }

  attackBox() {
    if (!this.isAttackingActive()) {
      return null;
    }

    const moveDef = this.currentMove();
    if (!moveDef) {
      return null;
    }

    const w = moveDef.range;
    const halfWidth = this.width * 0.5;
    const x =
      this.facing === 1 ? this.x + halfWidth : this.x - halfWidth - w;

    let h;
    let y;
    if (moveDef.height === 'low') {
      h = 38;
      y = this.y - h;
    } else if (moveDef.height === 'overhead') {
      h = 76;
      y = this.y - Math.round(this.height * 0.92);
    } else {
      h = 56;
      y = this.y - Math.round(this.height * 0.72);
    }

    return { x, y, w, h };
  }

  hurtBox() {
    const w = this.width;
    const h = this.isCrouching()
      ? Math.round(this.height * 0.68)
      : this.height;
    return {
      x: this.x - w * 0.5,
      y: this.y - h,
      w,
      h,
    };
  }

  setWin() {
    this.state = 'win';
    this.stateFrame = 0;
    this.phaseFrame = 0;
    this.stunFrames = 0;
    this.vx = 0;
    this.move = null;
    this.movePhase = null;
    this.hasHit = false;
    this.crouching = false;
  }

  resetRound(x = this.spawnX, facing = this.spawnFacing) {
    this.x = typeof x === 'number' ? x : this.spawnX;
    this.y = STAGE.floorY;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing === -1 ? -1 : 1;

    this.hp = this.def.hp;
    this.guard = TIMING.guardMax;
    this.guardRegenTimer = 0;
    this.blockstunFlash = 0;
    this.canCancel = false;
    this.state = 'idle';
    this.stateFrame = 0;
    this.phaseFrame = 0;
    this.stunFrames = 0;

    this.move = null;
    this.movePhase = null;
    this.hasHit = false;
    this.onGround = true;
    this.crouching = false;
  }

  resetMatch() {
    this.roundsWon = 0;
    this.forge = 0;
    this.attackId = 0;
    this.resetRound(this.spawnX, this.spawnFacing);
  }
}

export function createFighterPair(keyA = 'BRAM', keyB = 'VESK') {
  const p1 = new Fighter(keyA, 420, 1);
  // Mirror match: P2 wears the alternate palette so the twin silhouettes
  // stay readable.
  if (keyA === keyB && ALT_COLORS[keyB]) {
    const base = FIGHTERS[keyB];
    const altDef = { ...base, colors: { ...base.colors, ...ALT_COLORS[keyB] } };
    return [p1, new Fighter(keyB, 860, -1, altDef)];
  }
  return [p1, new Fighter(keyB, 860, -1)];
}

// game/src/combat.js
import { TIMING, STAGE } from './config.js';

const EMPTY_INPUT = Object.freeze({
  move: null,
  block: false,
  left: false,
  right: false,
  jump: false,
  crouch: false,
  dash: false,
});

const VALID_MOVES = new Set(['light', 'heavy', 'sweep', 'special', 'throw']);
const DASH_FRAMES = 8;
const DASH_COOLDOWN_FRAMES = 22;
const DASH_SPEED_MULT = 2.6;

function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

function normalizeInput(raw) {
  if (!raw || typeof raw !== 'object') return EMPTY_INPUT;
  const move = typeof raw.move === 'string' && VALID_MOVES.has(raw.move) ? raw.move : null;
  return {
    move,
    block: Boolean(raw.block),
    left: Boolean(raw.left),
    right: Boolean(raw.right),
    jump: Boolean(raw.jump),
    crouch: Boolean(raw.crouch),
    dash: raw.dash === -1 || raw.dash === 1 || typeof raw.dash === 'string' ? raw.dash : Boolean(raw.dash),
  };
}

function aabbOverlap(a, b) {
  if (!a || !b) return false;
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function resolveMoveData(fighter) {
  if (!fighter || !fighter.move) return null;
  if (typeof fighter.move === 'object') return fighter.move;
  if (typeof fighter.move === 'string' && fighter.def && fighter.def.MOVES) {
    return fighter.def.MOVES[fighter.move] || null;
  }
  return null;
}

function isFighterAttacking(fighter) {
  return Boolean(fighter && (fighter.state === 'attack' || fighter.move));
}

export class Match {
  constructor(fighters, onEvent = () => {}) {
    this.fighters = fighters;
    this.onEvent = typeof onEvent === 'function' ? onEvent : () => {};

    this.round = 1;
    this.phase = 'intro';
    this.phaseFrame = 0;
    this.timerFrames = TIMING.roundTime * 60;
    this.winner = null;
    this.roundWinner = null;
    this.hitstopFrames = 0;
    this.slowmoFrames = 0;
    this.timeUp = false;
    this.frame = 0;
    // Rev9: drawn-round streak + last decisive round winner, used by the
    // round-end tiebreak so a match always terminates (two identical
    // deterministic CPU brains can otherwise draw rounds forever).
    this._drawStreak = 0;
    this._lastDecisiveWinner = null;

    this._buffers = [
      { move: null, frames: 0 },
      { move: null, frames: 0 },
    ];
    this._dashState = [
      { frames: 0, dir: 1, cooldown: 0 },
      { frames: 0, dir: -1, cooldown: 0 },
    ];
    this._combo = [
      { seq: [], lastHitFrame: -9999 },
      { seq: [], lastHitFrame: -9999 },
    ];
    this.comboInfo = [
      { count: 0, finisherName: null, frames: 0 },
      { count: 0, finisherName: null, frames: 0 },
    ];

    this.startRound();
  }

  startRound() {
    const [p1, p2] = this.fighters;
    if (p1 && typeof p1.resetRound === 'function') p1.resetRound(420, 1);
    if (p2 && typeof p2.resetRound === 'function') p2.resetRound(860, -1);

    this.phase = 'intro';
    this.phaseFrame = 0;
    this.timerFrames = TIMING.roundTime * 60;
    this.roundWinner = null;
    this.hitstopFrames = 0;
    this.slowmoFrames = 0;
    this.timeUp = false;

    for (let i = 0; i < 2; i++) {
      this._buffers[i].move = null;
      this._buffers[i].frames = 0;
      this._dashState[i].frames = 0;
      this._dashState[i].dir = i === 0 ? 1 : -1;
      this._dashState[i].cooldown = 0;
      this._combo[i].seq = [];
      this._combo[i].lastHitFrame = -9999;
      this.comboInfo[i].count = 0;
      this.comboInfo[i].finisherName = null;
      this.comboInfo[i].frames = 0;
    }
  }

  resetMatch() {
    for (const f of this.fighters) {
      if (f && typeof f.resetMatch === 'function') f.resetMatch();
    }
    this.round = 1;
    this.winner = null;
    this.frame = 0;
    this._drawStreak = 0;
    this._lastDecisiveWinner = null;
    this.startRound();
  }

  _bufferInput(index, inp) {
    const buf = this._buffers[index];
    if (inp.move) {
      buf.move = inp.move;
      buf.frames = TIMING.inputBufferFrames;
    } else if (buf.frames > 0) {
      buf.frames -= 1;
      if (buf.frames <= 0) {
        buf.move = null;
      }
    }
  }

  _autoSwapFacing() {
    const [p1, p2] = this.fighters;
    if (!p1 || !p2 || p1.x === p2.x) return;

    const p1TargetFacing = p1.x < p2.x ? 1 : -1;
    const p2TargetFacing = -p1TargetFacing;

    if (!isFighterAttacking(p1) && p1.state !== 'ko') {
      p1.facing = p1TargetFacing;
    }
    if (!isFighterAttacking(p2) && p2.state !== 'ko') {
      p2.facing = p2TargetFacing;
    }
  }

  _resolveDashDir(fighter, inp) {
    if (inp.dash === -1 || inp.dash === 'left') return -1;
    if (inp.dash === 1 || inp.dash === 'right') return 1;
    if (inp.dash === 'back') return -fighter.facing;
    if (inp.dash === 'forward') return fighter.facing;
    if (inp.left && !inp.right) return -1;
    if (inp.right && !inp.left) return 1;
    return fighter.facing || 1;
  }

  _applyPlayerInput(index, fighter, inp) {
    const buf = this._buffers[index];
    const dash = this._dashState[index];

    if (dash.cooldown > 0) {
      dash.cooldown -= 1;
    }

    // Maintain or finish active burst dash
    if (dash.frames > 0) {
      if (fighter.state !== 'dash') {
        dash.frames = 0;
      } else {
        dash.frames -= 1;
        if (dash.frames <= 0) {
          fighter.state = fighter.onGround ? 'idle' : 'jump';
          fighter.stateFrame = 0;
          fighter.vx = 0;
        } else {
          const walkSpeed = (fighter.def && fighter.def.walkSpeed) || 3.5;
          fighter.vx = dash.dir * walkSpeed * DASH_SPEED_MULT;
          return;
        }
      }
    }

    // Release voluntary block when block button is not held
    if (!inp.block && fighter.state === 'block') {
      fighter.endBlock();
    }

    // Attempt buffered move via startMove
    if (buf.move) {
      if (fighter.state === 'block') {
        fighter.endBlock();
      }
      // Combo cancel: a landed hit lets the attacker cancel the current
      // move's recovery straight into the next input — the mechanism that
      // makes combo strings physically connect.
      if (
        fighter.state === 'attack' &&
        fighter.movePhase === 'recovery' &&
        fighter.canCancel
      ) {
        fighter.state = 'idle';
        fighter.stateFrame = 0;
        fighter.move = null;
        fighter.movePhase = null;
        fighter.hasHit = false;
        fighter.canCancel = false;
      }
      if (fighter.canAct()) {
        const moveKey = buf.move;
        const canAfford = moveKey !== 'special' || fighter.forge >= TIMING.forgeMax;
        if (canAfford) {
          const prevMove = fighter.move;
          if (fighter.onGround) fighter.vx = 0;
          const started = fighter.startMove(moveKey);
          const didStart =
            started !== false &&
            (fighter.state === 'attack' || (Boolean(fighter.move) && fighter.move !== prevMove));
          if (didStart) {
            if (moveKey === 'special' && fighter.forge >= TIMING.forgeMax) {
              fighter.forge = 0;
            }
            buf.move = null;
            buf.frames = 0;
            return;
          }
        } else {
          buf.move = null;
          buf.frames = 0;
        }
      }
    }

    if (!fighter.canAct()) {
      return;
    }

    const walkSpeed = (fighter.def && fighter.def.walkSpeed) || 3.5;
    const jumpVel = (fighter.def && fighter.def.jumpVel) || -13;

    // Grounded block — pass crouch so holding S/Down blocks low (sweeps).
    if (inp.block && fighter.onGround) {
      fighter.startBlock(!!inp.crouch);
      fighter.vx = 0;
      return;
    }

    // Grounded dash
    if (inp.dash && fighter.onGround && dash.cooldown <= 0) {
      const dir = this._resolveDashDir(fighter, inp);
      dash.frames = DASH_FRAMES;
      dash.dir = dir;
      dash.cooldown = DASH_COOLDOWN_FRAMES;
      fighter.vx = dir * walkSpeed * DASH_SPEED_MULT;
      fighter.state = 'dash';
      fighter.stateFrame = 0;
      return;
    }

    // Jump takeoff
    if (inp.jump && fighter.onGround) {
      fighter.vy = jumpVel;
      fighter.onGround = false;
      fighter.state = 'jump';
      fighter.stateFrame = 0;
      if (inp.left && !inp.right) {
        fighter.vx = -walkSpeed;
      } else if (inp.right && !inp.left) {
        fighter.vx = walkSpeed;
      } else {
        fighter.vx = 0;
      }
      return;
    }

    // Grounded crouch
    if (inp.crouch && fighter.onGround) {
      fighter.vx = 0;
      if (fighter.state !== 'crouch') {
        fighter.state = 'crouch';
        fighter.stateFrame = 0;
      }
      return;
    }

    // Grounded walk / idle
    if (fighter.onGround) {
      if (inp.left && !inp.right) {
        fighter.vx = -walkSpeed;
        if (fighter.state !== 'walk') {
          fighter.state = 'walk';
          fighter.stateFrame = 0;
        }
      } else if (inp.right && !inp.left) {
        fighter.vx = walkSpeed;
        if (fighter.state !== 'walk') {
          fighter.state = 'walk';
          fighter.stateFrame = 0;
        }
      } else {
        fighter.vx = 0;
        if (
          fighter.state === 'walk' ||
          fighter.state === 'crouch' ||
          fighter.state === 'block'
        ) {
          fighter.state = 'idle';
          fighter.stateFrame = 0;
        }
      }
    } else {
      // Subtle air steering without overriding jump arc
      if (inp.left && !inp.right && fighter.vx > -walkSpeed * 0.85) {
        fighter.vx = Math.max(-walkSpeed * 0.85, fighter.vx - 0.35);
      } else if (inp.right && !inp.left && fighter.vx < walkSpeed * 0.85) {
        fighter.vx = Math.min(walkSpeed * 0.85, fighter.vx + 0.35);
      }
    }
  }

  _enforceBoundsAndPushbox() {
    const [p1, p2] = this.fighters;
    if (!p1 || !p2) return;

    const p1Half = ((p1.def && p1.def.width) || 80) * 0.5;
    const p2Half = ((p2.def && p2.def.width) || 80) * 0.5;
    const minP1X = STAGE.leftWall + p1Half;
    const maxP1X = STAGE.rightWall - p1Half;
    const minP2X = STAGE.leftWall + p2Half;
    const maxP2X = STAGE.rightWall - p2Half;

    p1.x = clamp(p1.x, minP1X, maxP1X);
    p2.x = clamp(p2.x, minP2X, maxP2X);

    // Push fighters apart when on the same vertical plane so sprites don't stack
    const verticalGap = Math.abs(p1.y - p2.y);
    const minDist = (p1Half + p2Half) * 0.85;
    const dist = Math.abs(p1.x - p2.x);

    if (verticalGap < 110 && dist < minDist && p1.hp > 0 && p2.hp > 0) {
      const overlap = minDist - dist;
      const p1IsLeft = p1.x < p2.x || (p1.x === p2.x && p1.facing >= 0);
      if (p1IsLeft) {
        p1.x -= overlap * 0.5;
        p2.x += overlap * 0.5;
        if (p1.x < minP1X) {
          const pushRight = minP1X - p1.x;
          p1.x = minP1X;
          p2.x = Math.min(maxP2X, p2.x + pushRight);
        }
        if (p2.x > maxP2X) {
          const pushLeft = p2.x - maxP2X;
          p2.x = maxP2X;
          p1.x = Math.max(minP1X, p1.x - pushLeft);
        }
      } else {
        p2.x -= overlap * 0.5;
        p1.x += overlap * 0.5;
        if (p2.x < minP2X) {
          const pushRight = minP2X - p2.x;
          p2.x = minP2X;
          p1.x = Math.min(maxP1X, p1.x + pushRight);
        }
        if (p1.x > maxP1X) {
          const pushLeft = p1.x - maxP1X;
          p1.x = maxP1X;
          p2.x = Math.max(minP2X, p2.x - pushLeft);
        }
      }
    }
  }

  resolveHits(events = []) {
    const [p1, p2] = this.fighters;
    if (!p1 || !p2) return events;

    // Snapshot overlapping active attacks first to avoid Player 1 port priority on trades
    const pairs = [
      [p1, p2],
      [p2, p1],
    ];
    const pendingHits = [];

    for (const [attacker, defender] of pairs) {
      if (attacker.isAttackingActive() && !attacker.hasHit && defender.hp > 0) {
        const atkBox = attacker.attackBox();
        const hurtBox = defender.hurtBox();
        if (atkBox && hurtBox && aabbOverlap(atkBox, hurtBox)) {
          const moveObj = resolveMoveData(attacker);
          // Throws cannot grab an airborne defender.
          if (moveObj && moveObj.grab && !defender.onGround) continue;
          if (moveObj) {
            const ox1 = Math.max(atkBox.x, hurtBox.x);
            const ox2 = Math.min(atkBox.x + atkBox.w, hurtBox.x + hurtBox.w);
            const oy1 = Math.max(atkBox.y, hurtBox.y);
            const oy2 = Math.min(atkBox.y + atkBox.h, hurtBox.y + hurtBox.h);
            pendingHits.push({
              attacker,
              defender,
              move: moveObj,
              x: (ox1 + ox2) * 0.5,
              y: (oy1 + oy2) * 0.5,
            });
          }
        }
      }
    }

    for (const hit of pendingHits) {
      const { attacker, defender, move, x, y } = hit;
      const hpBefore = defender.hp;
      const attackerIdx = attacker === p1 ? 0 : 1;
      const moveKey = typeof attacker.move === 'string' ? attacker.move : null;

      // Predict the block exactly the way Fighter.takeHit decides it, so a
      // combo can be priced before damage is applied. A mispredict in a
      // same-frame trade only costs the scaling, never correctness of HP
      // (blocked damage is flat chip either way).
      const inBlockState =
        defender.onGround &&
        (defender.state === 'block' || defender.state === 'blockstun');
      const willBlock =
        !move.grab &&
        inBlockState &&
        (move.height === 'low' ? defender.isCrouching() : true);

      let effectiveMove = move;
      let comboCount = 0;
      let finisherName = null;
      if (!willBlock && moveKey) {
        const tracker = this._combo[attackerIdx];
        const gap = this.frame - tracker.lastHitFrame;
        // True-combo rule: the chain only extends while the defender is
        // still reeling from the previous hit. A fresh neutral poke always
        // starts at count 1 with unscaled damage.
        const seq =
          defender.state === 'hitstun' && gap <= TIMING.comboWindow
            ? [...tracker.seq, moveKey]
            : [moveKey];
        comboCount = seq.length;
        const scale =
          comboCount >= 2 ? [0.85, 0.7, 0.6][Math.min(comboCount - 2, 2)] : 1;
        let dmg = Math.max(1, Math.round((move.damage || 0) * scale));
        const comboDef = attacker.def && attacker.def.COMBO;
        if (
          comboDef &&
          Array.isArray(comboDef.seq) &&
          seq.length >= comboDef.seq.length &&
          comboDef.seq.every((k, i) => seq[seq.length - comboDef.seq.length + i] === k)
        ) {
          finisherName = comboDef.name;
          dmg += comboDef.finisherBonus || 0;
        }
        effectiveMove = {
          ...move,
          damage: dmg,
          hitstop: (move.hitstop || 0) + (finisherName ? 4 : 0),
          _comboSeq: seq,
          _finisher: finisherName,
        };
      }

      const outcome = defender.takeHit(effectiveMove, attacker);
      if (!outcome) continue;

      attacker.hasHit = true;
      this.hitstopFrames = Math.max(this.hitstopFrames, effectiveMove.hitstop || 0);

      const baseGain = move.forgeGain || 0;
      if (outcome === 'block') {
        attacker.forge = clamp(attacker.forge + baseGain + 2, 0, TIMING.forgeMax);
        // Blocking builds only a little Forge (anti-turtle: holding guard
        // must not be the fastest route to a full meter).
        defender.forge = clamp(defender.forge + TIMING.forgePerBlockedHit, 0, TIMING.forgeMax);
      } else {
        attacker.forge = clamp(attacker.forge + baseGain, 0, TIMING.forgeMax);
      }

      // Combo bookkeeping: only clean landed hits extend the chain; a
      // blocked or guard-broken hit ends it.
      if (outcome === 'hit' || outcome === 'ko') {
        attacker.canCancel = true;
        if (effectiveMove._comboSeq) {
          // Chain-extending hits guarantee enough hitstun for the next
          // link to land (the slowest link, BRAM's heavy, needs 16f).
          if (comboCount >= 2 && defender.state === 'hitstun' && defender.stunFrames < 22) {
            defender.stunFrames = 22;
          }
          const tracker = this._combo[attackerIdx];
          tracker.seq = finisherName ? [] : effectiveMove._comboSeq;
          tracker.lastHitFrame = this.frame;
          this.comboInfo[attackerIdx] = {
            count: comboCount,
            finisherName,
            frames: 75,
          };
        }
      } else {
        this._combo[attackerIdx].seq = [];
        this._combo[attackerIdx].lastHitFrame = -9999;
      }

      const hpLost = Math.max(0, hpBefore - defender.hp);
      const eventType =
        defender.hp <= 0 || outcome === 'ko'
          ? 'ko'
          : outcome === 'block'
            ? 'block'
            : outcome === 'guardbreak'
              ? 'guardbreak'
              : 'hit';
      const damage =
        eventType === 'block'
          ? hpLost > 0
            ? hpLost
            : TIMING.chipDamage
          : effectiveMove.damage !== undefined
            ? effectiveMove.damage
            : hpLost;

      const eventPayload = {
        type: eventType,
        attacker,
        defender,
        move: effectiveMove,
        damage,
        combo: comboCount >= 2 ? comboCount : 0,
        finisher: finisherName,
        throw: Boolean(move.grab),
        x,
        y,
      };
      events.push(eventPayload);
      this.onEvent(eventPayload);
    }

    return events;
  }

  _haltActiveMotion() {
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (!f) continue;
      this._dashState[i].frames = 0;
      if (f.state === 'block') f.endBlock();
      if (f.state === 'walk' || f.state === 'crouch' || f.state === 'dash') {
        f.vx = 0;
        if (f.onGround) {
          f.state = 'idle';
          f.stateFrame = 0;
        }
      }
    }
  }

  checkRoundEnd() {
    const [p1, p2] = this.fighters;
    if (!p1 || !p2) return;

    if (this.phase === 'intro') {
      if (this.phaseFrame >= TIMING.introFrames) {
        this.phase = 'fight';
        this.phaseFrame = 0;
      }
      return;
    }

    if (this.phase === 'fight') {
      // Check KO
      if (p1.hp <= 0 || p2.hp <= 0) {
        this.phase = 'ko';
        this.phaseFrame = 0;
        this.slowmoFrames = TIMING.koSlowFrames;
        this.timeUp = false;

        if (p1.hp <= 0 && p2.hp > 0) {
          this.roundWinner = p2;
          p2.roundsWon += 1;
        } else if (p2.hp <= 0 && p1.hp > 0) {
          this.roundWinner = p1;
          p1.roundsWon += 1;
        } else {
          this.roundWinner = null;
        }

        this._haltActiveMotion();
        return;
      }

      // Check Timeout
      if (this.timerFrames <= 0) {
        this.timerFrames = 0;
        this.timeUp = true;
        this.phase = 'roundEnd';
        this.phaseFrame = 0;
        this.slowmoFrames = 0;

        if (p1.hp > p2.hp) {
          this.roundWinner = p1;
          p1.roundsWon += 1;
        } else if (p2.hp > p1.hp) {
          this.roundWinner = p2;
          p2.roundsWon += 1;
        } else {
          this.roundWinner = null;
        }

        this._haltActiveMotion();
        return;
      }
    } else if (this.phase === 'ko') {
      if (this.phaseFrame >= TIMING.koSlowFrames) {
        this.phase = 'roundEnd';
        this.phaseFrame = 0;
        this.slowmoFrames = 0;
      }
    } else if (this.phase === 'roundEnd') {
      if (this.phaseFrame >= TIMING.roundEndFrames) {
        // Rev9 tiebreak bookkeeping: count consecutive drawn rounds.
        if (this.roundWinner) {
          this._drawStreak = 0;
          this._lastDecisiveWinner = this.roundWinner;
        } else {
          this._drawStreak += 1;
        }
        if (p1.roundsWon >= 2) {
          this.winner = p1;
          this.phase = 'matchEnd';
          this.phaseFrame = 0;
        } else if (p2.roundsWon >= 2) {
          this.winner = p2;
          this.phase = 'matchEnd';
          this.phaseFrame = 0;
        } else if (this._drawStreak >= 3) {
          // Three drawn rounds in a row: award the match on round pips,
          // then to the most recent decisive round winner, then to P1.
          // Guarantees the match terminates even when two identical
          // deterministic CPU brains mirror each other into endless draws
          // (the demo/attract deadlock found by the rev8 CPU-vs-CPU sim).
          this.winner =
            p1.roundsWon !== p2.roundsWon
              ? p1.roundsWon > p2.roundsWon
                ? p1
                : p2
              : this._lastDecisiveWinner || p1;
          this.phase = 'matchEnd';
          this.phaseFrame = 0;
        } else {
          this.round += 1;
          this.startRound();
        }
      }
    }
  }

  update(inputs = []) {
    this.frame += 1;
    for (const info of this.comboInfo) {
      if (info.frames > 0) info.frames -= 1;
    }
    const p1In = normalizeInput(inputs && inputs[0]);
    const p2In = normalizeInput(inputs && inputs[1]);
    const normalizedInputs = [p1In, p2In];

    // Buffer move inputs even during hitstop so presses are never dropped
    if (this.phase === 'fight') {
      this._bufferInput(0, p1In);
      this._bufferInput(1, p2In);
    }

    // Hitstop freezes fighters
    const frozen = this.hitstopFrames > 0;
    if (frozen) {
      this.hitstopFrames -= 1;
    }

    // Apply player inputs during active fight when not frozen
    if (this.phase === 'fight' && !frozen) {
      this._autoSwapFacing();
      for (let i = 0; i < 2; i++) {
        const fighter = this.fighters[i];
        if (fighter) {
          this._applyPlayerInput(i, fighter, normalizedInputs[i]);
        }
      }
    }

    // Advance phase frames and fight timer
    this.phaseFrame += 1;
    if (this.phase === 'fight' && !frozen && this.timerFrames > 0) {
      this.timerFrames -= 1;
    }

    // Advance fighters (slow motion during KO phase)
    if (!frozen) {
      let shouldStepFighters = true;
      if (this.phase === 'ko' && this.slowmoFrames > 0) {
        this.slowmoFrames -= 1;
        shouldStepFighters = this.phaseFrame % 2 === 0;
      }

      if (shouldStepFighters) {
        for (const fighter of this.fighters) {
          if (fighter) fighter.update();
        }
        this._enforceBoundsAndPushbox();
        if (this.phase === 'fight') {
          this._autoSwapFacing();
        }
      }

      if (this.phase === 'fight') {
        this.resolveHits();
      }
    }

    this.checkRoundEnd();
  }
}

export class CpuBrain {
  constructor() {
    this._internalFrame = 0;
  }

  decide(me, foe, frame) {
    const f = typeof frame === 'number' ? frame : this._internalFrame++;
    const out = {
      move: null,
      block: false,
      left: false,
      right: false,
      jump: false,
      crouch: false,
      dash: false,
    };

    if (!me || !foe) return out;

    const dx = foe.x - me.x;
    const distance = Math.abs(dx);
    const towardLeft = dx < 0;
    const towardRight = dx > 0;
    const awayLeft = dx >= 0;
    const awayRight = dx < 0;

    const moves = (me.def && me.def.MOVES) || {};
    const lightRange = ((moves.light && moves.light.range) || 80) + 28;
    const sweepRange = ((moves.sweep && moves.sweep.range) || 90) + 24;
    const heavyRange = ((moves.heavy && moves.heavy.range) || 105) + 22;
    const specialRange = ((moves.special && moves.special.range) || 140) + 20;

    // 1. Block when the foe's attack is coming and can actually reach.
    // Rev9: react during the foe's STARTUP, not only its 3 active frames —
    // the old rule almost never produced a block in CPU play (0.18 blocked
    // hits per match), so the guard meter never drained and GUARD BREAK
    // could never happen. Two fairness limits keep the reaction honest:
    // a 5-frame reaction delay (the fastest pokes — startup 4-5 — land
    // before the guard is up, exactly like a human reaction window), and
    // a reach test so the brain never turtles against far whiffs.
    if (
      foe.state === 'attack' &&
      (foe.movePhase === 'active' ||
        (foe.movePhase === 'startup' && foe.phaseFrame >= 5))
    ) {
      const foeMove = resolveMoveData(foe);
      const foeHalf = ((foe.def && foe.def.width) || 80) * 0.5;
      const myHalf = ((me.def && me.def.width) || 80) * 0.5;
      let reach = 160;
      if (foeMove) {
        reach = foeHalf + (foeMove.range || 80) + myHalf + 44;
        if (typeof foeMove.slide === 'number' && foeMove.slide > 0) {
          reach += foeMove.slide * ((foeMove.startup || 0) + (foeMove.active || 0));
        }
      }
      if (distance <= reach) {
        out.block = true;
        if (foeMove && foeMove.height === 'low') {
          out.crouch = true;
        }
        return out;
      }
    }

    // 2. Dash back when foe has full Forge meter and is threateningly close
    if (foe.forge >= TIMING.forgeMax && distance < 200) {
      out.dash = true;
      out.left = awayLeft;
      out.right = awayRight;
      return out;
    }

    // 3. Airborne jump-in follow-up attack
    if (!me.onGround) {
      out.left = towardLeft;
      out.right = towardRight;
      if (distance < lightRange + 24 && f % 12 < 4) {
        out.move = f % 24 < 12 ? 'heavy' : 'light';
      }
      return out;
    }

    // 4. Occasional deterministic jump-in every ~240 frames when at mid-range
    if (distance >= 120 && distance <= 340 && f % 240 < 4) {
      out.jump = true;
      out.left = towardLeft;
      out.right = towardRight;
      return out;
    }

    // 5. Unleash Special when Forge meter is full and foe is in range
    if (me.forge >= TIMING.forgeMax && distance <= specialRange && f % 16 < 6) {
      out.move = 'special';
      return out;
    }

    // 5b. Point-blank: sometimes throw a blocking opponent (throws beat guard)
    if (distance <= 58 && moves.throw && f % 96 >= 44 && f % 96 < 48) {
      out.move = 'throw';
      return out;
    }

    // 5c. Combo strings: a repeating light, light, heavy pattern in range
    // lets the CPU land each character's named combo on a readable cadence.
    if (distance <= lightRange + 6) {
      const comboCycle = f % 168;
      if ((comboCycle >= 100 && comboCycle < 103) || (comboCycle >= 110 && comboCycle < 113)) {
        out.move = 'light';
        return out;
      }
      if (comboCycle >= 120 && comboCycle < 123 && distance <= heavyRange) {
        out.move = 'heavy';
        return out;
      }
    }

    // 6. Close/mid-range deterministic offense: light pokes with occasional sweep/heavy mixups
    if (distance <= heavyRange) {
      const cycle = f % 72;
      if (cycle >= 56 && cycle < 60 && distance <= heavyRange) {
        out.move = 'heavy';
        return out;
      }
      if (cycle >= 34 && cycle < 38 && distance <= sweepRange) {
        out.move = 'sweep';
        return out;
      }
      if (distance <= lightRange && f % 20 < 4) {
        out.move = 'light';
        return out;
      }

      // Brief spacing/guard pauses between pokes for readable play
      if (distance < 95 && f % 20 >= 12 && f % 20 < 16) {
        out.block = true;
      } else if (distance > lightRange) {
        out.left = towardLeft;
        out.right = towardRight;
      }
      return out;
    }

    // 7. Approach when far
    out.left = towardLeft;
    out.right = towardRight;
    return out;
  }
}

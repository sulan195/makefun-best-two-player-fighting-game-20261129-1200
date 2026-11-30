// EMBERCLASH logic tests — pure modules only (config/fighters/combat/particles).
// Run: node --test tests/test-game.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGE, FIGHTERS, TIMING } from '../game/src/config.js';
import { Fighter, createFighterPair } from '../game/src/fighters.js';
import { Match, CpuBrain } from '../game/src/combat.js';
import { Particles } from '../game/src/particles.js';
import { drawFighter, drawSelect, drawShowdown, drawHUD } from '../game/src/render.js';

const idle = () => ({ move: null, block: false, left: false, right: false, jump: false, crouch: false, dash: false });

function stepFighter(f, n = 40) { for (let i = 0; i < n; i++) f.update(); }
function stepMatch(m, n = 1, inputs) {
  for (let i = 0; i < n; i++) m.update(inputs ?? [idle(), idle()]);
}

test('config: asymmetric reach — VESK out-ranges BRAM on light, BRAM hits harder', () => {
  assert.ok(FIGHTERS.VESK.MOVES.light.range > FIGHTERS.BRAM.MOVES.light.range);
  assert.ok(FIGHTERS.BRAM.MOVES.heavy.damage > FIGHTERS.VESK.MOVES.heavy.damage);
  assert.ok(FIGHTERS.VESK.walkSpeed > FIGHTERS.BRAM.walkSpeed);
  assert.equal(STAGE.floorY, 600);
  assert.equal(TIMING.roundTime, 60);
});

test('fighter: light attack reaches active phase and produces an attack box', () => {
  const [p1] = createFighterPair();
  assert.equal(p1.startMove('light'), true);
  stepFighter(p1, FIGHTERS.BRAM.MOVES.light.startup);
  assert.equal(p1.isAttackingActive(), true);
  const box = p1.attackBox();
  assert.ok(box && box.w > 0 && box.x > p1.x - p1.def.width);
  stepFighter(p1, 40);
  assert.equal(p1.state, 'idle');
});

test('fighter: special is refused below 100 Forge, allowed at 100', () => {
  const [p1] = createFighterPair();
  p1.forge = 50;
  assert.equal(p1.startMove('special'), false);
  assert.equal(p1.state, 'idle');
  p1.forge = 100;
  assert.equal(p1.startMove('special'), true);
});

test('fighter: blocking reduces damage to chip and chip can never kill', () => {
  const [p1, p2] = createFighterPair();
  p2.hp = 1;
  p2.startBlock();
  const r = p2.takeHit(FIGHTERS.BRAM.MOVES.heavy, p1);
  assert.equal(r, 'block');
  assert.equal(p2.hp, 1);
});

test('fighter: low sweep beats standing block, loses to crouch block', () => {
  const [p1, p2] = createFighterPair();
  p2.startBlock(); // standing block
  assert.equal(p2.takeHit(FIGHTERS.BRAM.MOVES.sweep, p1), 'hit');
  const [p1b, p3] = createFighterPair();
  p3.state = 'crouch';
  p3.startBlock();
  assert.equal(p3.takeHit(FIGHTERS.BRAM.MOVES.sweep, p1b), 'block');
});

test('fighter: hitstun blocks new moves until it expires', () => {
  const [p1c, p2] = createFighterPair();
  p2.takeHit(FIGHTERS.BRAM.MOVES.light, p1c);
  assert.equal(p2.state, 'hitstun');
  assert.equal(p2.startMove('light'), false);
  stepFighter(p2, TIMING.hitstunLight + 5);
  assert.equal(p2.state, 'idle');
});

test('match: a landed light hit damages the defender and builds Forge', () => {
  const pair = createFighterPair();
  const events = [];
  const m = new Match(pair, (e) => events.push(e));
  m.startRound();
  stepMatch(m, TIMING.introFrames + TIMING.fightFrames + 2);
  assert.equal(m.phase, 'fight');
  // Walk P1 into range, then light attack.
  pair[0].x = pair[1].x - 100;
  pair[0].facing = 1;
  pair[1].facing = -1;
  const hpBefore = pair[1].hp;
  stepMatch(m, 1, [{ ...idle(), move: 'light' }, idle()]);
  stepMatch(m, FIGHTERS.BRAM.MOVES.light.startup + 2);
  assert.ok(events.some((e) => e.type === 'hit'), 'expected a hit event');
  assert.ok(pair[1].hp < hpBefore);
  assert.ok(pair[0].forge > 0);
  assert.equal(pair[0].forge, FIGHTERS.BRAM.MOVES.light.forgeGain, 'one landed light hit adds forgeGain exactly once (no double gain)');
});

test('match: KO ends the round and awards it; two rounds win the match', () => {
  const pair = createFighterPair();
  const m = new Match(pair, () => {});
  m.startRound();
  stepMatch(m, TIMING.introFrames + TIMING.fightFrames + 2);
  pair[1].hp = 5;
  pair[0].x = pair[1].x - 100;
  stepMatch(m, 1, [{ ...idle(), move: 'heavy' }, idle()]);
  stepMatch(m, 60);
  assert.ok(['ko', 'roundEnd', 'matchEnd'].includes(m.phase), `phase=${m.phase}`);
  assert.equal(pair[0].roundsWon, 1);
});

test('match: timer expiry awards the round to the healthier fighter', () => {
  const pair = createFighterPair();
  const m = new Match(pair, () => {});
  m.startRound();
  stepMatch(m, TIMING.introFrames + TIMING.fightFrames + 2);
  pair[0].hp = 80;
  pair[1].hp = 40;
  m.timerFrames = 2;
  stepMatch(m, 5);
  assert.ok(m.phase === 'roundEnd' || m.phase === 'ko');
  assert.equal(m.roundWinner, pair[0]);
});

test('match: simultaneous KO is a drawn round (no pip)', () => {
  const pair = createFighterPair();
  const m = new Match(pair, () => {});
  m.startRound();
  stepMatch(m, TIMING.introFrames + TIMING.fightFrames + 2);
  pair[0].hp = 1;
  pair[1].hp = 1;
  pair[0].takeHit(FIGHTERS.VESK.MOVES.heavy, pair[1]);
  pair[1].takeHit(FIGHTERS.BRAM.MOVES.heavy, pair[0]);
  m.checkRoundEnd();
  assert.equal(pair[0].roundsWon, 0);
  assert.equal(pair[1].roundsWon, 0);
});

test('cpu: brain returns a legal input and approaches from afar', () => {
  const pair = createFighterPair();
  const brain = new CpuBrain();
  pair[0].x = 200;
  pair[1].x = 1000;
  const inp = brain.decide(pair[1], pair[0], 10);
  assert.equal(typeof inp.left, 'boolean');
  assert.equal(inp.left, true); // foe is to the left, must approach
});

test('rev4 config: SABLE and JUNO are complete fighters with throws and combos', () => {
  for (const key of ['BRAM', 'VESK', 'SABLE', 'JUNO']) {
    const def = FIGHTERS[key];
    assert.ok(def, `${key} exists`);
    for (const mv of ['light', 'heavy', 'sweep', 'special', 'throw']) {
      assert.ok(def.MOVES[mv], `${key} has ${mv}`);
    }
    assert.equal(def.MOVES.throw.grab, true, `${key} throw is a grab`);
    assert.ok(def.COMBO && def.COMBO.seq.length >= 3, `${key} has a named combo`);
  }
  assert.equal(FIGHTERS.SABLE.hp, 120);
  assert.equal(FIGHTERS.JUNO.hp, 85);
  assert.ok(FIGHTERS.JUNO.walkSpeed > FIGHTERS.VESK.walkSpeed);
  assert.ok(FIGHTERS.SABLE.walkSpeed < FIGHTERS.BRAM.walkSpeed);
  assert.equal(FIGHTERS.JUNO.MOVES.heavy.height, 'overhead');
  assert.ok(FIGHTERS.SABLE.MOVES.heavy.damage <= FIGHTERS.BRAM.MOVES.heavy.damage);
});

test('rev4 fighter: a throw beats a blocking defender for full damage', () => {
  const [p1, p2] = createFighterPair();
  p2.startBlock();
  const hpBefore = p2.hp;
  const r = p2.takeHit(FIGHTERS.BRAM.MOVES.throw, p1);
  assert.equal(r, 'hit');
  assert.equal(p2.hp, hpBefore - FIGHTERS.BRAM.MOVES.throw.damage);
  assert.equal(p2.state, 'hitstun');
});

test('rev4 match: a throw whiffs against an airborne defender', () => {
  const pair = createFighterPair();
  const events = [];
  const m = new Match(pair, (e) => events.push(e));
  m.startRound();
  stepMatch(m, TIMING.introFrames + TIMING.fightFrames + 2);
  const [atk, def] = pair;
  atk.x = 600;
  def.x = 640;
  def.onGround = false;
  def.y = STAGE.floorY - 90;
  atk.startMove('throw');
  stepMatch(m, FIGHTERS.BRAM.MOVES.throw.startup + 3);
  assert.equal(def.hp, def.def.hp, 'airborne defender takes no throw damage');
  assert.ok(!events.some((e) => e.type === 'hit'));
});

test('rev4 fighter: an empty guard meter breaks on a blocked hit', () => {
  const [p1, p2] = createFighterPair();
  p2.guard = 10;
  p2.startBlock();
  const r = p2.takeHit(FIGHTERS.BRAM.MOVES.heavy, p1);
  assert.equal(r, 'guardbreak');
  assert.equal(p2.state, 'hitstun');
  assert.equal(p2.stunFrames, TIMING.guardBreakStun);
  assert.equal(p2.guard, TIMING.guardMax, 'guard refills after the break');
  assert.equal(p2.hp, p2.def.hp, 'guard break itself deals no damage');
});

test('rev4 fighter: guard regenerates after a delay out of block', () => {
  const [, p2] = createFighterPair();
  p2.guard = 40;
  stepFighter(p2, 240);
  assert.equal(p2.guard, TIMING.guardMax);
});

test('rev4 match: BRAM lands ANVIL BREAKER (L, L, H) with finisher damage', () => {
  const pair = createFighterPair();
  const events = [];
  const m = new Match(pair, (e) => events.push(e));
  m.startRound();
  stepMatch(m, TIMING.introFrames + TIMING.fightFrames + 2);
  const [p1, p2] = pair;
  const script = ['light', 'light', 'heavy'];
  let step = 0;
  let hitsSeen = 0;
  let framesSinceHit = 99;
  for (let frame = 0; frame < 900 && step < script.length; frame++) {
    p1.x = 600;
    p2.x = 695;
    p1.facing = 1;
    p2.facing = -1;
    let inp = idle();
    const hitCount = events.filter((e) => e.type === 'hit').length;
    if (hitCount > hitsSeen) {
      hitsSeen = hitCount;
      framesSinceHit = 0;
    } else {
      framesSinceHit += 1;
    }
    // First input as soon as P1 can act; follow-ups 2 frames after the
    // previous hit lands, so the press sits in the buffer during recovery
    // and the combo cancel fires it.
    if (m.phase === 'fight' && (step === 0 ? p1.canAct() : framesSinceHit === 2)) {
      inp = { ...idle(), move: script[step] };
      step += 1;
    }
    m.update([inp, idle()]);
  }
  assert.equal(step, 3, 'all three inputs were issued');
  stepMatch(m, 30);
  const fin = events.find((e) => e.finisher === 'ANVIL BREAKER');
  assert.ok(fin, `expected a finisher event, got ${JSON.stringify(events.map((e) => [e.type, e.finisher, e.damage]))}`);
  assert.equal(fin.damage, Math.round(FIGHTERS.BRAM.MOVES.heavy.damage * 0.7) + FIGHTERS.BRAM.COMBO.finisherBonus);
  assert.equal(m.comboInfo[0].count, 3);
  assert.ok(events.filter((e) => e.type === 'hit').length >= 3);
});

test('rev4 fighters: a mirror pair gives P2 the alternate palette', () => {
  const [a, b] = createFighterPair('BRAM', 'BRAM');
  assert.equal(b.def.name, 'BRAM');
  assert.notEqual(b.def.colors.body, FIGHTERS.BRAM.colors.body);
  assert.equal(a.def.colors.body, FIGHTERS.BRAM.colors.body);
});

test('rev4 fighter: JUNO sweep slides her forward, BRAM sweep stays put', () => {
  const juno = new Fighter('JUNO', 500, 1);
  const x0 = juno.x;
  assert.equal(juno.startMove('sweep'), true);
  stepFighter(juno, FIGHTERS.JUNO.MOVES.sweep.startup + FIGHTERS.JUNO.MOVES.sweep.active);
  assert.ok(juno.x - x0 > 10, `JUNO slid ${juno.x - x0}px`);
  const [bram] = createFighterPair();
  const bx = bram.x;
  bram.startMove('sweep');
  stepFighter(bram, FIGHTERS.BRAM.MOVES.sweep.startup + FIGHTERS.BRAM.MOVES.sweep.active);
  assert.ok(Math.abs(bram.x - bx) < 2, `BRAM moved ${bram.x - bx}px`);
});

function mockCtx() {
  const grad = { addColorStop() {} };
  const target = {
    measureText: () => ({ width: 50 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
  };
  return new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k];
      return () => {};
    },
    set() {
      return true;
    },
  });
}

test('rev4 render: every rig draws in every state without throwing', () => {
  const ctx = mockCtx();
  const states = [
    ['idle', null, null],
    ['walk', null, null],
    ['crouch', null, null],
    ['block', null, null],
    ['blockstun', null, null],
    ['hitstun', null, null],
    ['jump', null, null],
    ['win', null, null],
    ['attack', 'light', 'active'],
    ['attack', 'heavy', 'active'],
    ['attack', 'heavy', 'startup'],
    ['attack', 'sweep', 'active'],
    ['attack', 'special', 'active'],
    ['attack', 'throw', 'active'],
  ];
  for (const key of ['BRAM', 'VESK', 'SABLE', 'JUNO']) {
    for (const [state, move, phase] of states) {
      const f = new Fighter(key, 640, 1);
      f.state = state;
      f.stateFrame = 6;
      f.move = move;
      f.movePhase = phase;
      if (state === 'blockstun') f.blockstunFlash = 10;
      drawFighter(ctx, f, 1.25);
    }
    const ko = new Fighter(key, 640, 1);
    ko.state = 'ko';
    ko.stateFrame = 12;
    ko.hp = 0;
    drawFighter(ctx, ko, 1.25);
  }
});

test('rev4 render: select screen, showdown and HUD draw without throwing', () => {
  const ctx = mockCtx();
  const preview = createFighterPair('SABLE', 'JUNO');
  preview[0].x = 430;
  preview[1].x = 850;
  const game = {
    time: 2.5,
    select: { forMode: 'versus', p1Idx: 2, p2Idx: 3, p1Locked: true, p2Locked: false, framesLeft: 500 },
    selectPreview: preview,
    showdown: { p1Name: 'SABLE', p2Name: 'JUNO' },
  };
  drawSelect(ctx, game);
  drawShowdown(ctx, game);
  const pair = createFighterPair('SABLE', 'JUNO');
  const m = new Match(pair, () => {});
  m.comboInfo[0] = { count: 3, finisherName: 'ANCHOR CRUSH', frames: 60 };
  drawHUD(ctx, m, 1.5);
});

test('particles: spawn/update/draw cycle runs without throwing', () => {
  const p = new Particles();
  p.spawnSparks(640, 400, '#ffcc00', 10, 5);
  p.spawnDamageNumber(640, 380, '14', '#ffffff');
  p.spawnBurst(640, 400, '#ff6a00');
  p.spawnBlockSpark(600, 450);
  assert.ok(p.list.length > 0);
  for (let i = 0; i < 120; i++) p.update();
  const canvas = { fillRect() {}, beginPath() {}, arc() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {}, save() {}, restore() {}, translate() {}, fillText() {}, set fillStyle(v) {}, set strokeStyle(v) {}, set globalAlpha(v) {}, set lineWidth(v) {}, set font(v) {}, set textAlign(v) {} };
  p.draw(canvas);
});

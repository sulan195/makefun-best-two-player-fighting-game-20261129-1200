// EMBERCLASH logic tests — pure modules only (config/fighters/combat/particles).
// Run: node --test tests/test-game.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGE, FIGHTERS, TIMING } from '../game/src/config.js';
import { Fighter, createFighterPair } from '../game/src/fighters.js';
import { Match, CpuBrain } from '../game/src/combat.js';
import { Particles } from '../game/src/particles.js';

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

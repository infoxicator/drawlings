import test from 'node:test';
import assert from 'node:assert/strict';
import {Group, Scene} from 'three';
import {PATROL_FEEL} from '../src/patrolTuning.js';
import {
  createActionBuffer,
  createAxisTracker,
  createRangeGrace,
  pickupPullRange,
  shouldEmitRefusal,
  stepCameraLens,
  stepTurnLookAhead,
} from '../src/patrolFeel.js';
import {createSleighPatrol} from '../src/sleighPatrol.js';
import {loadLog, saveLog, SLEIGH_LOG} from '../src/diveProgress.js';
import {createCanvasPatrol} from '../src/fallback/patrol.js';

test('newest-direction-wins resolves overlapping opposite keys and restores the held key on release', () => {
  const axis = createAxisTracker(['a', 'ArrowLeft'], ['d', 'ArrowRight']);
  assert.equal(axis.value(), 0);
  axis.press('a');
  assert.equal(axis.value(), -1);
  // Rolling onto the opposite key switches direction immediately instead of stalling at 0.
  axis.press('d');
  assert.equal(axis.value(), 1);
  // Switch off the pattern to confirm classic cancellation still works for A/B comparison.
  assert.equal(axis.value(false), 0);
  // Releasing the newest key returns smoothly to the key still held.
  axis.release('d');
  assert.equal(axis.value(), -1);
  axis.press('ArrowRight');
  assert.equal(axis.value(), 1);
  axis.clear();
  assert.equal(axis.value(), 0);
});

test('action buffer fires just inside the window, expires just outside it, and clears on reset', () => {
  const buffer = createActionBuffer();
  buffer.queue(1.0, 180);
  assert.equal(buffer.pending(1.179), true);
  assert.equal(buffer.pending(1.181), false);
  // Consume just inside the window succeeds once and clears itself.
  assert.equal(buffer.consume(1.18), true);
  assert.equal(buffer.consume(1.18), false);

  // Just outside the window does not fire.
  buffer.queue(2.0, 180);
  assert.equal(buffer.consume(2.181), false);

  // Clearing on dock/reset discards any queued input.
  buffer.queue(3.0, 180);
  buffer.clear();
  assert.equal(buffer.consume(3.05), false);
});

test('range grace extends snack reach briefly after leaving core range and resets on target change', () => {
  const grace = createRangeGrace();
  grace.update(1.0, 'fish-1', true, 350);
  // Just outside core range (4.6 m), still inside grace time (1.34 s) and extra distance (+0.9 m).
  assert.equal(grace.canReach(1.34, 'fish-1', 5.2, 4.6, 0.9), true);
  // Just outside the grace time window.
  assert.equal(grace.canReach(1.36, 'fish-1', 5.2, 4.6, 0.9), false);
  // Too far beyond extra reach even inside time window.
  assert.equal(grace.canReach(1.1, 'fish-1', 5.6, 4.6, 0.9), false);
  // Switching to a new target immediately drops the old target's grace.
  assert.equal(grace.canReach(1.1, 'fish-2', 5.2, 4.6, 0.9), false);
  // Clearing on delivery/dock drops grace completely.
  grace.clear();
  assert.equal(grace.canReach(1.1, 'fish-1', 5.2, 4.6, 0.9), false);
});

test('base pickup pull only activates while moving and stays below magnet/helper reach', () => {
  assert.equal(pickupPullRange({baseMeters: 2.45, magnetMeters: 5.4, hasMagnet: false, speed: 0}), 0);
  assert.equal(pickupPullRange({baseMeters: 2.45, magnetMeters: 5.4, hasMagnet: false, speed: 0.2}), 0);
  assert.equal(pickupPullRange({baseMeters: 2.45, magnetMeters: 5.4, hasMagnet: false, speed: 1.8}), 2.45);
  assert.equal(pickupPullRange({baseMeters: 2.45, magnetMeters: 5.4, hasMagnet: false, speed: 1.8, enabled: false}), 0);
  // Magnet upgrade pulls even when stationary.
  assert.equal(pickupPullRange({baseMeters: 2.45, magnetMeters: 5.4, hasMagnet: true, speed: 0}), 5.4);
});

test('dynamic FOV and turn look-ahead stay frame-rate consistent and zero out under reduced motion', () => {
  function runFov(hz) {
    let fov = 58;
    const dt = 1 / hz;
    for (let i = 0; i < hz * 0.5; i++) {
      fov = stepCameraLens({currentFov: fov, baseFov: 58, boostDelta: 8, intensity: 1, dt, reducedMotion: false});
    }
    return fov;
  }
  const fov30 = runFov(30);
  const fov60 = runFov(60);
  const fov144 = runFov(144);
  assert.ok(fov60 > 64.5 && fov60 < 66.1);
  assert.ok(Math.abs(fov30 - fov60) < 0.05);
  assert.ok(Math.abs(fov144 - fov60) < 0.05);

  // Reduced motion keeps the base lens fixed and disables camera look-ahead.
  assert.equal(stepCameraLens({currentFov: 58, baseFov: 58, boostDelta: 8, intensity: 1, dt: 1 / 60, reducedMotion: true}), 58);
  assert.equal(stepTurnLookAhead({current: 0, turn: 1, speedFactor: 1, dt: 1 / 60, reducedMotion: true}), 0);
  assert.ok(stepTurnLookAhead({current: 0, turn: 1, speedFactor: 1, dt: 0.2, reducedMotion: false}) > 0.5);
});

test('refusal feedback respects its cooldown window', () => {
  assert.equal(shouldEmitRefusal(1.0, -Infinity, 220), true);
  assert.equal(shouldEmitRefusal(1.1, 1.0, 220), false);
  assert.equal(shouldEmitRefusal(1.22, 1.0, 220), true);
  assert.equal(shouldEmitRefusal(2.0, 1.0, 220, false), false);
});

test('sleigh patrol buffers boost just before cooldown ends, emits quiet refusal earlier, widens lens on boost and respects reduced motion', () => {
  const original = loadLog(SLEIGH_LOG);
  saveLog({trips: 0, shells: 0, motor: false, turbo: false, magnet: false, buddy: false, feeder: false}, SLEIGH_LOG);
  const friends = ['Santa', 'Elf', 'Penguin'].map((name, i) => {
    const group = new Group();
    group.position.set(i * 6 - 6, 0, i * 2);
    return {f: {id: 'f-' + i, name}, group};
  });
  let hud;
  const cues = [];
  const scene = new Scene(), vehicle = new Group();
  let reduced = false;
  const flight = createSleighPatrol({
    scene, vehicle, aspect: 1.5, reducedMotion: () => reduced,
    residents: () => friends,
    onChange: v => { hud = v; },
    cue: (kind, detail) => cues.push([kind, detail]),
  });
  try {
    // 1. Trigger initial boost; cooldown is 4.8s (2.0 burst + 2.8 recharge).
    const baseFov = flight.camera.fov;
    flight.boost();
    assert.deepEqual(cues.at(-1), ['boost', undefined]);
    for (let i = 0; i < 30; i++) flight.update(1 / 60);
    assert.ok(flight.camera.fov > baseFov + 3, 'FOV widens during boost');

    // 2. Pressing boost far from ready emits a quiet refusal cue and bumps refuseBoost.
    const beforeRefuse = hud.refuseBoost;
    flight.boost();
    assert.equal(hud.refuseBoost, beforeRefuse + 1);
    assert.deepEqual(cues.at(-1), ['refuse', undefined]);

    // 3. Advance to 100ms before cooldown finishes (4.7s total elapsed -> 0.1s left), tap boost -> buffered, NO refusal.
    // Already elapsed 0.5s; advance another 4.2s = 252 frames at 60Hz.
    for (let i = 0; i < 252; i++) flight.update(1 / 60);
    const refuseCountBeforeBuffer = hud.refuseBoost;
    const boostCountBeforeBuffer = cues.filter(([k]) => k === 'boost').length;
    flight.boost();
    assert.equal(hud.refuseBoost, refuseCountBeforeBuffer, 'buffered press does not emit refusal');
    // Advance 10 frames (~167ms) so cooldown reaches 0 and buffered boost fires automatically.
    for (let i = 0; i < 10; i++) flight.update(1 / 60);
    assert.equal(cues.filter(([k]) => k === 'boost').length, boostCountBeforeBuffer + 1, 'buffered boost fires on first ready frame');

    // 4. Out-of-range snack passes negative detail (-1) while keeping cue name 'snack'.
    friends.forEach(f => f.group.position.set(25, 0, 15));
    flight.update(1 / 60);
    flight.shoot();
    assert.deepEqual(cues.at(-1), ['snack', -1]);

    // 5. Tapping snack while a candy cane is mid-flight queues it; if well before landing it emits refusal,
    //    and once the active cane lands inside the buffer window it fires the next throw automatically.
    const snackCountBeforeLock = cues.filter(([k]) => k === 'snack').length;
    const refuseSnackBefore = hud.refuseSnack;
    flight.shoot();
    assert.equal(hud.refuseSnack, refuseSnackBefore + 1);
    // Advance until 0.1s before the 0.42s lockout ends (~0.32s = 19 frames) and tap again -> buffered, fires on unlock!
    for (let i = 0; i < 19; i++) flight.update(1 / 60);
    flight.shoot();
    for (let i = 0; i < 12; i++) flight.update(1 / 60);
    assert.equal(cues.filter(([k]) => k === 'snack').length, snackCountBeforeLock + 1, 'buffered snack fires when lockout clears');

    // 6. Reduced motion returns lens cleanly to base FOV.
    reduced = true;
    flight.update(1 / 60);
    assert.equal(flight.camera.fov, PATROL_FEEL.sleighBaseFovDeg);
  } finally {
    flight.dispose();
    saveLog(original, SLEIGH_LOG);
  }
});

test('sleigh patrol keyboard steering uses newest-direction-wins without stalling on overlap', () => {
  const original = loadLog(SLEIGH_LOG);
  saveLog({trips: 0, shells: 0}, SLEIGH_LOG);
  const friends = [{f: {id: 'f-1', name: 'Santa'}, group: new Group()}];
  const scene = new Scene(), vehicle = new Group();
  const flight = createSleighPatrol({scene, vehicle, aspect: 1.5, residents: () => friends, onChange() {}});
  try {
    const startYaw = vehicle.rotation.y;
    flight.key('a', true);
    flight.update(0.1);
    const afterLeft = vehicle.rotation.y;
    assert.ok(afterLeft > startYaw, 'pressing A turns left (increases yaw)');
    // Press D while A is still held -> should turn right immediately, not stall!
    flight.key('d', true);
    flight.update(0.1);
    assert.ok(vehicle.rotation.y < afterLeft, 'newest key D wins over held A');
    // Release D while A is still held -> resumes turning left.
    const afterRight = vehicle.rotation.y;
    flight.key('d', false);
    flight.update(0.1);
    assert.ok(vehicle.rotation.y > afterRight, 'releasing D restores held A');
  } finally {
    flight.dispose();
    saveLog(original, SLEIGH_LOG);
  }
});

test('canvas fallback patrol also supports newest-direction-wins, boost buffer and refusal feedback', () => {
  const friends = [{f: {id: 'canvas-1', name: 'Bubbles'}, x: 0.9, y: 0.2}];
  const cues = [];
  let view;
  const patrol = createCanvasPatrol('aquarium', () => friends, v => { view = v; }, () => {}, (k, d) => cues.push([k, d]), () => {}, () => {});
  patrol.boost();
  assert.equal(cues.at(-1)[0], 'boost');
  patrol.boost();
  assert.equal(cues.at(-1)[0], 'refuse');
  assert.equal(view.refuseBoost, 1);

  // Advance to 0.1s before cooldown ends (cooldown is 6s -> advance 5.9s), queue boost, then finish cooldown.
  patrol.update(5.9);
  const boostsBefore = cues.filter(([k]) => k === 'boost').length;
  patrol.boost();
  patrol.update(0.12);
  assert.equal(cues.filter(([k]) => k === 'boost').length, boostsBefore + 1);
});

import {PATROL_FEEL} from './patrolTuning.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const expBlend = (dt, rate) => 1 - Math.exp(-Math.max(0, dt) * rate);

// Track opposite keys on one axis so the newest press wins instead of stalling at 0.
export function createAxisTracker(negativeKeys, positiveKeys) {
  const negSet = new Set(negativeKeys);
  const posSet = new Set(positiveKeys);
  const heldNeg = new Set();
  const heldPos = new Set();
  let lastDir = 0;

  return {
    press(key) {
      if (negSet.has(key)) {
        heldNeg.add(key);
        lastDir = -1;
        return true;
      }
      if (posSet.has(key)) {
        heldPos.add(key);
        lastDir = 1;
        return true;
      }
      return false;
    },
    release(key) {
      if (negSet.has(key)) {
        heldNeg.delete(key);
        if (!heldNeg.size && heldPos.size) lastDir = 1;
        else if (!heldNeg.size && !heldPos.size) lastDir = 0;
        return true;
      }
      if (posSet.has(key)) {
        heldPos.delete(key);
        if (!heldPos.size && heldNeg.size) lastDir = -1;
        else if (!heldPos.size && !heldNeg.size) lastDir = 0;
        return true;
      }
      return false;
    },
    clear() {
      heldNeg.clear();
      heldPos.clear();
      lastDir = 0;
    },
    value(newestWins = PATROL_FEEL.newestDirectionWins) {
      const hasNeg = heldNeg.size > 0;
      const hasPos = heldPos.size > 0;
      if (!hasNeg && !hasPos) return 0;
      if (hasNeg && !hasPos) return -1;
      if (hasPos && !hasNeg) return 1;
      return newestWins ? lastDir : 0;
    },
  };
}

const EPS = 1e-9;

// One-slot action buffer with expiry in seconds (works cleanly across frame rates).
export function createActionBuffer() {
  let expiresAt = -Infinity;

  return {
    queue(now, windowMs) {
      expiresAt = now + Math.max(0, windowMs) / 1000;
    },
    pending(now, enabled = PATROL_FEEL.actionBuffer) {
      return enabled && now <= expiresAt + EPS;
    },
    consume(now, enabled = PATROL_FEEL.actionBuffer) {
      if (!enabled || now > expiresAt + EPS) return false;
      expiresAt = -Infinity;
      return true;
    },
    clear() {
      expiresAt = -Infinity;
    },
  };
}

// Target-scoped coyote window so crossing the snack range boundary still counts.
export function createRangeGrace() {
  let targetKey = null;
  let until = -Infinity;

  return {
    update(now, key, inCoreRange, graceMs) {
      if (key !== targetKey) {
        targetKey = key;
        until = -Infinity;
      }
      if (inCoreRange) {
        until = now + Math.max(0, graceMs) / 1000;
      }
    },
    canReach(now, key, distance, coreLimit, extraMeters, enabled = PATROL_FEEL.rangeGrace) {
      if (distance < coreLimit) return true;
      return enabled && key === targetKey && now <= until + EPS && distance < coreLimit + extraMeters;
    },
    clear() {
      targetKey = null;
      until = -Infinity;
    },
  };
}

// Subtle suction toward the moving vehicle even before the Magnet upgrade is bought.
export function pickupPullRange({
  baseMeters,
  magnetMeters,
  hasMagnet,
  speed,
  enabled = PATROL_FEEL.basePickupPull,
  minSpeed = PATROL_FEEL.basePickupPullMinSpeed,
}) {
  if (hasMagnet) return magnetMeters;
  if (enabled && Math.abs(speed) > minSpeed) return baseMeters;
  return 0;
}

// Rate-limited check for quiet refusal feedback ("Never eat an input").
export function shouldEmitRefusal(
  now,
  lastRefusalAt,
  cooldownMs = PATROL_FEEL.refusalCooldownMs,
  enabled = PATROL_FEEL.refusalFeedback,
) {
  return enabled && now - lastRefusalAt >= Math.max(0, cooldownMs) / 1000 - EPS;
}

// Frame-rate-safe dynamic FOV widening on boost/high speed (0 change under reduced motion).
export function stepCameraLens({
  currentFov,
  baseFov,
  boostDelta,
  intensity,
  dt,
  reducedMotion = false,
  enabled = PATROL_FEEL.dynamicLens,
  blendRate = PATROL_FEEL.fovBlendRate,
}) {
  if (!enabled || reducedMotion) return baseFov;
  const target = baseFov + boostDelta * clamp(intensity, 0, 1);
  if (dt <= 0) return target;
  return currentFov + (target - currentFov) * expBlend(dt, blendRate);
}

// Frame-rate-safe horizontal look-ahead offset into steering turns.
export function stepTurnLookAhead({
  current,
  turn,
  speedFactor,
  maxMeters = PATROL_FEEL.turnLookAheadMeters,
  dt,
  reducedMotion = false,
  enabled = PATROL_FEEL.cameraLookAhead,
  blendRate = PATROL_FEEL.turnLookAheadBlendRate,
}) {
  if (!enabled || reducedMotion) return 0;
  const target = clamp(turn, -1, 1) * maxMeters * clamp(speedFactor, 0, 1);
  if (dt <= 0) return target;
  return current + (target - current) * expBlend(dt, blendRate);
}

// Shared gameplay-feel tuning for Submarine dive, Safari drive and Sleigh patrol.
// Every timing and distance value includes its unit, and every pattern has a switch
// so individual improvements can be compared or tuned without hunting magic numbers.
export const PATROL_FEEL = {
  // Pattern switches
  actionBuffer: true,
  rangeGrace: true,
  newestDirectionWins: true,
  refusalFeedback: true,
  basePickupPull: true,
  dynamicLens: true,
  cameraLookAhead: true,

  // 1. Action buffering & unified range grace ("coyote time")
  boostBufferMs: 180,
  snackBufferMs: 180,
  submarineRangeGraceMs: 350,
  submarineRangeGraceExtraMeters: 0.9,
  safariRangeGraceMs: 250,
  safariRangeGraceExtraMeters: 1.0,
  sleighRangeGraceMs: 600,
  sleighRangeGraceExtraMeters: 1.1,

  // 2. Quiet refusal feedback ("Never eat an input")
  refusalCooldownMs: 220,

  // 3. Base pickup pull ("Pickups that fly to you")
  // Active only while moving and kept below helper fetch radius (2.8 m+).
  basePickupPullMinSpeed: 0.25,
  submarineBasePullMeters: 2.45,
  safariBasePullMeters: 2.65,
  sleighBasePullMeters: 2.35,
  basePickupPullRate: 9.5,
  magnetPickupPullRate: 11.5,

  // 4. Camera lens ("Speed changes the lens") & turn look-ahead
  submarineBaseFovDeg: 58,
  safariBaseFovDeg: 65,
  sleighBaseFovDeg: 56,
  submarineBoostFovDeltaDeg: 8,
  safariBoostFovDeltaDeg: 8,
  sleighBoostFovDeltaDeg: 7,
  submarineBoostBackoffMeters: 0.72,
  fovBlendRate: 5.5,
  fovEpsilonDeg: 0.04,
  turnLookAheadMeters: 1.35,
  turnLookAheadBlendRate: 3.8,
};

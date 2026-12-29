import { ControlInputState, KiteStatus } from './types';

export interface WindState {
  baseSpeedMs: number;
  baseDirectionRad: number; // 0 = blowing toward -Z (North), +PI/2 = toward +X (East)
  speedMs: number;
  directionRad: number;
  dirX: number;
  dirZ: number;
  gustPhase: number;
  gustIntensity: number;
  label: 'Calm' | 'Steady' | 'Breezy' | 'Gusting';
}

export interface KitePhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  bankRad: number; // roll angle
  pitchRad: number; // nose pitch
  yawRad: number; // facing around Y
  stringLengthM: number;
  minStringLengthM: number;
  maxStringLengthM: number;
  tension: number; // 0..1 normalized
  redlineTimer: number; // time spent over 96% tension
  tugCooldown: number;
  tugImpulse: number;
  flutterPhase: number;
  status: KiteStatus;
  snapped: boolean;
  snapReason: string | null;
}

export const ANCHOR_POS = { x: 0, y: 1.55, z: 3.1 }; // Firki position on hero terrace

export function createInitialWind(): WindState {
  return {
    baseSpeedMs: 4.8, // ~17 km/h classic January Ahmedabad breeze
    baseDirectionRad: -0.22, // Blowing predominantly toward -Z (downrange across the rooftops)
    speedMs: 4.8,
    directionRad: -0.22,
    dirX: Math.sin(-0.22),
    dirZ: -Math.cos(-0.22),
    gustPhase: 0,
    gustIntensity: 0,
    label: 'Steady',
  };
}

export function createInitialKiteState(): KitePhysicsState {
  return {
    x: 0.4,
    y: 16.5,
    z: -24,
    vx: 0,
    vy: 0,
    vz: 0,
    bankRad: 0,
    pitchRad: 0.25,
    yawRad: 0,
    stringLengthM: 31,
    minStringLengthM: 12,
    maxStringLengthM: 115,
    tension: 0.26,
    redlineTimer: 0,
    tugCooldown: 0,
    tugImpulse: 0,
    flutterPhase: 0,
    status: 'Steady',
    snapped: false,
    snapReason: null,
  };
}

export function updateWind(wind: WindState, dt: number, elapsed: number): void {
  wind.gustPhase += dt * 0.45;
  // Gentle multi-harmonic Ahmedabad afternoon wind shift & gusts
  const gustWave = Math.sin(wind.gustPhase) * 0.6 + Math.sin(elapsed * 0.19 + 1.3) * 0.4;
  const dirDrift = Math.sin(elapsed * 0.085) * 0.38 + Math.sin(elapsed * 0.037 + 0.8) * 0.22;

  wind.gustIntensity = Math.max(0, gustWave);
  wind.speedMs = Math.max(2.6, Math.min(9.8, wind.baseSpeedMs + gustWave * 2.1 + 0.35));
  wind.directionRad = wind.baseDirectionRad + dirDrift;
  wind.dirX = Math.sin(wind.directionRad);
  wind.dirZ = -Math.cos(wind.directionRad);

  const kmh = wind.speedMs * 3.6;
  if (kmh < 12) wind.label = 'Calm';
  else if (kmh < 19) wind.label = 'Steady';
  else if (kmh < 25) wind.label = 'Breezy';
  else wind.label = 'Gusting';
}

export function stepKitePhysics(
  kite: KitePhysicsState,
  wind: WindState,
  input: ControlInputState,
  dt: number,
  tugJustPressed: boolean
): { firedTug: boolean; snappedNow: boolean } {
  let firedTug = false;
  let snappedNow = false;

  kite.flutterPhase += dt * (4.5 + wind.speedMs * 0.75 + kite.tension * 5.2);
  kite.tugCooldown = Math.max(0, kite.tugCooldown - dt);
  kite.tugImpulse = Math.max(0, kite.tugImpulse - dt * 3.2);

  if (kite.snapped) {
    // Cut / snapped kite tumbles & drifts freely with the wind
    kite.vx += (wind.dirX * wind.speedMs * 0.75 - kite.vx) * Math.min(1, dt * 1.1);
    kite.vz += (wind.dirZ * wind.speedMs * 0.75 - kite.vz) * Math.min(1, dt * 1.1);
    kite.vy += (-1.9 - kite.vy) * Math.min(1, dt * 1.5) + Math.sin(kite.flutterPhase * 1.2) * 0.14;
    kite.x += kite.vx * dt;
    kite.y = Math.max(2.5, kite.y + kite.vy * dt);
    kite.z += kite.vz * dt;
    kite.bankRad += dt * 2.1;
    kite.pitchRad = -0.35 + Math.sin(kite.flutterPhase * 0.8) * 0.4;
    kite.yawRad += dt * 1.4;
    kite.tension = 0;
    kite.status = 'Snapped';
    return { firedTug, snappedNow };
  }

  // Trigger sharp khech (tug) burst for rapid climb & cutting power
  if (tugJustPressed && kite.tugCooldown <= 0) {
    kite.tugImpulse = 1.0;
    kite.tugCooldown = 0.55;
    firedTug = true;
  }

  // String reel in / release out
  const reelRate = 12.5;
  if (input.reelIn && !input.releaseOut) {
    kite.stringLengthM = Math.max(kite.minStringLengthM, kite.stringLengthM - reelRate * dt);
  } else if (input.releaseOut && !input.reelIn) {
    kite.stringLengthM = Math.min(kite.maxStringLengthM, kite.stringLengthM + reelRate * 1.15 * dt);
  }

  // Displacement from anchor (firki)
  const dx = kite.x - ANCHOR_POS.x;
  const dy = kite.y - ANCHOR_POS.y;
  const dz = kite.z - ANCHOR_POS.z;
  const dist = Math.max(0.01, Math.hypot(dx, dy, dz));
  const rx = dx / dist;
  const ry = dy / dist;
  const rz = dz / dist;

  // Player aerodynamic control forces (lateral bank/sweep + pitch climb/dive)
  // Compute horizontal right axis perpendicular to line-of-sight
  const horizDist = Math.max(0.01, Math.hypot(dx, dz));
  const rightX = -dz / horizDist;
  const rightZ = dx / horizDist;

  const steerStrength = 14.5 + wind.speedMs * 1.35 + kite.tugImpulse * 8.5;
  let ax = 0;
  let ay = 0;
  let az = 0;

  // Steering force
  ax += rightX * input.moveX * steerStrength;
  az += rightZ * input.moveX * steerStrength;
  ay += input.moveY * (10.5 + wind.speedMs * 0.7);

  // Wind pressure pushing downwind + aerodynamic lift proportional to wind speed & line tension
  const windPush = wind.speedMs * (1.28 + (input.releaseOut ? 0.25 : 0));
  ax += wind.dirX * windPush;
  az += wind.dirZ * windPush;

  // Lift & natural soaring tendency (stronger when facing into wind or tugging/reeling)
  const tugLift = kite.tugImpulse * 16.0;
  const reelLift = input.reelIn ? 5.2 : 0;
  const naturalLift = wind.speedMs * 1.55 + Math.max(0, 1 - input.moveY * -0.45) * 2.2;
  const gravity = 7.4;
  ay += naturalLift + tugLift + reelLift - gravity;

  // Keep slight forward weathercocking jitter from turbulence
  ax += Math.sin(kite.flutterPhase * 0.65) * (0.55 + wind.gustIntensity * 1.2);
  ay += Math.cos(kite.flutterPhase * 0.9) * (0.45 + wind.gustIntensity * 0.95);

  // Integrate velocity with realistic air drag
  const drag = 2.05;
  kite.vx += ax * dt;
  kite.vy += ay * dt;
  kite.vz += az * dt;

  const damp = Math.exp(-drag * dt);
  kite.vx *= damp;
  kite.vy *= damp;
  kite.vz *= damp;

  // Advance position
  kite.x += kite.vx * dt;
  kite.y += kite.vy * dt;
  kite.z += kite.vz * dt;

  // Soft lateral sky corridor so the kite stays above the sunlit Ahmedabad skyline in front of the player
  const maxX = 48;
  if (kite.x > maxX) {
    kite.x = maxX;
    kite.vx *= -0.25;
  } else if (kite.x < -maxX) {
    kite.x = -maxX;
    kite.vx *= -0.25;
  }

  // Prevent kite from dipping below roof parapet clearance
  const minAlt = 5.0;
  if (kite.y < minAlt) {
    kite.y = minAlt;
    if (kite.vy < 0) kite.vy *= -0.2;
  }
  if (kite.y > 72) {
    kite.y = 72;
    if (kite.vy > 0) kite.vy *= 0.2;
  }

  // Enforce tether constraint (manjha holds the kite on a sphere of radius stringLengthM)
  const ndx = kite.x - ANCHOR_POS.x;
  const ndy = kite.y - ANCHOR_POS.y;
  const ndz = kite.z - ANCHOR_POS.z;
  const newDist = Math.max(0.01, Math.hypot(ndx, ndy, ndz));
  const stretch = newDist - kite.stringLengthM;

  if (newDist > kite.stringLengthM) {
    const nx = ndx / newDist;
    const ny = ndy / newDist;
    const nz = ndz / newDist;
    kite.x = ANCHOR_POS.x + nx * kite.stringLengthM;
    kite.y = ANCHOR_POS.y + ny * kite.stringLengthM;
    kite.z = ANCHOR_POS.z + nz * kite.stringLengthM;

    // Remove outward radial velocity component
    const vDotN = kite.vx * nx + kite.vy * ny + kite.vz * nz;
    if (vDotN > 0) {
      kite.vx -= vDotN * nx;
      kite.vy -= vDotN * ny;
      kite.vz -= vDotN * nz;
    }
  }

  // Keep kite generally forward downrange (-Z) if wind shifts strangely so terrace cam remains awesome
  if (kite.z > -6.5) {
    kite.z = -6.5;
    if (kite.vz > 0) kite.vz *= -0.3;
  }

  // Compute physical string tension (0..1)
  const windFactor = Math.min(0.45, wind.speedMs * 0.055);
  const stretchFactor = Math.max(0, Math.min(0.35, (stretch + 0.35) * 0.52));
  const maneuverFactor = Math.abs(input.moveX) * 0.14 + Math.abs(input.moveY) * 0.1;
  const reelFactor = input.reelIn ? 0.24 : input.releaseOut ? -0.14 : 0;
  const tugFactor = kite.tugImpulse * 0.36;
  const targetTension = Math.max(0.08, Math.min(1.0, 0.12 + windFactor + stretchFactor + maneuverFactor + reelFactor + tugFactor));
  kite.tension += (targetTension - kite.tension) * Math.min(1, dt * 6.0);

  // Over-tension snap check (only if player aggressively redlines string > 96% for > 2.4s)
  if (kite.tension > 0.96) {
    kite.redlineTimer += dt;
    if (kite.redlineTimer > 2.4) {
      kite.snapped = true;
      kite.snapReason = 'Your manjha snapped under extreme tension. Ease off the reel or tug in shorter bursts.';
      kite.status = 'Snapped';
      snappedNow = true;
    }
  } else {
    kite.redlineTimer = Math.max(0, kite.redlineTimer - dt * 1.6);
  }

  // Natural kite orientation: tilted into the wind & banking into lateral turns
  const targetBank = -input.moveX * 0.58 - kite.vx * 0.032 + Math.sin(kite.flutterPhase * 0.7) * 0.04;
  const targetPitch = 0.24 + input.moveY * 0.34 - (input.releaseOut ? 0.14 : 0) + kite.tugImpulse * 0.25 + (kite.vy * 0.025);
  const targetYaw = Math.atan2(rx, -rz) * -0.45 + input.moveX * 0.28 + Math.sin(wind.directionRad) * 0.22;

  const orientDamp = Math.min(1, dt * 6.5);
  kite.bankRad += (targetBank - kite.bankRad) * orientDamp;
  kite.pitchRad += (targetPitch - kite.pitchRad) * orientDamp;
  kite.yawRad += (targetYaw - kite.yawRad) * orientDamp;

  // Human-readable kite status
  if (kite.tension > 0.82) {
    kite.status = 'High Tension';
  } else if (kite.tugImpulse > 0.25) {
    kite.status = 'Pulling';
  } else if (input.reelIn) {
    kite.status = 'Reeling';
  } else if (input.releaseOut) {
    kite.status = 'Releasing';
  } else if (kite.y < 8.5) {
    kite.status = 'Low Lift';
  } else if (Math.abs(input.moveX) > 0.25) {
    kite.status = 'Banking';
  } else if (input.moveY > 0.25) {
    kite.status = 'Climbing';
  } else if (input.moveY < -0.25) {
    kite.status = 'Diving';
  } else {
    kite.status = 'Steady';
  }

  return { firedTug, snappedNow };
}

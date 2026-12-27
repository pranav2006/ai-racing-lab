
export type Vec = { x: number; y: number }

export type Track = {
  id: string
  name: string
  width: number
  points: Vec[]
  color: string
  description: string
}

export type Car = {
  x: number
  y: number
  heading: number

  // Vehicle dynamics (body coordinates)
  vx: number
  vy: number
  speed: number
  yawRate: number

  steer: number
  throttle: number
  brake: number

  offTrack: boolean
  progress: number
  lap: number
  lapTime: number
  bestLap: number
  lastLap: number
  lapStarted: boolean
  lapArmed: boolean
  crashed: boolean
}

export type Telemetry = {
  offset: number
  headingError: number
  curvature: number
  lookahead: Vec[]
  lateralAccel: number
  grip: number
  slipAngle: number
  gripUtilization: number
}

export type DriverInput = {
  steer: number
  throttle: number
  brake: number
}

export type TrackGeometry = {
  points: Vec[]
  cumulativeLengths: number[]
  totalLength: number
}

export type TrackPosition = {
  idx: number
  offset: number
  tangent: Vec
  normal: Vec
  distance: number
  s: number
  progress: number
  point: Vec
  totalLength: number
}

export type DriverObservation = {
  offset: number
  headingError: number
  speed: number
  lateralAccel: number
  slipAngle: number
  gripUtilization: number

  targetPoint: Vec
  targetHeading: number
  targetDistance: number
  targetCurvature: number
}

// --------------------------------------------------
// TRACK DEFINITIONS
// --------------------------------------------------

const ellipse = (
  rx: number,
  ry: number,
  n = 180,
  wobble = 0
): Vec[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    const r =
      1 +
      wobble * Math.sin(3 * a + 0.4) +
      wobble * 0.45 * Math.cos(5 * a)

    return {
      x: Math.cos(a) * rx * r,
      y: Math.sin(a) * ry * r
    }
  })

const technical = (): Vec[] => {
  const raw = [
    [0, -205], [95, -205], [165, -175], [205, -105],
    [185, -40], [125, 0], [190, 65], [185, 145],
    [120, 195], [35, 180], [-10, 120], [-80, 155],
    [-165, 150], [-210, 90], [-180, 20], [-110, -5],
    [-135, -95], [-90, -165]
  ]

  return raw.map(([x, y]) => ({ x, y }))
}

const monzaLike = (): Vec[] => {
  const raw = [
    [0, -220], [110, -220], [195, -205], [220, -150],
    [195, -95], [90, -75], [70, -25], [190, 0],
    [215, 65], [175, 120], [75, 115], [30, 70],
    [-35, 65], [-65, 125], [-150, 145], [-210, 100],
    [-200, 35], [-130, 0], [-165, -70], [-145, -155],
    [-65, -205]
  ]

  return raw.map(([x, y]) => ({ x, y }))
}

export const TRACKS: Track[] = [
  {
    id: 'club-oval',
    name: 'Club Oval',
    width: 78,
    points: ellipse(260, 170, 180, 0.025),
    color: '#a8b3c4',
    description: 'Wide, flowing corners · ideal for learning the controls'
  },
  {
    id: 'technical',
    name: 'Technical GP',
    width: 68,
    points: technical(),
    color: '#a8b3c4',
    description: 'Tight turns, direction changes and hairpins'
  },
  {
    id: 'temple',
    name: 'Temple GP',
    width: 72,
    points: monzaLike(),
    color: '#a8b3c4',
    description: 'Long straights linked by heavy braking zones'
  }
]

// --------------------------------------------------
// TRACK GEOMETRY
// --------------------------------------------------

export function sampleTrack(track: Track, count = 600): Vec[] {
  const p = track.points
  const n = p.length
  const out: Vec[] = []

  for (let i = 0; i < count; i++) {
    const t = (i / count) * n
    const j = Math.floor(t)
    const u = t - j

    const p0 = p[(j - 1 + n) % n]
    const p1 = p[j % n]
    const p2 = p[(j + 1) % n]
    const p3 = p[(j + 2) % n]

    const cat = (
      a: number,
      b: number,
      c: number,
      d: number
    ) =>
      0.5 * (
        2 * b +
        (-a + c) * u +
        (2 * a - 5 * b + 4 * c - d) * u * u +
        (-a + 3 * b - 3 * c + d) * u * u * u
      )

    out.push({
      x: cat(p0.x, p1.x, p2.x, p3.x),
      y: cat(p0.y, p1.y, p2.y, p3.y)
    })
  }

  return out
}


// --------------------------------------------------
// ARC-LENGTH TRACK GEOMETRY
// --------------------------------------------------

const geometryCache = new WeakMap<Vec[], TrackGeometry>()

export function buildTrackGeometry(
  points: Vec[]
): TrackGeometry {
  const cached = geometryCache.get(points)
  if (cached) return cached

  const cumulativeLengths = [0]
  let totalLength = 0

  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]

    const distance = Math.hypot(
      b.x - a.x,
      b.y - a.y
    )

    totalLength += distance
    cumulativeLengths.push(totalLength)
  }

  const geometry = {
    points,
    cumulativeLengths,
    totalLength
  }

  geometryCache.set(points, geometry)

  return geometry
}

// Get a point at a specified distance along the circuit.
// The circuit is closed, so distances wrap around.

export function pointAtDistance(
  geometry: TrackGeometry,
  distance: number
): Vec {
  const { points, cumulativeLengths, totalLength } = geometry

  const s = (
    (distance % totalLength) + totalLength
  ) % totalLength

  let low = 0
  let high = points.length - 1

  while (low < high) {
    const mid = Math.floor((low + high) / 2)

    if (cumulativeLengths[mid + 1] < s) {
      low = mid + 1
    } else {
      high = mid
    }
  }

  const i = low
  const a = points[i]
  const b = points[(i + 1) % points.length]

  const segmentLength =
    cumulativeLengths[i + 1] - cumulativeLengths[i]

  const t = segmentLength > 0
    ? (s - cumulativeLengths[i]) / segmentLength
    : 0

  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t
  }
}

// Signed curvature using three points on the track.

export function calculateCurvature(
  a: Vec,
  b: Vec,
  c: Vec
): number {
  const ab = Math.hypot(b.x - a.x, b.y - a.y)
  const bc = Math.hypot(c.x - b.x, c.y - b.y)
  const ca = Math.hypot(a.x - c.x, a.y - c.y)

  const cross =
    (b.x - a.x) * (c.y - a.y) -
    (b.y - a.y) * (c.x - a.x)

  const denominator = ab * bc * ca

  if (denominator < 1e-8) return 0

  return (2 * cross) / denominator
}

export function curvatureAtDistance(
  geometry: TrackGeometry,
  distance: number,
  window = 8
): number {
  const a = pointAtDistance(geometry, distance - window)
  const b = pointAtDistance(geometry, distance)
  const c = pointAtDistance(geometry, distance + window)

  return calculateCurvature(a, b, c)
}

// --------------------------------------------------
// RACING LINE GENERATION
// --------------------------------------------------

export function generateRacingLine(
  pts: Vec[],
  trackWidth: number,
  iterations = 100
): Vec[] {
  const n = pts.length

  if (n < 5) return pts.map(p => ({ ...p }))

  const offsets = new Array(n).fill(0)

  const tangents = pts.map((p, i) => {
    const prev = pts[(i - 1 + n) % n]
    const next = pts[(i + 1) % n]

    return norm(sub(next, prev))
  })

  const normals = tangents.map(t => ({
    x: -t.y,
    y: t.x
  }))

  const limit = trackWidth * 0.38

  for (let iteration = 0; iteration < iterations; iteration++) {
    const updated = offsets.slice()

    for (let i = 0; i < n; i++) {
      const prev = (i - 1 + n) % n
      const next = (i + 1) % n

      const current = {
        x: pts[i].x + normals[i].x * offsets[i],
        y: pts[i].y + normals[i].y * offsets[i]
      }

      const previous = {
        x: pts[prev].x + normals[prev].x * offsets[prev],
        y: pts[prev].y + normals[prev].y * offsets[prev]
      }

      const following = {
        x: pts[next].x + normals[next].x * offsets[next],
        y: pts[next].y + normals[next].y * offsets[next]
      }

      const midpoint = {
        x: (previous.x + following.x) / 2,
        y: (previous.y + following.y) / 2
      }

      const correction = dot(
        sub(midpoint, current),
        normals[i]
      )

      updated[i] = clamp(
        offsets[i] + correction * 0.12,
        -limit,
        limit
      )
    }

    // Smooth neighbouring offsets to avoid abrupt changes.
    for (let i = 0; i < n; i++) {
      const prev = (i - 1 + n) % n
      const next = (i + 1) % n

      offsets[i] =
        updated[i] * 0.5 +
        updated[prev] * 0.25 +
        updated[next] * 0.25
    }
  }

  return pts.map((p, i) => ({
    x: p.x + normals[i].x * offsets[i],
    y: p.y + normals[i].y * offsets[i]
  }))
}

const norm = (v: Vec): Vec => {
  const l = Math.hypot(v.x, v.y) || 1
  return { x: v.x / l, y: v.y / l }
}

const sub = (a: Vec, b: Vec): Vec => ({
  x: a.x - b.x,
  y: a.y - b.y
})

const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y

const wrap = (a: number) =>
  Math.atan2(Math.sin(a), Math.cos(a))

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v))


export function nearest(
  trackPts: Vec[],
  p: Vec
): TrackPosition {
  const geometry = buildTrackGeometry(trackPts)

  let bestDistance = Infinity
  let bestIndex = 0
  let bestT = 0
  let bestPoint: Vec = trackPts[0]
  let bestTangent: Vec = { x: 1, y: 0 }
  let bestOffset = 0

  for (let i = 0; i < trackPts.length; i++) {
    const a = trackPts[i]
    const b = trackPts[(i + 1) % trackPts.length]

    const dx = b.x - a.x
    const dy = b.y - a.y

    const lengthSquared = dx * dx + dy * dy

    const t = clamp(
      (
        (p.x - a.x) * dx +
        (p.y - a.y) * dy
      ) / (lengthSquared || 1),
      0,
      1
    )

    const projected = {
      x: a.x + t * dx,
      y: a.y + t * dy
    }

    const ex = p.x - projected.x
    const ey = p.y - projected.y

    const distance = Math.hypot(ex, ey)

    if (distance < bestDistance) {
      bestDistance = distance
      bestIndex = i
      bestT = t
      bestPoint = projected

      const length = Math.sqrt(lengthSquared) || 1

      bestTangent = {
        x: dx / length,
        y: dy / length
      }

      // Positive offset means left of track direction.
      bestOffset =
        bestTangent.x * ey -
        bestTangent.y * ex
    }
  }

  const segmentLength =
    geometry.cumulativeLengths[bestIndex + 1] -
    geometry.cumulativeLengths[bestIndex]

  const s =
    geometry.cumulativeLengths[bestIndex] +
    bestT * segmentLength

  const normal = {
    x: -bestTangent.y,
    y: bestTangent.x
  }

  return {
    idx: bestIndex,
    offset: bestOffset,
    tangent: bestTangent,
    normal,
    distance: bestDistance,
    s,
    progress: s / geometry.totalLength,
    point: bestPoint,
    totalLength: geometry.totalLength
  }
}


// --------------------------------------------------
// VEHICLE PARAMETERS
// --------------------------------------------------

export const VEHICLE = {
  mass: 820,              // kg
  wheelbase: 2.75,        // m
  frontAxle: 1.35,        // CG to front axle
  rearAxle: 1.40,         // CG to rear axle
  yawInertia: 1350,       // kg m²

  frontCornering: 78000,  // N/rad
  rearCornering: 82000,   // N/rad

  frontWeight: 0.52,
  gravity: 9.81,

  maxSteer: 0.48,         // radians
  maxDriveForce: 9500,    // N
  maxBrakeForce: 16000,   // N

  dragCoefficient: 0.42,
  rollingResistance: 120,

  friction: 1.35,
  maxSpeed: 92             // m/s
}

// --------------------------------------------------
// CAR INITIALIZATION
// --------------------------------------------------

export function makeCar(trackPts: Vec[]): Car {
  const p = trackPts[0]
  const q = trackPts[1]

  return {
    x: p.x,
    y: p.y,
    heading: Math.atan2(q.y - p.y, q.x - p.x),

    vx: 0,
    vy: 0,
    speed: 0,
    yawRate: 0,

    steer: 0,
    throttle: 0,
    brake: 0,

    offTrack: false,
    progress: 0,
    lap: 0,
    lapTime: 0,
    bestLap: 0,
    lastLap: 0,
    lapStarted: false,
    lapArmed: true,
    crashed: false
  }
}

// --------------------------------------------------
// OBSERVATION ENGINE
// --------------------------------------------------


export function observe(
  car: Car,
  track: Track,
  pts: Vec[]
): Telemetry {
  const position = nearest(pts, car)
  const geometry = buildTrackGeometry(pts)

  const headingError = wrap(
    car.heading -
    Math.atan2(
      position.tangent.y,
      position.tangent.x
    )
  )

  // Lookahead distances in track coordinate units.
  const lookaheadDistances = [
    10, 20, 35, 50, 70
  ]

  const lookahead = lookaheadDistances.map(
    d => pointAtDistance(
      geometry,
      position.s + d
    )
  )

  // Curvature at several future distances.
  const curvature = curvatureAtDistance(
    geometry,
    position.s + 10,
    8
  )

  const slipAngle = Math.atan2(
    car.vy,
    Math.max(car.vx, 0.1)
  )

  const lateralAccel = Math.abs(
    car.yawRate * car.speed
  )

  const maxLateral =
    VEHICLE.friction * VEHICLE.gravity

  return {
    offset: position.offset,
    headingError,
    curvature,
    lookahead,
    lateralAccel,
    grip: VEHICLE.friction,
    slipAngle,

    gripUtilization: clamp(
      lateralAccel / maxLateral,
      0,
      2
    )
  }
}

// --------------------------------------------------
// AI DRIVER OBSERVATIONS
// --------------------------------------------------

export function observeDriver(
  car: Car,
  track: Track,
  pts: Vec[],
  racingLine: Vec[]
): DriverObservation {
  const base = observe(car, track, pts)

  const position = nearest(racingLine, car)
  const geometry = buildTrackGeometry(racingLine)

  // Speed-dependent lookahead.
  const targetDistance = clamp(
    15 + car.speed * 0.35,
    15,
    55
  )

  const targetPoint = pointAtDistance(
    geometry,
    position.s + targetDistance
  )

  const targetHeading = Math.atan2(
    targetPoint.y - car.y,
    targetPoint.x - car.x
  )

  const targetCurvature = curvatureAtDistance(
    geometry,
    position.s + targetDistance,
    8
  )

  return {
    offset: base.offset,
    headingError: base.headingError,
    speed: car.speed,
    lateralAccel: base.lateralAccel,
    slipAngle: base.slipAngle,
    gripUtilization: base.gripUtilization,

    targetPoint,
    targetHeading,
    targetDistance,
    targetCurvature
  }
}

// --------------------------------------------------
// BASELINE AUTONOMOUS DRIVER
// Pure pursuit steering + curvature-based speed control
// --------------------------------------------------

export function getAIDriverInput(
  car: Car,
  observation: DriverObservation
): DriverInput {
  const dx = observation.targetPoint.x - car.x
  const dy = observation.targetPoint.y - car.y

  // Target position in the car's local coordinate frame.
  const cos = Math.cos(car.heading)
  const sin = Math.sin(car.heading)

  const lateral = -dx * sin + dy * cos
  const forward = dx * cos + dy * sin

  const lookaheadSquared = Math.max(
    forward * forward + lateral * lateral,
    1
  )

  // Pure pursuit: calculate the curvature needed to reach the target.
  const desiredCurvature =
    (2 * lateral) / lookaheadSquared

  const steeringAngle = Math.atan(
    VEHICLE.wheelbase * desiredCurvature
  )

  const steer = clamp(
    steeringAngle / VEHICLE.maxSteer,
    -1,
    1
  )

  // Reduce target speed as upcoming curvature increases.
  const curvature = Math.max(
    Math.abs(observation.targetCurvature),
    Math.abs(desiredCurvature),
    0.0005
  )

  const targetSpeed = clamp(
    Math.sqrt(
      (VEHICLE.friction * VEHICLE.gravity * 0.65) /
      curvature
    ),
    12,
    48
  )

  const speedError = targetSpeed - car.speed

  const throttle = clamp(speedError * 0.18, 0, 1)
  const brake = clamp(-speedError * 0.12, 0, 1)

  return {
    steer,
    throttle,
    brake
  }
}

// --------------------------------------------------
// DYNAMIC BICYCLE MODEL
// --------------------------------------------------

function integrateVehicle(
  car: Car,
  input: DriverInput,
  dt: number
) {
  const v = VEHICLE

  const steer = clamp(input.steer, -1, 1) * v.maxSteer
  const throttle = clamp(input.throttle, 0, 1)
  const brake = clamp(input.brake, 0, 1)

  const vx = Math.max(car.vx, 0)
  const vy = car.vy
  const r = car.yawRate

  // Static axle loads (load transfer is a future improvement)
  const frontLoad = v.mass * v.gravity * v.frontWeight
  const rearLoad = v.mass * v.gravity * (1 - v.frontWeight)

  // Front and rear tyre slip angles
  const alphaFront =
    Math.atan2(
      vy + v.frontAxle * r,
      Math.max(vx, 0.5)
    ) - steer

  const alphaRear =
    Math.atan2(
      vy - v.rearAxle * r,
      Math.max(vx, 0.5)
    )

  // Linear tyre forces with friction saturation
  const frontLimit = v.friction * frontLoad
  const rearLimit = v.friction * rearLoad

  const speedFactor = clamp(vx / 3, 0, 1)

  const frontForce = speedFactor * clamp(
    -v.frontCornering * alphaFront,
    -frontLimit,
    frontLimit
  )

  const rearForce = speedFactor * clamp(
    -v.rearCornering * alphaRear,
    -rearLimit,
    rearLimit
  )

  // Longitudinal forces
  const driveForce = throttle * v.maxDriveForce
  const brakeForce = brake * v.maxBrakeForce

  const drag = v.dragCoefficient * vx * vx
  const rolling = vx > 0.1 ? v.rollingResistance : 0

  const longitudinalForce =
    driveForce - brakeForce - drag - rolling

  // Vehicle equations of motion
  const ax =
    (
      longitudinalForce -
      frontForce * Math.sin(steer)
    ) / v.mass + vy * r

  const ay =
    (
      frontForce * Math.cos(steer) +
      rearForce
    ) / v.mass - vx * r

  const yawAcceleration =
    (
      v.frontAxle * frontForce * Math.cos(steer) -
      v.rearAxle * rearForce
    ) / v.yawInertia

  // Integrate body velocities and yaw
  car.vx = Math.max(0, Math.min(v.maxSpeed, vx + ax * dt))
  car.vy = vy + ay * dt
  car.yawRate += yawAcceleration * dt

  // Low-speed damping prevents numerical drift at rest
  if (car.vx < 0.5) {
    car.vy *= Math.exp(-4 * dt)
    car.yawRate *= Math.exp(-3 * dt)
  }

  car.speed = Math.hypot(car.vx, car.vy)

  // Convert body velocity into world coordinates
  const worldVx =
    car.vx * Math.cos(car.heading) -
    car.vy * Math.sin(car.heading)

  const worldVy =
    car.vx * Math.sin(car.heading) +
    car.vy * Math.cos(car.heading)

  car.x += worldVx * dt
  car.y += worldVy * dt

  car.heading = wrap(car.heading + car.yawRate * dt)

  car.steer = clamp(input.steer, -1, 1)
  car.throttle = throttle
  car.brake = brake
}

// --------------------------------------------------
// START / FINISH LINE DETECTION
// --------------------------------------------------

function crossedStartFinish(
  previous: Vec,
  current: Vec,
  trackPts: Vec[],
  trackWidth: number
): boolean {
  const start = trackPts[0]
  const before = trackPts[trackPts.length - 1]
  const after = trackPts[1]

  // Approximate the tangent at the start/finish line.
  const tangent = norm({
    x: after.x - before.x,
    y: after.y - before.y
  })

  // Signed distance from the start/finish plane.
  const previousSide = dot(
    sub(previous, start),
    tangent
  )

  const currentSide = dot(
    sub(current, start),
    tangent
  )

  // Only count a forward crossing.
  if (!(previousSide <= 0 && currentSide > 0)) {
    return false
  }

  // Find the intersection with the start/finish plane.
  const denominator = previousSide - currentSide

  if (Math.abs(denominator) < 1e-8) {
    return false
  }

  const t = previousSide / denominator

  const crossingPoint = {
    x: previous.x + (current.x - previous.x) * t,
    y: previous.y + (current.y - previous.y) * t
  }

  // Check that the crossing occurred within track width.
  const lateralDistance = Math.abs(
    dot(sub(crossingPoint, start), {
      x: -tangent.y,
      y: tangent.x
    })
  )

  return lateralDistance <= trackWidth / 2
}

// --------------------------------------------------
// SIMULATION STEP
// --------------------------------------------------

export function step(
  car: Car,
  track: Track,
  pts: Vec[],
  input: DriverInput,
  dt: number
): Car {
  const c = { ...car }

  // Preserve the previous position for start/finish detection.
  const previousPosition = {
    x: c.x,
    y: c.y
  }

  // Fixed maximum integration interval.
  const maxStep = 1 / 120
  const steps = Math.max(1, Math.ceil(dt / maxStep))
  const h = dt / steps

  for (let i = 0; i < steps; i++) {
    integrateVehicle(c, input, h)
  }

  const position = nearest(pts, c)

  // ------------------------------------------------
  // TRACK BOUNDARIES WITH HYSTERESIS
  // ------------------------------------------------

  const enterOffTrack = track.width / 2 - 3
  const exitOffTrack = track.width / 2 - 6

  const offTrackLimit = car.offTrack
    ? exitOffTrack
    : enterOffTrack

  c.offTrack = position.distance > offTrackLimit

  if (c.offTrack) {
    // Approximate speed loss on grass/gravel.
    c.vx *= Math.exp(-1.2 * dt)
    c.vy *= Math.exp(-1.2 * dt)
    c.speed = Math.hypot(c.vx, c.vy)
  }

  // ------------------------------------------------
  // TRACK PROGRESS
  // ------------------------------------------------

  c.progress = position.progress

  // ------------------------------------------------
  // LAP TIMING
  // ------------------------------------------------

  if (c.lapStarted) {
    c.lapTime += dt
  }

  // Rearm after travelling beyond halfway around the circuit.
  if (c.progress > 0.5) {
  c.lapArmed = true
}

  const crossedLine = crossedStartFinish(
    previousPosition,
    c,
    pts,
    track.width
  )

  if (crossedLine && c.lapArmed && (!c.lapStarted || c.speed > 5)) {
    c.lapArmed = false

    if (!c.lapStarted) {
      // First crossing: begin the first timed lap.
      c.lapStarted = true
      c.lap = 0
      c.lapTime = 0
    } else {
      // Subsequent crossing: complete the current lap.
      c.lastLap = c.lapTime
      c.lap += 1

      c.bestLap = c.bestLap === 0
        ? c.lastLap
        : Math.min(c.bestLap, c.lastLap)

      c.lapTime = 0
    }
  }

  // ------------------------------------------------
  // CRASH DETECTION
  // ------------------------------------------------

  c.crashed = position.distance > track.width / 2 + 25

  return c
}
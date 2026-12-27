
import {
  makeCar,
  sampleTrack,
  step as simulateStep,
  observe,
  buildTrackGeometry,
  VEHICLE,
  type Car,
  type Track,
  type Vec,
  type DriverInput
} from './sim'

// --------------------------------------------------
// ENVIRONMENT TYPES
// --------------------------------------------------

export type AIAction = {
  steer: number    // -1 to 1
  throttle: number // 0 to 1
  brake: number    // 0 to 1
}

export type AIObservation = {
  vector: number[]
  offset: number
  headingError: number
  speed: number
  curvature: number
  slipAngle: number
  gripUtilization: number
  lookahead: Vec[]
}

export type RewardBreakdown = {
  progress: number
  trackPosition: number
  heading: number
  stability: number
  controlSmoothness: number
  offTrack: number
  terminal: number
  total: number
}

export type EpisodeState = {
  track: Track
  points: Vec[]
  car: Car

  elapsedTime: number
  steps: number
  offTrackTime: number

  previousProgress: number
  previousSteer: number
  previousThrottle: number
  previousBrake: number

  totalReward: number
  done: boolean
  reason: string | null
}

export type EnvironmentStep = {
  observation: AIObservation
  reward: number
  breakdown: RewardBreakdown
  done: boolean
  reason: string | null
  episode: EpisodeState
}

// --------------------------------------------------
// ENVIRONMENT CONFIGURATION
// --------------------------------------------------

export const ENV_CONFIG = {
  maxEpisodeTime: 600,
  maxOffTrackTime: 2,

  progressReward: 0.1,
  offsetPenalty: 0.002,
  headingPenalty: 0.02,
  stabilityPenalty: 0.015,
  smoothnessPenalty: 0.01,

  offTrackPenalty: 0.25,
  crashPenalty: 100,
  offTrackTerminationPenalty: 20
}

// --------------------------------------------------
// ACTION VALIDATION
// --------------------------------------------------

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

export function sanitizeAction(action: AIAction): DriverInput {
  return {
    steer: clamp(action.steer, -1, 1),
    throttle: clamp(action.throttle, 0, 1),
    brake: clamp(action.brake, 0, 1)
  }
}

// --------------------------------------------------
// OBSERVATION GENERATION
// --------------------------------------------------

export function getAIObservation(
  episode: EpisodeState
): AIObservation {
  const { car, track, points } = episode

  const telemetry = observe(car, track, points)

  const halfWidth = Math.max(track.width / 2, 1)
  const lookaheadFeatures: number[] = []

  const cos = Math.cos(car.heading)
  const sin = Math.sin(car.heading)

  for (const point of telemetry.lookahead) {
    const dx = point.x - car.x
    const dy = point.y - car.y

    // Transform world coordinates into car coordinates.
    const forward = dx * cos + dy * sin
    const lateral = -dx * sin + dy * cos

    lookaheadFeatures.push(
      clamp(forward / 80, -2, 2),
      clamp(lateral / halfWidth, -3, 3)
    )
  }

  const vector = [
    clamp(telemetry.offset / halfWidth, -3, 3),
    telemetry.headingError / Math.PI,
    car.vx / VEHICLE.maxSpeed,
    car.vy / 30,
    car.yawRate / 2,
    telemetry.lateralAccel / (VEHICLE.friction * VEHICLE.gravity),
    telemetry.slipAngle / Math.PI,
    telemetry.gripUtilization / 2,
    car.steer,
    car.throttle,
    car.brake,
    ...lookaheadFeatures
  ]

  return {
    vector,
    offset: telemetry.offset,
    headingError: telemetry.headingError,
    speed: car.speed,
    curvature: telemetry.curvature,
    slipAngle: telemetry.slipAngle,
    gripUtilization: telemetry.gripUtilization,
    lookahead: telemetry.lookahead
  }
}

// --------------------------------------------------
// EPISODE RESET
// --------------------------------------------------

export function resetEpisode(track: Track): EpisodeState {
  const points = sampleTrack(track)

  if (points.length === 0) {
    throw new Error('Track must contain at least five points.')
  }

  const car = makeCar(points)

  return {
    track,
    points,
    car,

    elapsedTime: 0,
    steps: 0,
    offTrackTime: 0,

    previousProgress: car.progress,
    previousSteer: 0,
    previousThrottle: 0,
    previousBrake: 0,

    totalReward: 0,
    done: false,
    reason: null
  }
}

// --------------------------------------------------
// REWARD CALCULATION
// --------------------------------------------------

function calculateReward(
  episode: EpisodeState,
  nextCar: Car,
  action: DriverInput,
  dt: number,
  progressDistance: number
): RewardBreakdown {
  const { track } = episode

  const telemetry = observe(
    nextCar,
    track,
    episode.points
  )

  const progress =
    progressDistance * ENV_CONFIG.progressReward

  const trackPosition =
    -Math.abs(telemetry.offset) *
    ENV_CONFIG.offsetPenalty * dt

  const heading =
    -Math.abs(telemetry.headingError) *
    ENV_CONFIG.headingPenalty * dt

  const stability =
    -(
      Math.abs(nextCar.yawRate) +
      Math.abs(telemetry.slipAngle) * 2
    ) * ENV_CONFIG.stabilityPenalty * dt

  const controlSmoothness =
    -(
      Math.abs(action.steer - episode.previousSteer) +
      Math.abs(action.throttle - episode.previousThrottle) +
      Math.abs(action.brake - episode.previousBrake)
    ) * ENV_CONFIG.smoothnessPenalty

  const offTrack = nextCar.offTrack
    ? -ENV_CONFIG.offTrackPenalty * dt
    : 0

  let terminal = 0

  if (nextCar.crashed) {
    terminal = -ENV_CONFIG.crashPenalty
  } else if (
    episode.offTrackTime >= ENV_CONFIG.maxOffTrackTime
  ) {
    terminal = -ENV_CONFIG.offTrackTerminationPenalty
  }

  const total =
    progress +
    trackPosition +
    heading +
    stability +
    controlSmoothness +
    offTrack +
    terminal

  return {
    progress,
    trackPosition,
    heading,
    stability,
    controlSmoothness,
    offTrack,
    terminal,
    total
  }
}

// --------------------------------------------------
// ENVIRONMENT STEP
// --------------------------------------------------

function wrappedProgressDelta(
  previous: number,
  current: number
): number {
  let delta = current - previous

  if (delta > 0.5) delta -= 1
  if (delta < -0.5) delta += 1

  return delta
}

export function stepEnvironment(
  episode: EpisodeState,
  rawAction: AIAction,
  dt: number
): EnvironmentStep {
  if (episode.done) {
    throw new Error('Episode has ended. Call resetEpisode() first.')
  }

  const safeDt = clamp(dt, 1 / 240, 1 / 20)
  const action = sanitizeAction(rawAction)

  const nextCar = simulateStep(
    episode.car,
    episode.track,
    episode.points,
    action,
    safeDt
  )

  const geometry = buildTrackGeometry(episode.points)

  const progressDelta = wrappedProgressDelta(
    episode.previousProgress,
    nextCar.progress
  )

  const progressDistance =
    progressDelta * geometry.totalLength

  const offTrackTime = nextCar.offTrack
    ? episode.offTrackTime + safeDt
    : 0

  const nextEpisode: EpisodeState = {
    ...episode,
    car: nextCar,

    elapsedTime: episode.elapsedTime + safeDt,
    steps: episode.steps + 1,
    offTrackTime,

    previousProgress: nextCar.progress,
    previousSteer: action.steer,
    previousThrottle: action.throttle,
    previousBrake: action.brake,

    done: false,
    reason: null
  }

  let reason: string | null = null

  if (nextCar.crashed) {
    reason = 'crashed'
  } else if (
    offTrackTime >= ENV_CONFIG.maxOffTrackTime
  ) {
    reason = 'off_track'
  } else if (
    nextEpisode.elapsedTime >= ENV_CONFIG.maxEpisodeTime
  ) {
    reason = 'time_limit'
  }

  nextEpisode.done = reason !== null
  nextEpisode.reason = reason

  const breakdown = calculateReward(
    nextEpisode,
    nextCar,
    action,
    safeDt,
    progressDistance
  )

  nextEpisode.totalReward = episode.totalReward + breakdown.total

  nextEpisode.previousSteer = action.steer
  nextEpisode.previousThrottle = action.throttle
  nextEpisode.previousBrake = action.brake

  const observation = getAIObservation(nextEpisode)

  return {
    observation,
    reward: breakdown.total,
    breakdown,
    done: nextEpisode.done,
    reason,
    episode: nextEpisode
  }
}

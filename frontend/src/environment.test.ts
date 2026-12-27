
import { TRACKS } from './sim'
import {
  resetEpisode,
  stepEnvironment
} from './environment'

const track = TRACKS[0]
let episode = resetEpisode(track)

console.log('Initial observation:', {
  features: episode.car,
  progress: episode.car.progress
})

for (let i = 0; i < 600; i++) {
  const result = stepEnvironment(
    episode,
    {
      steer: 0,
      throttle: 1,
      brake: 0
    },
    1 / 60
  )

  episode = result.episode

  if (i % 60 === 0) {
    console.log({
      second: i / 60,
      speed: episode.car.speed.toFixed(2),
      progress: episode.car.progress.toFixed(4),
      reward: result.reward.toFixed(4),
      totalReward: episode.totalReward.toFixed(2),
      offset: result.observation.offset.toFixed(2),
      done: result.done,
      reason: result.reason
    })
  }

  if (result.done) {
    console.log('Episode ended:', result.reason)
    break
  }
}

// Render once off the game thread so the first drop stays responsive.
import { perform, rate } from './piano.js'
const channels = perform()
self.postMessage(
  { channels, rate },
  channels.map((pcm) => pcm.buffer),
)

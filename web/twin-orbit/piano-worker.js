import { perform, rate } from './piano.js?race=1'
self.onmessage = ({ data: track }) => {
  const channels = perform(track)
  self.postMessage({ channels, rate }, channels.map(pcm => pcm.buffer))
}

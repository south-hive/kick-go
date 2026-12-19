let module, api
export default async function init({ module_or_path } = {}) {
  if (module_or_path) {
    module = await WebAssembly.compile(module_or_path)
    api = new WebAssembly.Instance(module).exports
    return
  }
  const response = await fetch(new URL('./engine_bg.wasm?burst=1', import.meta.url))
  if (!response.ok) throw Error('WASM HTTP ' + response.status)
  module = await WebAssembly.compile(await response.arrayBuffer())
  api = new WebAssembly.Instance(module).exports
}
function snapshot(wasm, ptr) {
  const stride = new Uint32Array(wasm.memory.buffer, ptr, 6)[5]
  return new Uint32Array(wasm.memory.buffer, ptr, 6 + 2 * stride).slice()
}
export class Orbit {
  constructor(seed, flags, demo) {
    this.api = new WebAssembly.Instance(module).exports
    this.api.start(seed, flags, +demo)
  }
  state() {
    return snapshot(this.api, this.api.state())
  }
  preview(seat, inputs) {
    const wasm = this.api
    if (!wasm.preview) return null // Older cached engine
    const keys = inputs.subarray(0, 96)
    new Uint8Array(wasm.memory.buffer, wasm.preview_inputs(), keys.length).set(keys)
    return snapshot(wasm, wasm.preview(seat, keys.length))
  }
  step(a, b, auto) {
    return this.api.step(a, b, +auto)
  }
  free() {
    this.api = null
  }
}
export const shape = (k, r) => api.shape(k, r),
  echo = (h) => api.echo(h),
  points = (n, t) => api.points(n, +t),
  index = (x, y) => api.index(x, y),
  burst_points = (n) => api.burst_points(n),
  echo10 = (h) => api.echo10(h),
  index10 = (x, y) => api.index10(x, y)

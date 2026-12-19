let module, api
export default async function init({ module_or_path } = {}) {
  if (module_or_path) {
    module = await WebAssembly.compile(module_or_path)
    api = new WebAssembly.Instance(module).exports
    return
  }
  const response = await fetch(new URL('./engine_bg.wasm', import.meta.url))
  if (!response.ok) throw Error('WASM HTTP ' + response.status)
  module = await WebAssembly.compile(await response.arrayBuffer())
  api = new WebAssembly.Instance(module).exports
}
export class Orbit {
  constructor(seed, flags, demo) {
    this.api = new WebAssembly.Instance(module).exports
    this.api.start(seed, flags, +demo)
  }
  state() {
    return new Uint32Array(this.api.memory.buffer, this.api.state(), 150).slice()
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
  index = (x, y) => api.index(x, y)

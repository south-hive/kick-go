// Long replay checks are opt-in and use the engine in development/twin-orbit/dist.
export default {
  testMatch: 'compare.spec.mjs',
  outputDir: '../target/comparison',
  workers: 1,
  timeout: 600000,
}

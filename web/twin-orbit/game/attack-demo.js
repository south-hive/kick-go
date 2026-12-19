// Ordinary player inputs from the seed 87 burst fixture, one command every
// other tick. Seat 2 stops at four ready rows. Seat 1 builds seven.
const moves = [
  1, 1, 1, 1, 16, 2, 16, 1, 1, 16, 2, 2, 2, 2, 16, 2, 2, 2, 2, 16,
  1, 16, 4, 2, 2, 16, 1, 16, 2, 2, 2, 16, 4, 1, 1, 1, 1, 16, 4, 2,
  16, 4, 2, 2, 2, 2, 2, 16, 1, 1, 16, 1, 1, 1, 16, 4, 16, 4, 1, 1,
  16, 2, 2, 2, 2, 16, 1, 16, 4, 2, 2, 16, 4, 1, 1, 1, 16, 2, 16, 4,
  4, 2, 2, 2, 2, 16, 4, 2, 2, 2, 2, 2, 16, 4, 1, 1, 16,
]

export function attackDemo(counter = true) {
  const inputs = moves.flatMap((key, i) => [i < 57 ? key | (key << 8) : key, 0])
  // Let both players see the banked rows, release, then lock after arrival.
  inputs.push(...Array(21).fill(0), counter ? 32 << 8 : 32,
    ...Array(43).fill(0), counter ? 32 : 0, ...Array(82).fill(0),
    16 << 8, ...Array(54).fill(0))
  return { version: 4, seed: 87, flags: 281 | (60 << 16), inputs, showcase: true, counter }
}

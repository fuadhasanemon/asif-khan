/** Forty-seven seats in three rows, as a parliament is drawn: unit radius, from the far left to the far right. */
export const SEATS = [
  [0.72, 13],
  [0.86, 16],
  [1, 18],
]
  .flatMap(([r, n]) =>
    Array.from({ length: n! }, (_, i) => {
      const angle = Math.PI * (1 - i / (n! - 1))
      return { x: r! * Math.cos(angle), y: -r! * Math.sin(angle), angle }
    }),
  )
  .sort((a, b) => b.angle - a.angle)

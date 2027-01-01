export const COURSE_LENGTH = 384
export const LANE_WIDTH = 3.58
export const BENDS = [
  { start: 40, end: 155, direction: 'right' },
  { start: 220, end: 335, direction: 'left' },
] as const

export const wrap = (value: number, period: number) => ((value % period) + period) % period
const clamp01 = (value: number) => Math.max(0, Math.min(1, value))

export function courseAt(distance: number) {
  const position = wrap(distance, COURSE_LENGTH)
  const right = clamp01((position - BENDS[0].start) / (BENDS[0].end - BENDS[0].start))
  const left = clamp01((position - BENDS[1].start) / (BENDS[1].end - BENDS[1].start))
  const x = 47 * (Math.cos(left * Math.PI) - Math.cos(right * Math.PI)) / 2
  const slope = (47 * Math.PI / 230) * (Math.sin(right * Math.PI) - Math.sin(left * Math.PI))
  return { x, slope, yaw: -Math.atan(slope) }
}

export function coursePoint(distance: number, offset: number) {
  const { x, yaw } = courseAt(distance)
  return { x: x + Math.cos(yaw) * offset, z: -distance - Math.sin(yaw) * offset, yaw }
}

export function upcomingBend(distance: number) {
  const position = wrap(distance, COURSE_LENGTH)
  for (const bend of BENDS) {
    if (position < bend.end) return {
      direction: bend.direction,
      distance: Math.max(0, bend.start - position),
      inside: position >= bend.start,
    }
  }
  return { direction: BENDS[0].direction, distance: COURSE_LENGTH - position + BENDS[0].start, inside: false }
}


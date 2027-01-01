import { LANE_WIDTH, courseAt } from './course'

export const INITIAL_SPEED = 54
export const MAX_SPEED = 96
export type Lane = -1 | 0 | 1
export type LaneStep = -1 | 1
export type LanePhase = 'idle' | 'moving' | 'waitingAhead' | 'waitingBehind'
const MERGE_TIME = .9
const MERGE_CLEARANCE = 6.4
export const OVERTAKE_PREVIEW_TIME = 1.6
const ASSIST_COOLDOWN = 4

export const VEHICLES = [
  { lane: -1, start: 42, cruise: 60, color: '#7791a5' },
  { lane: 1, start: 31, cruise: 42, color: '#7888a0' },
  { lane: 0, start: 35, cruise: 37, color: '#576c83' },
  { lane: 0, start: 76, cruise: 63, color: '#566583' },
  { lane: -1, start: 67, cruise: 44, color: '#536970' },
  { lane: 1, start: 88, cruise: 55, color: '#a49883' },
  { lane: -1, start: -51, cruise: 69, color: '#617694' },
  { lane: -3, start: 29, cruise: -49, color: '#777b88' },
  { lane: -4, start: 105, cruise: -58, color: '#657e97' },
  { lane: -3, start: 185, cruise: -49, color: '#656e77' },
]

type Vehicle = {
  s: number
  lane: number
  offset: number
  speed: number
  cooldown: number
}

export type DriveSnapshot = {
  distance: number
  speed: number
  lane: Lane
  lanePhase: LanePhase
  nextLane: Lane | null
  assist: AssistStatus
}

export type AssistStatus =
  | { kind: 'clear' | 'following' }
  | { kind: 'preview' | 'overtaking'; lane: Lane }

type Merge = { from: Lane; to: Lane; elapsed: number; automatic: boolean }

export type Simulation = {
  hero: Vehicle
  traffic: Vehicle[]
  merge: Merge | null
  lanePhase: LanePhase
  nextLane: Lane | null
  assist: AssistStatus
  assistCooldown: number
  autoPreviewTime: number
}
const createVehicle = (s: number, lane: number, speed: number): Vehicle => ({
  s, lane, offset: lane * LANE_WIDTH, speed, cooldown: 0,
})
export const createSimulation = (): Simulation => ({
  hero: createVehicle(0, 0, INITIAL_SPEED),
  traffic: VEHICLES.map(car => createVehicle(car.start, car.lane, car.cruise)),
  merge: null,
  lanePhase: 'idle',
  nextLane: null,
  assist: { kind: 'clear' },
  assistCooldown: 0,
  autoPreviewTime: 0,
})

function occupies(car: Vehicle, lane: number) {
  return car.lane === lane || Math.abs(car.offset - lane * LANE_WIDTH) < LANE_WIDTH * .72
}

function laneClear(car: Vehicle, lane: number, others: readonly Vehicle[]) {
  return others.every(other => {
    if (other === car || !occupies(other, lane)) return true
    const gap = other.s - car.s
    const closingSpeed = (gap > 0 ? car.speed - other.speed : other.speed - car.speed) / 3.6
    return Math.abs(gap) > 9 + Math.max(0, closingSpeed) * 1.6
  })
}

function mergeBlocker(hero: Vehicle, lane: Lane, traffic: readonly Vehicle[], horizon = MERGE_TIME) {
  return traffic.find(other => {
    if (!occupies(other, lane)) return false
    const gap = other.s - hero.s
    const endGap = gap + (other.speed - hero.speed) * horizon / 3.6
    return gap * endGap <= 0 || Math.min(Math.abs(gap), Math.abs(endGap)) < MERGE_CLEARANCE
  })
}

function planMerge(sim: Simulation, requested: Lane | null, automatic = false) {
  const hero = sim.hero
  const assigned = hero.lane as Lane
  if (sim.merge || requested === null || requested === assigned) {
    sim.lanePhase = sim.merge ? 'moving' : 'idle'
    sim.nextLane = sim.merge?.to ?? null
    return undefined
  }

  const next = (assigned + Math.sign(requested - assigned)) as Lane
  sim.nextLane = next
  const blocker = mergeBlocker(hero, next, sim.traffic)
  if (blocker) {
    sim.lanePhase = blocker.s >= hero.s ? 'waitingAhead' : 'waitingBehind'
    return blocker
  }

  sim.merge = { from: assigned, to: next, elapsed: 0, automatic }
  sim.lanePhase = 'moving'
  hero.lane = next
  return undefined
}

function moveAcrossLane(sim: Simulation, dt: number) {
  const merge = sim.merge
  if (!merge) return
  merge.elapsed = Math.min(MERGE_TIME, merge.elapsed + dt)
  const t = merge.elapsed / MERGE_TIME
  const smooth = t * t * (3 - 2 * t)
  sim.hero.offset = LANE_WIDTH * (merge.from + (merge.to - merge.from) * smooth)
  if (t === 1) sim.merge = null
}

function leader(car: Vehicle, cars: readonly Vehicle[]) {
  let nearest: Vehicle | undefined
  for (const other of cars) {
    if (other !== car && other.s > car.s && (occupies(other, car.lane) || occupies(car, other.lane))) {
      if (!nearest || other.s < nearest.s) nearest = other
    }
  }
  return nearest
}

function updateVehicle(car: Vehicle, target: number, dt: number, lateral = true) {
  const acceleration = target >= car.speed ? 10 : 22
  car.speed += Math.sign(target - car.speed) * Math.min(Math.abs(target - car.speed), acceleration * dt)
  if (lateral) car.offset += (car.lane * LANE_WIDTH - car.offset) * (1 - Math.exp(-2.6 * dt))
  car.s += (car.speed / 3.6) * dt / Math.hypot(1, courseAt(car.s).slope)
}

function followSpeed(car: Vehicle, target: number, ahead?: Vehicle) {
  if (!ahead) return target
  const gap = ahead.s - car.s
  const minimum = 5.6 + Math.abs(car.speed) * .12
  const safeSpeed = Math.min(target, Math.max(0, ahead.speed + (gap - minimum) * 1.9))
  return gap <= 6.3 ? 0 : safeSpeed
}

function decideAssist(sim: Simulation, target: number, dt: number, manual: Lane | null, auto: boolean) {
  sim.assistCooldown = Math.max(0, sim.assistCooldown - dt)
  const previous = sim.assist
  sim.assist = { kind: 'clear' }

  if (manual !== null) sim.assistCooldown = ASSIST_COOLDOWN
  if (sim.merge?.automatic) {
    sim.assist = { kind: 'overtaking', lane: sim.merge.to }
  }

  if (manual !== null || sim.merge || sim.assistCooldown > 0) {
    sim.autoPreviewTime = 0
    return null
  }

  const { hero, traffic } = sim
  const ahead = leader(hero, traffic)
  // Use the requested cruise speed so the suggestion remains useful after the car slows.
  if (!ahead || ahead.s - hero.s > 32 || target - ahead.speed < 7 || hero.speed < 7) {
    sim.autoPreviewTime = 0
    return null
  }

  const candidates: { lane: Lane; room: number }[] = []
  for (const direction of [-1, 1]) {
    const lane = hero.lane + direction
    if (lane < -1 || lane > 1 || mergeBlocker(hero, lane as Lane, traffic, MERGE_TIME + .45)) continue
    const next = traffic.reduce<Vehicle | undefined>((nearest, other) =>
      other.s > hero.s && occupies(other, lane) && (!nearest || other.s < nearest.s) ? other : nearest, undefined)
    const room = next ? next.s - hero.s + Math.min(0, (next.speed - target) * .8) : 100
    if (room >= ahead.s - hero.s + 8) candidates.push({ lane: lane as Lane, room })
  }
  const retained = previous.kind === 'preview' && candidates.find(candidate => candidate.lane === previous.lane)
  const best = retained || candidates.sort((a, b) => b.room - a.room)[0]
  if (!best) {
    sim.autoPreviewTime = 0
    sim.assist = { kind: 'following' }
    return null
  }

  sim.assist = { kind: 'preview', lane: best.lane }
  sim.autoPreviewTime = auto && retained ? sim.autoPreviewTime + dt : 0
  if (sim.autoPreviewTime < OVERTAKE_PREVIEW_TIME) return null

  sim.autoPreviewTime = 0
  sim.assistCooldown = ASSIST_COOLDOWN
  sim.assist = { kind: 'overtaking', lane: best.lane }
  return best.lane
}

export function advance(sim: Simulation, target: number, dt: number, requestedLane: Lane | null = null, auto = false) {
  const { hero, traffic } = sim
  const assistLane = decideAssist(sim, target, dt, requestedLane, auto)
  const blocker = planMerge(sim, requestedLane ?? assistLane, assistLane !== null)
  const eastbound = [hero, ...traffic.filter(car => car.speed >= 0)]
  for (let index = 0; index < traffic.length; index++) {
    const car = traffic[index]
    const profile = VEHICLES[index]
    if (profile.cruise < 0) {
      updateVehicle(car, profile.cruise, dt)
      if (car.s < hero.s - 44) car.s += 232
      continue
    }

    if (car.s < hero.s - 55 || car.s > hero.s + 228) {
      // Recycle only beyond the visible ends of the route and leave a gap at the merge.
      const behind = car.speed > hero.speed
      car.s = hero.s + (behind ? -71 : 203) + index * 4 * (behind ? -1 : 1)
      car.lane = profile.lane
      car.offset = profile.lane * LANE_WIDTH
      const blocked = eastbound.filter(other => other !== car && occupies(other, car.lane))
      while (blocked.some(other => Math.abs(other.s - car.s) < 13)) car.s += behind ? -16 : 16
      car.cooldown = 2
    }

    car.cooldown = Math.max(0, car.cooldown - dt)
    const ahead = leader(car, eastbound)
    const closingIn = ahead && ahead.s - car.s < 26 && ahead.speed < profile.cruise - 7
    if (closingIn && car.cooldown === 0 && Math.abs(car.offset - car.lane * LANE_WIDTH) < .3) {
      const next = [car.lane - 1, car.lane + 1].find(lane => lane >= -1 && lane <= 1 && laneClear(car, lane, eastbound))
      if (next !== undefined) {
        car.lane = next
        car.cooldown = 3.5
      }
    }

    // A car approaching from behind can ease off to leave room for the requested merge.
    const cruise = car === blocker && sim.lanePhase === 'waitingBehind'
      ? Math.min(profile.cruise, Math.max(0, hero.speed - 9))
      : profile.cruise
    updateVehicle(car, followSpeed(car, cruise, leader(car, eastbound)), dt)
  }
  const mergeSpeed = blocker && sim.lanePhase === 'waitingAhead'
    ? Math.min(target, Math.max(0, blocker.speed - 9))
    : target
  updateVehicle(hero, followSpeed(hero, mergeSpeed, leader(hero, eastbound)), dt, false)
  moveAcrossLane(sim, dt)
}

export const readDrive = (sim: Simulation): DriveSnapshot => ({
  distance: sim.hero.s,
  speed: Math.round(sim.hero.speed),
  lane: sim.merge?.from ?? sim.hero.lane as Lane,
  lanePhase: sim.lanePhase,
  nextLane: sim.nextLane,
  assist: sim.assist,
})

import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false },
})
after(() => vite.close())
const { advance, createSimulation, readDrive } = await vite.ssrLoadModule('/src/simulation.ts')

function drive(simulation, lane, frames) {
  for (let frame = 0; frame < frames; frame++) {
    advance(simulation, 54, 1 / 60, lane)
  }
  return readDrive(simulation)
}

test('a new destination during a merge completes both lane changes', () => {
  const sim = createSimulation()
  sim.traffic = []
  assert.equal(drive(sim, -1, 75).lane, -1)
  assert.equal(drive(sim, 0, 17).lanePhase, 'moving')
  assert.equal(drive(sim, 1, 180).lane, 1)
  assert.equal(drive(sim, -1, 240).lane, -1)
  assert.equal(drive(sim, 0, 140).lane, 0)
})

test('a blocked request waits for a gap and completes without another press', () => {
  const sim = createSimulation()
  sim.traffic[0].s = -0.5
  sim.traffic[0].speed = 54
  const waiting = drive(sim, -1, 1)
  assert.equal(waiting.lane, 0)
  assert.equal(waiting.lanePhase, 'waitingBehind')
  assert.equal(drive(sim, -1, 540).lane, -1)
})

test('canceling a blocked request leaves the car in its current lane', () => {
  const sim = createSimulation()
  sim.traffic[0].s = 0.5
  sim.traffic[0].speed = 54
  assert.equal(drive(sim, -1, 1).lanePhase, 'waitingAhead')
  assert.equal(drive(sim, null, 240).lane, 0)
})

test('both lanes are reachable from the middle of the route', () => {
  const sim = createSimulation()
  while (sim.hero.s < 300) drive(sim, null, 1)
  assert.equal(drive(structuredClone(sim), -1, 150).lane, -1)
  assert.equal(drive(structuredClone(sim), 1, 150).lane, 1)
})

function assistFixture() {
  const sim = createSimulation()
  const fastCar = sim.traffic[0]
  fastCar.s = 65
  const slowCar = sim.traffic[2]
  slowCar.s = 17
  slowCar.cooldown = 20
  sim.traffic = sim.traffic.slice(0, 3)
  return sim
}

function tickAssist(sim, frames, auto = true, manual = null) {
  for (let i = 0; i < frames; i++) advance(sim, 54, 1 / 60, manual, auto)
  return readDrive(sim)
}

test('advisory mode recommends a pass while keeping the driver in the lane', () => {
  const sim = assistFixture()
  assert.deepEqual(tickAssist(sim, 1, false).assist, { kind: 'preview', lane: -1 })
  assert.equal(tickAssist(sim, 240, false).lane, 0)
  assert.equal(sim.merge, null)
})

test('automatic mode previews first, then completes an adjacent merge', () => {
  const sim = assistFixture()
  assert.equal(tickAssist(sim, 75).assist.kind, 'preview')
  assert.equal(sim.merge, null)
  assert.equal(tickAssist(sim, 38).assist.kind, 'overtaking')
  assert.equal(tickAssist(sim, 80).lane, -1)
})

test('manual input takes priority over a pending automatic pass', () => {
  const sim = assistFixture()
  assert.equal(tickAssist(sim, 75).assist.kind, 'preview')
  assert.equal(tickAssist(sim, 180, true, 1).lane, 1)
  assert.equal(sim.assist.kind, 'clear')
})

test('switching auto off during the preview keeps the suggestion advisory', () => {
  const sim = assistFixture()
  assert.equal(tickAssist(sim, 75).assist.kind, 'preview')
  assert.equal(tickAssist(sim, 180, false).lane, 0)
  assert.equal(sim.merge, null)
})

test('a newly occupied gap withdraws the suggestion and the driver follows traffic', () => {
  const sim = assistFixture()
  assert.equal(tickAssist(sim, 75).assist.kind, 'preview')
  sim.traffic[0].s = sim.hero.s - 1
  sim.traffic[1].s = sim.hero.s + 2
  const before = sim.hero.speed
  const snapshot = tickAssist(sim, 1)
  assert.equal(snapshot.assist.kind, 'following')
  assert.equal(sim.merge, null)
  assert.ok(sim.hero.speed < before)
})

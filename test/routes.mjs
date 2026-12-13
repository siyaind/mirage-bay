// Run with node test/routes.mjs. Only texture drawing and input devices are
// stubbed. Build the actual world colliders, including each venue's rotation.
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { kit } from '../src/kit.js'
import { plaza, sites, local } from '../src/plaza.js'
import { casino } from '../src/casino.js'
import { derby } from '../src/derby.js'
import { marina } from '../src/marina.js'
import { horizon } from '../src/horizon.js'
import { controller } from '../src/walk.js'

const noop = () => {}
const gradient = () => ({ addColorStop: noop })
const canvas = () => ({
  getContext: () => new Proxy({
    createLinearGradient: gradient, createRadialGradient: gradient,
    measureText: () => ({ width: 100, actualBoundingBoxAscent: 80, actualBoundingBoxDescent: 20 })
  }, { get: (ctx, key) => ctx[key] ?? noop })
})
globalThis.window = new EventTarget()
globalThis.document = Object.assign(new EventTarget(), { createElement: canvas })
globalThis.Path2D = class {}

const p = new T.Vector3()
let arrivals = 0
const game = {
  position: p, camera: new T.PerspectiveCamera(), scene: new T.Scene(),
  solids: [], ticks: [], arrive: () => arrivals++
}
const plazaKit=kit(game)
plaza(plazaKit)
const plazaSolids=[...game.solids]
test('Derby lanes and infield stay clear of plaza props, planters and palm fronds',()=>{
  // Distance to the centre segment of the stadium in track space, including
  // the two semicircular ends. The outer strip finishes at 11.86 metres.
  const distance=(x,z)=>{
     const [u,v]=local(x,z,'derby')
     return Math.hypot(Math.max(0,Math.abs(u)-12.65),v+21)
  }
  for(const shape of plazaSolids){
     const radius=shape.r??Math.hypot(shape.w,shape.d)
     assert.ok(distance(shape.x,shape.z)-radius>11.86,`plaza obstacle at ${shape.x}, ${shape.z}`)
  }
  const leaves=plazaKit.g.children.filter(mesh=>mesh.name==='Plaza foliage')
  assert.equal(leaves.length,3)
  for(const mesh of leaves){
     const points=mesh.geometry.getAttribute('position')
     for(let i=0;i<points.count;i++){
        assert.ok(distance(points.getX(i),points.getZ(i))>11.86,'Foliage overlaps the oval')
     }
  }
})
casino(kit(game, ...sites.casino))
derby(kit(game, ...sites.derby))
marina(kit(game))
horizon(kit(game))
const input = controller(game, { root: new T.Group(), update: noop },
  { position: new T.Vector3(), material: {} }, new EventTarget(),
  { step: noop, bell: noop, jump: noop })
const places = {
  Spawn: [p.x, p.z], 'Aurora Casino': [-20.65, -17], 'Royal Derby': [20.73, -17.25],
  'Marina Walk': [0, 37], Fountain: [0, 6], 'Sunset Point': [0, -43]
}
let frame = 0
const tick = () => input.update(1/60, ++frame/60)

function walk(to) {
  const [x,z] = places[to]
  const before = arrivals
  input.go(x, z, to)
  assert.ok(input.path.length, 'no route found')
  for (let i = 0; i < 30*60 && input.path.length; i++) tick()
  const at = `(${p.x.toFixed(2)}, ${p.z.toFixed(2)})`
  assert.equal(input.path.length, 0, `timed out at ${at}`)
  assert.equal(arrivals, before + 1, `cancelled at ${at}`)
  // Grid search stops within 0.46m, the walker within 0.25m of a waypoint.
  assert.ok(Math.hypot(p.x-x, p.z-z) <= .71, `false arrival at ${at}`)
}

// Each pair is a continuous round trip, including any arrival offsets.
const names = Object.keys(places)
for (const [i, from] of names.entries()) {
  for (const to of names.slice(i+1)) test(`${from} ↔ ${to}`, () => {
    input.reset()
    const [x,z] = places[from]
    p.set(x, 0, z)
    walk(to)
    walk(from)
  })
}

test('walking against the fountain slides along its rim', () => {
  input.reset()
  p.set(0, 0, 6)
  input.joy.y = 1
  for (let i = 0; i < 30; i++) tick()
  assert.ok(Math.abs(p.z - 5) < .04, 'should stop against the fountain')
  input.joy.x = .65
  for (let i = 0; i < 45; i++) {
    tick()
    assert.ok(Math.hypot(p.x, p.z-1) >= 4, 'walked through the fountain')
  }
  input.clear()
  assert.ok(p.x > 1.5 && p.z < 4.7, 'stuck against the fountain')
})

// Import the real HUD destinations, not a second copy of their coordinates.
globalThis.location = new URL('http://localhost/')
const {points} = await import('../src/resort.js')
for(const [i,point] of points.entries()){
  const name=point.id+' platform '+(i+1)
  places[name]=[point.home.x,point.home.z]
  test('walk to '+name+' from the plaza and across the floor',()=>{
    input.reset()
    walk(name)
    for(const other of points){
      if(other===point)continue
      const {x,z}=other.home
      input.place(x,z,other.yaw)
      walk(name)
    }
  })
}


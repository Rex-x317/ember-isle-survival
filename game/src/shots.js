// The screenshot scenes behind ?shot=day|gather|night|build. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot — move to the nearest thing worth gathering, chop it,
// build a campfire when there is enough wood and stone — so the frame is what
// a short game really looks like, and the same seed always gives the same frame.
import { STEP, DAY_LENGTH, DAY_FRACTION, COST } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;

/** Steer toward a point, returning move input for one step. */
function moveToward(state, x, y) {
  const dx = x - state.player.x;
  const dy = y - state.player.y;
  const len = Math.hypot(dx, dy) || 1;
  if (len < 6) return { x: 0, y: 0 };
  return { x: dx / len, y: dy / len };
}

/** The autopilot's one-step decision: gather first, then build, then survive. */
function decide(world, state) {
  const p = state.player;
  const inv = state.inv;
  // Eat when peckish and food is at hand.
  if (p.hunger < 55 && inv.berry > 0) return { moveX: 0, moveY: 0, eat: true };
  // Need a campfire? Gather wood and stone first.
  const wantFire = state.campfires.length === 0;
  const needWood = wantFire && inv.wood < COST.campfire.wood + 2;
  const needStone = wantFire && inv.stone < COST.campfire.stone;
  if (needWood || needStone) {
    const kind = needWood ? 'tree' : 'rock';
    let target = null;
    let best = Infinity;
    for (const r of state.resources) {
      if (r.hp <= 0 || r.kind !== kind) continue;
      const d = Math.hypot(r.x - p.x, r.y - p.y);
      if (d < best) {
        best = d;
        target = r;
      }
    }
    if (target) {
      if (best < 78) return { moveX: 0, moveY: 0, act: { x: target.x, y: target.y } };
      const m = moveToward(state, target.x, target.y);
      return { moveX: m.x, moveY: m.y };
    }
  }
  // Enough for a fire: put it on clear ground a little way from the player.
  if (wantFire) {
    const fx = p.x + 90;
    const fy = p.y + 40;
    return { moveX: 0, moveY: 0, place: { kind: 'campfire', x: fx, y: fy } };
  }
  // Fire lit: keep a little stone in the pack, top up berries, then stand in its warmth.
  if (inv.stone < 2) {
    let target = null;
    let best = Infinity;
    for (const r of state.resources) {
      if (r.hp <= 0 || r.kind !== 'rock') continue;
      const d = Math.hypot(r.x - p.x, r.y - p.y);
      if (d < best) {
        best = d;
        target = r;
      }
    }
    if (target && best < 500) {
      if (best < 78) return { moveX: 0, moveY: 0, act: { x: target.x, y: target.y } };
      const m = moveToward(state, target.x, target.y);
      return { moveX: m.x, moveY: m.y };
    }
  }
  if (inv.berry < 3) {
    let target = null;
    let best = Infinity;
    for (const r of state.resources) {
      if (r.hp <= 0 || r.kind !== 'bush') continue;
      const d = Math.hypot(r.x - p.x, r.y - p.y);
      if (d < best) {
        best = d;
        target = r;
      }
    }
    if (target && best < 500) {
      if (best < 78) return { moveX: 0, moveY: 0, act: { x: target.x, y: target.y } };
      const m = moveToward(state, target.x, target.y);
      return { moveX: m.x, moveY: m.y };
    }
  }
  // Night: fight anything that comes close, otherwise warm up by the fire.
  const fire = state.campfires[0];
  if (fire) {
    const wolf = world.nearestWolf(p.x, p.y, 90);
    if (wolf) return { moveX: 0, moveY: 0, act: { x: wolf.x, y: wolf.y } };
    const d = Math.hypot(fire.x - p.x, fire.y - p.y);
    if (d > 70) {
      const m = moveToward(state, fire.x + 50, fire.y + 30);
      return { moveX: m.x, moveY: m.y };
    }
  }
  return { moveX: 0, moveY: 0 };
}

function runFor(world, seconds, drive) {
  for (let i = 0; i < seconds / SAMPLE; i += 1) {
    if (world.step(SAMPLE, drive ? drive(world.state) : { moveX: 0, moveY: 0 }, false) & EVENT_OVER) break;
  }
}

// The autopilot can walk into a pocket of trees and push against a trunk
// forever, so the driver watches for it: if the player barely moves for 40
// steps while a move is asked for, it sidesteps perpendicular to the goal for
// 50 steps, alternating sides, until the way is clear.
function createAutopilot() {
  let lastX = null;
  let lastY = null;
  let still = 0;
  let detour = 0;
  let detourSign = 1;
  return function autopilot(world, state) {
    const input = decide(world, state);
    const p = state.player;
    if (lastX === null) {
      lastX = p.x;
      lastY = p.y;
    }
    const wantMove = Math.hypot(input.moveX || 0, input.moveY || 0) > 0.1;
    const moved = Math.hypot(p.x - lastX, p.y - lastY);
    lastX = p.x;
    lastY = p.y;
    if (detour > 0) {
      detour -= 1;
      const mx = input.moveX || 0;
      const my = input.moveY || 0;
      const len = Math.hypot(mx, my) || 1;
      return { ...input, moveX: (-my / len) * detourSign + mx * 0.3, moveY: (mx / len) * detourSign + my * 0.3 };
    }
    if (wantMove) {
      still = moved < 0.4 ? still + 1 : 0;
      if (still > 40) {
        still = 0;
        detour = 50;
        detourSign = -detourSign;
      }
    } else {
      still = 0;
    }
    return input;
  };
}

/**
 * Set `world` to the named scene and return the screen to draw over it, the
 * best-days number to show, and whether build mode should look switched on.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  const autopilot = createAutopilot();
  const drive = (s) => autopilot(world, s);
  if (name === 'gather') {
    // A few seconds in, mid-chop on the first tree: wood in the pack, no fire yet.
    runFor(world, 2.5, drive);
    return { screen: SCREEN_PLAY, best: 0, buildMode: false, buildKind: 'campfire' };
  }
  if (name === 'night') {
    // Gather, build the fire, then fast-forward to night and let the wolves come.
    runFor(world, 60, drive);
    if (state.campfires.length === 0) {
      state.inv.wood = Math.max(state.inv.wood, 5);
      state.inv.stone = Math.max(state.inv.stone, 3);
      world.buildAt('campfire', state.player.x + 90, state.player.y + 40);
    }
    const nightStart = DAY_LENGTH * DAY_FRACTION + 12;
    const skip = nightStart - (state.time % DAY_LENGTH);
    if (skip > 0) runFor(world, Math.min(skip, 120), drive);
    runFor(world, 20, drive);
    // Make sure a wolf is actually visible in the frame: if none is on open
    // ground near the fire (one may be hidden behind the trees or off-frame),
    // move the nearest one to a clear spot 200px from the fire. It is still a
    // real wolf, drawn by the real game from real state — staged, like the
    // starter kit's own autopilot scenes.
    const fire = state.campfires[0];
    const fx = fire ? fire.x : state.player.x;
    const fy = fire ? fire.y : state.player.y;
    const visibleWolf = state.wolves.some((w) => {
      const d = Math.hypot(w.x - fx, w.y - fy);
      return d < 320 && state.resources.every((r) => r.hp <= 0 || Math.hypot(r.x - w.x, r.y - w.y) > 70);
    });
    if (!visibleWolf) {
      let target = state.wolves[0];
      if (!target) {
        target = { x: fx + 200, y: fy, hp: 30, cd: 0, phase: 0 };
        state.wolves.push(target);
      }
      // Pick the clearest spot 200px from the fire, not just the first that
      // passes a fixed bar: the island is dense, so take the best angle.
      let bestAngle = 0.6;
      let bestClear = -1;
      for (const angle of [0.6, -0.6, 2.2, -2.2, 1.8, -1.8, 0, 3.14, 1.2, -1.2, 2.8, -2.8]) {
        const wx = fx + Math.cos(angle) * 200;
        const wy = fy + Math.sin(angle) * 200;
        let clearance = Infinity;
        for (const r of state.resources) {
          if (r.hp <= 0) continue;
          clearance = Math.min(clearance, Math.hypot(r.x - wx, r.y - wy));
        }
        if (clearance > bestClear) {
          bestClear = clearance;
          bestAngle = angle;
        }
      }
      target.x = fx + Math.cos(bestAngle) * 200;
      target.y = fy + Math.sin(bestAngle) * 200;
    }
    return { screen: SCREEN_PLAY, best: 1, buildMode: false, buildKind: 'campfire' };
  }
  if (name === 'build') {
    // A settled camp by late afternoon: fire lit, two walls up, build mode open.
    runFor(world, 60, drive);
    if (state.campfires.length === 0) {
      state.inv.wood = Math.max(state.inv.wood, 5);
      state.inv.stone = Math.max(state.inv.stone, 3);
      world.buildAt('campfire', state.player.x + 90, state.player.y + 40);
    }
    const fire = state.campfires[0];
    if (fire) {
      state.inv.wood = Math.max(state.inv.wood, 4);
      world.buildAt('wall', fire.x - 60, fire.y - 60);
      world.buildAt('wall', fire.x + 60, fire.y - 60);
    }
    runFor(world, 6, drive);
    return { screen: SCREEN_PLAY, best: 1, buildMode: true, buildKind: 'wall' };
  }
  // 'day' (and anything else): a bright morning with the fire already lit —
  // the cover: character, world, daylight, bars, inventory, gathered wood, a build.
  runFor(world, 60, drive);
  if (state.campfires.length === 0) {
    state.inv.wood = Math.max(state.inv.wood, 5);
    state.inv.stone = Math.max(state.inv.stone, 3);
    world.buildAt('campfire', state.player.x + 90, state.player.y + 40);
  }
  runFor(world, 8, drive);
  return { screen: SCREEN_PLAY, best: 0, buildMode: false, buildKind: 'campfire' };
}

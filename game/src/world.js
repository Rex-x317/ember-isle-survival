// Ember Isle — the world: island generation, the survival rules, and one fixed
// step the loop and the screenshot scenes both drive. No drawing here, so the
// rules can be tested without a canvas.
import { TILE, WORLD_W, WORLD_H, PLAYER, DAY_LENGTH, DAY_FRACTION, COST, WOLF, CAMPFIRE } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_GATHER = 4;
export const EVENT_BUILD = 8;
export const EVENT_EAT = 16;

const REACH = 84; // how far the player's hands reach for chop / mine / pick / swing
const CHOP_COOLDOWN = 0.35;
const EAT_COOLDOWN = 0.5;
const WOLF_SPAWN_INTERVAL = 16;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// The island is an ellipse of grass in the water; trees, rocks and berry bushes
// scatter inside it, denser toward the middle.
function generate(rng) {
  const cx = (WORLD_W * TILE) / 2;
  const cy = (WORLD_H * TILE) / 2;
  const rx = (WORLD_W * TILE) / 2 - TILE;
  const ry = (WORLD_H * TILE) / 2 - TILE;
  const resources = [];
  const kinds = [];
  for (let i = 0; i < 95; i += 1) kinds.push('tree');
  for (let i = 0; i < 34; i += 1) kinds.push('rock');
  for (let i = 0; i < 26; i += 1) kinds.push('bush');
  for (const kind of kinds) {
    for (let tries = 0; tries < 12; tries += 1) {
      const x = rng.next() * WORLD_W * TILE;
      const y = rng.next() * WORLD_H * TILE;
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny > 0.92) continue;
      if (dist(x, y, cx, cy) < 3 * TILE) continue; // keep the landing clearing open
      if (resources.some((r) => dist(x, y, r.x, r.y) < TILE * 0.9)) continue;
      const hp = kind === 'bush' ? 2 : 3;
      resources.push({ kind, x, y, hp, maxHp: hp, regrow: 0, sway: rng.next() * 6.28 });
      break;
    }
  }
  const stars = [];
  for (let i = 0; i < 90; i += 1) {
    stars.push({ x: rng.next() * WORLD_W * TILE, y: rng.next() * WORLD_H * TILE, r: rng.next() * 1.6 + 0.6, tw: rng.next() * 6.28 });
  }
  const flowers = [];
  for (let i = 0; i < 60; i += 1) {
    flowers.push({ x: rng.next() * WORLD_W * TILE, y: rng.next() * WORLD_H * TILE, hue: rng.pick(['#f2a541', '#e86a92', '#ffffff']) });
  }
  return { resources, stars, flowers, cx, cy, rx, ry };
}

export function createWorld(rng) {
  const island = generate(rng);
  const state = {
    time: 0, // seconds since the run began
    day: 1,
    player: { x: island.cx, y: island.cy, hp: PLAYER.maxHp, hunger: PLAYER.maxHunger, face: 1, moving: false, swing: 0 },
    inv: { wood: 0, stone: 0, berry: 2 },
    resources: island.resources,
    stars: island.stars,
    flowers: island.flowers,
    island: { cx: island.cx, cy: island.cy, rx: island.rx, ry: island.ry },
    wolves: [],
    campfires: [],
    walls: [],
    particles: [],
    toasts: [],
    chopCd: 0,
    eatCd: 0,
    wolfTimer: WOLF_SPAWN_INTERVAL,
    over: false,
    built: 0,
    gathered: 0,
  };

  function toast(text) {
    state.toasts.push({ text, ttl: 3 });
    if (state.toasts.length > 3) state.toasts.shift();
  }

  function isNight() {
    return (state.time % DAY_LENGTH) / DAY_LENGTH >= DAY_FRACTION;
  }

  function daylight() {
    // 1 at noon, 0 in deep night; smooth at dawn and dusk.
    const t = (state.time % DAY_LENGTH) / DAY_LENGTH;
    if (t < DAY_FRACTION) {
      const d = t / DAY_FRACTION; // 0 dawn -> 1 noon -> 0 dusk
      return Math.sin(d * Math.PI) * 0.85 + 0.15;
    }
    return 0;
  }

  function nearestResource(x, y, maxD) {
    let best = null;
    let bestD = maxD;
    for (const r of state.resources) {
      if (r.hp <= 0) continue;
      const d = dist(x, y, r.x, r.y);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  function nearestWolf(x, y, maxD) {
    let best = null;
    let bestD = maxD;
    for (const w of state.wolves) {
      const d = dist(x, y, w.x, w.y);
      if (d < bestD) {
        bestD = d;
        best = w;
      }
    }
    return best;
  }

  function blocked(x, y, radius) {
    // Walls and standing trees/rocks push the player (and wolves) out.
    for (const w of state.walls) {
      const wx = w.x * TILE + TILE / 2;
      const wy = w.y * TILE + TILE / 2;
      if (Math.abs(x - wx) < TILE / 2 + radius && Math.abs(y - wy) < TILE / 2 + radius) return true;
    }
    for (const r of state.resources) {
      if (r.hp <= 0 || r.kind === 'bush') continue;
      if (dist(x, y, r.x, r.y) < 26 + radius) return true;
    }
    return false;
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      state.particles.push({ x, y, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120 - 40, ttl: 0.5, color });
    }
  }

  function chopAt(x, y) {
    const p = state.player;
    const wolf = nearestWolf(x, y, REACH);
    if (wolf) {
      wolf.hp -= 20;
      wolf.x += (wolf.x - p.x) * 0.25;
      wolf.y += (wolf.y - p.y) * 0.25;
      burst(wolf.x, wolf.y, '#ff5d5d', 6);
      if (wolf.hp <= 0) {
        state.wolves.splice(state.wolves.indexOf(wolf), 1);
        state.inv.berry += 1; // a gloomfang drops a morsel
        toast('Gloomfang driven off! +1 berry');
      }
      return EVENT_GATHER;
    }
    const r = nearestResource(x, y, REACH + 20);
    if (!r) return 0;
    r.hp -= 1;
    if (r.kind === 'tree') {
      state.inv.wood += 1;
      burst(r.x, r.y - 20, '#8a5a2b', 5);
      toast('+1 wood');
    } else if (r.kind === 'rock') {
      state.inv.stone += 1;
      burst(r.x, r.y - 10, '#9aa3ad', 5);
      toast('+1 stone');
    } else {
      state.inv.berry += 1;
      burst(r.x, r.y - 10, '#e86a92', 5);
      toast('+1 berry');
    }
    state.gathered += 1;
    if (r.hp <= 0) {
      r.regrow = r.kind === 'bush' ? 45 : 0; // bushes grow back; trees and rocks are gone
      if (r.kind === 'tree') toast('Tree felled!');
    }
    return EVENT_GATHER;
  }

  function buildAt(kind, x, y) {
    const cost = COST[kind];
    if (state.inv.wood < cost.wood || state.inv.stone < cost.stone) {
      toast(kind === 'campfire' ? 'Need 5 wood + 3 stone for a campfire' : 'Need 2 wood for a wall');
      return 0;
    }
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (tx < 1 || ty < 1 || tx >= WORLD_W - 1 || ty >= WORLD_H - 1) return 0;
    const nx = (tx - state.island.cx / TILE) / (state.island.rx / TILE);
    const ny = (ty - state.island.cy / TILE) / (state.island.ry / TILE);
    if (nx * nx + ny * ny > 0.95) {
      toast('Too close to the water');
      return 0;
    }
    if (state.walls.some((w) => w.x === tx && w.y === ty)) return 0;
    if (state.campfires.some((c) => dist(c.x, c.y, tx * TILE + 20, ty * TILE + 20) < TILE)) return 0;
    if (state.resources.some((r) => r.hp > 0 && Math.floor(r.x / TILE) === tx && Math.floor(r.y / TILE) === ty)) {
      toast('Something is growing there');
      return 0;
    }
    state.inv.wood -= cost.wood;
    state.inv.stone -= cost.stone;
    if (kind === 'campfire') {
      state.campfires.push({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, flame: 0 });
      toast('Campfire built — its light keeps gloomfangs away');
    } else {
      state.walls.push({ x: tx, y: ty });
      toast('Wall built');
    }
    state.built += 1;
    return EVENT_BUILD;
  }

  function eat() {
    if (state.eatCd > 0 || state.inv.berry <= 0) return 0;
    state.inv.berry -= 1;
    state.player.hunger = Math.min(PLAYER.maxHunger, state.player.hunger + 30);
    state.player.hp = Math.min(PLAYER.maxHp, state.player.hp + 5);
    state.eatCd = EAT_COOLDOWN;
    toast('Ate a berry (+30 hunger)');
    return EVENT_EAT;
  }

  function step(dt, input, attract) {
    if (state.over) return 0;
    let events = 0;
    state.time += dt;
    const p = state.player;
    state.chopCd = Math.max(0, state.chopCd - dt);
    state.eatCd = Math.max(0, state.eatCd - dt);
    p.swing = Math.max(0, p.swing - dt * 4);

    // Day counter ticks over at each dawn.
    const prevDay = Math.floor((state.time - dt) / DAY_LENGTH);
    const nowDay = Math.floor(state.time / DAY_LENGTH);
    if (nowDay > prevDay) {
      state.day = nowDay + 1;
      toast(`Day ${state.day} — the isle wakes`);
    }

    if (!attract) {
      // Movement, with a push-out against walls, trees and rocks.
      const mx = input.moveX || 0;
      const my = input.moveY || 0;
      const len = Math.hypot(mx, my);
      p.moving = len > 0.01;
      if (p.moving) {
        const nx = p.x + (mx / (len || 1)) * PLAYER.speed * dt;
        const ny = p.y + (my / (len || 1)) * PLAYER.speed * dt;
        if (!blocked(nx, p.y, PLAYER.radius)) p.x = nx;
        if (!blocked(p.x, ny, PLAYER.radius)) p.y = ny;
        p.x = Math.max(TILE, Math.min(WORLD_W * TILE - TILE, p.x));
        p.y = Math.max(TILE, Math.min(WORLD_H * TILE - TILE, p.y));
        if (Math.abs(mx) > 0.1) p.face = mx > 0 ? 1 : -1;
      }
      if (input.act && state.chopCd <= 0) {
        state.chopCd = CHOP_COOLDOWN;
        p.swing = 1;
        events |= chopAt(input.act.x, input.act.y);
      }
      if (input.eat) events |= eat();
      if (input.place) events |= buildAt(input.place.kind, input.place.x, input.place.y);
    }

    // Hunger drains; an empty belly eats health instead.
    if (!attract) {
      p.hunger = Math.max(0, p.hunger - 0.5 * dt);
      if (p.hunger <= 0) p.hp -= 2 * dt;
    }

    // Campfires warm and mend anyone standing in their light.
    for (const c of state.campfires) {
      c.flame += dt;
      if (!attract && dist(p.x, p.y, c.x, c.y) < CAMPFIRE.healRadius) {
        p.hp = Math.min(PLAYER.maxHp, p.hp + CAMPFIRE.healPerSecond * dt);
      }
    }

    // Bushes grow back.
    for (const r of state.resources) {
      if (r.hp <= 0 && r.regrow > 0) {
        r.regrow -= dt;
        if (r.regrow <= 0) r.hp = r.maxHp;
      }
    }

    // Gloomfangs come out at night, from the treeline, and hunt the player —
    // but they will not step inside a campfire's keep-out ring.
    if (isNight() && !attract) {
      state.wolfTimer -= dt;
      const cap = 1 + Math.min(3, state.day);
      if (state.wolfTimer <= 0 && state.wolves.length < cap) {
        state.wolfTimer = WOLF_SPAWN_INTERVAL;
        const angle = Math.random() * Math.PI * 2;
        const sx = state.island.cx + Math.cos(angle) * state.island.rx * 0.85;
        const sy = state.island.cy + Math.sin(angle) * state.island.ry * 0.85;
        state.wolves.push({ x: sx, y: sy, hp: WOLF.hp, cd: 0, phase: Math.random() * 6.28 });
      }
    }
    for (const w of state.wolves) {
      w.cd = Math.max(0, w.cd - dt);
      const d = dist(w.x, w.y, p.x, p.y);
      const nearFire = state.campfires.some((c) => dist(w.x, w.y, c.x, c.y) < WOLF.fireKeepOut);
      if (!nearFire && d > 4) {
        const stepLen = Math.min(d, WOLF.speed * dt);
        const nx = w.x + ((p.x - w.x) / d) * stepLen;
        const ny = w.y + ((p.y - w.y) / d) * stepLen;
        if (!blocked(nx, w.y, 12)) w.x = nx;
        if (!blocked(w.x, ny, 12)) w.y = ny;
      }
      if (!attract && d < WOLF.attackRange && w.cd <= 0) {
        w.cd = WOLF.attackCooldown;
        p.hp -= WOLF.damage;
        burst(p.x, p.y, '#ff5d5d', 8);
        events |= EVENT_HIT;
        toast('A gloomfang bit you! (-8 HP)');
      }
    }

    for (const pt of state.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.ttl -= dt;
    }
    state.particles = state.particles.filter((pt) => pt.ttl > 0);
    for (const t of state.toasts) t.ttl -= dt;
    state.toasts = state.toasts.filter((t) => t.ttl > 0);

    if (p.hp <= 0) {
      p.hp = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  function reset() {
    const fresh = generate(rng);
    state.time = 0;
    state.day = 1;
    state.player.x = fresh.cx;
    state.player.y = fresh.cy;
    state.player.hp = PLAYER.maxHp;
    state.player.hunger = PLAYER.maxHunger;
    state.player.swing = 0;
    state.inv = { wood: 0, stone: 0, berry: 2 };
    state.resources = fresh.resources;
    state.stars = fresh.stars;
    state.flowers = fresh.flowers;
    state.island = { cx: fresh.cx, cy: fresh.cy, rx: fresh.rx, ry: fresh.ry };
    state.wolves = [];
    state.campfires = [];
    state.walls = [];
    state.particles = [];
    state.toasts = [];
    state.chopCd = 0;
    state.eatCd = 0;
    state.wolfTimer = WOLF_SPAWN_INTERVAL;
    state.over = false;
    state.built = 0;
    state.gathered = 0;
  }

  return {
    state,
    step,
    reset,
    isNight,
    daylight,
    nearestResource,
    nearestWolf,
    buildAt,
  };
}

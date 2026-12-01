// Ember Isle — shared tuning. One job: every number the world, renderer and
// screenshot scenes agree on, so a staged frame is a frame the real game makes.
export const TILE = 40;
export const WORLD_W = 48; // tiles
export const WORLD_H = 30; // tiles
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 14,
  speed: 175,
  maxHp: 100,
  maxHunger: 100,
};

export const DAY_LENGTH = 150; // seconds per full day/night cycle
export const DAY_FRACTION = 0.6; // first 60% of the cycle is daylight

export const COST = {
  campfire: { wood: 5, stone: 3 },
  wall: { wood: 2, stone: 0 },
};

export const WOLF = {
  hp: 30,
  speed: 96,
  damage: 8,
  attackRange: 30,
  attackCooldown: 1.0,
  fireKeepOut: 150, // wolves will not step inside a campfire's keep-out ring
};

export const CAMPFIRE = {
  lightRadius: 240,
  healRadius: 210,
  healPerSecond: 2,
};

export const BEST_KEY = 'ember-isle-best-days';

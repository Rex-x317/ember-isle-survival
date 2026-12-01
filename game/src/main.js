// Ember Isle — boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there. The
// game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the island. ?shot=day|gather|night|build (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER, EVENT_GATHER, EVENT_BUILD, EVENT_EAT } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_EAT, ACTION_BUILD, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { sounds } from './audio.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.buildMode, scene.buildKind, scene.best, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (sx, sy) => renderer.toWorld(sx, sy));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let buildMode = false;
  let buildKind = 'campfire';
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    buildMode = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood and stone before dark.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    announce(`Game over. You survived ${world.state.day} days. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_BUILD && screen === SCREEN_PLAY) {
      buildMode = !buildMode;
      announce(buildMode ? 'Build mode: 1 campfire, 2 wall, click to place.' : 'Build mode off.');
    }
    if (actions & ACTION_EAT && screen === SCREEN_PLAY) {
      if (world.step(0, { moveX: 0, moveY: 0, eat: true }, false) & EVENT_EAT) sounds.eat();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { moveX: 0, moveY: 0 }, true);
      return;
    }
    const dir = input.direction();
    const click = input.takeClick();
    const keyKind = input.buildKey();
    if (keyKind) buildKind = keyKind;
    const inputState = { moveX: dir.x, moveY: dir.y };
    if (click) {
      if (buildMode) inputState.place = { kind: buildKind, x: click.x, y: click.y };
      else inputState.act = { x: click.x, y: click.y };
    }
    const events = world.step(STEP, inputState, false);
    if (events & EVENT_GATHER) sounds.chop();
    if (events & EVENT_BUILD) sounds.build();
    if (events & EVENT_HIT) sounds.hurt();
    if (events & EVENT_OVER) endGame();
  }

  function ghost() {
    if (!buildMode) return null;
    const m = input.mouse();
    return renderer.toWorld(m.x, m.y);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, buildMode, buildKind, best, ghost());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Isle. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

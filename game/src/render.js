// Ember Isle — everything the player sees: the island, the creatures, the
// firelight, the night, and the HUD. All art is drawn shapes, no images.
import { TILE, WORLD_W, WORLD_H, PLAYER, DAY_LENGTH, DAY_FRACTION, COST, CAMPFIRE } from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

function hash(tx, ty) {
  let h = (tx * 374761393 + ty * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const camera = { x: 0, y: 0 };
  let view = { w: 1280, h: 720 };

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    view = { w: canvas.clientWidth || 1280, h: canvas.clientHeight || 720 };
    canvas.width = Math.floor(view.w * dpr);
    canvas.height = Math.floor(view.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function toWorld(sx, sy) {
    return { x: camera.x + sx - view.w / 2, y: camera.y + sy - view.h / 2 };
  }

  function bar(x, y, w, h, frac, fill, label) {
    roundRect(ctx, x, y, w, h, 5);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fill();
    if (frac > 0) {
      roundRect(ctx, x + 2, y + 2, (w - 4) * Math.max(0, Math.min(1, frac)), h - 4, 4);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  }

  function drawTree(r, t) {
    const sway = Math.sin(t * 1.2 + r.sway) * 2;
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(r.x - 4, r.y - 8, 8, 26);
    ctx.fillStyle = '#2e7d32';
    ctx.beginPath();
    ctx.arc(r.x + sway, r.y - 22, 20, 0, 6.29);
    ctx.arc(r.x - 12 + sway, r.y - 10, 14, 0, 6.29);
    ctx.arc(r.x + 12 + sway, r.y - 10, 14, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#43a047';
    ctx.beginPath();
    ctx.arc(r.x + sway - 5, r.y - 26, 11, 0, 6.29);
    ctx.fill();
    if (r.hp < r.maxHp) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${r.hp}/${r.maxHp}`, r.x, r.y - 48);
    }
  }

  function drawRock(r) {
    ctx.fillStyle = '#7d8a96';
    ctx.beginPath();
    ctx.moveTo(r.x - 18, r.y + 8);
    ctx.lineTo(r.x - 12, r.y - 14);
    ctx.lineTo(r.x + 6, r.y - 18);
    ctx.lineTo(r.x + 18, r.y - 2);
    ctx.lineTo(r.x + 12, r.y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#aab6c0';
    ctx.beginPath();
    ctx.moveTo(r.x - 10, r.y - 12);
    ctx.lineTo(r.x + 4, r.y - 16);
    ctx.lineTo(r.x + 10, r.y - 4);
    ctx.lineTo(r.x - 4, r.y - 2);
    ctx.closePath();
    ctx.fill();
  }

  function drawBush(r) {
    ctx.fillStyle = '#1b5e20';
    ctx.beginPath();
    ctx.arc(r.x - 10, r.y, 12, 0, 6.29);
    ctx.arc(r.x + 10, r.y, 12, 0, 6.29);
    ctx.arc(r.x, r.y - 9, 13, 0, 6.29);
    ctx.fill();
    if (r.hp > 0) {
      ctx.fillStyle = '#e86a92';
      for (const [dx, dy] of [[-8, -4], [6, -8], [10, 2], [-2, 4]]) {
        ctx.beginPath();
        ctx.arc(r.x + dx, r.y + dy, 3.5, 0, 6.29);
        ctx.fill();
      }
    }
  }

  function drawWolf(w, t) {
    const bob = Math.sin(t * 8 + w.phase) * 2;
    // A pale belly and glowing eyes so the shape reads even in the dark.
    ctx.fillStyle = '#45456a';
    ctx.beginPath();
    ctx.ellipse(w.x, w.y + bob, 21, 12, 0, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#5a5a80';
    ctx.beginPath();
    ctx.ellipse(w.x, w.y + 4 + bob, 13, 6, 0, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#45456a';
    ctx.beginPath();
    ctx.arc(w.x + 18, w.y - 6 + bob, 9, 0, 6.29);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w.x + 12, w.y - 13 + bob);
    ctx.lineTo(w.x + 15, w.y - 22 + bob);
    ctx.lineTo(w.x + 19, w.y - 13 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.shadowColor = '#ff3b30';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(w.x + 21, w.y - 8 + bob, 3, 0, 6.29);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#45456a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w.x - 18, w.y + bob);
    ctx.quadraticCurveTo(w.x - 30, w.y - 8 + bob, w.x - 26, w.y - 14 + bob);
    ctx.stroke();
    // health ticks
    ctx.fillStyle = '#ff5d5d';
    for (let i = 0; i < Math.ceil(w.hp / 10); i += 1) ctx.fillRect(w.x - 12 + i * 8, w.y - 26, 6, 3);
  }

  function drawPlayer(p, t) {
    const bob = p.moving ? Math.sin(t * 12) * 2 : 0;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 14 - bob, 14, 5, 0, 0, 6.29);
    ctx.fill();
    // cloak
    ctx.fillStyle = '#8d6e63';
    ctx.beginPath();
    ctx.moveTo(-11, 12);
    ctx.quadraticCurveTo(-13, -6, 0, -10);
    ctx.quadraticCurveTo(13, -6, 11, 12);
    ctx.closePath();
    ctx.fill();
    // head + hood
    ctx.fillStyle = '#ffcc9e';
    ctx.beginPath();
    ctx.arc(0, -12, 8, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#5d4037';
    ctx.beginPath();
    ctx.arc(0, -14, 9, Math.PI, 0);
    ctx.fill();
    // axe, swinging when chopping or fighting
    const swing = p.swing > 0 ? Math.sin(p.swing * Math.PI) * -1.4 : -0.5;
    ctx.save();
    ctx.translate(p.face * 12, 0);
    ctx.rotate(p.face * swing);
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(p.face * 12, -14);
    ctx.stroke();
    ctx.fillStyle = '#b0bec5';
    ctx.beginPath();
    ctx.moveTo(p.face * 12, -18);
    ctx.lineTo(p.face * 22, -12);
    ctx.lineTo(p.face * 12, -8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  function drawCampfire(c, t) {
    ctx.fillStyle = '#8d9096';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(c.x + Math.cos(a) * 17, c.y + Math.sin(a) * 13, 5, 0, 6.29);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(c.x - 10, c.y + 4);
    ctx.lineTo(c.x + 10, c.y - 4);
    ctx.moveTo(c.x + 10, c.y + 4);
    ctx.lineTo(c.x - 10, c.y - 4);
    ctx.stroke();
    const f = 10 + Math.sin(c.flame * 9) * 3 + Math.sin(c.flame * 23) * 2;
    ctx.fillStyle = '#ff9800';
    ctx.beginPath();
    ctx.moveTo(c.x - 8, c.y + 2);
    ctx.quadraticCurveTo(c.x - 6, c.y - f - 8, c.x, c.y - f - 14);
    ctx.quadraticCurveTo(c.x + 6, c.y - f - 8, c.x + 8, c.y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffeb3b';
    ctx.beginPath();
    ctx.moveTo(c.x - 4, c.y + 2);
    ctx.quadraticCurveTo(c.x - 3, c.y - f * 0.5, c.x, c.y - f * 0.5 - 5);
    ctx.quadraticCurveTo(c.x + 3, c.y - f * 0.5, c.x + 4, c.y + 2);
    ctx.closePath();
    ctx.fill();
  }

  function drawHud(s, screen, buildMode, buildKind, best) {
    // Top-left: health and hunger.
    ctx.fillStyle = 'rgba(10,14,20,0.6)';
    roundRect(ctx, 12, 12, 250, 64, 10);
    ctx.fill();
    bar(22, 22, 230, 18, s.player.hp / 100, '#e53935', `HP ${Math.ceil(s.player.hp)}`);
    bar(22, 46, 230, 18, s.player.hunger / 100, '#fb8c00', `Hunger ${Math.ceil(s.player.hunger)}`);
    // Top-centre: day and the sun/moon dial.
    ctx.fillStyle = 'rgba(10,14,20,0.6)';
    roundRect(ctx, view.w / 2 - 90, 12, 180, 46, 10);
    ctx.fill();
    const t = (s.time % DAY_LENGTH) / DAY_LENGTH;
    const night = t >= DAY_FRACTION;
    ctx.fillStyle = night ? '#90caf9' : '#ffd54f';
    ctx.beginPath();
    ctx.arc(view.w / 2 - 62, 35, 11, 0, 6.29);
    ctx.fill();
    if (night) {
      ctx.fillStyle = '#0d1526';
      ctx.beginPath();
      ctx.arc(view.w / 2 - 58, 31, 9, 0, 6.29);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Day ${s.day}  ${night ? 'Night' : 'Daytime'}`, view.w / 2 - 42, 35);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#cfd8dc';
    ctx.fillText(night ? 'Gloomfangs are out — stay by the fire' : 'Gather wood and stone before dark', view.w / 2 - 42, 52);
    // Top-right: best run.
    ctx.fillStyle = 'rgba(10,14,20,0.6)';
    roundRect(ctx, view.w - 172, 12, 160, 30, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Best: ${best} day${best === 1 ? '' : 's'}`, view.w - 92, 32);

    // Bottom: inventory.
    const slots = [
      { key: 'wood', label: 'Wood', color: '#8d6e63', icon: '🪵' },
      { key: 'stone', label: 'Stone', color: '#90a4ae', icon: '🪨' },
      { key: 'berry', label: 'Berry', color: '#e86a92', icon: '🫐' },
    ];
    const bw = 118;
    const bx = view.w / 2 - (slots.length * (bw + 8)) / 2;
    const by = view.h - 58;
    slots.forEach((slot, i) => {
      const x = bx + i * (bw + 8);
      ctx.fillStyle = 'rgba(10,14,20,0.65)';
      roundRect(ctx, x, by, bw, 42, 10);
      ctx.fill();
      ctx.fillStyle = slot.color;
      ctx.beginPath();
      ctx.arc(x + 22, by + 21, 11, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${slot.label} × ${s.inv[slot.key]}`, x + 40, by + 26);
    });
    // Build bar.
    if (buildMode) {
      const items = [
        { kind: 'campfire', label: '1 Campfire · 5 wood + 3 stone', on: buildKind === 'campfire' },
        { kind: 'wall', label: '2 Wall · 2 wood', on: buildKind === 'wall' },
      ];
      items.forEach((item, i) => {
        const x = view.w / 2 - 190 + i * 200;
        const y = by - 46;
        ctx.fillStyle = item.on ? 'rgba(255,183,77,0.9)' : 'rgba(10,14,20,0.65)';
        roundRect(ctx, x, y, 190, 34, 8);
        ctx.fill();
        ctx.fillStyle = item.on ? '#1a1a1a' : '#fff';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(item.label, x + 95, y + 22);
      });
      ctx.fillStyle = '#ffe0b2';
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Build mode — click a clear spot to place, B to close', view.w / 2, by - 56);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WASD move · Click chop / mine / pick / fight · E eat berry · B build (1 campfire, 2 wall) · P pause', view.w / 2, by - 12);
    }
    // Toasts.
    ctx.textAlign = 'left';
    s.toasts.forEach((toast, i) => {
      ctx.globalAlpha = Math.min(1, toast.ttl);
      ctx.fillStyle = 'rgba(10,14,20,0.7)';
      roundRect(ctx, 12, view.h - 110 - i * 30, ctx.measureText(toast.text).width + 24, 24, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(toast.text, 24, view.h - 110 - i * 30 + 17);
      ctx.globalAlpha = 1;
    });
  }

  function drawTitle(s, best) {
    ctx.fillStyle = 'rgba(6,10,18,0.55)';
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb74d';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('EMBER ISLE', view.w / 2, view.h / 2 - 70);
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('A tiny survival game: gather by day, keep the fire lit, outlast the night.', view.w / 2, view.h / 2 - 28);
    ctx.fillStyle = '#cfd8dc';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('WASD / arrows — move      Click — chop, mine, pick, fight      E — eat a berry', view.w / 2, view.h / 2 + 8);
    ctx.fillText('B — build campfire (5 wood + 3 stone) and walls (2 wood)      P — pause', view.w / 2, view.h / 2 + 32);
    ctx.fillStyle = '#ffe0b2';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(best > 0 ? `Best run: ${best} day${best === 1 ? '' : 's'} — click or press Space to play` : 'Click or press Space to play', view.w / 2, view.h / 2 + 76);
  }

  function drawOver(s) {
    ctx.fillStyle = 'rgba(10,4,6,0.72)';
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8a80';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('THE ISLE CLAIMS YOU', view.w / 2, view.h / 2 - 40);
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`You survived ${s.day} day${s.day === 1 ? '' : 's'} · gathered ${s.gathered} things · built ${s.built}`, view.w / 2, view.h / 2 + 4);
    ctx.fillStyle = '#ffe0b2';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('Click or press Space to try again', view.w / 2, view.h / 2 + 48);
  }

  function draw(s, screen, buildMode, buildKind, best, ghost) {
    const t = s.time;
    const p = s.player;
    camera.x = Math.max(view.w / 2 - 40, Math.min(WORLD_W * TILE - view.w / 2 + 40, p.x));
    camera.y = Math.max(view.h / 2 - 40, Math.min(WORLD_H * TILE - view.h / 2 + 40, p.y));
    const ox = view.w / 2 - camera.x;
    const oy = view.h / 2 - camera.y;
    ctx.clearRect(0, 0, view.w, view.h);

    // Water.
    ctx.fillStyle = '#0d47a1';
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i += 1) {
      const wx = ((i * 173 + t * 12) % (view.w + 120)) - 60;
      const wy = (i * 97) % view.h;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 20, wy + 6, wx + 40, wy);
      ctx.stroke();
    }
    // Island sand + grass.
    ctx.save();
    ctx.translate(ox, oy);
    ctx.fillStyle = '#d9c27a';
    ctx.beginPath();
    ctx.ellipse(s.island.cx, s.island.cy, s.island.rx + 26, s.island.ry + 26, 0, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#7cb342';
    ctx.beginPath();
    ctx.ellipse(s.island.cx, s.island.cy, s.island.rx, s.island.ry, 0, 0, 6.29);
    ctx.fill();
    // Grass shade tiles.
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(s.island.cx, s.island.cy, s.island.rx, s.island.ry, 0, 0, 6.29);
    ctx.clip();
    for (let tx = 0; tx < WORLD_W; tx += 1) {
      for (let ty = 0; ty < WORLD_H; ty += 1) {
        const h = hash(tx, ty);
        if (h < 0.18) {
          ctx.fillStyle = h < 0.09 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.06)';
          ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
        }
      }
    }
    for (const f of s.flowers) {
      ctx.fillStyle = f.hue;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 3, 0, 6.29);
      ctx.fill();
    }
    // Walls, campfires, resources, wolves, player — sorted by y so near things overlap far ones.
    const drawables = [];
    for (const w of s.walls) drawables.push({ y: w.y * TILE + TILE, fn: () => {
      ctx.fillStyle = '#8d6e63';
      ctx.fillRect(w.x * TILE + 3, w.y * TILE + 6, TILE - 6, TILE - 10);
      ctx.fillStyle = '#a1887f';
      ctx.fillRect(w.x * TILE + 3, w.y * TILE + 6, TILE - 6, 6);
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = 2;
      ctx.strokeRect(w.x * TILE + 3, w.y * TILE + 6, TILE - 6, TILE - 10);
    } });
    for (const c of s.campfires) drawables.push({ y: c.y, fn: () => drawCampfire(c, t) });
    for (const r of s.resources) {
      if (r.hp <= 0 && r.kind !== 'bush') continue;
      drawables.push({ y: r.y, fn: () => {
        if (r.kind === 'tree') drawTree(r, t);
        else if (r.kind === 'rock') drawRock(r);
        else drawBush(r);
      } });
    }
    for (const w of s.wolves) drawables.push({ y: w.y, fn: () => drawWolf(w, t) });
    drawables.push({ y: p.y, fn: () => drawPlayer(p, t) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();
    // Particles.
    for (const pt of s.particles) {
      ctx.globalAlpha = Math.max(0, pt.ttl * 2);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    // Build ghost.
    if (buildMode && ghost) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = buildKind === 'campfire' ? '#ff9800' : '#8d6e63';
      const gx = Math.floor(ghost.x / TILE) * TILE;
      const gy = Math.floor(ghost.y / TILE) * TILE;
      ctx.fillRect(gx + 4, gy + 4, TILE - 8, TILE - 8);
      ctx.globalAlpha = 1;
    }
    ctx.restore(); // un-clip (the island ellipse)
    ctx.restore(); // un-translate back to screen space for the night and HUD

    // Night falls: darkness, then stars, then the campfires' glow.
    const light = 1 - (() => {
      const tt = (s.time % DAY_LENGTH) / DAY_LENGTH;
      if (tt < DAY_FRACTION) {
        const d = tt / DAY_FRACTION;
        return Math.sin(d * Math.PI) * 0.85 + 0.15;
      }
      return 0;
    })();
    if (light > 0.02) {
      ctx.fillStyle = `rgba(8,12,38,${(light * 0.62).toFixed(3)})`;
      ctx.fillRect(0, 0, view.w, view.h);
      // Stars.
      ctx.fillStyle = '#fff';
      for (const st of s.stars) {
        const sx = st.x + ox;
        const sy = st.y + oy;
        if (sx < -4 || sx > view.w + 4 || sy < -4 || sy > view.h + 4) continue;
        ctx.globalAlpha = (0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + st.tw))) * light;
        ctx.beginPath();
        ctx.arc(sx, sy, st.r, 0, 6.29);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Firelight cuts the dark.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const c of s.campfires) {
        const g = ctx.createRadialGradient(c.x + ox, c.y + oy, 10, c.x + ox, c.y + oy, CAMPFIRE.lightRadius);
        g.addColorStop(0, 'rgba(255,170,60,0.55)');
        g.addColorStop(1, 'rgba(255,170,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(c.x + ox, c.y + oy, CAMPFIRE.lightRadius, 0, 6.29);
        ctx.fill();
      }
      ctx.restore();
    }

    drawHud(s, screen, buildMode, buildKind, best);
    if (screen === SCREEN_TITLE) drawTitle(s, best);
    else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(6,10,18,0.6)';
      ctx.fillRect(0, 0, view.w, view.h);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', view.w / 2, view.h / 2);
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText('Press P or click to keep playing', view.w / 2, view.h / 2 + 36);
    } else if (screen === SCREEN_OVER) drawOver(s);
  }

  return { draw, toWorld, resize };
}

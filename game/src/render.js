// Render — the camera, the world, and the feel: skid marks, speed lines,
// screen shake, dust and sparks. The camera chases the player car with a
// little lookahead, so speed reads in the frame.
import { drawTrack, TRACK_WIDTH } from './track.js';
import { drawCar } from './car.js';

const VIEW_W = 1280;
const VIEW_H = 720;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const grass = makeGrassTile();
  return {
    ctx,
    // Camera state, kept between frames for smooth following.
    camera: { x: 0, y: 0, zoom: 0.92, shake: 0 },
    skids: [],
    particles: [],

    addSkid(x, y, angle) {
      this.skids.push({ x, y, angle, life: 1 });
      if (this.skids.length > 500) this.skids.splice(0, this.skids.length - 500);
    },
    addDust(x, y, n) {
      for (let i = 0; i < n; i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 20,
          y: y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 60,
          vy: (Math.random() - 0.5) * 60,
          life: 0.7,
          max: 0.7,
          color: '200,180,140',
          size: 5 + Math.random() * 7,
        });
      }
    },
    addSparks(x, y, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 120 + Math.random() * 220;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 0.35,
          max: 0.35,
          color: '255,210,90',
          size: 2 + Math.random() * 2,
        });
      }
    },
    addShake(amount) {
      this.camera.shake = Math.min(14, this.camera.shake + amount);
    },

    update(dt) {
      for (const s of this.skids) s.life -= dt * 0.12;
      this.skids = this.skids.filter((s) => s.life > 0);
      for (const p of this.particles) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - 2.4 * dt;
        p.vy *= 1 - 2.4 * dt;
      }
      this.particles = this.particles.filter((p) => p.life > 0);
      this.camera.shake = Math.max(0, this.camera.shake - dt * 26);
    },

    // Draw the world for one frame. `state` carries the track, cars and race.
    draw(state, dt) {
      const player = state.player;
      const cam = this.camera;
      // Chase the player with velocity lookahead, eased toward the target.
      const lookX = player.x + player.vx * 0.32;
      const lookY = player.y + player.vy * 0.32;
      cam.x += (lookX - cam.x) * Math.min(1, dt * 4.5);
      cam.y += (lookY - cam.y) * Math.min(1, dt * 4.5);
      const shakeX = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake : 0;
      const shakeY = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake : 0;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#2c6e35';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);

      ctx.save();
      ctx.translate(VIEW_W / 2, VIEW_H / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x + shakeX, -cam.y + shakeY);

      // Grass: a speckled tile repeated over the visible area.
      const pattern = ctx.createPattern(grass, 'repeat');
      ctx.fillStyle = pattern;
      ctx.fillRect(cam.x - VIEW_W, cam.y - VIEW_H, VIEW_W * 2, VIEW_H * 2);

      drawTrack(ctx, state.track);
      drawSkids(ctx, this.skids);
      drawParticles(ctx, this.particles);
      // Rivals first, player on top so it never hides behind the field.
      const ordered = [...state.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
      for (const car of ordered) drawCar(ctx, car);
      ctx.restore();

      drawSpeedLines(ctx, player);
      drawVignette(ctx);
    },

    drawMinimap(state) {
      const track = state.track;
      const w = 190;
      const h = 132;
      const x0 = VIEW_W - w - 16;
      const y0 = VIEW_H - h - 16;
      const scale = Math.min(w / (track.bounds.maxX - track.bounds.minX), h / (track.bounds.maxY - track.bounds.minY));
      const ox = x0 + (w - (track.bounds.maxX - track.bounds.minX) * scale) / 2;
      const oy = y0 + (h - (track.bounds.maxY - track.bounds.minY) * scale) / 2;
      const px = (wx) => ox + (wx - track.bounds.minX) * scale;
      const py = (wy) => oy + (wy - track.bounds.minY) * scale;
      ctx.save();
      ctx.fillStyle = 'rgba(10,14,18,0.72)';
      roundRectPath(ctx, x0 - 8, y0 - 8, w + 16, h + 16, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(242,237,224,0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      track.points.forEach((p, i) => {
        if (i === 0) ctx.moveTo(px(p[0]), py(p[1]));
        else ctx.lineTo(px(p[0]), py(p[1]));
      });
      ctx.closePath();
      ctx.strokeStyle = '#8b939e';
      ctx.lineWidth = 5;
      ctx.stroke();
      // Start-line tick on the minimap.
      const s0 = track.points[0];
      ctx.fillStyle = '#f2ede0';
      ctx.beginPath();
      ctx.arc(px(s0[0]), py(s0[1]), 3, 0, Math.PI * 2);
      ctx.fill();
      for (const car of state.cars) {
        ctx.fillStyle = car.color;
        ctx.beginPath();
        ctx.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        if (car.isPlayer) {
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(242,237,224,0.85)';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('CINDER BAY LOOP', x0, y0 - 14);
      ctx.restore();
    },
  };
}

function makeGrassTile() {
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const c = tile.getContext('2d');
  c.fillStyle = '#2c6e35';
  c.fillRect(0, 0, 256, 256);
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 520; i++) {
    const shade = rnd();
    c.fillStyle = shade > 0.66 ? 'rgba(255,255,255,0.05)' : shade > 0.33 ? 'rgba(0,0,0,0.07)' : 'rgba(120,200,110,0.06)';
    c.beginPath();
    c.arc(rnd() * 256, rnd() * 256, 1 + rnd() * 3, 0, Math.PI * 2);
    c.fill();
  }
  // A few grass blades.
  c.strokeStyle = 'rgba(0,0,0,0.10)';
  c.lineWidth = 1;
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (rnd() - 0.5) * 6, y - 4 - rnd() * 4);
    c.stroke();
  }
  return tile;
}

function drawSkids(ctx, skids) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const s of skids) {
    ctx.strokeStyle = `rgba(18,18,20,${0.5 * s.life})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    const dx = Math.cos(s.angle);
    const dy = Math.sin(s.angle);
    const px = -dy * 8;
    const py = dx * 8;
    ctx.moveTo(s.x + px - dx * 10, s.y + py - dy * 10);
    ctx.lineTo(s.x + px + dx * 10, s.y + py + dy * 10);
    ctx.moveTo(s.x - px - dx * 10, s.y - py - dy * 10);
    ctx.lineTo(s.x - px + dx * 10, s.y - py + dy * 10);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, particles) {
  ctx.save();
  for (const p of particles) {
    ctx.fillStyle = `rgba(${p.color},${Math.max(0, p.life / p.max) * 0.8})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.life / p.max), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSpeedLines(ctx, player) {
  const speed = Math.abs(player.speed);
  if (speed < 400) return;
  const strength = Math.min(1, (speed - 400) / 180);
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.22 * strength})`;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  let seed = (performance.now() / 90) | 0;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const dir = Math.atan2(player.vy, player.vx);
  for (let i = 0; i < 14; i++) {
    const side = rnd() > 0.5 ? 1 : -1;
    const across = side * (300 + rnd() * 320);
    const along = (rnd() - 0.5) * 700;
    const cx = 640 + Math.cos(dir) * along - Math.sin(dir) * across;
    const cy = 360 + Math.sin(dir) * along + Math.cos(dir) * across;
    const len = 26 + rnd() * 50 * strength;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(dir) * len, cy + Math.sin(dir) * len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVignette(ctx) {
  const g = ctx.createRadialGradient(640, 360, 320, 640, 360, 720);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

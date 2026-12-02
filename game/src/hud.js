// HUD — everything drawn on top of the world: lap counter, speed, position,
// lap times, countdown lights, messages, menus and the results screen. The
// interface stays at the edges so the road is never covered.
const VIEW_W = 1280;
const VIEW_H = 720;

export function formatTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,14,18,0.72)';
  ctx.beginPath();
  ctx.moveTo(x + 10, y);
  ctx.lineTo(x + w - 10, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + 10);
  ctx.lineTo(x + w, y + h - 10);
  ctx.quadraticCurveTo(x + w, y + h, x + w - 10, y + h);
  ctx.lineTo(x + 10, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - 10);
  ctx.lineTo(x, y + 10);
  ctx.quadraticCurveTo(x, y, x + 10, y);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,237,224,0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawHud(ctx, state) {
  const race = state.race;
  const player = state.player;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Top-left: lap counter and lap times.
  panel(ctx, 16, 14, 268, 108);
  ctx.fillStyle = '#f2ede0';
  ctx.textAlign = 'left';
  ctx.font = 'bold 30px system-ui, sans-serif';
  const lapLabel = player.finished ? 'FINISH' : `LAP ${Math.min(race.totalLaps, Math.max(1, player.lap))}/${race.totalLaps}`;
  ctx.fillText(lapLabel, 32, 52);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#c9c2b2';
  ctx.fillText(`LAST  ${formatTime(player.lapTimes[player.lapTimes.length - 1])}`, 32, 80);
  ctx.fillText(`BEST  ${formatTime(player.bestLap)}`, 32, 104);

  // Top-right: position and speed.
  panel(ctx, VIEW_W - 284, 14, 268, 108);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${ordinal(race.position)}  /  ${race.cars.length}`, VIEW_W - 32, 52);
  ctx.fillStyle = '#f2ede0';
  ctx.font = 'bold 40px system-ui, sans-serif';
  const kmh = Math.round(Math.abs(player.speed) * 0.42);
  ctx.fillText(`${kmh}`, VIEW_W - 92, 104);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#c9c2b2';
  ctx.fillText('km/h', VIEW_W - 32, 104);

  // Bottom-left: race clock and gap to the car ahead.
  panel(ctx, 16, VIEW_H - 62, 268, 48);
  ctx.textAlign = 'left';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillStyle = '#f2ede0';
  ctx.fillText(`TIME ${formatTime(race.elapsed)}`, 32, VIEW_H - 32);
  if (race.position > 1 && race.gapAhead != null) {
    ctx.fillStyle = '#c9c2b2';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`+${race.gapAhead.toFixed(1)}s ahead`, 170, VIEW_H - 32);
  }
  if (race.position > 1 && race.gapAhead != null) {
    ctx.fillStyle = '#c9c2b2';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`+${race.gapAhead.toFixed(1)}s ahead`, 170, VIEW_H - 32);
  }

  // Centre messages.
  if (race.message) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillStyle = race.messageColor || '#ffd34d';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    ctx.fillText(race.message, VIEW_W / 2, 190);
    ctx.shadowBlur = 0;
  }
  if (player.wrongWay && race.phase === 'racing') {
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillStyle = '#ff5a45';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 10;
    ctx.fillText('WRONG WAY!', VIEW_W / 2, 250);
    ctx.shadowBlur = 0;
  }
  if (race.phase === 'racing' && player.lap === race.totalLaps && !player.finished) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = '#f2ede0';
    ctx.fillText('FINAL LAP', VIEW_W / 2, 240);
  }

  // Countdown lights.
  if (race.phase === 'countdown') {
    drawCountdown(ctx, race.countdown);
  }

  // Paused overlay.
  if (race.phase === 'paused') {
    dim(ctx);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2ede0';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, 330);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#c9c2b2';
    ctx.fillText('Press P to resume — R to restart', VIEW_W / 2, 375);
  }
  ctx.restore();
}

function drawCountdown(ctx, countdown) {
  // Three red lights, then green. `countdown` counts down from 3.
  const lights = 3;
  const cy = 300;
  const cx = VIEW_W / 2;
  const lit = countdown > 2 ? 0 : countdown > 1 ? 1 : countdown > 0 ? 2 : 3;
  for (let i = 0; i < lights; i++) {
    const x = cx + (i - 1) * 74;
    ctx.beginPath();
    ctx.arc(x, cy, 28, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,14,18,0.75)';
    ctx.fill();
    ctx.fillStyle = i < lit ? '#ff3b2e' : '#3a2020';
    ctx.beginPath();
    ctx.arc(x, cy, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,237,224,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (lit === 3) {
    ctx.fillStyle = '#37d67a';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO!', cx, cy + 110);
  } else {
    ctx.fillStyle = '#f2ede0';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GET READY', cx, cy + 96);
  }
}

function dim(ctx) {
  ctx.fillStyle = 'rgba(8,10,14,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

// Title screen: name, track, controls, and a big START button (mouse or Enter).
export function drawMenu(ctx, state) {
  dim(ctx);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('EMBER COAST', VIEW_W / 2, 170);
  ctx.fillStyle = '#f2ede0';
  ctx.fillText('GRAND PRIX', VIEW_W / 2, 240);
  ctx.fillStyle = '#e8402f';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('— CINDER BAY LOOP · 3 LAPS · 4 CARS —', VIEW_W / 2, 290);
  ctx.fillStyle = '#c9c2b2';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Brake early, carry speed through the hairpin, and hold off Milo, Sable and Fern.', VIEW_W / 2, 340);
  ctx.fillText('Arrows / WASD to drive · Space to handbrake-drift · P pause · R restart · M mute', VIEW_W / 2, 372);

  // Start button.
  const bw = 300;
  const bh = 64;
  const bx = VIEW_W / 2 - bw / 2;
  const by = 420;
  const hover = state.mouse.x >= bx && state.mouse.x <= bx + bw && state.mouse.y >= by && state.mouse.y <= by + bh;
  ctx.fillStyle = hover ? '#ff5a45' : '#e8402f';
  ctx.beginPath();
  ctx.moveTo(bx + 12, by);
  ctx.lineTo(bx + bw - 12, by);
  ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + 12);
  ctx.lineTo(bx + bw, by + bh - 12);
  ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - 12, by + bh);
  ctx.lineTo(bx + 12, by + bh);
  ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - 12);
  ctx.lineTo(bx, by + 12);
  ctx.quadraticCurveTo(bx, by, bx + 12, by);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('START RACE', VIEW_W / 2, by + 42);
  ctx.fillStyle = '#8b939e';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('or press Enter — click the button or the track to begin', VIEW_W / 2, by + 100);
  ctx.restore();
  return { x: bx, y: by, w: bw, h: bh };
}

// Results screen after the finish line.
export function drawResults(ctx, state) {
  dim(ctx);
  const race = state.race;
  const player = state.player;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(race.position === 1 ? 'YOU WIN!' : 'RACE OVER', VIEW_W / 2, 150);
  ctx.fillStyle = '#f2ede0';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText(`You finished ${ordinal(race.position)} — ${formatTime(player.finishTime)}`, VIEW_W / 2, 200);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#c9c2b2';
  ctx.fillText(`Best lap ${formatTime(player.bestLap)}  ·  Cinder Bay Loop`, VIEW_W / 2, 238);

  // Standings table.
  const rows = [...race.cars].sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
  const tableX = VIEW_W / 2 - 260;
  const tableY = 290;
  panel(ctx, tableX, tableY, 520, 44 + rows.length * 38);
  ctx.textAlign = 'left';
  ctx.font = 'bold 20px system-ui, sans-serif';
  rows.forEach((car, i) => {
    const y = tableY + 40 + i * 38;
    ctx.fillStyle = car.isPlayer ? '#ffd34d' : '#f2ede0';
    ctx.fillText(`${ordinal(i + 1)}`, tableX + 24, y);
    ctx.fillText(`${car.name}  #${car.number}`, tableX + 110, y);
    ctx.textAlign = 'right';
    ctx.fillText(car.finishTime != null ? formatTime(car.finishTime) : 'racing…', tableX + 496, y);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c9c2b2';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Press R or click to race again', VIEW_W / 2, tableY + 44 + rows.length * 38 + 44);
  ctx.restore();
}

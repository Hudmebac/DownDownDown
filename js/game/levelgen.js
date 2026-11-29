import { CHUNK_H, VIEW } from './config.js';
import { TAU, clamp, makeRng, rand } from '../core/utils.js';

const LEFT = 54;
const RIGHT = VIEW.w - 54;

class Builder {
  constructor(seed, index, tier) {
    this.rng = makeRng(seed + index * 7919);
    this.index = index;
    this.tier = tier;
    this.cy = index * CHUNK_H;
    this.platforms = [];
    this.hazards = [];
    this.pickups = [];
    this.decor = [];
  }

  plat(x, y, w, type = 'solid', opts = {}) {
    const rng = this.rng;
    const width = clamp(w, 70, VIEW.w - 100);
    let range = opts.range || 0;
    let px = clamp(x, LEFT - 20, RIGHT - width + 20);
    let kind = type;

    // Two unbreakable ledges stacked one over the other read as a wall and skip
    // the side-to-side play, so a newcomer is nudged clear of every solid shelf
    // in its row at once (clearing one can land it on the next). With no room
    // left on the screen it becomes breakable instead.
    if (kind === 'solid' || kind === 'bounce') {
      const stacked = (at) => this.platforms.filter((p) => {
        if (p.type !== 'solid' && p.type !== 'bounce') return false;
        const dy = Math.abs(p.y - y);
        if (dy < 24 || dy > 168) return false;
        const pRange = p.range || 0;
        const overlap = Math.min(at + width, p.x + p.w + pRange) - Math.max(at, p.x - pRange);
        return overlap > Math.min(width, p.w) * 0.45;
      });
      const band = stacked(px);
      if (band.length) {
        const leftEdge = Math.min(...band.map((p) => p.x - (p.range || 0)));
        const rightEdge = Math.max(...band.map((p) => p.x + p.w + (p.range || 0)));
        const options = rightEdge - leftEdge > VIEW.w / 2
          ? [leftEdge - width - 26, rightEdge + 26]
          : [rightEdge + 26, leftEdge - width - 26];
        const spot = options.find((at) => at >= LEFT - 20 && at + width <= RIGHT + 20 && !stacked(at).length);
        if (spot === undefined) kind = 'crumble';
        else px = spot;
      }
    }
    if (range) range = Math.max(0, Math.min(range, px - (LEFT - 20), RIGHT + 20 - (px + width)));

    this.platforms.push({
      x: px,
      y,
      w: width,
      h: 14,
      type: kind,
      broken: false,
      timer: 0,
      shake: 0,
      squash: 0,
      vx: opts.vx || 0,
      originX: px,
      range,
      speed: opts.speed || 1,
      phase: opts.phase ?? rng.range(0, TAU),
    });
  }

  spike(x, y, w, dir = 'up') {
    const h = 17;
    this.hazards.push({ type: 'spike', x, y: dir === 'up' ? y - h : y, w, h, dir });
  }

  saw(x, y, r = 20, opts = {}) {
    this.hazards.push({
      type: 'saw',
      x,
      y,
      r,
      baseX: x,
      baseY: y,
      amp: opts.amp || 0,
      axis: opts.axis || 'x',
      speed: opts.speed || 1.3,
      phase: opts.phase ?? this.rng.range(0, TAU),
      angle: 0,
    });
  }

  laser(x, y, w, opts = {}) {
    this.hazards.push({
      type: 'laser',
      x,
      y,
      w,
      h: 12,
      period: opts.period || 3.4,
      onTime: opts.onTime || 1.1,
      warnTime: opts.warnTime || 0.6,
      phase: opts.phase || 0,
      state: 'off',
      timer: 0,
      active: false,
    });
  }

  // A wall-mounted beam. Always short enough to leave a wide walk-through lane.
  beam(y, opts = {}) {
    const w = clamp(opts.w || this.rng.range(160, 220), 130, VIEW.w - 420);
    const fromLeft = opts.side === undefined ? this.rng.chance(0.5) : opts.side === 'left';
    const x = fromLeft ? LEFT - 12 : RIGHT + 12 - w;
    this.laser(x, y, w, opts);
    return { x, w, fromLeft, openX: fromLeft ? VIEW.w - 130 : 130 };
  }

  crusher(x, y, w, h, opts = {}) {
    this.hazards.push({
      type: 'crusher',
      x,
      y,
      w,
      h,
      baseY: y,
      range: opts.range || 150,
      period: opts.period || 3,
      phase: opts.phase || 0,
      offset: 0,
      warn: 0,
    });
  }

  gloom(x, y) {
    this.hazards.push({ type: 'gloom', x, y, w: 30, h: 30, vx: 0, vy: 0, t: rand(0, 6), homeX: x, homeY: y });
  }

  gem(x, y) {
    const px = clamp(x, LEFT, RIGHT);
    // Keep chains flowing downward: a gem that sits beside another at the same
    // height is dropped, so lines read as a descent instead of a row.
    const crowded = this.pickups.some(
      (p) => p.type === 'gem' && Math.abs(p.y - y) < 34 && Math.abs(p.x - px) < 82
    );
    if (crowded) return;
    this.pickups.push({ type: 'gem', x: px, y, baseY: y, r: 11, taken: false, t: this.rng.range(0, TAU) });
  }

  gemLine(x1, y1, x2, y2, n = 3) {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1);
      this.gem(clamp(x1 + (x2 - x1) * t, LEFT, RIGHT), y1 + (y2 - y1) * t);
    }
  }

  // A chain that is forgiving to follow but is not a centre line: it hangs off
  // one side and drifts back inward, so the drop asks for a little steering.
  gemSway(x, y, n, step, sway = 70, phase = 0) {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1);
      const px = x + Math.sin(phase + t * Math.PI * 1.25) * sway;
      this.gem(clamp(px, LEFT + 16, RIGHT - 16), y + i * step);
    }
  }

  gemArc(cx, cy, n, spread, height) {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const x = cx + (t - 0.5) * spread;
      const y = cy - Math.sin(t * Math.PI) * height;
      this.gem(clamp(x, LEFT, RIGHT), y);
    }
  }

  heart(x, y) {
    this.pickups.push({ type: 'heart', x, y, baseY: y, r: 14, taken: false, t: this.rng.range(0, TAU) });
  }

  power(x, y, kind) {
    this.pickups.push({ type: 'power', kind, x, y, baseY: y, r: 16, taken: false, t: this.rng.range(0, TAU) });
  }

  deco(kind, x, y, size = 1) {
    this.decor.push({ kind, x, y, size, seed: this.rng.range(0, 100) });
  }
}

// Magnet is weighted double in the general roll: spotting one is the best
// incentive to dive through a gem chain rather than drift past it.
function pickPower(b) {
  const kinds = ['magnet', 'magnet', 'shield', 'slow', 'glide'];
  return b.rng.pick(kinds);
}

// A pickup tucked under a ledge is a taunt: falling lands you on the shelf above
// it and there is no way down onto it. Anything inside a slab or within a slab's
// shadow is rejected.
function clearSpot(b, x, y) {
  for (const p of b.platforms) {
    if (x < p.x - 20 || x > p.x + p.w + 20) continue;
    const dy = y - p.y;
    // Close above the shelf edge already blocks the drop; under the slab itself
    // you would land on the ledge well before reaching the pickup.
    const underSlab = x > p.x + 18 && x < p.x + p.w - 18;
    if (dy > -6 && dy < (underSlab ? 150 : 96)) return false;
  }
  return !b.pickups.some((q) => q.type === 'power' && Math.abs(q.x - x) < 44 && Math.abs(q.y - y) < 44);
}

// Powers go on a ledge top (easy to see and grab) or in open air with a clear
// drop above them. If a chunk offers no such spot, the drop is skipped rather
// than left somewhere unreachable.
function placePower(b, kind) {
  const ledges = b.platforms.filter(
    (p) => !p.range && (p.type === 'solid' || p.type === 'bounce' || p.type === 'crumble') && p.w >= 110
  );
  if (ledges.length && b.rng.chance(0.55)) {
    for (let i = 0; i < 6; i++) {
      const p = b.rng.pick(ledges);
      const x = p.x + p.w * b.rng.range(0.25, 0.75);
      const y = p.y - 30;
      if (clearSpot(b, x, y)) {
        b.power(x, y, kind);
        return true;
      }
    }
  }
  const gems = b.pickups.filter((p) => p.type === 'gem');
  for (let i = 0; i < 8; i++) {
    const anchor = gems.length ? b.rng.pick(gems) : null;
    const x = anchor ? anchor.x : b.rng.range(LEFT + 80, RIGHT - 80);
    const y = anchor ? anchor.y - 44 : b.cy + b.rng.range(160, CHUNK_H - 200);
    if (clearSpot(b, x, y)) {
      b.power(clamp(x, LEFT + 26, RIGHT - 26), y, kind);
      return true;
    }
  }
  return false;
}

// Magnets get their own drop on top of the general roll: roughly one chunk in
// four carries one, on a ledge or hanging in a gem chain.
function magnetDrop(b) {
  if (!b.rng.chance(0.26)) return;
  placePower(b, 'magnet');
}

function pZigzag(b) {
  const rows = 4 + Math.min(3, Math.floor(b.tier / 2));
  const step = (CHUNK_H - 150) / rows;
  let side = b.rng.sign();
  for (let i = 0; i < rows; i++) {
    const y = b.cy + 90 + i * step;
    const w = b.rng.range(200, 265) - Math.min(50, b.tier * 5);
    const x = side > 0 ? b.rng.range(LEFT, LEFT + 90) : b.rng.range(RIGHT - w - 90, RIGHT - w);
    const type = b.tier > 2 && b.rng.chance(0.14) ? 'crumble' : 'solid';
    const moving = b.tier > 3 && b.rng.chance(0.18);
    b.plat(x, y, w, type, moving ? { range: b.rng.range(18, 46), speed: b.rng.range(0.7, 1.4) } : {});
    if (b.tier > 0 && b.rng.chance(0.3)) b.spike(x + w / 2 - 13, y, 26);
    // The chain lives out on the far side of the next ledge, then bends back
    // toward the middle: a lane to steer through, not a centre pipe.
    const laneX = side > 0 ? Math.min(RIGHT - 100, x + w + 150) : Math.max(LEFT + 100, x - 150);
    b.gemSway(laneX, y + 48, 2, 46, side > 0 ? -70 : 70, i * 0.6);
    side *= -1;
  }
  b.gemSway(VIEW.w * 0.36, b.cy + 30, 2, 44, 60, -0.4);
}

function pShaft(b) {
  const rows = 5;
  const step = (CHUNK_H - 130) / rows;
  for (let i = 0; i < rows; i++) {
    const y = b.cy + 80 + i * step;
    const w = b.rng.range(120, 175);
    const left = i % 2 === 0;
    const x = left ? b.rng.range(LEFT, LEFT + 50) : b.rng.range(RIGHT - w - 50, RIGHT - w);
    b.plat(x, y, w, 'solid');
    // Gems alternate lanes down the shaft, well clear of the centre saw.
    const lane = i % 2 === 0 ? VIEW.w * 0.68 : VIEW.w * 0.32;
    b.gemSway(lane, y + step * 0.42, 1, 46, 40, i * 0.9);
    if (b.tier > 0 && i % 2 === 1) {
      b.saw(VIEW.w / 2, y + step * 0.5, 19, { amp: b.rng.range(70, 130), speed: b.rng.range(0.8, 1.5) });
    }
  }
  b.gemSway(VIEW.w * 0.64, b.cy + 24, 2, 44, 62, 0.2);
  if (b.tier > 0) b.spike(b.rng.chance(0.5) ? LEFT + 30 : RIGHT - 90, b.cy + CHUNK_H - 110, 60);
}

function pCrumble(b) {
  const rows = 5;
  const step = (CHUNK_H - 140) / rows;
  let side = b.rng.sign();
  for (let i = 0; i < rows; i++) {
    const y = b.cy + 90 + i * step;
    const w = 150 - b.tier * 5;
    const x = side > 0 ? LEFT + b.rng.range(10, 70) : RIGHT - w - b.rng.range(10, 70);
    b.plat(x, y, Math.max(100, w), 'crumble');
    b.gem(x + w / 2, y - 46);
    side *= -1;
  }
  b.heart(VIEW.w / 2, b.cy + CHUNK_H - 130);
  b.gemSway(VIEW.w * 0.36, b.cy + 36, 3, 38, 72, -0.5);
}

function pSawAlley(b) {
  const rows = 3;
  for (let i = 0; i < rows; i++) {
    const y = b.cy + 140 + i * 195;
    const leftW = b.rng.range(210, 290);
    b.plat(LEFT - 10, y, leftW, 'solid');
    b.plat(RIGHT - leftW + 10, y, leftW, 'solid');
    b.saw(VIEW.w / 2, y - 40, 22, { axis: 'x', amp: b.rng.range(90, 150), speed: b.rng.range(0.9, 1.6) });
    // The open lane between the two ledges is wide, so the chain hangs under
    // one ledge and bends back inward instead of stacking on the centreline.
    const lane = i % 2 === 0 ? VIEW.w * 0.3 : VIEW.w * 0.7;
    b.gemSway(lane, y + 20, 2, 44, 70, i * 1.1);
    if (b.tier > 2) b.spike(LEFT + leftW - 60, y, 34);
  }
  b.gemSway(VIEW.w * 0.6, b.cy + 34, 3, 34, 70, 0.8);
}

// Alternating side ledges with a wall-mounted beam between them. Later tiers
// shorten the beam cycle and set one shelf sweeping, tightening the same lane.
function pBeamGates(b) {
  const rows = 4;
  const step = (CHUNK_H - 160) / rows;
  for (let i = 0; i < rows; i++) {
    const y = b.cy + 100 + i * step;
    const w = b.rng.range(160, 210);
    const left = i % 2 === 0;
    b.plat(left ? LEFT : RIGHT - w, y, w, 'solid', b.tier > 5 && i % 2 ? { range: 28, speed: 0.8 } : {});
    if (i === rows - 1) break;
    const gateY = y + step * 0.55;
    const gate = b.beam(gateY, {
      side: left ? 'left' : 'right',
      w: b.rng.range(170, 230),
      phase: b.rng.range(0, 2),
      period: 3.6 - Math.min(1.1, b.tier * 0.1),
    });
    b.gem(gate.openX, gateY + 16);
    // second gem pulls toward the middle from the open lane
    if (b.rng.chance(0.6)) b.gem(gate.openX > VIEW.w / 2 ? gate.openX - 92 : gate.openX + 92, gateY - 12);
  }
  b.gemSway(VIEW.w * 0.4, b.cy + 26, 3, 32, 64, -0.3);
}

function pBounce(b) {
  const base = b.cy + CHUNK_H - 190;
  b.plat(VIEW.w / 2 - 90, base, 180, 'bounce');
  b.gemArc(VIEW.w / 2, base - 200, 5, 260, 70);
  b.plat(LEFT + 20, b.cy + 130, 190, 'solid');
  b.plat(RIGHT - 210, b.cy + 300, 190, 'solid');
  b.gemLine(LEFT + 110, b.cy + 90, VIEW.w / 2 - 90, base - 40, 3);
  if (b.tier > 1) b.saw(VIEW.w / 2 + 150, b.cy + 420, 20, { axis: 'y', amp: 90, speed: 1.1 });
  b.gem(VIEW.w / 2, base - 60);
}

function pIslands(b) {
  const rng = b.rng;
  const count = 6 + Math.min(3, b.tier);
  const gap = (CHUNK_H - 160) / count;
  for (let i = 0; i < count; i++) {
    const y = b.cy + 90 + i * gap;
    const w = rng.range(105, 165);
    const x = rng.range(LEFT, RIGHT - w);
    b.plat(x, y, w, rng.chance(0.18) ? 'crumble' : 'solid');
    b.gem(x + w / 2, y - 52);
    if (i % 2 === 1 && b.tier > 0) {
      const hx = x + w / 2 + rng.sign() * rng.range(80, 150);
      b.spike(clamp(hx - 15, LEFT, RIGHT - 30), y + 40, 30);
    }
  }
  if (b.tier > 2) b.gloom(rng.range(LEFT + 60, RIGHT - 60), b.cy + 360);
  b.gemLine(VIEW.w / 2, b.cy + 30, VIEW.w / 2, b.cy + 100, 2);
}

function pGemfall(b) {
  const rng = b.rng;
  b.plat(VIEW.w / 2 - 110, b.cy + CHUNK_H - 150, 220, 'solid');
  b.plat(LEFT, b.cy + 120, 150, 'solid');
  b.plat(RIGHT - 150, b.cy + 300, 150, 'solid');
  // Arcs alternate between the left and right thirds so the bonus is never a
  // straight drop down the middle.
  for (let i = 0; i < 3; i++) {
    const lane = i % 2 === 0 ? VIEW.w * 0.33 : VIEW.w * 0.67;
    b.gemArc(lane + rng.range(-60, 60), b.cy + 170 + i * 140, 4, 220, 60);
  }
  if (b.tier > 1) b.saw(VIEW.w / 2, b.cy + 400, 24, { axis: 'x', amp: 200, speed: 0.55 });
  if (b.tier > 3) b.gloom(VIEW.w / 2, b.cy + 240);
  if (b.tier > 2) b.spike(VIEW.w / 2 - 20, b.cy + CHUNK_H - 150, 40);
}

function pSwitchback(b) {
  const rows = 5;
  const step = (CHUNK_H - 160) / rows;
  let side = b.rng.sign();
  for (let i = 0; i < rows; i++) {
    const y = b.cy + 105 + i * step;
    const w = b.rng.range(190, 250);
    const x = side > 0 ? LEFT + b.rng.range(6, 46) : RIGHT - w - b.rng.range(6, 46);
    const type = i === 2 && b.tier > 4 ? 'crumble' : 'solid';
    b.plat(x, y, w, type, i % 2 === 0 && b.tier > 5 ? { range: b.rng.range(20, 40), speed: 0.9 } : {});
    b.gem(x + w * 0.5, y - 48);
    b.gem(x + w * 0.5 + side * 40, y - 86);
    if (b.tier > 2 && b.rng.chance(0.35)) b.spike(x + w * 0.5 - 12, y, 24);
    side *= -1;
  }
  b.gemArc(VIEW.w / 2 + b.rng.sign() * 130, b.cy + CHUNK_H - 180, 3, 220, 40);
}

function pFunnel(b) {
  const rows = 6;
  const step = (CHUNK_H - 140) / rows;
  for (let i = 0; i < rows; i++) {
    const y = b.cy + 90 + i * step;
    const w = b.rng.range(120, 175);
    const left = i % 2 === 0;
    b.plat(left ? LEFT : RIGHT - w, y, w, 'solid');
    const innerX = left ? LEFT + w + 40 : RIGHT - w - 40;
    b.gem(clamp(innerX, LEFT, RIGHT), y - 30);
    if (i % 3 === 2 && b.tier > 3) {
      b.saw(VIEW.w / 2 + b.rng.range(-50, 50), y + step * 0.42, 18, { axis: 'x', amp: 80, speed: 1.2 });
    }
  }
  b.gemLine(VIEW.w / 2, b.cy + 36, VIEW.w / 2, b.cy + 96, 2);
}

function pCascade(b) {
  const cols = 7;
  const step = (CHUNK_H - 170) / cols;
  for (let i = 0; i < cols; i++) {
    const y = b.cy + 95 + i * step;
    const t = i / (cols - 1);
    const x = LEFT + 70 + (Math.sin(t * Math.PI * 2) * 0.5 + 0.5) * (RIGHT - LEFT - 220);
    const w = b.rng.range(120, 165);
    const px = clamp(x, LEFT, RIGHT - w);
    b.plat(px, y, w, 'solid');
    b.gem(px + w / 2, y - 44);
  }
  b.gemArc(VIEW.w / 2 + b.rng.sign() * 140, b.cy + CHUNK_H - 230, 2, 240, 50);
  if (b.tier > 4) b.saw(VIEW.w / 2, b.cy + CHUNK_H - 320, 20, { amp: 120, speed: 0.9 });
}

// Ledges pinned to the screen edges, so the sides are not an empty lane to
// float down. Each shelf carries its own short gem chain, which is what pulls
// the player left and right instead of down the middle.
function sideShelves(b) {
  if (!b.rng.chance(0.9)) return;
  const rows = 2 + b.rng.int(1, 3) + (b.tier > 4 ? 1 : 0);
  const step = CHUNK_H / (rows + 1);
  let side = b.rng.sign();
  for (let i = 0; i < rows; i++) {
    const y = b.cy + step * (i + 1) + b.rng.range(-26, 26);
    const w = b.rng.range(120, 190);
    const x = side > 0 ? LEFT : RIGHT - w;
    const crowded = b.platforms.some((p) => Math.abs(p.y - y) < 30 && p.x < x + w && p.x + p.w > x);
    if (!crowded) {
      b.plat(x, y, w, 'solid');
      if (b.rng.chance(0.3)) b.gemSway(side > 0 ? x + w - 36 : x + 36, y - 104, 2, 44, side > 0 ? 58 : -58, 0.3);
      if (b.tier > 2 && b.rng.chance(0.3)) b.spike(side > 0 ? x + w - 46 : x + 16, y, 30);
    }
    side *= -1;
  }
}

// A ledge right at the foot of the chunk, on whichever side the layout left
// open, with a chain curving back toward the middle.
function bottomShelf(b) {
  if (!b.rng.chance(0.3)) return;
  const left = b.rng.chance(0.5);
  const w = b.rng.range(140, 210);
  const x = left ? LEFT + 6 : RIGHT - w - 6;
  const y = b.cy + CHUNK_H - b.rng.range(46, 78);
  const crowded = b.platforms.some((p) => Math.abs(p.y - y) < 26 && p.x < x + w && p.x + p.w > x);
  if (crowded) return;
  b.plat(x, y, w, 'solid');
  b.gemSway(left ? x + w * 0.62 : x + w * 0.38, y - 124, 2, 40, 52, left ? 0.2 : -0.2);
}

// Ledges that sweep sideways across the screen, so some descents are a timing
// problem and ask for horizontal play rather than a straight drop.
function driftLedges(b) {
  const want = 1 + (b.tier > 5 ? 1 : 0);
  let placed = 0;
  for (let attempt = 0; attempt < 8 && placed < want; attempt++) {
    const y = b.cy + b.rng.range(110, CHUNK_H - 130);
    if (b.platforms.some((p) => Math.abs(p.y - y) < 52)) continue;
    const w = b.rng.range(130, 185);
    const amp = b.rng.range(110, 200);
    const minX = LEFT + 10;
    const maxX = RIGHT - w - 10;
    const origin = clamp(VIEW.w / 2 - w / 2 + b.rng.range(-120, 120), minX + amp, maxX - amp);
    b.plat(origin, y, w, 'solid', { range: amp, speed: b.rng.range(0.45, 0.75) });
    placed += 1;
  }
  if (placed) return;
  // A packed chunk gets no extra ledge, so one of its own shelves starts
  // sweeping instead — every chunk should feel the sideways movement.
  let best = null;
  let bestRoom = 0;
  for (const p of b.platforms) {
    if (p.type !== 'solid' || p.range || p.w < 120) continue;
    const room = Math.min(p.x - (LEFT - 20), RIGHT + 20 - (p.x + p.w));
    if (room > bestRoom) {
      best = p;
      bestRoom = room;
    }
  }
  if (!best || bestRoom < 50) return;
  best.originX = best.x;
  best.range = Math.min(b.rng.range(80, 150), bestRoom);
  best.speed = b.rng.range(0.5, 0.8);
}

const PATTERNS = [
  { fn: pZigzag, weight: () => 3, min: 0 },
  { fn: pShaft, weight: () => 2.4, min: 0 },
  { fn: pCrumble, weight: (t) => (t > 1 ? 1.6 : 0.5), min: 0 },
  { fn: pSawAlley, weight: (t) => (t > 1 ? 2 : 0.8), min: 1 },
  { fn: pBeamGates, weight: (t) => (t > 4 ? 3.4 : t > 2 ? 2 : 0.4), min: 1 },
  { fn: pBounce, weight: () => 0.9, min: 0 },
  { fn: pIslands, weight: () => 2, min: 0 },
  { fn: pGemfall, weight: (t) => (t > 2 ? 1.6 : 0.7), min: 0 },
  { fn: pSwitchback, weight: () => 1.7, min: 2 },
  { fn: pFunnel, weight: () => 1.5, min: 3 },
  { fn: pCascade, weight: () => 1.4, min: 4 },
];

export function pathExists(platforms, startY, endY) {
  const nodes = platforms.filter((p) => !p.broken && p.y >= startY - 40 && p.y <= endY + 40);
  if (nodes.length < 2) return false;
  const start = nodes.filter((p) => p.y <= startY + 200);
  if (!start.length) return false;
  const seen = new Set(start);
  let frontier = start;
  const goalY = endY - 110;
  while (frontier.length) {
    const next = [];
    for (const a of frontier) {
      if (a.y >= goalY) return true;
      for (const b of nodes) {
        if (seen.has(b)) continue;
        const dy = b.y - a.y;
        if (dy < -70 || dy > 300) continue;
        const gap = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
        const reach = 340 + Math.max(0, dy) * 0.55;
        if (gap > reach) continue;
        seen.add(b);
        next.push(b);
      }
    }
    frontier = next;
  }
  return false;
}

function clearHazardsNear(b, x, y, w) {
  b.hazards = b.hazards.filter((h) => {
    const hw = h.w || (h.r ? h.r * 2 : 30);
    const hx = h.x - (h.r || 0);
    const xOverlap = hx < x + w + 24 && hx + hw > x - 24;
    const yOverlap = h.y > y - 90 && h.y < y + 36;
    return !(xOverlap && yOverlap);
  });
}

// Guarantees a physical route down the chunk. Most chunks pass untouched;
// a centre ladder is only added when the generated layout has a real gap.
function ensurePath(b) {
  if (pathExists(b.platforms, b.cy, b.cy + CHUNK_H)) return false;
  const spots = [80, 260, 440, 600];
  const w = 190;
  const x = VIEW.w / 2 - w / 2;
  for (const off of spots) {
    const y = b.cy + off;
    const overlaps = b.platforms.some(
      (p) => Math.abs(p.y - y) < 26 && p.x < x + w && p.x + p.w > x
    );
    if (!overlaps) {
      b.plat(x, y, w, 'solid');
      clearHazardsNear(b, x, y, w);
    }
  }
  return true;
}

export function buildChunk(seed, index, tier) {
  const b = new Builder(seed, index, tier);
  const pool = PATTERNS.filter((p) => tier >= p.min);
  let total = 0;
  for (const p of pool) total += p.weight(tier);
  let roll = b.rng.next() * total;
  let chosen = pool[0].fn;
  for (const p of pool) {
    roll -= p.weight(tier);
    if (roll <= 0) {
      chosen = p.fn;
      break;
    }
  }
  chosen(b);

  if (index >= 2 && b.hazards.length === 0) {
    b.saw(VIEW.w / 2, b.cy + b.rng.range(250, CHUNK_H - 250), 20, { amp: 110, speed: 1.1 });
  }

  const catchY = b.cy + CHUNK_H - 96;
  const hasCatch = b.platforms.some((p) => p.y > catchY - 40 && p.y < b.cy + CHUNK_H - 20);
  if (!hasCatch) {
    // The chunk-bottom catch is deliberately off-centre: the exit is a lane,
    // not a bullseye in the middle of the screen.
    const w = b.rng.range(170, 250);
    const side = b.rng.sign();
    const span = Math.max(40, VIEW.w * 0.5 - w - LEFT - 20);
    const x = side > 0
      ? LEFT + b.rng.range(20, span)
      : RIGHT - w - b.rng.range(20, span);
    b.plat(x, catchY, w, 'solid');
  }

  ensurePath(b);
  sideShelves(b);
  bottomShelf(b);
  driftLedges(b);

  if (b.rng.chance(0.16)) placePower(b, pickPower(b));
  magnetDrop(b);
  if (b.rng.chance(0.1)) b.heart(b.rng.range(LEFT + 60, RIGHT - 60), b.cy + b.rng.range(140, CHUNK_H - 180));

  for (let i = 0; i < 3; i++) {
    const side = b.rng.chance(0.5) ? 'left' : 'right';
    const kind = b.rng.pick(['crystal', 'vine', 'pipe', 'shard', 'mushroom']);
    b.deco(kind, side === 'left' ? b.rng.range(6, 48) : b.rng.range(VIEW.w - 48, VIEW.w - 6), b.cy + b.rng.range(0, CHUNK_H), b.rng.range(0.7, 1.5));
  }

  return {
    platforms: b.platforms,
    hazards: b.hazards,
    pickups: b.pickups,
    decor: b.decor,
    tier,
  };
}

export function tierForDepth(depthM) {
  return clamp(Math.floor(depthM / 110), 0, 14);
}

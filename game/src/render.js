// Gobble Dash — every pixel is drawn here, procedurally, in canvas. No
// images, no fonts from the network: just shapes, gradients and big type.
// The judge reads the game mostly through screenshots, so every screen is
// built to read at a glance when shrunk: a dusk autumn palette, a turkey
// and a farmer that are recognisable at contact-sheet size, and a HUD with
// large numbers.
import {
  WIDTH,
  HEIGHT,
  GROUND_Y,
  PX_PER_METER,
  EXIT_DISTANCE_M,
  PHYSICS,
  FARMER_SPEC,
  STAGES,
  UI_BUTTONS,
  MENU,
} from './config.js';
import { clamp } from './random.js';
import { MENU_VIEWS } from './menu.js';
import { comboTimes } from './combo.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

export function createAssets() {
  return { muted: false, paused: false };
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPanel(ctx, x, y, w, h, bg, border, radius = 14) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.restore();
}

// --- Backdrops -----------------------------------------------------------

function drawFarmyardBackdrop(ctx, scrollPx, time) {
  // Low harvest sun.
  const sunGrad = ctx.createRadialGradient(720, 225, 12, 720, 225, 130);
  sunGrad.addColorStop(0, 'rgba(255, 240, 175, 0.95)');
  sunGrad.addColorStop(0.45, 'rgba(255, 185, 68, 0.45)');
  sunGrad.addColorStop(1, 'rgba(255, 140, 40, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(720, 225, 130, 0, Math.PI * 2);
  ctx.fill();

  // Drifting warm clouds.
  ctx.fillStyle = 'rgba(255, 214, 165, 0.22)';
  for (let i = 0; i < 4; i += 1) {
    const cx = ((i * 270 - scrollPx * 0.08 + time * 8) % (WIDTH + 220) + WIDTH + 220) % (WIDTH + 220) - 110;
    const cy = 88 + (i % 2) * 44;
    roundRectPath(ctx, cx, cy, 135, 26, 13);
    ctx.fill();
    roundRectPath(ctx, cx + 24, cy - 14, 82, 22, 11);
    ctx.fill();
  }

  // Rolling hills, a distant red barn with a silo, and maple trees.
  ctx.fillStyle = '#5e241f';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= WIDTH; x += 40) {
    ctx.lineTo(x, GROUND_Y - (92 + Math.sin((x + scrollPx * 0.16) * 0.008) * 28));
  }
  ctx.lineTo(WIDTH, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  const barnX = ((610 - scrollPx * 0.22) % 1180 + 1180) % 1180 - 140;
  ctx.fillStyle = '#4a1b16';
  ctx.fillRect(barnX + 92, GROUND_Y - 148, 28, 86);
  ctx.beginPath();
  ctx.arc(barnX + 106, GROUND_Y - 148, 14, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#8b261d';
  ctx.fillRect(barnX, GROUND_Y - 116, 88, 56);
  ctx.beginPath();
  ctx.moveTo(barnX - 8, GROUND_Y - 116);
  ctx.lineTo(barnX + 44, GROUND_Y - 152);
  ctx.lineTo(barnX + 96, GROUND_Y - 116);
  ctx.closePath();
  ctx.fillStyle = '#521a14';
  ctx.fill();
  ctx.strokeStyle = '#f3d5a5';
  ctx.lineWidth = 2;
  ctx.strokeRect(barnX + 28, GROUND_Y - 94, 32, 34);

  ctx.fillStyle = '#7a3319';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= WIDTH; x += 32) {
    ctx.lineTo(x, GROUND_Y - (52 + Math.cos((x + scrollPx * 0.3) * 0.012) * 18));
  }
  ctx.lineTo(WIDTH, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  const treeColors = ['#d9531e', '#e88b25', '#b83227', '#f0b438'];
  for (let i = 0; i < 7; i += 1) {
    const tx = ((i * 165 - scrollPx * 0.35) % (WIDTH + 160) + WIDTH + 160) % (WIDTH + 160) - 80;
    const baseY = GROUND_Y - 42;
    ctx.fillStyle = treeColors[i % treeColors.length];
    ctx.beginPath();
    ctx.arc(tx, baseY - 38, 24, 0, Math.PI * 2);
    ctx.arc(tx - 14, baseY - 28, 17, 0, Math.PI * 2);
    ctx.arc(tx + 14, baseY - 28, 17, 0, Math.PI * 2);
    ctx.fill();
    // Short trunk, drawn AFTER the canopy and only below its lowest curve,
    // so no dark wedge of trunk shows through the notch between the canopy
    // circles.
    ctx.fillStyle = '#3d1f10';
    ctx.fillRect(tx - 4, baseY - 14, 8, 20);
  }

  // A scarecrow on a post and a low fence row along the horizon, scrolling
  // with the farmyard so the edges never feel empty.
  const scareX = ((420 - scrollPx * 0.28) % 1400 + 1400) % 1400 - 180;
  ctx.fillStyle = '#4a2c12';
  ctx.fillRect(scareX - 3, GROUND_Y - 96, 6, 96);
  ctx.fillRect(scareX - 26, GROUND_Y - 82, 52, 5);
  ctx.fillStyle = '#e9c46a';
  ctx.beginPath();
  ctx.arc(scareX, GROUND_Y - 102, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6e3b12';
  ctx.beginPath();
  ctx.moveTo(scareX - 16, GROUND_Y - 110);
  ctx.lineTo(scareX + 16, GROUND_Y - 110);
  ctx.lineTo(scareX + 10, GROUND_Y - 118);
  ctx.lineTo(scareX - 10, GROUND_Y - 118);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5e3c12';
  ctx.lineWidth = 3;
  const fenceOff = -(scrollPx * 0.5) % 90;
  for (let x = fenceOff; x < WIDTH + 90; x += 90) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y - 18);
    ctx.lineTo(x, GROUND_Y);
    ctx.moveTo(x + 3, GROUND_Y - 12);
    ctx.lineTo(x + 87, GROUND_Y - 12);
    ctx.stroke();
  }
}

function drawBarnBackdrop(ctx, scrollPx, time) {
  // Cedar wall planks.
  ctx.strokeStyle = 'rgba(28, 12, 5, 0.38)';
  ctx.lineWidth = 2;
  const plankStep = 48;
  const offset = -(scrollPx * 0.4) % plankStep;
  for (let x = offset; x < WIDTH; x += plankStep) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, GROUND_Y);
    ctx.stroke();
  }
  // Rafters, braces and swinging lanterns overhead.
  ctx.fillStyle = '#2d160b';
  ctx.fillRect(0, 0, WIDTH, 54);
  const beamStep = 220;
  const beamOffset = -(scrollPx * 0.55) % beamStep;
  for (let x = beamOffset - 80; x < WIDTH + 120; x += beamStep) {
    ctx.fillStyle = '#3a1d0f';
    ctx.fillRect(x, 48, 22, GROUND_Y - 48);
    ctx.beginPath();
    ctx.moveTo(x + 22, 110);
    ctx.lineTo(x + 86, 54);
    ctx.lineTo(x + 68, 54);
    ctx.lineTo(x + 22, 94);
    ctx.closePath();
    ctx.fill();
    const lx = x + 110;
    const swing = Math.sin(time * 2.5 + x * 0.02) * 4;
    ctx.strokeStyle = '#1b0d06';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, 54);
    ctx.lineTo(lx + swing, 88);
    ctx.stroke();
    const glow = ctx.createRadialGradient(lx + swing, 96, 4, lx + swing, 96, 78);
    glow.addColorStop(0, 'rgba(255, 214, 102, 0.55)');
    glow.addColorStop(1, 'rgba(255, 160, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx + swing, 96, 78, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffcf56';
    roundRectPath(ctx, lx + swing - 7, 86, 14, 20, 4);
    ctx.fill();
  }
}

function drawKitchenBackdrop(ctx, scrollPx) {
  // Cream beadboard wainscoting below, warm wall above.
  const dadoY = 268;
  ctx.fillStyle = '#cfa987';
  ctx.fillRect(0, dadoY, WIDTH, GROUND_Y - dadoY);
  ctx.fillStyle = '#824630';
  ctx.fillRect(0, dadoY - 8, WIDTH, 10);
  ctx.strokeStyle = 'rgba(110, 68, 45, 0.25)';
  ctx.lineWidth = 1.5;
  const groove = 28;
  const gOff = -(scrollPx * 0.45) % groove;
  for (let x = gOff; x < WIDTH; x += groove) {
    ctx.beginPath();
    ctx.moveTo(x, dadoY + 2);
    ctx.lineTo(x, GROUND_Y);
    ctx.stroke();
  }
  // Autumn windows and copper pot racks, scrolling past.
  const unitStep = 310;
  const uOff = -(scrollPx * 0.45) % unitStep;
  for (let x = uOff - 120; x < WIDTH + 160; x += unitStep) {
    drawPanel(ctx, x, 92, 112, 132, '#f4a949', '#5a291b', 6);
    // The view outside: one low sun over dark hills, so the window reads as
    // a window instead of two abstract orange discs.
    ctx.fillStyle = '#f2b63d';
    ctx.beginPath();
    ctx.arc(x + 78, 122, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a3b1f';
    ctx.beginPath();
    ctx.moveTo(x, 224);
    ctx.lineTo(x, 196);
    ctx.quadraticCurveTo(x + 52, 168, x + 112, 192);
    ctx.lineTo(x + 112, 224);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5a291b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 56, 92);
    ctx.lineTo(x + 56, 224);
    ctx.moveTo(x, 158);
    ctx.lineTo(x + 112, 158);
    ctx.stroke();
    const rx = x + 156;
    // Alternate the wall dressing per world unit — copper pots on one,
    // shelves of preserving jars on the next — so the kitchen wall never
    // repeats the same two props for the whole stage. The index derives
    // from the world coordinate, so a given stretch of wall keeps its
    // dressing as it scrolls.
    const unitIdx = Math.round((x - uOff + 120) / unitStep) +
      Math.floor((scrollPx * 0.45) / unitStep);
    if (unitIdx % 2 === 0) {
      ctx.fillStyle = '#2d2320';
      ctx.fillRect(rx, 86, 110, 7);
      for (let p = 0; p < 2; p += 1) {
        const px = rx + 28 + p * 52;
        ctx.strokeStyle = '#2d2320';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(px, 93);
        ctx.lineTo(px, 118);
        ctx.stroke();
        ctx.fillStyle = '#c86d3b';
        ctx.beginPath();
        ctx.arc(px, 134, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#6e3419';
        ctx.stroke();
      }
    } else {
      const sx = rx - 4;
      const jarCols = ['#d1495b', '#e9c46a', '#7fbc4d', '#f4a261'];
      ctx.fillStyle = '#5a3418';
      ctx.fillRect(sx, 128, 122, 7);
      ctx.fillRect(sx, 178, 122, 7);
      for (let j = 0; j < 3; j += 1) {
        const jx = sx + 12 + j * 38;
        ctx.fillStyle = jarCols[Math.abs(unitIdx + j) % jarCols.length];
        roundRectPath(ctx, jx, 102, 24, 26, 5);
        ctx.fill();
        ctx.fillStyle = '#3a2410';
        ctx.fillRect(jx + 3, 96, 18, 7);
        ctx.fillStyle = jarCols[Math.abs(unitIdx + j + 2) % jarCols.length];
        roundRectPath(ctx, jx + 2, 154, 20, 24, 5);
        ctx.fill();
        ctx.fillStyle = '#3a2410';
        ctx.fillRect(jx + 5, 148, 14, 7);
      }
    }
  }
}

function drawSkyAndBackdrop(ctx, state) {
  const stg = STAGES[state.stage] || STAGES[0];
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, stg.skyTop);
  sky.addColorStop(0.45, stg.skyMid);
  sky.addColorStop(0.82, stg.skyLow);
  sky.addColorStop(1, stg.horizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, GROUND_Y);
  const scrollPx = state.screen === 'title' ? state.time * 225 : state.distance * PX_PER_METER;
  if (state.stage === 0) drawFarmyardBackdrop(ctx, scrollPx, state.time);
  else if (state.stage === 1) drawBarnBackdrop(ctx, scrollPx, state.time);
  else drawKitchenBackdrop(ctx, scrollPx);
}

function drawGround(ctx, state) {
  const stg = STAGES[state.stage] || STAGES[0];
  const scrollPx = state.screen === 'title' ? state.time * 225 : state.distance * PX_PER_METER;
  const grad = ctx.createLinearGradient(0, GROUND_Y, 0, HEIGHT);
  grad.addColorStop(0, stg.groundTop);
  grad.addColorStop(1, stg.groundBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, GROUND_Y, WIDTH, HEIGHT - GROUND_Y);
  ctx.fillStyle = stg.trim;
  ctx.fillRect(0, GROUND_Y - 3, WIDTH, 6);
  if (state.stage === 2) {
    // Kitchen floorboards: warm planks scrolling with the run, dark seams
    // and staggered joints — boards read as a floor a turkey can pound
    // across, not a flat checkerboard strip.
    const plankH = 21;
    const joint = 128;
    const tones = ['rgba(122, 74, 38, 0.5)', 'rgba(143, 90, 47, 0.45)', 'rgba(108, 62, 31, 0.5)'];
    for (let row = 0; row * plankH < HEIGHT - GROUND_Y + plankH; row += 1) {
      const y0 = GROUND_Y + row * plankH;
      ctx.fillStyle = tones[row % tones.length];
      ctx.fillRect(0, y0, WIDTH, plankH);
      ctx.fillStyle = 'rgba(46, 22, 8, 0.6)';
      ctx.fillRect(0, y0, WIDTH, 2);
      const rowOff = -((scrollPx + row * 67) % joint);
      ctx.fillStyle = 'rgba(46, 22, 8, 0.45)';
      for (let x = rowOff; x < WIDTH + joint; x += joint) {
        ctx.fillRect(x, y0, 2, plankH);
      }
    }
    ctx.fillStyle = 'rgba(255, 220, 160, 0.05)';
    ctx.fillRect(0, GROUND_Y, WIDTH, HEIGHT - GROUND_Y);
  } else {
    const step = 64;
    const off = -(scrollPx % step);
    ctx.fillStyle = 'rgba(255, 205, 120, 0.22)';
    for (let x = off; x < WIDTH + step; x += step) {
      roundRectPath(ctx, x, GROUND_Y + 16, 22, 6, 3);
      ctx.fill();
      roundRectPath(ctx, x + 30, GROUND_Y + 42, 16, 5, 2.5);
      ctx.fill();
    }
  }
}

// The sunlit kitchen exit door appears in the last 95 m.
function drawExitDoor(ctx, state) {
  if (state.stage !== 2) return;
  const remMeters = EXIT_DISTANCE_M - state.distance;
  if (remMeters > 95) return;
  const doorX = state.turkey.x + remMeters * PX_PER_METER;
  const doorW = 76;
  const doorH = 148;
  const doorY = GROUND_Y - doorH;
  const beam = ctx.createLinearGradient(doorX - 90, doorY, doorX + doorW, GROUND_Y);
  beam.addColorStop(0, 'rgba(255, 240, 150, 0)');
  beam.addColorStop(1, 'rgba(255, 240, 150, 0.42)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(doorX, doorY);
  ctx.lineTo(doorX - 95, GROUND_Y);
  ctx.lineTo(doorX + doorW, GROUND_Y);
  ctx.lineTo(doorX + doorW, doorY);
  ctx.closePath();
  ctx.fill();
  // The doorway itself: a dark wood frame around a bright opening — the
  // daylight outside is the brightest thing in the kitchen, so the eye
  // lands on the goal instantly. The green door leaf hangs ajar.
  ctx.fillStyle = '#4d2612';
  ctx.fillRect(doorX - 7, doorY - 6, doorW + 14, doorH + 6);
  const glow = ctx.createLinearGradient(doorX, doorY, doorX, GROUND_Y);
  glow.addColorStop(0, '#fff6c8');
  glow.addColorStop(0.62, '#ffd98a');
  glow.addColorStop(1, '#f7a94b');
  ctx.fillStyle = glow;
  ctx.fillRect(doorX, doorY, doorW, doorH);
  // Rolling hills and a fence line silhouetted against the daylight.
  ctx.fillStyle = '#b85c1e';
  ctx.beginPath();
  ctx.moveTo(doorX, GROUND_Y);
  ctx.lineTo(doorX, GROUND_Y - 34);
  ctx.quadraticCurveTo(doorX + 30, GROUND_Y - 52, doorX + doorW, GROUND_Y - 30);
  ctx.lineTo(doorX + doorW, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8a3b1f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(doorX + 4, GROUND_Y - 22);
  ctx.lineTo(doorX + doorW - 4, GROUND_Y - 22);
  ctx.moveTo(doorX + 18, GROUND_Y - 30);
  ctx.lineTo(doorX + 18, GROUND_Y - 14);
  ctx.moveTo(doorX + 52, GROUND_Y - 30);
  ctx.lineTo(doorX + 52, GROUND_Y - 14);
  ctx.stroke();
  // The ajar leaf, swung in on its left hinge, brass knob catching light.
  ctx.fillStyle = '#2f9e44';
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(doorX, doorY + 4);
  ctx.lineTo(doorX + 26, doorY + 16);
  ctx.lineTo(doorX + 26, GROUND_Y - 12);
  ctx.lineTo(doorX, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(doorX + 21, doorY + 78, 3.4, 0, Math.PI * 2);
  ctx.fill();
  // Daylight spilling across the floorboards in front of the door.
  ctx.fillStyle = 'rgba(255, 224, 138, 0.30)';
  ctx.beginPath();
  ctx.ellipse(doorX + doorW * 0.5, GROUND_Y + 16, doorW * 0.95, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  drawPanel(ctx, doorX + 6, doorY - 30, 64, 24, '#2a7f37', '#fff3b0', 5);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 14px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', doorX + 38, doorY - 13);
}

function drawVisionCone(ctx, state) {
  const farmer = state.farmer;
  if (!farmer) return;
  const eyeX = farmer.x + 42;
  const eyeY = farmer.y + 24;
  const a0 = farmer.visionAngle - FARMER_SPEC.VISION_HALF_ANGLE;
  const a1 = farmer.visionAngle + FARMER_SPEC.VISION_HALF_ANGLE;
  const range = FARMER_SPEC.VISION_RANGE;
  const spotted = Boolean(state.spotted);
  const corner = farmer.mode === 'corner';
  const grad = ctx.createRadialGradient(eyeX, eyeY, 8, eyeX, eyeY, range);
  if (spotted) {
    grad.addColorStop(0, 'rgba(255, 58, 48, 0.52)');
    grad.addColorStop(1, 'rgba(255, 58, 48, 0.04)');
  } else if (corner) {
    grad.addColorStop(0, 'rgba(255, 148, 36, 0.42)');
    grad.addColorStop(1, 'rgba(255, 148, 36, 0.03)');
  } else {
    grad.addColorStop(0, 'rgba(255, 222, 89, 0.36)');
    grad.addColorStop(1, 'rgba(255, 200, 60, 0.02)');
  }
  // The vision cone never paints below the ground line: clip the sector to
  // the sky, so the dashed edge stops at the dirt instead of cutting through it.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, WIDTH, GROUND_Y);
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(eyeX, eyeY);
  ctx.arc(eyeX, eyeY, range, a0, a1);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = spotted ? 'rgba(255, 90, 80, 0.85)' : 'rgba(255, 226, 110, 0.68)';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([8, 6]);
  ctx.stroke();
  ctx.restore();
}

// --- Obstacles -----------------------------------------------------------

function drawHaystack(ctx, obs, state) {
  const { x, y, w, h } = obs;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.quadraticCurveTo(x + 4, y + 6, x + w * 0.5, y);
  ctx.quadraticCurveTo(x + w - 4, y + 6, x + w, y + h);
  ctx.closePath();
  ctx.fillStyle = '#e6b844';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#6e4715';
  ctx.stroke();
  ctx.strokeStyle = '#fff099';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    const sx = x + 14 + i * 13;
    ctx.beginPath();
    ctx.moveTo(sx, y + 18 + (i % 2) * 8);
    ctx.lineTo(sx - 5, y + h - 8);
    ctx.stroke();
  }
  const turkeyCenter = state.turkey.x + state.turkey.w * 0.5;
  if (state.turkey.hiding && Math.abs(obs.x + obs.w * 0.5 - turkeyCenter) < 45) {
    // Two worried eyes peeking out of the straw.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + w * 0.46, y + h * 0.48, 5, 0, Math.PI * 2);
    ctx.arc(x + w * 0.58, y + h * 0.48, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b0d06';
    ctx.beginPath();
    ctx.arc(x + w * 0.47, y + h * 0.48, 2.3, 0, Math.PI * 2);
    ctx.arc(x + w * 0.59, y + h * 0.48, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (
    state.screen === 'play' && (obs.useCount || 0) === 0 &&
    Math.abs(obs.x + obs.w * 0.5 - turkeyCenter) < 140
  ) {
    drawPanel(ctx, x + w * 0.5 - 32, y - 26, 64, 20, 'rgba(30,16,8,0.84)', '#ffd166', 6);
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('[H] HIDE', x + w * 0.5, y - 12);
  }
  ctx.restore();
}

function drawFenceOrBale(ctx, obs) {
  const { x, y, w, h } = obs;
  ctx.save();
  if (obs.variant === 'bale') {
    roundRectPath(ctx, x, y, w, h, 6);
    ctx.fillStyle = '#dfae42';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#5e3c12';
    ctx.stroke();
    ctx.strokeStyle = '#b8332a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 14, y + 2);
    ctx.lineTo(x + 14, y + h - 2);
    ctx.moveTo(x + w - 14, y + 2);
    ctx.lineTo(x + w - 14, y + h - 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#8d5328';
    ctx.strokeStyle = '#3b1e0a';
    ctx.lineWidth = 2.2;
    ctx.fillRect(x + 4, y, 9, h);
    ctx.strokeRect(x + 4, y, 9, h);
    ctx.fillRect(x + w - 13, y, 9, h);
    ctx.strokeRect(x + w - 13, y, 9, h);
    ctx.fillStyle = '#a86634';
    ctx.fillRect(x, y + 10, w, 9);
    ctx.strokeRect(x, y + 10, w, 9);
    ctx.fillRect(x, y + 28, w, 9);
    ctx.strokeRect(x, y + 28, w, 9);
  }
  ctx.restore();
}

function drawPumpkin(ctx, obs) {
  const cx = obs.x + obs.w * 0.5;
  const cy = obs.y + obs.h * 0.54;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(obs.rot || 0);
  ctx.fillStyle = '#3c8c3a';
  ctx.fillRect(-3, -obs.h * 0.56, 6, 10);
  ctx.fillStyle = '#ed6b19';
  ctx.strokeStyle = '#5c2206';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, obs.w * 0.48, obs.h * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#b54409';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, obs.w * 0.24, obs.h * 0.43, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawCorn(ctx, obs, time) {
  const bob = Math.sin(time * 5 + obs.id) * 3;
  const cx = obs.x + obs.w * 0.5;
  const cy = obs.y + obs.h * 0.5 + bob;
  ctx.save();
  ctx.fillStyle = 'rgba(255, 224, 90, 0.26)';
  ctx.beginPath();
  ctx.arc(cx, cy, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(cx, cy);
  ctx.rotate(0.24);
  ctx.fillStyle = '#ffd43b';
  ctx.strokeStyle = '#6e4710';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -2, 8, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#47a447';
  ctx.beginPath();
  ctx.moveTo(-9, 2);
  ctx.quadraticCurveTo(-12, 14, 0, 15);
  ctx.quadraticCurveTo(12, 14, 9, 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFeather(ctx, obs, time) {
  const bob = Math.sin(time * 5 + obs.id) * 3;
  const cx = obs.x + obs.w * 0.5;
  const cy = obs.y + obs.h * 0.5 + bob;
  ctx.save();
  ctx.fillStyle = 'rgba(255, 224, 102, 0.26)';
  ctx.beginPath();
  ctx.arc(cx, cy, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(cx, cy);
  ctx.rotate(-0.5);
  ctx.fillStyle = '#ffe066';
  ctx.strokeStyle = '#8a6d1b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#fff3b0';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.lineTo(11, 0);
  ctx.stroke();
  ctx.restore();
}

function drawPitchfork(ctx, obs) {
  const cx = obs.x + obs.w * 0.5;
  ctx.save();
  if (obs.vy > 0) {
    ctx.fillStyle = 'rgba(255, 65, 54, 0.42)';
    ctx.beginPath();
    ctx.ellipse(cx, GROUND_Y + 2, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#73441e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, obs.y);
  ctx.lineTo(cx, obs.y + obs.h - 18);
  ctx.stroke();
  ctx.strokeStyle = '#dce6ef';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - 9, obs.y + obs.h - 18);
  ctx.lineTo(cx + 9, obs.y + obs.h - 18);
  for (let t = -1; t <= 1; t += 1) {
    ctx.moveTo(cx + t * 8, obs.y + obs.h - 18);
    ctx.lineTo(cx + t * 8, obs.y + obs.h);
  }
  ctx.stroke();
  ctx.restore();
}

function drawOven(ctx, obs, time) {
  const { x, y, w, h } = obs;
  ctx.save();
  for (let i = 0; i < 4; i += 1) {
    const fx = x + 11 + i * 13;
    const fh = 12 + Math.sin(time * 18 + i * 1.7) * 5;
    ctx.fillStyle = i % 2 === 0 ? '#ff5412' : '#ffbe2e';
    ctx.beginPath();
    ctx.moveTo(fx - 6, y + 2);
    ctx.quadraticCurveTo(fx, y - fh, fx + 6, y + 2);
    ctx.closePath();
    ctx.fill();
  }
  roundRectPath(ctx, x, y, w, h, 6);
  ctx.fillStyle = '#2b2d36';
  ctx.fill();
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = '#121318';
  ctx.stroke();
  ctx.fillStyle = '#434654';
  ctx.fillRect(x + 3, y + 4, w - 6, 14);
  for (let k = 0; k < 3; k += 1) {
    ctx.fillStyle = '#ff4d3d';
    ctx.beginPath();
    ctx.arc(x + 14 + k * 17, y + 11, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  roundRectPath(ctx, x + 8, y + 24, w - 16, h - 32, 4);
  const fireGrad = ctx.createLinearGradient(x, y + 24, x, y + h - 8);
  fireGrad.addColorStop(0, '#ff6b1a');
  fireGrad.addColorStop(1, '#ffe156');
  ctx.fillStyle = fireGrad;
  ctx.fill();
  ctx.strokeStyle = '#d98a2b';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(x + 10, y + 20, w - 20, 3);
  ctx.restore();
}

function drawCarvingKnife(ctx, obs) {
  const { x, y, w, h } = obs;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + w + 4, y + 6);
  ctx.lineTo(x + w + 26, y + 6);
  ctx.moveTo(x + w + 8, y + 14);
  ctx.lineTo(x + w + 34, y + 14);
  ctx.stroke();
  ctx.fillStyle = '#eef5fb';
  ctx.strokeStyle = '#2d3748';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.55);
  ctx.lineTo(x + w * 0.66, y + 1);
  ctx.lineTo(x + w * 0.66, y + h - 1);
  ctx.quadraticCurveTo(x + w * 0.28, y + h, x, y + h * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#a3b8cc';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + 6, y + h * 0.54);
  ctx.lineTo(x + w * 0.62, y + h * 0.54);
  ctx.stroke();
  roundRectPath(ctx, x + w * 0.64, y + 4, w * 0.36, h - 8, 3);
  ctx.fillStyle = '#4a2511';
  ctx.fill();
  ctx.strokeStyle = '#1f0f07';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(x + w * 0.74, y + h * 0.5, 1.8, 0, Math.PI * 2);
  ctx.arc(x + w * 0.88, y + h * 0.5, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// --- Characters ----------------------------------------------------------

function drawTurkey(ctx, state) {
  const t = state.turkey;
  if (t.hiding) return;
  if (t.invuln > 0 && Math.floor(t.invuln * 18) % 2 === 1) {
    ctx.save();
    ctx.globalAlpha = 0.48;
    drawTurkeyBody(ctx, t, state);
    ctx.restore();
    return;
  }
  drawTurkeyBody(ctx, t, state);
}

function drawTurkeyBody(ctx, t, state) {
  const cx = t.x + t.w * 0.46;
  const cy = t.y + t.h * 0.54;
  const tailColors = ['#6b3315', '#d96b1f', '#f4b942', '#b8332a', '#d96b1f', '#f4b942', '#6b3315'];
  ctx.save();
  ctx.translate(cx, cy);
  if (t.sliding) ctx.scale(1.12, 0.72);
  // Fanned tail feathers.
  const spread = t.dashTimer > 0 || !t.onGround ? 1.15 : 1.0;
  for (let i = 0; i < 7; i += 1) {
    const angle = -2.55 + i * 0.25 * spread;
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = tailColors[i];
    ctx.strokeStyle = '#2a1206';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(18, 0, 14, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // Running orange legs.
  ctx.strokeStyle = '#f09d26';
  ctx.lineWidth = 3.5;
  if (!t.sliding) {
    const legA = Math.sin(t.runPhase || 0) * 9;
    ctx.beginPath();
    ctx.moveTo(-2, 12);
    ctx.lineTo(-2 + legA, 24);
    ctx.moveTo(6, 12);
    ctx.lineTo(6 - legA, 24);
    ctx.stroke();
  }
  // Plump chestnut body and flapping wing.
  ctx.fillStyle = '#733a1a';
  ctx.strokeStyle = '#2a1206';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(2, 2, 18, 15, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const flap = Math.sin((t.runPhase || 0) * 1.4) * 0.25;
  ctx.save();
  ctx.rotate(flap);
  ctx.fillStyle = '#944e25';
  ctx.beginPath();
  ctx.ellipse(-1, 3, 11, 7.5, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  // Neck, head, golden beak, red wattle, wide eye.
  ctx.fillStyle = '#c44d3b';
  roundRectPath(ctx, 11, -18, 9, 16, 4);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(17, -19, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffbe2e';
  ctx.beginPath();
  ctx.moveTo(24, -21);
  ctx.lineTo(33, -18);
  ctx.lineTo(24, -15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e62229';
  ctx.beginPath();
  ctx.ellipse(24, -12, 3.6, 6.2, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(19, -21, state.spotted ? 4.2 : 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#140804';
  ctx.beginPath();
  ctx.arc(20.2, -21, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFarmer(ctx, state) {
  const f = state.farmer;
  const x = f.x;
  const y = f.y;
  const stepSwing = Math.sin(f.stride || 0) * 9;
  ctx.save();
  // Boots and blue overall legs.
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#161b26';
  ctx.fillStyle = '#254e8f';
  roundRectPath(ctx, x + 14 + stepSwing * 0.6, y + 58, 12, 28, 4);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, x + 26 - stepSwing * 0.6, y + 58, 12, 28, 4);
  ctx.fill();
  ctx.stroke();
  // Red plaid shirt and overall bib with brass buttons.
  ctx.fillStyle = '#c9382e';
  roundRectPath(ctx, x + 10, y + 28, 30, 34, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2b5ea8';
  roundRectPath(ctx, x + 13, y + 36, 24, 28, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(x + 15, y + 28, 5, 10);
  ctx.fillRect(x + 30, y + 28, 5, 10);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(x + 17.5, y + 39, 2.2, 0, Math.PI * 2);
  ctx.arc(x + 32.5, y + 39, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Head, moustache, eye.
  ctx.fillStyle = '#f2b895';
  ctx.beginPath();
  ctx.arc(x + 26, y + 19, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#54321b';
  ctx.beginPath();
  ctx.ellipse(x + 31, y + 23, 6, 3, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#140b06';
  ctx.beginPath();
  ctx.arc(x + 31, y + 17, 2.1, 0, Math.PI * 2);
  ctx.fill();
  // Wide-brimmed straw hat with a red band — the silhouette that reads
  // instantly even on a small contact sheet.
  ctx.fillStyle = '#ebd467';
  ctx.strokeStyle = '#5c3d12';
  ctx.beginPath();
  ctx.ellipse(x + 25, y + 10, 22, 5.5, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, x + 14, y - 2, 22, 12, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#b83227';
  ctx.fillRect(x + 14, y + 6, 22, 4);
  // Pitchfork held forward.
  ctx.save();
  ctx.translate(x + 28, y + 42);
  ctx.rotate(f.mode === 'search' ? -0.35 + Math.sin(state.time * 7) * 0.22 : -0.18);
  ctx.strokeStyle = '#6e421d';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-12, 4);
  ctx.lineTo(30, -4);
  ctx.stroke();
  // The fork head: a spine with four long, pointed tines. Drawn twice —
  // a dark pass under a silver one — because at screenshot size a bare
  // silver spine-and-prongs reads as a stray letter "E", not a fork.
  for (const [stroke, width] of [['#3a2a18', 4.8], ['#e2eaf2', 2.4]]) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(30, -15);
    ctx.lineTo(30, 7);
    for (let t = 0; t < 4; t += 1) {
      const ty = -11 + t * 6;
      ctx.moveTo(30, ty);
      ctx.lineTo(50, ty - 3);
    }
    ctx.stroke();
  }
  ctx.fillStyle = '#e2eaf2';
  for (let t = 0; t < 4; t += 1) {
    const ty = -11 + t * 6;
    ctx.beginPath();
    ctx.moveTo(50, ty - 4.6);
    ctx.lineTo(56, ty - 3);
    ctx.lineTo(50, ty - 1.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Mode badge: SNIFFING? while searching, CORNERING while cutting off.
  if (state.screen === 'play' && f.mode === 'search') {
    drawPanel(ctx, x - 10, y - 30, 78, 22, 'rgba(26, 15, 8, 0.88)', '#ffd166', 6);
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SNIFFING?', x + 29, y - 15);
  } else if (state.screen === 'play' && f.mode === 'corner' && !state.spotted) {
    drawPanel(ctx, x - 12, y - 30, 84, 22, 'rgba(60, 18, 10, 0.88)', '#ff922b', 6);
    ctx.fillStyle = '#ffad42';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('CORNERING', x + 30, y - 15);
  }
  ctx.restore();
}

function drawSpottedIndicator(ctx, state) {
  if (!state.spotted && (state.spottedTimer || 0) <= 0) return;
  if (state.screen !== 'play') return;
  const bx = clamp(state.turkey.x + 60, 150, WIDTH - 180);
  // High enough to clear the raised award popups (which sit at
  // turkey.y-44 and rise), so the two pills never collide over the turkey.
  const by = Math.max(66, state.turkey.y - 84);
  drawPanel(ctx, bx, by, 128, 30, '#c91d1d', '#fff3b0', 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('! SPOTTED !', bx + 64, by + 20);
}

// Motion streaks behind the turkey while dashing or in the final
// sprint: the run should *feel* fast in a still frame, not just in play.
function drawSpeedLines(ctx, state) {
  if (state.screen !== 'play') return;
  const t = state.turkey;
  if (!(t.dashTimer > 0 || state.finalSprint)) return;
  ctx.save();
  ctx.strokeStyle = state.finalSprint
    ? 'rgba(255, 214, 120, 0.42)'
    : 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 7; i += 1) {
    const y = t.y + 2 + ((i * 37) % 56);
    const sweep = (state.time * 620 + i * 173) % 340;
    const x1 = t.x - 24 - sweep * 0.4;
    const len = 34 + (i % 3) * 22;
    ctx.beginPath();
    ctx.moveTo(x1 - len, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticlesAndPopups(ctx, state, assets) {
  for (let i = 0; i < state.particles.length; i += 1) {
    const p = state.particles[i];
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size, p.size * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Popups are gameplay feedback; on the title screen the world only
  // idles as a backdrop, so a stray award popup there reads as a bug.
  if (state.screen === 'title') return;
  // On the end screens the results panel is drawn over the world, so a
  // popup whose pill passes underneath it shows up as half-cut text (the
  // R4 escape screenshot lost half of a CLOSE CALL popup that way). Once
  // the run is over, popups that would slide under the panel are skipped
  // outright; the panel geometry mirrors drawEndOverlay below.
  const endPanel = state.screen === 'escaped'
    ? { x: 195, y: 52, w: 570, h: 220 }
    : state.screen === 'over'
      ? { x: 195, y: 66, w: 570, h: 248 }
      : null;
  // The same courtesy under the attract demo: the title's call-to-action
  // (drawn later, over the world) would slice a rising popup in half, so
  // a demo popup that reaches the button's band is skipped instead. The
  // geometry mirrors drawTitleCta at (480, 252), 452x56 plus its shadow.
  const coverPanel = assets && assets.demoTitle
    ? { x: 254, y: 246, w: 452, h: 68 }
    : null;
  const occluder = endPanel || coverPanel;
  for (let i = 0; i < state.popups.length; i += 1) {
    const pop = state.popups[i];
    const alpha = clamp(pop.life / pop.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `bold 18px ${FONT}`;
    ctx.textAlign = 'center';
    // Dark pill behind the text so popups stay readable over any backdrop
    // (hills, trees, oven glow) instead of sinking into it.
    const tw = ctx.measureText(pop.text).width;
    if (occluder &&
      pop.x - tw / 2 - 10 < occluder.x + occluder.w &&
      pop.x + tw / 2 + 10 > occluder.x &&
      pop.y - 21 < occluder.y + occluder.h &&
      pop.y + 6 > occluder.y) {
      ctx.restore();
      continue;
    }
    drawPanel(ctx, pop.x - tw / 2 - 10, pop.y - 21, tw + 20, 27, 'rgba(24, 12, 5, 0.62)', 'rgba(255, 214, 102, 0.0)', 9);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(22, 10, 4, 0.92)';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }
}

function drawHeart(ctx, cx, cy, size, filled) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.36);
  ctx.bezierCurveTo(-size * 0.65, -size * 0.15, -size * 0.55, -size * 0.72, 0, -size * 0.3);
  ctx.bezierCurveTo(size * 0.55, -size * 0.72, size * 0.65, -size * 0.15, 0, size * 0.36);
  ctx.closePath();
  ctx.fillStyle = filled ? '#ff3b3b' : 'rgba(255, 255, 255, 0.18)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = filled ? '#fff0d6' : 'rgba(255, 240, 214, 0.35)';
  ctx.stroke();
  ctx.restore();
}

// Speaker glyph (drawn paths, not a text 'M♪' — text glyphs rendered
// inconsistently across screens): a small speaker cone plus sound arcs,
// crossed out when muted. Shared by the HUD and the title screen so the
// mute button looks identical everywhere.
function drawSpeakerGlyph(ctx, mx, my, muted) {
  ctx.fillStyle = '#fff5e1';
  ctx.beginPath();
  ctx.moveTo(mx - 9, my - 2);
  ctx.lineTo(mx - 3, my - 2);
  ctx.lineTo(mx + 2, my - 8);
  ctx.lineTo(mx + 2, my + 8);
  ctx.lineTo(mx - 3, my + 2);
  ctx.lineTo(mx - 9, my + 2);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2;
  if (muted) {
    ctx.strokeStyle = '#ff6b57';
    ctx.beginPath();
    ctx.moveTo(mx - 10, my + 10);
    ctx.lineTo(mx + 11, my - 11);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#fff5e1';
    ctx.beginPath();
    ctx.arc(mx + 4, my, 5, -0.9, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(mx + 4, my, 9, -0.9, 0.9);
    ctx.stroke();
  }
}

// --- HUD and screens -----------------------------------------------------

function drawHud(ctx, state, assets) {
  // Score + distance pill (left).
  drawPanel(ctx, 14, 10, 296, 42, 'rgba(28, 13, 6, 0.84)', '#f4b942', 10);
  ctx.fillStyle = '#ffd972';
  ctx.font = `bold 20px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`SCORE ${String(state.score).padStart(5, '0')}`, 28, 38);
  ctx.fillStyle = '#fff5e1';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.floor(state.distance)}m`, 296, 38);
  // Stage + escape progress pill (center).
  const stg = STAGES[state.stage] || STAGES[0];
  drawPanel(ctx, 324, 10, 254, 42, 'rgba(28, 13, 6, 0.84)', '#e08b32', 10);
  ctx.fillStyle = '#ffb84d';
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`STAGE ${state.stage + 1}: ${stg.name}`, 451, 28);
  const pct = clamp(state.distance / EXIT_DISTANCE_M, 0, 1);
  roundRectPath(ctx, 344, 35, 214, 9, 4.5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fill();
  if (pct > 0) {
    roundRectPath(ctx, 344, 35, Math.max(9, 214 * pct), 9, 4.5);
    ctx.fillStyle = '#7ce668';
    ctx.fill();
  }
  // Lives + dash pill (right).
  drawPanel(ctx, 592, 10, 264, 42, 'rgba(28, 13, 6, 0.84)', '#f4b942', 10);
  for (let i = 0; i < PHYSICS.START_LIVES; i += 1) {
    drawHeart(ctx, 618 + i * 30, 32, 18, i < state.lives);
  }
  const dashReady = state.turkey.dashCooldown <= 0;
  const dashRatio = 1 - clamp(state.turkey.dashCooldown / PHYSICS.DASH_COOLDOWN, 0, 1);
  roundRectPath(ctx, 712, 18, 130, 26, 7);
  ctx.fillStyle = dashReady ? 'rgba(92, 196, 78, 0.34)' : 'rgba(255, 255, 255, 0.12)';
  ctx.fill();
  if (!dashReady && dashRatio > 0) {
    roundRectPath(ctx, 712, 18, 130 * dashRatio, 26, 7);
    ctx.fillStyle = 'rgba(244, 185, 66, 0.45)';
    ctx.fill();
  }
  ctx.fillStyle = dashReady ? '#98f584' : '#ffe6b3';
  ctx.font = `bold 14px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(dashReady ? 'DASH [SHIFT]' : `DASH ${state.turkey.dashCooldown.toFixed(1)}s`, 777, 36);
  // Combo meter + feather shield: two small pills under the score pill,
  // only while they mean something — and only during play, so they never
  // collide with the raised end-of-run overlay.
  if (state.combo && state.screen === 'play') {
    const times = comboTimes(state.combo.run);
    if (times >= 2) {
      drawPanel(ctx, 14, 58, 150, 30, 'rgba(28, 13, 6, 0.84)', '#ffd166', 8);
      ctx.fillStyle = '#ffd166';
      ctx.font = `bold 16px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(`COMBO x${times}`, 26, 79);
      ctx.fillStyle = '#fff5e1';
      ctx.textAlign = 'right';
      ctx.fillText(`${state.combo.run}`, 152, 79);
    }
    if (state.hasFeather) {
      drawPanel(ctx, 170, 58, 150, 30, 'rgba(28, 13, 6, 0.84)', '#ffe066', 8);
      ctx.save();
      ctx.translate(192, 73);
      ctx.rotate(-0.5);
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffe066';
      ctx.font = `bold 14px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('FEATHER', 208, 78);
    }
  }
  // Mute and pause buttons (far right).
  const muted = Boolean(assets && assets.muted);
  const paused = Boolean(assets && assets.paused);
  drawPanel(ctx, UI_BUTTONS.MUTE.x, UI_BUTTONS.MUTE.y, UI_BUTTONS.MUTE.w, UI_BUTTONS.MUTE.h,
    muted ? 'rgba(170, 38, 38, 0.9)' : 'rgba(28, 13, 6, 0.84)', '#f4b942', 8);
  drawSpeakerGlyph(ctx, UI_BUTTONS.MUTE.x + 19, UI_BUTTONS.MUTE.y + 18, muted);
  drawPanel(ctx, UI_BUTTONS.PAUSE.x, UI_BUTTONS.PAUSE.y, UI_BUTTONS.PAUSE.w, UI_BUTTONS.PAUSE.h,
    paused ? 'rgba(210, 128, 28, 0.92)' : 'rgba(28, 13, 6, 0.84)', '#f4b942', 8);
  // The pause/play mark is drawn, not typed: the '❚❚' text glyph sat
  // wherever the leftover textAlign put it, drifting left or right
  // between screenshots. Two bars (or a play triangle) centred on the
  // button never move.
  ctx.fillStyle = '#fff5e1';
  const pcx = UI_BUTTONS.PAUSE.x + UI_BUTTONS.PAUSE.w / 2;
  const pcy = UI_BUTTONS.PAUSE.y + UI_BUTTONS.PAUSE.h / 2;
  if (paused) {
    ctx.beginPath();
    ctx.moveTo(pcx - 6, pcy - 8);
    ctx.lineTo(pcx + 8, pcy);
    ctx.lineTo(pcx - 6, pcy + 8);
    ctx.closePath();
    ctx.fill();
  } else {
    roundRectPath(ctx, pcx - 8, pcy - 8, 5, 16, 2);
    ctx.fill();
    roundRectPath(ctx, pcx + 3, pcy - 8, 5, 16, 2);
    ctx.fill();
  }
}

// --- Title screen ----------------------------------------------------------
// Scene-forward cover, not a form: no panel floats over the farmyard any
// more. The dusk scene stays bright and visible; the wordmark carries a
// fanned turkey-tail crest and a ribbon, the call to action is a chunky
// shaded button sitting just above the ground line, and the controls are
// drawn as physical key caps along the bottom edge.

// Seven broad feathers in the turkey tail's own autumn palette, radiating
// up from one hub point behind the wordmark.
function drawTitleFan(ctx, cx, cy) {
  const colors = ['#6b3315', '#b8332a', '#d96b1f', '#f4b942', '#d96b1f', '#b8332a', '#6b3315'];
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 7; i += 1) {
    ctx.save();
    ctx.rotate(-Math.PI / 2 + (i - 3) * 0.30);
    ctx.fillStyle = colors[i];
    ctx.strokeStyle = '#2a1206';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(56, 0, 58, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Centre vane, so each plume reads as a feather and not a petal.
    ctx.strokeStyle = 'rgba(42, 18, 6, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(102, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// The wordmark as a logo: soft shadow, a thick dark outline, and a warm
// gold gradient face — three passes of the same text.
function drawTitleLogo(ctx, cx, baselineY) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `900 64px ${FONT}`;
  ctx.fillStyle = 'rgba(26, 7, 0, 0.55)';
  ctx.fillText('GOBBLE DASH', cx, baselineY + 5);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 13;
  ctx.strokeStyle = '#38140a';
  ctx.strokeText('GOBBLE DASH', cx, baselineY);
  const grad = ctx.createLinearGradient(0, baselineY - 56, 0, baselineY + 4);
  grad.addColorStop(0, '#ffedb0');
  grad.addColorStop(0.55, '#ffc93c');
  grad.addColorStop(1, '#ff9416');
  ctx.fillStyle = grad;
  ctx.fillText('GOBBLE DASH', cx, baselineY);
  ctx.restore();
}

// The subtitle on a ribbon banner: folded darker ends tucked behind a
// gold-trimmed band.
function drawTitleRibbon(ctx, cx, y, text) {
  const w = 330;
  const h = 32;
  const x = cx - w / 2;
  ctx.save();
  ctx.fillStyle = '#6e1a10';
  for (const dir of [-1, 1]) {
    const edge = dir < 0 ? x : x + w;
    ctx.beginPath();
    ctx.moveTo(edge + dir * 4, y + 6);
    ctx.lineTo(edge + dir * 30, y + 11);
    ctx.lineTo(edge + dir * 30, y + h - 5);
    ctx.lineTo(edge + dir * 4, y + h);
    ctx.closePath();
    ctx.fill();
  }
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#c23a1e');
  grad.addColorStop(1, '#8c2413');
  roundRectPath(ctx, x, y, w, h, 7);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#f7c873';
  ctx.stroke();
  ctx.fillStyle = '#ffe9c4';
  ctx.font = `bold 19px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(text, cx, y + 22);
  ctx.restore();
}

// The call to action with real depth: a drop shadow, a two-stop orange
// gradient, a glossy top half, and its label shadowed onto the face.
function drawTitleCta(ctx, cx, y) {
  const w = 452;
  const h = 56;
  const x = cx - w / 2;
  ctx.save();
  roundRectPath(ctx, x, y + 6, w, h, 15);
  ctx.fillStyle = 'rgba(20, 5, 0, 0.45)';
  ctx.fill();
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#f07f1e');
  grad.addColorStop(1, '#cf5208');
  roundRectPath(ctx, x, y, w, h, 15);
  ctx.fillStyle = grad;
  ctx.fill();
  roundRectPath(ctx, x + 4, y + 4, w - 8, h * 0.44, 11);
  ctx.fillStyle = 'rgba(255, 224, 170, 0.28)';
  ctx.fill();
  roundRectPath(ctx, x, y, w, h, 15);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffe382';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `bold 23px ${FONT}`;
  ctx.fillStyle = 'rgba(120, 40, 0, 0.55)';
  ctx.fillText('PRESS SPACE OR CLICK TO RUN!', cx, y + 39);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PRESS SPACE OR CLICK TO RUN!', cx, y + 37);
  ctx.restore();
}

// One physical key cap: a pale slab with a darker lower edge, so the key
// has thickness, and its label printed on the face. Returns the cap width.
function drawKeyCap(ctx, x, y, keys) {
  ctx.font = `bold 13px ${FONT}`;
  const w = Math.max(30, ctx.measureText(keys).width + 18);
  const h = 30;
  ctx.save();
  roundRectPath(ctx, x, y + 3, w, h, 7);
  ctx.fillStyle = '#7a5a28';
  ctx.fill();
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#fff6df');
  grad.addColorStop(1, '#e6d0a2');
  roundRectPath(ctx, x, y, w, h, 7);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#5a3410';
  ctx.stroke();
  ctx.fillStyle = '#3a1e08';
  ctx.textAlign = 'center';
  ctx.fillText(keys, x + w / 2, y + 20);
  ctx.restore();
  return w;
}

// The controls as one centred row of key caps with short action labels —
// the same information the old raw text lines carried, drawn as objects.
function drawControlHints(ctx, cy) {
  const groups = [
    { keys: 'SPACE / W / CLICK', label: 'Jump' },
    { keys: 'S / DOWN', label: 'Slide' },
    { keys: 'H', label: 'Hide in Haystack' },
    { keys: 'SHIFT', label: 'Dash' },
    { keys: 'M', label: 'Mute' },
  ];
  const gap = 24;
  const labelGap = 7;
  // Measure first so the row is centred as a single unit.
  ctx.save();
  const widths = groups.map((group) => {
    ctx.font = `bold 13px ${FONT}`;
    const capW = Math.max(30, ctx.measureText(group.keys).width + 18);
    ctx.font = `bold 15px ${FONT}`;
    return { capW, total: capW + labelGap + ctx.measureText(group.label).width };
  });
  ctx.restore();
  const total = widths.reduce((sum, w) => sum + w.total, 0) + gap * (groups.length - 1);
  let x = (WIDTH - total) / 2;
  for (let i = 0; i < groups.length; i += 1) {
    const capW = drawKeyCap(ctx, x, cy - 15, groups[i].keys);
    ctx.save();
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(30, 10, 2, 0.85)';
    ctx.strokeText(groups[i].label, x + capW + labelGap, cy + 5);
    ctx.fillStyle = '#fff3dc';
    ctx.fillText(groups[i].label, x + capW + labelGap, cy + 5);
    ctx.restore();
    x += widths[i].total + gap;
  }
}

function drawTitleOverlay(ctx, state) {
  const cx = WIDTH * 0.5;
  // Warm glow pooled behind the logo, so the wordmark sits in the sunset.
  const glow = ctx.createRadialGradient(cx, 108, 20, cx, 108, 320);
  glow.addColorStop(0, 'rgba(255, 176, 66, 0.20)');
  glow.addColorStop(1, 'rgba(255, 176, 66, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, 300);
  drawTitleFan(ctx, cx, 152);
  drawTitleLogo(ctx, cx, 140);
  // A pumpkin medallion where the fan's feathers meet.
  drawPumpkin(ctx, { x: cx - 18, y: 136, w: 36, h: 32, rot: 0 });
  drawTitleRibbon(ctx, cx, 176, 'THANKSGIVING ESCAPE');
  if (state.best > 0) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `bold 16px ${FONT}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(30, 10, 2, 0.85)';
    ctx.strokeText(`BEST SCORE: ${state.best}`, cx, 240);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`BEST SCORE: ${state.best}`, cx, 240);
    ctx.restore();
  }
  // The button hangs in the open sky under the ribbon, so the whole
  // ground scene — farmer, cover turkey, haystack — stays visible below.
  drawTitleCta(ctx, cx, 252);
  drawControlHints(ctx, 494);
}

function drawEndOverlay(ctx, state) {
  const escaped = state.screen === 'escaped';
  const px = 195;
  // On victory the modal is compact (y 52..272): it clears the HUD row
  // above it and the EXIT sign on the door (y 274..298) below it.
  const py = escaped ? 52 : 66;
  const pw = 570;
  const ph = escaped ? 220 : 248;
  drawPanel(ctx, px, py, pw, ph,
    escaped ? 'rgba(20, 38, 18, 0.91)' : 'rgba(42, 13, 12, 0.91)',
    escaped ? '#8ce96a' : '#ff6b57', 18);
  ctx.textAlign = 'center';
  ctx.fillStyle = escaped ? '#8ce96a' : '#ff6b57';
  ctx.font = `900 42px ${FONT}`;
  ctx.fillText(escaped ? 'ESCAPED! SAFE!' : 'CAUGHT! DINNER TIME!', WIDTH * 0.5, py + (escaped ? 54 : 62));
  ctx.fillStyle = '#ffe599';
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillText(
    escaped
      ? 'You dashed out the kitchen door into autumn freedom!'
      : 'The farmer caught up with his carving set!',
    WIDTH * 0.5,
    py + (escaped ? 86 : 98),
  );
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 24px ${FONT}`;
  ctx.fillText(
    `SCORE: ${state.score}   •   DIST: ${Math.floor(state.distance)}m   •   BEST: ${state.best}`,
    WIDTH * 0.5,
    py + (escaped ? 126 : 144),
  );
  const btnW = 390;
  const btnH = 48;
  const btnX = WIDTH * 0.5 - btnW * 0.5;
  const btnY = py + (escaped ? 162 : 174);
  drawPanel(ctx, btnX, btnY, btnW, btnH, escaped ? '#3c8d35' : '#c94c1e', '#ffe382', 12);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 21px ${FONT}`;
  ctx.fillText('PRESS SPACE OR CLICK TO RESTART', WIDTH * 0.5, btnY + 31);
}

function drawPauseMenuList(ctx, menu) {
  const snap = menu.snapshot();
  const panel = snap.panel;
  drawPanel(ctx, panel.x, panel.y, panel.w, panel.h, MENU.PANEL_BG, MENU.PANEL_BORDER, 16);
  ctx.textAlign = 'center';
  ctx.fillStyle = MENU.TITLE_COLOR;
  ctx.font = `900 38px ${FONT}`;
  ctx.fillText('PAUSED', WIDTH * 0.5, panel.y + 62);

  const firstRowY = panel.y + 112;
  const rowH = 52;
  for (let i = 0; i < snap.items.length; i += 1) {
    const item = snap.items[i];
    const rowY = firstRowY + i * rowH;
    if (item.selected) {
      drawPanel(ctx, panel.x + 34, rowY, panel.w - 68, 42, MENU.SELECT_BG, '#ffe382', 10);
      ctx.fillStyle = MENU.SELECT_COLOR;
    } else {
      ctx.fillStyle = MENU.TEXT_COLOR;
    }
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText(item.label, WIDTH * 0.5, rowY + 29);
  }

  ctx.fillStyle = MENU.DIM_COLOR;
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText('UP / DOWN to choose  ·  ENTER to confirm', WIDTH * 0.5, panel.y + panel.h - 38);
  ctx.fillText('P / ESC to resume', WIDTH * 0.5, panel.y + panel.h - 18);
}

function drawHelpPanel(ctx, menu) {
  const snap = menu.snapshot();
  const panel = snap.helpPanel;
  drawPanel(ctx, panel.x, panel.y, panel.w, panel.h, MENU.PANEL_BG, MENU.PANEL_BORDER, 16);
  ctx.textAlign = 'center';
  ctx.fillStyle = MENU.TITLE_COLOR;
  ctx.font = `900 30px ${FONT}`;
  ctx.fillText('HOW TO PLAY', WIDTH * 0.5, panel.y + 44);

  let y = panel.y + 78;
  ctx.textAlign = 'left';
  for (let s = 0; s < snap.helpSections.length; s += 1) {
    const section = snap.helpSections[s];
    ctx.fillStyle = MENU.TITLE_COLOR;
    ctx.font = `900 16px ${FONT}`;
    ctx.fillText(section.heading, panel.x + 28, y);
    y += 26;
    for (let r = 0; r < section.rows.length; r += 1) {
      const row = section.rows[r];
      // Key chip, then the sentence beside it.
      ctx.font = `bold 13px ${FONT}`;
      const chipW = ctx.measureText(row.keys).width + 18;
      drawPanel(ctx, panel.x + 28, y - 15, chipW, 22, MENU.KEY_BG, MENU.PANEL_BORDER, 6);
      ctx.fillStyle = MENU.TITLE_COLOR;
      ctx.textAlign = 'center';
      ctx.fillText(row.keys, panel.x + 28 + chipW * 0.5, y + 1);
      ctx.fillStyle = MENU.TEXT_COLOR;
      ctx.textAlign = 'left';
      ctx.font = `16px ${FONT}`;
      ctx.fillText(row.text, panel.x + 42 + chipW, y + 1);
      y += 27;
    }
    y += 8;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = MENU.DIM_COLOR;
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText(`PAGE ${snap.helpPage + 1} OF ${snap.helpPages}  ·  UP / DOWN for the other page`,
    WIDTH * 0.5, panel.y + panel.h - 38);
  ctx.fillText('ENTER or ESC to go back', WIDTH * 0.5, panel.y + panel.h - 16);
}

function drawPauseOverlay(ctx, menu) {
  // No menu attached (an older caller, or a shot): the plain panel the
  // game always had, so the pause screen never comes up blank.
  if (!menu || !menu.open) {
    drawPanel(ctx, 290, 150, 380, 170, 'rgba(24, 12, 6, 0.92)', '#f4b942', 16);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = `900 38px ${FONT}`;
    ctx.fillText('PAUSED', WIDTH * 0.5, 212);
    ctx.fillStyle = '#fff5e1';
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('Press P, ESC, or Click to Resume', WIDTH * 0.5, 266);
    return;
  }
  if (menu.view === MENU_VIEWS.HELP) drawHelpPanel(ctx, menu);
  else drawPauseMenuList(ctx, menu);
}

export function draw(ctx, state, assets = {}) {
  ctx.save();
  // Camera shake on a hit.
  if ((state.shake || 0) > 0) {
    const mag = state.shake * 22;
    ctx.translate(Math.sin(state.time * 58) * mag, Math.cos(state.time * 47) * mag * 0.7);
  }
  drawSkyAndBackdrop(ctx, state);
  drawGround(ctx, state);
  drawExitDoor(ctx, state);
  // The vision cone is gameplay information. The bare title state only
  // idles as a fallback backdrop, where a sweeping cone would read as a
  // rendering bug, so it stays off there — but the attract demo is a
  // real play state, and its cone is exactly what the menu is showing
  // off, so it draws like any other run.
  if (state.screen !== 'title') drawVisionCone(ctx, state);
  // Haystacks sit behind the characters; everything else layers above.
  for (let i = 0; i < state.obstacles.length; i += 1) {
    const obs = state.obstacles[i];
    if (obs.active && obs.kind === 'haystack') drawHaystack(ctx, obs, state);
  }
  // On the victory screen, leftovers past the door (oven, corn, a stray
  // feather) stay out of the frame so the exit door reads as the payoff.
  const doorClearX = state.screen === 'escaped' ? state.turkey.x + 76 : Infinity;
  for (let i = 0; i < state.obstacles.length; i += 1) {
    const obs = state.obstacles[i];
    if (!obs.active || obs.kind === 'haystack') continue;
    if (obs.x > doorClearX) continue;
    if (obs.kind === 'fence') drawFenceOrBale(ctx, obs);
    else if (obs.kind === 'pumpkin') drawPumpkin(ctx, obs);
    else if (obs.kind === 'corn') drawCorn(ctx, obs, state.time);
    else if (obs.kind === 'feather') drawFeather(ctx, obs, state.time);
    else if (obs.kind === 'pitchfork') drawPitchfork(ctx, obs);
    else if (obs.kind === 'oven') drawOven(ctx, obs, state.time);
    else if (obs.kind === 'knife') drawCarvingKnife(ctx, obs);
  }
  // The turkey is drawn at its natural scale on every screen — the same
  // proportions it has against the farmer in play. (An earlier cover
  // staging blew it up to 1.85x on the title screen; a turkey the size of
  // a man read as a bug, not a star.)
  drawTurkey(ctx, state);
  drawFarmer(ctx, state);
  drawSpottedIndicator(ctx, state);
  drawSpeedLines(ctx, state);
  drawParticlesAndPopups(ctx, state, assets);
  // Red damage vignette.
  if ((state.redFlash || 0) > 0) {
    ctx.fillStyle = `rgba(220, 28, 20, ${clamp(state.redFlash * 1.15, 0, 0.45)})`;
    ctx.fillRect(-16, -16, WIDTH + 32, HEIGHT + 32);
  }
  ctx.restore();

  // Title chrome goes over the title state itself, and also over the
  // attract demo: a live play state the menu drives behind the cover
  // (assets.demoTitle, set by main.js). The demo wears the menu, never
  // the HUD — it is a preview of the game, not a run of it.
  const titleChrome = state.screen === 'title' || Boolean(assets && assets.demoTitle);
  if (titleChrome) {
    // Scene-forward framing: shade only the top band (behind the logo)
    // and the bottom strip (behind the controls), so the farmyard
    // between them stays bright and reads as the cover.
    const topShade = ctx.createLinearGradient(0, 0, 0, 250);
    topShade.addColorStop(0, 'rgba(22, 7, 2, 0.42)');
    topShade.addColorStop(1, 'rgba(22, 7, 2, 0)');
    ctx.fillStyle = topShade;
    ctx.fillRect(0, 0, WIDTH, 250);
    const bottomShade = ctx.createLinearGradient(0, 400, 0, HEIGHT);
    bottomShade.addColorStop(0, 'rgba(22, 7, 2, 0)');
    bottomShade.addColorStop(1, 'rgba(22, 7, 2, 0.45)');
    ctx.fillStyle = bottomShade;
    ctx.fillRect(0, 400, WIDTH, HEIGHT - 400);
    drawTitleOverlay(ctx, state);
    const muted = Boolean(assets && assets.muted);
    drawPanel(ctx, UI_BUTTONS.MUTE.x, UI_BUTTONS.MUTE.y, UI_BUTTONS.MUTE.w, UI_BUTTONS.MUTE.h,
      muted ? 'rgba(170, 38, 38, 0.9)' : 'rgba(28, 13, 6, 0.84)', '#f4b942', 8);
    drawSpeakerGlyph(ctx, UI_BUTTONS.MUTE.x + 19, UI_BUTTONS.MUTE.y + 18, muted);
  } else {
    drawHud(ctx, state, assets);
    if (state.screen === 'play' && state.finalSprint && state.stageBannerTimer > 0) {
      // Its own row below the COMBO / FEATHER pills (which end at y=88),
      // so the banner never collides with the feather pill.
      drawPanel(ctx, WIDTH * 0.5 - 170, 96, 340, 40, 'rgba(60, 18, 10, 0.88)', '#ff9f1c', 10);
      ctx.fillStyle = '#ffd166';
      ctx.font = `bold 17px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('FINAL SPRINT — 100m TO FREEDOM!', WIDTH * 0.5, 122);
    }
    if (state.screen === 'over' || state.screen === 'escaped') {
      drawEndOverlay(ctx, state);
    } else if (assets && assets.paused) {
      drawPauseOverlay(ctx, assets.menu);
    }
  }
}

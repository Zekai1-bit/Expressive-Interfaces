const PALETTE = {
  skyTop: '#58bcc6',
  sky: '#66c8ce',
  skyLow: '#8fd3cc',
  haze: '#a9dcc8',
  horizon: '#86c49a',
  grassDeep: '#1f4a12',
  grassMid: '#3f7f1f',
  grassLight: '#6aa832',
  grassHighlight: '#9fd04a',
  flower: '#e8e030',
  flowerShade: '#c4b820',
  stemBase: '#d4ecc9'
};

const FIELD_GREENS = [PALETTE.grassDeep, PALETTE.grassMid, PALETTE.grassLight, PALETTE.grassHighlight];

function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function blendColour(hexA, hexB, amount, alpha = 1) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(a.r + (b.r - a.r) * amount);
  const g = Math.round(a.g + (b.g - a.g) * amount);
  const bl = Math.round(a.b + (b.b - a.b) * amount);
  return `rgba(${r}, ${g}, ${bl}, ${alpha})`;
}

function pickFieldGreenIndex(depth) {
  const roll = Math.random() * 0.7 + (1 - depth) * 0.45;
  return Math.min(FIELD_GREENS.length - 1, Math.floor(roll * FIELD_GREENS.length));
}

function drawSky(ctx, width, horizonY, unit) {
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.5, PALETTE.sky);
  sky.addColorStop(0.86, PALETTE.skyLow);
  sky.addColorStop(1, PALETTE.haze);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizonY + 2);

  for (let i = 0; i < 90; i++) {
    const radiusX = (60 + Math.random() * 240) * unit;
    const radiusY = radiusX * (0.2 + Math.random() * 0.3);
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255, 255, 255, 0.035)' : 'rgba(40, 140, 150, 0.035)';
    ctx.beginPath();
    ctx.ellipse(Math.random() * width, Math.random() * horizonY, radiusX, radiusY, Math.random() * 0.4 - 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFieldFluff(ctx, x, y, radius, alpha) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 1.3);
  glow.addColorStop(0, `rgba(255, 255, 255, ${0.6 * alpha})`);
  glow.addColorStop(0.6, `rgba(236, 243, 236, ${0.32 * alpha})`);
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.3, 0, Math.PI * 2);
  ctx.fill();

  const strands = Math.max(10, Math.round(radius * 3));
  ctx.strokeStyle = `rgba(250, 252, 250, ${0.55 * alpha})`;
  ctx.lineWidth = Math.max(0.4, radius * 0.045);
  ctx.beginPath();
  for (let i = 0; i < strands; i++) {
    const angle = Math.random() * Math.PI * 2;
    const reach = radius * (0.55 + Math.random() * 0.45);
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
  }
  ctx.stroke();
}

function drawYellowFlower(ctx, x, y, radius) {
  ctx.fillStyle = PALETTE.flowerShade;
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * 0.62, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = PALETTE.flower;
  ctx.lineWidth = Math.max(0.5, radius * 0.16);
  ctx.beginPath();
  const petals = Math.max(6, Math.round(radius * 2.2));
  for (let i = 0; i < petals; i++) {
    const angle = Math.PI + (i / (petals - 1)) * Math.PI;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * 0.7);
  }
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 250, 170, 0.6)';
  ctx.beginPath();
  ctx.ellipse(x, y - radius * 0.25, radius * 0.45, radius * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawFieldBackground(ctx, width, height, horizonY, unit) {
  const fieldDepth = height - horizonY;
  const ground = ctx.createLinearGradient(0, horizonY, 0, height);
  ground.addColorStop(0, PALETTE.horizon);
  ground.addColorStop(0.18, '#6fae5a');
  ground.addColorStop(0.5, PALETTE.grassMid);
  ground.addColorStop(1, PALETTE.grassDeep);
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizonY, width, fieldDepth);

  const marks = [];
  const bladeCount = Math.min(9000, Math.round((width * fieldDepth) / 45));
  for (let i = 0; i < bladeCount; i++) {
    const depth = Math.random();
    marks.push({ kind: 'blade', depth, x: Math.random() * width, y: horizonY + fieldDepth * depth });
  }
  const fluffCount = Math.round(width / 13);
  for (let i = 0; i < fluffCount; i++) {
    const depth = 0.03 + Math.random() * 0.72;
    marks.push({ kind: 'fluff', depth, x: Math.random() * width, y: horizonY + fieldDepth * depth });
  }
  const flowerCount = Math.round(width / 20);
  for (let i = 0; i < flowerCount; i++) {
    const depth = 0.03 + Math.random() * 0.75;
    marks.push({ kind: 'flower', depth, x: Math.random() * width, y: horizonY + fieldDepth * depth });
  }
  marks.sort((a, b) => a.y - b.y);

  ctx.lineCap = 'round';
  for (const mark of marks) {
    const nearness = mark.depth;
    if (mark.kind === 'blade') {
      const bladeHeight = (3 + nearness * nearness * 60) * unit * (0.6 + Math.random() * 0.8);
      const lean = (Math.random() - 0.4) * bladeHeight * 0.5;
      ctx.strokeStyle = blendColour(FIELD_GREENS[pickFieldGreenIndex(nearness)], PALETTE.haze, (1 - nearness) * 0.55, 0.5 + nearness * 0.45);
      ctx.lineWidth = (0.5 + nearness * 2.2) * unit;
      ctx.beginPath();
      ctx.moveTo(mark.x, mark.y);
      ctx.quadraticCurveTo(mark.x + lean * 0.2, mark.y - bladeHeight * 0.6, mark.x + lean, mark.y - bladeHeight);
      ctx.stroke();
    } else if (mark.kind === 'fluff') {
      const radius = (1.5 + nearness * 13) * unit;
      const stalk = radius * 1.6;
      ctx.strokeStyle = blendColour(PALETTE.grassLight, PALETTE.haze, 1 - nearness, 0.7);
      ctx.lineWidth = Math.max(0.5, radius * 0.12);
      ctx.beginPath();
      ctx.moveTo(mark.x, mark.y);
      ctx.lineTo(mark.x, mark.y - stalk);
      ctx.stroke();
      drawFieldFluff(ctx, mark.x, mark.y - stalk, radius, 0.55 + nearness * 0.45);
    } else {
      const radius = (1.2 + nearness * 8) * unit;
      drawYellowFlower(ctx, mark.x, mark.y - radius * 0.8, radius);
    }
  }

  const haze = ctx.createLinearGradient(0, horizonY - 12 * unit, 0, horizonY + fieldDepth * 0.3);
  haze.addColorStop(0, 'rgba(169, 220, 200, 0)');
  haze.addColorStop(0.15, 'rgba(169, 220, 200, 0.55)');
  haze.addColorStop(1, 'rgba(169, 220, 200, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizonY - 12 * unit, width, fieldDepth * 0.3 + 12 * unit);
}

function drawBokeh(ctx, bokeh, width, height, unit) {
  for (const light of bokeh) {
    const x = light.x * width;
    const y = light.y * height;
    const radius = light.size * unit;
    ctx.fillStyle = `rgba(255, 255, 255, ${light.alpha})`;
    ctx.beginPath();
    if (light.shape === 'hex') {
      for (let side = 0; side < 6; side++) {
        const angle = (side / 6) * Math.PI * 2 + light.spin;
        ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
      }
      ctx.closePath();
    } else {
      ctx.arc(x, y, radius, 0, Math.PI * 2);
    }
    ctx.fill();
    if (light.shape === 'core') {
      ctx.fillStyle = `rgba(255, 255, 240, ${light.alpha * 1.8})`;
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGrassRow(ctx, row, width, height, unit, time, wind) {
  const rowY = row.y * height;
  const bladeTip = (blade) => {
    const bladeHeight = blade.height * unit;
    const sway = (Math.sin(time * 0.005 * blade.swayRate + blade.phase) * 0.3 + wind * 0.5 + blade.lean) * bladeHeight * 0.35;
    return { x: blade.x * width + sway, y: rowY + blade.dy * height - bladeHeight, sway };
  };

  for (let colour = 0; colour < FIELD_GREENS.length; colour++) {
    ctx.fillStyle = row.tints[colour];
    ctx.beginPath();
    for (const blade of row.blades) {
      if (blade.colour !== colour) continue;
      const baseX = blade.x * width;
      const baseY = rowY + blade.dy * height;
      const halfWidth = (blade.width * unit) / 2;
      const tip = bladeTip(blade);
      ctx.moveTo(baseX - halfWidth, baseY);
      ctx.quadraticCurveTo(baseX - halfWidth * 0.4 + tip.sway * 0.35, (baseY + tip.y) / 2, tip.x, tip.y);
      ctx.quadraticCurveTo(baseX + halfWidth * 0.4 + tip.sway * 0.35, (baseY + tip.y) / 2, baseX + halfWidth, baseY);
    }
    ctx.fill();
  }

  for (const blade of row.blades) {
    if (blade.flowerSize === 0) continue;
    const tip = bladeTip(blade);
    drawYellowFlower(ctx, tip.x, tip.y, blade.flowerSize * unit);
  }
}

function drawSprout(ctx, x, y, size) {
  ctx.fillStyle = PALETTE.grassLight;
  ctx.beginPath();
  ctx.ellipse(x - size * 0.45, y - size * 0.35, size * 0.55, size * 0.18, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.grassHighlight;
  ctx.beginPath();
  ctx.ellipse(x + size * 0.45, y - size * 0.4, size * 0.55, size * 0.18, 0.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawStem(ctx, pose) {
  const segments = 14;
  ctx.lineCap = 'round';
  let previousX = pose.baseX;
  let previousY = pose.baseY;
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const inverse = 1 - t;
    const x = inverse * inverse * pose.baseX + 2 * inverse * t * pose.ctrlX + t * t * pose.headX;
    const y = inverse * inverse * pose.baseY + 2 * inverse * t * pose.ctrlY + t * t * pose.headY;
    ctx.strokeStyle = blendColour(PALETTE.stemBase, '#ffffff', Math.min(1, t * 1.6), 0.96);
    ctx.lineWidth = pose.stemWidth * (1 - 0.55 * t);
    ctx.beginPath();
    ctx.moveTo(previousX, previousY);
    ctx.lineTo(x, y);
    ctx.stroke();
    previousX = x;
    previousY = y;
  }
}

function drawBud(ctx, x, y, size, angle, openness) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.grassMid;
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.5, size * 0.4, size * 0.75, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.grassHighlight;
  ctx.lineWidth = Math.max(0.8, size * 0.06);
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(i * size * 0.25, -size * 0.6, i * size * 0.12, -size * 1.15);
  }
  ctx.stroke();
  ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + openness * 0.7})`;
  ctx.beginPath();
  ctx.ellipse(0, -size * 1.15, size * 0.32 * (0.4 + openness), size * 0.22 * (0.4 + openness), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPuffHead(ctx, headSeeds, radius, visibleCount, fullness) {
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.45);
  halo.addColorStop(0, `rgba(255, 255, 255, ${0.42 * fullness})`);
  halo.addColorStop(0.5, `rgba(235, 255, 250, ${0.2 * fullness})`);
  halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.45, 0, Math.PI * 2);
  ctx.fill();

  const shown = headSeeds.slice(0, visibleCount);
  const tips = shown.map((seed) => ({
    seed,
    x: Math.cos(seed.angle) * seed.reach * radius,
    y: Math.sin(seed.angle) * seed.reach * radius
  }));

  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = Math.max(0.5, radius * 0.006);
  ctx.beginPath();
  for (const tip of tips) {
    const bendX = -tip.y * tip.seed.curve * 0.6;
    const bendY = tip.x * tip.seed.curve * 0.6;
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(tip.x * 0.5 + bendX, tip.y * 0.5 + bendY, tip.x, tip.y);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = Math.max(0.5, radius * 0.007);
  ctx.beginPath();
  for (const tip of tips) {
    const rayLength = radius * 0.15 * tip.seed.burst;
    for (let ray = 0; ray < tip.seed.rays; ray++) {
      const angle = (ray / tip.seed.rays) * Math.PI * 2 + tip.seed.twist;
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(tip.x + Math.cos(angle) * rayLength, tip.y + Math.sin(angle) * rayLength);
    }
  }
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  for (const tip of tips) {
    const dot = Math.max(0.8, radius * 0.012) * (0.6 + tip.seed.depth * 0.6);
    ctx.moveTo(tip.x + dot, tip.y);
    ctx.arc(tip.x, tip.y, dot, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, radius * 0.09), 0, Math.PI * 2);
  ctx.fill();
}

function drawPlant(ctx, plant, pose, unit) {
  if (!pose) return;
  const growth = plant.growth;
  const leafSize = 16 * unit * plant.scale + 2;
  if (growth < 0.15) {
    drawSprout(ctx, pose.baseX, pose.baseY, leafSize * (growth / 0.15));
    return;
  }
  drawSprout(ctx, pose.baseX, pose.baseY, leafSize);
  drawStem(ctx, pose);
  if (growth < 0.7) {
    if (growth >= 0.45) drawBud(ctx, pose.headX, pose.headY, pose.budSize, pose.angle, (growth - 0.45) / 0.25);
    return;
  }
  if (!plant.sprite) return;
  const drawnSize = plant.sprite.size * (pose.radius / plant.sprite.radius);
  ctx.save();
  ctx.translate(pose.headX, pose.headY);
  ctx.rotate(pose.angle * 0.5);
  ctx.drawImage(plant.sprite.canvas, -drawnSize / 2, -drawnSize / 2, drawnSize, drawnSize);
  ctx.restore();
}

function drawSeeds(ctx, seeds, width, height, unit, glowSprite) {
  ctx.lineCap = 'round';
  const line = Math.max(0.6, 0.8 * unit);
  for (const seed of seeds) {
    if (seed.alpha <= 0) continue;
    const tail = seed.tailLength * unit;
    const burst = seed.burstSize * unit;
    const glowSize = burst * 4.2;
    ctx.save();
    ctx.globalAlpha = seed.alpha;
    ctx.translate(seed.x * width, seed.y * height);
    ctx.rotate(seed.rot);
    ctx.drawImage(glowSprite, -glowSize / 2, -glowSize / 2, glowSize, glowSize);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(seed.tailCurve * tail, tail * 0.5, seed.tailCurve * tail * 0.3, tail);
    ctx.stroke();

    ctx.fillStyle = 'rgba(246, 250, 240, 0.95)';
    ctx.beginPath();
    ctx.ellipse(seed.tailCurve * tail * 0.3, tail, line * 1.1, line * 3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = line * 0.8;
    ctx.beginPath();
    for (let ray = 0; ray < seed.rayLengths.length; ray++) {
      const angle = (ray / seed.rayLengths.length) * Math.PI * 2 + seed.twist;
      const length = burst * seed.rayLengths[ray];
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(Math.cos(angle + 0.2) * length * 0.5, Math.sin(angle + 0.2) * length * 0.5, Math.cos(angle) * length, Math.sin(angle) * length);
    }
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, line * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawGustCharge(ctx, x, y, charge, unit, time) {
  const radius = (18 + charge * 70) * unit;
  const breathing = 1 + Math.sin(time * 0.008) * 0.05;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * breathing);
  glow.addColorStop(0, `rgba(255, 255, 255, ${0.05 + charge * 0.12})`);
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, radius * breathing, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 + charge * 0.45})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, radius * breathing, 0, Math.PI * 2);
  ctx.stroke();
}

function drawMeadow(ctx, frame) {
  const { width, height, unit, time, wind } = frame;
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(frame.backgroundLayer, 0, 0, width, height);
  drawBokeh(ctx, frame.bokeh, width, height, unit);

  const layers = frame.grassRows.map((row) => ({ y: row.y, row }))
    .concat(frame.plants.map((plant) => ({ y: plant.baseY, plant })))
    .sort((a, b) => a.y - b.y);
  for (const layer of layers) {
    if (layer.row) drawGrassRow(ctx, layer.row, width, height, unit, time, wind);
    else {
      ctx.save();
      ctx.globalAlpha = 1 - layer.plant.witherProgress;
      drawPlant(ctx, layer.plant, layer.plant.pose, unit);
      ctx.restore();
    }
  }

  drawSeeds(ctx, frame.seeds, width, height, unit, frame.glowSprite);
  if (frame.gustCharge > 0) drawGustCharge(ctx, frame.pointerX, frame.pointerY, frame.gustCharge, unit, time);
}

function buildBackgroundLayer(width, height, horizonY, unit, dpr) {
  const layer = document.createElement('canvas');
  layer.width = Math.round(width * dpr);
  layer.height = Math.round(height * dpr);
  const layerCtx = layer.getContext('2d');
  layerCtx.scale(dpr, dpr);
  drawSky(layerCtx, width, horizonY, unit);
  drawFieldBackground(layerCtx, width, height, horizonY, unit);
  return layer;
}

function buildHeadSprite(headSeeds, radius, visibleCount, fullness, dpr) {
  const size = Math.ceil(radius * 3.1);
  const sprite = document.createElement('canvas');
  sprite.width = Math.round(size * dpr);
  sprite.height = Math.round(size * dpr);
  const spriteCtx = sprite.getContext('2d');
  spriteCtx.scale(dpr, dpr);
  spriteCtx.translate(size / 2, size / 2);
  drawPuffHead(spriteCtx, headSeeds, radius, visibleCount, fullness);
  return { canvas: sprite, size, radius };
}

function buildGlowSprite() {
  const size = 64;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const spriteCtx = sprite.getContext('2d');
  const glow = spriteCtx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  glow.addColorStop(0.4, 'rgba(255, 255, 255, 0.18)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  spriteCtx.fillStyle = glow;
  spriteCtx.fillRect(0, 0, size, size);
  return sprite;
}

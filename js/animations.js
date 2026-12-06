const SEED_GRAVITY = 0.01;
const SEED_FALL_SPEED = 0.03;
const SEED_LIFETIME = 26;
const GROW_SECONDS = 7;
let lastTimestamp = 0;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function easeOutCubic(progress) {
  return 1 - Math.pow(1 - progress, 3);
}

function updateWind(world, dt) {
  world.gustBoost *= Math.exp(-dt / 1.8);
  const target = dandelionMachine.windTarget + world.gustBoost;
  world.wind += (target - world.wind) * (1 - Math.exp(-dt * 1.4));
  world.windSide += (world.windSideTarget - world.windSide) * (1 - Math.exp(-dt * 1.2));
}

function computePlantPose(plant, view, time, wind, windSide) {
  const baseX = plant.x * view.width;
  const baseY = plant.baseY * view.height;
  const stemProgress = easeOutCubic(clamp((plant.growth - 0.15) / 0.4, 0, 1));
  const length = Math.max(2, plant.heightFrac * view.height * stemProgress);
  const sway = Math.sin(time * 0.005 * plant.swayRate + plant.phase) * (0.025 + wind * 0.03) + wind * windSide * 0.05;
  const droop = plant.witherProgress * plant.witherProgress * 0.9;
  const angle = plant.bend + sway + plant.lean + droop;
  const headGrowth = easeOutCubic(clamp((plant.growth - 0.7) / 0.3, 0, 1));
  const fullRadius = HEAD_RADIUS * plant.scale * view.unit;
  return {
    baseX,
    baseY,
    angle,
    headX: baseX + Math.sin(angle) * length,
    headY: baseY - Math.cos(angle) * length,
    ctrlX: baseX + Math.sin(angle * 0.3) * length * 0.5,
    ctrlY: baseY - Math.cos(angle * 0.3) * length * 0.55,
    fullRadius,
    radius: fullRadius * (0.45 + 0.55 * headGrowth),
    stemWidth: Math.max(1.2, 7 * plant.scale * view.unit),
    budSize: fullRadius * 0.32 * clamp((plant.growth - 0.4) / 0.3, 0.3, 1)
  };
}

function updatePlants(world, view, dt, time) {
  const pointer = world.pointer;
  const easing = 1 - Math.exp(-dt * 4);
  for (const plant of world.plants) {
    if (plant.growth < 1) plant.growth = Math.min(1, plant.growth + dt / GROW_SECONDS);
    if (plant.life === 'withering') plant.witherProgress = Math.min(1, plant.witherProgress + dt / WITHER_SECONDS);

    plant.leanTarget = 0;
    const pose = plant.pose;
    if (pose && plant.life === 'alive' && plant.growth >= 0.7 && pointer.presence === 'here' && pointer.mode !== 'charging') {
      const dx = pointer.x - pose.headX;
      const dy = pointer.y - pose.headY;
      if (Math.hypot(dx, dy) < pose.radius * 1.6) {
        plant.leanTarget = clamp(dx / (pose.radius * 1.6), -1, 1) * 0.22;
      }
    }
    plant.lean += (plant.leanTarget - plant.lean) * easing;
    plant.pose = computePlantPose(plant, view, time, world.wind, world.windSide);
  }
  world.plants = world.plants.filter((plant) => plant.witherProgress < 1);
}

function updateSeeds(world, dt, time) {
  const settle = 1 - Math.exp(-dt * 0.7);
  for (const seed of world.seeds) {
    seed.age += dt;
    if (seed.mode === 'flying') {
      const drift = (0.012 + world.wind * 0.045) * world.windSide;
      const flutter = Math.sin(time * 0.0011 + seed.phase) * 0.012;
      const lateFall = seed.age > SEED_LIFETIME ? 0.08 : 0;
      const lift = Math.cos(time * 0.0009 + seed.phase * 1.7) * 0.012 + world.gustBoost * 0.004;
      seed.vx += (drift + flutter - seed.vx) * settle;
      seed.vy += (SEED_FALL_SPEED + lateFall - lift - seed.vy) * settle + SEED_GRAVITY * dt;
      seed.x += seed.vx * dt;
      seed.y += seed.vy * dt;
      seed.rot = seed.baseRot + Math.sin(seed.age * seed.spin + seed.phase) * 0.5;
      seed.alpha = Math.min(1, seed.alpha + dt * 4);

      if (seed.x > 0.97 || seed.x < 0.01 || seed.y < -0.04) seed.mode = 'leaving';
      else if (seed.vy > 0 && seed.y >= seed.landY) landSeed(seed);
    } else if (seed.mode === 'leaving') {
      seed.x += seed.vx * dt;
      seed.y += seed.vy * dt;
      seed.alpha -= dt * 1.4;
      if (seed.alpha <= 0) seed.mode = 'gone';
    } else if (seed.mode === 'settling') {
      seed.y += dt * 0.004;
      seed.alpha -= dt * 1.2;
      if (seed.alpha <= 0) seed.mode = 'gone';
    }
  }
  world.seeds = world.seeds.filter((seed) => seed.mode !== 'gone');
}

function updateBokeh(world, dt) {
  for (const light of world.bokeh) {
    light.x += (0.003 + world.wind * 0.006) * world.windSide * light.depth * dt;
    light.spin += dt * 0.05;
    if (light.x > 1.05) light.x = -0.05;
    if (light.x < -0.05) light.x = 1.05;
  }
}

function updateHeadSprites(world, view) {
  for (const plant of world.plants) {
    if (plant.growth < 0.7 || !plant.pose) continue;
    const ripeness = easeOutCubic(clamp((plant.growth - 0.7) / 0.3, 0, 1));
    const visible = Math.min(plant.headSeeds.length, Math.ceil(plant.seedTotal * ripeness));
    const fullness = visible / plant.seedTotal;
    const key = `${visible}|${plant.headSeeds.length}|${Math.round(plant.pose.fullRadius)}|${view.dpr}`;
    if (key === plant.spriteKey) continue;
    plant.sprite = buildHeadSprite(plant.headSeeds, plant.pose.fullRadius, visible, fullness, view.dpr);
    plant.spriteKey = key;
  }
}

function tick(timestamp) {
  const dt = lastTimestamp ? Math.min(0.05, (timestamp - lastTimestamp) / 1000) : 1 / 60;
  lastTimestamp = timestamp;

  updateWind(world, dt);
  checkHoldForGust(timestamp);
  updatePlants(world, view, dt, timestamp);
  updateSeeds(world, dt, timestamp);
  updateBokeh(world, dt);
  updateHeadSprites(world, view);
  dandelionMachine.update(dt, summariseMeadow());
  reflectIdleness(timestamp);

  drawMeadow(ctx, {
    width: view.width,
    height: view.height,
    unit: view.unit,
    time: timestamp,
    wind: world.wind * world.windSide,
    backgroundLayer: world.backgroundLayer,
    bokeh: world.bokeh,
    grassRows: world.grassRows,
    plants: world.plants,
    seeds: world.seeds,
    glowSprite: world.glowSprite,
    gustCharge: world.pointer.mode === 'charging' ? world.pointer.charge : 0,
    pointerX: world.pointer.x,
    pointerY: world.pointer.y
  });

  requestAnimationFrame(tick);
}

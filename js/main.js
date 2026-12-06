const MAX_PLANTS = 14;
const HEAD_RADIUS = 125;
const HORIZON = 0.62;
const GROUND_TOP = 0.70;
const GROUND_BOTTOM = 0.96;
const HOLD_FOR_GUST_MS = 250;
const GUST_WIND_CAP = 0.9;
const PLANT_SPACING = 0.85;
const SPOT_SEARCH_STEPS = 5;
const WITHER_SECONDS = 5;
const MIN_BALD_SECONDS = 10;
const MAX_FADING_AT_ONCE = 1;
let plantsBorn = 0;
const IDLE_AFTER_MS = 7000;

const canvas = document.getElementById('meadow-canvas');
const ctx = canvas.getContext('2d');
const windAudio = document.getElementById('wind-audio');
const soundButton = document.getElementById('sound-button');

const view = { width: 0, height: 0, dpr: 1, unit: 1 };

const world = {
  plants: [],
  seeds: [],
  bokeh: [],
  grassRows: [],
  wind: 0.2,
  windSide: 1,
  windSideTarget: 1,
  gustBoost: 0,
  backgroundLayer: null,
  glowSprite: buildGlowSprite(),
  lastActivity: 0,
  pointer: {
    mode: 'idle',
    presence: 'away',
    downTarget: 'open',
    x: 0, y: 0,
    lastX: 0, lastY: 0, lastTime: 0,
    downX: 0, downY: 0, downTime: 0,
    travelled: 0,
    chargeStart: 0,
    charge: 0
  }
};

const dandelionMachine = {
  current: 'meadow',
  timeInState: 0,
  windTarget: 0.2,
  releaseCount: 0,
  gustCount: 0,
  states: {
    meadow:   { wind: 0.2 },
    gather:   { wind: 0.35 },
    release:  { wind: 0.5 },
    drift:    { wind: 0.4 },
    landGrow: { wind: 0.28 }
  },

  transition(next) {
    if (next === this.current) return;
    document.body.classList.remove(`state-${this.current}`);
    this.current = next;
    this.timeInState = 0;
    this.windTarget = this.states[next].wind;
    document.body.classList.add(`state-${next}`);
    this.refreshCue();
  },

  notify(event) {
    if (event === 'seedsReleased') {
      this.releaseCount += 1;
      this.transition('release');
    } else if (event === 'gustBlown') {
      this.gustCount += 1;
    } else if (event === 'seedLanded' && this.current === 'drift') {
      this.transition('landGrow');
    }
    this.refreshCue();
  },

  update(dt, summary) {
    this.timeInState += dt;
    const attention = summary.nearHead || summary.charging;
    if (this.current === 'meadow') {
      if (summary.airborne > 0) this.transition('drift');
      else if (attention) this.transition('gather');
    } else if (this.current === 'gather') {
      if (!attention && this.timeInState > 0.8) this.transition(summary.airborne > 0 ? 'drift' : 'meadow');
    } else if (this.current === 'release') {
      if (this.timeInState > 0.9) this.transition(summary.airborne > 0 ? 'drift' : 'meadow');
    } else if (this.current === 'drift') {
      if (summary.airborne === 0) this.transition(summary.growing > 0 ? 'landGrow' : 'meadow');
    } else if (this.current === 'landGrow') {
      if (summary.airborne === 0 && summary.growing === 0) this.transition('meadow');
    }
  },

  refreshCue() {
    let cue = 'none';
    if (this.releaseCount === 0) cue = 'drag';
    else if (this.gustCount === 0) cue = 'gust';
    document.body.dataset.cue = cue;
  },

  restart() {
    this.releaseCount = 0;
    this.gustCount = 0;
    this.transition('meadow');
    this.windTarget = this.states.meadow.wind;
    this.refreshCue();
  }
};

function summariseMeadow() {
  const pointer = world.pointer;
  return {
    airborne: world.seeds.filter((seed) => seed.mode === 'flying').length,
    growing: world.plants.filter((plant) => plant.growth < 1 || plant.life === 'withering').length,
    nearHead: pointer.presence === 'here' && findHeadNear(pointer.x, pointer.y, 1.6) !== null,
    charging: pointer.mode === 'charging'
  };
}

function makeHeadSeeds(count) {
  const seeds = [];
  for (let i = 0; i < count; i++) {
    const depth = Math.random() * 2 - 1;
    seeds.push({
      angle: i * 2.39996 + Math.random() * 0.3,
      reach: 0.08 + 0.92 * Math.sqrt(1 - depth * depth),
      depth: (depth + 1) / 2,
      curve: Math.random() * 2 - 1,
      rays: 7 + Math.floor(Math.random() * 5),
      burst: 0.7 + Math.random() * 0.5,
      twist: Math.random() * Math.PI
    });
  }
  return seeds;
}

function createPlant({ x, baseY, scale, heightFrac, growth, bend }) {
  const seedTotal = Math.round(36 + 56 * scale);
  return {
    x,
    baseY,
    scale,
    heightFrac,
    growth,
    bend: bend ?? (Math.random() * 0.24 - 0.06),
    phase: Math.random() * Math.PI * 2,
    swayRate: 0.22 + Math.random() * 0.12,
    lean: 0,
    leanTarget: 0,
    headSeeds: makeHeadSeeds(seedTotal),
    seedTotal,
    sprite: null,
    spriteKey: '',
    releaseDebt: 0,
    baldSince: null,
    born: ++plantsBorn,
    life: 'alive',
    witherProgress: 0,
    pose: null
  };
}

function plantStartingMeadow() {
  const portrait = view.height > view.width;
  const layout = portrait
    ? [
        { x: 0.12, heightFrac: 0.27, scale: 0.62, bend: 0.04 },
        { x: 0.26, heightFrac: 0.44, scale: 1, bend: 0.06 },
        { x: 0.4, heightFrac: 0.2, scale: 0.58, bend: 0.12 }
      ]
    : [
        { x: 0.12, heightFrac: 0.3, scale: 0.62, bend: 0.05 },
        { x: 0.23, heightFrac: 0.52, scale: 1, bend: 0.12 },
        { x: 0.33, heightFrac: 0.24, scale: 0.6, bend: 0.3 }
      ];
  return layout.map((spot) => createPlant({ ...spot, baseY: 0.995, growth: 1 }));
}

function makeGrassRows(width) {
  return [0.3, 0.55, 0.8, 1].map((depth) => {
    const count = Math.round(width / (2.2 + (1 - depth) * 4));
    const blades = [];
    for (let i = 0; i < count; i++) {
      blades.push({
        x: Math.random(),
        dy: (Math.random() - 0.5) * 0.025,
        height: (10 + depth * 60) * (0.55 + Math.random() * 0.9),
        width: (1.6 + depth * 3.4) * (0.7 + Math.random() * 0.6),
        colour: pickFieldGreenIndex(depth),
        lean: (Math.random() - 0.45) * 0.6,
        swayRate: 0.25 + Math.random() * 0.25,
        phase: Math.random() * Math.PI * 2,
        flowerSize: Math.random() < 0.035 ? (3 + depth * 6) * (0.8 + Math.random() * 0.4) : 0
      });
    }
    return {
      y: HORIZON + (1 - HORIZON) * depth,
      blades,
      tints: FIELD_GREENS.map((colour) => blendColour(colour, PALETTE.haze, (1 - depth) * 0.35, 0.92))
    };
  });
}

function makeBokeh() {
  const lights = [];
  for (let i = 0; i < 26; i++) {
    const roll = Math.random();
    lights.push({
      x: Math.random(),
      y: Math.random() * HORIZON * 0.95,
      size: 4 + Math.random() * 20,
      alpha: 0.08 + Math.random() * 0.22,
      shape: roll < 0.25 ? 'hex' : roll < 0.55 ? 'core' : 'circle',
      depth: 0.4 + Math.random() * 0.6,
      spin: Math.random() * Math.PI
    });
  }
  return lights;
}

function releaseSeeds(plant, velocity, distance, sweepShare = 1) {
  if (plant.headSeeds.length === 0 || !plant.pose) return;
  const speed = Math.hypot(velocity.x, velocity.y);
  plant.releaseDebt += sweepShare * (2 + speed * 12) * (1 + Math.min(distance, 600) / 600);
  const count = Math.min(plant.headSeeds.length, Math.floor(plant.releaseDebt));
  if (count === 0) return;
  plant.releaseDebt -= count;
  const power = clamp(0.4 + speed * 0.6 + distance / 800, 0.4, 2.2);
  const directionX = speed > 0 ? velocity.x / speed : 1;
  const directionY = speed > 0 ? velocity.y / speed : 0;
  const pose = plant.pose;
  const headAngle = pose.angle * 0.5;

  const tipPosition = (seed) => {
    const localX = Math.cos(seed.angle) * seed.reach * pose.radius;
    const localY = Math.sin(seed.angle) * seed.reach * pose.radius;
    return {
      x: pose.headX + localX * Math.cos(headAngle) - localY * Math.sin(headAngle),
      y: pose.headY + localX * Math.sin(headAngle) + localY * Math.cos(headAngle)
    };
  };

  const nearestFirst = plant.headSeeds
    .map((seed) => ({ seed, tip: tipPosition(seed) }))
    .sort((a, b) => Math.hypot(a.tip.x - world.pointer.x, a.tip.y - world.pointer.y) - Math.hypot(b.tip.x - world.pointer.x, b.tip.y - world.pointer.y))
    .slice(0, count);

  for (const { seed, tip } of nearestFirst) {
    const startY = tip.y / view.height;
    world.seeds.push({
      x: tip.x / view.width,
      y: startY,
      vx: (directionX < 0 ? -1 : 1) * (0.03 + Math.abs(directionX) * 0.05 + Math.random() * 0.03) * power,
      vy: (-0.05 - Math.random() * 0.06 + directionY * 0.03) * power,
      baseRot: -0.45 + Math.random() * 0.3,
      rot: 0,
      spin: 0.4 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2,
      age: 0,
      alpha: 0.6,
      mode: 'flying',
      landY: clamp(Math.max(GROUND_TOP + Math.random() * (GROUND_BOTTOM - GROUND_TOP), startY + 0.04), GROUND_TOP, GROUND_BOTTOM),
      tailLength: 22 + Math.random() * 14,
      tailCurve: Math.random() * 0.5 - 0.25,
      burstSize: 7 + Math.random() * 3,
      twist: Math.random() * Math.PI,
      rayLengths: Array.from({ length: 9 + Math.floor(Math.random() * 4) }, () => 0.6 + Math.random() * 0.5)
    });
    plant.headSeeds.splice(plant.headSeeds.indexOf(seed), 1);
    if (plant.headSeeds.length === 0) plant.baldSince = performance.now();
  }
  dandelionMachine.notify('seedsReleased');
}

function plantSizeForDepth(baseY) {
  const depth = clamp((baseY - GROUND_TOP) / (GROUND_BOTTOM - GROUND_TOP), 0, 1);
  return { scale: 0.28 + 0.42 * depth, heightFrac: 0.08 + 0.16 * depth };
}

function fullHeadSpot(x, baseY, scale, heightFrac, bend) {
  const length = heightFrac * view.height;
  return {
    x: x * view.width + Math.sin(bend) * length,
    y: baseY * view.height - Math.cos(bend) * length,
    radius: HEAD_RADIUS * scale * view.unit
  };
}

function livingPlants() {
  return world.plants.filter((plant) => plant.life === 'alive');
}

function isBald(plant) {
  return plant.growth >= 1 && plant.headSeeds.length === 0;
}

function hasRoomFor(spot, ignoring = null) {
  return livingPlants().every((plant) => {
    if (plant === ignoring) return true;
    const other = fullHeadSpot(plant.x, plant.baseY, plant.scale, plant.heightFrac, plant.bend);
    return Math.hypot(spot.x - other.x, spot.y - other.y) >= PLANT_SPACING * (spot.radius + other.radius);
  });
}

function findOpenSpot(x, baseY, bend, ignoring = null) {
  const depths = [baseY, baseY - 0.05, baseY + 0.05].map((y) => clamp(y, GROUND_TOP, GROUND_BOTTOM));
  for (let step = 0; step <= SPOT_SEARCH_STEPS; step++) {
    for (const side of step === 0 ? [0] : [1, -1]) {
      const candidateX = x + side * step * 0.02;
      if (candidateX < 0.04 || candidateX > 0.96) continue;
      for (const candidateY of depths) {
        const size = plantSizeForDepth(candidateY);
        if (hasRoomFor(fullHeadSpot(candidateX, candidateY, size.scale, size.heightFrac, bend), ignoring)) {
          return { x: candidateX, baseY: candidateY };
        }
      }
    }
  }
  return null;
}

function stemToWitherFor(bend) {
  if (world.plants.filter((plant) => plant.life === 'withering').length >= MAX_FADING_AT_ONCE) return null;
  const now = performance.now();
  const baldStems = livingPlants().filter((plant) => isBald(plant) && now - plant.baldSince >= MIN_BALD_SECONDS * 1000);
  if (baldStems.length === 0) return null;
  const oldest = baldStems.reduce((a, b) => (b.born < a.born ? b : a));
  const spot = findOpenSpot(oldest.x, oldest.baseY, bend, oldest) || { x: oldest.x, baseY: oldest.baseY };
  return { stem: oldest, spot };
}

function witherStem(plant) {
  plant.life = 'withering';
  plant.witherProgress = 0;
}

function landSeed(seed) {
  const bend = Math.random() * 0.24 - 0.06;
  let spot = livingPlants().length < MAX_PLANTS ? findOpenSpot(seed.x, seed.landY, bend) : null;
  if (!spot) {
    const makeWay = stemToWitherFor(bend);
    if (makeWay) {
      witherStem(makeWay.stem);
      spot = makeWay.spot;
    }
  }
  if (spot) {
    growDandelion(spot.x, spot.baseY, bend);
    seed.mode = 'gone';
  } else {
    seed.mode = 'settling';
  }
  dandelionMachine.notify('seedLanded');
}

function growDandelion(x, baseY, bend) {
  world.plants.push(createPlant({ x, baseY, bend, growth: 0, ...plantSizeForDepth(baseY) }));
}

function gustDirection(origin, reach) {
  if (!origin) return Math.random() < 0.5 ? -1 : 1;
  const reached = world.plants.filter((plant) => isRipe(plant) && Math.hypot(plant.pose.headX - origin.x, plant.pose.headY - origin.y) - plant.pose.radius <= reach);
  const targets = reached.length ? reached : world.plants.filter((plant) => plant.pose);
  if (targets.length === 0) return 1;
  const centreX = targets.reduce((sum, plant) => sum + plant.pose.headX, 0) / targets.length;
  return origin.x > centreX ? -1 : 1;
}

function blowGust(strength, origin) {
  const gustWind = GUST_WIND_CAP * (0.5 + 0.5 * strength);
  world.gustBoost = Math.min(GUST_WIND_CAP, world.gustBoost + gustWind);
  const reach = (0.2 + 0.3 * strength) * view.height;
  const side = gustDirection(origin, reach);
  world.windSideTarget = side;
  const push = { x: side * (0.3 + gustWind * 0.5), y: -0.25 };
  for (const plant of world.plants) {
    if (!isRipe(plant)) continue;
    const gapToHeadEdge = origin ? Math.hypot(plant.pose.headX - origin.x, plant.pose.headY - origin.y) - plant.pose.radius : 0;
    if (gapToHeadEdge > reach) continue;
    releaseSeeds(plant, push, 300);
  }
  dandelionMachine.notify('gustBlown');
}

function pointerPosition(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function isRipe(plant) {
  return plant.growth >= 0.85 && plant.headSeeds.length > 0 && plant.pose !== null;
}

function findHeadNear(x, y, reach) {
  for (const plant of world.plants) {
    if (!isRipe(plant)) continue;
    if (Math.hypot(x - plant.pose.headX, y - plant.pose.headY) < plant.pose.radius * reach) return plant;
  }
  return null;
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / lengthSquared, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function registerActivity() {
  world.lastActivity = performance.now();
}

function startDrag(event) {
  const position = pointerPosition(event);
  const pointer = world.pointer;
  pointer.mode = 'pressing';
  pointer.presence = 'here';
  pointer.downTarget = findHeadNear(position.x, position.y, 1.6) ? 'head' : 'open';
  pointer.x = pointer.lastX = pointer.downX = position.x;
  pointer.y = pointer.lastY = pointer.downY = position.y;
  pointer.lastTime = pointer.downTime = performance.now();
  pointer.travelled = 0;
  pointer.charge = 0;
  registerActivity();
  try { canvas.setPointerCapture(event.pointerId); } catch (error) { }
}

function trackPointer(event) {
  const position = pointerPosition(event);
  const pointer = world.pointer;
  const now = performance.now();
  pointer.presence = 'here';
  pointer.x = position.x;
  pointer.y = position.y;
  registerActivity();

  if (pointer.mode === 'pressing' || pointer.mode === 'dragging') {
    const segment = Math.hypot(position.x - pointer.lastX, position.y - pointer.lastY);
    pointer.travelled += segment;
    if (pointer.mode === 'pressing' && pointer.travelled > 8) pointer.mode = 'dragging';
    if (pointer.mode === 'dragging') sweepThroughHeads(pointer, position, now);
  }
  pointer.lastX = position.x;
  pointer.lastY = position.y;
  pointer.lastTime = now;
}

function sweepThroughHeads(pointer, position, now) {
  const elapsed = Math.max(1, now - pointer.lastTime);
  const velocity = { x: (position.x - pointer.lastX) / elapsed, y: (position.y - pointer.lastY) / elapsed };
  for (const plant of world.plants) {
    if (!isRipe(plant)) continue;
    const gap = distanceToSegment(plant.pose.headX, plant.pose.headY, pointer.lastX, pointer.lastY, position.x, position.y);
    if (gap < plant.pose.radius * 1.05) {
      const segment = Math.hypot(position.x - pointer.lastX, position.y - pointer.lastY);
      releaseSeeds(plant, velocity, pointer.travelled, Math.min(1, segment / (plant.pose.radius * 2)));
    }
  }
}

function endDrag(event) {
  const pointer = world.pointer;
  if (pointer.mode === 'charging') blowGust(pointer.charge, { x: pointer.x, y: pointer.y });
  pointer.mode = 'idle';
  pointer.charge = 0;
  if (event.pointerType !== 'mouse') pointer.presence = 'away';
}

function checkHoldForGust(now) {
  const pointer = world.pointer;
  if (pointer.mode === 'pressing' && pointer.downTarget === 'open' && pointer.travelled < 10 && now - pointer.downTime > HOLD_FOR_GUST_MS) {
    pointer.mode = 'charging';
    pointer.chargeStart = now;
  }
  if (pointer.mode === 'charging') pointer.charge = clamp((now - pointer.chargeStart) / 1400, 0.05, 1);
}

function reflectIdleness(now) {
  const idle = now - world.lastActivity > IDLE_AFTER_MS;
  if (idle !== document.body.classList.contains('is-idle')) document.body.classList.toggle('is-idle', idle);
}

function resetMeadow() {
  world.plants = plantStartingMeadow();
  world.seeds = [];
  world.gustBoost = 0;
  world.windSide = 1;
  world.windSideTarget = 1;
  world.pointer.mode = 'idle';
  dandelionMachine.restart();
  registerActivity();
}

function toggleSound() {
  if (windAudio.paused) {
    windAudio.volume = 0.6;
    windAudio.play()
      .then(() => soundButton.setAttribute('aria-pressed', 'true'))
      .catch(() => soundButton.setAttribute('aria-pressed', 'false'));
  } else {
    windAudio.pause();
    soundButton.setAttribute('aria-pressed', 'false');
  }
}

function resizeMeadow() {
  view.width = window.innerWidth;
  view.height = window.innerHeight;
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.unit = Math.min(view.width * 1.25, view.height * 1.25) / 1000;
  canvas.width = Math.round(view.width * view.dpr);
  canvas.height = Math.round(view.height * view.dpr);
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  world.backgroundLayer = buildBackgroundLayer(view.width, view.height, view.height * HORIZON, view.unit, view.dpr);
  world.grassRows = makeGrassRows(view.width);
}

canvas.addEventListener('pointerdown', startDrag);
canvas.addEventListener('pointermove', trackPointer);
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('pointerleave', () => { world.pointer.presence = 'away'; });

document.getElementById('gust-button').addEventListener('click', () => { registerActivity(); blowGust(0.75, null); });
document.getElementById('reset-button').addEventListener('click', resetMeadow);
soundButton.addEventListener('click', () => { registerActivity(); toggleSound(); });
window.addEventListener('keydown', (event) => {
  if (event.key === 'r' || event.key === 'R') resetMeadow();
});
window.addEventListener('resize', resizeMeadow);

resizeMeadow();
world.bokeh = makeBokeh();
resetMeadow();
requestAnimationFrame(tick);

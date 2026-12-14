import * as THREE from 'three';
import { gameTopline } from './gameChrome.js';
import {
  UPGRADE_DEFINITIONS,
  createZombieMission,
  createZombieProgress,
  purchaseZombieUpgrade,
  squadStats,
  zombieScoreMultiplier,
  zombieStats
} from './zombieSquadLogic.js';

const THEMES = [
  { name: 'Neon District', sky: 0x192844, fog: 0x273650, road: 0x303b49, light: 0x52d9ff, sign: 0xffbd63 },
  { name: 'Ashfall Highway', sky: 0x3c2935, fog: 0x60414a, road: 0x44333b, light: 0xffa45d, sign: 0x8af1dd },
  { name: 'Quarantine Zone', sky: 0x173b40, fog: 0x28555a, road: 0x30474a, light: 0x69f0c3, sign: 0xffd75e },
  { name: 'Last Light', sky: 0x30274b, fog: 0x51436a, road: 0x3b344c, light: 0xff8e78, sign: 0x83d8ff }
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function zombieSquadMarkup({ level, coins, soundOn, progress, best = 0 }) {
  const saved = createZombieProgress(progress);
  const mission = createZombieMission(level);
  return `${gameTopline(level, { coins, soundOn })}
    <section class="zombie-playfield" aria-label="Last Combat: Last Stand">
      <canvas id="zombie-canvas" aria-label="Three-dimensional zombie squad battlefield"></canvas>
      <div class="zombie-vignette" aria-hidden="true"></div>
      <header class="zombie-battle-hud">
        <div class="zombie-hud-card zombie-mission-hud">
          <span class="zombie-kicker">OPERATION ${String(level).padStart(2, '0')}</span>
          <strong id="zombie-theme-name">LAST STAND</strong>
          <div class="zombie-progress-track"><i id="zombie-progress-fill"></i></div>
          <small><b class="zombie-combo-value" id="zombie-phase">WAVE 1</b> · <span id="zombie-kills">0</span> / ${mission.totalEnemies} threats · <b class="zombie-combo-value" id="zombie-combo">×1.00</b></small>
        </div>
        <div class="zombie-hud-card zombie-health-hud">
          <div><span>SQUAD VITALS</span><b id="zombie-health-label">100 / 100</b></div>
          <div class="zombie-health-track"><i id="zombie-health-fill"></i></div>
          <small>BEST ${best} · <span id="zombie-score">0</span> PTS</small>
        </div>
        <div class="zombie-boss-hud" id="zombie-boss-hud" hidden>
          <span id="zombie-boss-kicker">ELITE THREAT</span><b id="zombie-boss-label">BOSS</b>
          <div class="zombie-health-track boss-track"><i id="zombie-boss-fill"></i></div>
        </div>
      </header>
      <div class="zombie-crosshair" id="zombie-crosshair" aria-hidden="true"><i></i><b></b></div>
      <div class="zombie-ammo-hud" id="zombie-ammo-hud"><span>MAGAZINE</span><b id="zombie-ammo">${10 + saved.upgrades.magazine * 3}</b></div>
      <div class="zombie-controls">
        <div class="zombie-joystick" id="zombie-joystick" role="application" aria-label="Move your squad">
          <span class="zombie-joystick-ring"></span><span class="zombie-joystick-knob" id="zombie-joystick-knob"></span>
          <small>MOVE</small>
        </div>
        <div class="zombie-combat-controls">
          <div class="zombie-supply-counter"><span>FIELD SUPPLIES</span><b>▰ <i id="zombie-supplies">${saved.supplies}</i></b></div>
          <button class="zombie-armory-button" id="zombie-armory" type="button"><span>◈</span> ARMORY</button>
          <button class="zombie-fire-button" id="zombie-fire" type="button" aria-label="Hold to fire"><span>FIRE</span><small>HOLD</small></button>
        </div>
      </div>
      <div class="zombie-overlay" id="zombie-start">
        <div class="zombie-dialog zombie-start-dialog">
          <span class="zombie-kicker">PUZZLEMASTER ORIGINAL · 3D ACTION</span>
          <div class="zombie-emblem" aria-hidden="true"><i></i><b></b><span></span></div>
          <h1>Last Combat<br><em>Last Stand</em></h1>
          <p>Push through two enemy waves, collect field supplies, then face the elite. Every third operation ends in a boss fight; every fourth sends an armored bus through the quarantine line.</p>
          <div class="zombie-control-notes"><span><b>DESKTOP</b> Mouse to aim · hold click to fire · WASD to move</span><span><b>TOUCH</b> Hold FIRE to auto-aim · use the left pad to move</span></div>
          <div class="zombie-loadout"><span>SUPPLIES <b>${saved.supplies}</b></span><span>OPERATION <b>${level}</b></span><span>ENCOUNTER <b>${mission.busRound ? 'BUS SIEGE' : mission.bossRound && mission.miniBoss ? 'ELITE + BOSS' : mission.bossRound ? 'BOSS FIGHT' : mission.miniBoss ? 'ELITE WAVE' : '2 WAVES'}</b></span></div>
          <button class="primary-button zombie-launch-button" id="zombie-start-button" type="button">Deploy squad <span>→</span></button>
          <small>Every cleared operation earns PuzzleMaster coins and XP.</small>
        </div>
      </div>
      <div class="zombie-overlay" id="zombie-countdown" hidden><div class="zombie-countdown-number" id="zombie-countdown-number">3</div><span>HOLD THE LINE</span></div>
      <div class="zombie-overlay" id="zombie-pause" hidden>
        <div class="zombie-dialog zombie-small-dialog">
          <span class="zombie-kicker">FIELD PAUSE</span><h2>Catch your breath.</h2>
          <p>Your operation is safe. Use supplies in the armory, then return to the fight.</p>
          <button class="primary-button" id="zombie-resume" type="button">Resume operation</button>
          <button class="secondary-button" id="zombie-pause-armory" type="button">Open armory</button>
          <button class="text-button" id="zombie-exit" type="button">Exit to games</button>
        </div>
      </div>
      <div class="zombie-overlay" id="zombie-upgrade-overlay" hidden>
        <section class="zombie-dialog zombie-armory-dialog" role="dialog" aria-modal="true" aria-labelledby="zombie-armory-title">
          <button class="zombie-close-button" id="zombie-armory-close" type="button" aria-label="Close armory">×</button>
          <span class="zombie-kicker">SUPPLY DEPOT · PERMANENT UPGRADES</span>
          <h2 id="zombie-armory-title">Squad armory</h2>
          <div class="zombie-armory-balance">Available supplies <b>▰ <i id="zombie-armory-supplies">${saved.supplies}</i></b></div>
          <div class="zombie-upgrade-list" id="zombie-upgrade-list"></div>
          <small>Each upgrade is charged once from supplies earned in combat.</small>
        </section>
      </div>
      <div class="zombie-overlay" id="zombie-webgl-error" hidden role="alert">
        <div class="zombie-dialog zombie-small-dialog">
          <span class="zombie-kicker">3D RENDERING UNAVAILABLE</span><h2>This device could not start WebGL.</h2>
          <p>Try a current browser with hardware acceleration enabled. Your player progress is safe.</p>
          <button class="primary-button" id="zombie-retry" type="button">Try again</button>
          <button class="text-button" id="zombie-error-exit" type="button">Back to games</button>
        </div>
      </div>
      <div class="zombie-feedback" id="zombie-feedback" aria-live="polite"></div>
    </section>`;
}

function createMaterial(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: .66, metalness: .08, ...options });
}

function createClothMaterial(color, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  context.fillStyle = '#b7bcb7';
  context.fillRect(0, 0, 96, 96);
  for (let index = 0; index < 760; index++) {
    const light = Math.random() > .5;
    context.fillStyle = light ? '#e1e2d9' : '#747c7d';
    context.globalAlpha = Math.random() * .24;
    context.fillRect(Math.random() * 96, Math.random() * 96, Math.random() * 1.8 + .35, Math.random() * 1.8 + .35);
  }
  context.globalAlpha = .18;
  context.strokeStyle = '#edf0e9';
  context.lineWidth = .55;
  for (let offset = -96; offset < 192; offset += 7) {
    context.beginPath();
    context.moveTo(offset, 0);
    context.lineTo(offset + 96, 96);
    context.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  return new THREE.MeshStandardMaterial({
    color,
    map,
    bumpMap: map,
    bumpScale: .035,
    roughness: .86,
    ...options
  });
}

function disposeMaterial(material) {
  const textures = new Set(Object.values(material).filter(value => value?.isTexture));
  textures.forEach(texture => texture.dispose());
  material.dispose();
}

function enableShadows(root) {
  root.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
  });
}

function addBox(parent, size, position, material, rotation = null) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  if (rotation) mesh.rotation.set(...rotation);
  parent.add(mesh);
  return mesh;
}

function disposeObject(object) {
  object.traverse(child => {
    child.geometry?.dispose();
    if (Array.isArray(child.material)) child.material.forEach(disposeMaterial);
    else if (child.material) disposeMaterial(child.material);
  });
}

function addSphere(parent, radius, position, material, scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

function themeForLevel(level) {
  return THEMES[Math.floor((level - 1) / 3) % THEMES.length];
}

function createAsphaltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const gradient = context.createLinearGradient(0, 0, 256, 256);
  gradient.addColorStop(0, '#4b5358');
  gradient.addColorStop(.48, '#343c44');
  gradient.addColorStop(1, '#252d36');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  for (let index = 0; index < 1800; index++) {
    const shade = Math.random() > .5 ? 220 : 12;
    context.fillStyle = `rgba(${shade},${shade},${shade},${Math.random() * .11})`;
    const size = Math.random() * 2 + .35;
    context.fillRect(Math.random() * 256, Math.random() * 256, size, size);
  }
  for (let index = 0; index < 7; index++) {
    context.beginPath();
    context.moveTo(Math.random() * 256, Math.random() * 256);
    context.lineTo(Math.random() * 256, Math.random() * 256);
    context.lineTo(Math.random() * 256, Math.random() * 256);
    context.strokeStyle = '#1118204d';
    context.lineWidth = Math.random() * 1.4 + .4;
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 8);
  return texture;
}

function createBillboardTexture(title, accent) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const context = canvas.getContext('2d');
  const gradient = context.createLinearGradient(0, 0, 512, 192);
  gradient.addColorStop(0, '#17243a');
  gradient.addColorStop(1, '#302747');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 512, 192);
  context.strokeStyle = `#${accent.toString(16).padStart(6, '0')}`;
  context.lineWidth = 8;
  context.strokeRect(10, 10, 492, 172);
  context.fillStyle = '#f6f3e8';
  context.font = '800 43px Arial';
  context.fillText(title.toUpperCase(), 30, 92);
  context.fillStyle = '#a9bed1';
  context.font = '600 19px Arial';
  context.fillText('QUARANTINE ZONE  ·  EVAC ROUTE 09', 32, 132);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createEnvironment(scene, theme) {
  scene.background = new THREE.Color(theme.sky);
  scene.fog = new THREE.Fog(theme.fog, 22, 65);
  scene.add(new THREE.HemisphereLight(0xd3e7ff, 0x463b43, 2.15));
  const keyLight = new THREE.DirectionalLight(0xffe6c6, 3.2);
  keyLight.position.set(-5, 11, 8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -12;
  keyLight.shadow.camera.right = 12;
  keyLight.shadow.camera.top = 15;
  keyLight.shadow.camera.bottom = -8;
  keyLight.shadow.camera.near = .5;
  keyLight.shadow.camera.far = 42;
  keyLight.shadow.bias = -.0002;
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(theme.light, 1.15);
  rimLight.position.set(6, 5, -12);
  scene.add(rimLight);

  const roadMaterial = createMaterial(0xffffff, { map: createAsphaltTexture(), roughness: .88, metalness: .04 });
  const curbMaterial = createMaterial(0x7d8385, { roughness: .82 });
  const stripeMaterial = createMaterial(theme.light, { emissive: theme.light, emissiveIntensity: .65, roughness: .48 });
  const buildingMaterials = [0x414653, 0x55424b, 0x354e53, 0x5b4b42].map(color => createMaterial(color, { roughness: .84 }));
  const windowMaterial = createMaterial(theme.sign, { emissive: theme.sign, emissiveIntensity: .72 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), createMaterial(0x25323b, { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -.2, -18);
  ground.receiveShadow = true;
  scene.add(ground);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(10, 68), roadMaterial);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -.09, -20);
  road.receiveShadow = true;
  scene.add(road);
  for (const x of [-5.25, 5.25]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(.52, .22, 68), curbMaterial);
    curb.position.set(x, .02, -20);
    scene.add(curb);
  }
  for (const x of [-4.94, 4.94]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(.045, .025, 68), stripeMaterial);
    edge.position.set(x, -.065, -20);
    scene.add(edge);
  }

  const roadMarkings = [];
  for (const laneX of [-1.6, 1.6]) {
    for (let index = 0; index < 7; index++) {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(.07, .018, 2.5), stripeMaterial);
      marker.position.set(laneX, -.065, -31 + index * 6);
      scene.add(marker);
      roadMarkings.push(marker);
    }
  }

  const buildingGroup = new THREE.Group();
  for (let index = 0; index < 7; index++) {
    const z = -31 + index * 6.2;
    for (const side of [-1, 1]) {
      const height = 4.2 + ((index * 7 + (side > 0 ? 2 : 0)) % 5) * .75;
      const width = 2.1 + (index % 2) * .45;
      const building = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, 4.4),
        buildingMaterials[(index + (side > 0 ? 1 : 0)) % buildingMaterials.length]
      );
      building.position.set(side * (6.6 + width * .28), height / 2 - .02, z);
      buildingGroup.add(building);
      for (let floor = 0; floor < 3; floor++) {
        for (let window = 0; window < 2; window++) {
          const pane = new THREE.Mesh(new THREE.PlaneGeometry(.34, .42), windowMaterial);
          pane.position.set(
            building.position.x - side * (width * .22) + (window ? side * .56 : -side * .26),
            .9 + floor * .95,
            z + 2.21
          );
          pane.rotation.y = side < 0 ? 0 : Math.PI;
          buildingGroup.add(pane);
        }
      }
    }
  }
  scene.add(buildingGroup);
  const signTexture = createBillboardTexture(theme.name, theme.light);
  const signMaterial = new THREE.MeshBasicMaterial({ map: signTexture, toneMapped: false, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.15), signMaterial);
    sign.position.set(side * 7.1, 3.15, -25);
    sign.rotation.y = side * .18;
    scene.add(sign);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.055, .075, 2.4, 8), curbMaterial);
    post.position.set(side * 7.1, 1.2, -25);
    scene.add(post);
  }

  const wreckMaterial = createMaterial(0x4c4945, { metalness: .42, roughness: .72 });
  const wreck = new THREE.Group();
  addBox(wreck, [2.05, .72, 1.16], [0, .38, 0], wreckMaterial, [0, 0, -.06]);
  addBox(wreck, [1.32, .52, .82], [0, .91, -.02], createMaterial(0x33404b, { metalness: .18, roughness: .48 }), [-.12, 0, 0]);
  for (const x of [-.68, .68]) {
    for (const z of [-.39, .39]) addSphere(wreck, .23, [x, .19, z], createMaterial(0x141719, { roughness: .95 }), [1, .6, .35]);
  }
  wreck.position.set(-3.15, 0, -13.5);
  wreck.rotation.y = .16;
  scene.add(wreck);
  const barrelMaterial = createMaterial(0xb65a43, { metalness: .32, roughness: .54 });
  const barrelBand = createMaterial(0xc9a76e, { metalness: .55, roughness: .34 });
  for (let index = 0; index < 8; index++) {
    const side = index % 2 ? 1 : -1;
    const z = -31 + index * 6.4;
    const barrel = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(.24, .31, .82, 12, 1), index % 3 === 0 ? createMaterial(0x397d83, { metalness: .28, roughness: .58 }) : barrelMaterial);
    shell.position.y = .42;
    barrel.add(shell);
    for (const y of [.23, .62]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(.285, .285, .045, 12), barrelBand);
      band.position.y = y;
      barrel.add(band);
    }
    barrel.position.set(side * (4.25 + Math.random() * .28), 0, z);
    barrel.rotation.z = (Math.random() - .5) * .12;
    scene.add(barrel);
  }

  const lampMaterial = createMaterial(theme.light, { emissive: theme.light, emissiveIntensity: 2.2 });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.055, .09, 3.6, 7), curbMaterial);
    post.position.set(side * 4.4, 1.8, -20);
    scene.add(post);
    const lamp = new THREE.PointLight(theme.light, 13, 12, 2);
    lamp.position.set(side * 4.4, 3.6, -19.8);
    scene.add(lamp);
    addSphere(scene, .11, [side * 4.4, 3.55, -19.8], lampMaterial);
  }

  const dustGeometry = new THREE.BufferGeometry();
  const dustCount = 70;
  const positions = new Float32Array(dustCount * 3);
  for (let index = 0; index < dustCount; index++) {
    positions[index * 3] = (Math.random() - .5) * 10;
    positions[index * 3 + 1] = Math.random() * 4.6;
    positions[index * 3 + 2] = -30 + Math.random() * 36;
  }
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: theme.sign, size: .06, transparent: true, opacity: .58, sizeAttenuation: true }));
  scene.add(dust);
  return { roadMarkings, dust, buildingGroup };
}

function createSoldier(index, total) {
  const group = new THREE.Group();
  const navy = createClothMaterial(index === 0 ? 0x236b83 : 0x304f70, { metalness: .22, roughness: .62 });
  const dark = createMaterial(0x141b24, { metalness: .32, roughness: .52 });
  const vest = createClothMaterial(index === 1 ? 0x758650 : 0x657445, { metalness: .18, roughness: .64 });
  const skin = createMaterial(0xd7a989, { roughness: .78 });
  const glass = createMaterial(0x8ad8d2, { emissive: 0x2a9d91, emissiveIntensity: .25, metalness: .25, roughness: .3 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.27, .42, 4, 10), navy);
  torso.position.set(0, 1.13, 0);
  group.add(torso);
  const armorVest = new THREE.Mesh(new THREE.CapsuleGeometry(.23, .3, 4, 10), vest);
  armorVest.position.set(0, 1.22, -.17);
  group.add(armorVest);
  for (const x of [-.12, .12]) addBox(group, [.16, .08, .045], [x, 1.3, -.39], dark);
  addBox(group, [.07, .42, .07], [-.17, 1.23, -.34], createMaterial(0xd3ad62, { metalness: .48 }), [0, 0, -.08]);
  addBox(group, [.19, .62, .2], [-.19, .44, 0], dark, [-.1, 0, -.035]);
  addBox(group, [.19, .62, .2], [.19, .44, 0], dark, [.08, 0, .035]);
  addSphere(group, .16, [-.38, 1.34, -.02], navy, [1.1, .9, 1]);
  addSphere(group, .16, [.38, 1.34, -.02], navy, [1.1, .9, 1]);
  addBox(group, [.22, .58, .24], [-.4, 1.18, -.03], navy, [0, 0, -.12]);
  addBox(group, [.22, .58, .24], [.4, 1.18, -.03], navy, [0, 0, .12]);
  addBox(group, [.15, .29, .18], [.27, 1.32, .2], dark);
  addSphere(group, .21, [0, 1.72, 0], skin, [1, 1.08, .9]);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(.255, 16, 11, 0, Math.PI * 2, 0, Math.PI * .64), createMaterial(0x1c2a36, { metalness: .32, roughness: .42 }));
  helmet.position.set(0, 1.85, .005);
  group.add(helmet);
  addBox(group, [.43, .07, .31], [0, 1.78, -.03], dark);
  addBox(group, [.37, .1, .27], [0, 1.56, .22], createMaterial(0x263e50, { metalness: .28, roughness: .56 }));
  addBox(group, [.28, .23, .08], [0, 1.28, .42], createMaterial(0x3e5962, { metalness: .18, roughness: .72 }));
  addBox(group, [.12, .14, .08], [-.3, 1.24, .26], vest);
  addBox(group, [.12, .14, .08], [.3, 1.24, .26], vest);
  addSphere(group, .05, [-.255, 1.71, .06], createMaterial(0xff824f, { emissive: 0xe84525, emissiveIntensity: .8 }));
  addBox(group, [.22, .06, .035], [0, 1.45, -.204], glass);
  addBox(group, [.08, .13, .045], [0, 1.3, -.222], createMaterial(0xe4c477, { metalness: .48 }));
  addBox(group, [.49, .035, .12], [0, .84, -.23], dark);
  addBox(group, [.36, .47, .24], [0, 1.25, .27], createMaterial(0x263e50, { metalness: .2, roughness: .78 }));
  addBox(group, [.3, .09, .27], [0, 1.51, .27], vest);
  addBox(group, [.08, .35, .055], [-.11, 1.26, -.21], createMaterial(0xd5b66e, { metalness: .38, roughness: .48 }), [0, 0, -.12]);
  addBox(group, [.08, .35, .055], [.11, 1.26, -.21], createMaterial(0xd5b66e, { metalness: .38, roughness: .48 }), [0, 0, .12]);
  for (const x of [-.24, .24]) {
    addBox(group, [.12, .2, .12], [x, .88, -.11], createMaterial(0x36434a, { metalness: .25, roughness: .65 }));
    addBox(group, [.19, .12, .27], [x, .1, -.02], dark);
  }

  const rifle = new THREE.Group();
  addBox(rifle, [.13, .13, .46], [0, 0, -.18], dark);
  addBox(rifle, [.075, .075, .48], [0, .025, -.58], createMaterial(0x8b9596, { metalness: .68, roughness: .32 }));
  addBox(rifle, [.09, .2, .11], [0, -.11, -.22], dark, [-.18, 0, 0]);
  addBox(rifle, [.19, .055, .12], [0, .105, -.17], createMaterial(0x202c34, { metalness: .52 }));
  rifle.position.set(.03, 1.23, -.28);
  group.add(rifle);

  const memberOffset = (index - (total - 1) / 2) * .72;
  group.position.set(memberOffset, 0, .5 + Math.abs(index - (total - 1) / 2) * .18);
  group.userData.baseX = memberOffset;
  group.userData.rifle = rifle;
  group.userData.muzzle = new THREE.Vector3(0, 1.25, -.94);
  group.userData.walkOffset = index * .7;
  return group;
}

function createZombie(type, level) {
  const stats = zombieStats(type, level);
  const group = new THREE.Group();
  if (type === 'siegeBus') {
    const body = createMaterial(0x24656a, { metalness: .42, roughness: .36 });
    const armor = createMaterial(0xd58a4d, { metalness: .46, roughness: .38, emissive: 0x55220e, emissiveIntensity: .28 });
    const glass = createMaterial(0x82d9e8, { metalness: .36, roughness: .2, emissive: 0x14505f, emissiveIntensity: .35 });
    const rubber = createMaterial(0x171b21, { roughness: .95 });
    const grille = createMaterial(0xb9c2c3, { metalness: .72, roughness: .3 });
    addBox(group, [3.05, 1.32, 2.45], [0, 1.08, 0], body, [-.04, 0, 0]);
    addBox(group, [3.16, .15, 2.48], [0, 1.7, 0], armor);
    addBox(group, [2.67, .72, .07], [0, 1.45, -.96], glass, [-.12, 0, 0]);
    addBox(group, [2.72, .43, .06], [0, 1.42, 1.25], glass);
    for (const x of [-1.12, -.38, .38, 1.12]) {
      addBox(group, [.58, .48, .055], [x, 1.47, -.845], glass);
      addBox(group, [.055, .5, .08], [x + .3, 1.47, -.83], armor);
    }
    addBox(group, [2.65, .56, .12], [0, .74, -1.26], grille);
    addBox(group, [.38, .2, .08], [-1.04, 1.1, -1.28], createMaterial(0xffcc66, { emissive: 0xff9a35, emissiveIntensity: 2 }));
    addBox(group, [.38, .2, .08], [1.04, 1.1, -1.28], createMaterial(0xffcc66, { emissive: 0xff9a35, emissiveIntensity: 2 }));
    addBox(group, [3.3, .15, 2.55], [0, .42, 0], rubber);
    const wheels = [];
    for (const x of [-1.58, 1.58]) {
      for (const z of [-.78, .82]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, .22, 14), rubber);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, .44, z);
        group.add(wheel);
        wheels.push(wheel);
        addSphere(group, .16, [x * 1.01, .44, z], grille, [1, .78, 1]);
      }
    }
    addBox(group, [2.9, .12, .18], [0, 1.96, 0], armor);
    const collider = new THREE.Mesh(
      new THREE.BoxGeometry(3.35, 2.05, 2.65),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, colorWrite: false, depthWrite: false })
    );
    collider.position.set(0, 1.12, -.04);
    collider.userData.zombie = null;
    group.add(collider);
    group.userData.wheels = wheels;
    return {
      type, group, collider, health: stats.health, maxHealth: stats.health,
      speed: stats.speed, damage: stats.damage, points: stats.points,
      supplies: stats.supplies, alive: true, attackTimer: 0, stagger: 0,
      walkSeed: Math.random() * Math.PI * 2
    };
  }
  const color = type === 'boss' ? 0x7d343f : type === 'brute' ? 0x5b7d59 : type === 'runner' ? 0x72a18c : 0x8c9877;
  const skin = createMaterial(color, { roughness: .9 });
  const tornCloth = createClothMaterial(type === 'boss' ? 0x45304d : type === 'brute' ? 0x354752 : 0x39464d, { roughness: .95 });
  const bone = createMaterial(0xd4c9ae, { roughness: .9 });
  const scale = type === 'boss' ? 1.72 : type === 'brute' ? 1.28 : type === 'runner' ? .88 : 1;
  group.scale.setScalar(scale);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.34, .57, 4, 10), tornCloth);
  torso.position.set(0, 1.18, 0);
  group.add(torso);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(.3, .34, 4, 10), skin);
  chest.position.set(0, 1.35, -.055);
  chest.rotation.x = -.12;
  group.add(chest);
  addSphere(group, .27, [0, 1.86, -.03], skin, [1.08, 1.12, .92]);
  const eye = createMaterial(0xffcb72, { emissive: 0xff4c32, emissiveIntensity: 1.6, roughness: .25 });
  addSphere(group, .042, [-.105, 1.89, -.272], eye);
  addSphere(group, .042, [.105, 1.89, -.272], eye);
  addBox(group, [.19, .075, .05], [0, 1.67, -.27], bone);
  addBox(group, [.55, .11, .42], [0, 1.04, -.055], createMaterial(0xc26947, { metalness: .28, roughness: .56 }));
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(.115, .45, 4, 8), skin);
  leftArm.position.set(-.43, 1.09, -.04);
  leftArm.rotation.z = -.3;
  group.add(leftArm);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(.115, .45, 4, 8), skin);
  rightArm.position.set(.43, 1.09, .02);
  rightArm.rotation.z = .3;
  group.add(rightArm);
  const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(.12, .36, 4, 8), tornCloth);
  leftLeg.position.set(-.18, .45, .02);
  group.add(leftLeg);
  const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(.12, .36, 4, 8), tornCloth);
  rightLeg.position.set(.18, .45, .02);
  group.add(rightLeg);
  addSphere(group, .18, [-.48, 1.42, 0], type === 'brute' || type === 'boss' ? createMaterial(0xd27a4d, { metalness: .3, roughness: .55 }) : skin, [1.1, .8, 1]);
  addSphere(group, .18, [.48, 1.4, .02], skin, [1.1, .8, 1]);
  if (type === 'brute' || type === 'boss') {
    const armor = createMaterial(type === 'boss' ? 0xb45449 : 0xb8814e, { metalness: .48, roughness: .38, emissive: 0x411517, emissiveIntensity: .2 });
    addBox(group, [.66, .22, .51], [0, 1.58, .01], armor, [0, 0, -.05]);
    for (const x of [-.31, .31]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(.1, .32, 6), bone);
      spike.position.set(x, 1.78, .03);
      spike.rotation.z = x * -.6;
      group.add(spike);
    }
  }
  const hitMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, colorWrite: false, depthWrite: false });
  const collider = new THREE.Mesh(new THREE.SphereGeometry(type === 'boss' ? .9 : .53, 8, 6), hitMaterial);
  collider.position.set(0, 1.29, -.05);
  collider.userData.zombie = null;
  group.add(collider);
  group.userData.limbs = { leftArm, rightArm, leftLeg, rightLeg };
  return {
    type,
    group,
    collider,
    health: stats.health,
    maxHealth: stats.health,
    speed: stats.speed,
    damage: stats.damage,
    points: stats.points,
    supplies: stats.supplies,
    alive: true,
    attackTimer: 0,
    stagger: 0,
    walkSeed: Math.random() * Math.PI * 2
  };
}

function addTracer(scene, start, end, color = 0xffdc83) {
  const geometry = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: .95 });
  const line = new THREE.Line(geometry, material);
  line.userData.life = .095;
  scene.add(line);
  return line;
}

function addImpact(scene, position, color) {
  const geometry = new THREE.BufferGeometry();
  const count = 8;
  const positions = new Float32Array(count * 3);
  const velocity = [];
  for (let index = 0; index < count; index++) {
    positions[index * 3] = position.x;
    positions[index * 3 + 1] = position.y;
    positions[index * 3 + 2] = position.z;
    velocity.push(new THREE.Vector3((Math.random() - .5) * 4, Math.random() * 3, (Math.random() - .5) * 2));
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ color, size: .095, transparent: true, opacity: .95 });
  const points = new THREE.Points(geometry, material);
  points.userData.life = .5;
  points.userData.velocity = velocity;
  scene.add(points);
  return points;
}

function upgradeMarkup(progress) {
  return Object.entries(UPGRADE_DEFINITIONS).map(([id, definition]) => {
    const level = progress.upgrades[id];
    const cost = level >= definition.max ? null : definition.baseCost + definition.stepCost * level;
    return `<article class="zombie-upgrade-row"><div class="zombie-upgrade-icon">${id === 'power' ? '⌁' : id === 'fireRate' ? '»' : id === 'magazine' ? '▤' : id === 'reload' ? '↻' : id === 'armor' ? '⬡' : '♟'}</div><div class="zombie-upgrade-copy"><b>${definition.label}</b><small>${definition.detail}</small><span>LEVEL ${level} / ${definition.max}</span></div><button type="button" data-zombie-upgrade="${id}" ${cost === null ? 'disabled' : ''}>${cost === null ? 'MAX' : `▰ ${cost}`}</button></article>`;
  }).join('');
}

export function mountZombieSquad({
  canvas,
  level,
  progress: savedProgress,
  soundOn = true,
  onProgress,
  onScore,
  onComplete,
  onDefeat,
  playTone,
  toast,
  onSoundChange,
  motionOn = true
}) {
  if (!(canvas instanceof HTMLCanvasElement)) throw new TypeError('Last Combat requires its game canvas.');
  const root = canvas.closest('.zombie-playfield');
  if (!root) throw new Error('Last Combat interface is missing its playfield.');

  const refs = {
    start: root.querySelector('#zombie-start'),
    startButton: root.querySelector('#zombie-start-button'),
    countdown: root.querySelector('#zombie-countdown'),
    countdownNumber: root.querySelector('#zombie-countdown-number'),
    pause: root.querySelector('#zombie-pause'),
    resume: root.querySelector('#zombie-resume'),
    armory: root.querySelector('#zombie-armory'),
    armoryPause: root.querySelector('#zombie-pause-armory'),
    armoryOverlay: root.querySelector('#zombie-upgrade-overlay'),
    armoryClose: root.querySelector('#zombie-armory-close'),
    upgradeList: root.querySelector('#zombie-upgrade-list'),
    supplies: root.querySelector('#zombie-supplies'),
    armorySupplies: root.querySelector('#zombie-armory-supplies'),
    healthLabel: root.querySelector('#zombie-health-label'),
    healthFill: root.querySelector('#zombie-health-fill'),
    kills: root.querySelector('#zombie-kills'),
    phase: root.querySelector('#zombie-phase'),
    progressFill: root.querySelector('#zombie-progress-fill'),
    score: root.querySelector('#zombie-score'),
    combo: root.querySelector('#zombie-combo'),
    ammo: root.querySelector('#zombie-ammo'),
    ammoHud: root.querySelector('#zombie-ammo-hud'),
    fire: root.querySelector('#zombie-fire'),
    joystick: root.querySelector('#zombie-joystick'),
    joystickKnob: root.querySelector('#zombie-joystick-knob'),
    crosshair: root.querySelector('#zombie-crosshair'),
    themeName: root.querySelector('#zombie-theme-name'),
    bossHud: root.querySelector('#zombie-boss-hud'),
    bossKicker: root.querySelector('#zombie-boss-kicker'),
    bossLabel: root.querySelector('#zombie-boss-label'),
    bossFill: root.querySelector('#zombie-boss-fill'),
    feedback: root.querySelector('#zombie-feedback'),
    webglError: root.querySelector('#zombie-webgl-error')
  };
  const controller = new AbortController();
  const { signal } = controller;
  const listen = (target, name, callback, options = {}) => target?.addEventListener(name, callback, { ...options, signal });
  let renderer;
  let scene;
  let camera;
  let animationFrame = null;
  let finishTimer = null;
  let resizeObserver = null;
  let countdownTimer = null;
  let lastFrame = 0;
  let hudTimer = 0;
  let elapsed = 0;
  let spawnTimer = .75;
  let spawned = 0;
  let kills = 0;
  let killStreak = 0;
  let lastKillAt = 0;
  let score = 0;
  let health = 100;
  let ammo = 10;
  let reloadUntil = 0;
  let lastShot = 0;
  let paused = false;
  let started = false;
  let ended = false;
  let resumeAfterArmory = false;
  let fireHeld = false;
  let mobileAim = false;
  let playerMotion = { x: 0, z: 0 };
  let joystickPointer = null;
  let aim = new THREE.Vector2(0, 0);
  let mission = createZombieMission(level);
  let progress = createZombieProgress(savedProgress);
  let currentSound = soundOn;
  let theme = themeForLevel(level);
  let player;
  let members = [];
  let enemies = [];
  let colliders = [];
  let hazards = [];
  let effects = [];
  let supplies = [];
  let raycaster;
  let previousHealth = 100;
  let previousKills = -1;
  const mobile = window.matchMedia('(pointer: coarse)').matches;
  const reducedMotion = !motionOn || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const gamePause = document.querySelector('#game-pause');
  if (gamePause) gamePause.disabled = true;

  function showMessage(message) {
    refs.feedback.textContent = message;
    refs.feedback.classList.add('visible');
    window.clearTimeout(showMessage.timer);
    showMessage.timer = window.setTimeout(() => refs.feedback.classList.remove('visible'), 1250);
  }

  function saveProgress() {
    progress = createZombieProgress(progress);
    onProgress(progress);
    refs.supplies.textContent = String(progress.supplies);
    refs.armorySupplies.textContent = String(progress.supplies);
    renderUpgrades();
  }

  function renderUpgrades() {
    refs.upgradeList.innerHTML = upgradeMarkup(progress);
  }

  function createBattlefield() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(54, 1, .1, 90);
    camera.position.set(0, 5.3, 10.6);
    camera.lookAt(0, 1.3, -8.3);
    scene.userData.environment = createEnvironment(scene, theme);
    raycaster = new THREE.Raycaster();
    raycaster.far = 54;
    player = new THREE.Group();
    player.position.set(0, 0, .6);
    members = [];
    scene.add(player);
    syncSquad();
    enableShadows(scene);
    health = squadStats(progress).maxHealth;
    ammo = squadStats(progress).magazineSize;
    previousHealth = -1;
    const themeLabel = root.querySelector('#zombie-theme-name');
    if (themeLabel) themeLabel.textContent = theme.name.toUpperCase();
    refs.bossHud.hidden = true;
  }

  function syncSquad() {
    const count = squadStats(progress).memberCount;
    while (members.length > count) {
      const member = members.pop();
      player.remove(member);
      disposeObject(member);
    }
    while (members.length < count) {
      const member = createSoldier(members.length, count);
      player.add(member);
      members.push(member);
    }
    members.forEach((member, index) => {
      member.userData.baseX = (index - (count - 1) / 2) * .72;
      member.position.x = member.userData.baseX;
      member.position.z = .5 + Math.abs(member.userData.baseX) * .25;
    });
  }

  function showWebGLError(error) {
    console.error('Last Combat could not initialize WebGL.', error);
    refs.start.hidden = true;
    refs.webglError.hidden = false;
    if (gamePause) gamePause.disabled = true;
    listen(root.querySelector('#zombie-retry'), 'click', () => window.location.reload());
  }

  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !mobile && window.devicePixelRatio < 2,
      alpha: false,
      powerPreference: 'high-performance'
    });
  } catch (error) {
    showWebGLError(error);
    return () => controller.abort();
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = true;
  renderer.setClearColor(theme.sky, 1);
  createBattlefield();
  renderUpgrades();

  function resize() {
    const rect = root.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  if ('ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(root);
  } else {
    listen(window, 'resize', resize);
  }
  resize();

  function setPaused(value) {
    if (!started || ended) return;
    paused = Boolean(value);
    fireHeld = false;
    refs.pause.hidden = !paused;
    if (gamePause) {
      gamePause.disabled = false;
      gamePause.textContent = paused ? 'Resume' : 'Ⅱ Pause';
    }
    if (paused) playTone?.('tap');
    lastFrame = 0;
  }

  function togglePause() {
    if (!started) {
      if (!paused) {
        paused = true;
        refs.pause.hidden = false;
      } else {
        paused = false;
        refs.pause.hidden = true;
      }
      return;
    }
    setPaused(!paused);
  }

  function openArmory() {
    resumeAfterArmory = started && !paused;
    if (resumeAfterArmory) setPaused(true);
    refs.armoryOverlay.hidden = false;
    renderUpgrades();
  }

  function closeArmory() {
    refs.armoryOverlay.hidden = true;
    if (resumeAfterArmory) {
      resumeAfterArmory = false;
      setPaused(false);
    }
  }

  function startOperation() {
    if (started || ended) return;
    refs.start.hidden = true;
    refs.countdown.hidden = false;
    let remaining = 3;
    refs.countdownNumber.textContent = String(remaining);
    playTone?.('start');
    countdownTimer = window.setInterval(() => {
      remaining--;
      if (remaining > 0) {
        refs.countdownNumber.textContent = String(remaining);
        return;
      }
      window.clearInterval(countdownTimer);
      countdownTimer = null;
      refs.countdown.hidden = true;
      started = true;
      if (gamePause) gamePause.disabled = false;
      playTone?.('score');
      lastFrame = 0;
    }, 750);
  }

  function addEnemy() {
    const miniBossAt = Math.ceil(mission.targetKills / 2);
    const isBus = mission.busRound && spawned === mission.totalEnemies - 1;
    const isBoss = !isBus && mission.bossRound && spawned === mission.totalEnemies - 1;
    const isMiniBoss = !isBus && !isBoss && mission.miniBoss && spawned === miniBossAt;
    const type = isBus ? 'siegeBus' : isBoss ? 'boss' : isMiniBoss ? 'brute'
      : level >= 4 && spawned % 5 === 3 ? 'brute'
        : level >= 2 && spawned % 3 === 1 ? 'runner' : 'walker';
    const enemy = createZombie(type, level);
    enableShadows(enemy.group);
    const lane = isBus ? 0 : [-3.1, -1.55, 0, 1.55, 3.1][Math.floor(Math.random() * 5)];
    enemy.group.position.set(lane, 0, -23 - Math.random() * 4);
    enemy.collider.userData.zombie = enemy;
    colliders.push(enemy.collider);
    enemies.push(enemy);
    scene.add(enemy.group);
    if (isBoss || isBus || isMiniBoss) {
      refs.bossHud.hidden = false;
      refs.bossFill.style.width = '100%';
      refs.bossKicker.textContent = isBus ? 'ARMORED ROADBLOCK' : isMiniBoss ? 'ELITE THREAT' : 'FINAL THREAT';
      refs.bossLabel.textContent = isBus ? 'SIEGE BUS' : isMiniBoss ? 'ARMORED BRUTE' : 'ALPHA MUTANT';
      showMessage(isBus ? 'BUS SIEGE · disable the armored roadblock!' : isMiniBoss ? 'ELITE WAVE · brute incoming!' : 'BOSS FIGHT · alpha mutant incoming!');
    } else if (spawned === 0) {
      refs.phase.textContent = 'WAVE 1';
      showMessage('WAVE 1 · clear the infected');
    } else if (spawned === Math.ceil(mission.targetKills / 2)) {
      refs.phase.textContent = 'WAVE 2';
      showMessage('WAVE 2 · stay with your squad');
    }
    if (isMiniBoss) refs.phase.textContent = 'ELITE WAVE';
    if (isBoss) refs.phase.textContent = 'BOSS FIGHT';
    if (isBus) refs.phase.textContent = 'BUS SIEGE';
    spawned++;
  }

  function spawnHazard() {
    if (level < 2 || hazards.length > 1 || Math.random() > .36) return;
    const group = new THREE.Group();
    const base = createMaterial(0x574b3e, { metalness: .28, roughness: .82 });
    const warning = createMaterial(0xffb05e, { emissive: 0xff642e, emissiveIntensity: .8 });
    addBox(group, [1.2, .58, .2], [0, .48, 0], base, [0, 0, -.03]);
    addBox(group, [.22, .2, .23], [-.35, .48, -.12], warning, [0, 0, -.5]);
    addBox(group, [.22, .2, .23], [.35, .48, -.12], warning, [0, 0, -.5]);
    group.position.set([-2.4, 0, 2.4][Math.floor(Math.random() * 3)], 0, -22);
    scene.add(group);
    hazards.push({ group, hit: false });
  }

  function getNearestEnemy() {
    return enemies.filter(enemy => enemy.alive).sort((a, b) => {
      const aDistance = Math.hypot(a.group.position.x - player.position.x, a.group.position.z - player.position.z);
      const bDistance = Math.hypot(b.group.position.x - player.position.x, b.group.position.z - player.position.z);
      return aDistance - bDistance;
    })[0] || null;
  }

  function hitAtScreenPoint(point) {
    scene.updateMatrixWorld(true);
    raycaster.setFromCamera(point, camera);
    const hits = raycaster.intersectObjects(colliders, false);
    const hit = hits.find(item => item.object.userData.zombie?.alive);
    return hit || null;
  }

  function findTarget() {
    if (mobileAim) {
      const target = getNearestEnemy();
      if (!target) return null;
      const point = new THREE.Vector3();
      target.collider.getWorldPosition(point);
      return { object: target.collider, point };
    }
    return hitAtScreenPoint(aim);
  }

  function makeImpact(enemy, hitPosition, damage) {
    enemy.health = Math.max(0, enemy.health - damage);
    enemy.stagger = .12;
    score += 10;
    onScore(score);
    if (!reducedMotion) effects.push(addImpact(scene, hitPosition, enemy.type === 'boss' ? 0xff596c : 0xc3e788));
    const from = enemy.group.position;
    if (enemy.health <= 0) {
      enemy.alive = false;
      kills++;
      const now = performance.now();
      killStreak = now - lastKillAt <= 5000 ? killStreak + 1 : 1;
      lastKillAt = now;
      const multiplier = zombieScoreMultiplier(killStreak);
      score += Math.round(enemy.points * multiplier);
      onScore(score);
      spawnSupplyDrop(from, enemy.supplies);
      playTone?.(enemy.type === 'boss' ? 'boss' : 'supply');
      if (!reducedMotion) effects.push(addImpact(scene, new THREE.Vector3(from.x, 1.1, from.z), 0xffca71));
      scene.remove(enemy.group);
      disposeObject(enemy.group);
      enemies = enemies.filter(item => item !== enemy);
      colliders = colliders.filter(item => item !== enemy.collider);
      showMessage(`${multiplier > 1 ? `×${multiplier.toFixed(2)} streak · ` : ''}+${enemy.points} points`);
      refs.kills.textContent = String(kills);
      refs.progressFill.style.width = `${Math.min(100, kills / mission.totalEnemies * 100)}%`;
      if (['boss', 'brute', 'siegeBus'].includes(enemy.type)) {
        refs.bossFill.style.width = '0%';
        refs.bossHud.hidden = true;
      }
      checkForCompletion();
    } else if (['boss', 'brute', 'siegeBus'].includes(enemy.type)) {
      refs.bossFill.style.width = `${Math.max(0, enemy.health / enemy.maxHealth * 100)}%`;
    }
  }

  function shoot() {
    if (!started || paused || ended || performance.now() < reloadUntil) return;
    const now = performance.now();
    const stats = squadStats(progress);
    if (now - lastShot < stats.fireInterval) return;
    if (ammo <= 0) {
      reloadUntil = now + stats.reloadDuration;
      playTone?.('reload');
      showMessage('Reloading...');
      return;
    }
    lastShot = now;
    ammo--;
    if (ammo === 0) {
      reloadUntil = now + stats.reloadDuration;
      playTone?.('reload');
    }
    const hit = findTarget();
    let targetPosition = new THREE.Vector3();
    if (hit) targetPosition.copy(hit.point);
    else {
      raycaster.setFromCamera(mobileAim ? new THREE.Vector2(0, 0) : aim, camera);
      targetPosition.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, 28);
    }
    for (const member of members) {
      const origin = member.userData.muzzle.clone();
      member.localToWorld(origin);
      effects.push(addTracer(scene, origin, targetPosition, hit ? 0xffe193 : 0x8ed8de));
    }
    if (hit) {
      makeImpact(hit.object.userData.zombie, hit.point, stats.damagePerOfficer * stats.memberCount);
      playTone?.('hit');
    } else {
      playTone?.('shot');
    }
    refs.ammo.textContent = String(ammo);
  }

  function damageSquad(amount) {
    const stats = squadStats(progress);
    health = Math.max(0, health - amount * (1 - stats.damageReduction));
    previousHealth = -1;
    playTone?.('collision');
    root.classList.remove('zombie-hit');
    void root.offsetWidth;
    root.classList.add('zombie-hit');
    if (health <= 0) endOperation(false);
  }

  function updateEnemies(delta, now) {
    for (const enemy of [...enemies]) {
      enemy.stagger = Math.max(0, enemy.stagger - delta);
      const dx = player.position.x - enemy.group.position.x;
      const step = enemy.speed * delta;
      enemy.group.position.x += clamp(dx, -step * .42, step * .42);
      enemy.group.position.z += step;
      enemy.group.position.y = reducedMotion ? 0 : Math.sin(now * 5 + enemy.walkSeed) * .035;
      enemy.group.rotation.y = Math.atan2(-dx, -1.7);
      const stride = reducedMotion ? 0 : Math.sin(now * (enemy.type === 'runner' ? 12 : 7) + enemy.walkSeed);
      const limbs = enemy.group.userData.limbs;
      if (limbs) {
        limbs.leftLeg.rotation.x = stride * .24;
        limbs.rightLeg.rotation.x = -stride * .24;
        limbs.leftArm.rotation.x = -stride * .14;
        limbs.rightArm.rotation.x = stride * .14;
      } else {
        for (const wheel of enemy.group.userData.wheels || []) wheel.rotation.x += step * 2.4;
      }
      if (enemy.group.position.z >= player.position.z - .05) {
        damageSquad(enemy.damage);
        enemy.alive = false;
        scene.remove(enemy.group);
        disposeObject(enemy.group);
        colliders = colliders.filter(item => item !== enemy.collider);
        enemies = enemies.filter(item => item !== enemy);
      }
    }
  }

  function updatePlayer(delta, now) {
    const axisX = playerMotion.x + (keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : 0) + (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
    const axisZ = playerMotion.z + (keys.has('KeyW') || keys.has('ArrowUp') ? -1 : 0) + (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    player.position.x = clamp(player.position.x + axisX * 5 * delta, -3.2, 3.2);
    player.position.z = clamp(player.position.z + axisZ * 3.2 * delta, -.1, 3.4);
    for (const member of members) {
      member.position.x += (member.userData.baseX - member.position.x) * Math.min(1, delta * 8);
      member.position.z = .5 + Math.abs(member.userData.baseX) * .25;
      member.position.y = reducedMotion ? 0 : Math.abs(Math.sin(now * 7 + member.userData.walkOffset)) * .045;
      member.rotation.y = THREE.MathUtils.damp(member.rotation.y, playerMotion.x * -.08, 4, delta);
    }
  }

  const keys = new Set();
  function updateHazards(delta) {
    for (const hazard of [...hazards]) {
      hazard.group.position.z += (2.7 + level * .04) * delta;
      if (!hazard.hit && hazard.group.position.z >= player.position.z - .25 && Math.abs(hazard.group.position.x - player.position.x) < 1.1) {
        hazard.hit = true;
        damageSquad(12);
        showMessage('Road hazard! Keep moving.');
      }
      if (hazard.group.position.z > 5) {
        scene.remove(hazard.group);
        disposeObject(hazard.group);
        hazards = hazards.filter(item => item !== hazard);
      }
    }
  }

  function spawnSupplyDrop(position, amount) {
    const group = new THREE.Group();
    const shell = createMaterial(0x43cbb7, { metalness: .48, roughness: .34, emissive: 0x167e70, emissiveIntensity: .42 });
    const trim = createMaterial(0xd8bc72, { metalness: .6, roughness: .3 });
    addBox(group, [.38, .32, .3], [0, 0, 0], shell);
    addBox(group, [.46, .06, .36], [0, .15, 0], trim);
    addBox(group, [.07, .35, .34], [0, 0, 0], trim);
    group.position.set(position.x, .7, position.z);
    enableShadows(group);
    scene.add(group);
    supplies.push({ group, amount, phase: Math.random() * Math.PI * 2 });
  }

  function collectSupply(drop) {
    progress.supplies += drop.amount;
    scene.remove(drop.group);
    disposeObject(drop.group);
    supplies = supplies.filter(item => item !== drop);
    saveProgress();
    playTone?.('supply');
    showMessage(`+${drop.amount} field supplies`);
    checkForCompletion();
  }

  function updateSupplyDrops(delta, now) {
    for (const drop of [...supplies]) {
      const { group } = drop;
      group.position.x += (player.position.x - group.position.x) * Math.min(1, delta * 2.4);
      group.position.z += 7 * delta;
      group.position.y = .7 + (reducedMotion ? 0 : Math.sin(now * 4 + drop.phase) * .12);
      group.rotation.y += delta * 1.8;
      if (group.position.z >= player.position.z - .7) collectSupply(drop);
    }
  }

  function checkForCompletion() {
    if (kills >= mission.totalEnemies && spawned >= mission.totalEnemies && enemies.length === 0 && supplies.length === 0) {
      completeOperation();
    }
  }

  function updateEffects(delta) {
    effects = effects.filter(effect => {
      effect.userData.life -= delta;
      if (effect.isPoints) {
        const attribute = effect.geometry.getAttribute('position');
        const velocity = effect.userData.velocity;
        for (let index = 0; index < velocity.length; index++) {
          velocity[index].y -= 5 * delta;
          attribute.setXYZ(index, attribute.getX(index) + velocity[index].x * delta, attribute.getY(index) + velocity[index].y * delta, attribute.getZ(index) + velocity[index].z * delta);
        }
        attribute.needsUpdate = true;
        effect.material.opacity = Math.max(0, effect.userData.life * 1.8);
      } else {
        effect.material.opacity = Math.max(0, effect.userData.life / .095);
      }
      if (effect.userData.life <= 0) {
        scene.remove(effect);
        effect.geometry.dispose();
        effect.material.dispose();
        return false;
      }
      return true;
    });
    if (!reducedMotion && scene.userData.environment) {
      const { roadMarkings, dust } = scene.userData.environment;
      for (const marker of roadMarkings) {
        marker.position.z += 4.1 * delta;
        if (marker.position.z > 6) marker.position.z -= 42;
      }
      const positions = dust.geometry.getAttribute('position');
      for (let index = 0; index < positions.count; index++) {
        const z = positions.getZ(index) + .5 * delta;
        positions.setZ(index, z > 7 ? -29 : z);
      }
      positions.needsUpdate = true;
    }
  }

  function renderHud(delta) {
    hudTimer += delta;
    if (previousHealth !== health) {
      previousHealth = health;
      const maxHealth = squadStats(progress).maxHealth;
      refs.healthLabel.textContent = `${Math.ceil(health)} / ${maxHealth}`;
      refs.healthFill.style.width = `${Math.max(0, health / maxHealth * 100)}%`;
      refs.healthFill.classList.toggle('low', health / maxHealth < .34);
    }
    if (previousKills !== kills) {
      previousKills = kills;
      refs.kills.textContent = String(kills);
      refs.progressFill.style.width = `${Math.min(100, kills / mission.totalEnemies * 100)}%`;
    }
    if (hudTimer >= .12) {
      hudTimer = 0;
      refs.score.textContent = String(score);
      if (reloadUntil > 0 && performance.now() >= reloadUntil) {
        ammo = squadStats(progress).magazineSize;
        reloadUntil = 0;
        refs.ammo.textContent = String(ammo);
        refs.ammoHud.classList.remove('reloading');
      } else if (performance.now() < reloadUntil) {
        refs.ammoHud.classList.add('reloading');
        refs.ammo.textContent = '↻';
      }
      if (killStreak && performance.now() - lastKillAt > 5000) killStreak = 0;
      refs.combo.textContent = `×${zombieScoreMultiplier(killStreak).toFixed(2)}`;
    }
  }

  function completeOperation() {
    if (ended) return;
    progress.missionsCompleted++;
    saveProgress();
    endOperation(true);
  }

  function endOperation(won) {
    if (ended) return;
    ended = true;
    started = false;
    paused = false;
    fireHeld = false;
    if (gamePause) gamePause.disabled = true;
    playTone?.(won ? 'reward' : 'collision');
    finishTimer = window.setTimeout(() => {
      if (won) onComplete(score);
      else onDefeat(score);
    }, 160);
  }

  function animate(time) {
    animationFrame = window.requestAnimationFrame(animate);
    if (!scene || !renderer) return;
    const delta = lastFrame ? Math.min((time - lastFrame) / 1000, .05) : 0;
    lastFrame = time;
    if (!started || paused || ended) {
      renderer.render(scene, camera);
      return;
    }
    elapsed += delta;
    updatePlayer(delta, elapsed);
    spawnTimer -= delta;
    const spawnInterval = Math.max(.82, 1.65 - level * .025);
    if (spawned < mission.totalEnemies && spawnTimer <= 0) {
      addEnemy();
      spawnTimer = spawnInterval + Math.random() * .28;
      if (spawned % 4 === 0) spawnHazard();
    }
    updateEnemies(delta, elapsed);
    updateHazards(delta);
    updateSupplyDrops(delta, elapsed);
    updateEffects(delta);
    if (fireHeld) shoot();
    renderHud(delta);
    renderer.render(scene, camera);
  }
  animationFrame = window.requestAnimationFrame(animate);

  const aimFromEvent = event => {
    const rect = canvas.getBoundingClientRect();
    aim.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    mobileAim = event.pointerType === 'touch';
    refs.crosshair.style.left = `${event.clientX - rect.left}px`;
    refs.crosshair.style.top = `${event.clientY - rect.top}px`;
  };
  listen(canvas, 'pointermove', aimFromEvent);
  listen(canvas, 'pointerdown', event => {
    if (event.pointerType === 'mouse') {
      aimFromEvent(event);
      fireHeld = true;
    } else if (!event.target.closest('.zombie-controls')) {
      mobileAim = true;
      fireHeld = true;
    }
  });
  listen(window, 'pointerup', () => { fireHeld = false; });
  listen(window, 'pointercancel', () => { fireHeld = false; });
  listen(canvas, 'contextmenu', event => event.preventDefault());
  listen(document, 'keydown', event => {
    if (['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      keys.add(event.code);
      event.preventDefault();
    }
    if (event.code === 'Space' && !event.repeat) {
      fireHeld = true;
      event.preventDefault();
    }
    if (event.code === 'Escape' && started) setPaused(!paused);
  });
  listen(document, 'keyup', event => {
    keys.delete(event.code);
    if (event.code === 'Space') fireHeld = false;
  });
  listen(refs.fire, 'pointerdown', event => {
    event.preventDefault();
    mobileAim = true;
    fireHeld = true;
    refs.fire.classList.add('pressed');
  });
  listen(window, 'pointerup', () => {
    refs.fire.classList.remove('pressed');
  });
  listen(refs.joystick, 'pointerdown', event => {
    joystickPointer = event.pointerId;
    refs.joystick.setPointerCapture(event.pointerId);
    mobileAim = true;
    moveJoystick(event);
  });
  function moveJoystick(event) {
    if (joystickPointer !== event.pointerId) return;
    const rect = refs.joystick.getBoundingClientRect();
    const radius = Math.max(1, rect.width * .35);
    const dx = (event.clientX - (rect.left + rect.width / 2)) / radius;
    const dy = (event.clientY - (rect.top + rect.height / 2)) / radius;
    playerMotion = { x: clamp(dx, -1, 1), z: clamp(dy, -1, 1) };
    refs.joystickKnob.style.transform = `translate(${playerMotion.x * radius * .62}px,${playerMotion.z * radius * .62}px)`;
  }
  listen(refs.joystick, 'pointermove', moveJoystick);
  const releaseJoystick = event => {
    if (joystickPointer !== event.pointerId) return;
    joystickPointer = null;
    playerMotion = { x: 0, z: 0 };
    refs.joystickKnob.style.transform = '';
  };
  listen(refs.joystick, 'pointerup', releaseJoystick);
  listen(refs.joystick, 'pointercancel', releaseJoystick);
  listen(refs.startButton, 'click', startOperation);
  listen(gamePause, 'click', togglePause);
  listen(refs.resume, 'click', () => setPaused(false));
  listen(refs.armory, 'click', openArmory);
  listen(refs.armoryPause, 'click', openArmory);
  listen(refs.armoryClose, 'click', closeArmory);
  listen(refs.upgradeList, 'click', event => {
    const button = event.target.closest('[data-zombie-upgrade]');
    if (!button || button.disabled) return;
    const purchase = purchaseZombieUpgrade(progress, button.dataset.zombieUpgrade);
    if (!purchase.ok) {
      showMessage(purchase.reason === 'insufficient-supplies' ? `Need ${purchase.cost} field supplies.` : 'That upgrade is already at maximum level.');
      return;
    }
    const upgrade = button.dataset.zombieUpgrade;
    const oldMagazineSize = squadStats(progress).magazineSize;
    progress = purchase.progress;
    if (upgrade === 'armor') health = Math.min(squadStats(progress).maxHealth, health + 14);
    if (upgrade === 'magazine') ammo += squadStats(progress).magazineSize - oldMagazineSize;
    if (upgrade === 'squad') syncSquad();
    previousHealth = -1;
    saveProgress();
    playTone?.('supply');
    showMessage(`${UPGRADE_DEFINITIONS[upgrade].label} upgraded.`);
  });
  listen(root.querySelector('#zombie-exit'), 'click', () => document.querySelector('#back-games')?.click());
  listen(document.querySelector('#game-hud-sound'), 'click', () => {
    currentSound = !currentSound;
    onSoundChange?.(currentSound);
  });
  listen(document, 'visibilitychange', () => {
    if (document.hidden && started && !paused) setPaused(true);
  });
  listen(root.querySelector('#zombie-error-exit'), 'click', () => document.querySelector('#back-games')?.click());
  if (gamePause) gamePause.disabled = true;
  refs.supplies.textContent = String(progress.supplies);
  refs.armorySupplies.textContent = String(progress.supplies);
  refs.progressFill.style.width = '0%';
  refs.healthLabel.textContent = `${health} / ${squadStats(progress).maxHealth}`;
  refs.healthFill.style.width = '100%';
  refs.score.textContent = '0';
  refs.ammo.textContent = String(ammo);

  return () => {
    controller.abort();
    if (animationFrame !== null) window.cancelAnimationFrame(animationFrame);
    if (countdownTimer !== null) window.clearInterval(countdownTimer);
    if (finishTimer !== null) window.clearTimeout(finishTimer);
    if (resizeObserver) resizeObserver.disconnect();
    window.clearTimeout(showMessage.timer);
    if (gamePause) {
      gamePause.disabled = false;
      gamePause.textContent = 'Ⅱ Pause';
    }
    if (scene) {
      scene.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (Array.isArray(object.material)) object.material.forEach(disposeMaterial);
        else if (object.material) disposeMaterial(object.material);
      });
    }
    renderer?.dispose();
    renderer?.forceContextLoss();
  };
}

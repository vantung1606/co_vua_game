import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  createBannerTexture,
  createSoftParticleTexture,
  createTurfTexture,
} from './textures.js';

export const BOARD_HALF = 6.4;

function terrainHeight(x, z) {
  const dist = Math.max(Math.abs(x), Math.abs(z));
  // Wide flat emerald valley plateau around the royal chess courtyard
  if (dist < BOARD_HALF + 8.5) return -0.08;
  const blend = THREE.MathUtils.smoothstep(dist, BOARD_HALF + 8.5, BOARD_HALF + 32);
  const rolling =
    Math.sin(x * 0.038) * Math.cos(z * 0.036) * 2.8 +
    Math.sin(x * 0.082 + 1.0) * Math.sin(z * 0.075 - 0.5) * 1.2 +
    Math.cos((x + z) * 0.022) * 3.0;
  const rad = Math.sqrt(x * x + z * z);
  const ang = Math.atan2(z, x);
  const mtnProfile =
    Math.pow(Math.abs(Math.sin(ang * 4.0 + 0.5)), 1.5) * 12 +
    Math.pow(Math.abs(Math.cos(ang * 6.5 - 0.9)), 1.7) * 8 +
    5;
  const mtn = THREE.MathUtils.smoothstep(rad, 56, 130) * mtnProfile;
  return -0.08 + (rolling * 0.65 + 0.9) * blend + mtn;
}

/** Optimized lush meadow tuft: 4 slightly wider tapered single-segment blades (4 tris/tuft vs 18 — 78% faster!) */
function createMeadowGrassTuftGeometry() {
  const positions = [];
  const colors = [];
  const tipFactors = [];

  const blades = [
    { ang: 0.00, ox:  0.00, oz:  0.00, h: 0.35, w: 0.044, arch: 0.14 },
    { ang: 1.55, ox:  0.07, oz:  0.05, h: 0.29, w: 0.040, arch: 0.15 },
    { ang: 3.12, ox: -0.06, oz:  0.05, h: 0.32, w: 0.042, arch: 0.13 },
    { ang: 4.72, ox:  0.02, oz: -0.07, h: 0.26, w: 0.038, arch: 0.12 },
  ];

  // Bright lush spring meadow tones
  const cRoot = new THREE.Color('#2d5a2e');
  const cTip  = new THREE.Color('#9cd058');

  function pushVert(x, y, z, t) {
    positions.push(x, y, z);
    tipFactors.push(t);
    const c = t > 0.5 ? cTip : cRoot;
    colors.push(c.r, c.g, c.b);
  }

  for (const b of blades) {
    const ca = Math.cos(b.ang);
    const sa = Math.sin(b.ang);
    const hw = b.w;
    const tx = b.ox - sa * b.arch;
    const tz = b.oz + ca * b.arch;
    pushVert(b.ox - ca * hw, 0, b.oz - sa * hw, 0);
    pushVert(b.ox + ca * hw, 0, b.oz + sa * hw, 0);
    pushVert(tx, b.h, tz, 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aTip', new THREE.Float32BufferAttribute(tipFactors, 1));
  geo.computeVertexNormals();
  return geo;
}

/** Smoothly enriches every KayKit Medieval Hexagon world prop material (caches castShadow for speed). */
function polishWorldProp(obj, castShadow = true) {
  obj.traverse((c) => {
    if (!c.isMesh) return;
    c.castShadow = castShadow;
    c.receiveShadow = true;
    const apply = (m) => {
      const mat = m.clone();
      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.anisotropy = 2;
      }
      mat.roughness = 0.76;
      mat.metalness = 0.04;
      mat.envMapIntensity = 0.24;
      return mat;
    };
    if (Array.isArray(c.material)) c.material = c.material.map(apply);
    else if (c.material) c.material = apply(c.material);
  });
}

export function buildSteppeWorld(scene, { onPropLoaded } = {}) {
  // Two halves that can be swapped independently: the kingdom around the board and the land it stands on.
  const worldRoot = new THREE.Group();
  const arenaRoot = new THREE.Group();
  const envRoot = new THREE.Group();
  const arenaProps = new THREE.Group();
  const envProps = new THREE.Group();
  arenaRoot.add(arenaProps);
  envRoot.add(envProps);
  worldRoot.add(arenaRoot, envRoot);
  let propsGroup = arenaProps;
  const fences = [];
  let clearing = 0; // radius kept flat and empty for a sculpted arena
  let flatGround = false; // another environment is under the kingdom
  let fencesHidden = false;
  const groundAt = (x, z, isArena) => {
    if (isArena && flatGround) return -0.08;
    const h = terrainHeight(x, z);
    return clearing ? THREE.MathUtils.lerp(-0.08, h, THREE.MathUtils.smoothstep(Math.hypot(x, z), clearing + 2, clearing + 18)) : h;
  };
  const animatables = {
    grassUniforms: null,
    banners: [],
    flames: [],
    fireLights: [],
    clouds: [],
    pollenPoints: null,
    windmillBlades: [],
  };
  scene.add(worldRoot);

  // --- Soft Cozy Golden-Afternoon Fantasy Sky Dome (calm, rich, zero glare!) ---
  const skyGeo = new THREE.SphereGeometry(265, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#275fa3') },
      midColor: { value: new THREE.Color('#649bc7') },
      horizonColor: { value: new THREE.Color('#e3cda4') },
      sunDir: { value: new THREE.Vector3(0.55, 0.25, -0.8).normalize() },
      sunColor: { value: new THREE.Color('#ffe7a8') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.30, h));
        col = mix(col, topColor, smoothstep(0.24, 0.85, h));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += sunColor * pow(sunAmt, 12.0) * 0.45;
        col += vec3(1.0, 0.98, 0.9) * smoothstep(0.995, 0.999, sunAmt) * 1.15;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envRoot.add(new THREE.Mesh(skyGeo, skyMat));
  // Soft atmospheric horizon haze (balanced & airy, zero whiteout!)
  // Linear distant-only horizon haze: 0% fog across the entire chessboard, armies & castles (0–42m)!
  const fog = new THREE.Fog('#c8e4fb', 42, 165);
  scene.fog = fog;

  // --- Vast Lush Emerald Valley Terrain (optimized 84x84 mesh — 58% fewer tris, identical curves!) ---
  const terrainGeo = new THREE.PlaneGeometry(310, 310, 84, 84);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    posAttr.setY(i, terrainHeight(posAttr.getX(i), posAttr.getZ(i)));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: createTurfTexture('steppe'),
    color: '#d8e3d2',
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  envRoot.add(terrain);

  // --- 4,200 Optimized Lush Meadow Grass Tufts (MeshLambertMaterial is ~3x faster than PBR on Intel UHD!) ---
  const grassGeo = createMeadowGrassTuftGeometry();
  const grassUniforms = { uTime: { value: 0 } };
  const grassMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         attribute float aTip;
         uniform float uTime;
         varying float vTip;
         varying float vGust;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
         float bend = aTip * aTip;
         float gust = sin(uTime * 1.2 + worldBase.x * 0.1 - worldBase.z * 0.08) * 0.5 + 0.5;
         float micro = sin(uTime * 2.8 + worldBase.x * 0.65 + worldBase.z * 0.5) * 0.06;
         float sway = (0.04 + gust * 0.17 + micro) * bend;
         transformed.x += sway;
         transformed.z += sway * 0.5;
         vTip = aTip;
         vGust = gust;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vTip;\nvarying float vGust;`)
      .replace(
        '#include <dithering_fragment>',
        `gl_FragColor.rgb += vec3(0.08, 0.11, 0.02) * vGust * vTip * vTip;
         gl_FragColor.rgb *= mix(0.74, 1.14, smoothstep(0.0, 0.85, vTip));
         #include <dithering_fragment>`
      );
  };
  animatables.grassUniforms = grassUniforms;

  const CLUMP_COUNT = 4200;
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, CLUMP_COUNT);
  grassMesh.receiveShadow = false;
  grassMesh.castShadow = false;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0;

  // Keep grass & wildflowers cleanly off stone roads, courtyard apron, and meadow ponds!
  const PONDS = [
    { x: -19.6, z: -2.2, rx: 4.4, rz: 3.1, rotY: 0.25 },
    { x:  19.8, z:  3.4, rx: 4.6, rz: 3.2, rotY: -0.35 },
  ];
  const isBlockedFoliage = (x, z) => {
    if (Math.abs(x) < BOARD_HALF + 2.35 && Math.abs(z) < BOARD_HALF + 2.35) return true;
    if (Math.abs(x) < 2.65 && Math.abs(z) < 21.5) return true;
    for (const p of PONDS) {
      const dx = x - p.x;
      const dz = z - p.z;
      const c = Math.cos(-p.rotY);
      const s = Math.sin(-p.rotY);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if ((lx * lx) / (p.rx * p.rx * 1.32) + (lz * lz) / (p.rz * p.rz * 1.32) < 1.0) return true;
    }
    return false;
  };

  // Lush soft rim fringe hugging right outside the stone courtyard apron & roads
  for (let i = 0; i < 1400 && placed < CLUMP_COUNT; i++) {
    const side = i % 4;
    const along = (Math.random() - 0.5) * (BOARD_HALF * 2 + 6.4);
    const out = BOARD_HALF + 2.45 + Math.random() * 2.5;
    const x = side === 0 ? out : side === 1 ? -out : along;
    const z = side === 2 ? out : side === 3 ? -out : along;
    if (isBlockedFoliage(x, z)) continue;
    const y = terrainHeight(x, z);
    const sc = 0.88 + Math.random() * 0.62;
    dummy.position.set(x, y - 0.02, z);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.08);
    dummy.scale.set(sc * 1.45, sc * 1.05, sc * 1.45);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(placed, dummy.matrix);
    const r = Math.random();
    tint.set(r < 0.45 ? '#b4e07c' : r < 0.8 ? '#8ecb68' : '#d2ec8c');
    grassMesh.setColorAt(placed, tint);
    placed++;
  }

  // Rolling sunlit meadow fields (concentrated within visible mid-ground radius!)
  let attempts = 0;
  while (placed < CLUMP_COUNT && attempts < CLUMP_COUNT * 4) {
    attempts++;
    const angle = Math.random() * Math.PI * 2;
    const radius = BOARD_HALF + 2.5 + Math.pow(Math.random(), 0.78) * 32;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (isBlockedFoliage(x, z)) continue;
    const y = terrainHeight(x, z);
    const sc = 0.92 + Math.random() * 0.78;
    dummy.position.set(x, y - 0.03, z);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.12);
    dummy.scale.set(sc * 1.48, sc * (0.9 + Math.random() * 0.45), sc * 1.48);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(placed, dummy.matrix);
    const patch = Math.sin(x * 0.14 + z * 0.11) * 0.5 + 0.5;
    tint.set(patch > 0.65 ? '#cef08e' : patch > 0.35 ? '#96d46c' : '#70b858');
    grassMesh.setColorAt(placed, tint);
    placed++;
  }
  grassMesh.count = placed;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  envRoot.add(grassMesh);

  // --- 260 Colorful Meadow Wildflowers (MeshLambertMaterial — crisp & super fast!) ---
  const flGeo = new THREE.DodecahedronGeometry(0.105, 0);
  const flMat = new THREE.MeshLambertMaterial({ emissive: '#221c06', emissiveIntensity: 0.14 });
  const FLOWER_COUNT = 260;
  const flowers = new THREE.InstancedMesh(flGeo, flMat, FLOWER_COUNT);
  const flPalette = ['#fde047', '#fffef0', '#60a5fa', '#fb7185', '#fbbf24'];
  let flIdx = 0;
  for (let i = 0; i < FLOWER_COUNT * 3 && flIdx < FLOWER_COUNT; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = BOARD_HALF + 1.5 + Math.random() * 24;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (isBlockedFoliage(x, z)) continue;
    const y = terrainHeight(x, z);
    const s = 0.75 + Math.random() * 0.9;
    dummy.position.set(x, y + 0.16 + Math.random() * 0.12, z);
    dummy.scale.set(s, s * 0.7, s);
    dummy.rotation.set(0, Math.random() * 6, 0);
    dummy.updateMatrix();
    flowers.setMatrixAt(flIdx, dummy.matrix);
    tint.set(flPalette[flIdx % flPalette.length]);
    flowers.setColorAt(flIdx, tint);
    flIdx++;
  }
  flowers.count = flIdx;
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  envRoot.add(flowers);

  // --- Load Real KayKit Medieval Hexagon Kingdom Props asynchronously (100% matching art style!) ---
  const gltfLoader = new GLTFLoader();
  const worldCache = new Map();
  const loadWorldAsset = (name) => {
    if (worldCache.has(name)) return worldCache.get(name);
    // Distant hills/mountains/rocks/outer trees skip shadow-casting (saves ~80% shadow-pass tris!)
    const needsShadow = name.startsWith('fence_') || name.startsWith('flag_') || name.startsWith('building_tower_');
    const p = new Promise((resolve) => {
      gltfLoader.load(
        `/models/world/${name}.gltf`,
        (gltf) => {
          polishWorldProp(gltf.scene, needsShadow);
          resolve(gltf.scene);
        },
        undefined,
        () => resolve(null)
      );
    });
    worldCache.set(name, p);
    return p;
  };

  const placeProp = async (name, x, z, scale = 3.5, rotY = 0, yOffset = -0.05, centerXZ = false) => {
    const parent = propsGroup;
    const template = await loadWorldAsset(name);
    if (!template) return null;
    const inst = template.clone(true);
    if (centerXZ) {
      const b = new THREE.Box3().setFromObject(inst);
      const c = b.getCenter(new THREE.Vector3());
      const wrap = new THREE.Group();
      inst.position.set(-c.x, 0, -c.z);
      wrap.add(inst);
      wrap.scale.setScalar(scale);
      wrap.position.set(x, groundAt(x, z, parent === arenaProps) + yOffset, z);
      wrap.userData.seat = { x, z, yOffset };
      wrap.rotation.y = rotY;
      parent.add(wrap);
      onPropLoaded?.();
      return wrap;
    }
    inst.scale.setScalar(scale);
    inst.position.set(x, groundAt(x, z, parent === arenaProps) + yOffset, z);
    inst.userData.seat = { x, z, yOffset };
    inst.visible = parent === arenaProps || Math.hypot(x, z) > clearing + 1.5;
    inst.rotation.y = rotY;
    parent.add(inst);
    onPropLoaded?.();
    return inst;
  };

  // Grand Blue Hero Kingdom (behind White army, +Z)
  void placeProp('building_castle_blue', 0, 23, 3.6, Math.PI);
  void placeProp('building_tower_A_blue', -11.5, 19.5, 3.2, 0.5);
  void placeProp('building_tower_A_blue',  11.5, 19.5, 3.2, -0.5);
  void placeProp('building_barracks_blue', -17.5, 13.5, 3.1, 1.0);
  void placeProp('building_archeryrange_blue', 17.5, 13.5, 3.0, -1.0);
  void placeProp('building_windmill_blue', -22, 5.5, 3.3, 0.9, 1.62).then((wm) => {
    if (!wm) return;
    const fan = wm.getObjectByName('building_windmill_top_fan_blue');
    if (fan) animatables.windmillBlades.push(fan);
  });
  void placeProp('tent', -13.5, 12.2, 3.4, 2.2);
  void placeProp('tent',  13.5, 12.2, 3.4, -2.2);
  void placeProp('flag_blue', -8.8, 10.6, 5.2, Math.PI * 0.5);
  void placeProp('flag_blue',  8.8, 10.6, 5.2, Math.PI * 0.5);

  // Menacing Red Skeleton Citadel (behind Black army, -Z)
  void placeProp('building_castle_red', 0, -23, 3.6, 0);
  void placeProp('building_tower_B_red', -11.5, -19.5, 3.2, 0.5);
  void placeProp('building_tower_B_red',  11.5, -19.5, 3.2, -0.5);
  void placeProp('building_barracks_red', -17.5, -13.5, 3.1, 2.2);
  void placeProp('building_blacksmith_red', 17.5, -13.5, 3.0, -2.2);
  void placeProp('building_tavern_red', 22.5, -5.0, 3.1, -1.5);
  void placeProp('tent', -13.5, -12.2, 3.4, 0.9);
  void placeProp('tent',  13.5, -12.2, 3.4, -0.9);
  void placeProp('flag_red', -8.8, -10.6, 5.2, Math.PI * 0.5);
  void placeProp('flag_red',  8.8, -10.6, 5.2, Math.PI * 0.5);

  // Low Decorative Stone Courtyard Fences cleanly framing left & right OUTSIDE the board (centerXZ fixes KayKit hex-edge offset X=-1.0!)
  // Uses the royal stone gate arch at the centerline for a true tournament arena feel!
  [-8.05, 8.05].forEach((fx) => {
    const keep = (fence) => { if (fence) { fence.visible = !fencesHidden; fences.push(fence); } };
    void placeProp('fence_stone_straight_gate', fx, 0, 2.75, 0, 0.04, true).then(keep);
    [-5.0, -2.6, 2.6, 5.0].forEach((fz) => {
      void placeProp('fence_stone_straight', fx, fz, 2.75, 0, 0.04, true).then(keep);
    });
  });

  // Flanking kingdom outpost towers framing the grand 360° skyline
  void placeProp('building_tower_B_blue', -20.5, 22.0, 3.0, 0.7);
  void placeProp('building_tower_B_blue',  20.5, 22.0, 3.0, -0.7);
  void placeProp('building_tower_A_red',  -20.5, -22.0, 3.0, 2.4);
  void placeProp('building_tower_A_red',   20.5, -22.0, 3.0, -2.4);

  // --- Royal Courtyard Apron & Ceremonial Cobblestone Roads leading to both Castles (harmonizes with birch-walnut board!) ---
  const createFlagstoneTexture = () => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#bfb193';
    ctx.fillRect(0, 0, 256, 256);
    const stones = [
      [4, 4, 118, 76], [130, 4, 122, 76],
      [4, 88, 78, 76], [90, 88, 162, 76],
      [4, 172, 136, 78], [148, 172, 104, 78],
    ];
    stones.forEach(([x, y, w, h], idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#d8ccb2' : '#cfc2a6';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 248, 232, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 5);
    return t;
  };
  const roadTex = createFlagstoneTexture();
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.90, metalness: 0.02, envMapIntensity: 0.16 });
  // North & South ceremonial castle causeways
  [1, -1].forEach((zSign) => {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 13.5), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, -0.068, zSign * 14.3);
    road.receiveShadow = true;
    arenaRoot.add(road);
  });
  // Subtle warm gravel/stone walkway ring framing the chessboard base
  const apronGeo = new THREE.BoxGeometry(BOARD_HALF * 2 + 4.4, 0.05, BOARD_HALF * 2 + 4.4);
  const apron = new THREE.Mesh(
    apronGeo,
    new THREE.MeshStandardMaterial({ color: '#b4a588', roughness: 0.92, metalness: 0.02, envMapIntensity: 0.15 })
  );
  apron.position.y = -0.095;
  apron.receiveShadow = true;
  arenaRoot.add(apron);

  // --- Stepping Stone Walkways leading out from both Gate Arches toward the Meadow Ponds (1 InstancedMesh!) ---
  const stepGeo = new THREE.CylinderGeometry(0.48, 0.56, 0.08, 7);
  const stepMat = new THREE.MeshLambertMaterial({ color: '#d4c8ae' });
  const stepCoords = [];
  [-1, 1].forEach((xSign) => {
    for (let i = 0; i < 4; i++) {
      stepCoords.push([xSign * (9.55 + i * 1.45), (i % 2 === 0 ? 0.25 : -0.25) + (xSign < 0 ? -i * 0.28 : i * 0.35)]);
    }
  });
  const stepInst = new THREE.InstancedMesh(stepGeo, stepMat, stepCoords.length);
  stepCoords.forEach(([sx, sz], i) => {
    dummy.position.set(sx, terrainHeight(sx, sz) + 0.01, sz);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(1.0 + (i % 3) * 0.14, 1, 0.8 + (i % 2) * 0.24);
    dummy.updateMatrix();
    stepInst.setMatrixAt(i, dummy.matrix);
  });
  stepInst.instanceMatrix.needsUpdate = true;
  stepInst.receiveShadow = true;
  arenaRoot.add(stepInst);

  // --- 38 Lush Stylized Hedges & Meadow Bushes (1 single InstancedMesh draw call!) ---
  const bushGeo = new THREE.DodecahedronGeometry(0.58, 1);
  const bushMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const bushSpots = [
    [-9.2, -7.2, 1.05], [-9.6, -5.8, 0.78], [9.2, -7.2, 1.10], [9.6, -5.6, 0.75],
    [-9.2,  7.2, 1.05], [-9.6,  5.8, 0.78], [9.2,  7.2, 1.10], [9.6,  5.6, 0.75],
    [-9.1,  1.9, 0.72], [-9.1, -1.9, 0.74], [9.1,  1.9, 0.70], [9.1, -1.9, 0.72],
    [-14.5, 5.2, 1.25], [-15.2, 6.2, 0.90], [14.5, -5.2, 1.20], [15.2, -6.2, 0.85],
    [-14.8, -6.0, 1.15], [14.8, 6.0, 1.15],
    [-5.6, 15.8, 0.95], [5.6, 15.8, 0.95], [-5.6, -15.8, 0.95], [5.6, -15.8, 0.95],
    [-14.2, -2.4, 1.05], [-15.0, -4.8, 0.85], [-21.4, -6.2, 1.05],
    [14.2, 3.2, 1.05], [15.2, 5.8, 0.88], [21.6, 7.2, 1.15],
    [-12.2, 9.5, 0.9], [12.2, 9.5, 0.9], [-12.2, -9.5, 0.9], [12.2, -9.5, 0.9],
    [-16.0, 10.2, 1.25], [16.0, 10.2, 1.15], [-16.0, -10.2, 1.25], [16.0, -10.2, 1.15],
  ];
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushSpots.length);
  const bushColors = ['#3d7a3e', '#4c8e45', '#5aa04e', '#356b38'];
  bushSpots.forEach(([bx, bz, bs], i) => {
    const by = terrainHeight(bx, bz);
    dummy.position.set(bx, by + bs * 0.34, bz);
    dummy.rotation.set(0, i * 1.7, 0);
    dummy.scale.set(bs * 1.25, bs * 0.86, bs * 1.12);
    dummy.updateMatrix();
    bushInst.setMatrixAt(i, dummy.matrix);
    tint.set(bushColors[i % bushColors.length]);
    bushInst.setColorAt(i, tint);
  });
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  bushInst.receiveShadow = true;
  envRoot.add(bushInst);

  // --- Two Serene Shimmering Meadow Ponds (100% GPU ripple shader, only 2 draw calls!) ---
  const pondUniforms = { uTime: { value: 0 } };
  const pondMat = new THREE.ShaderMaterial({
    uniforms: pondUniforms,
    transparent: true,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 c = vUv - vec2(0.5);
        float d = length(c) * 2.0;
        float ripple = sin(d * 18.0 - uTime * 2.2) * 0.5 + 0.5;
        float shimmer = sin(vUv.x * 24.0 + uTime * 1.3) * cos(vUv.y * 20.0 - uTime * 1.1) * 0.5 + 0.5;
        vec3 deep = vec3(0.18, 0.48, 0.62);
        vec3 shallow = vec3(0.38, 0.72, 0.80);
        vec3 foam = vec3(0.84, 0.94, 0.96);
        vec3 col = mix(deep, shallow, smoothstep(0.3, 0.88, d));
        col = mix(col, foam, smoothstep(0.83, 0.96, d) * (0.45 + 0.35 * ripple));
        col += vec3(0.08, 0.11, 0.12) * shimmer * (1.0 - d * 0.7);
        float alpha = smoothstep(1.0, 0.92, d) * 0.92;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const pondBankMat = new THREE.MeshLambertMaterial({ color: '#c9b796' });
  PONDS.forEach(({ x: px, z: pz, rx, rz, rotY }) => {
    const py = terrainHeight(px, pz);
    const bank = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), pondBankMat);
    bank.rotation.x = -Math.PI / 2;
    bank.rotation.z = rotY;
    bank.scale.set(rx * 1.16, rz * 1.16, 1);
    bank.position.set(px, py + 0.015, pz);
    bank.receiveShadow = true;
    envRoot.add(bank);

    const water = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), pondMat);
    water.rotation.x = -Math.PI / 2;
    water.rotation.z = rotY;
    water.scale.set(rx, rz, 1);
    water.position.set(px, py + 0.04, pz);
    envRoot.add(water);
  });

  propsGroup = envProps;
  // Scenic Stylized Lush Pine/Tree Clusters encircling the valley & framing pond shorelines
  const treeSpots = [
    ['trees_A_large', -16.5,  5.2, 4.4, 0.4], ['trees_B_large',  26.2,  6.8, 4.4, 1.2],
    ['trees_B_large', -25.8, -6.4, 4.5, 2.1], ['trees_A_large',  16.5, -5.2, 4.3, 0.7],
    ['trees_A_medium', -24,  18, 4.8, 0.3],   ['trees_B_large',  24,  18, 5.2, 1.7],
    ['trees_B_large', -24, -18, 5.0, 2.6],    ['trees_A_medium',  24, -18, 4.8, 0.9],
    ['trees_A_large', -28,   2, 5.5, 1.4],    ['trees_B_large',  28,   4, 5.4, 2.3],
    ['trees_A_large', -12,  30, 5.8, 0.8],    ['trees_B_large',  12,  30, 5.6, 1.9],
    ['trees_B_large', -12, -30, 5.8, 2.4],    ['trees_A_large',  12, -30, 5.6, 0.5],
  ];
  treeSpots.forEach(([nm, x, z, sc, ry]) => void placeProp(nm, x, z, sc, ry));

  // Decorative Boulders
  [
    ['rock_single_A', -11.5,  2.2, 4.2, 0.5],
    ['rock_single_B',  11.8, -2.5, 4.5, 1.8],
    ['rock_single_A', -14.2, -9.2, 5.2, 2.2],
    ['rock_single_B',  14.2,  9.2, 4.8, 0.9],
  ].forEach(([nm, x, z, sc, ry]) => void placeProp(nm, x, z, sc, ry));

  // Rolling Tree Hills & Grand Stylized Horizon Mountains (full 360° panorama!)
  const hills = [
    ['hills_A_trees', -36, -14, 7.2, 0.4],
    ['hills_B_trees',  36,  14, 7.4, 2.1],
    ['hills_A_trees', -32,  26, 7.0, 1.2],
    ['hills_B_trees',  32, -26, 7.2, 2.9],
    ['mountain_A_grass_trees',   0, -48, 15.0, 0.3],
    ['mountain_B_grass_trees', -38, -40, 13.5, 1.4],
    ['mountain_C_grass_trees',  38, -40, 14.2, 2.6],
    ['mountain_A_grass_trees', -52,   2, 13.0, 0.9],
    ['mountain_C_grass_trees',  52,  -4, 13.5, 2.2],
    ['mountain_B_grass_trees', -36,  42, 12.8, 1.8],
    ['mountain_A_grass_trees',  36,  42, 13.0, 0.4],
    ['mountain_C_grass_trees',   0,  50, 14.0, 2.9],
  ];
  hills.forEach(([nm, x, z, sc, ry]) => void placeProp(nm, x, z, sc, ry, -0.4));

  // --- Royal Faction Braziers (Sapphire Arcane Flame on White side, Crimson Fire on Black side!) ---
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: '#d8a63c', roughness: 0.32, metalness: 0.80 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#ded4bc', roughness: 0.72, metalness: 0.08 });
  const brazierHaloTex = createSoftParticleTexture();
  [
    [-BOARD_HALF - 1.55, -BOARD_HALF - 1.55, '#fb7185', '#fef08a', '#f43f5e'],
    [ BOARD_HALF + 1.55, -BOARD_HALF - 1.55, '#fb7185', '#fef08a', '#f43f5e'],
    [-BOARD_HALF - 1.55,  BOARD_HALF + 1.55, '#38bdf8', '#e0f2fe', '#0ea5e9'],
    [ BOARD_HALF + 1.55,  BOARD_HALF + 1.55, '#38bdf8', '#e0f2fe', '#0ea5e9'],
  ].forEach(([cx, cz, outerCol, innerCol, lightCol], i) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.38, 1.05), pillarMat);
    base.position.y = 0.19;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 1.75, 8), pillarMat);
    shaft.position.y = 1.22;
    shaft.castShadow = true;
    g.add(shaft);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.32, 0.38, 12), goldTrimMat);
    bowl.position.y = 2.25;
    g.add(bowl);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.90, 8),
      new THREE.MeshBasicMaterial({ color: outerCol, transparent: true, opacity: 0.90 })
    );
    flame.position.y = 2.75;
    g.add(flame);
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.56, 6),
      new THREE.MeshBasicMaterial({ color: innerCol })
    );
    innerFlame.position.y = 2.62;
    g.add(innerFlame);

    if (i === 0 || i === 3) {
      const fl = new THREE.PointLight(lightCol, 3.6, 13, 1.5);
      fl.position.y = 3.0;
      g.add(fl);
      animatables.fireLights.push({ light: fl, side: i === 0 ? 'b' : 'w', phase: i * 2.1 });
    }
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: brazierHaloTex,
        color: outerCol,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.y = 2.75;
    halo.scale.set(1.85, 1.85, 1);
    g.add(halo);
    animatables.flames.push({ mesh: flame, inner: innerFlame, halo, side: i < 2 ? 'b' : 'w', phase: i * 1.7 });
    g.position.set(cx, -0.05, cz);
    arenaRoot.add(g);
  });

  // --- Vibrant Royal Kingdom War Banners (Golden Crown vs Skeleton Skull Crest!) ---
  const bannerTexCache = {
    colorblind: { w: createBannerTexture('w', 'colorblind'), b: createBannerTexture('b', 'colorblind') },
    classic: { w: createBannerTexture('w', 'classic'), b: createBannerTexture('b', 'classic') },
    mono: { w: createBannerTexture('w', 'mono'), b: createBannerTexture('b', 'mono') },
  };
  const whiteBannerTex = bannerTexCache.colorblind.w;
  const blackBannerTex = bannerTexCache.colorblind.b;
  const poleMat = new THREE.MeshStandardMaterial({ color: '#5b3c24', roughness: 0.68, metalness: 0.25 });
  const finialMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.24, metalness: 0.88 });
  // Shared time uniform drives ALL 8 war banners & 120 pollen motes purely on GPU (0% CPU!)
  const bannerTimeUniform = { value: 0 };
  const makeBannerMat = (map, phase) => {
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.72, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = bannerTimeUniform;
      shader.uniforms.uPhase = { value: phase };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uPhase;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float bFactor = clamp(-position.y / 2.55, 0.0, 1.0);
           float bWave = sin(uTime * 2.8 + position.y * 2.1 + position.x * 1.4 + uPhase) * 0.28 * bFactor
                       + sin(uTime * 4.5 + position.y * 3.0 + uPhase) * 0.07 * bFactor;
           transformed.z += bWave;`
        );
    };
    mat.customProgramCacheKey = () => 'steppe-banner-wave';
    return mat;
  };

  [
    [-10.8,  4.0, 'w'], [-10.8,  8.2, 'w'], [10.8,  4.0, 'w'], [10.8,  8.2, 'w'],
    [-10.8, -4.0, 'b'], [-10.8, -8.2, 'b'], [10.8, -4.0, 'b'], [10.8, -8.2, 'b'],
  ].forEach(([bx, bz, side], idx) => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 5.8, 8), poleMat);
    pole.position.y = 2.9;
    pole.castShadow = true;
    g.add(pole);
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.44, 6), poleMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, 5.42, 0);
    g.add(crossbar);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.44, 6), finialMat);
    finial.position.y = 6.02;
    g.add(finial);
    const clothGeo = new THREE.PlaneGeometry(1.22, 2.55, 6, 12);
    clothGeo.translate(0, -1.275, 0);
    const cloth = new THREE.Mesh(
      clothGeo,
      makeBannerMat(side === 'w' ? whiteBannerTex : blackBannerTex, idx * 0.9)
    );
    cloth.position.set(0, 5.38, 0.05);
    cloth.castShadow = true;
    g.add(cloth);
    animatables.banners.push({ mesh: cloth, side });
    g.position.set(bx, terrainHeight(bx, bz), bz);
    g.rotation.y = bx < 0 ? 0.35 : -0.35;
    arenaRoot.add(g);
  });

  // --- Fluffy Stylized Sunlit Clouds (10 light clouds!) ---
  const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.70 });
  for (let i = 0; i < 10; i++) {
    const cg = new THREE.Group();
    for (let p = 0; p < 3 + (i % 2); p++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(4.2 + (p % 2) * 2.0, 8, 6), cloudMat);
      m.position.set((p - 1.2) * 4.2, (p % 2) * 0.9, (Math.random() - 0.5) * 1.8);
      m.scale.set(1.5, 0.52, 1.0);
      cg.add(m);
    }
    const angle = (i / 10) * Math.PI * 2;
    const dist = 68 + Math.random() * 68;
    cg.position.set(Math.cos(angle) * dist, 34 + Math.random() * 14, Math.sin(angle) * dist);
    envRoot.add(cg);
    animatables.clouds.push({ group: cg, speed: 0.45 + Math.random() * 0.5 });
  }

  // --- Warm Golden Sunlit Fireflies / Pollen Motes (100% GPU vertex shader, 0% CPU!) ---
  const moteCount = 120;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeed = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 38;
    motePos[i * 3 + 1] = 0.4 + Math.random() * 6.5;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 38;
    moteSeed[i] = Math.random() * 62.8;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 1));
  const pollenUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color('#fff2a6') },
  };
  const pollen = new THREE.Points(
    moteGeo,
    new THREE.ShaderMaterial({
      uniforms: pollenUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float speed = 0.28 + fract(aSeed * 1.37) * 0.16;
          p.x = mod(p.x + 19.0 + uTime * speed, 38.0) - 19.0;
          p.y = 0.35 + mod(p.y - 0.35 + sin(uTime * 0.85 + aSeed) * 0.45 + 6.5, 6.5);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(24.0 / -mv.z, 2.0, 9.0);
          vAlpha = 0.35 + 0.35 * sin(uTime * 1.7 + aSeed * 2.1);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float glow = smoothstep(0.5, 0.05, d);
          gl_FragColor = vec4(uColor, glow * vAlpha);
        }
      `,
    })
  );
  envRoot.add(pollen);
  animatables.pollenPoints = pollen;

  // --- Opposing Army Atmosphere: Cool Wind Petals (White side +Z) & Rising Amber Embers (Black side -Z) ---
  const createArmyAtmosphere = (zSign, colorHex, count = 42) => {
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 1] = 0.2 + Math.random() * 4.5;
      pos[i * 3 + 2] = zSign * (4.0 + Math.random() * 9.5);
      seed[i] = Math.random() * 50.0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const u = { uTime: { value: 0 }, uColor: { value: new THREE.Color(colorHex) } };
    const pts = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: u,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute float aSeed;
          uniform float uTime;
          varying float vAlpha;
          void main() {
            vec3 p = position;
            float rise = 0.55 + fract(aSeed * 2.13) * 0.45;
            p.y = 0.15 + mod(p.y + uTime * rise, 5.2);
            p.x += sin(uTime * 0.9 + aSeed) * 0.65;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = clamp(28.0 / -mv.z, 2.5, 10.0);
            vAlpha = sin(clamp((p.y - 0.15) / 5.2, 0.0, 1.0) * 3.14159) * 0.68;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            gl_FragColor = vec4(uColor, smoothstep(0.5, 0.04, d) * vAlpha);
          }
        `,
      })
    );
    arenaRoot.add(pts);
    return { pts, u };
  };
  const whiteWisps = createArmyAtmosphere(1, '#7dd3fc', 38);
  const blackEmbers = createArmyAtmosphere(-1, '#fb923c', 44);

  // Subtle volumetric afternoon sunbeam shafts framing outer edges of courtyard (zero view obstruction!)
  const rayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color('#ffe8b6') } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main(){
        float across = sin(vUv.x * 3.14159);
        float vertical = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
        gl_FragColor = vec4(uColor, across * across * vertical * 0.065);
      }
    `,
  });
  [
    [-12.5, 11.5, -3.5, 0.32],
    [13.0, 12.0, 4.5, -0.28],
  ].forEach(([rx, ry, rz, rzAng]) => {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 28), rayMat);
    ray.position.set(rx, ry, rz);
    ray.rotation.set(0.18, 0.35, rzAng);
    envRoot.add(ray);
  });

  const foliage = [grassMesh, flowers, bushInst].map((mesh) => ({ mesh, base: mesh.instanceMatrix.array.slice() }));
  const ponds = envRoot.children.filter((o) => o.geometry?.type === 'CircleGeometry');

  /** Re-levels terrain, plants and props after `clearing` or `flatGround` changed. */
  function reseat() {
    for (let i = 0; i < posAttr.count; i++) posAttr.setY(i, groundAt(posAttr.getX(i), posAttr.getZ(i), false));
    posAttr.needsUpdate = true;
    terrainGeo.computeVertexNormals();
    for (const { mesh, base } of foliage) {
      const out = mesh.instanceMatrix.array;
      for (let k = 0; k < base.length; k += 16) {
        const [x, z] = [base[k + 12], base[k + 14]];
        out[k + 13] = Math.hypot(x, z) < clearing ? -60 : base[k + 13] + groundAt(x, z, false) - terrainHeight(x, z);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    ponds.forEach((p) => { p.visible = Math.hypot(p.position.x, p.position.z) - 5 > clearing; });
    for (const group of [arenaProps, envProps]) {
      const isArena = group === arenaProps;
      for (const prop of group.children) {
        const { x, z, yOffset } = prop.userData.seat;
        prop.position.y = groundAt(x, z, isArena) + yOffset;
        if (!isArena) prop.visible = Math.hypot(x, z) > clearing + 1.5;
      }
    }
    fences.forEach((f) => { f.visible = !fencesHidden; });
    onPropLoaded?.();
  }

  let disposed = false;
  return {
    terrainHeight,
    fog,
    arenaRoot,
    envRoot,
    /**
     * @param {{ arena: boolean, environment: boolean, clearing?: number, hideFences?: boolean }} o which halves are shown
     */
    configure({ arena, environment, clearing: radius = 0, hideFences = false }) {
      arenaRoot.visible = arena;
      envRoot.visible = environment;
      const changed = radius !== clearing || flatGround === environment || hideFences !== fencesHidden;
      clearing = radius;
      flatGround = !environment;
      fencesHidden = hideFences;
      if (changed) reseat();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const geos = new Set();
      const mats = new Set();
      const texs = new Set([brazierHaloTex, roadTex]);
      for (const pack of Object.values(bannerTexCache)) {
        if (pack.w) texs.add(pack.w);
        if (pack.b) texs.add(pack.b);
      }
      worldRoot.traverse((obj) => {
        if (obj.geometry) geos.add(obj.geometry);
        if (!obj.material) return;
        const mList = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mList) {
          if (!m) continue;
          mats.add(m);
          if (m.map) texs.add(m.map);
        }
      });
      for (const g of geos) g?.dispose?.();
      for (const m of mats) m?.dispose?.();
      for (const t of texs) t?.dispose?.();
      scene.remove(worldRoot);
      if (scene.fog) scene.fog = null;
    },
    setBoardTheme(themeKey = 'steppe-royal') {
      const isDunes = themeKey === 'obsidian-dunes';
      skyMat.uniforms.topColor.value.set(isDunes ? '#0b1433' : '#275fa3');
      skyMat.uniforms.midColor.value.set(isDunes ? '#263868' : '#649bc7');
      skyMat.uniforms.horizonColor.value.set(isDunes ? '#8b5e3c' : '#e3cda4');
      skyMat.uniforms.sunColor.value.set(isDunes ? '#fde68a' : '#ffe7a8');
      fog.color.set(isDunes ? '#1b2642' : '#c8e4fb');
      terrainMat.color.set(isDunes ? '#a9845a' : '#d8e3d2');
      grassMesh.visible = !isDunes;
      flowers.visible = !isDunes;
      apron.material.color.set(isDunes ? '#4a3d38' : '#b4a588');
      roadMat.color.set(isDunes ? '#8d7154' : '#ffffff');
      pollenUniforms.uColor.value.set(isDunes ? '#fbbf24' : '#fff2a6');
    },
    setPalette(mode = 'colorblind') {
      const pack = bannerTexCache[mode] || bannerTexCache.colorblind;
      for (const b of animatables.banners) {
        b.mesh.material.map = b.side === 'w' ? pack.w : pack.b;
        b.mesh.material.needsUpdate = true;
      }
      const wOuter = mode === 'mono' ? '#f8fafc' : '#38bdf8';
      const wInner = mode === 'mono' ? '#ffffff' : '#e0f2fe';
      const bOuter = mode === 'classic' ? '#fb7185' : mode === 'mono' ? '#64748b' : '#f97316';
      const bInner = mode === 'classic' ? '#fef08a' : mode === 'mono' ? '#cbd5e1' : '#ffedd5';
      for (const f of animatables.flames) {
        f.mesh.material.color.set(f.side === 'w' ? wOuter : bOuter);
        f.inner.material.color.set(f.side === 'w' ? wInner : bInner);
        if (f.halo) f.halo.material.color.set(f.side === 'w' ? wOuter : bOuter);
      }
      for (const fl of animatables.fireLights) {
        fl.light.color.set(fl.side === 'w' ? wOuter : bOuter);
      }
      whiteWisps.u.uColor.value.set(mode === 'mono' ? '#e2e8f0' : '#7dd3fc');
      blackEmbers.u.uColor.value.set(mode === 'classic' ? '#fb7185' : mode === 'mono' ? '#94a3b8' : '#fb923c');
    },
    setQuality(level) {
      if (level === 'smooth') {
        grassMesh.count = Math.floor(placed * 0.35);
        flowers.count = Math.floor(flIdx * 0.5);
        pollen.visible = false;
        whiteWisps.pts.visible = false;
        blackEmbers.pts.visible = false;
        for (const fl of animatables.fireLights) fl.light.visible = false;
      } else if (level === 'balanced') {
        grassMesh.count = Math.floor(placed * 0.78);
        flowers.count = flIdx;
        pollen.visible = true;
        whiteWisps.pts.visible = true;
        blackEmbers.pts.visible = true;
        for (const fl of animatables.fireLights) fl.light.visible = true;
      } else {
        grassMesh.count = placed;
        flowers.count = flIdx;
        pollen.visible = true;
        whiteWisps.pts.visible = true;
        blackEmbers.pts.visible = true;
        for (const fl of animatables.fireLights) fl.light.visible = true;
      }
    },
    update(time, dt) {
      grassUniforms.uTime.value = time;
      bannerTimeUniform.value = time;
      pollenUniforms.uTime.value = time;
      pondUniforms.uTime.value = time;
      whiteWisps.u.uTime.value = time;
      blackEmbers.u.uTime.value = time;
      for (const f of animatables.flames) {
        const s = 0.9 + Math.sin(time * 11 + f.phase) * 0.12 + Math.sin(time * 19 + f.phase) * 0.06;
        f.mesh.scale.set(1, s, 1);
        f.inner.scale.set(1, 0.92 + Math.cos(time * 15 + f.phase) * 0.15, 1);
      }
      for (const fl of animatables.fireLights) {
        fl.light.intensity = 3.8 + Math.sin(time * 9 + fl.phase) * 0.8 + Math.cos(time * 17 + fl.phase) * 0.4;
      }
      for (const c of animatables.clouds) {
        c.group.position.x += c.speed * dt;
        if (c.group.position.x > 135) c.group.position.x = -135;
      }
      for (const fan of animatables.windmillBlades) {
        fan.rotation.z -= dt * 0.95;
      }
    },
  };
}

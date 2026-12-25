import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createSoftParticleTexture } from './textures.js';
import { PIECE_LABELS } from '../chess/rules.js';
import { disposeSkeletons } from './skeletons.js';

const SOFT_SHADOW_TEX = createSoftParticleTexture();

export const PALETTE_CONFIGS = {
  colorblind: {
    label: 'Xanh – Cam (Rõ nét · Mù màu)',
    w: {
      sat: 0.20,
      tint: '#3b9eff',
      tintAmt: 0.68,
      floor: 0.16,
      add: 0.02,
      bri: 1.46,
      lift: 1.10,
      rimCol: '#e8f7ff',
      rimStr: 0.34,
      saddle: '#0284c7',
      trim: '#facc15',
      velvet: '#0369a1',
      gem: '#38bdf8',
      horseLight: '#f8fbff',
      horseMain: '#e2eefb',
      horseHair: '#eab308',
      horseMuzzle: '#cbd5e1',
      horseHooves: '#334155',
      horseEye: '#0f172a',
      badgeBg: '#f8fafc',
      badgeBorder: '#0284c7',
      badgeText: '#0c4a6e',
      magic: '#38bdf8',
    },
    b: {
      sat: 0.28,
      tint: '#3c4658',
      tintAmt: 0.56,
      floor: 0.0,
      add: 0.0,
      bri: 0.28,
      lift: 1.04,
      rimCol: '#ff961a',
      rimStr: 0.64,
      eye: '#ff9f1c',
      saddle: '#ea580c',
      trim: '#fdba74',
      velvet: '#18181b',
      gem: '#fb923c',
      horseLight: '#232630',
      horseMain: '#12141a',
      horseHair: '#f97316',
      horseMuzzle: '#2e2624',
      horseHooves: '#09090b',
      horseEye: '#ff9f1c',
      badgeBg: '#18181b',
      badgeBorder: '#f97316',
      badgeText: '#ffedd5',
      magic: '#f97316',
    },
  },
  mono: {
    label: 'Trắng – Đen (Tương phản cao)',
    w: {
      sat: 0.14,
      tint: '#f1f5f9',
      tintAmt: 0.68,
      floor: 0.18,
      add: 0.01,
      bri: 1.05,
      lift: 1.06,
      rimCol: '#e2e8f0',
      rimStr: 0.34,
      saddle: '#e2e8f0',
      trim: '#64748b',
      velvet: '#f1f5f9',
      gem: '#ffffff',
      horseLight: '#ffffff',
      horseMain: '#f1f5f9',
      horseHair: '#cbd5e1',
      horseMuzzle: '#e2e8f0',
      horseHooves: '#475569',
      horseEye: '#0f172a',
      badgeBg: '#ffffff',
      badgeBorder: '#0f172a',
      badgeText: '#0f172a',
      magic: '#f8fafc',
    },
    b: {
      sat: 0.10,
      tint: '#52525b',
      tintAmt: 0.76,
      floor: 0.0,
      add: 0.0,
      bri: 0.16,
      lift: 1.14,
      rimCol: '#e2e8f0',
      rimStr: 0.56,
      eye: '#f8fafc',
      saddle: '#18181b',
      trim: '#cbd5e1',
      velvet: '#09090b',
      gem: '#e2e8f0',
      horseLight: '#1c1f26',
      horseMain: '#0e1015',
      horseHair: '#94a3b8',
      horseMuzzle: '#27272a',
      horseHooves: '#09090b',
      horseEye: '#f8fafc',
      badgeBg: '#09090b',
      badgeBorder: '#e2e8f0',
      badgeText: '#ffffff',
      magic: '#e2e8f0',
    },
  },
  classic: {
    label: 'Cổ điển (Xanh lá – Đỏ)',
    w: {
      sat: 1.24,
      tint: '#fff6e0',
      tintAmt: 0.08,
      floor: 0.04,
      add: 0.0,
      bri: 1.14,
      lift: 1.12,
      rimCol: '#ffe9b0',
      rimStr: 0.30,
      saddle: '#2563eb',
      trim: '#fbbf24',
      velvet: '#1d4ed8',
      gem: '#38bdf8',
      horseLight: '#fdfaf3',
      horseMain: '#efe7d6',
      horseHair: '#d6a446',
      horseMuzzle: '#dfbfa8',
      horseHooves: '#5b4b38',
      horseEye: '#1b2030',
      badgeBg: '#fffdf7',
      badgeBorder: '#2563eb',
      badgeText: '#1e3a8a',
      magic: '#38f6d2',
    },
    b: {
      sat: 1.05,
      tint: '#6b4248',
      tintAmt: 0.42,
      floor: 0.0,
      add: 0.0,
      bri: 0.42,
      lift: 1.08,
      rimCol: '#ff7a6b',
      rimStr: 0.40,
      eye: '#ffaa11',
      saddle: '#9f1239',
      trim: '#f59e0b',
      velvet: '#9f1239',
      gem: '#fb7185',
      horseLight: '#3a2c36',
      horseMain: '#231b24',
      horseHair: '#9c1e2e',
      horseMuzzle: '#4a3038',
      horseHooves: '#18141a',
      horseEye: '#ffaa11',
      badgeBg: '#2b1215',
      badgeBorder: '#fb7185',
      badgeText: '#ffe4e6',
      magic: '#fb7185',
    },
  },
};

function makeFactionUniforms(cfg) {
  return {
    uSat: { value: cfg.sat },
    uTint: { value: new THREE.Color(cfg.tint) },
    uTintAmt: { value: cfg.tintAmt },
    uFloor: { value: cfg.floor },
    uAdd: { value: cfg.add },
    uBri: { value: cfg.bri },
    uLift: { value: cfg.lift },
    uRimCol: { value: new THREE.Color(cfg.rimCol) },
    uRimStr: { value: cfg.rimStr },
  };
}

const TARGET_HEIGHT = {
  p: 1.50,
  r: 1.76,
  n: 2.28,
  b: 1.74,
  q: 1.98,
  k: 2.08,
};

const KAYKIT_CHARS = [
  'Knight',
  'Barbarian',
  'Mage',
  'Rogue',
  'Rogue_Hooded',
  'Skeleton_Minion',
  'Skeleton_Warrior',
  'Skeleton_Rogue',
  'Skeleton_Mage',
];

const KAYKIT_WEAPONS = [
  'Skeleton_Blade',
  'Skeleton_Axe',
  'Skeleton_Staff',
  'Skeleton_Shield_Small_A',
  'Skeleton_Shield_Large_A',
  'Skeleton_Crossbow',
];

// Which built-in handslot children stay visible on each Adventurer character
const ADVENTURER_LOADOUT = {
  Knight_King: {
    show: ['2H_Sword', 'Badge_Shield', 'Knight_Helmet', 'Knight_Cape'],
    hide: ['1H_Sword', '1H_Sword_Offhand', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield'],
  },
  Knight_Rider: {
    show: ['1H_Sword', 'Badge_Shield', 'Knight_Helmet', 'Knight_Cape'],
    hide: ['2H_Sword', '1H_Sword_Offhand', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield'],
  },
  Barbarian: {
    show: ['2H_Axe', 'Barbarian_Round_Shield', 'Barbarian_Hat', 'Barbarian_Cape'],
    hide: ['1H_Axe', '1H_Axe_Offhand', 'Mug'],
  },
  Mage: {
    show: ['2H_Staff', 'Spellbook_open', 'Mage_Hat', 'Mage_Cape'],
    hide: ['1H_Wand', 'Spellbook'],
  },
  Rogue: {
    show: ['Knife', 'Knife_Offhand', 'Rogue_Cape'],
    hide: ['1H_Crossbow', '2H_Crossbow', 'Throwable'],
  },
  Rogue_Hooded: {
    show: ['Knife', 'Knife_Offhand', 'Rogue_Cape'],
    hide: ['1H_Crossbow', '2H_Crossbow', 'Throwable'],
  },
  Ranger: {
    show: ['2H_Crossbow', 'Rogue_Cape'],
    hide: ['1H_Crossbow', 'Knife', 'Knife_Offhand', 'Throwable'],
  },
};

/** How to load each model file. */
function assetSpec(name) {
  if (name === 'Horse_White' || name === 'Horse') return { url: `/models/cc0/${name}.glb`, opts: { isHorse: true, faction: name === 'Horse' ? 'b' : 'w' } };
  if (KAYKIT_WEAPONS.includes(name)) return { url: `/models/kaykit/${name}.gltf`, opts: { smooth: true, faction: 'b' } };
  const isSkel = name.startsWith('Skeleton_');
  return { url: `/models/kaykit/${name}.glb`, opts: { smooth: true, glowEyes: isSkel, faction: isSkel ? 'b' : 'w' } };
}

const ARMY_ASSETS = [...KAYKIT_CHARS, ...KAYKIT_WEAPONS, 'Horse_White', 'Horse'];

function findClip(clips, names) {
  if (!Array.isArray(clips) || clips.length === 0) return null;
  for (const exact of names) {
    const f = clips.find((c) => c.name.toLowerCase() === exact.toLowerCase());
    if (f) return f;
  }
  for (const kw of names) {
    const f = clips.find((c) => c.name.toLowerCase().includes(kw.toLowerCase()));
    if (f) return f;
  }
  return null;
}

/**
 * Crease-angle-preserving smooth vertex normals (dot >= 0.32 ≈ 71°):
 * Gives helmets, faces, arms, hoods, capes & horses silky-smooth organic shading
 * while keeping sword edges, crown points & belt buckles razor sharp —
 * WITHOUT altering vertex order, UVs, or skeletal skin weights!
 */
function smoothNormalsPreservingRig(geom, creaseCos = 0.32) {
  if (!geom || !geom.attributes?.position) return geom;
  geom.computeVertexNormals();
  const pos = geom.attributes.position;
  const nrm = geom.attributes.normal;
  if (!nrm) return geom;

  const count = pos.count;
  const origN = new Float32Array(nrm.array);
  const groups = new Map();
  const keyOf = (i) =>
    `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;

  for (let i = 0; i < count; i++) {
    const k = keyOf(i);
    let list = groups.get(k);
    if (!list) {
      list = [];
      groups.set(k, list);
    }
    list.push(i);
  }

  for (const list of groups.values()) {
    if (list.length <= 1) continue;
    for (let a = 0; a < list.length; a++) {
      const ia = list[a];
      const nax = origN[ia * 3];
      const nay = origN[ia * 3 + 1];
      const naz = origN[ia * 3 + 2];
      let sx = nax;
      let sy = nay;
      let sz = naz;
      for (let b = 0; b < list.length; b++) {
        if (a === b) continue;
        const ib = list[b];
        const nbx = origN[ib * 3];
        const nby = origN[ib * 3 + 1];
        const nbz = origN[ib * 3 + 2];
        if (nax * nbx + nay * nby + naz * nbz >= creaseCos) {
          sx += nbx;
          sy += nby;
          sz += nbz;
        }
      }
      const len = Math.hypot(sx, sy, sz) || 1;
      nrm.setXYZ(ia, sx / len, sy / len, sz / len);
    }
  }
  nrm.needsUpdate = true;
  return geom;
}

/**
 * Dynamic shared-uniform stylized PBR shader:
 * - Separates Anh Hùng (bright pearl/sky-blue) vs Quân Xương (deep obsidian/amber-orange)
 *   dramatically in BOTH hue AND grayscale luminance for colorblind accessibility.
 * - Switching palette updates all 32 pieces instantaneously with 0 recompilation!
 */
function injectRichStylizedShader(mat, sharedUniforms, cacheKey = 'kk') {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSat = sharedUniforms.uSat;
    shader.uniforms.uTint = sharedUniforms.uTint;
    shader.uniforms.uTintAmt = sharedUniforms.uTintAmt;
    shader.uniforms.uFloor = sharedUniforms.uFloor;
    shader.uniforms.uAdd = sharedUniforms.uAdd;
    shader.uniforms.uBri = sharedUniforms.uBri;
    shader.uniforms.uLift = sharedUniforms.uLift;
    shader.uniforms.uRimCol = sharedUniforms.uRimCol;
    shader.uniforms.uRimStr = sharedUniforms.uRimStr;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying float vHeroH;\nvarying vec3 vHeroViewNrm;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvHeroH = clamp(position.y * 0.48, 0.0, 1.0);`)
      .replace(
        '#include <defaultnormal_vertex>',
        `#include <defaultnormal_vertex>\nvHeroViewNrm = normalize(transformedNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uSat;
         uniform vec3 uTint;
         uniform float uTintAmt;
         uniform float uFloor;
         uniform float uAdd;
         uniform float uBri;
         uniform float uLift;
         uniform vec3 uRimCol;
         uniform float uRimStr;
         varying float vHeroH;
         varying vec3 vHeroViewNrm;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         // High-contrast faction tint & luminance separation (safe in grayscale & colorblindness!)
         float lumC = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
         diffuseColor.rgb = mix(vec3(lumC), diffuseColor.rgb, uSat);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(max(lumC, uFloor)) * uTint, uTintAmt);
         diffuseColor.rgb = max(diffuseColor.rgb + vec3(uAdd), vec3(0.0)) * uBri * mix(0.88, uLift, vHeroH);`
      )
      .replace(
        '#include <dithering_fragment>',
        `// Crisp faction Fresnel rim glow for instant silhouette separation
         float rimN = clamp(1.0 - max(dot(normalize(vHeroViewNrm), normalize(vViewPosition)), 0.0), 0.0, 1.0);
         float rimAmt = pow(rimN, 2.5) * uRimStr * (0.55 + 0.45 * vHeroH);
         gl_FragColor.rgb += uRimCol * rimAmt;
         #include <dithering_fragment>`
      );
  };
  mat.customProgramCacheKey = () => `steppe-rich-v2-${cacheKey}`;
}

/** Smooths every mesh in a KayKit character and binds shared dynamic faction shader uniforms. */
function polishKayKitCharacter(root, { smooth = true, glowEyes = false, faction = 'w', sharedUniforms, eyeMatList } = {}) {
  root.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = true;
    child.receiveShadow = false;
    if (smooth && child.geometry) {
      smoothNormalsPreservingRig(child.geometry, 0.30);
    }
    const nm = (child.name || '').toLowerCase();
    const polishMat = (m) => {
      const mat = m.clone();
      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.anisotropy = 2;
        mat.map.needsUpdate = true;
      }
      if (glowEyes && nm.includes('eyes')) {
        mat.color = new THREE.Color('#ffaa11');
        mat.emissive = new THREE.Color('#ff9f1c');
        mat.emissiveIntensity = 3.0;
        mat.roughness = 0.14;
        if (eyeMatList) eyeMatList.push(mat);
      } else {
        mat.roughness = faction === 'w' ? 0.58 : 0.62;
        mat.metalness = faction === 'w' ? 0.10 : 0.16;
        mat.envMapIntensity = faction === 'w' ? 0.38 : 0.28;
        injectRichStylizedShader(mat, sharedUniforms, `kk-${faction}-${nm.includes('head') ? 'h' : 'b'}`);
      }
      return mat;
    };
    if (Array.isArray(child.material)) child.material = child.material.map(polishMat);
    else if (child.material) child.material = polishMat(child.material);
  });
}

/** Applies sleek smooth painterly styling to Quaternius horses and registers mats for instant palette updates. */
function polishHorseTemplate(root, color, horseRefs, paletteCfg) {
  const isWhite = color === 'w';
  const fCfg = paletteCfg[color];
  root.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = true;
    child.receiveShadow = false;
    if (child.geometry) {
      smoothNormalsPreservingRig(child.geometry, 0.26);
    }
    const style = (orig) => {
      const m = orig.clone();
      const n = (m.name || '').toLowerCase();
      m.roughness = 0.48;
      m.metalness = 0.08;
      m.envMapIntensity = isWhite ? 0.65 : 0.45;
      if (n.includes('main_light')) {
        m.color.set(fCfg.horseLight);
        horseRefs[color].light.push(m);
      } else if (n.includes('main')) {
        m.color.set(fCfg.horseMain);
        horseRefs[color].main.push(m);
      } else if (n.includes('hair')) {
        m.color.set(fCfg.horseHair);
        horseRefs[color].hair.push(m);
      } else if (n.includes('muzzle')) {
        m.color.set(fCfg.horseMuzzle);
        horseRefs[color].muzzle.push(m);
      } else if (n.includes('hooves')) {
        m.color.set(fCfg.horseHooves);
        horseRefs[color].hooves.push(m);
      } else if (n.includes('eye_black')) {
        m.roughness = 0.14;
        m.color.set(fCfg.horseEye);
        if (!isWhite) {
          m.emissive = new THREE.Color(fCfg.horseEye);
          m.emissiveIntensity = 2.6;
        }
        horseRefs[color].eye.push(m);
      }
      return m;
    };
    if (Array.isArray(child.material)) child.material = child.material.map(style);
    else if (child.material) child.material = style(child.material);
  });
}

/** Smooth curved royal saddle blanket draped over the horse's spine (tracks live palette!). */
function createRoyalSaddleBlanket(color, paletteCfg, matRefs) {
  const isWhite = color === 'w';
  const fCfg = paletteCfg[color];
  const g = new THREE.Group();
  const clothMat = new THREE.MeshStandardMaterial({
    color: fCfg.saddle,
    roughness: 0.56,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: fCfg.trim,
    metalness: 0.72,
    roughness: 0.28,
  });
  if (matRefs) {
    matRefs[color].saddle.push(clothMat);
    matRefs[color].trim.push(trimMat);
  }

  // Curved cylindrical saddle arch wraps smoothly over horse ribs (no boxy edges!)
  const arch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.84, 0.84, 1.85, 16, 1, true, Math.PI * 0.18, Math.PI * 0.64),
    clothMat
  );
  arch.rotation.z = Math.PI / 2;
  arch.rotation.y = Math.PI / 2;
  arch.material.side = THREE.DoubleSide;
  arch.position.set(0, -0.32, -0.04);
  arch.scale.set(0.95, 1.0, 1.08);
  arch.castShadow = true;
  g.add(arch);

  const trim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.86, 0.86, 0.16, 16, 1, true, Math.PI * 0.18, Math.PI * 0.64),
    trimMat
  );
  trim.rotation.z = Math.PI / 2;
  trim.rotation.y = Math.PI / 2;
  trim.material.side = THREE.DoubleSide;
  trim.position.set(0, -0.32, 0.86);
  trim.scale.set(0.95, 1.0, 1.08);
  g.add(trim);

  const trimBack = trim.clone();
  trimBack.position.z = -0.94;
  g.add(trimBack);

  // Subtle gold seat trim cushion
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 1.25), new THREE.MeshStandardMaterial({
    color: isWhite ? '#6b4226' : '#321c1d',
    roughness: 0.72,
  }));
  seat.position.set(0, 0.56, -0.05);
  g.add(seat);

  return g;
}

function applyLoadout(charScene, loadoutKey) {
  const cfg = ADVENTURER_LOADOUT[loadoutKey];
  if (!cfg) return;
  charScene.traverse((o) => {
    if (cfg.hide.includes(o.name)) o.visible = false;
    else if (cfg.show.includes(o.name)) o.visible = true;
  });
}

function addBoneCrown(model, color, yOff = 1.04, scale = 1.0, paletteCfg = PALETTE_CONFIGS.colorblind, matRefs = null) {
  const head = model.getObjectByName('head');
  if (!head) return;
  const g = new THREE.Group();
  const isWhite = color === 'w';
  const fCfg = paletteCfg[color];
  const gold = new THREE.MeshStandardMaterial({
    color: isWhite ? '#ffd24c' : fCfg.trim,
    metalness: 0.82,
    roughness: 0.22,
    emissive: isWhite ? '#805300' : '#502000',
    emissiveIntensity: 0.26,
  });
  const velvet = new THREE.MeshStandardMaterial({
    color: fCfg.velvet,
    roughness: 0.72,
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: fCfg.gem,
    emissive: fCfg.gem,
    emissiveIntensity: 1.8,
    roughness: 0.12,
  });
  if (matRefs) {
    matRefs[color].velvet.push(velvet);
    matRefs[color].gem.push(gemMat);
  }

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.14, 12), velvet);
  g.add(cap);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.25, 0.15, 14, 1, true), gold);
  band.material.side = THREE.DoubleSide;
  g.add(band);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.068, i === 0 ? 0.26 : 0.17, 6), gold);
    tip.position.set(Math.sin(a) * 0.25, 0.15, Math.cos(a) * 0.25);
    g.add(tip);
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), gold);
    pearl.position.set(Math.sin(a) * 0.25, i === 0 ? 0.29 : 0.24, Math.cos(a) * 0.25);
    g.add(pearl);
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 1), gemMat);
  gem.position.set(0, 0.03, 0.29);
  g.add(gem);
  g.position.set(0, yOff, 0);
  g.scale.setScalar(scale);
  head.add(g);
}

/** Sleek tall 5-point royal Queen Tiara (distinct ♕ silhouette, completely different from King's dome crown!). */
function addQueenTiara(model, color, yOff = 0.96, scale = 1.0, paletteCfg = PALETTE_CONFIGS.colorblind, matRefs = null) {
  const head = model.getObjectByName('head');
  if (!head) return;
  const g = new THREE.Group();
  const isWhite = color === 'w';
  const fCfg = paletteCfg[color];
  const gold = new THREE.MeshStandardMaterial({
    color: isWhite ? '#facc15' : fCfg.trim,
    metalness: 0.85,
    roughness: 0.2,
    emissive: isWhite ? '#926000' : '#5e2300',
    emissiveIntensity: 0.30,
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: fCfg.gem,
    emissive: fCfg.gem,
    emissiveIntensity: 2.0,
    roughness: 0.1,
  });
  if (matRefs) {
    matRefs[color].gem.push(gemMat);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.042, 8, 24), gold);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  // 5 flared tall star-points with glowing pearl/crystal orbs (classic Queen ♕!)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const isFront = i === 0;
    const spikeH = isFront ? 0.48 : i === 1 || i === 4 ? 0.38 : 0.30;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(isFront ? 0.085 : 0.068, spikeH, 6), gold);
    spike.position.set(Math.sin(a) * 0.30, spikeH * 0.5, Math.cos(a) * 0.30);
    spike.rotation.z = -Math.sin(a) * 0.28;
    spike.rotation.x = Math.cos(a) * 0.28;
    g.add(spike);

    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(isFront ? 0.092 : 0.064, 1),
      isFront || i === 1 || i === 4 ? gemMat : gold
    );
    orb.position.set(Math.sin(a) * 0.37, spikeH + 0.04, Math.cos(a) * 0.37);
    g.add(orb);
  }

  g.position.set(0, yOff, 0);
  g.scale.setScalar(scale);
  head.add(g);
}

/** Graceful floating Queen Royal Halo centered cleanly behind her head (zero clipping, distinct from King's crown!). */
function addQueenRoyalHalo(facing, model, color, targetH, paletteCfg = PALETTE_CONFIGS.colorblind, matRefs = null) {
  const fCfg = paletteCfg[color];
  facing.updateMatrixWorld(true);
  const headObj = model.getObjectByName('head');
  const headLocal = new THREE.Vector3(0, targetH * 0.68, 0);
  if (headObj) {
    headObj.getWorldPosition(headLocal);
    facing.worldToLocal(headLocal);
  }

  const haloWrap = new THREE.Group();
  // Centered on her exact spine X, slightly above eye-line, pushed cleanly behind her skull & cape (+Z in facing space!)
  const baseY = headLocal.y + 0.08;
  haloWrap.position.set(headLocal.x, baseY, headLocal.z + 0.54);
  haloWrap.userData.baseY = baseY;

  const ringMat = new THREE.MeshStandardMaterial({
    color: fCfg.gem,
    emissive: fCfg.gem,
    emissiveIntensity: 1.25,
    metalness: 0.72,
    roughness: 0.2,
    transparent: true,
    opacity: 0.88,
  });
  const outerMat = new THREE.MeshStandardMaterial({
    color: color === 'w' ? '#facc15' : fCfg.trim,
    metalness: 0.85,
    roughness: 0.22,
    emissive: color === 'w' ? '#7a5200' : '#4a1b00',
    emissiveIntensity: 0.30,
  });
  if (matRefs) {
    matRefs[color].gem.push(ringMat);
    matRefs[color].trim.push(outerMat);
  }

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.028, 8, 36), outerMat);
  haloWrap.add(ring);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.015, 6, 32), ringMat);
  haloWrap.add(innerRing);

  // 4 clean tiny star points around the outer rim (never crosses inside her hair/head!)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 0), i % 2 === 0 ? ringMat : outerMat);
    star.position.set(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0);
    haloWrap.add(star);
  }

  facing.add(haloWrap);
  return haloWrap;
}

/** Attaches a smooth colorful KayKit Skeleton weapon/shield into its exact built-in socket! */
function mountKayKitSocketProp(model, slotName, propScene, { pos = [0, 0, 0], euler = [0, 0, 0], scale = 1.0 } = {}) {
  const slot = model.getObjectByName(slotName);
  if (!slot || !propScene) return;
  const clone = propScene.clone(true);
  clone.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = false;
    }
  });
  clone.position.set(pos[0], pos[1], pos[2]);
  clone.rotation.set(euler[0], euler[1], euler[2]);
  clone.scale.setScalar(scale);
  slot.add(clone);
}

/** High-contrast shape + luminance + colorblind-safe chess badge sprite (● White/Blue vs ◆ Dark/Orange). */
function createBadgeTexture(type, color, paletteId = 'colorblind') {
  const pal = (PALETTE_CONFIGS[paletteId] || PALETTE_CONFIGS.colorblind)[color];
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;

  if (color === 'w') {
    // Round bright disc for Anh Hùng (Trắng)
    ctx.beginPath();
    ctx.arc(64, 64, 48, 0, Math.PI * 2);
    ctx.fillStyle = pal.badgeBg;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = pal.badgeBorder;
    ctx.stroke();
  } else {
    // Bold diamond/square shield for Quân Xương (Đen) — distinct SHAPE for colorblind users!
    ctx.beginPath();
    ctx.moveTo(64, 10);
    ctx.lineTo(118, 64);
    ctx.lineTo(64, 118);
    ctx.lineTo(10, 64);
    ctx.closePath();
    ctx.fillStyle = pal.badgeBg;
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = pal.badgeBorder;
    ctx.stroke();
  }
  ctx.restore();

  const label = PIECE_LABELS[type];
  ctx.fillStyle = pal.badgeText;
  ctx.font = 'bold 58px "Segoe UI Symbol", "Apple Symbols", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(color === 'w' ? label.symbolW : label.symbolB, 64, 68);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class GlbPieceManager {
  constructor() {
    this.loader = new GLTFLoader();
    this.cache = new Map();
    this.pending = new Map(); // file name -> promise while downloading
    this.mixers = new Set();
    this.mixerPhase = new Map(); // mixer -> 0 | 1 | 2 (3-way staggered idle skinning!)
    this.priorityMixers = new Set(); // animating/dueling pieces always update at full 60Hz!
    this.accum = [0, 0, 0];
    this.frameSlot = 0;
    this.nextGroup = 0;

    this.palette = 'colorblind';
    this.factionUniforms = {
      w: makeFactionUniforms(PALETTE_CONFIGS.colorblind.w),
      b: makeFactionUniforms(PALETTE_CONFIGS.colorblind.b),
    };
    this.eyeMats = [];
    this.horseMats = {
      w: { light: [], main: [], hair: [], muzzle: [], hooves: [], eye: [] },
      b: { light: [], main: [], hair: [], muzzle: [], hooves: [], eye: [] },
    };
    this.accentMats = {
      w: { saddle: [], trim: [], velvet: [], gem: [] },
      b: { saddle: [], trim: [], velvet: [], gem: [] },
    };
    this.badgeTexCache = new Map();
  }

  getBadgeTexture(type, color) {
    const k = `${this.palette}_${color}_${type}`;
    let t = this.badgeTexCache.get(k);
    if (!t) {
      t = createBadgeTexture(type, color, this.palette);
      this.badgeTexCache.set(k, t);
    }
    return t;
  }

  setPalette(paletteId = 'colorblind', pieceMeshes = null) {
    const cfg = PALETTE_CONFIGS[paletteId] || PALETTE_CONFIGS.colorblind;
    this.palette = PALETTE_CONFIGS[paletteId] ? paletteId : 'colorblind';
    for (const side of ['w', 'b']) {
      const f = cfg[side];
      const u = this.factionUniforms[side];
      u.uSat.value = f.sat;
      u.uTint.value.set(f.tint);
      u.uTintAmt.value = f.tintAmt;
      u.uFloor.value = f.floor;
      u.uAdd.value = f.add;
      u.uBri.value = f.bri;
      u.uLift.value = f.lift;
      u.uRimCol.value.set(f.rimCol);
      u.uRimStr.value = f.rimStr;

      const hm = this.horseMats[side];
      hm.light.forEach((m) => m.color.set(f.horseLight));
      hm.main.forEach((m) => m.color.set(f.horseMain));
      hm.hair.forEach((m) => m.color.set(f.horseHair));
      hm.muzzle.forEach((m) => m.color.set(f.horseMuzzle));
      hm.hooves.forEach((m) => m.color.set(f.horseHooves));
      hm.eye.forEach((m) => {
        m.color.set(f.horseEye);
        if (side === 'b' && m.emissive) m.emissive.set(f.horseEye);
      });

      const am = this.accentMats[side];
      am.saddle.forEach((m) => m.color.set(f.saddle));
      am.trim.forEach((m) => m.color.set(f.trim));
      am.velvet.forEach((m) => m.color.set(f.velvet));
      am.gem.forEach((m) => {
        m.color.set(f.gem);
        m.emissive.set(f.gem);
      });
    }
    for (const em of this.eyeMats) {
      em.color.set(cfg.b.eye);
      em.emissive.set(cfg.b.eye);
    }
    if (pieceMeshes) {
      for (const mesh of pieceMeshes.values()) {
        if (mesh.userData?.palette && !mesh.userData.isSculpted) mesh.userData.palette.magic = cfg[mesh.userData.color].magic;
        if (mesh.userData?.badge) {
          mesh.userData.badge.material.map = this.getBadgeTexture(mesh.userData.type, mesh.userData.color);
          mesh.userData.badge.material.needsUpdate = true;
        }
      }
    }
  }

  /** Loads one model file once; a failed download is forgotten so it can be retried. */
  loadAsset(name) {
    if (this.cache.has(name)) return Promise.resolve(this.cache.get(name));
    if (!this.pending.has(name)) this.pending.set(name, this.fetchAsset(name).finally(() => this.pending.delete(name)));
    return this.pending.get(name);
  }

  async fetchAsset(name) {
    const { url, opts } = assetSpec(name);
    const gltf = await this.loader.loadAsync(url);
    if (opts.isHorse) {
      polishHorseTemplate(gltf.scene, opts.faction, this.horseMats, PALETTE_CONFIGS[this.palette]);
    } else {
      polishKayKitCharacter(gltf.scene, {
        smooth: opts.smooth,
        glowEyes: opts.glowEyes,
        faction: opts.faction,
        sharedUniforms: this.factionUniforms[opts.faction],
        eyeMatList: opts.glowEyes ? this.eyeMats : null,
      });
    }
    const entry = { scene: gltf.scene, clips: gltf.animations || [] };
    this.cache.set(name, entry);
    return entry;
  }

  /**
   * @param {string[]} names model file names @param {(ratio: number) => void} [onProgress]
   * @returns {Promise<string[]>} the names that could not be loaded
   */
  async loadAssets(names, onProgress = () => {}) {
    let done = 0;
    const results = await Promise.allSettled(names.map((n) => this.loadAsset(n).finally(() => onProgress(++done / names.length))));
    return names.filter((n, i) => {
      if (results[i].status === 'rejected') console.warn(`[Model] ${n} failed to load`, results[i].reason);
      return results[i].status === 'rejected';
    });
  }

  /** Everything the animated Medieval Kingdom armies need. */
  preloadAll(onProgress) {
    return this.loadAssets(ARMY_ASSETS, onProgress);
  }

  get armyReady() {
    return ARMY_ASSETS.every((n) => this.cache.has(n));
  }

  getLoadedSummary() {
    const out = [];
    for (const [name, entry] of this.cache.entries()) {
      if (entry) out.push(name);
    }
    return out;
  }

  wireCharacterMixer(model, clips, { idleNames, moveNames, attackNames, deathNames }) {
    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    const idleClip = findClip(clips, idleNames);
    const moveClip = findClip(clips, moveNames);
    const attackClip = findClip(clips, attackNames);
    const deathClip = findClip(clips, deathNames);
    const cheerClip = findClip(clips, ['Cheer', 'Taunt', 'Taunt_Longer', 'Spellcast_Raise', 'Use_Item', '1H_Melee_Attack_Jump_Chop', '2H_Melee_Attack_Chop']);
    if (idleClip) actions.idle = mixer.clipAction(idleClip);
    if (moveClip) actions.move = mixer.clipAction(moveClip);
    if (attackClip) {
      actions.attack = mixer.clipAction(attackClip);
      actions.attack.setLoop(THREE.LoopOnce, 1);
      actions.attack.clampWhenFinished = true;
    }
    if (cheerClip) {
      actions.cheer = mixer.clipAction(cheerClip);
      actions.cheer.setLoop(THREE.LoopOnce, 1);
      actions.cheer.clampWhenFinished = true;
    }
    if (deathClip) {
      actions.death = mixer.clipAction(deathClip);
      actions.death.setLoop(THREE.LoopOnce, 1);
      actions.death.clampWhenFinished = true;
    }
    if (actions.idle) actions.idle.play();
    this.mixers.add(mixer);
    this.mixerPhase.set(mixer, this.nextGroup++ % 3);
    return { mixer, actions };
  }

  buildSkeletonWarrior(assetName, opts = {}) {
    const entry = this.cache.get(assetName);
    if (!entry) return null;
    const model = cloneSkinned(entry.scene);

    if (opts.rightWeapon) {
      const slot = model.getObjectByName('handslotr') ? 'handslotr' : 'handslot.r';
      mountKayKitSocketProp(model, slot, this.cache.get(opts.rightWeapon)?.scene, opts.rightOpts || {});
    }
    if (opts.leftWeapon) {
      const slot = model.getObjectByName('handslotl') ? 'handslotl' : 'handslot.l';
      mountKayKitSocketProp(model, slot, this.cache.get(opts.leftWeapon)?.scene, opts.leftOpts || {});
    }
    if (opts.crown) addBoneCrown(model, 'b', 1.15, 1.05, PALETTE_CONFIGS[this.palette], this.accentMats);
    if (opts.queenTiara) addQueenTiara(model, 'b', 1.08, 1.08, PALETTE_CONFIGS[this.palette], this.accentMats);

    const { mixer, actions } = this.wireCharacterMixer(model, entry.clips, {
      idleNames: opts.idleNames || ['Idle_Combat', 'Idle'],
      moveNames: opts.moveNames || ['Running_A', 'Walking_A'],
      attackNames: opts.attackNames || ['1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Chop'],
      deathNames: opts.deathNames || ['Death_A', 'Death_B'],
    });
    return { model, mixer, actions };
  }

  buildAdventurer(assetName, loadoutKey, opts = {}) {
    const entry = this.cache.get(assetName);
    if (!entry) return null;
    const model = cloneSkinned(entry.scene);
    applyLoadout(model, loadoutKey);
    if (opts.crown) addBoneCrown(model, 'w', assetName === 'Knight' ? 1.06 : 0.90, assetName === 'Knight' ? 1.05 : 0.88, PALETTE_CONFIGS[this.palette], this.accentMats);
    if (opts.queenTiara) addQueenTiara(model, 'w', 0.94, 1.10, PALETTE_CONFIGS[this.palette], this.accentMats);

    const { mixer, actions } = this.wireCharacterMixer(model, entry.clips, {
      idleNames: opts.idleNames || ['Idle'],
      moveNames: opts.moveNames || ['Running_A', 'Walking_A'],
      attackNames: opts.attackNames || ['1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Chop'],
      deathNames: opts.deathNames || ['Death_A', 'Death_B'],
    });
    return { model, mixer, actions };
  }

  instantiate(type, color) {
    if (!this.cache.get('Knight')) return null;

    const root = new THREE.Group();
    const facing = new THREE.Group();
    facing.rotation.y = color === 'w' ? 0 : Math.PI;
    root.add(facing);

    // Dual-layer grounded AO contact shadow (tight dark core + soft outer halo — NO round pedestals!)
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(type === 'n' ? 1.32 : 1.10, type === 'n' ? 1.82 : 1.06),
      new THREE.MeshBasicMaterial({
        map: SOFT_SHADOW_TEX,
        color: '#0a1622',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.008;
    const coreShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(type === 'n' ? 0.86 : 0.68, type === 'n' ? 1.24 : 0.64),
      new THREE.MeshBasicMaterial({
        map: SOFT_SHADOW_TEX,
        color: '#060c14',
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    coreShadow.rotation.x = -Math.PI / 2;
    coreShadow.position.y = 0.010;
    facing.add(shadow, coreShadow);

    let model = null;
    let mixer = null;
    let actions = {};
    let extraMixers = [];

    if (type === 'n') {
      // KNIGHT: Smooth colorful Warhorse + royal curved saddle blanket + full animated KayKit rider!
      const horseAsset = color === 'w' ? 'Horse_White' : 'Horse';
      const horseEntry = this.cache.get(horseAsset) || this.cache.get('Horse_White');
      model = cloneSkinned(horseEntry.scene);

      const saddleBone = model.getObjectByName('Torso2') || model.getObjectByName('Torso');
      if (saddleBone) {
        model.updateMatrixWorld(true);
        const ws = new THREE.Vector3();
        saddleBone.getWorldScale(ws);
        const inv = 1 / Math.max(ws.x, 1e-4);
        const wq = new THREE.Quaternion();
        saddleBone.getWorldQuaternion(wq);
        const invQ = wq.clone().invert();

        // Smooth curved royal saddle blanket hugging horse ribs
        const blanketWrap = new THREE.Group();
        blanketWrap.scale.setScalar(inv);
        blanketWrap.quaternion.copy(invQ);
        blanketWrap.position.copy(new THREE.Vector3(0, -0.04, -0.02).applyQuaternion(invQ).multiplyScalar(inv));
        blanketWrap.add(createRoyalSaddleBlanket(color, PALETTE_CONFIGS[this.palette], this.accentMats));
        saddleBone.add(blanketWrap);

        const riderRes =
          color === 'w'
            ? this.buildAdventurer('Knight', 'Knight_Rider', {
                idleNames: ['Cheer', 'Idle'],
                moveNames: ['Idle'],
                attackNames: ['1H_Melee_Attack_Slice_Horizontal'],
              })
            : this.buildSkeletonWarrior('Skeleton_Warrior', {
                rightWeapon: 'Skeleton_Blade',
                leftWeapon: 'Skeleton_Shield_Small_A',
                idleNames: ['Idle_Combat', 'Idle'],
              });

        if (riderRes) {
          const wrap = new THREE.Group();
          wrap.scale.setScalar(1.42 * inv);
          wrap.quaternion.copy(invQ);
          wrap.position.copy(new THREE.Vector3(0, -0.18, -0.06).applyQuaternion(invQ).multiplyScalar(inv));
          wrap.add(riderRes.model);
          saddleBone.add(wrap);
          extraMixers.push(riderRes.mixer);
        }
      }

      const m = this.wireCharacterMixer(model, horseEntry.clips, {
        idleNames: ['Idle', 'Idle_2'],
        moveNames: ['Gallop', 'Walk'],
        attackNames: ['Attack_Headbutt', 'Attack_Kick', 'Gallop_Jump'],
        deathNames: ['Death'],
      });
      mixer = m.mixer;
      actions = m.actions;
    } else if (color === 'w') {
      let res = null;
      if (type === 'p') {
        res = this.buildAdventurer('Rogue_Hooded', 'Rogue_Hooded', {
          idleNames: ['Idle'],
          moveNames: ['Running_A', 'Walking_A'],
          attackNames: ['1H_Melee_Attack_Stab', 'Dualwield_Melee_Attack_Slice'],
        });
      } else if (type === 'r') {
        res = this.buildAdventurer('Barbarian', 'Barbarian', {
          idleNames: ['2H_Melee_Idle', 'Idle'],
          moveNames: ['Walking_A', 'Running_A'],
          attackNames: ['2H_Melee_Attack_Spin', '2H_Melee_Attack_Chop'],
        });
      } else if (type === 'b') {
        res = this.buildAdventurer('Mage', 'Mage', {
          idleNames: ['Idle'],
          moveNames: ['Walking_A', 'Running_A'],
          attackNames: ['Spellcast_Shoot', 'Spellcast_Raise'],
        });
      } else if (type === 'q') {
        res = this.buildAdventurer('Rogue', 'Rogue', {
          idleNames: ['Idle'],
          moveNames: ['Running_B', 'Walking_A'],
          attackNames: ['Dualwield_Melee_Attack_Slice', 'Dualwield_Melee_Attack_Chop'],
        });
      } else if (type === 'k') {
        res = this.buildAdventurer('Knight', 'Knight_King', {
          crown: true,
          idleNames: ['Idle'],
          moveNames: ['Walking_B', 'Walking_A'],
          attackNames: ['2H_Melee_Attack_Chop', '2H_Melee_Attack_Slice'],
          deathNames: ['Death_B', 'Death_A'],
        });
      }
      if (res) {
        model = res.model;
        mixer = res.mixer;
        actions = res.actions;
      }
    } else {
      let res = null;
      if (type === 'p') {
        res = this.buildSkeletonWarrior('Skeleton_Minion', {
          rightWeapon: 'Skeleton_Blade',
          leftWeapon: 'Skeleton_Shield_Small_A',
          idleNames: ['Idle_Combat', 'Idle'],
          moveNames: ['Running_A', 'Walking_D_Skeletons'],
          attackNames: ['1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Stab'],
        });
      } else if (type === 'r') {
        res = this.buildSkeletonWarrior('Skeleton_Warrior', {
          rightWeapon: 'Skeleton_Axe',
          leftWeapon: 'Skeleton_Shield_Large_A',
          idleNames: ['Idle_Combat', 'Idle'],
          moveNames: ['Walking_A', 'Running_A'],
          attackNames: ['2H_Melee_Attack_Spin', '1H_Melee_Attack_Jump_Chop'],
        });
      } else if (type === 'b') {
        res = this.buildSkeletonWarrior('Skeleton_Mage', {
          rightWeapon: 'Skeleton_Staff',
          idleNames: ['Idle'],
          moveNames: ['Walking_A', 'Running_A'],
          attackNames: ['Spellcast_Shoot', 'Spellcast_Summon'],
        });
      } else if (type === 'q') {
        res = this.buildSkeletonWarrior('Skeleton_Rogue', {
          rightWeapon: 'Skeleton_Blade',
          leftWeapon: 'Skeleton_Blade',
          idleNames: ['Idle_Combat', 'Idle'],
          moveNames: ['Running_B', 'Walking_A'],
          attackNames: ['Dualwield_Melee_Attack_Slice', '1H_Melee_Attack_Slice_Horizontal'],
        });
      } else if (type === 'k') {
        res = this.buildSkeletonWarrior('Skeleton_Warrior', {
          crown: true,
          rightWeapon: 'Skeleton_Axe',
          leftWeapon: 'Skeleton_Shield_Large_A',
          idleNames: ['Idle_Combat', 'Idle'],
          moveNames: ['Walking_B', 'Walking_D_Skeletons'],
          attackNames: ['2H_Melee_Attack_Chop', '1H_Melee_Attack_Jump_Chop'],
          deathNames: ['Death_B', 'Death_C_Skeletons'],
        });
      }
      if (res) {
        model = res.model;
        mixer = res.mixer;
        actions = res.actions;
      }
    }

    if (!model) return null;

    // Face forward cleanly (White marches toward -Z, Black toward +Z)
    model.rotation.y = Math.PI;

    // Compute bounding box using ONLY visible meshes (prevents hidden crossbows/weapons shifting models off-center!)
    const computeVisibleBox = (obj) => {
      obj.updateMatrixWorld(true);
      const out = new THREE.Box3();
      const tmp = new THREE.Box3();
      obj.traverse((c) => {
        if (!c.isMesh || !c.geometry) return;
        let cur = c;
        while (cur) {
          if (cur.visible === false) return;
          cur = cur.parent;
        }
        tmp.setFromObject(c);
        if (!tmp.isEmpty()) out.union(tmp);
      });
      if (out.isEmpty()) out.setFromObject(obj);
      return out;
    };

    const box = computeVisibleBox(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const targetH = TARGET_HEIGHT[type] || 1.72;
    const scale = size.y > 0.001 ? targetH / size.y : 1;
    model.scale.setScalar(scale);

    const scaledBox = computeVisibleBox(model);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaledBox.min.y;

    facing.add(model);

    // Floating rotating royal halo centered behind BOTH Queens (no crown — crown stays exclusive to Kings!)
    const queenHalo = type === 'q' ? addQueenRoyalHalo(facing, model, color, targetH, PALETTE_CONFIGS[this.palette], this.accentMats) : null;

    // Optional high-contrast shape-coded badge sprite (● White/Blue vs ◆ Dark/Orange)
    const badgeMat = new THREE.SpriteMaterial({
      map: this.getBadgeTexture(type, color),
      transparent: true,
      depthTest: false,
    });
    const badge = new THREE.Sprite(badgeMat);
    badge.position.set(0, targetH + 0.44, 0);
    badge.scale.set(0.60, 0.60, 1);
    badge.renderOrder = 20;
    badge.visible = false;
    root.add(badge);

    root.userData = {
      type,
      color,
      isGlb: true,
      hasRiggedClips: true,
      facing,
      model,
      badge,
      queenHalo,
      mixer,
      extraMixers,
      actions,
      activeAction: actions.idle || null,
      heroRig: null,
      rig: null,
      palette: {
        magic: (PALETTE_CONFIGS[this.palette] || PALETTE_CONFIGS.colorblind)[color].magic,
      },
      phase: Math.random() * Math.PI * 2,
      baseY: 0,
      baseModelScale: scale,
    };

    return root;
  }

  playAction(piece, stateName, fade = 0.2) {
    if (!piece?.userData?.isGlb || !piece.userData.hasRiggedClips) return;
    const { actions, activeAction, mixer } = piece.userData;
    if (mixer) {
      if (stateName === 'idle') this.priorityMixers.delete(mixer);
      else this.priorityMixers.add(mixer);
    }
    const next = actions?.[stateName] || actions?.idle;
    if (!next || next === activeAction) return;
    next.reset();
    next.fadeIn(fade);
    next.play();
    if (activeAction) activeAction.fadeOut(fade);
    piece.userData.activeAction = next;
  }

  disposePiece(piece) {
    if (!piece) return;
    disposeSkeletons(piece);
    const color = piece.userData?.color;
    const accentGroup = color && this.accentMats[color];
    const ownedAccentSet = new Set();
    if (accentGroup) {
      piece.traverse?.((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const mList = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mList) {
          for (const bucket of ['saddle', 'trim', 'velvet', 'gem']) {
            const arr = accentGroup[bucket];
            const idx = arr.indexOf(m);
            if (idx !== -1) {
              arr.splice(idx, 1);
              ownedAccentSet.add(m);
            }
          }
        }
      });
    }
    for (const m of ownedAccentSet) m.dispose?.();
    if (piece.userData?.badge?.material) {
      piece.userData.badge.material.dispose();
    }
    if (piece.userData?.facing) {
      for (const child of piece.userData.facing.children) {
        if (child.isMesh && child.material?.map === SOFT_SHADOW_TEX) {
          child.geometry?.dispose();
          child.material?.dispose();
        }
      }
    }
    if (piece?.userData?.mixer) {
      piece.userData.mixer.stopAllAction();
      this.mixers.delete(piece.userData.mixer);
      this.mixerPhase.delete(piece.userData.mixer);
      this.priorityMixers.delete(piece.userData.mixer);
    }
    if (Array.isArray(piece?.userData?.extraMixers)) {
      for (const m of piece.userData.extraMixers) {
        m.stopAllAction();
        this.mixers.delete(m);
        this.mixerPhase.delete(m);
        this.priorityMixers.delete(m);
      }
    }
  }

  /**
   * 3-way staggered CPU skinning update:
   * - Active/combat/moving pieces always tick at full 60Hz
   * - Standing idle pieces cycle across 3 buckets (~20Hz each — cuts idle bone math by 67%!)
   */
  update(dt, throttle = true) {
    if (!throttle) {
      for (const m of this.mixers) m.update(dt);
      return;
    }
    this.frameSlot = (this.frameSlot + 1) % 3;
    this.accum[0] += dt;
    this.accum[1] += dt;
    this.accum[2] += dt;
    const runGroup = this.frameSlot;
    const grpDt = this.accum[runGroup];
    this.accum[runGroup] = 0;

    for (const m of this.mixers) {
      if (this.priorityMixers.has(m)) {
        m.update(dt);
      } else if (this.mixerPhase.get(m) === runGroup) {
        m.update(grpDt);
      }
    }
  }
}

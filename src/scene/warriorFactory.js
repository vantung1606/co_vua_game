import * as THREE from 'three';
import { PIECE_LABELS } from '../chess/rules.js';
import {
  createChineseShieldTexture,
  createLamellarArmorTexture,
  createSilkBrocadeTexture,
  createSoftParticleTexture,
} from './textures.js';

const SOFT_SHADOW_TEX = createSoftParticleTexture();
const LAMELLAR_W = createLamellarArmorTexture('w');
const LAMELLAR_B = createLamellarArmorTexture('b');
const SILK_W = createSilkBrocadeTexture('w');
const SILK_B = createSilkBrocadeTexture('b');
const SHIELD_W = createChineseShieldTexture('w');
const SHIELD_B = createChineseShieldTexture('b');

function createPalette(color) {
  if (color === 'w') {
    return {
      skin: '#dfae8c',
      hair: '#1f1814',
      armorMap: LAMELLAR_W,
      silkMap: SILK_W,
      shieldMap: SHIELD_W,
      steel: '#dfd9cb',
      steelDark: '#8b8372',
      trim: '#d6a938',        // Imperial Han gold
      cloth: '#1c4d85',       // Royal sky-indigo silk
      tassel: '#e63946',      // classic crimson spear tassel!
      leather: '#4d3320',
      weapon: '#e9eff5',
      magic: '#5eead4',       // jade spirit glow
      horse: '#ede5d2',       // noble white/cream stallion
      horseMane: '#cfc4ad',
    };
  }
  return {
    skin: '#d4a17e',
    hair: '#141214',
    armorMap: LAMELLAR_B,
    silkMap: SILK_B,
    shieldMap: SHIELD_B,
    steel: '#323740',
    steelDark: '#1a1d22',
    trim: '#c96f32',        // antique bronze
    cloth: '#6c141a',       // Imperial crimson-black silk
    tassel: '#f59e0b',      // fiery gold spear tassel
    leather: '#241914',
    weapon: '#cbd5e1',
    magic: '#fb7185',       // molten ember crimson glow
    horse: '#222024',       // sleek obsidian warhorse
    horseMane: '#121114',
  };
}

function makeMats(pal) {
  return {
    skin: new THREE.MeshStandardMaterial({ color: pal.skin, roughness: 0.62, metalness: 0.02 }),
    hair: new THREE.MeshStandardMaterial({ color: pal.hair, roughness: 0.86 }),
    lamellar: new THREE.MeshStandardMaterial({ map: pal.armorMap, roughness: 0.42, metalness: 0.62, side: THREE.DoubleSide }),
    silk: new THREE.MeshStandardMaterial({ map: pal.silkMap, roughness: 0.72, metalness: 0.08, side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ color: pal.steel, roughness: 0.34, metalness: 0.74, side: THREE.DoubleSide }),
    steelDark: new THREE.MeshStandardMaterial({ color: pal.steelDark, roughness: 0.46, metalness: 0.66 }),
    trim: new THREE.MeshStandardMaterial({ color: pal.trim, roughness: 0.28, metalness: 0.86 }),
    cloth: new THREE.MeshStandardMaterial({ color: pal.cloth, roughness: 0.78, metalness: 0.04, side: THREE.DoubleSide }),
    tassel: new THREE.MeshStandardMaterial({ color: pal.tassel, roughness: 0.85, side: THREE.DoubleSide }),
    leather: new THREE.MeshStandardMaterial({ color: pal.leather, roughness: 0.8 }),
    wood: new THREE.MeshStandardMaterial({ color: '#472d1b', roughness: 0.74 }),
    weapon: new THREE.MeshStandardMaterial({ color: pal.weapon, roughness: 0.18, metalness: 0.92 }),
    shieldFace: new THREE.MeshStandardMaterial({ map: pal.shieldMap, roughness: 0.72, metalness: 0.12 }),
    glow: new THREE.MeshStandardMaterial({
      color: pal.magic,
      emissive: pal.magic,
      emissiveIntensity: 1.65,
      roughness: 0.16,
    }),
    horse: new THREE.MeshStandardMaterial({ color: pal.horse, roughness: 0.66, metalness: 0.04 }),
    horseMane: new THREE.MeshStandardMaterial({ color: pal.horseMane, roughness: 0.88 }),
  };
}

function castAndReceive(obj) {
  obj.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
}

function lathe(points, segments = 16) {
  const vecs = points.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

function createGroundShadow(rx = 0.46, rz = 0.36) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(rx * 2, rz * 2),
    new THREE.MeshBasicMaterial({ map: SOFT_SHADOW_TEX, color: '#101809', transparent: true, opacity: 0.48, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.008;
  return m;
}

function createRankSprite(type, color) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.beginPath();
  ctx.arc(48, 48, 34, 0, Math.PI * 2);
  ctx.fillStyle = color === 'w' ? 'rgba(20, 32, 48, 0.78)' : 'rgba(42, 14, 16, 0.82)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = color === 'w' ? '#e5be58' : '#d67844';
  ctx.stroke();

  const label = PIECE_LABELS[type];
  ctx.font = 'bold 42px "Segoe UI Symbol", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef6e0';
  ctx.fillText(color === 'w' ? label.symbolW : label.symbolB, 48, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(0.32, 0.32, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function buildChineseHead(mats, scale, { hasBeard = false, longBeard = false, isFemale = false, longHair = false } = {}) {
  const hp = new THREE.Group();
  const neck = new THREE.Mesh(lathe([[0.082, 0], [0.068, 0.06], [0.066, 0.13]], 12), mats.skin);
  neck.scale.setScalar(scale);
  hp.add(neck);

  const head = new THREE.Mesh(
    lathe([[0.005, 0], [0.068, 0.035], [0.104, 0.09], [0.118, 0.16], [0.12, 0.22], [0.11, 0.28], [0.075, 0.33], [0.004, 0.35]], 16),
    mats.skin
  );
  head.position.set(0, 0.085 * scale, 0);
  head.scale.set(scale * (isFemale ? 0.9 : 0.96), scale, scale * 1.04);
  hp.add(head);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02 * scale, 0.065 * scale, 5), mats.skin);
  nose.rotation.x = -Math.PI / 2 - 0.22;
  nose.position.set(0, 0.225 * scale, -0.126 * scale);
  hp.add(nose);

  const iris = new THREE.MeshBasicMaterial({ color: '#141214' });
  [-0.042, 0.042].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.034 * scale, 0.014 * scale, 0.012 * scale), iris);
    eye.position.set(ex * scale, 0.245 * scale, -0.114 * scale);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.046 * scale, 0.011 * scale, 0.014 * scale), mats.hair);
    brow.position.set(ex * scale, 0.27 * scale, -0.115 * scale);
    brow.rotation.z = ex < 0 ? 0.12 : -0.12;
    hp.add(eye, brow);
  });

  if (hasBeard || longBeard) {
    // Classic Chinese mustache & goatee / long sage beard!
    const mL = new THREE.Mesh(new THREE.ConeGeometry(0.018 * scale, 0.095 * scale, 6), mats.hair);
    mL.rotation.z = 2.65;
    mL.position.set(-0.042 * scale, 0.165 * scale, -0.116 * scale);
    const mR = mL.clone();
    mR.rotation.z = -2.65;
    mR.position.x = 0.042 * scale;
    hp.add(mL, mR);

    const bLen = longBeard ? 0.34 : 0.17;
    const beard = new THREE.Mesh(
      new THREE.ConeGeometry(0.055 * scale, bLen * scale, 8),
      mats.hair
    );
    beard.rotation.x = Math.PI;
    beard.position.set(0, (0.11 - bLen * 0.42) * scale, -0.095 * scale);
    hp.add(beard);
  }

  // Top hair bun / cap base
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.128 * scale, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    mats.hair
  );
  hairCap.position.set(0, 0.268 * scale, 0.018 * scale);
  hp.add(hairCap);

  if (longHair) {
    const back = new THREE.Mesh(lathe([[0.09, -0.44], [0.125, -0.22], [0.128, -0.06], [0.11, 0.06]], 12), mats.hair);
    back.scale.set(scale * 0.96, scale, scale * 0.72);
    back.position.set(0, 0.22 * scale, 0.095 * scale);
    hp.add(back);
  }

  return hp;
}

/** Flat angled rectangular Chinese lamellar shoulder guard (Kiên Giáp — NO round silver balloons!) */
function makeChineseShoulderGuard(mats, scale, sideX, big = false) {
  const g = new THREE.Group();
  const w = (big ? 0.26 : 0.19) * scale;
  const h = (big ? 0.30 : 0.22) * scale;
  const d = (big ? 0.28 : 0.21) * scale;

  const upper = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.55, d), mats.lamellar);
  upper.position.set(sideX * 0.04 * scale, 0.02 * scale, 0);
  upper.rotation.z = -sideX * 0.42;
  const lower = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.52, d * 0.94), mats.lamellar);
  lower.position.set(sideX * 0.095 * scale, -0.095 * scale, 0);
  lower.rotation.z = -sideX * 0.24;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02 * scale, 0.032 * scale, d + 0.02 * scale), mats.trim);
  trim.position.copy(upper.position);
  trim.position.y += 0.055 * scale;
  trim.rotation.z = upper.rotation.z;

  g.add(upper, lower, trim);
  return g;
}

function buildChineseHuman(mats, opts = {}) {
  const {
    scale = 1,
    broadness = 1,
    isRobe = false,
    isFemale = false,
    hasCape = true,
    capeLength = 1.0,
    bigShoulders = false,
    stanceWidth = 0.135,
    hasBeard = false,
    longBeard = false,
    longHair = false,
    hasBackFlags = false,
    isImperial = false,
  } = opts;

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0; // feet straight on meadow grass!
  const hipY = 0.84 * scale;

  function makeLeg(sideX) {
    const legPivot = new THREE.Group();
    legPivot.position.set(sideX * stanceWidth * scale, hipY, 0);

    const thigh = new THREE.Mesh(
      lathe([[0.072, -0.40], [0.088, -0.25], [0.102, -0.08], [0.098, 0.02]], 12),
      isRobe ? mats.silk : mats.cloth
    );
    thigh.scale.setScalar(scale);
    legPivot.add(thigh);

    const shin = new THREE.Mesh(
      lathe([[0.056, -0.76], [0.068, -0.60], [0.082, -0.46], [0.07, -0.38]], 12),
      isRobe ? mats.leather : mats.lamellar
    );
    shin.scale.setScalar(scale);
    legPivot.add(shin);

    // Traditional upturned-toe Chinese cloth/leather boot flat at y = 0
    const bootUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.062 * scale, 0.068 * scale, 0.1 * scale, 10), mats.leather);
    bootUpper.position.set(0, -0.78 * scale, 0);
    const bootFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.056 * scale, 0.14 * scale, 5, 8), mats.leather);
    bootFoot.rotation.x = Math.PI / 2;
    bootFoot.scale.set(1, 1, 0.72);
    bootFoot.position.set(0, -0.805 * scale, -0.055 * scale);
    legPivot.add(bootUpper, bootFoot);
    return legPivot;
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // Layered Chinese war-skirt / lamellar tassets / flowing Daoist robe
  if (isRobe) {
    const robe = new THREE.Mesh(
      lathe([[0.36, -0.82], [0.29, -0.46], [0.22, -0.15], [0.18, 0.06]], 18),
      mats.silk
    );
    robe.scale.set(scale * 1.04, scale, scale * 0.9);
    robe.position.y = hipY;
    bodyPivot.add(robe);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.355 * scale, 0.022 * scale, 8, 22), mats.trim);
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1.04, 0.9, 1);
    hem.position.y = 0.04 * scale;
    bodyPivot.add(hem);
  } else {
    // 4-panel flared Chinese armored thigh-aprons (giáp váy trước-sau-trái-phải!)
    const frontApron = new THREE.Mesh(new THREE.BoxGeometry(0.28 * scale * broadness, 0.44 * scale, 0.036 * scale), isImperial ? mats.silk : mats.lamellar);
    frontApron.position.set(0, hipY - 0.21 * scale, -0.145 * scale);
    frontApron.rotation.x = -0.14;
    const backApron = frontApron.clone();
    backApron.position.z = 0.145 * scale;
    backApron.rotation.x = 0.14;
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.038 * scale, 0.48 * scale, 0.26 * scale), mats.lamellar);
    sideL.position.set(-0.21 * scale * broadness, hipY - 0.23 * scale, 0);
    sideL.rotation.z = -0.16;
    const sideR = sideL.clone();
    sideR.position.x = 0.21 * scale * broadness;
    sideR.rotation.z = 0.16;
    bodyPivot.add(frontApron, backApron, sideL, sideR);

    if (isFemale) {
      const innerSkirt = new THREE.Mesh(lathe([[0.34, -0.62], [0.26, -0.32], [0.19, -0.05]], 16), mats.silk);
      innerSkirt.scale.set(scale, scale, scale * 0.88);
      innerSkirt.position.y = hipY;
      bodyPivot.add(innerSkirt);
    }
  }

  // Broad Chinese leather-and-gold jade sash belt (Ngọc Đái)
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.19 * scale * broadness, 0.2 * scale * broadness, 0.12 * scale, 14), mats.leather);
  belt.scale.set(1.08, 1, 0.78);
  belt.position.y = hipY + 0.02 * scale;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11 * scale, 0.09 * scale, 0.04 * scale), mats.trim);
  buckle.position.set(0, hipY + 0.02 * scale, -0.158 * scale * broadness);
  bodyPivot.add(belt, buckle);

  // Torso Pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = hipY + 0.06 * scale;
  bodyPivot.add(torsoPivot);

  const cuirass = new THREE.Mesh(
    lathe([[0.165, 0], [0.175, 0.13], [0.205, 0.29], [0.238, 0.44], [0.218, 0.51], [0.13, 0.56]], 16),
    isRobe ? mats.silk : isImperial ? mats.silk : mats.lamellar
  );
  cuirass.scale.set(scale * 1.14 * (isFemale ? 0.86 : broadness), scale, scale * (isFemale ? 0.72 : 0.78));
  torsoPivot.add(cuirass);

  // Crossed silk collar trim (Giao Lĩnh — iconic ancient Chinese V-lapel!)
  [-0.08, 0.08].forEach((sx) => {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.048 * scale, 0.42 * scale, 0.025 * scale), mats.trim);
    lapel.position.set(sx * 0.65 * scale, 0.34 * scale, -0.168 * scale * broadness);
    lapel.rotation.z = sx < 0 ? -0.34 : 0.34;
    torsoPivot.add(lapel);
  });

  // Back General Command Pennants (4 Cờ Hộ Lệnh sau lưng tướng Xe!)
  if (hasBackFlags) {
    [-0.18, -0.06, 0.06, 0.18].forEach((fx, i) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * scale, 0.016 * scale, 0.96 * scale, 6), mats.wood);
      pole.position.set(fx * scale, 0.66 * scale, 0.23 * scale);
      pole.rotation.z = (i - 1.5) * -0.16;
      pole.rotation.x = 0.22;
      const tri = new THREE.Mesh(new THREE.PlaneGeometry(0.26 * scale, 0.34 * scale), mats.cloth);
      tri.position.set(fx * scale + (i - 1.5) * 0.08 * scale, 0.96 * scale, 0.3 * scale);
      tri.rotation.y = Math.PI / 2;
      torsoPivot.add(pole, tri);
    });
  }

  // Flowing cloak
  let capePivot = null;
  if (hasCape) {
    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.51 * scale, 0.165 * scale);
    const capeGeo = new THREE.PlaneGeometry(0.48 * scale * broadness, capeLength * scale, 5, 8);
    capeGeo.translate(0, -capeLength * 0.5 * scale, 0);
    const pa = capeGeo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i);
      const t = THREE.MathUtils.clamp(-y / (capeLength * scale), 0, 1);
      pa.setX(i, pa.getX(i) * (1 + t * 0.42));
      pa.setZ(i, pa.getZ(i) + t * t * 0.22 * scale);
    }
    capeGeo.computeVertexNormals();
    capePivot.add(new THREE.Mesh(capeGeo, isImperial ? mats.silk : mats.cloth));
    torsoPivot.add(capePivot);
  }

  // Arms (sleekly joined into Chinese lamellar shoulder guards!)
  function makeArm(sideX) {
    const armPivot = new THREE.Group();
    armPivot.position.set(sideX * ((isFemale ? 0.215 : 0.245) * scale * broadness), 0.46 * scale, 0);

    if (!isRobe) {
      armPivot.add(makeChineseShoulderGuard(mats, scale, sideX, bigShoulders));
    }

    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry((isRobe ? 0.085 : 0.056) * scale * (isFemale ? 0.85 : 1), 0.17 * scale, 6, 10),
      isRobe ? mats.silk : mats.cloth
    );
    upper.position.y = -0.15 * scale;
    armPivot.add(upper);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.27 * scale, 0);
    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry((isRobe ? 0.095 : 0.048) * scale * (isFemale ? 0.85 : 1), 0.17 * scale, 6, 10),
      isRobe ? mats.silk : mats.lamellar
    );
    forearm.position.y = -0.13 * scale;
    forearmPivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048 * scale, 8, 8), mats.skin);
    hand.position.y = -0.25 * scale;
    forearmPivot.add(hand);

    armPivot.add(forearmPivot);
    return { armPivot, forearmPivot };
  }

  const left = makeArm(-1);
  const right = makeArm(1);
  torsoPivot.add(left.armPivot, right.armPivot);

  const headPivot = buildChineseHead(mats, scale, { hasBeard, longBeard, isFemale, longHair });
  headPivot.position.y = 0.54 * scale;
  torsoPivot.add(headPivot);

  return {
    bodyPivot,
    torsoPivot,
    headPivot,
    capePivot,
    leftArm: left.armPivot,
    leftForearm: left.forearmPivot,
    rightArm: right.armPivot,
    rightForearm: right.forearmPivot,
    leftLeg,
    rightLeg,
  };
}

/** Athletic proportional Chinese Warhorse (Chiến Mã Tam Quốc — sleek legs & proud arched neck!) */
function buildChineseWarhorse(mats) {
  const horse = new THREE.Group();
  horse.position.y = 0;

  // Sleeker athletic equine barrel (not chunky/round!)
  const body = new THREE.Mesh(
    lathe([[0.01, -0.66], [0.19, -0.52], [0.24, -0.24], [0.215, 0.08], [0.245, 0.36], [0.18, 0.58], [0.01, 0.66]], 18),
    mats.horse
  );
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.94, 0.04);
  body.scale.set(0.86, 1, 0.96);
  horse.add(body);

  // Chinese embroidered saddle cloth (yên gấm)
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.48), mats.silk);
  cloth.position.set(0, 0.98, 0.06);
  horse.add(cloth);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.3), mats.leather);
  saddle.position.set(0, 1.18, 0.06);
  horse.add(saddle);

  // Proud arched neck
  const neck = new THREE.Mesh(lathe([[0.185, 0], [0.15, 0.24], [0.115, 0.5], [0.092, 0.66]], 14), mats.horse);
  neck.rotation.x = -0.45;
  neck.scale.set(0.78, 1, 1.08);
  neck.position.set(0, 0.98, -0.34);
  horse.add(neck);

  // Horse head & iron chamfron
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.58, -0.64);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.128, 12, 10), mats.horse);
  skull.scale.set(0.78, 0.92, 1.28);
  headGroup.add(skull);

  const snout = new THREE.Mesh(lathe([[0.092, 0], [0.072, 0.14], [0.056, 0.28], [0.046, 0.34]], 12), mats.horse);
  snout.rotation.x = -Math.PI / 2 - 0.36;
  snout.position.set(0, -0.02, -0.08);
  headGroup.add(snout);

  const chamfron = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.028, 0.32), mats.trim);
  chamfron.rotation.x = -0.36;
  chamfron.position.set(0, 0.042, -0.17);
  headGroup.add(chamfron);

  [-0.058, 0.058].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.12, 6), mats.horse);
    ear.position.set(ex, 0.15, 0.01);
    ear.rotation.x = -0.18;
    headGroup.add(ear);
  });
  horse.add(headGroup);

  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.56, 0.12), mats.horseMane);
  mane.rotation.x = -0.45;
  mane.position.set(0, 1.36, -0.36);
  horse.add(mane);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.98, 0.64);
  const tail = new THREE.Mesh(lathe([[0.01, -0.66], [0.095, -0.42], [0.075, -0.15], [0.045, 0]], 10), mats.horseMane);
  tail.rotation.x = -0.38;
  tailPivot.add(tail);
  horse.add(tailPivot);

  function makeLeg(x, z) {
    const p = new THREE.Group();
    p.position.set(x, 0.80, z);
    const upper = new THREE.Mesh(lathe([[0.044, -0.42], [0.058, -0.22], [0.076, 0]], 10), mats.horse);
    const lower = new THREE.Mesh(lathe([[0.036, -0.74], [0.042, -0.56], [0.048, -0.40]], 10), mats.horse);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.054, 0.068, 10), mats.leather);
    hoof.position.y = -0.766;
    p.add(upper, lower, hoof);
    return p;
  }

  const fl = makeLeg(-0.135, -0.36);
  const fr = makeLeg( 0.135, -0.36);
  const bl = makeLeg(-0.14,   0.38);
  const br = makeLeg( 0.14,   0.38);
  horse.add(fl, fr, bl, br);

  return { group: horse, legs: { fl, fr, bl, br }, headGroup, tailPivot };
}

/** Authentic Ancient Chinese Dynasty Headgear for ALL 6 Chess Ranks! */
function attachChineseHeadgear(headPivot, type, mats, scale) {
  if (type === 'p') {
    // Đẩu Lạp / Liêm Mạo — conical iron infantry helm with red tassel & neck guard!
    const helm = new THREE.Mesh(new THREE.ConeGeometry(0.205 * scale, 0.16 * scale, 18), mats.steel);
    helm.position.y = 0.34 * scale;
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.042 * scale, 0.16 * scale, 8), mats.tassel);
    tassel.rotation.x = Math.PI;
    tassel.position.y = 0.44 * scale;
    const neckFlap = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * scale, 0.175 * scale, 0.15 * scale, 12, 1, true, -Math.PI * 0.65, Math.PI * 1.3), mats.lamellar);
    neckFlap.position.set(0, 0.19 * scale, 0.03 * scale);
    headPivot.add(helm, tassel, neckFlap);
  } else if (type === 'r') {
    // Hổ Đầu Khôi — Heavy General Siege Helm with plume & armored side cheek flaps!
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.158 * scale, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), mats.steelDark);
    dome.position.y = 0.275 * scale;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.164 * scale, 0.162 * scale, 0.06 * scale, 16), mats.trim);
    band.position.y = 0.29 * scale;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045 * scale, 0.22 * scale, 6), mats.trim);
    spike.position.y = 0.5 * scale;
    const crest = new THREE.Mesh(new THREE.SphereGeometry(0.068 * scale, 8, 8), mats.tassel);
    crest.position.y = 0.43 * scale;
    const neckFlap = new THREE.Mesh(new THREE.CylinderGeometry(0.155 * scale, 0.20 * scale, 0.22 * scale, 12, 1, true, -Math.PI * 0.68, Math.PI * 1.36), mats.lamellar);
    neckFlap.position.set(0, 0.18 * scale, 0.025 * scale);
    headPivot.add(dome, band, spike, crest, neckFlap);
  } else if (type === 'n') {
    // Phụng Sí Tử Kim Khôi — Lữ Bố / Triệu Vân cavalry helm with 2 long sweeping pheasant feathers!
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.15 * scale, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), mats.steel);
    helm.position.y = 0.27 * scale;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.152 * scale, 0.146 * scale, 0.065 * scale, 16), mats.trim);
    crown.position.y = 0.3 * scale;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.036 * scale, 0.16 * scale, 6), mats.trim);
    finial.position.y = 0.46 * scale;
    headPivot.add(helm, crown, finial);

    // 2 iconic sweeping pheasant feathers (lông trĩ dài cong vút!)
    [-1, 1].forEach((s) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.03 * scale, 0.45 * scale, 0),
        new THREE.Vector3(s * 0.16 * scale, 0.68 * scale, 0.18 * scale),
        new THREE.Vector3(s * 0.26 * scale, 0.72 * scale, 0.52 * scale),
        new THREE.Vector3(s * 0.32 * scale, 0.56 * scale, 0.88 * scale),
      ]);
      const feather = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.014 * scale, 5, false), mats.tassel);
      headPivot.add(feather);
    });
  } else if (type === 'b') {
    // Luân Cân — Iconic Zhuge Liang (Gia Cát Lượng) Tall Pleated Strategist Cap!
    const capBase = new THREE.Mesh(new THREE.CylinderGeometry(0.145 * scale, 0.142 * scale, 0.12 * scale, 14), mats.cloth);
    capBase.position.y = 0.32 * scale;
    const tallFold = new THREE.Mesh(new THREE.CylinderGeometry(0.105 * scale, 0.145 * scale, 0.24 * scale, 6), mats.silk);
    tallFold.position.set(0, 0.47 * scale, 0.02 * scale);
    const jadeBand = new THREE.Mesh(new THREE.BoxGeometry(0.08 * scale, 0.055 * scale, 0.03 * scale), mats.trim);
    jadeBand.position.set(0, 0.32 * scale, -0.142 * scale);
    // 2 silk ribbons trailing down behind cap
    [-0.045, 0.045].forEach((rx) => {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.038 * scale, 0.34 * scale, 0.012 * scale), mats.cloth);
      rib.position.set(rx * scale, 0.18 * scale, 0.16 * scale);
      rib.rotation.x = 0.24;
      headPivot.add(rib);
    });
    headPivot.add(capBase, tallFold, jadeBand);
  } else if (type === 'q') {
    // Phượng Quan — Ornate Golden Phoenix Empress Headdress!
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * scale, 0.138 * scale, 0.08 * scale, 16), mats.trim);
    band.position.y = 0.33 * scale;
    const phoenixArc = new THREE.Mesh(new THREE.TorusGeometry(0.175 * scale, 0.022 * scale, 8, 20, Math.PI), mats.trim);
    phoenixArc.position.set(0, 0.36 * scale, 0.02 * scale);
    const centerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.058 * scale, 0), mats.glow);
    centerGem.position.set(0, 0.54 * scale, -0.02 * scale);
    // Sweeping wing-hairpins
    [-1, 1].forEach((s) => {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.042 * scale, 0.28 * scale, 5), mats.trim);
      wing.rotation.z = -s * 1.15;
      wing.position.set(s * 0.23 * scale, 0.42 * scale, 0.02 * scale);
      headPivot.add(wing);
    });
    headPivot.add(band, phoenixArc, centerGem);
  } else if (type === 'k') {
    // MŨ MIỆN LƯU — UNMISTAKABLE ANCIENT CHINESE EMPEROR CROWN (flat mortarboard + dangling jade bead curtains!)
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.145 * scale, 0.145 * scale, 0.14 * scale, 16), mats.cloth);
    cap.position.y = 0.34 * scale;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.32 * scale, 0.036 * scale, 0.52 * scale), mats.trim);
    board.position.set(0, 0.43 * scale, 0);
    const topSilk = new THREE.Mesh(new THREE.BoxGeometry(0.29 * scale, 0.042 * scale, 0.49 * scale), mats.cloth);
    topSilk.position.set(0, 0.434 * scale, 0);
    headPivot.add(cap, board, topSilk);

    // Dangling pearl/jade bead strings (Lưu) front & back!
    const beadMat = mats.glow;
    [-0.12, -0.06, 0, 0.06, 0.12].forEach((bx) => {
      [-0.24, 0.24].forEach((bz) => {
        const string = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * scale, 0.008 * scale, 0.16 * scale, 4), mats.trim);
        string.position.set(bx * scale, 0.34 * scale, bz * scale);
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.017 * scale, 6, 6), beadMat);
        bead.position.set(bx * scale, 0.26 * scale, bz * scale);
        headPivot.add(string, bead);
      });
    });
  }
}

function makeWeapon(type, mats) {
  const w = new THREE.Group();
  if (type === 'p') {
    // Trường Mâu (Chinese Spear with iconic crimson tassel!)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 1.85, 8), mats.wood);
    shaft.position.y = 0.38;
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.22, 8), mats.tassel);
    tassel.rotation.x = Math.PI;
    tassel.position.y = 1.2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.34, 4), mats.weapon);
    tip.position.y = 1.44;
    w.add(shaft, tassel, tip);
  } else if (type === 'r') {
    // Thanh Long Yển Nguyệt Đao (Guan Yu's Curved Crescent Guandao!)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 2.05, 8), mats.wood);
    shaft.position.y = 0.38;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.14, 8), mats.trim);
    collar.position.y = 1.15;
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.28, 0.25, 0.18, 0.85);
    s.lineTo(0.02, 1.05);
    s.quadraticCurveTo(-0.02, 0.45, -0.02, 0);
    const bladeGeo = new THREE.ExtrudeGeometry(s, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
    bladeGeo.translate(-0.015, 1.18, -0.016);
    const blade = new THREE.Mesh(bladeGeo, mats.weapon);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 8), mats.tassel);
    tassel.rotation.x = Math.PI;
    tassel.position.y = 1.08;
    w.add(shaft, collar, blade, tassel);
  } else if (type === 'n') {
    // Phương Thiên Họa Kích (Lu Bu's Twin-Crescent Sky-Piercing Halberd!)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.036, 2.35, 8), mats.wood);
    shaft.rotation.x = -Math.PI / 2;
    shaft.position.z = -0.82;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.42, 4), mats.weapon);
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -2.14;
    // Double crescent side blades
    [-1, 1].forEach((side) => {
      const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.026, 6, 12, Math.PI * 0.9), mats.weapon);
      crescent.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      crescent.position.set(side * 0.14, 0, -1.75);
      w.add(crescent);
    });
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.24, 8), mats.tassel);
    tassel.rotation.x = Math.PI;
    tassel.position.set(0, -0.14, -1.78);
    w.add(shaft, tip, tassel);
  } else if (type === 'b') {
    // Pháp Trượng Đạo Gia / Quyền Trượng Âm Dương
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.9, 8), mats.trim);
    shaft.position.y = 0.36;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 20), mats.trim);
    halo.position.y = 1.36;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), mats.glow);
    orb.position.y = 1.36;
    w.add(shaft, halo, orb);
    w.userData.orb = orb;
  } else if (type === 'q' || type === 'k') {
    // Hán Kiếm / Thượng Phương Bảo Kiếm (straight double-edged royal Chinese jian!)
    const isK = type === 'k';
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.28, 8), mats.leather);
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.06, 8), mats.trim);
    pommel.position.y = -0.15;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(isK ? 0.32 : 0.28, 0.06, 0.09), mats.trim);
    guard.position.y = 0.14;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(isK ? 0.09 : 0.075, isK ? 1.18 : 1.12, 0.026), mats.weapon);
    blade.position.y = isK ? 0.74 : 0.7;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(isK ? 0.064 : 0.054, 0.24, 4), mats.weapon);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = isK ? 1.44 : 1.36;
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.22, 6), mats.tassel);
    tassel.rotation.x = Math.PI;
    tassel.position.y = -0.28;
    w.add(grip, pommel, guard, blade, tip, tassel);
  }
  return w;
}

function makeShield(type, mats) {
  const s = new THREE.Group();
  if (type === 'p') {
    // Đằng Bài — Classic round Chinese rattan/tiger shield!
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 22), mats.shieldFace);
    disc.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 6, 22), mats.trim);
    s.add(disc, rim);
  } else if (type === 'r') {
    // Phương Bài — Rectangular Dynasty Fortress Shield with painted emblem!
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.06, 0.075), mats.shieldFace);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.12, 0.055), mats.trim);
    frame.position.z = 0.02;
    s.add(board, frame);
  }
  return s;
}

export function createWarriorPiece(type, color) {
  const pal = createPalette(color);
  const mats = makeMats(pal);
  const root = new THREE.Group();
  root.userData = { type, color };

  const facing = new THREE.Group();
  facing.rotation.y = color === 'w' ? 0 : Math.PI;
  root.add(facing);

  // Soft natural ground shadow only (NO round pedestal!)
  const shadow = createGroundShadow(type === 'n' ? 0.54 : 0.4, type === 'n' ? 0.78 : 0.32);
  shadow.castShadow = false;
  facing.add(shadow);

  let rig = null;
  let horse = null;
  let rankHeight = 2.0;

  if (type === 'n') {
    horse = buildChineseWarhorse(mats);
    facing.add(horse.group);

    rig = buildChineseHuman(mats, {
      scale: 0.78,
      broadness: 1.04,
      hasCape: true,
      capeLength: 0.82,
      stanceWidth: 0.24,
    });
    attachChineseHeadgear(rig.headPivot, 'n', mats, 0.78);
    // Seated properly astride horse saddle — thighs point straight down hugging horse ribs!
    rig.bodyPivot.position.set(0, 0.62, 0.06);
    rig.leftLeg.rotation.set(0.18, 0, -0.18);
    rig.rightLeg.rotation.set(0.18, 0, 0.18);
    rig.rightArm.rotation.set(-0.22, 0, 0.1);
    rig.rightForearm.rotation.set(-0.52, 0, 0);
    rig.leftArm.rotation.set(-0.48, 0.15, -0.12);
    rig.leftForearm.rotation.set(-0.62, 0, 0);

    const halberd = makeWeapon('n', mats);
    halberd.position.set(0, -0.18, -0.04);
    rig.rightForearm.add(halberd);

    horse.group.add(rig.bodyPivot);
    rig.weapon = halberd;
    rig.horse = horse;
    rankHeight = 2.55;
  } else {
    const cfg =
      type === 'p' ? { scale: 0.88, broadness: 0.96, hasCape: false, stanceWidth: 0.13, h: 1.85 } :
      type === 'r' ? { scale: 1.05, broadness: 1.2, hasCape: true, capeLength: 1.0, bigShoulders: true, hasBackFlags: true, stanceWidth: 0.15, h: 2.38 } :
      type === 'b' ? { scale: 0.99, broadness: 0.96, hasCape: true, capeLength: 1.04, isRobe: true, longBeard: true, h: 2.26 } :
      type === 'q' ? { scale: 1.04, broadness: 0.92, hasCape: true, capeLength: 1.12, isFemale: true, longHair: true, stanceWidth: 0.11, h: 2.36 } :
                     { scale: 1.12, broadness: 1.14, hasCape: true, capeLength: 1.18, isImperial: true, hasBeard: true, stanceWidth: 0.145, h: 2.58 };

    rig = buildChineseHuman(mats, cfg);
    attachChineseHeadgear(rig.headPivot, type, mats, cfg.scale);
    facing.add(rig.bodyPivot);

    const weapon = makeWeapon(type, mats);
    weapon.position.set(0, -0.22 * cfg.scale, -0.04);
    weapon.rotation.x = type === 'p' ? -0.32 : type === 'b' ? -0.14 : -0.42;
    rig.rightForearm.add(weapon);
    rig.weapon = weapon;

    if (type === 'p' || type === 'r') {
      const shield = makeShield(type, mats);
      shield.position.set(-0.08 * cfg.scale, -0.12 * cfg.scale, -0.08 * cfg.scale);
      shield.rotation.y = Math.PI * 0.44;
      rig.leftForearm.add(shield);
      rig.shield = shield;
      rig.leftArm.rotation.set(-0.34, 0.25, -0.14);
      rig.leftForearm.rotation.set(-0.56, 0, 0);
    } else if (type === 'k') {
      // Jade Imperial Seal (Ngọc Tỷ)
      const seal = new THREE.Mesh(new THREE.BoxGeometry(0.11 * cfg.scale, 0.11 * cfg.scale, 0.11 * cfg.scale), mats.glow);
      seal.position.set(0, -0.26 * cfg.scale, -0.05 * cfg.scale);
      rig.leftForearm.add(seal);
      rig.leftArm.rotation.set(-0.4, 0.12, -0.12);
      rig.leftForearm.rotation.set(-0.58, 0, 0);
    } else if (type === 'b') {
      // Daoist Jade Whisk / Scroll held in left hand
      const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * cfg.scale, 0.025 * cfg.scale, 0.28 * cfg.scale, 8), mats.trim);
      scroll.rotation.z = Math.PI / 2;
      scroll.position.set(0, -0.25 * cfg.scale, -0.06 * cfg.scale);
      rig.leftForearm.add(scroll);
      rig.leftArm.rotation.set(-0.36, 0.12, -0.12);
      rig.leftForearm.rotation.set(-0.55, 0, 0);
    } else {
      rig.leftArm.rotation.set(-0.2, 0, -0.1);
      rig.leftForearm.rotation.set(-0.28, 0, 0);
    }

    rig.rightArm.rotation.set(type === 'r' ? -0.34 : -0.26, 0, 0.1);
    rig.rightForearm.rotation.set(type === 'b' ? -0.6 : -0.48, 0, 0);
    rankHeight = cfg.h;
  }

  castAndReceive(facing);
  shadow.castShadow = false;

  const badge = createRankSprite(type, color);
  badge.position.set(0, rankHeight, 0);
  badge.visible = false; // clean cinema battlefield by default (toggleable with ♟ Ký hiệu!)
  root.add(badge);

  root.userData.rig = rig;
  root.userData.facing = facing;
  root.userData.badge = badge;
  root.userData.palette = pal;
  root.userData.phase = Math.random() * Math.PI * 2;
  root.userData.baseY = 0;

  return root;
}

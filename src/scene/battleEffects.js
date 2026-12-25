import * as THREE from 'three';
import { createSoftParticleTexture } from './textures.js';

/** Generates a high-velocity streaky anime/AAA sword-wave alpha texture (razor-white edge + sweeping wind fibers!). */
function createSlashTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);

  // Base longitudinal & crosswise energy mask
  for (let x = 0; x < 256; x++) {
    const u = x / 255;
    // Needle-sharp pointed taper at both ends of the crescent!
    const tipFade = Math.pow(Math.sin(u * Math.PI), 0.78);
    // Razor bright leading edge near top (y=0 in canvas -> v=1 in WebGL UV!)
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, `rgba(255,255,255,0)`);
    g.addColorStop(0.05, `rgba(255,255,255,${tipFade * 0.98})`);
    g.addColorStop(0.16, `rgba(255,255,255,${tipFade * 0.88})`);
    g.addColorStop(0.45, `rgba(255,255,255,${tipFade * 0.42})`);
    g.addColorStop(0.78, `rgba(255,255,255,${tipFade * 0.12})`);
    g.addColorStop(1.0, `rgba(255,255,255,0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 1, 128);
  }

  // Sweeping jagged wind/flame fiber streaks trailing backward
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.fillRect(0, 0, 256, 128);
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 42; i++) {
    const sx = (i / 42) * 256;
    const u = sx / 256;
    const tipFade = Math.pow(Math.sin(u * Math.PI), 0.85);
    const len = (24 + ((i * 37) % 86)) * tipFade;
    const w = 1.5 + (i % 4) * 1.1;
    const sg = ctx.createLinearGradient(sx, 6, sx + (u - 0.5) * 18, 6 + len);
    sg.addColorStop(0, `rgba(255,255,255,${0.95 * tipFade})`);
    sg.addColorStop(0.35, `rgba(255,255,255,${0.55 * tipFade})`);
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = sg;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(sx, 4 + (i % 5) * 2);
    ctx.quadraticCurveTo(sx + (u - 0.5) * 12, 6 + len * 0.55, sx + (u - 0.5) * 24, 6 + len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Custom tapered razor-blade crescent ribbon (ZERO round Torus tubes!):
 * - Leading cutting edge sits along +Z (apex centered at u=0.5, z = outerR)
 * - Tail sweeps backward smoothly in XZ, tapering to razor needle points at u=0 & u=1!
 */
function createCrescentSlashGeometry(outerR = 1.25, tailDepth = 0.78, arcAngle = Math.PI * 0.82, segs = 28, camber = 0.08) {
  const pos = [];
  const uvs = [];
  const idx = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = (u - 0.5) * arcAngle;
    const taper = Math.pow(Math.sin(u * Math.PI), 0.72);
    const localDepth = tailDepth * (0.14 + 0.86 * taper);

    const sa = Math.sin(ang);
    const ca = Math.cos(ang);

    // Outer razor cutting edge (v = 1)
    const ox = sa * outerR;
    const oz = ca * outerR;
    const oy = Math.sin(u * Math.PI) * camber;

    // Swept inner tail (v = 0)
    const innerR = Math.max(0.08, outerR - localDepth);
    const ix = sa * innerR;
    const iz = ca * innerR;
    const iy = -Math.sin(u * Math.PI) * camber * 0.5;

    pos.push(ix, iy, iz, ox, oy, oz);
    uvs.push(u, 0, u, 1);

    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export class BattleEffects {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.rings = [];
    this.beams = [];
    this.slashArcs = [];
    this.projectiles = [];
    this.pillars = [];
    this.sigils = [];
    this.softTex = createSoftParticleTexture();
    this.slashTex = createSlashTexture();
    this.shakeIntensity = 0;

    // Shared pooled geometries (eliminates GC spikes when firing kiếm khí skills!)
    this.dustGeo = new THREE.SphereGeometry(0.11, 6, 5);
    this.sparkGeo = new THREE.OctahedronGeometry(0.065, 0);
    this.soulGeo = new THREE.PlaneGeometry(0.24, 0.24);
  }

  addShake(amount) {
    this.shakeIntensity = Math.min(0.45, this.shakeIntensity + amount);
  }

  spawnDust(pos, count = 12, spread = 0.55) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#d2c298' : '#b2a37e',
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.dustGeo, mat);
      m.position.set(
        pos.x + (Math.random() - 0.5) * spread,
        0.12 + Math.random() * 0.14,
        pos.z + (Math.random() - 0.5) * spread
      );
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 2.2,
        vy: 0.8 + Math.random() * 1.9,
        vz: (Math.random() - 0.5) * 2.2,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
        grow: 2.2,
        gravity: 1.5,
      });
    }
  }

  spawnSparks(pos, color = '#fde047', count = 22) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#ffffff' : color,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.sparkGeo, mat);
      m.position.set(pos.x, pos.y, pos.z);
      this.scene.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.6 + Math.random() * 5.2;
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 1.4 + Math.random() * 4.4,
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.28,
        grow: -1.1,
        gravity: 11.5,
      });
    }
  }

  spawnSoulDissolve(pos, color = '#fbbf24', count = 28) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.softTex,
        color,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(this.soulGeo, mat);
      m.position.set(
        pos.x + (Math.random() - 0.5) * 0.95,
        0.15 + Math.random() * 1.1,
        pos.z + (Math.random() - 0.5) * 0.95
      );
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 0.7,
        vy: 1.4 + Math.random() * 2.2,
        vz: (Math.random() - 0.5) * 0.7,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.45,
        grow: 0.6,
        gravity: -0.4,
        billboard: true,
      });
    }
  }

  spawnShockwave(pos, color = '#facc15', maxScale = 2.8) {
    const geo = new THREE.RingGeometry(0.25, 0.42, 32);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.position.set(pos.x, 0.08, pos.z);
    this.scene.add(ring);
    this.rings.push({ mesh: ring, life: 0, maxLife: 0.48, maxScale });
  }

  spawnSlashArc(pos, yaw, color = '#fde047', radius = 1.25) {
    const group = new THREE.Group();
    const outerGeo = createCrescentSlashGeometry(radius, radius * 0.56, Math.PI * 0.92, 26, 0.08);
    const outerMat = new THREE.MeshBasicMaterial({
      map: this.slashTex,
      color,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coreGeo = createCrescentSlashGeometry(radius * 1.01, radius * 0.22, Math.PI * 0.78, 22, 0.05);
    const coreMat = new THREE.MeshBasicMaterial({
      map: this.slashTex,
      color: '#ffffff',
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(outerGeo, outerMat), new THREE.Mesh(coreGeo, coreMat));
    group.position.set(pos.x, pos.y, pos.z);
    group.rotation.set(0.26, yaw, -0.32);
    this.scene.add(group);
    this.slashArcs.push({ mesh: group, mats: [outerMat, coreMat], life: 0, maxLife: 0.28, spin: 5.5 });
  }

  spawnMagicBeam(from, to, color = '#fde047') {
    const start = new THREE.Vector3(from.x, 1.38, from.z);
    const end = new THREE.Vector3(to.x, 1.15, to.z);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();

    const geo = new THREE.CylinderGeometry(0.11, 0.16, len, 10, 1, true);
    geo.translate(0, len / 2, 0);
    geo.rotateX(Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(geo, mat);
    beam.position.copy(start);
    beam.lookAt(end);
    this.scene.add(beam);

    // Bright core
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, len, 6), coreMat);
    core.geometry.translate(0, len / 2, 0);
    core.geometry.rotateX(Math.PI / 2);
    beam.add(core);

    this.beams.push({ mesh: beam, life: 0, maxLife: 0.42 });
    this.spawnSparks(end, color, 24);
    this.spawnShockwave(new THREE.Vector3(to.x, 0, to.z), color, 2.5);
  }

  /** Fast crisp double-X razor slash ribbons for Pawn combo strikes! */
  spawnCrossSlash(pos, yaw, color = '#38bdf8', radius = 1.18) {
    this.spawnSlashArc(pos, yaw, color, radius);
    const group = new THREE.Group();
    const g1 = createCrescentSlashGeometry(radius * 0.96, radius * 0.48, Math.PI * 0.85, 22, 0.06);
    const m1 = new THREE.MeshBasicMaterial({
      map: this.slashTex,
      color: '#ffffff',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(g1, m1));
    group.position.set(pos.x, pos.y + 0.08, pos.z);
    group.rotation.set(-0.34, yaw + 0.22, 0.46);
    this.scene.add(group);
    this.slashArcs.push({ mesh: group, mats: [m1], life: 0, maxLife: 0.26, spin: -6.2 });
  }

  /** Glowing geometric ground rune sigil under the target (Bishop & Queen skills!). */
  spawnRuneSigil(pos, color = '#38bdf8', radius = 1.15, duration = 0.85) {
    const group = new THREE.Group();
    const outerGeo = new THREE.RingGeometry(radius * 0.82, radius, 32);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outer = new THREE.Mesh(outerGeo, outerMat);
    const innerGeo = new THREE.RingGeometry(radius * 0.45, radius * 0.56, 6);
    innerGeo.rotateX(-Math.PI / 2);
    const innerMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.position.y = 0.015;
    group.add(outer, inner);
    group.position.set(pos.x, 0.05, pos.z);
    this.scene.add(group);
    this.sigils.push({ group, inner, outerMat, innerMat, life: 0, maxLife: duration });
  }

  /** Majestic sky-drop light pillar for King & Bishop judgment skills! */
  spawnJudgmentPillar(pos, color = '#fde047', height = 9.0, radius = 0.85, duration = 0.62) {
    const group = new THREE.Group();
    const outerGeo = new THREE.CylinderGeometry(radius * 0.72, radius * 1.15, height, 18, 1, true);
    outerGeo.translate(0, height / 2, 0);
    const outerMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreGeo = new THREE.CylinderGeometry(radius * 0.25, radius * 0.42, height, 10, 1, true);
    coreGeo.translate(0, height / 2, 0);
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    group.add(new THREE.Mesh(outerGeo, outerMat), new THREE.Mesh(coreGeo, coreMat));
    group.position.set(pos.x, 0.02, pos.z);
    this.scene.add(group);
    this.pillars.push({ group, outerMat, coreMat, life: 0, maxLife: duration });
    this.spawnShockwave(pos, color, radius * 3.8);
    this.spawnSparks(new THREE.Vector3(pos.x, 0.7, pos.z), color, 26);
  }

  /**
   * Custom razor-sharp 3D traveling kiếm khí (tapered crescent blade ribbons + streaky wind texture!):
   * - 'rook': wide roaring crossed-plane ground-cleaving blade wave kicking up dust
   * - 'horse': soaring vertical crescent lightning slash with double angled wind fins
   * - 'queen': sleek razor spinning starlight glaive ribbon
   */
  spawnSwordWave(from, to, color = '#38bdf8', { style = 'rook', duration = 0.42, curveSide = 0, arcLift = 0, delay = 0 } = {}) {
    const group = new THREE.Group();
    let yBase = 0.78;
    let bladeGeo;
    let coreGeo;

    if (style === 'rook') {
      bladeGeo = createCrescentSlashGeometry(1.58, 1.05, Math.PI * 0.78, 28, 0.12);
      coreGeo = createCrescentSlashGeometry(1.60, 0.34, Math.PI * 0.68, 22, 0.06);
      yBase = 0.56;
    } else if (style === 'horse') {
      bladeGeo = createCrescentSlashGeometry(1.38, 0.88, Math.PI * 0.86, 26, 0.10);
      bladeGeo.rotateZ(Math.PI / 2);
      coreGeo = createCrescentSlashGeometry(1.40, 0.28, Math.PI * 0.74, 22, 0.05);
      coreGeo.rotateZ(Math.PI / 2);
      yBase = 1.05;
    } else {
      bladeGeo = createCrescentSlashGeometry(1.22, 0.76, Math.PI * 0.90, 26, 0.09);
      coreGeo = createCrescentSlashGeometry(1.24, 0.26, Math.PI * 0.78, 20, 0.05);
      yBase = 1.12;
    }

    const bladeMat = new THREE.MeshBasicMaterial({
      map: this.slashTex,
      color,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      map: this.slashTex,
      color: '#ffffff',
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const mainBlade = new THREE.Mesh(bladeGeo, bladeMat);
    const coreBlade = new THREE.Mesh(coreGeo, coreMat);
    group.add(mainBlade, coreBlade);

    // Crossed second blade plane (±18–26°) gives real 3D slash volume from top & side views!
    const crossBlade = new THREE.Mesh(bladeGeo, bladeMat);
    crossBlade.rotation.z = style === 'horse' ? 0.34 : 0.42;
    crossBlade.scale.set(0.92, 0.92, 0.94);
    group.add(crossBlade);
    group.visible = delay <= 0;

    const start = new THREE.Vector3(from.x, yBase, from.z);
    const end = new THREE.Vector3(to.x, Math.max(0.55, yBase - 0.12), to.z);
    group.position.copy(start);
    group.lookAt(end);
    this.scene.add(group);

    this.projectiles.push({
      group,
      bladeMat,
      coreMat,
      start,
      end,
      style,
      color,
      curveSide,
      arcLift,
      delay,
      life: 0,
      maxLife: duration,
      trailTimer: 0,
      impacted: false,
    });
  }

  /** Queen signature long-range skill: 3 fanned spinning royal kiếm khí blades converging on the target! */
  spawnQueenBladeVolley(from, to, color = '#38bdf8', duration = 0.46) {
    this.spawnSwordWave(from, to, color, { style: 'queen', duration, curveSide: 0, arcLift: 0.35, delay: 0 });
    this.spawnSwordWave(from, to, color, { style: 'queen', duration: duration * 1.08, curveSide: 1.85, arcLift: 0.65, delay: 0.06 });
    this.spawnSwordWave(from, to, color, { style: 'queen', duration: duration * 1.08, curveSide: -1.85, arcLift: 0.65, delay: 0.06 });
  }

  update(dt, camera) {
    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.04, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const scale = Math.max(0.05, 1 + p.grow * t);
      p.mesh.scale.setScalar(scale);
      p.mesh.material.opacity = (1 - t) * 0.9;
      if (p.billboard && camera) {
        p.mesh.quaternion.copy(camera.quaternion);
      }
    }

    // Update shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(0.3 + eased * r.maxScale);
      r.mesh.material.opacity = (1 - t) * 0.92;
    }

    // Update razor-sharp blade slash arcs (group-aware + proper dispose!)
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      const s = this.slashArcs[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.scene.remove(s.mesh);
        const disposed = new Set();
        s.mesh.traverse((c) => {
          if (c.isMesh) {
            if (c.geometry && !disposed.has(c.geometry)) { disposed.add(c.geometry); c.geometry.dispose(); }
            if (c.material && !disposed.has(c.material)) { disposed.add(c.material); c.material.dispose(); }
          }
        });
        this.slashArcs.splice(i, 1);
        continue;
      }
      const t = s.life / s.maxLife;
      const easeOut = 1 - Math.pow(1 - t, 3);
      s.mesh.rotation.y += s.spin * dt * 0.45;
      s.mesh.scale.setScalar(0.82 + easeOut * 0.48);
      const alpha = (1 - t * t) * 0.96;
      if (s.mats) {
        for (const m of s.mats) m.opacity = alpha;
      } else if (s.mesh.material) {
        s.mesh.material.opacity = alpha;
      }
    }

    // Update magic beams (properly dispose geometries & materials!)
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.scene.remove(b.mesh);
        b.mesh.traverse((c) => {
          if (c.isMesh) {
            c.geometry?.dispose();
            c.material?.dispose();
          }
        });
        this.beams.splice(i, 1);
        continue;
      }
      const t = b.life / b.maxLife;
      const shrink = 1 - t * 0.7;
      b.mesh.scale.set(shrink, shrink, 1);
      b.mesh.material.opacity = (1 - t) * 0.95;
    }

    // Update traveling 3D kiếm khí sword-wave projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (pr.delay > 0) {
        pr.delay -= dt;
        if (pr.delay <= 0) pr.group.visible = true;
        continue;
      }
      pr.life += dt;
      const t = Math.min(1, pr.life / pr.maxLife);
      const easeT = t * t * (3 - 2 * t);
      const dir = new THREE.Vector3().subVectors(pr.end, pr.start);
      const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize();

      const pos = new THREE.Vector3().lerpVectors(pr.start, pr.end, easeT);
      if (pr.curveSide) pos.addScaledVector(perp, Math.sin(t * Math.PI) * pr.curveSide);
      if (pr.arcLift) pos.y += Math.sin(t * Math.PI) * pr.arcLift;
      pr.group.position.copy(pos);
      pr.group.lookAt(pr.end);
      if (pr.style === 'queen') {
        pr.group.rotateZ(pr.life * 16);
      } else if (pr.style === 'rook') {
        const s = 0.85 + easeT * 0.55;
        pr.group.scale.set(s, 1, s * 0.9);
      } else {
        const s = 0.9 + Math.sin(t * Math.PI) * 0.35;
        pr.group.scale.setScalar(s);
      }

      pr.trailTimer += dt;
      if (pr.trailTimer >= 0.055) {
        pr.trailTimer = 0;
        if (pr.style === 'rook') this.spawnDust(new THREE.Vector3(pos.x, 0.08, pos.z), 2, 0.7);
        else this.spawnSparks(pos, pr.color, 3);
      }

      if (t >= 1 && !pr.impacted) {
        pr.impacted = true;
        this.spawnSparks(pr.end, pr.color, pr.style === 'queen' ? 14 : 26);
        this.spawnShockwave(new THREE.Vector3(pr.end.x, 0, pr.end.z), pr.color, pr.style === 'rook' ? 3.4 : 2.5);
        if (pr.style === 'rook') this.spawnDust(new THREE.Vector3(pr.end.x, 0.1, pr.end.z), 12, 0.85);
      }

      if (t >= 1) {
        this.scene.remove(pr.group);
        const disposed = new Set();
        pr.group.traverse((c) => {
          if (c.isMesh) {
            if (c.geometry && !disposed.has(c.geometry)) { disposed.add(c.geometry); c.geometry.dispose(); }
            if (c.material && !disposed.has(c.material)) { disposed.add(c.material); c.material.dispose(); }
          }
        });
        this.projectiles.splice(i, 1);
      }
    }

    // Update sky-drop judgment pillars
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const pl = this.pillars[i];
      pl.life += dt;
      if (pl.life >= pl.maxLife) {
        this.scene.remove(pl.group);
        pl.group.traverse((c) => {
          if (c.isMesh) {
            c.geometry?.dispose();
            c.material?.dispose();
          }
        });
        this.pillars.splice(i, 1);
        continue;
      }
      const t = pl.life / pl.maxLife;
      const sx = t < 0.18 ? 0.25 + (t / 0.18) * 1.15 : Math.max(0.05, 1.4 * (1 - (t - 0.18) / 0.82));
      pl.group.scale.set(sx, 1, sx);
      pl.outerMat.opacity = (1 - t) * 0.58;
      pl.coreMat.opacity = (1 - t) * 0.90;
    }

    // Update glowing rune sigils
    for (let i = this.sigils.length - 1; i >= 0; i--) {
      const sg = this.sigils[i];
      sg.life += dt;
      if (sg.life >= sg.maxLife) {
        this.scene.remove(sg.group);
        sg.group.traverse((c) => {
          if (c.isMesh) {
            c.geometry?.dispose();
            c.material?.dispose();
          }
        });
        this.sigils.splice(i, 1);
        continue;
      }
      const t = sg.life / sg.maxLife;
      sg.group.rotation.y += dt * 1.8;
      sg.inner.rotation.y -= dt * 3.6;
      const s = t < 0.16 ? 0.3 + (t / 0.16) * 0.8 : 1.1 + t * 0.18;
      sg.group.scale.setScalar(s);
      const alpha = t < 0.72 ? 0.9 : (1 - (t - 0.72) / 0.28) * 0.9;
      sg.outerMat.opacity = alpha;
      sg.innerMat.opacity = alpha * 0.92;
    }

    // Decay micro-shake
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.45);
  }

  dispose() {
    const clearGroupOrMesh = (obj) => {
      if (!obj) return;
      this.scene.remove(obj);
      const seenGeo = new Set();
      const seenMat = new Set();
      obj.traverse?.((c) => {
        if (!c.isMesh) return;
        if (c.geometry && c.geometry !== this.dustGeo && c.geometry !== this.sparkGeo && c.geometry !== this.soulGeo && !seenGeo.has(c.geometry)) {
          seenGeo.add(c.geometry);
          c.geometry.dispose();
        }
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        for (const m of mats) {
          if (m && !seenMat.has(m)) {
            seenMat.add(m);
            m.dispose();
          }
        }
      });
    };
    for (const p of this.particles) clearGroupOrMesh(p.mesh);
    for (const r of this.rings) clearGroupOrMesh(r.mesh);
    for (const b of this.beams) clearGroupOrMesh(b.mesh);
    for (const s of this.slashArcs) clearGroupOrMesh(s.mesh);
    for (const pr of this.projectiles) clearGroupOrMesh(pr.group);
    for (const pl of this.pillars) clearGroupOrMesh(pl.group);
    for (const sg of this.sigils) clearGroupOrMesh(sg.group);
    this.particles = [];
    this.rings = [];
    this.beams = [];
    this.slashArcs = [];
    this.projectiles = [];
    this.pillars = [];
    this.sigils = [];
    this.dustGeo?.dispose();
    this.sparkGeo?.dispose();
    this.soulGeo?.dispose();
    this.softTex?.dispose();
    this.slashTex?.dispose();
  }
}


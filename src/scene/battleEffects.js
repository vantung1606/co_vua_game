import * as THREE from 'three';
import { createSoftParticleTexture } from './textures.js';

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

  spawnSlashArc(pos, yaw, color = '#fde047', radius = 1.15) {
    const geo = new THREE.TorusGeometry(radius, 0.085, 8, 24, Math.PI * 1.15);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const arc = new THREE.Mesh(geo, mat);
    arc.position.set(pos.x, pos.y, pos.z);
    arc.rotation.set(Math.PI * 0.36, yaw, 0);
    this.scene.add(arc);
    this.slashArcs.push({ mesh: arc, life: 0, maxLife: 0.28, spin: 8.5 });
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

  /** Fast crisp double-X slash arcs for Pawn combo strikes! */
  spawnCrossSlash(pos, yaw, color = '#38bdf8', radius = 1.05) {
    this.spawnSlashArc(pos, yaw, color, radius);
    const geo = new THREE.TorusGeometry(radius * 0.95, 0.07, 8, 22, Math.PI * 1.05);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const arc = new THREE.Mesh(geo, mat);
    arc.position.set(pos.x, pos.y + 0.05, pos.z);
    arc.rotation.set(-Math.PI * 0.34, yaw + Math.PI * 0.18, Math.PI * 0.22);
    this.scene.add(arc);
    this.slashArcs.push({ mesh: arc, life: 0, maxLife: 0.26, spin: -9.5 });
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
   * Custom 3D traveling kiếm khí (sword-wave projectile):
   * - 'rook': huge roaring horizontal ground-cleaving blade wave kicking up dust
   * - 'horse': sharp horned crescent lightning wave arcing overhead
   * - 'queen': sleek spinning luminous crescent starlight blade
   */
  spawnSwordWave(from, to, color = '#38bdf8', { style = 'rook', duration = 0.42, curveSide = 0, arcLift = 0, delay = 0 } = {}) {
    const group = new THREE.Group();
    let bladeGeo;
    let coreGeo;
    let yBase = 0.78;

    if (style === 'rook') {
      // Wide roaring horizontal ground-cleaver wave (apex centered on +Z forward!)
      const arc = Math.PI * 0.92;
      bladeGeo = new THREE.TorusGeometry(1.12, 0.14, 8, 22, arc);
      bladeGeo.rotateZ((Math.PI - arc) * 0.5);
      bladeGeo.rotateX(Math.PI / 2);
      const cArc = Math.PI * 0.84;
      coreGeo = new THREE.TorusGeometry(1.12, 0.055, 6, 18, cArc);
      coreGeo.rotateZ((Math.PI - cArc) * 0.5);
      coreGeo.rotateX(Math.PI / 2);
      yBase = 0.52;
    } else if (style === 'horse') {
      // Tall sharp vertical crescent cavalry lance-wave (apex on +Z, wings vertical ±Y!)
      const arc = Math.PI * 1.02;
      bladeGeo = new THREE.TorusGeometry(0.95, 0.11, 8, 22, arc);
      bladeGeo.rotateZ((Math.PI - arc) * 0.5);
      bladeGeo.rotateX(Math.PI / 2);
      bladeGeo.rotateZ(Math.PI / 2);
      const cArc = Math.PI * 0.94;
      coreGeo = new THREE.TorusGeometry(0.95, 0.045, 6, 18, cArc);
      coreGeo.rotateZ((Math.PI - cArc) * 0.5);
      coreGeo.rotateX(Math.PI / 2);
      coreGeo.rotateZ(Math.PI / 2);
      yBase = 1.05;
    } else {
      // Sleek spinning Queen starlight kiếm khí (apex on +Z, spins around Z in flight!)
      const arc = Math.PI * 1.12;
      bladeGeo = new THREE.TorusGeometry(0.84, 0.075, 8, 20, arc);
      bladeGeo.rotateZ((Math.PI - arc) * 0.5);
      bladeGeo.rotateX(Math.PI / 2);
      const cArc = Math.PI * 1.0;
      coreGeo = new THREE.TorusGeometry(0.84, 0.032, 6, 16, cArc);
      coreGeo.rotateZ((Math.PI - cArc) * 0.5);
      coreGeo.rotateX(Math.PI / 2);
      yBase = 1.12;
    }

    const bladeMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    group.add(new THREE.Mesh(bladeGeo, bladeMat), new THREE.Mesh(coreGeo, coreMat));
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

    // Update blade slash arcs
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      const s = this.slashArcs[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        this.slashArcs.splice(i, 1);
        continue;
      }
      const t = s.life / s.maxLife;
      s.mesh.rotation.z += s.spin * dt;
      s.mesh.scale.setScalar(0.85 + t * 0.45);
      s.mesh.material.opacity = (1 - t) * 0.95;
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
        pr.group.traverse((c) => {
          if (c.isMesh) {
            c.geometry?.dispose();
            c.material?.dispose();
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
}


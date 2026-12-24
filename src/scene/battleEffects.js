import * as THREE from 'three';
import { createSoftParticleTexture } from './textures.js';

export class BattleEffects {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.rings = [];
    this.beams = [];
    this.slashArcs = [];
    this.softTex = createSoftParticleTexture();
    this.shakeIntensity = 0;
  }

  addShake(amount) {
    this.shakeIntensity = Math.min(0.45, this.shakeIntensity + amount);
  }

  spawnDust(pos, count = 12, spread = 0.55) {
    const geo = new THREE.SphereGeometry(0.11, 6, 5);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#d8c89e' : '#b7aa83',
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const m = new THREE.Mesh(geo, mat);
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
    const geo = new THREE.OctahedronGeometry(0.065, 0);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#ffffff' : color,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(geo, mat);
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
    const geo = new THREE.PlaneGeometry(0.24, 0.24);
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
      const m = new THREE.Mesh(geo, mat);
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
    this.spawnSparks(end, color, 28);
    this.spawnShockwave(new THREE.Vector3(to.x, 0, to.z), color, 2.5);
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

    // Update magic beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.scene.remove(b.mesh);
        this.beams.splice(i, 1);
        continue;
      }
      const t = b.life / b.maxLife;
      const shrink = 1 - t * 0.7;
      b.mesh.scale.set(shrink, shrink, 1);
      b.mesh.material.opacity = (1 - t) * 0.95;
    }

    // Decay micro-shake
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.45);
  }
}


import * as THREE from 'three';

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function resetWarriorPose(piece) {
  const { type, rig, facing, color, isGlb } = piece.userData;
  facing.rotation.y = color === 'w' ? 0 : Math.PI;
  facing.rotation.x = 0;
  facing.rotation.z = 0;
  facing.position.set(0, 0, 0);
  facing.scale.set(1, 1, 1);
  if (isGlb || !rig) return;

  const b = rig.bodyPivot;
  b.rotation.set(0, 0, 0);
  if (type === 'n') {
    b.position.set(0, 0.62, 0.06);
    rig.leftLeg.rotation.set(0.18, 0, -0.18);
    rig.rightLeg.rotation.set(0.18, 0, 0.18);
    rig.rightArm.rotation.set(-0.22, 0, 0.1);
    rig.rightForearm.rotation.set(-0.52, 0, 0);
    rig.leftArm.rotation.set(-0.48, 0.15, -0.12);
    rig.leftForearm.rotation.set(-0.62, 0, 0);
    if (rig.horse) {
      rig.horse.group.rotation.set(0, 0, 0);
      rig.horse.group.position.set(0, 0, 0);
      Object.values(rig.horse.legs).forEach((l) => l.rotation.set(0, 0, 0));
    }
  } else {
    b.position.set(0, 0, 0);
    rig.leftLeg.rotation.set(0, 0, 0);
    rig.rightLeg.rotation.set(0, 0, 0);
    rig.torsoPivot.rotation.set(0, 0, 0);
    rig.headPivot.rotation.set(0, 0, 0);
    if (type === 'p' || type === 'r') {
      rig.leftArm.rotation.set(-0.35, 0.25, -0.18);
      rig.leftForearm.rotation.set(-0.55, 0, 0);
    } else if (type === 'k' || type === 'q') {
      rig.leftArm.rotation.set(-0.42, 0.1, -0.16);
      rig.leftForearm.rotation.set(-0.58, 0, 0);
    } else {
      rig.leftArm.rotation.set(-0.18, 0, -0.12);
      rig.leftForearm.rotation.set(-0.25, 0, 0);
    }
    rig.rightArm.rotation.set(type === 'r' ? -0.38 : -0.28, 0, 0.14);
    rig.rightForearm.rotation.set(type === 'b' ? -0.62 : -0.48, 0, 0);
  }
}

export function updateWarriorIdle(piece, time) {
  if (piece.userData.animating || piece.userData.fallen) return;
  const { rig, type, phase, isGlb, hasRiggedClips, facing } = piece.userData;
  if (isGlb) {
    if (hasRiggedClips) return;
    const breath = Math.sin(time * 1.9 + phase);
    facing.scale.set(1 - breath * 0.004, 1 + breath * 0.011, 1 - breath * 0.004);
    facing.rotation.z = Math.sin(time * 1.05 + phase) * 0.016;
    facing.rotation.x = breath * 0.012;
    return;
  }
  if (!rig) return;

  const breath = Math.sin(time * 2.1 + phase);
  if (type === 'n' && rig.horse) {
    rig.horse.headGroup.rotation.x = Math.sin(time * 1.4 + phase) * 0.06;
    rig.horse.tailPivot.rotation.z = Math.sin(time * 2.6 + phase) * 0.18;
    rig.torsoPivot.rotation.x = breath * 0.025;
  } else {
    rig.torsoPivot.rotation.x = breath * 0.028;
    rig.headPivot.rotation.y = Math.sin(time * 0.8 + phase) * 0.09;
    rig.rightArm.rotation.z = 0.14 + breath * 0.03;
  }
  if (rig.capePivot) {
    rig.capePivot.rotation.x = 0.12 + Math.sin(time * 2.7 + phase) * 0.14 + Math.sin(time * 4.2 + phase) * 0.04;
  }
  if (type === 'b' && rig.weapon?.userData?.orb) {
    rig.weapon.userData.orb.rotation.y = time * 2.2 + phase;
    rig.weapon.userData.orb.position.y = 1.36 + Math.sin(time * 3.1 + phase) * 0.035;
  }
}

export class CombatAnimator {
  constructor({ effects, sound, glbManager, onCameraFocus, onCameraRelease, onBattleBanner }) {
    this.effects = effects;
    this.sound = sound;
    this.glbManager = glbManager;
    this.onCameraFocus = onCameraFocus;
    this.onCameraRelease = onCameraRelease;
    this.onBattleBanner = onBattleBanner;
    this.speedMode = 'cinematic'; // 'cinematic' | 'fast' | 'instant'
  }

  getSpeedScale() {
    if (this.speedMode === 'fast') return 0.5;
    if (this.speedMode === 'instant') return 0.15;
    return 1;
  }

  animateTween(durationMs, onStep) {
    const dur = Math.max(40, durationMs * this.getSpeedScale());
    return new Promise((resolve) => {
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / dur);
        onStep(t);
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
  }

  faceToward(piece, targetPos) {
    const dx = targetPos.x - piece.position.x;
    const dz = targetPos.z - piece.position.z;
    // Local forward for warrior mesh is -Z, so yaw = atan2(-dx, -dz)
    const yaw = Math.atan2(-dx, -dz);
    piece.userData.facing.rotation.y = yaw;
    return yaw;
  }

  async walkTo(piece, startPos, endPos, durationMs = 520, hopHeight = 0) {
    const { rig, heroRig, type, isGlb, hasRiggedClips, facing } = piece.userData;
    const isKnight = type === 'n';
    let lastDust = 0;

    if (isGlb && hasRiggedClips) this.glbManager?.playAction(piece, 'move', 0.16);
    if (isKnight) this.sound.playHoofGallop();
    else this.sound.playFootstep(type === 'r' || type === 'k');

    await this.animateTween(durationMs, (t) => {
      const e = easeInOutQuad(t);
      piece.position.x = THREE.MathUtils.lerp(startPos.x, endPos.x, e);
      piece.position.z = THREE.MathUtils.lerp(startPos.z, endPos.z, e);
      piece.position.y = Math.sin(t * Math.PI) * hopHeight;

      if (heroRig) {
        const stride = Math.sin(t * Math.PI * 5);
        heroRig.setBonePose(heroRig.upperLegL, stride * 0.55, 0, 0);
        heroRig.setBonePose(heroRig.upperLegR, -stride * 0.55, 0, 0);
        heroRig.setBonePose(heroRig.lowerLegL, Math.max(0, -stride) * 0.45, 0, 0);
        heroRig.setBonePose(heroRig.lowerLegR, Math.max(0, stride) * 0.45, 0, 0);
        heroRig.setBonePose(heroRig.torso, 0.10, 0, 0);
        heroRig.setBonePose(heroRig.upperArmR, -1.05 - stride * 0.25, 0.18, -0.18);
        heroRig.setBonePose(heroRig.upperArmL, -1.20 + stride * 0.25, -0.08, 0.12);
        if (heroRig.cape) heroRig.cape.rotation.x = 0.45 + Math.sin(t * 14) * 0.12;
      } else if (isGlb && !hasRiggedClips) {
        const stride = Math.sin(t * Math.PI * (isKnight ? 5 : 4));
        facing.rotation.x = isKnight ? -0.16 + Math.sin(t * Math.PI * 2) * 0.12 : -0.12;
        facing.rotation.z = isKnight ? stride * 0.045 : stride * 0.065;
        facing.position.y = Math.abs(stride) * (isKnight ? 0.11 : 0.055);
      } else if (!isGlb && rig) {
        const stride = Math.sin(t * Math.PI * (isKnight ? 6 : 5));
        if (isKnight && rig.horse) {
          rig.horse.legs.fl.rotation.x = stride * 0.65;
          rig.horse.legs.br.rotation.x = stride * 0.65;
          rig.horse.legs.fr.rotation.x = -stride * 0.65;
          rig.horse.legs.bl.rotation.x = -stride * 0.65;
          rig.horse.group.position.y = Math.abs(Math.sin(t * Math.PI * 3)) * 0.14;
          rig.horse.group.rotation.x = Math.sin(t * Math.PI * 6) * 0.08;
        } else {
          rig.leftLeg.rotation.x = stride * 0.55;
          rig.rightLeg.rotation.x = -stride * 0.55;
          rig.torsoPivot.rotation.x = 0.12;
          rig.leftArm.rotation.x = -0.35 - stride * 0.25;
          rig.rightArm.rotation.x = -0.35 + stride * 0.25;
          rig.bodyPivot.position.y = Math.abs(stride) * 0.05;
        }
        if (rig.capePivot) {
          rig.capePivot.rotation.x = 0.58 + Math.sin(t * 14) * 0.12;
        }
      }
      if (t - lastDust > 0.28) {
        lastDust = t;
        this.effects.spawnDust(piece.position, 4, 0.35);
      }
    });

    if (isGlb && hasRiggedClips) this.glbManager?.playAction(piece, 'idle', 0.18);
    facing.position.y = 0;
    facing.rotation.x = 0;
    facing.rotation.z = 0;
    piece.position.y = 0;
  }

  async playMove(piece, fromPos, toPos) {
    piece.userData.animating = true;
    const isKnight = piece.userData.type === 'n';
    this.faceToward(piece, toPos);
    await this.walkTo(piece, fromPos, toPos, isKnight ? 620 : 480, isKnight ? 0.55 : 0.08);
    resetWarriorPose(piece);
    piece.userData.animating = false;
  }

  async playBattleCapture(attacker, defender, fromPos, toPos, attackerLabel, defenderLabel) {
    attacker.userData.animating = true;
    defender.userData.animating = true;

    const type = attacker.userData.type;
    const pal = attacker.userData.palette;
    const aRig = attacker.userData.rig;
    const dRig = defender.userData.rig;
    const speed = this.getSpeedScale();

    // Face each other dramatically
    const atkYaw = this.faceToward(attacker, toPos);
    this.faceToward(defender, fromPos);

    // Compute midpoint / battle duel camera target
    const dir = new THREE.Vector3().subVectors(toPos, fromPos);
    const dist = dir.length();
    dir.normalize();
    const stopPos =
      type === 'b'
        ? fromPos.clone()
        : toPos.clone().addScaledVector(dir, -(type === 'n' ? 1.55 : type === 'r' ? 1.25 : 1.1));

    const sidePerp = new THREE.Vector3(-dir.z, 0, dir.x);
    const camTarget = type === 'b'
      ? fromPos.clone().lerp(toPos, 0.5).add(new THREE.Vector3(0, 1.0, 0))
      : toPos.clone().add(new THREE.Vector3(0, 1.05, 0));
    const camPos = camTarget.clone()
      .addScaledVector(sidePerp, type === 'b' ? 5.6 : 4.2)
      .addScaledVector(dir, type === 'b' ? -1.2 : -2.2)
      .add(new THREE.Vector3(0, type === 'b' ? 2.4 : 1.55, 0));

    if (this.speedMode === 'cinematic') {
      this.onCameraFocus?.(camPos, camTarget);
      this.onBattleBanner?.(`${attackerLabel} ⚔ ${defenderLabel}`);
    }

    // GLB combat path (supports native AnimationMixer clips AND live skeleton bone duels on King/Queen/Bishop!)
    if (attacker.userData.isGlb) {
      const aFacing = attacker.userData.facing;
      const dFacing = defender.userData.facing;
      const heroRig = attacker.userData.heroRig;
      const hasRigged = attacker.userData.hasRiggedClips;

      if (hasRigged) {
        if (type !== 'b') {
          await this.walkTo(attacker, fromPos, stopPos, Math.max(240, Math.min(620, dist * 135)), type === 'n' ? 0.3 : 0.05);
        }
        this.glbManager?.playAction(attacker, 'attack', 0.1);
        if (type === 'b') {
          this.sound.playMagicCast();
          await wait(Math.max(80, 320 * speed));
          this.effects.spawnMagicBeam(fromPos, toPos, pal.magic);
          this.sound.playMagicImpact();
        } else {
          await wait(Math.max(60, 300 * speed));
          const impactPos = toPos.clone().add(new THREE.Vector3(0, 1.05, 0));
          this.effects.spawnSlashArc(impactPos, atkYaw, pal.magic, type === 'r' ? 1.4 : 1.2);
          this.effects.spawnSparks(impactPos, pal.magic, 30);
          this.effects.spawnShockwave(toPos, pal.magic, type === 'r' ? 3.5 : 2.6);
          if (type === 'r' || type === 'n') this.effects.spawnDust(toPos, 14, 0.7);
          this.sound.playWeaponClash(type);
        }
      } else if (heroRig && type === 'b') {
        // BISHOP (Witch): real skeletal staff raise + arcane beam!
        this.sound.playMagicCast();
        await this.animateTween(440, (t) => {
          const e = easeOutCubic(t);
          heroRig.setBonePose(heroRig.upperArmR, -1.05, 0.25, 1.05 * e - 0.26 * (1 - e));
          heroRig.setBonePose(heroRig.lowerArmR, 0, 0, 0.25);
          heroRig.setBonePose(heroRig.torso, -0.14 * e, 0, 0);
          if (heroRig.orb) heroRig.orb.scale.setScalar(1 + e * 1.15);
        });
        this.effects.spawnMagicBeam(fromPos, toPos, pal.magic);
        this.sound.playMagicImpact();
        await wait(Math.max(30, 80 * speed));
        if (heroRig.orb) heroRig.orb.scale.setScalar(1);
      } else if (heroRig && type === 'q') {
        // QUEEN (Medieval): spinning sword slash with real bone swing!
        await this.walkTo(attacker, fromPos, stopPos, Math.max(240, Math.min(580, dist * 125)), 0.20);
        await this.animateTween(380, (t) => {
          aFacing.rotation.y = atkYaw + t * Math.PI * 2;
          attacker.position.y = Math.sin(t * Math.PI) * 0.65;
          heroRig.setBonePose(heroRig.upperArmR, -0.45, 0.35, 0.85);
          heroRig.setBonePose(heroRig.lowerArmR, 0, 0, 0.25);
          if (heroRig.cape) heroRig.cape.rotation.x = 0.88;
        });
        attacker.position.y = 0;
        aFacing.rotation.y = atkYaw;
        const strikeCenter = toPos.clone().add(new THREE.Vector3(0, 1.1, 0));
        this.effects.spawnSlashArc(strikeCenter, atkYaw, pal.magic, 1.38);
        this.effects.spawnSparks(strikeCenter, pal.magic, 34);
        this.effects.spawnShockwave(toPos, pal.magic, 3.0);
        this.sound.playWeaponClash('q');
      } else if (heroRig && type === 'k') {
        // KING: majestic bone-rigged overhead greatsword execution!
        await this.walkTo(attacker, fromPos, stopPos, Math.max(220, Math.min(520, dist * 145)), 0.04);
        await this.animateTween(320, (t) => {
          const e = easeOutCubic(t);
          heroRig.setBonePose(heroRig.upperArmR, -1.10, 0.15, THREE.MathUtils.lerp(-0.18, 1.45, e));
          heroRig.setBonePose(heroRig.torso, -0.16 * e, 0, 0);
        });
        await this.animateTween(150, (t) => {
          const e = t * t;
          heroRig.setBonePose(heroRig.upperArmR, THREE.MathUtils.lerp(-1.10, -0.15, e), 0.15, THREE.MathUtils.lerp(1.45, -0.55, e));
          heroRig.setBonePose(heroRig.torso, THREE.MathUtils.lerp(-0.16, 0.32, e), 0, 0);
        });
        const strikeCenter = toPos.clone().add(new THREE.Vector3(0, 1.05, 0));
        this.effects.spawnSlashArc(strikeCenter, atkYaw, '#fde047', 1.25);
        this.effects.spawnSparks(strikeCenter, '#fef08a', 28);
        this.effects.spawnShockwave(toPos, '#fde047', 2.8);
        this.sound.playWeaponClash('k');
      } else {
        await this.walkTo(attacker, fromPos, stopPos, Math.max(220, Math.min(520, dist * 145)), 0.05);
        const strikeCenter = toPos.clone().add(new THREE.Vector3(0, 1.05, 0));
        this.effects.spawnSlashArc(strikeCenter, atkYaw, pal.magic, 1.0);
        this.effects.spawnSparks(strikeCenter, '#fef08a', 22);
        this.sound.playWeaponClash(type);
      }

      this.effects.addShake(type === 'r' ? 0.38 : 0.28);
      await wait(Math.max(25, 85 * speed));
      await this.playDefenderDeath(defender, toPos, dir, pal.magic);
      await this.walkTo(attacker, attacker.position.clone(), toPos, type === 'b' ? 420 : 250, type === 'b' ? 0.12 : 0.05);
      if (hasRigged) this.glbManager?.playAction(attacker, 'idle', 0.2);
      resetWarriorPose(attacker);
      attacker.userData.animating = false;
      if (this.speedMode === 'cinematic') {
        await wait(140 * speed);
        this.onBattleBanner?.(null);
        this.onCameraRelease?.();
      }
      return;
    }

    // 1. Unique Attack Choreography (procedural fallback)
    if (type === 'b') {
      // BISHOP: Ranged radiant/crimson energy beam across the steppe!
      this.sound.playMagicCast();
      await this.animateTween(420, (t) => {
        aRig.rightArm.rotation.x = THREE.MathUtils.lerp(-0.28, -1.85, easeOutCubic(t));
        aRig.rightForearm.rotation.x = THREE.MathUtils.lerp(-0.65, -0.1, t);
        aRig.torsoPivot.rotation.x = -0.16 * t;
        dRig.leftArm.rotation.x = -0.85 * t; // braces against incoming spell
        if (aRig.weapon?.userData?.orb) {
          aRig.weapon.userData.orb.scale.setScalar(1 + t * 1.45);
        }
      });

      this.effects.spawnMagicBeam(fromPos, toPos, pal.magic);
      this.sound.playMagicImpact();
      this.effects.addShake(0.28);

      // Hit-stop impact flash
      await wait(Math.max(25, 75 * speed));
      if (aRig.weapon?.userData?.orb) {
        aRig.weapon.userData.orb.scale.setScalar(1);
      }
      await this.playDefenderDeath(defender, toPos, dir, pal.magic);
      // Glide smoothly to conquered square
      await this.walkTo(attacker, fromPos, toPos, 460, 0.12);
    } else if (type === 'n') {
      // KNIGHT: Horse rears high, thunders forward, couched-lance impact!
      this.sound.playHoofGallop();
      await this.animateTween(360, (t) => {
        const rear = Math.sin(t * Math.PI);
        aRig.horse.group.rotation.x = -rear * 0.52;
        aRig.horse.group.position.y = rear * 0.25;
        aRig.horse.legs.fl.rotation.x = -rear * 0.85;
        aRig.horse.legs.fr.rotation.x = -rear * 0.85;
        aRig.rightArm.rotation.x = -0.55 - rear * 0.4;
      });
      this.effects.spawnDust(fromPos, 10, 0.55);

      await this.walkTo(attacker, fromPos, stopPos, Math.max(260, Math.min(680, dist * 130)), 0.35);

      // Impact thrust!
      await this.animateTween(180, (t) => {
        aRig.rightArm.rotation.x = THREE.MathUtils.lerp(-0.4, -1.15, easeOutCubic(t));
        aRig.torsoPivot.rotation.x = 0.24 * t;
      });
      const impactPos = toPos.clone().add(new THREE.Vector3(0, 1.05, 0));
      this.sound.playWeaponClash('n');
      this.effects.spawnSparks(impactPos, pal.magic, 30);
      this.effects.spawnShockwave(toPos, pal.magic, 2.4);
      this.effects.spawnDust(toPos, 14, 0.7);
      this.effects.addShake(0.32);

      await wait(Math.max(25, 85 * speed));
      await this.playDefenderDeath(defender, toPos, dir, pal.magic);
      await this.walkTo(attacker, stopPos, toPos, 280, 0.1);
    } else if (type === 'r') {
      // ROOK: Heavy armored march, colossal overhead halberd slam + ground shockwave!
      await this.walkTo(attacker, fromPos, stopPos, Math.max(300, Math.min(720, dist * 155)), 0.06);

      // Wind-up raise overhead
      await this.animateTween(360, (t) => {
        const e = easeOutCubic(t);
        aRig.rightArm.rotation.x = THREE.MathUtils.lerp(-0.38, -2.35, e);
        aRig.rightForearm.rotation.x = THREE.MathUtils.lerp(-0.5, -0.15, e);
        aRig.torsoPivot.rotation.x = -0.24 * e;
        aRig.bodyPivot.position.y = Math.sin(t * Math.PI) * 0.28;
        dRig.leftArm.rotation.x = -1.1 * e;
      });

      // Massive downward slam!
      await this.animateTween(140, (t) => {
        const e = t * t;
        aRig.rightArm.rotation.x = THREE.MathUtils.lerp(-2.35, -0.55, e);
        aRig.torsoPivot.rotation.x = THREE.MathUtils.lerp(-0.24, 0.36, e);
      });
      this.sound.playWeaponClash('r');
      this.effects.spawnShockwave(toPos, pal.magic, 3.6);
      this.effects.spawnDust(toPos, 18, 0.9);
      this.effects.spawnSparks(toPos.clone().add(new THREE.Vector3(0, 0.9, 0)), '#fef08a', 26);
      this.effects.addShake(0.38);

      await wait(Math.max(30, 95 * speed));
      await this.playDefenderDeath(defender, toPos, dir, pal.magic);
      await this.walkTo(attacker, stopPos, toPos, 260, 0);
    } else if (type === 'q') {
      // QUEEN: Blazing spinning leap-slash with radiant blade trail arc!
      await this.walkTo(attacker, fromPos, stopPos, Math.max(260, Math.min(620, dist * 130)), 0.22);

      await this.animateTween(380, (t) => {
        attacker.userData.facing.rotation.y = atkYaw + t * Math.PI * 2;
        attacker.position.y = Math.sin(t * Math.PI) * 0.72;
        aRig.rightArm.rotation.set(-1.3, 0, 0.65);
        aRig.rightForearm.rotation.x = -0.1;
        aRig.capePivot.rotation.x = 0.85;
      });
      attacker.position.y = 0;
      attacker.userData.facing.rotation.y = atkYaw;

      const strikeCenter = toPos.clone().add(new THREE.Vector3(0, 1.12, 0));
      this.effects.spawnSlashArc(strikeCenter, atkYaw, pal.magic, 1.35);
      this.effects.spawnSparks(strikeCenter, pal.magic, 32);
      this.effects.spawnShockwave(toPos, pal.magic, 3.0);
      this.sound.playWeaponClash('q');
      this.effects.addShake(0.3);

      await wait(Math.max(25, 80 * speed));
      await this.playDefenderDeath(defender, toPos, dir, pal.magic);
      await this.walkTo(attacker, stopPos, toPos, 250, 0);
    } else if (type === 'k') {
      // KING: Majestic stride & gilded war-sword execution!
      await this.walkTo(attacker, fromPos, stopPos, 380, 0);
      await this.animateTween(340, (t) => {
        aRig.rightArm.rotation.x = THREE.MathUtils.lerp(-0.28, -2.1, easeOutCubic(t));
        aRig.torsoPivot.rotation.x = -0.18 * t;
      });
      await this.animateTween(150, (t) => {
        aRig.rightArm.rotation.x = THREE.MathUtils.lerp(-2.1, -0.75, t * t);
        aRig.torsoPivot.rotation.x = THREE.MathUtils.lerp(-0.18, 0.3, t);
      });
      const strikeCenter = toPos.clone().add(new THREE.Vector3(0, 1.1, 0));
      this.effects.spawnSlashArc(strikeCenter, atkYaw, '#fde047', 1.1);
      this.effects.spawnSparks(strikeCenter, '#fde047', 24);
      this.effects.spawnShockwave(toPos, '#fde047', 2.8);
      this.sound.playWeaponClash('k');
      this.effects.addShake(0.28);

      await wait(Math.max(25, 85 * speed));
      await this.playDefenderDeath(defender, toPos, dir, pal.magic);
      await this.walkTo(attacker, stopPos, toPos, 240, 0);
    } else {
      // PAWN: Agile dash, shield bash & piercing spear thrust!
      await this.walkTo(attacker, fromPos, stopPos, Math.max(220, Math.min(480, dist * 160)), 0.05);
      // Defender raises guard
      await this.animateTween(220, (t) => {
        aRig.rightArm.rotation.x = THREE.MathUtils.lerp(-0.28, 0.45, easeOutCubic(t));
        aRig.leftArm.rotation.x = -0.95 * t;
        dRig.leftArm.rotation.x = -0.95 * t;
        dRig.torsoPivot.rotation.x = -0.1 * t;
      });
      // Spear thrust forward!
      await this.animateTween(120, (t) => {
        aRig.rightArm.rotation.x = THREE.MathUtils.lerp(0.45, -1.35, t);
        aRig.torsoPivot.rotation.x = 0.28 * t;
        attacker.position.x = THREE.MathUtils.lerp(stopPos.x, stopPos.x + dir.x * 0.35, t);
        attacker.position.z = THREE.MathUtils.lerp(stopPos.z, stopPos.z + dir.z * 0.35, t);
      });
      this.sound.playWeaponClash('p');
      this.effects.spawnSparks(toPos.clone().add(new THREE.Vector3(0, 1.0, 0)), '#fef08a', 20);
      this.effects.spawnDust(toPos, 8, 0.45);
      this.effects.addShake(0.2);

      await wait(Math.max(20, 70 * speed));
      await this.playDefenderDeath(defender, toPos, dir, pal.magic);
      await this.walkTo(attacker, attacker.position.clone(), toPos, 230, 0);
    }

    resetWarriorPose(attacker);
    attacker.userData.animating = false;

    if (this.speedMode === 'cinematic') {
      await wait(140 * speed);
      this.onBattleBanner?.(null);
      this.onCameraRelease?.();
    }
  }

  async playDefenderDeath(defender, originPos, knockDir, dissolveColor) {
    const facing = defender.userData.facing;
    defender.userData.fallen = true;
    if (defender.userData.badge) defender.userData.badge.visible = false;

    this.sound.playFall();
    if (defender.userData.isGlb && defender.userData.actions?.death) {
      this.glbManager?.playAction(defender, 'death', 0.12);
      await wait(Math.max(120, 680 * this.getSpeedScale()));
      this.effects.spawnDust(defender.position, 10, 0.55);
      this.effects.spawnSoulDissolve(defender.position, dissolveColor, 26);
      await this.animateTween(360, (t) => {
        const s = Math.max(0.01, 1 - easeInOutQuad(t));
        defender.scale.set(s, s, s);
      });
      return;
    }
    const pushTarget = originPos.clone().addScaledVector(knockDir, 0.65);

    // Recoil backward & collapse flat onto the steppe grass
    await this.animateTween(540, (t) => {
      const e = easeOutCubic(t);
      defender.position.x = THREE.MathUtils.lerp(originPos.x, pushTarget.x, e);
      defender.position.z = THREE.MathUtils.lerp(originPos.z, pushTarget.z, e);
      facing.rotation.x = -e * (Math.PI * 0.48);
      facing.position.y = Math.sin(t * Math.PI) * 0.24 - e * 0.04;
    });

    this.effects.spawnDust(defender.position, 10, 0.55);
    this.effects.spawnSoulDissolve(defender.position, dissolveColor, 26);

    // Scale softly out as soul dissolves into steppe wind
    await this.animateTween(360, (t) => {
      const s = Math.max(0.01, 1 - easeInOutQuad(t));
      defender.scale.set(s, s, s);
    });
  }

  async playKingDefeat(king) {
    king.userData.fallen = true;
    if (king.userData.badge) king.userData.badge.visible = false;
    const facing = king.userData.facing;
    const rig = king.userData.rig;
    this.sound.playFall();
    if (king.userData.isGlb && king.userData.actions?.death) {
      this.glbManager?.playAction(king, 'death', 0.15);
      await wait(950);
    } else if (rig) {
      await this.animateTween(1100, (t) => {
        const e = easeOutCubic(t);
        rig.bodyPivot.position.y = THREE.MathUtils.lerp(0, -0.22, e);
        rig.torsoPivot.rotation.x = e * 0.48;
        facing.rotation.x = -e * 1.38;
      });
    } else {
      await this.animateTween(1100, (t) => {
        facing.rotation.x = -easeOutCubic(t) * 1.38;
      });
    }
    this.effects.spawnDust(king.position, 16, 0.8);
    this.effects.spawnSoulDissolve(king.position, '#facc15', 38);
  }
}


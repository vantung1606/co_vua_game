import * as THREE from 'three';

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
  if (piece.userData.fallen) return;
  // Gently spin & float the royal Queen halo around its measured anchor Y!
  if (piece.userData.queenHalo) {
    const h = piece.userData.queenHalo;
    h.rotation.z = time * 0.85 + piece.userData.phase;
    const baseY = h.userData.baseY ?? 1.25;
    h.position.y = baseY + Math.sin(time * 2.2 + piece.userData.phase) * 0.04;
  }
  if (piece.userData.animating) return;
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
  constructor({ effects, sound, glbManager, onCameraFocus, onCameraRelease, onBattleBanner, onBattleMood }) {
    this.effects = effects;
    this.sound = sound;
    this.glbManager = glbManager;
    this.onCameraFocus = onCameraFocus;
    this.onCameraRelease = onCameraRelease;
    this.onBattleBanner = onBattleBanner;
    this.onBattleMood = onBattleMood;
    this.speedMode = 'cinematic'; // 'cinematic' | 'fast' | 'instant'
    this.activeTweens = [];
    this.activeTimers = [];
    this.cancelledEpoch = 0;
  }

  cancelAll() {
    this.cancelledEpoch += 1;
    const tweens = this.activeTweens.splice(0, this.activeTweens.length);
    for (const tw of tweens) {
      tw.resolve?.(false);
    }
    const timers = this.activeTimers.splice(0, this.activeTimers.length);
    for (const tm of timers) {
      tm.resolve?.(false);
    }
    this.onBattleMood?.(false);
    this.onBattleBanner?.(null);
  }

  getSpeedScale() {
    if (this.speedMode === 'fast') return 0.5;
    if (this.speedMode === 'instant') return 0.15;
    return 1;
  }

  /** Frame-synced tween driven by main animate(dt) loop — zero phase jitter! */
  animateTween(durationMs, onStep) {
    const dur = Math.max(0.04, (durationMs * this.getSpeedScale()) / 1000);
    return new Promise((resolve) => {
      this.activeTweens.push({ elapsed: 0, dur, onStep, resolve });
    });
  }

  /** Frame-synced delay driven by main animate(dt) loop (stays in lockstep with game render!). */
  waitMs(ms) {
    const dur = Math.max(0.016, ms / 1000);
    return new Promise((resolve) => {
      this.activeTimers.push({ elapsed: 0, dur, resolve });
    });
  }

  update(dt) {
    for (let i = this.activeTweens.length - 1; i >= 0; i--) {
      const tw = this.activeTweens[i];
      tw.elapsed += dt;
      const t = Math.min(1, tw.elapsed / tw.dur);
      tw.onStep(t);
      if (t >= 1) {
        this.activeTweens.splice(i, 1);
        tw.resolve(true);
      }
    }
    for (let i = this.activeTimers.length - 1; i >= 0; i--) {
      const tm = this.activeTimers[i];
      tm.elapsed += dt;
      if (tm.elapsed >= tm.dur) {
        this.activeTimers.splice(i, 1);
        tm.resolve(true);
      }
    }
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
    const { rig, heroRig, type, isGlb, hasRiggedClips, facing, palette } = piece.userData;
    const isKnight = type === 'n';
    const isQueen = type === 'q';
    const isBishop = type === 'b';
    const isRook = type === 'r';
    const isKing = type === 'k';
    const baseYaw = facing.rotation.y;
    let lastDust = 0;

    if (isGlb && hasRiggedClips) this.glbManager?.playAction(piece, 'move', 0.14);
    if (isKnight) this.sound.playHoofGallop();
    else this.sound.playFootstep(isRook || isKing);

    // Quick playful squash anticipation crouch before bouncing off!
    await this.animateTween(70, (t) => {
      const sq = Math.sin(t * Math.PI);
      facing.scale.set(1 + sq * 0.11, 1 - sq * 0.13, 1 + sq * 0.11);
    });
    facing.scale.set(1, 1, 1);

    await this.animateTween(durationMs, (t) => {
      const e = easeInOutQuad(t);
      piece.position.x = THREE.MathUtils.lerp(startPos.x, endPos.x, e);
      piece.position.z = THREE.MathUtils.lerp(startPos.z, endPos.z, e);

      // Playful bouncy "nhí nhảnh" per-piece locomotion!
      if (isGlb && hasRiggedClips) {
        if (isKnight) {
          // Joyful high gallop arc + cheeky buck tilt!
          const hop = Math.sin(t * Math.PI);
          piece.position.y = hop * Math.max(hopHeight, 0.72);
          facing.rotation.x = Math.cos(t * Math.PI) * -0.22;
          facing.rotation.z = Math.sin(t * Math.PI * 2) * 0.08;
          const stretch = 1 + hop * 0.08;
          facing.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
        } else if (isQueen) {
          // Elegant playful pirouette twirl + crown sparkle trail!
          const hop = Math.sin(t * Math.PI);
          piece.position.y = hop * Math.max(hopHeight, 0.28);
          facing.rotation.y = baseYaw + Math.sin(t * Math.PI) * Math.PI * 2;
          facing.rotation.z = Math.sin(t * Math.PI * 3) * 0.09;
          facing.scale.set(1 - hop * 0.05, 1 + hop * 0.09, 1 - hop * 0.05);
        } else if (isBishop) {
          // Floaty cheerful S-sway glide-hop!
          const hop = Math.abs(Math.sin(t * Math.PI * 2));
          piece.position.y = hop * 0.26 + Math.sin(t * Math.PI) * 0.14;
          facing.rotation.z = Math.sin(t * Math.PI * 4) * 0.12;
          facing.rotation.x = -0.10;
        } else if (isRook) {
          // Confident chunky stompy double-bounce march!
          const bounce = Math.abs(Math.sin(t * Math.PI * 2.5));
          piece.position.y = bounce * 0.22;
          facing.rotation.z = Math.sin(t * Math.PI * 5) * 0.10;
          const sq = 1 - Math.abs(Math.cos(t * Math.PI * 2.5)) * 0.06;
          facing.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
        } else if (isKing) {
          // Cheeky pompous royal strut with jaunty bob!
          const bounce = Math.abs(Math.sin(t * Math.PI * 2));
          piece.position.y = bounce * 0.20;
          facing.rotation.z = Math.sin(t * Math.PI * 4) * 0.11;
          facing.rotation.x = -0.07;
        } else {
          // Pawn: super cute skipping double-hop waddle!
          const hop = Math.abs(Math.sin(t * Math.PI * 3));
          piece.position.y = hop * 0.24;
          facing.rotation.z = Math.sin(t * Math.PI * 6) * 0.15;
          facing.rotation.x = -0.12;
          facing.scale.set(1 - hop * 0.06, 1 + hop * 0.09, 1 - hop * 0.06);
        }
      } else {
        piece.position.y = Math.sin(t * Math.PI) * hopHeight;
      }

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
      if (t - lastDust > 0.22) {
        lastDust = t;
        if (isQueen || isBishop) {
          this.effects.spawnSparks(piece.position.clone().add(new THREE.Vector3(0, 0.55, 0)), palette?.magic || '#38bdf8', 3);
        } else {
          this.effects.spawnDust(piece.position, 4, 0.35);
        }
      }
    });

    if (isGlb && hasRiggedClips) this.glbManager?.playAction(piece, 'idle', 0.18);
    facing.rotation.y = baseYaw;
    facing.position.y = 0;
    facing.rotation.x = 0;
    facing.rotation.z = 0;
    piece.position.y = 0;

    // Bouncy springy landing settle + cute dust puff!
    if (isRook || isKnight) this.effects.addShake(isRook ? 0.08 : 0.06);
    this.effects.spawnDust(endPos, isRook ? 8 : 5, isRook ? 0.55 : 0.38);
    await this.animateTween(130, (t) => {
      const spring = Math.sin(t * Math.PI * 2) * (1 - t) * 0.12;
      facing.scale.set(1 + spring, 1 - spring * 1.15, 1 + spring);
    });
    facing.scale.set(1, 1, 1);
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

    // Keep the FULL panoramic board clearly visible during battles (no blocking close-up zoom!)
    // Use dramatic lighting dip (`onBattleMood`) so glowing kiếm khí & magic pillars POP across the arena!
    const isRangedSkill = dist >= 2.2 && (type === 'b' || type === 'q' || type === 'r' || type === 'n');
    this.onBattleMood?.(true);
    if (this.speedMode === 'cinematic') {
      this.onBattleBanner?.(`${attackerLabel} ⚔ ${defenderLabel}`);
    }

    // GLB combat path — unique signature skills & ranged kiếm khí for EVERY piece!
    if (attacker.userData.isGlb) {
      const aFacing = attacker.userData.facing;
      const heroRig = attacker.userData.heroRig;
      const hasRigged = attacker.userData.hasRiggedClips;

      if (hasRigged) {
        const impactPos = toPos.clone().add(new THREE.Vector3(0, 1.05, 0));

        if (type === 'b') {
          // BISHOP — "Thánh Quang / Hỏa Ngục Phán Quyết": Rune sigil + beam + vertical sky pillar!
          this.effects.spawnRuneSigil(toPos, pal.magic, 1.25, 0.95);
          this.glbManager?.playAction(attacker, 'attack', 0.1);
          this.sound.playMagicCast();
          await this.waitMs(Math.max(80, 290 * speed));
          this.effects.spawnMagicBeam(fromPos, toPos, pal.magic);
          this.effects.spawnJudgmentPillar(toPos, pal.magic, 7.5, 0.72, 0.56);
          this.sound.playMagicImpact();
        } else if (type === 'q' && isRangedSkill) {
          // QUEEN (Ranged) — "Thiên Vũ Tam Kiếm Khí": Spin flourish + 3 converging kiếm khí blades!
          this.effects.spawnRuneSigil(fromPos, pal.magic, 1.15, 0.7);
          this.glbManager?.playAction(attacker, 'attack', 0.1);
          this.sound.playWeaponClash('q');
          await this.animateTween(240, (t) => {
            aFacing.rotation.y = atkYaw + t * Math.PI * 2;
            attacker.position.y = Math.sin(t * Math.PI) * 0.45;
          });
          aFacing.rotation.y = atkYaw;
          attacker.position.y = 0;
          const waveDur = Math.max(0.24, Math.min(0.54, dist * 0.068));
          this.effects.spawnQueenBladeVolley(fromPos, toPos, pal.magic, waveDur);
          this.effects.spawnRuneSigil(toPos, pal.magic, 1.35, 0.75);
          await this.waitMs(Math.max(90, (waveDur * 1000 + 80) * speed));
          this.sound.playMagicImpact();
        } else if (type === 'r' && isRangedSkill) {
          // ROOK (Ranged) — "Trọng Trảm Địa Chấn": Massive ground-cleaving kiếm khí wave tearing dust!
          this.glbManager?.playAction(attacker, 'attack', 0.1);
          await this.waitMs(Math.max(70, 240 * speed));
          const waveDur = Math.max(0.28, Math.min(0.58, dist * 0.072));
          this.effects.spawnSwordWave(fromPos, toPos, pal.magic, { style: 'rook', duration: waveDur });
          this.sound.playWeaponClash('r');
          this.effects.addShake(0.22);
          await this.waitMs(Math.max(90, (waveDur * 1000 + 70) * speed));
          this.sound.playWeaponClash('r');
        } else if (type === 'n' && isRangedSkill) {
          // KNIGHT (Ranged L-Jump) — "Lôi Kỵ Phi Kiếm": Rear up + horned crescent cavalry wave!
          this.sound.playHoofGallop();
          this.glbManager?.playAction(attacker, 'attack', 0.1);
          await this.animateTween(220, (t) => {
            const rear = Math.sin(t * Math.PI);
            aFacing.rotation.x = -rear * 0.30;
            attacker.position.y = rear * 0.35;
          });
          aFacing.rotation.x = 0;
          attacker.position.y = 0;
          const waveDur = Math.max(0.26, Math.min(0.48, dist * 0.08));
          this.effects.spawnSwordWave(fromPos, toPos, pal.magic, { style: 'horse', duration: waveDur, arcLift: 0.75 });
          this.sound.playWeaponClash('n');
          await this.waitMs(Math.max(90, (waveDur * 1000 + 70) * speed));
        } else {
          // Close-range melee signature skills!
          if (type !== 'b') {
            await this.walkTo(attacker, fromPos, stopPos, Math.max(220, Math.min(540, dist * 130)), type === 'n' ? 0.52 : 0.16);
          }
          this.glbManager?.playAction(attacker, 'attack', 0.1);
          if (type === 'q') {
            // Close Queen: 3-tier whirlwind rose slash!
            await this.animateTween(240, (t) => {
              aFacing.rotation.y = atkYaw + t * Math.PI * 2;
              attacker.position.y = Math.sin(t * Math.PI) * 0.55;
            });
            aFacing.rotation.y = atkYaw;
            attacker.position.y = 0;
            this.effects.spawnCrossSlash(impactPos, atkYaw, pal.magic, 1.45);
            this.effects.spawnSlashArc(impactPos.clone().add(new THREE.Vector3(0, 0.35, 0)), atkYaw + 1.1, '#ffffff', 1.25);
            this.effects.spawnRuneSigil(toPos, pal.magic, 1.35, 0.72);
            this.effects.spawnSparks(impactPos, pal.magic, 32);
            this.effects.spawnShockwave(toPos, pal.magic, 3.3);
            this.sound.playWeaponClash('q');
          } else if (type === 'r') {
            // Close Rook: colossal ground slam + double shockwave!
            await this.waitMs(Math.max(60, 260 * speed));
            this.effects.spawnSlashArc(impactPos, atkYaw, pal.magic, 1.5);
            this.effects.spawnShockwave(toPos, pal.magic, 3.8);
            this.effects.spawnShockwave(toPos, '#ffffff', 2.2);
            this.effects.spawnDust(toPos, 16, 0.85);
            this.effects.spawnSparks(impactPos, pal.magic, 28);
            this.sound.playWeaponClash('r');
          } else if (type === 'k') {
            // King: Royal Sky-Drop Judgment pillar!
            await this.waitMs(Math.max(60, 260 * speed));
            this.effects.spawnJudgmentPillar(toPos, pal.magic, 8.8, 0.92, 0.65);
            this.effects.spawnSlashArc(impactPos, atkYaw, '#fde047', 1.35);
            this.sound.playWeaponClash('k');
          } else if (type === 'p') {
            // Pawn: Playful crisp double-X cross slash!
            await this.waitMs(Math.max(60, 220 * speed));
            this.effects.spawnCrossSlash(impactPos, atkYaw, pal.magic, 1.08);
            this.effects.spawnSparks(impactPos, pal.magic, 24);
            this.effects.spawnShockwave(toPos, pal.magic, 2.2);
            this.sound.playWeaponClash('p');
          } else {
            // Close Knight impact thrust!
            await this.waitMs(Math.max(60, 240 * speed));
            this.effects.spawnSlashArc(impactPos, atkYaw, pal.magic, 1.3);
            this.effects.spawnSparks(impactPos, pal.magic, 30);
            this.effects.spawnShockwave(toPos, pal.magic, 2.8);
            this.effects.spawnDust(toPos, 14, 0.72);
            this.sound.playWeaponClash(type);
          }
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
        await this.waitMs(Math.max(30, 80 * speed));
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

      this.effects.addShake(type === 'r' || type === 'q' ? 0.34 : 0.24);
      await this.waitMs(Math.max(25, 85 * speed));
      await this.playDefenderDeath(defender, toPos, dir, pal.magic);
      await this.walkTo(attacker, attacker.position.clone(), toPos, isRangedSkill ? 440 : 240, type === 'n' ? 0.65 : isRangedSkill ? 0.22 : 0.12);
      if (hasRigged) this.glbManager?.playAction(attacker, 'idle', 0.2);
      resetWarriorPose(attacker);
      attacker.userData.animating = false;
      this.onBattleMood?.(false);
      if (this.speedMode === 'cinematic') {
        await this.waitMs(140 * speed);
        this.onBattleBanner?.(null);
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
      await this.waitMs(Math.max(25, 75 * speed));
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

      await this.waitMs(Math.max(25, 85 * speed));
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

      await this.waitMs(Math.max(30, 95 * speed));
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

      await this.waitMs(Math.max(25, 80 * speed));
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

      await this.waitMs(Math.max(25, 85 * speed));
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

      await this.waitMs(Math.max(20, 70 * speed));
      await this.playDefenderDeath(defender, toPos, dir, pal.magic);
      await this.walkTo(attacker, attacker.position.clone(), toPos, 230, 0);
    }

    resetWarriorPose(attacker);
    attacker.userData.animating = false;
    this.onBattleMood?.(false);

    if (this.speedMode === 'cinematic') {
      await this.waitMs(140 * speed);
      this.onBattleBanner?.(null);
    }
  }

  async playDefenderDeath(defender, originPos, knockDir, dissolveColor) {
    const facing = defender.userData.facing;
    defender.userData.fallen = true;
    if (defender.userData.badge) defender.userData.badge.visible = false;

    this.sound.playFall();
    if (defender.userData.isGlb && defender.userData.actions?.death) {
      this.glbManager?.playAction(defender, 'death', 0.12);
      await this.waitMs(Math.max(120, 680 * this.getSpeedScale()));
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
      await this.waitMs(950);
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


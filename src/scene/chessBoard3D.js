import * as THREE from 'three';
import { FILES, RANKS, coordsToSquare, squareToCoords } from '../chess/rules.js';
import { BUILT_IN_BOARDS, buildBoardSkin } from './cosmetics/boards/index.js';
import { createCoordTexture, createStoneTexture, createTurfTexture } from './textures.js';

export const SQUARE_SIZE = 1.6;
export const BOARD_ORIGIN = -3.5 * SQUARE_SIZE; // center of a1 / h8 offset

export function squareToWorldPos(square) {
  const { file, rank } = squareToCoords(square);
  // White starts at rank 1 (index 0) -> positive Z (+5.6); Black at rank 8 (index 7) -> negative Z (-5.6)
  const x = BOARD_ORIGIN + file * SQUARE_SIZE;
  const z = -BOARD_ORIGIN - rank * SQUARE_SIZE;
  return new THREE.Vector3(x, 0, z);
}

export class ChessBoard3D {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.tileMeshes = [];
    this.markerGroup = new THREE.Group();
    this.checkGroup = new THREE.Group();
    this.hintGroup = new THREE.Group();
    this.lastMoveGroup = new THREE.Group();

    this.selectedRing = null;
    this.hoverRing = null;
    this.moveIndicators = [];
    this.captureRings = [];
    this.checkRing = null;
    this.palette = 'colorblind';
    this.captureColor = '#f97316';
    this.hintColor = '#38bdf8';
    this.dotColor = '#38bdf8';
    this.tileTextures = {};
    this.whiteGemMats = [];
    this.blackGemMats = [];
    this.base = new THREE.Group(); // frame + tiles of the two built-in boards
    this.coordMats = [];
    this.skinKey = 'steppe';
    this.skin = null; // sculpted board replacing `base`
    this.group.add(this.base);

    // Shared pooled marker & hint geometries/materials (prevents GPU leaks per click!)
    this.selDotGeo = new THREE.CircleGeometry(0.22, 24);
    this.selDotGeo.rotateX(-Math.PI / 2);
    this.selHaloGeo = new THREE.RingGeometry(0.28, 0.36, 24);
    this.selHaloGeo.rotateX(-Math.PI / 2);
    this.selCapGeo = new THREE.RingGeometry(0.52, 0.72, 4);
    this.selCapGeo.rotateX(-Math.PI / 2);
    this.selCapGeo.rotateY(Math.PI / 4);
    this.selCapInnerGeo = new THREE.RingGeometry(0.36, 0.44, 4);
    this.selCapInnerGeo.rotateX(-Math.PI / 2);
    this.selCapInnerGeo.rotateY(Math.PI / 4);
    this.selDotMat = new THREE.MeshBasicMaterial({ color: this.dotColor, transparent: true, opacity: 0.92 });
    this.selHaloMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.68 });
    this.selCapMat = new THREE.MeshBasicMaterial({ color: this.captureColor, transparent: true, opacity: 0.96, side: THREE.DoubleSide });

    this.hintRingGeo = new THREE.RingGeometry(0.45, 0.6, 28);
    this.hintRingGeo.rotateX(-Math.PI / 2);
    this.hintRingMat = new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.9, side: THREE.DoubleSide });

    this.build();
    this.group.add(this.lastMoveGroup, this.hintGroup, this.markerGroup, this.checkGroup);
    // Markers draw after see-through pieces and boards.
    [this.lastMoveGroup, this.hintGroup, this.markerGroup, this.checkGroup].forEach((g, i) => { g.renderOrder = 5 + i; });
    scene.add(this.group);
  }

  build() {
    this.tileTextures = {
      light: createTurfTexture('light'),
      dark: createTurfTexture('dark'),
      ivory: createTurfTexture('ivory'),
      slate: createTurfTexture('slate'),
      monoLight: createTurfTexture('mono-light'),
      monoDark: createTurfTexture('mono-dark'),
      sand: createTurfTexture('sand'),
      obsidian: createTurfTexture('obsidian'),
    };
    this.boardTheme = 'steppe-royal';
    const borderTex = createStoneTexture(707, true);

    this.lightMat = new THREE.MeshStandardMaterial({
      map: this.tileTextures.ivory,
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.24,
    });
    this.darkMat = new THREE.MeshStandardMaterial({
      map: this.tileTextures.slate,
      roughness: 0.84,
      metalness: 0.03,
      envMapIntensity: 0.24,
    });
    const lightMat = this.lightMat;
    const darkMat = this.darkMat;

    // Stepped warm sandstone royal courtyard foundation matching KayKit aesthetics!
    const outerStep = new THREE.Mesh(
      new THREE.BoxGeometry(SQUARE_SIZE * 8 + 2.35, 0.24, SQUARE_SIZE * 8 + 2.35),
      new THREE.MeshStandardMaterial({ color: '#6b7561', roughness: 0.88, metalness: 0.05 })
    );
    outerStep.position.y = -0.34;
    outerStep.receiveShadow = true;
    this.base.add(outerStep);

    const plinthGeo = new THREE.BoxGeometry(SQUARE_SIZE * 8 + 1.55, 0.36, SQUARE_SIZE * 8 + 1.55);
    this.plinthMat = new THREE.MeshStandardMaterial({ map: borderTex, color: '#cfc3a7', roughness: 0.76, metalness: 0.08 });
    const plinth = new THREE.Mesh(plinthGeo, this.plinthMat);
    plinth.position.y = -0.22;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    this.base.add(plinth);

    // Burnished royal gold inner frame around the 8x8 playing grid + 4 corner gold studs
    this.trimMat = new THREE.MeshStandardMaterial({ color: '#d8a63c', roughness: 0.32, metalness: 0.82 });
    const trimMat = this.trimMat;
    const sideLen = SQUARE_SIZE * 8 + 0.18;
    [
      [0, -0.02, -sideLen / 2, sideLen + 0.18, 0.10, 0.18],
      [0, -0.02,  sideLen / 2, sideLen + 0.18, 0.10, 0.18],
      [-sideLen / 2, -0.02, 0, 0.18, 0.10, sideLen],
      [ sideLen / 2, -0.02, 0, 0.18, 0.10, sideLen],
    ].forEach(([x, y, z, w, h, d]) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trimMat);
      bar.position.set(x, y, z);
      bar.receiveShadow = true;
      bar.castShadow = true;
      this.base.add(bar);
    });

    // Subtle faction crest stripes (Sapphire/White behind White rank 1, Amber/Crimson behind Black rank 8!)
    this.whiteStripeMat = new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#0369a1', emissiveIntensity: 0.45, roughness: 0.42 });
    const whiteStripe = new THREE.Mesh(
      new THREE.BoxGeometry(SQUARE_SIZE * 8 + 0.18, 0.06, 0.14),
      this.whiteStripeMat
    );
    whiteStripe.position.set(0, -0.035, SQUARE_SIZE * 4 + 0.72);
    this.base.add(whiteStripe);

    this.blackStripeMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#c2410c', emissiveIntensity: 0.55, roughness: 0.42 });
    const blackStripe = new THREE.Mesh(
      new THREE.BoxGeometry(SQUARE_SIZE * 8 + 0.18, 0.06, 0.14),
      this.blackStripeMat
    );
    blackStripe.position.set(0, -0.035, -SQUARE_SIZE * 4 - 0.72);
    this.base.add(blackStripe);

    // 4 carved stone-and-gold corner finials anchoring the arena
    const cornerOff = SQUARE_SIZE * 4 + 0.56;
    [
      [-cornerOff, -cornerOff, 'b'],
      [ cornerOff, -cornerOff, 'b'],
      [-cornerOff,  cornerOff, 'w'],
      [ cornerOff,  cornerOff, 'w'],
    ].forEach(([cx, cz, side]) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.22, 8), trimMat);
      cap.position.set(cx, 0.04, cz);
      cap.castShadow = true;
      this.base.add(cap);
      const gemCol = side === 'w' ? '#38bdf8' : '#f97316';
      const gemMat = new THREE.MeshStandardMaterial({ color: gemCol, emissive: gemCol, emissiveIntensity: 0.9, roughness: 0.16, metalness: 0.3 });
      if (side === 'w') this.whiteGemMats.push(gemMat);
      else this.blackGemMats.push(gemMat);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), gemMat);
      gem.position.set(cx, 0.26, cz);
      this.base.add(gem);
    });

    // 64 carved battlefield tiles batched into just 2 InstancedMeshes (64 -> 2 draw calls!)
    const tileGeo = new THREE.BoxGeometry(SQUARE_SIZE - 0.04, 0.12, SQUARE_SIZE - 0.04);
    const lightInst = new THREE.InstancedMesh(tileGeo, lightMat, 32);
    const darkInst = new THREE.InstancedMesh(tileGeo, darkMat, 32);
    lightInst.receiveShadow = true;
    darkInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let li = 0;
    let di = 0;
    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const isLight = (file + rank) % 2 === 1;
        const sq = coordsToSquare(file, rank);
        const pos = squareToWorldPos(sq);
        dummy.position.set(pos.x, -0.06, pos.z);
        dummy.updateMatrix();
        if (isLight) lightInst.setMatrixAt(li++, dummy.matrix);
        else darkInst.setMatrixAt(di++, dummy.matrix);
      }
    }
    lightInst.instanceMatrix.needsUpdate = true;
    darkInst.instanceMatrix.needsUpdate = true;
    this.base.add(lightInst, darkInst);

    // Single flat invisible picking plane (2 tris instead of 768 — 64x faster raycasting!)
    const hitGeo = new THREE.PlaneGeometry(SQUARE_SIZE * 8, SQUARE_SIZE * 8);
    hitGeo.rotateX(-Math.PI / 2);
    this.hitPlane = new THREE.Mesh(
      hitGeo,
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitPlane.position.y = 0;
    this.group.add(this.hitPlane);
    this.tileMeshes = [this.hitPlane];

    // Inlaid bronze chess coordinates (a-h, 1-8)
    const coordGeo = new THREE.PlaneGeometry(0.46, 0.46);
    for (let i = 0; i < 8; i++) {
      const fileTex = createCoordTexture(FILES[i].toUpperCase());
      const fMat = new THREE.MeshBasicMaterial({ map: fileTex, transparent: true, depthWrite: false });
      const offset = BOARD_ORIGIN + i * SQUARE_SIZE;
      const p1 = new THREE.Mesh(coordGeo, fMat);
      p1.rotation.x = -Math.PI / 2;
      p1.position.set(offset, -0.032, SQUARE_SIZE * 4 + 0.42);
      const p2 = p1.clone();
      p2.position.set(offset, -0.032, -SQUARE_SIZE * 4 - 0.42);
      this.group.add(p1, p2);

      const rankTex = createCoordTexture(RANKS[i]);
      const rMat = new THREE.MeshBasicMaterial({ map: rankTex, transparent: true, depthWrite: false });
      const rOffset = -BOARD_ORIGIN - i * SQUARE_SIZE;
      const q1 = new THREE.Mesh(coordGeo, rMat);
      q1.rotation.x = -Math.PI / 2;
      q1.position.set(-SQUARE_SIZE * 4 - 0.42, -0.032, rOffset);
      const q2 = q1.clone();
      q2.position.set(SQUARE_SIZE * 4 + 0.42, -0.032, rOffset);
      this.group.add(q1, q2);
      this.coordMats.push(fMat, rMat);
    }

    // Selected golden square ring
    const selGeo = new THREE.RingGeometry(0.56, 0.72, 32);
    selGeo.rotateX(-Math.PI / 2);
    this.selectedRing = new THREE.Mesh(
      selGeo,
      new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.92, side: THREE.DoubleSide })
    );
    this.selectedRing.visible = false;
    this.selectedRing.position.y = 0.025;
    this.group.add(this.selectedRing);

    // Crisp square tile-hover border so tile picking always feels razor accurate!
    const hoverOuter = SQUARE_SIZE - 0.06;
    const hoverInner = SQUARE_SIZE - 0.22;
    const hoverShape = new THREE.Shape();
    hoverShape.moveTo(-hoverOuter / 2, -hoverOuter / 2);
    hoverShape.lineTo(hoverOuter / 2, -hoverOuter / 2);
    hoverShape.lineTo(hoverOuter / 2, hoverOuter / 2);
    hoverShape.lineTo(-hoverOuter / 2, hoverOuter / 2);
    hoverShape.closePath();
    const hoverHole = new THREE.Path();
    hoverHole.moveTo(-hoverInner / 2, -hoverInner / 2);
    hoverHole.lineTo(-hoverInner / 2, hoverInner / 2);
    hoverHole.lineTo(hoverInner / 2, hoverInner / 2);
    hoverHole.lineTo(hoverInner / 2, -hoverInner / 2);
    hoverHole.closePath();
    hoverShape.holes.push(hoverHole);
    const hoverGeo = new THREE.ShapeGeometry(hoverShape);
    hoverGeo.rotateX(-Math.PI / 2);
    this.hoverRing = new THREE.Mesh(
      hoverGeo,
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
    );
    this.hoverRing.visible = false;
    this.hoverRing.position.y = 0.02;
    this.group.add(this.hoverRing);

    // Check pulsing high-contrast ring (amber-orange in colorblind mode!)
    const chkGeo = new THREE.RingGeometry(0.55, 0.78, 32);
    chkGeo.rotateX(-Math.PI / 2);
    this.checkRing = new THREE.Mesh(
      chkGeo,
      new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.95, side: THREE.DoubleSide })
    );
    this.checkRing.visible = false;
    this.checkRing.position.y = 0.032;
    this.checkGroup.add(this.checkRing);
  }

  /**
   * Swaps the visible board. Squares, picking and markers stay where they are.
   * @param {string} key catalog key; throws on an unknown one and keeps the current board
   * @returns {number} how far the board stands above the ground
   */
  setSkin(key = 'steppe') {
    if (key === this.skinKey) return this.skin?.dais ?? 0;
    const next = BUILT_IN_BOARDS.includes(key) ? null : buildBoardSkin(key);
    this.skin?.dispose();
    this.skin = next;
    this.skinKey = key;
    this.base.visible = !next;
    if (next) this.group.add(next.group);
    this.coordMats.forEach((m) => m.color.set(next?.coords ?? '#ffffff'));
    this.setBoardTheme(key === 'dunes' ? 'obsidian-dunes' : 'steppe-royal');
    return next?.dais ?? 0;
  }

  setBoardTheme(themeKey = 'steppe-royal') {
    this.boardTheme = themeKey === 'obsidian-dunes' ? 'obsidian-dunes' : 'steppe-royal';
    this.setPalette(this.palette);
  }

  setPalette(mode = 'colorblind') {
    this.palette = mode;
    if (this.boardTheme === 'obsidian-dunes') {
      this.lightMat.map = this.tileTextures.sand;
      this.darkMat.map = this.tileTextures.obsidian;
      if (this.plinthMat) this.plinthMat.color.set('#5c4d42');
      if (this.trimMat) this.trimMat.color.set('#c48b3b');
      this.whiteStripeMat.color.set('#38bdf8');
      this.whiteStripeMat.emissive.set('#0284c7');
      this.blackStripeMat.color.set('#f59e0b');
      this.blackStripeMat.emissive.set('#b45309');
      this.whiteGemMats.forEach((m) => { m.color.set('#7dd3fc'); m.emissive.set('#38bdf8'); });
      this.blackGemMats.forEach((m) => { m.color.set('#fbbf24'); m.emissive.set('#d97706'); });
      this.dotColor = '#7dd3fc';
      this.captureColor = '#f59e0b';
      this.checkRing.material.color.set('#f97316');
      this.selectedRing.material.color.set('#fde047');
    } else if (mode === 'classic') {
      this.lightMat.map = this.tileTextures.light;
      this.darkMat.map = this.tileTextures.dark;
      if (this.plinthMat) this.plinthMat.color.set('#cfc3a7');
      if (this.trimMat) this.trimMat.color.set('#d8a63c');
      this.whiteStripeMat.color.set('#2563eb');
      this.whiteStripeMat.emissive.set('#1d4ed8');
      this.blackStripeMat.color.set('#e11d48');
      this.blackStripeMat.emissive.set('#9f1239');
      this.whiteGemMats.forEach((m) => { m.color.set('#2563eb'); m.emissive.set('#2563eb'); });
      this.blackGemMats.forEach((m) => { m.color.set('#e11d48'); m.emissive.set('#e11d48'); });
      this.dotColor = '#38bdf8';
      this.captureColor = '#f43f5e';
      this.checkRing.material.color.set('#ef4444');
      this.selectedRing.material.color.set('#facc15');
    } else if (mode === 'mono') {
      this.lightMat.map = this.tileTextures.monoLight;
      this.darkMat.map = this.tileTextures.monoDark;
      this.whiteStripeMat.color.set('#f8fafc');
      this.whiteStripeMat.emissive.set('#cbd5e1');
      this.blackStripeMat.color.set('#1e293b');
      this.blackStripeMat.emissive.set('#0f172a');
      this.whiteGemMats.forEach((m) => { m.color.set('#f8fafc'); m.emissive.set('#e2e8f0'); });
      this.blackGemMats.forEach((m) => { m.color.set('#334155'); m.emissive.set('#64748b'); });
      this.dotColor = '#ffffff';
      this.captureColor = '#facc15';
      this.checkRing.material.color.set('#facc15');
      this.selectedRing.material.color.set('#ffffff');
    } else {
      // High-contrast Okabe-Ito colorblind-safe Blue vs Orange-Amber + Slate board!
      this.lightMat.map = this.tileTextures.ivory;
      this.darkMat.map = this.tileTextures.slate;
      if (this.plinthMat) this.plinthMat.color.set('#cfc3a7');
      if (this.trimMat) this.trimMat.color.set('#d8a63c');
      this.whiteStripeMat.color.set('#0284c7');
      this.whiteStripeMat.emissive.set('#0369a1');
      this.blackStripeMat.color.set('#f97316');
      this.blackStripeMat.emissive.set('#c2410c');
      this.whiteGemMats.forEach((m) => { m.color.set('#38bdf8'); m.emissive.set('#0ea5e9'); });
      this.blackGemMats.forEach((m) => { m.color.set('#fb923c'); m.emissive.set('#ea580c'); });
      this.dotColor = '#38bdf8';
      this.captureColor = '#f97316';
      this.checkRing.material.color.set('#f97316');
      this.selectedRing.material.color.set('#fde047');
    }
    this.lightMat.needsUpdate = true;
    this.darkMat.needsUpdate = true;
    this.selDotMat.color.set(this.dotColor);
    this.selCapMat.color.set(this.captureColor);
  }

  pointToSquare(worldPoint) {
    const file = Math.round((worldPoint.x - BOARD_ORIGIN) / SQUARE_SIZE);
    const rank = Math.round((-BOARD_ORIGIN - worldPoint.z) / SQUARE_SIZE);
    return coordsToSquare(file, rank);
  }

  clearSelection() {
    this.selectedRing.visible = false;
    while (this.markerGroup.children.length > 0) {
      this.markerGroup.remove(this.markerGroup.children[0]);
    }
    this.moveIndicators = [];
    this.captureRings = [];
  }

  showSelection(square, legalMoves) {
    this.clearSelection();
    if (!square) return;
    const pos = squareToWorldPos(square);
    this.selectedRing.position.set(pos.x, 0.025, pos.z);
    this.selectedRing.visible = true;

    this.selDotMat.color.set(this.dotColor);
    this.selCapMat.color.set(this.captureColor);

    for (const move of legalMoves) {
      const mPos = squareToWorldPos(move.to);
      if (move.captured) {
        const ring = new THREE.Mesh(this.selCapGeo, this.selCapMat);
        ring.position.set(mPos.x, 0.028, mPos.z);
        const inner = new THREE.Mesh(this.selCapInnerGeo, this.selHaloMat);
        inner.position.set(mPos.x, 0.030, mPos.z);
        this.markerGroup.add(ring, inner);
        this.captureRings.push(ring);
      } else {
        const dot = new THREE.Mesh(this.selDotGeo, this.selDotMat);
        dot.position.set(mPos.x, 0.024, mPos.z);
        const halo = new THREE.Mesh(this.selHaloGeo, this.selHaloMat);
        halo.position.set(mPos.x, 0.022, mPos.z);
        this.markerGroup.add(dot, halo);
        this.moveIndicators.push(halo);
      }
    }
  }

  setLastMove(from, to) {
    const disposedGeos = new Set();
    const disposedMats = new Set();
    while (this.lastMoveGroup.children.length > 0) {
      const c = this.lastMoveGroup.children[0];
      c.traverse?.((m) => {
        if (m.isMesh) {
          if (m.geometry && !disposedGeos.has(m.geometry)) {
            disposedGeos.add(m.geometry);
            m.geometry.dispose();
          }
          if (m.material && !disposedMats.has(m.material)) {
            disposedMats.add(m.material);
            m.material.dispose();
          }
        }
      });
      this.lastMoveGroup.remove(c);
    }
    if (!from || !to) return;
    const accent = this.palette === 'mono' ? '#f8fafc' : '#f59e0b';
    const planeGeo = new THREE.PlaneGeometry(SQUARE_SIZE - 0.1, SQUARE_SIZE - 0.1);
    planeGeo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.22, depthWrite: false });
    const pFrom = squareToWorldPos(from);
    const pTo = squareToWorldPos(to);
    [pFrom, pTo].forEach((p) => {
      const m = new THREE.Mesh(planeGeo, mat);
      m.position.set(p.x, 0.012, p.z);
      this.lastMoveGroup.add(m);
    });

    // Sleek glowing directional arrow showing last move from -> to (instant board readability!)
    const dx = pTo.x - pFrom.x;
    const dz = pTo.z - pFrom.z;
    const len = Math.hypot(dx, dz);
    if (len > 0.4) {
      const arrowMat = new THREE.MeshBasicMaterial({
        color: this.palette === 'mono' ? '#ffffff' : '#fde047',
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const headLen = 0.48;
      const shaftLen = Math.max(0.1, len - headLen - 0.35);
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.18, shaftLen), arrowMat);
      shaft.rotation.x = -Math.PI / 2;
      shaft.position.set(0, 0.036, -shaftLen / 2 - 0.16);

      const headShape = new THREE.Shape();
      headShape.moveTo(0, headLen * 0.55);
      headShape.lineTo(-0.30, -headLen * 0.45);
      headShape.lineTo(0, -headLen * 0.18);
      headShape.lineTo(0.30, -headLen * 0.45);
      headShape.closePath();
      const head = new THREE.Mesh(new THREE.ShapeGeometry(headShape), arrowMat);
      head.rotation.x = -Math.PI / 2;
      head.position.set(0, 0.037, -shaftLen - headLen * 0.42 - 0.16);

      const arrow = new THREE.Group();
      arrow.position.set(pFrom.x, 0, pFrom.z);
      arrow.rotation.y = Math.atan2(-dx, -dz);
      arrow.add(shaft, head);
      this.lastMoveGroup.add(arrow);
    }
  }

  setHoverSquare(square, kind = 'normal') {
    if (!this.hoverRing) return;
    if (!square) {
      this.hoverRing.visible = false;
      return;
    }
    const pos = squareToWorldPos(square);
    this.hoverRing.position.set(pos.x, 0.022, pos.z);
    if (kind === 'capture') {
      this.hoverRing.material.color.set(this.captureColor);
      this.hoverRing.material.opacity = 0.92;
    } else if (kind === 'legal') {
      this.hoverRing.material.color.set(this.dotColor);
      this.hoverRing.material.opacity = 0.85;
    } else if (kind === 'piece') {
      this.hoverRing.material.color.set('#fde047');
      this.hoverRing.material.opacity = 0.85;
    } else {
      this.hoverRing.material.color.set('#e2e8f0');
      this.hoverRing.material.opacity = 0.34;
    }
    this.hoverRing.visible = true;
  }

  setCheckSquare(square) {
    if (!square) {
      this.checkRing.visible = false;
      return;
    }
    const p = squareToWorldPos(square);
    this.checkRing.position.set(p.x, 0.032, p.z);
    this.checkRing.visible = true;
  }

  setHint(from, to) {
    while (this.hintGroup.children.length > 0) {
      this.hintGroup.remove(this.hintGroup.children[0]);
    }
    if (!from || !to) return;
    [from, to].forEach((sq) => {
      const p = squareToWorldPos(sq);
      const m = new THREE.Mesh(this.hintRingGeo, this.hintRingMat);
      m.position.set(p.x, 0.035, p.z);
      this.hintGroup.add(m);
    });
  }

  dispose() {
    this.skin?.dispose();
    this.skin = null;
    this.clearSelection();
    this.setHint(null, null);
    this.setLastMove(null, null);
    const geos = new Set([this.selDotGeo, this.selHaloGeo, this.selCapGeo, this.selCapInnerGeo, this.hintRingGeo]);
    const mats = new Set([this.selDotMat, this.selHaloMat, this.selCapMat, this.hintRingMat]);
    const texs = new Set(Object.values(this.tileTextures || {}));
    this.group.traverse((obj) => {
      if (!obj.isMesh) return;
      if (obj.geometry) geos.add(obj.geometry);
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
    this.scene.remove(this.group);
  }

  update(time, dt = 0) {
    this.skin?.update(time, dt);
    if (this.selectedRing.visible) {
      const s = 1 + Math.sin(time * 4.5) * 0.05;
      this.selectedRing.scale.set(s, s, s);
    }
    for (const h of this.moveIndicators) {
      const s = 0.9 + Math.sin(time * 4) * 0.16;
      h.scale.set(s, s, s);
    }
    for (const r of this.captureRings) {
      const s = 1 + Math.sin(time * 6) * 0.07;
      r.scale.set(s, s, s);
    }
    if (this.checkRing.visible) {
      const s = 1 + Math.sin(time * 8) * 0.12;
      this.checkRing.scale.set(s, s, s);
      this.checkRing.material.opacity = 0.55 + Math.sin(time * 8) * 0.35;
    }
  }
}


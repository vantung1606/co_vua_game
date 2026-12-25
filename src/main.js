import './styles.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ChessRules, PIECE_LABELS, coordsToSquare } from './chess/rules.js';
import { computeBestMoveAsync } from './chess/ai.js';
import { SoundEngine } from './audio/soundEngine.js';
import { buildSteppeWorld } from './scene/steppeWorld.js';
import { ChessBoard3D, squareToWorldPos } from './scene/chessBoard3D.js';
import { createWarriorPiece } from './scene/warriorFactory.js';
import { GlbPieceManager } from './scene/glbLoader.js';
import { BattleEffects } from './scene/battleEffects.js';
import { CombatAnimator, updateWarriorIdle } from './scene/combatAnimator.js';
import { OnlineClient } from './online/onlineClient.js';
import { QUALITY_PRESETS, formatClock } from './core/formatters.js';
import { loadPalettePref, loadQualityPref, loadTimePrefs, readStorage, writeStorage } from './ui/storage.js';
import { renderLeaderboardHtml, renderMatchHistoryHtml, renderPublicRoomsHtml } from './ui/onlineView.js';
import { renderInventoryHtml, renderShopCatalogHtml } from './ui/accountShop.js';

// ---- Scene & Renderer ----
const root = document.getElementById('canvas-root');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.2, 340);
camera.position.set(0, 7.6, 14.8);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
root.appendChild(renderer.domElement);

// Build real-time PBR outdoor sky/meadow IBL environment map harmonized with KayKit vibrant fantasy meadow!
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(
  new THREE.Mesh(
    new THREE.SphereGeometry(20, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; void main(){
        vec3 d = normalize(vP);
        vec3 ground = vec3(0.28, 0.44, 0.22);
        vec3 horizon = vec3(0.95, 0.88, 0.72);
        vec3 zenith = vec3(0.26, 0.56, 0.88);
        vec3 col = d.y < 0.0 ? mix(horizon, ground, clamp(-d.y * 2.5, 0.0, 1.0))
                             : mix(horizon, zenith, clamp(d.y * 1.5, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
    })
  )
);
const envSun = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 12), new THREE.MeshBasicMaterial({ color: '#fff6d6' }));
envSun.position.set(10, 8, -14);
envScene.add(envSun);
scene.environment = pmrem.fromScene(envScene, 0.04).texture;
pmrem.dispose();

// Crisp high-clarity golden-daylight lighting (zero milky haze, razor-sharp figure/board contrast!)
const hemiLight = new THREE.HemisphereLight('#b2d6f4', '#2e4d31', 0.48);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight('#ffeed2', 1.82);
sunLight.position.set(16, 22, 12);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 4;
sunLight.shadow.camera.far = 56;
const shadowBound = 11.5;
sunLight.shadow.camera.left = -shadowBound;
sunLight.shadow.camera.right = shadowBound;
sunLight.shadow.camera.top = shadowBound;
sunLight.shadow.camera.bottom = -shadowBound;
sunLight.shadow.bias = -0.00045;
scene.add(sunLight);

const rimLight = new THREE.DirectionalLight('#7ec2f4', 0.42);
rimLight.position.set(-14, 12, -16);
scene.add(rimLight);

// Controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.46;
controls.minPolarAngle = 0.008;
controls.minDistance = 5.2;
controls.maxDistance = 42;
controls.target.set(0, 0.4, 0);

// Smart shadow refresh helper (avoids re-rendering 1024x1024 shadow map 60x/s while board sits idle!)
let shadowIdleTimer = 0;
let shadowMoveToggle = 0;
function markShadowDirty() {
  if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
}

// World, Board, VFX, Audio, GLB Loader
const steppeWorld = buildSteppeWorld(scene, { onPropLoaded: markShadowDirty });
const board3D = new ChessBoard3D(scene);
const effects = new BattleEffects(scene);
const sound = new SoundEngine();
const glbManager = new GlbPieceManager();

const piecesGroup = new THREE.Group();
scene.add(piecesGroup);

// Camera animation state
let camGoalPos = null;
let camGoalTarget = null;
let camArc = null;
let savedCamPos = null;
let savedCamTarget = null;
let orbitVictory = false;
let gameStarted = false;
let titleOrbitAngle = 0.35;
let pendingFlipTimer = null;
let battleMoodActive = false;
let openingIntro = null; // { elapsed, total, items, hoofPlayed, royalPlayed }

// Chess & Game State
const rules = new ChessRules();
const pieceMeshes = new Map(); // square -> Object3D
let gameMode = 'ai'; // 'ai' | 'pvp' | 'online'
let aiLevel = 'medium';
let selectedSquare = null;
let legalMoves = [];
let busy = false;
let onlineTimeLimitSec = 600;
let onlineVisibility = 'private';
let onlineRoom = null;
let myOnlineColor = null;
let inWaitingQueue = false;
let onlineModalOpen = false;
let shopModalOpen = false;
let waitingModalOpen = false;
let currentUser = null;
let activeBoardTheme = 'steppe-royal';
let pendingOnlineFinishRoom = null;
let onlineMoveQueue = Promise.resolve();
let gameEpoch = 0;
let toastTimer = null;
let showBadges = readStorage('steppe_chess_badges') === '1';
let autoFlipPvp = readStorage('steppe_chess_auto_flip') !== '0';
let flipped = false;
let cameraPreset = 'tactical';
let pendingPromotion = null; // { from, to }
let settingsOpen = false;
let timeoutWinner = null; // 'w' | 'b' | null

// Chess Clock State (seconds; 0 = unlimited)
let { timeLimitSec, timeIncSec } = loadTimePrefs();
let clocks = { w: timeLimitSec, b: timeLimitSec };
let lastClockText = { w: '', b: '' };

function updateClockUi(force = false) {
  for (const side of ['w', 'b']) {
    const el = document.getElementById(side === 'w' ? 'clock-white' : 'clock-black');
    if (!el) continue;
    const text = formatClock(clocks[side], timeLimitSec);
    if (force || text !== lastClockText[side]) {
      el.textContent = text;
      lastClockText[side] = text;
    }
    el.classList.toggle('low', timeLimitSec > 0 && clocks[side] > 0 && clocks[side] <= 30 && gameStarted && !timeoutWinner && !rules.isGameOver());
  }
}

function resetClocks() {
  clocks = { w: timeLimitSec, b: timeLimitSec };
  timeoutWinner = null;
  updateClockUi(true);
}

function handleTimeout(loser) {
  if (timeoutWinner || rules.isGameOver()) return;
  timeoutWinner = loser === 'w' ? 'b' : 'w';
  clocks[loser] = 0;
  selectedSquare = null;
  legalMoves = [];
  board3D.clearSelection();
  updateClockUi(true);
  sound.playVictoryFanfare();
  orbitVictory = true;
  const winnerText = timeoutWinner === 'w' ? 'Liên Minh Anh Hùng (Trắng)' : 'Quân Đoàn Xương (Đen)';
  const loserText = loser === 'w' ? 'Anh Hùng (Trắng)' : 'Quân Xương (Đen)';
  document.getElementById('status-title').textContent = 'HẾT GIỜ!';
  document.getElementById('status-sub').textContent = `${loserText} hết thời gian thi đấu`;
  document.getElementById('status-box').classList.add('check');
  document.getElementById('chip-white').classList.remove('active');
  document.getElementById('chip-black').classList.remove('active');
  document.getElementById('go-title').textContent = 'HẾT GIỜ!';
  document.getElementById('go-sub').textContent = `${loserText} hết giờ — ${winnerText} chiến thắng!`;
  document.getElementById('gameover-modal').classList.remove('hidden');
}

// Colorblind-safe Palette Mode
let paletteMode = loadPalettePref();

function updatePieceHint(piece = null, square = null, moveCount = null) {
  const box = document.getElementById('piece-hint');
  if (!box) return;
  if (!piece || !square) {
    box.classList.add('hidden');
    return;
  }
  const info = PIECE_LABELS[piece.type];
  if (!info) {
    box.classList.add('hidden');
    return;
  }
  const isEnemy = piece.color !== rules.getTurn();
  const symEl = document.getElementById('ph-symbol');
  const titleEl = document.getElementById('ph-title');
  const subEl = document.getElementById('ph-sub');
  if (symEl) symEl.textContent = piece.color === 'w' ? info.symbolW : info.symbolB;
  if (titleEl) titleEl.textContent = `Quân ${info.short}`;
  if (subEl) {
    const team = piece.color === 'w' ? 'Anh Hùng' : 'Quân Xương';
    subEl.textContent = moveCount !== null
      ? `${info.name} · ${square.toUpperCase()} · ${moveCount} nước`
      : `${info.name} · ${square.toUpperCase()} (${team})`;
  }
  box.classList.toggle('enemy', isEnemy);
  box.classList.remove('hidden');
}

function showToast(msg, ms = 2600) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
    toastTimer = null;
  }, ms);
}

function isUiBlocked() {
  return settingsOpen || onlineModalOpen || shopModalOpen || waitingModalOpen;
}

const battleBannerEl = document.getElementById('battle-banner');

const animator = new CombatAnimator({
  effects,
  sound,
  glbManager,
  onBattleMood: (active) => {
    battleMoodActive = Boolean(active);
  },
  onBattleBanner: (text) => {
    if (!text) {
      battleBannerEl.classList.add('hidden');
    } else {
      battleBannerEl.textContent = text;
      battleBannerEl.classList.remove('hidden');
    }
  },
});

// ---- Piece Sync ----
function buildPiece(type, color) {
  return glbManager.instantiate(type, color) || createWarriorPiece(type, color);
}

function clearPieces() {
  for (const mesh of pieceMeshes.values()) {
    glbManager.disposePiece(mesh);
    piecesGroup.remove(mesh);
  }
  pieceMeshes.clear();
  markShadowDirty();
}

function spawnPiecesFromBoard() {
  clearPieces();
  const board = rules.getBoard();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (!cell) continue;
      const mesh = buildPiece(cell.type, cell.color);
      const pos = squareToWorldPos(cell.square);
      mesh.position.copy(pos);
      if (mesh.userData.badge) mesh.userData.badge.visible = showBadges;
      mesh.userData.square = cell.square;
      piecesGroup.add(mesh);
      pieceMeshes.set(cell.square, mesh);
    }
  }
  markShadowDirty();
}

function setBadgesVisible(visible) {
  showBadges = visible;
  writeStorage('steppe_chess_badges', visible ? '1' : '0');
  for (const mesh of pieceMeshes.values()) {
    if (mesh.userData.badge && !mesh.userData.fallen) {
      mesh.userData.badge.visible = visible;
    }
  }
  const btn = document.getElementById('btn-badges');
  if (btn) {
    btn.textContent = visible ? '● Đang bật' : 'Tắt';
    btn.classList.toggle('active', visible);
  }
}

function applyPalette(mode) {
  paletteMode = mode === 'mono' || mode === 'classic' ? mode : 'colorblind';
  writeStorage('steppe_chess_palette', paletteMode);
  document.body.dataset.palette = paletteMode;
  glbManager.setPalette(paletteMode, pieceMeshes);
  board3D.setPalette(paletteMode);
  steppeWorld.setPalette(paletteMode);

  document.querySelectorAll('[data-palette]').forEach((b) => b.classList.toggle('active', b.dataset.palette === paletteMode));
  document.querySelectorAll('[data-palette-start]').forEach((b) => b.classList.toggle('active', b.dataset.paletteStart === paletteMode));
  if (selectedSquare && legalMoves.length > 0) {
    board3D.showSelection(selectedSquare, legalMoves);
  }
}

// ---- HUD Update ----
function renderHud() {
  const status = rules.getGameStatusText();
  const turn = rules.getTurn();
  const titleEl = document.getElementById('status-title');
  const subEl = document.getElementById('status-sub');
  const statusBox = document.getElementById('status-box');

  titleEl.textContent = status.title;
  if (status.subtitle) {
    subEl.textContent = status.subtitle;
  } else if (gameMode === 'online') {
    if (!onlineRoom || onlineRoom.status === 'waiting') {
      subEl.textContent = 'Đang chờ đối thủ vào phòng...';
    } else if (onlineRoom.status === 'playing') {
      subEl.textContent = turn === myOnlineColor ? 'Tới lượt của bạn!' : 'Đang chờ đối thủ đi nước...';
    } else {
      subEl.textContent = '';
    }
  } else {
    subEl.textContent = turn === 'w' ? 'Chọn chiến binh Trắng để đi' : gameMode === 'ai' ? 'AI Hắc Thiết đang suy nghĩ...' : 'Chọn chiến binh Đen để đi';
  }
  statusBox.classList.toggle('check', status.code === 'CHECK' || status.code === 'CHECKMATE');

  document.getElementById('chip-white').classList.toggle('active', turn === 'w' && !status.ended);
  document.getElementById('chip-black').classList.toggle('active', turn === 'b' && !status.ended);

  // Captured pieces
  const { capturedByWhite, capturedByBlack } = rules.getCapturedPieces();
  document.getElementById('cap-by-white').textContent = capturedByWhite.map((p) => PIECE_LABELS[p].symbolB).join(' ');
  document.getElementById('cap-by-black').textContent = capturedByBlack.map((p) => PIECE_LABELS[p].symbolW).join(' ');

  // Move list
  const hist = rules.getHistory();
  const listEl = document.getElementById('move-list');
  listEl.innerHTML = '';
  for (let i = 0; i < hist.length; i += 2) {
    const row = document.createElement('div');
    row.className = 'move-row';
    const idxSpan = document.createElement('span');
    idxSpan.className = 'idx';
    idxSpan.textContent = `${i / 2 + 1}.`;
    const whiteSpan = document.createElement('span');
    whiteSpan.textContent = hist[i].san;
    const blackSpan = document.createElement('span');
    blackSpan.textContent = hist[i + 1]?.san || '';
    row.append(idxSpan, whiteSpan, blackSpan);
    listEl.appendChild(row);
  }
  listEl.scrollTop = listEl.scrollHeight;

  // Check highlight ring on king
  if (rules.isCheck() || rules.isCheckmate()) {
    board3D.setCheckSquare(rules.getKingSquare(turn));
  } else {
    board3D.setCheckSquare(null);
  }

  // Last move highlight
  const last = hist[hist.length - 1];
  board3D.setLastMove(last?.from || null, last?.to || null);
}

function showGameOver() {
  const status = rules.getGameStatusText();
  if (!status.ended) return;
  document.getElementById('go-title').textContent = status.title;
  document.getElementById('go-sub').textContent = status.subtitle;
  document.getElementById('gameover-modal').classList.remove('hidden');
}

function cancelPendingFlip() {
  if (pendingFlipTimer) {
    clearTimeout(pendingFlipTimer);
    pendingFlipTimer = null;
  }
}

function setAutoFlipPvp(enabled) {
  autoFlipPvp = Boolean(enabled);
  writeStorage('steppe_chess_auto_flip', autoFlipPvp ? '1' : '0');
  const btn = document.getElementById('btn-auto-flip');
  if (btn) {
    btn.textContent = autoFlipPvp ? 'Bật' : 'Tắt';
    btn.classList.toggle('active', autoFlipPvp);
  }
  if (autoFlipPvp) {
    syncAutoFlipForTurn(0);
  } else {
    cancelPendingFlip();
  }
}

function syncAutoFlipForTurn(delayMs = 240) {
  cancelPendingFlip();
  if (gameMode !== 'pvp' || !autoFlipPvp || !gameStarted || rules.isGameOver() || timeoutWinner) return;
  const targetTurn = rules.getTurn();
  const needFlip = targetTurn === 'b';
  if (flipped === needFlip) return;
  if (delayMs <= 0) {
    flipped = needFlip;
    setCameraPreset(cameraPreset);
    return;
  }
  pendingFlipTimer = setTimeout(() => {
    pendingFlipTimer = null;
    if (gameMode !== 'pvp' || !autoFlipPvp || !gameStarted || busy || rules.isGameOver() || timeoutWinner) return;
    if (rules.getTurn() !== targetTurn) return;
    flipped = targetTurn === 'b';
    setCameraPreset(cameraPreset);
  }, delayMs);
}

function setCameraPreset(preset) {
  orbitVictory = false;
  cameraPreset = preset === 'top' || preset === 'overhead' ? preset : 'tactical';
  const side = flipped ? -1 : 1;
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const overheadY = aspect < 1 ? Math.min(35, 25.4 / Math.max(0.66, aspect)) : 25.4;
  // On portrait phones, stay IN FRONT of the castles (|z| <= 15.6 < castle at z=23) while lifting y so files A–H all fit!
  const portraitTacticalY = Math.min(35, 15.2 / Math.max(0.45, aspect));
  const portraitTacticalZ = 14.8;
  const portraitTopY = Math.min(36, 16.0 / Math.max(0.45, aspect));
  const goalPos =
    cameraPreset === 'overhead'
      ? new THREE.Vector3(0, overheadY, side * 0.44)
      : cameraPreset === 'top'
        ? aspect < 1
          ? new THREE.Vector3(0, portraitTopY, side * 7.8)
          : new THREE.Vector3(0, 19.6, side * 5.8)
        : aspect < 1
          ? new THREE.Vector3(0, portraitTacticalY, side * portraitTacticalZ)
          : new THREE.Vector3(0, 7.6, side * 14.8);
  const goalTarget =
    cameraPreset === 'tactical'
      ? new THREE.Vector3(0, 0.6, 0)
      : cameraPreset === 'overhead'
        ? new THREE.Vector3(0, 0, side * 0.2)
        : new THREE.Vector3(0, 0, 0);

  // Orbit spherically around the board when flipping sides (avoids diving through pieces!)
  const s0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  const s1 = new THREE.Spherical().setFromVector3(goalPos.clone().sub(goalTarget));
  let dTheta = s1.theta - s0.theta;
  while (dTheta > Math.PI) dTheta -= Math.PI * 2;
  while (dTheta < -Math.PI) dTheta += Math.PI * 2;
  if (gameStarted && Math.abs(dTheta) > Math.PI * 0.45) {
    camGoalPos = null;
    camGoalTarget = null;
    camArc = {
      t: 0,
      dur: 0.72,
      r0: s0.radius,
      r1: s1.radius,
      phi0: s0.phi,
      phi1: s1.phi,
      theta0: s0.theta,
      dTheta: Math.abs(Math.abs(dTheta) - Math.PI) < 0.05 ? Math.PI : dTheta,
      target0: controls.target.clone(),
      target1: goalTarget.clone(),
    };
  } else {
    camArc = null;
    camGoalPos = goalPos;
    camGoalTarget = goalTarget;
  }

  const toggleBtn = document.getElementById('btn-cam-toggle');
  if (toggleBtn) {
    if (cameraPreset === 'tactical') toggleBtn.innerHTML = '🗺 <span>Trên cao</span>';
    else if (cameraPreset === 'top') toggleBtn.innerHTML = '⬇ <span>Thẳng đứng</span>';
    else toggleBtn.innerHTML = '🎥 <span>Chiến thuật</span>';
  }
  document.getElementById('btn-cam-tactical')?.classList.toggle('active', cameraPreset === 'tactical');
  document.getElementById('btn-cam-top')?.classList.toggle('active', cameraPreset === 'top');
  document.getElementById('btn-cam-overhead')?.classList.toggle('active', cameraPreset === 'overhead');
}

// ---- Execute Legal Move with Full 3D Choreography ----
async function executeMove(from, to, promotion = 'q') {
  if (busy) return;
  const epoch = gameEpoch;
  const preMovePiece = rules.getPieceAt(from);
  if (!preMovePiece) return;

  const move = rules.makeMove(from, to, promotion);
  if (!move) return;

  busy = true;
  selectedSquare = null;
  legalMoves = [];
  updatePieceHint(null);
  board3D.clearSelection();
  board3D.setHint(null, null);

  const attackerMesh = pieceMeshes.get(from);
  const fromPos = squareToWorldPos(from);
  const toPos = squareToWorldPos(to);

  // Resolve captured piece (note en passant removes pawn on adjacent rank!)
  let capturedSquare = to;
  if (move.flags.includes('e')) {
    const rankOffset = move.color === 'w' ? -1 : 1;
    const capFile = to.charCodeAt(0) - 97;
    const capRank = parseInt(to[1], 10) - 1 + rankOffset;
    capturedSquare = coordsToSquare(capFile, capRank);
  }
  const defenderMesh = move.captured ? pieceMeshes.get(capturedSquare) : null;

  if (attackerMesh && defenderMesh) {
    const atkName = PIECE_LABELS[move.piece].name;
    const defName = PIECE_LABELS[move.captured].name;
    await animator.playBattleCapture(attackerMesh, defenderMesh, fromPos, squareToWorldPos(capturedSquare), atkName, defName);
    if (epoch !== gameEpoch) return;
    glbManager.disposePiece(defenderMesh);
    piecesGroup.remove(defenderMesh);
    pieceMeshes.delete(capturedSquare);
    // If en passant, slide attacker cleanly into actual destination square `to`
    if (capturedSquare !== to) {
      await animator.walkTo(attackerMesh, squareToWorldPos(capturedSquare), toPos, 200, 0.04);
      if (epoch !== gameEpoch) return;
      attackerMesh.position.copy(toPos);
    }
  } else if (attackerMesh) {
    await animator.playMove(attackerMesh, fromPos, toPos);
    if (epoch !== gameEpoch) return;
  }

  pieceMeshes.delete(from);
  if (attackerMesh) {
    attackerMesh.position.copy(toPos);
    attackerMesh.userData.square = to;
    pieceMeshes.set(to, attackerMesh);
  }

  // Handle Castling Rook Movement!
  if (move.flags.includes('k') || move.flags.includes('q')) {
    const rankStr = move.color === 'w' ? '1' : '8';
    const rookFrom = move.flags.includes('k') ? `h${rankStr}` : `a${rankStr}`;
    const rookTo = move.flags.includes('k') ? `f${rankStr}` : `d${rankStr}`;
    const rookMesh = pieceMeshes.get(rookFrom);
    if (rookMesh) {
      await animator.playMove(rookMesh, squareToWorldPos(rookFrom), squareToWorldPos(rookTo));
      if (epoch !== gameEpoch) return;
      pieceMeshes.delete(rookFrom);
      rookMesh.position.copy(squareToWorldPos(rookTo));
      rookMesh.userData.square = rookTo;
      pieceMeshes.set(rookTo, rookMesh);
    }
  }

  // Handle Pawn Promotion Visual Upgrade!
  if (move.promotion && attackerMesh) {
    glbManager.disposePiece(attackerMesh);
    piecesGroup.remove(attackerMesh);
    const promotedMesh = buildPiece(move.promotion, move.color);
    promotedMesh.position.copy(toPos);
    promotedMesh.userData.square = to;
    if (promotedMesh.userData.badge) promotedMesh.userData.badge.visible = showBadges;
    piecesGroup.add(promotedMesh);
    pieceMeshes.set(to, promotedMesh);
    effects.spawnShockwave(toPos, '#fde047', 2.8);
    effects.spawnSoulDissolve(toPos, '#fde047', 24);
    sound.playPromote();
  }

  renderHud();

  // Add Fischer increment to the player who just moved
  if (timeLimitSec > 0 && timeIncSec > 0 && !rules.isGameOver()) {
    clocks[move.color] += timeIncSec;
    updateClockUi(true);
  }

  // Check / Checkmate Audio & Finale
  if (rules.isCheckmate()) {
    const defeatedKingSq = rules.getKingSquare(rules.getTurn());
    const defeatedKing = pieceMeshes.get(defeatedKingSq);
    sound.playVictoryFanfare();
    orbitVictory = true;
    if (defeatedKing) {
      camGoalTarget = defeatedKing.position.clone().add(new THREE.Vector3(0, 1.0, 0));
      await animator.playKingDefeat(defeatedKing);
      if (epoch !== gameEpoch) return;
    }
    busy = false;
    if (gameMode === 'online') {
      if (pendingOnlineFinishRoom) {
        const r = pendingOnlineFinishRoom;
        pendingOnlineFinishRoom = null;
        showOnlineGameOver(r);
      }
    } else {
      setTimeout(showGameOver, 450);
    }
    return;
  }

  if (rules.isGameOver()) {
    busy = false;
    if (gameMode === 'online') {
      if (pendingOnlineFinishRoom) {
        const r = pendingOnlineFinishRoom;
        pendingOnlineFinishRoom = null;
        showOnlineGameOver(r);
      }
    } else {
      showGameOver();
    }
    return;
  }

  if (rules.isCheck()) {
    sound.playCheckHorn();
  }

  busy = false;

  if (gameMode === 'online' && pendingOnlineFinishRoom) {
    const r = pendingOnlineFinishRoom;
    pendingOnlineFinishRoom = null;
    showOnlineGameOver(r);
    return;
  }

  // In 2-player local mode, smoothly rotate board to face the next player's side!
  if (gameMode === 'pvp' && !rules.isGameOver() && !timeoutWinner) {
    syncAutoFlipForTurn(240);
  }

  // Trigger AI turn when playing vs AI (runs in Web Worker off main thread!)
  if (gameMode === 'ai' && rules.getTurn() === 'b' && !rules.isGameOver() && !timeoutWinner) {
    const turnEpoch = gameEpoch;
    setTimeout(async () => {
      if (turnEpoch !== gameEpoch || busy || isUiBlocked() || rules.isGameOver() || timeoutWinner || rules.getTurn() !== 'b') return;
      const best = await computeBestMoveAsync(rules.getFen(), aiLevel);
      if (turnEpoch !== gameEpoch || busy || isUiBlocked() || rules.isGameOver() || timeoutWinner || rules.getTurn() !== 'b') return;
      if (best) {
        await executeMove(best.from, best.to, best.promotion || 'q');
      }
    }, 320);
  }
}

// ---- Ultra-fast Single-Quad Picking (1 hit plane, pointermove throttled to 1/frame!) ----
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };
let pointerDirty = false;
let pendingPointerX = 0;
let pendingPointerY = 0;

function getTileSquareAtClient(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObject(board3D.hitPlane, false);
  return hits.length > 0 ? board3D.pointToSquare(hits[0].point) : null;
}

function canLocalPlayerAct() {
  if (!gameStarted || busy || isUiBlocked() || rules.isGameOver() || timeoutWinner) return false;
  if (gameMode === 'ai' && rules.getTurn() === 'b') return false;
  if (gameMode === 'online') {
    if (!onlineRoom || onlineRoom.status !== 'playing' || !myOnlineColor) return false;
    if (rules.getTurn() !== myOnlineColor) return false;
  }
  return true;
}

function updateHoverFromPendingPointer() {
  if (!pointerDirty) return;
  pointerDirty = false;
  if (!canLocalPlayerAct()) {
    board3D.setHoverSquare(null);
    renderer.domElement.style.cursor = 'default';
    return;
  }
  const sq = getTileSquareAtClient(pendingPointerX, pendingPointerY);
  if (!sq) {
    board3D.setHoverSquare(null);
    renderer.domElement.style.cursor = 'grab';
    return;
  }
  const legal = selectedSquare ? legalMoves.find((m) => m.to === sq) : null;
  if (legal) {
    board3D.setHoverSquare(sq, legal.captured ? 'capture' : 'legal');
    renderer.domElement.style.cursor = 'pointer';
  } else {
    const piece = rules.getPieceAt(sq);
    const canPick = piece && piece.color === rules.getTurn();
    board3D.setHoverSquare(sq, canPick ? 'piece' : 'normal');
    renderer.domElement.style.cursor = canPick ? 'pointer' : 'grab';
  }
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
  sound.ensureContext();
  if (openingIntro) finishOpeningIntro();
});

renderer.domElement.addEventListener('pointermove', (e) => {
  pendingPointerX = e.clientX;
  pendingPointerY = e.clientY;
  pointerDirty = true;
});

renderer.domElement.addEventListener('pointerleave', () => {
  pointerDirty = false;
  board3D.setHoverSquare(null);
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (!canLocalPlayerAct()) return;
  const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  if (dist > 6) return; // ignore camera drags

  const clickedSq = getTileSquareAtClient(e.clientX, e.clientY);
  if (!clickedSq) return;

  // Check if clicking a legal destination square
  if (selectedSquare && legalMoves.some((m) => m.to === clickedSq)) {
    board3D.setHoverSquare(null);
    if (rules.isPromotionMove(selectedSquare, clickedSq)) {
      pendingPromotion = { from: selectedSquare, to: clickedSq };
      document.getElementById('promo-modal').classList.remove('hidden');
      return;
    }
    if (gameMode === 'online') {
      const fromSq = selectedSquare;
      selectedSquare = null;
      legalMoves = [];
      board3D.clearSelection();
      void online.makeMove(fromSq, clickedSq, 'q', rules.getHistory().length);
      return;
    }
    void executeMove(selectedSquare, clickedSq);
    return;
  }

  // Otherwise select friendly warrior (or peek enemy piece name!)
  const piece = rules.getPieceAt(clickedSq);
  if (piece && piece.color === rules.getTurn()) {
    selectedSquare = clickedSq;
    legalMoves = rules.getLegalMovesFrom(clickedSq);
    board3D.showSelection(clickedSq, legalMoves);
    updatePieceHint(piece, clickedSq, legalMoves.length);
    sound.playSelect();
  } else if (piece) {
    selectedSquare = null;
    legalMoves = [];
    board3D.clearSelection();
    updatePieceHint(piece, clickedSq, null);
    sound.playSelect();
  } else {
    selectedSquare = null;
    legalMoves = [];
    board3D.clearSelection();
    updatePieceHint(null);
  }
});

// ---- Online Multiplayer Client & UI ----
function syncOnlineUi() {
  const isOnline = gameMode === 'online' && Boolean(onlineRoom);
  const badge = document.getElementById('online-badge');
  const label = document.getElementById('online-room-label');
  const whiteNameEl = document.querySelector('#chip-white strong');
  const blackNameEl = document.querySelector('#chip-black strong');

  if (badge) badge.classList.toggle('hidden', !isOnline);
  if (isOnline && label) {
    const colorTxt = myOnlineColor === 'w' ? 'Trắng' : myOnlineColor === 'b' ? 'Đen' : 'Khán giả';
    label.textContent = `PHÒNG: ${onlineRoom.code} · Bạn: ${colorTxt}`;
  }

  if (whiteNameEl) whiteNameEl.textContent = isOnline ? onlineRoom.whiteName || 'Chờ đối thủ...' : 'Anh Hùng';
  if (blackNameEl) blackNameEl.textContent = isOnline ? onlineRoom.blackName || 'Chờ đối thủ...' : 'Quân Xương';

  const canResign = isOnline && onlineRoom.status === 'playing';
  document.getElementById('btn-resign')?.classList.toggle('hidden', !canResign);
  document.getElementById('m-btn-resign')?.classList.toggle('hidden', !canResign);

  for (const id of ['btn-undo', 'btn-hint', 'm-btn-undo', 'm-btn-hint']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.disabled = isOnline;
    el.style.opacity = isOnline ? '0.45' : '';
    el.style.pointerEvents = isOnline ? 'none' : '';
  }

  const replayBtn = document.getElementById('btn-go-replay');
  if (replayBtn) {
    if (isOnline && onlineRoom.status === 'finished') {
      const myVoted = myOnlineColor && onlineRoom.rematchVotes?.[myOnlineColor];
      const oppColor = myOnlineColor === 'w' ? 'b' : 'w';
      const oppVoted = onlineRoom.rematchVotes?.[oppColor];
      if (myVoted) {
        replayBtn.textContent = '⏳ Đang chờ đối thủ...';
        replayBtn.disabled = true;
      } else if (oppVoted) {
        replayBtn.textContent = '⚔ Chấp nhận Tái đấu!';
        replayBtn.disabled = false;
      } else {
        replayBtn.textContent = '🔄 Tái đấu (Đổi màu)';
        replayBtn.disabled = false;
      }
    } else {
      replayBtn.textContent = 'Chơi lại ngay';
      replayBtn.disabled = false;
    }
  }
}

function showOnlineGameOver(room) {
  if (!room || room.status !== 'finished') return;
  const winnerLabel = room.winnerColor === 'w' ? `${room.whiteName} (Trắng)` : room.winnerColor === 'b' ? `${room.blackName} (Đen)` : '';
  let title = 'VÁN ĐẤU KẾT THÚC';
  let sub = '';
  if (room.endReason === 'CHECKMATE') {
    title = 'CHIẾU HẾT!';
    sub = `${winnerLabel} toàn thắng!`;
  } else if (room.endReason === 'RESIGN') {
    title = 'ĐẦU HÀNG';
    sub = `${winnerLabel} chiến thắng do đối thủ đầu hàng.`;
  } else if (room.endReason === 'TIMEOUT') {
    title = 'HẾT GIỜ!';
    sub = `${winnerLabel} chiến thắng do đối thủ hết thời gian.`;
  } else if (room.endReason === 'ABANDON') {
    title = 'BỎ TRẬN';
    sub = `${winnerLabel} chiến thắng do đối thủ mất kết nối quá lâu.`;
  } else if (room.endReason === 'STALEMATE') {
    title = 'HÒA CỜ (BẾ TẮC)';
    sub = 'Không còn nước đi hợp lệ.';
  } else {
    title = 'HÒA CỜ';
    sub = 'Hai kỳ thủ bất phân thắng bại.';
  }
  timeoutWinner = room.endReason === 'TIMEOUT' ? room.winnerColor : null;
  if (room.winnerColor) {
    orbitVictory = true;
    sound.playVictoryFanfare();
  }
  document.getElementById('status-title').textContent = title;
  document.getElementById('status-sub').textContent = sub;
  document.getElementById('status-box').classList.toggle('check', room.endReason === 'CHECKMATE' || room.endReason === 'TIMEOUT');
  document.getElementById('chip-white').classList.remove('active');
  document.getElementById('chip-black').classList.remove('active');
  document.getElementById('go-title').textContent = title;
  document.getElementById('go-sub').textContent = sub;
  syncOnlineUi();
  document.getElementById('gameover-modal').classList.remove('hidden');
}

function openWaitingModal({ title, sub, code = null }) {
  waitingModalOpen = true;
  document.getElementById('waiting-title').textContent = title;
  document.getElementById('waiting-sub').textContent = sub;
  const codeBox = document.getElementById('waiting-code-box');
  if (code) {
    codeBox.classList.remove('hidden');
    document.getElementById('waiting-room-code').textContent = code;
  } else {
    codeBox.classList.add('hidden');
  }
  document.getElementById('waiting-modal').classList.remove('hidden');
}

function closeWaitingModal() {
  waitingModalOpen = false;
  document.getElementById('waiting-modal').classList.add('hidden');
}

function openOnlineModal(tab = 'play') {
  closeDrawer();
  closeSettings();
  onlineModalOpen = true;
  const nameInput = document.getElementById('input-player-name');
  if (nameInput && !nameInput.value && online.name) nameInput.value = online.name;
  document.getElementById('online-modal').classList.remove('hidden');
  switchOnlineTab(tab);
}

function closeOnlineModal() {
  onlineModalOpen = false;
  document.getElementById('online-modal').classList.add('hidden');
}

function setOnlineStatus(msg, isError = false) {
  const el = document.getElementById('online-status-msg');
  if (!el) return;
  el.textContent = msg;
  el.style.color = isError ? '#fda4af' : '';
}

async function copyRoomInvite(code) {
  if (!code) return;
  const link = `${window.location.origin}/?room=${encodeURIComponent(code)}`;
  try {
    await navigator.clipboard.writeText(link);
    showToast(`Đã chép link mời phòng ${code}!`);
  } catch {
    const tmp = document.createElement('textarea');
    tmp.value = link;
    document.body.appendChild(tmp);
    tmp.select();
    document.execCommand('copy');
    tmp.remove();
    showToast(`Đã chép mã/link phòng ${code}!`);
  }
}

function hydrateOnlineRoomState(room, color) {
  gameEpoch += 1;
  animator.cancelAll();
  cancelPendingFlip();
  camArc = null;
  pendingOnlineFinishRoom = null;
  onlineRoom = room;
  myOnlineColor = color;
  gameMode = 'online';
  gameStarted = true;
  busy = false;
  orbitVictory = false;
  timeoutWinner = null;
  selectedSquare = null;
  legalMoves = [];
  inWaitingQueue = false;
  closeOnlineModal();
  closeSettings();
  closeDrawer();

  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  document.getElementById('gameover-modal').classList.add('hidden');

  timeLimitSec = Number(room.timeLimitSec) || 0;
  timeIncSec = Number(room.timeIncSec) || 0;
  clocks = { w: (Number(room.whiteMs) || 0) / 1000, b: (Number(room.blackMs) || 0) / 1000 };

  rules.reset();
  for (const m of room.moves || []) {
    rules.makeMove(m.from, m.to, m.promotion || 'q');
  }
  board3D.clearSelection();
  board3D.setHint(null, null);
  board3D.setCheckSquare(null);
  spawnPiecesFromBoard();
  renderHud();
  updateClockUi(true);
  syncOnlineUi();
  flipped = color === 'b';
  setCameraPreset('tactical');

  if (room.status === 'waiting') {
    openWaitingModal({
      title: 'Đang chờ đối thủ vào phòng',
      sub: 'Gửi mã phòng hoặc đường link bên dưới cho bạn bè để khai chiến ngay:',
      code: room.code,
    });
  } else {
    closeWaitingModal();
    if (room.status === 'playing') {
      showToast(`Vào trận! Bạn cầm quân ${color === 'w' ? 'Trắng (Anh Hùng)' : 'Đen (Quân Xương)'}.`, 3200);
      if (!room.moves || room.moves.length === 0) startOpeningIntro();
    } else if (room.status === 'finished') {
      showOnlineGameOver(room);
    }
  }
}

const online = new OnlineClient({
  onConnection: (ok, info = {}) => {
    if (ok && info.reconnected && gameMode === 'online' && onlineRoom) {
      showToast('Đã kết nối lại phòng đấu!', 2500);
    } else if (!ok && info.replaced) {
      showToast('Phiên đấu đã được mở ở tab/thiết bị khác.', 4000);
    } else if (!ok && info.reconnecting && gameMode === 'online' && onlineRoom?.status === 'playing') {
      showToast('Mất kết nối — đang tự động kết nối lại...', 3500);
    }
  },
  onRoomJoined: ({ color, room }) => {
    sound.ensureContext();
    hydrateOnlineRoomState(room, color);
  },
  onRoomState: (room) => {
    const prevStatus = onlineRoom?.status;
    onlineRoom = room;
    timeLimitSec = Number(room.timeLimitSec) || 0;
    timeIncSec = Number(room.timeIncSec) || 0;
    clocks = { w: (Number(room.whiteMs) || 0) / 1000, b: (Number(room.blackMs) || 0) / 1000 };
    updateClockUi(true);
    syncOnlineUi();

    if (prevStatus === 'waiting' && room.status === 'playing') {
      closeWaitingModal();
      renderHud();
      showToast(`Đối thủ ${myOnlineColor === 'w' ? room.blackName : room.whiteName} đã vào phòng — bắt đầu!`, 3200);
      if (!room.moves || room.moves.length === 0) startOpeningIntro();
      else sound.playCheckHorn();
    } else if (room.status === 'finished') {
      closeWaitingModal();
      if (busy) {
        pendingOnlineFinishRoom = room;
      } else {
        showOnlineGameOver(room);
      }
    } else {
      renderHud();
    }
  },
  onMoveApplied: ({ move, room }) => {
    onlineRoom = room;
    onlineMoveQueue = onlineMoveQueue.then(async () => {
      if (rules.getHistory().length < move.ply) {
        await executeMove(move.from, move.to, move.promotion || 'q');
      }
      clocks = { w: (Number(room.whiteMs) || 0) / 1000, b: (Number(room.blackMs) || 0) / 1000 };
      updateClockUi(true);
      syncOnlineUi();
    });
  },
  onMatchmakingWaiting: () => {
    inWaitingQueue = true;
    closeOnlineModal();
    openWaitingModal({
      title: 'Đang ghép đối thủ ngẫu nhiên...',
      sub: 'Hệ thống sẽ tự động mở bàn cờ ngay khi có kỳ thủ khác cùng tham gia.',
      code: null,
    });
  },
  onMatchmakingCancelled: () => {
    inWaitingQueue = false;
    closeWaitingModal();
    openOnlineModal('play');
  },
  onError: (message) => {
    setOnlineStatus(message || 'Có lỗi xảy ra.', true);
    showToast(message || 'Không thực hiện được yêu cầu.', 3200);
  },
});

async function refreshPublicRooms() {
  const listEl = document.getElementById('public-rooms-list');
  if (!listEl) return;
  listEl.innerHTML = '<div class="setting-hint">Đang tải danh sách phòng...</div>';
  try {
    const data = await online.listPublicRooms();
    listEl.innerHTML = renderPublicRoomsHtml(data.rooms || []);
    listEl.querySelectorAll('[data-join-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = document.getElementById('input-player-name')?.value?.trim() || 'Kỳ thủ';
        online.setName(name);
        void online.joinRoom(btn.dataset.joinRoom);
      });
    });
  } catch (err) {
    listEl.textContent = err.message || 'Không tải được phòng.';
  }
}

async function refreshMatchHistory() {
  const listEl = document.getElementById('match-history-list');
  if (!listEl) return;
  listEl.innerHTML = '<div class="setting-hint">Đang tải lịch sử đấu...</div>';
  try {
    const data = await online.listRecentMatches();
    listEl.innerHTML = renderMatchHistoryHtml(data.matches || []);
  } catch (err) {
    listEl.textContent = err.message || 'Không tải được lịch sử.';
  }
}

async function refreshLeaderboard() {
  const listEl = document.getElementById('leaderboard-list');
  if (!listEl) return;
  listEl.innerHTML = '<div class="setting-hint">Đang tải bảng xếp hạng...</div>';
  try {
    const data = await online.getLeaderboard();
    listEl.innerHTML = renderLeaderboardHtml(data.players || []);
  } catch (err) {
    listEl.textContent = err.message || 'Không tải được xếp hạng.';
  }
}

function switchOnlineTab(tab) {
  document.querySelectorAll('[data-otab]').forEach((b) => b.classList.toggle('active', b.dataset.otab === tab));
  document.querySelectorAll('.otab-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `otab-${tab}`));
  if (tab === 'rooms') void refreshPublicRooms();
  else if (tab === 'history') void refreshMatchHistory();
  else if (tab === 'rank') void refreshLeaderboard();
}

// ---- Mobile Drawer Helpers ----
function openDrawer() {
  document.getElementById('mobile-drawer')?.classList.remove('hidden');
  document.getElementById('mobile-drawer-backdrop')?.classList.remove('hidden');
}

function closeDrawer() {
  document.getElementById('mobile-drawer')?.classList.add('hidden');
  document.getElementById('mobile-drawer-backdrop')?.classList.add('hidden');
}

// ---- Fierce Two-Act Opening Deployment: King Sword-Raise Command -> Full-Army Charge! (Skippable!) ----
function easeOutBackSoft(t) {
  const c1 = 1.15;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function finishOpeningIntro() {
  if (!openingIntro) return;
  for (const it of openingIntro.items) {
    it.mesh.position.copy(it.endPos);
    it.mesh.scale.set(1, 1, 1);
    const f = it.mesh.userData.facing;
    if (f) {
      f.rotation.x = 0;
      f.rotation.z = 0;
      f.rotation.y = it.baseYaw;
      f.scale.set(1, 1, 1);
      f.position.y = 0;
    }
    if (it.mesh.userData.isGlb) glbManager.playAction(it.mesh, 'idle', 0.16);
  }
  openingIntro = null;
  busy = false;
  battleMoodActive = false;
  battleBannerEl?.classList.add('hidden');
  markShadowDirty();
}

function startOpeningIntro() {
  if (rules.getHistory().length > 0) return;
  finishOpeningIntro();
  const items = [];
  const kings = [];
  for (const [sq, mesh] of pieceMeshes.entries()) {
    const piece = rules.getPieceAt(sq);
    if (!piece) continue;
    const endPos = squareToWorldPos(sq);
    const fileIdx = sq.charCodeAt(0) - 97;
    const centerBias = Math.abs(fileIdx - 3.5);
    const zSign = piece.color === 'w' ? 1 : -1;
    const baseYaw = piece.color === 'w' ? 0 : Math.PI;
    const isKing = piece.type === 'k';
    const isQueen = piece.type === 'q';
    const isKnight = piece.type === 'n';
    const isRook = piece.type === 'r';
    const isBishop = piece.type === 'b';

    if (isKing) {
      // Kings stride boldly RIGHT into the open edge of the board (clear of bottom dock!) to raise swords & command!
      const cmdPos = new THREE.Vector3(endPos.x, 0, zSign * 5.0);
      mesh.position.copy(cmdPos);
      mesh.scale.set(1.22, 1.22, 1.22);
      const facing = mesh.userData.facing;
      if (facing) {
        facing.rotation.set(0.14, baseYaw, 0);
      }
      if (mesh.userData.isGlb) glbManager.playAction(mesh, 'cheer', 0.06);
      const cmdColor = piece.color === 'w' ? '#fde047' : '#ff7b1c';
      // Crisp glowing aura ring + outward sparks + side blade glint (NO thick pillar blocking the King!)
      effects.spawnRuneSigil(cmdPos, cmdColor, 2.1, 1.15);
      effects.spawnShockwave(cmdPos, cmdColor, 2.8);
      effects.spawnSparks(cmdPos.clone().add(new THREE.Vector3(piece.color === 'w' ? 0.55 : -0.55, 2.0, 0)), cmdColor, 22);
      kings.push({ mesh, color: piece.color, cmdPos, endPos, baseYaw, cmdColor });
      items.push({
        mesh, type: 'k', color: piece.color, startPos: cmdPos, endPos,
        delay: 1.06, dur: 0.56, hop: 0.24, baseYaw, isKing: true, landed: false, started: true, lastDust: 0,
      });
      continue;
    }

    // All other 30 warriors wait poised at the castle gate, ready to storm forward on the King's signal!
    const gateSpread = piece.type === 'p' ? 0.62 : isQueen ? 0.52 : 0.76;
    const startPos = new THREE.Vector3(endPos.x * gateSpread, 0, zSign * 11.6);
    const delay =
      piece.type === 'p'
        ? 0.92 + centerBias * 0.055
        : isQueen
          ? 1.18
          : 1.12 + (3.5 - centerBias) * 0.05;
    const dur = isQueen ? 0.58 : isKnight ? 0.54 : isRook ? 0.58 : 0.48;
    const hop = isKnight ? 1.25 : isQueen ? 0.52 : isBishop ? 0.56 : piece.type === 'p' ? 0.44 : 0.30;
    mesh.position.copy(startPos);
    mesh.scale.set(0.01, 0.01, 0.01);
    items.push({
      mesh, type: piece.type, color: piece.color, startPos, endPos,
      delay, dur, hop, baseYaw, isKing: false, landed: false, started: false, lastDust: 0,
    });
  }

  openingIntro = { elapsed: 0, total: 2.38, items, kings, slashPlayed: false, hoofPlayed: false };
  busy = true;
  battleMoodActive = true; // Dramatic dimmed spotlight while Kings raise their swords!
  if (battleBannerEl) {
    battleBannerEl.textContent = '👑 QUỐC VƯƠNG HẠ LỆNH!';
    battleBannerEl.classList.remove('hidden');
  }
  sound.playBattleStartDrum();
  markShadowDirty();
}

function updateOpeningIntro(dt) {
  if (!openingIntro) return;
  openingIntro.elapsed += dt;
  const eTime = openingIntro.elapsed;

  // ACT 1: Kings roar skyward with raised swords & golden aura (0.00 -> 0.88s)
  if (eTime < 0.88) {
    const pulse = Math.sin(Math.min(1, eTime / 0.88) * Math.PI);
    for (const k of openingIntro.kings) {
      k.mesh.position.y = pulse * 0.34;
      const sc = 1.12 + pulse * 0.14;
      k.mesh.scale.set(sc, sc, sc);
      if (k.mesh.userData.facing) {
        k.mesh.userData.facing.rotation.set(0.18 * pulse, k.baseYaw, 0);
      }
    }
  }

  // COMMAND SLASH DROP at 0.88s -> Sunlight blasts bright & ENTIRE ARMY STORMS FORWARD!
  if (!openingIntro.slashPlayed && eTime >= 0.88) {
    openingIntro.slashPlayed = true;
    battleMoodActive = false;
    effects.addShake(0.32);
    sound.playChargeRoar();
    if (battleBannerEl) battleBannerEl.textContent = '⚔ TOÀN QUÂN XUNG TRẬN!';
    for (const k of openingIntro.kings) {
      k.mesh.position.y = 0;
      if (k.mesh.userData.isGlb) glbManager.playAction(k.mesh, 'attack', 0.06);
      const fwd = k.cmdPos.clone().add(new THREE.Vector3(0, 1.15, k.color === 'w' ? -0.9 : 0.9));
      effects.spawnSlashArc(fwd, k.baseYaw, k.cmdColor, 2.25);
      effects.spawnShockwave(k.cmdPos, k.cmdColor, 3.8);
      effects.spawnDust(k.cmdPos, 14, 0.85);
    }
  }

  if (!openingIntro.hoofPlayed && eTime >= 1.18) {
    openingIntro.hoofPlayed = true;
    sound.playHoofGallop();
  }

  // ACT 2: Fierce charging sprint & aggressive slam landings!
  for (const it of openingIntro.items) {
    const u = (eTime - it.delay) / it.dur;
    const facing = it.mesh.userData.facing;
    if (it.isKing && u <= 0) continue;
    if (u <= 0) {
      it.mesh.position.copy(it.startPos);
      it.mesh.scale.set(0.01, 0.01, 0.01);
      continue;
    }
    if (!it.started) {
      it.started = true;
      it.mesh.scale.set(1, 1, 1);
      if (it.mesh.userData.isGlb) glbManager.playAction(it.mesh, 'move', 0.08);
      effects.spawnDust(it.startPos, it.type === 'p' ? 3 : 6, 0.45);
    }
    if (u >= 1) {
      if (!it.landed) {
        it.landed = true;
        it.mesh.position.copy(it.endPos);
        it.mesh.scale.set(1, 1, 1);
        if (facing) {
          facing.rotation.set(0, it.baseYaw, 0);
          facing.scale.set(1, 1, 1);
          facing.position.y = 0;
        }
        if (it.mesh.userData.isGlb) glbManager.playAction(it.mesh, 'idle', 0.16);
        const palColor = it.mesh.userData.palette?.magic || (it.color === 'w' ? '#38bdf8' : '#f97316');
        if (it.type === 'k' || it.type === 'q') {
          effects.spawnShockwave(it.endPos, it.type === 'k' ? '#fde047' : palColor, 2.6);
          effects.spawnSparks(it.endPos.clone().add(new THREE.Vector3(0, 0.7, 0)), it.type === 'k' ? '#fde047' : palColor, 16);
        } else if (it.type === 'r') {
          effects.spawnShockwave(it.endPos, palColor, 1.9);
          effects.spawnDust(it.endPos, 10, 0.65);
          effects.addShake(0.09);
        } else if (it.type === 'n') {
          effects.spawnDust(it.endPos, 9, 0.58);
          effects.addShake(0.06);
        } else if (it.type === 'b') {
          effects.spawnSparks(it.endPos.clone().add(new THREE.Vector3(0, 0.5, 0)), palColor, 9);
        } else {
          effects.spawnDust(it.endPos, 5, 0.36);
        }
      }
      continue;
    }
    const eased = 1 - Math.pow(1 - u, 3);
    const sc = it.isKing ? THREE.MathUtils.lerp(1.22, 1.0, eased) : Math.min(1, easeOutBackSoft(Math.min(1, u * 3.6)));
    it.mesh.scale.set(sc, sc, sc);
    it.mesh.position.lerpVectors(it.startPos, it.endPos, eased);
    const bounces = it.type === 'p' ? 2 : it.type === 'r' ? 2 : 1;
    it.mesh.position.y = Math.abs(Math.sin(u * Math.PI * bounces)) * it.hop * (1 - u * 0.16);
    if (facing) {
      // Aggressive forward sprint lean (or proud march-back for Kings)!
      facing.rotation.x = it.isKing ? 0.08 * (1 - u) : -0.26 * (1 - u * 0.55);
      facing.rotation.z = Math.sin(u * Math.PI * bounces * 2) * (it.type === 'p' ? 0.13 : 0.07) * (1 - u);
      facing.rotation.y = it.baseYaw;
    }
    // Fierce trailing dust while storming in!
    if (!it.isKing && eTime - it.lastDust > 0.16 && (it.type === 'n' || it.type === 'r' || (it.type === 'p' && Math.random() < 0.45))) {
      it.lastDust = eTime;
      effects.spawnDust(it.mesh.position, 2, 0.28);
    }
  }
  if (eTime >= openingIntro.total) {
    finishOpeningIntro();
  }
}

// ---- UI Controls & Events ----
function startGame() {
  sound.ensureContext();
  if (gameMode === 'online') {
    openOnlineModal('play');
    return;
  }
  gameEpoch += 1;
  animator.cancelAll();
  cancelPendingFlip();
  finishOpeningIntro();
  busy = false;
  camArc = null;
  onlineRoom = null;
  myOnlineColor = null;
  pendingOnlineFinishRoom = null;
  closeWaitingModal();
  closeOnlineModal();
  closeDrawer();
  gameStarted = true;
  orbitVictory = false;
  closeSettings();
  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  document.getElementById('gameover-modal').classList.add('hidden');
  rules.reset();
  resetClocks();
  selectedSquare = null;
  legalMoves = [];
  updatePieceHint(null);
  board3D.clearSelection();
  board3D.setHint(null, null);
  board3D.setCheckSquare(null);
  spawnPiecesFromBoard();
  syncOnlineUi();
  renderHud();
  flipped = false;
  setCameraPreset('tactical');
  startOpeningIntro();
}

function syncTimeButtons() {
  document.querySelectorAll('[data-time]').forEach((b) => b.classList.toggle('active', Number(b.dataset.time) === timeLimitSec));
  document.querySelectorAll('[data-set-time]').forEach((b) => b.classList.toggle('active', Number(b.dataset.setTime) === timeLimitSec));
  const minIn = document.getElementById('input-time-min');
  const incIn = document.getElementById('input-time-inc');
  if (minIn) minIn.value = String(Math.floor(timeLimitSec / 60));
  if (incIn) incIn.value = String(timeIncSec);
}

function setTimeControl(totalSec, incSec = timeIncSec, resetNow = true) {
  timeLimitSec = Math.max(0, Math.min(180 * 60, Math.floor(totalSec)));
  timeIncSec = Math.max(0, Math.min(60, Math.floor(incSec)));
  writeStorage('steppe_chess_time_min', Math.floor(timeLimitSec / 60));
  writeStorage('steppe_chess_time_inc', timeIncSec);
  syncTimeButtons();
  if (resetNow) {
    resetClocks();
  } else {
    updateClockUi(true);
  }
}

function openSettings() {
  settingsOpen = true;
  syncTimeButtons();
  document.getElementById('settings-modal').classList.remove('hidden');
}

function closeSettings() {
  settingsOpen = false;
  document.getElementById('settings-modal').classList.add('hidden');
}

// Start screen pills
document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    gameMode = btn.dataset.mode;
    document.getElementById('ai-level-group').style.display = gameMode === 'ai' ? 'block' : 'none';
  });
});

document.querySelectorAll('[data-level]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-level]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    aiLevel = btn.dataset.level;
  });
});

function applySpeed(mode) {
  animator.speedMode = mode;
  document.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('active', b.dataset.speed === mode));
  document.querySelectorAll('[data-set-speed]').forEach((b) => b.classList.toggle('active', b.dataset.setSpeed === mode));
}

let activeDpr = 1.0;
let fpsWindowTime = 0;
let fpsWindowFrames = 0;
let highFpsStreak = 0;
let qualityLevel = loadQualityPref(QUALITY_PRESETS);

function applyQuality(level) {
  const cfg = QUALITY_PRESETS[level] || QUALITY_PRESETS.balanced;
  qualityLevel = QUALITY_PRESETS[level] ? level : 'balanced';
  writeStorage('steppe_chess_quality', qualityLevel);

  const prevShadows = renderer.shadowMap.enabled;
  const targetType = cfg.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  const prevType = renderer.shadowMap.type;

  activeDpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
  renderer.setPixelRatio(activeDpr);
  highFpsStreak = 0;
  fpsWindowTime = 0;
  fpsWindowFrames = 0;
  renderer.shadowMap.enabled = cfg.shadows;
  renderer.shadowMap.type = targetType;
  sunLight.castShadow = cfg.shadows;

  if (sunLight.shadow.mapSize.x !== cfg.shadowSize || sunLight.shadow.mapSize.y !== cfg.shadowSize) {
    sunLight.shadow.mapSize.set(cfg.shadowSize, cfg.shadowSize);
    if (sunLight.shadow.map) {
      sunLight.shadow.map.dispose();
      sunLight.shadow.map = null;
    }
  } else if (!cfg.shadows && sunLight.shadow.map) {
    sunLight.shadow.map.dispose();
    sunLight.shadow.map = null;
  }

  if (prevShadows !== cfg.shadows || prevType !== targetType) {
    scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) m.needsUpdate = true;
    });
  }
  renderer.shadowMap.needsUpdate = true;
  steppeWorld.setQuality(qualityLevel);

  document.querySelectorAll('[data-set-quality]').forEach((b) => {
    b.classList.toggle('active', b.dataset.setQuality === qualityLevel);
  });
}

applyQuality(qualityLevel);
applySpeed('cinematic');
applyPalette(paletteMode);
syncTimeButtons();
updateClockUi(true);
setBadgesVisible(showBadges);
setAutoFlipPvp(autoFlipPvp);

document.querySelectorAll('[data-speed]').forEach((btn) => {
  btn.addEventListener('click', () => applySpeed(btn.dataset.speed));
});
document.querySelectorAll('[data-set-speed]').forEach((btn) => {
  btn.addEventListener('click', () => applySpeed(btn.dataset.setSpeed));
});
document.querySelectorAll('[data-set-quality]').forEach((btn) => {
  btn.addEventListener('click', () => applyQuality(btn.dataset.setQuality));
});
document.querySelectorAll('[data-time]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (gameMode === 'online' && onlineRoom) {
      showToast('Thời gian phòng Online do máy chủ khóa cố định.');
      return;
    }
    setTimeControl(Number(btn.dataset.time), timeIncSec, true);
  });
});
document.querySelectorAll('[data-set-time]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (gameMode === 'online' && onlineRoom) {
      showToast('Thời gian phòng Online do máy chủ khóa cố định.');
      return;
    }
    setTimeControl(Number(btn.dataset.setTime), timeIncSec, true);
  });
});
document.querySelectorAll('[data-palette-start]').forEach((btn) => {
  btn.addEventListener('click', () => applyPalette(btn.dataset.paletteStart));
});
document.querySelectorAll('[data-palette]').forEach((btn) => {
  btn.addEventListener('click', () => applyPalette(btn.dataset.palette));
});

document.getElementById('btn-apply-time').addEventListener('click', () => {
  if (gameMode === 'online' && onlineRoom) {
    showToast('Thời gian phòng Online do máy chủ khóa cố định.');
    return;
  }
  const mins = Number(document.getElementById('input-time-min').value);
  const inc = Number(document.getElementById('input-time-inc').value);
  const safeMin = Number.isFinite(mins) ? Math.max(0, Math.min(180, Math.floor(mins))) : 0;
  const safeInc = Number.isFinite(inc) ? Math.max(0, Math.min(60, Math.floor(inc))) : 0;
  setTimeControl(safeMin * 60, safeInc, true);
  const hintEl = document.getElementById('time-hint');
  if (hintEl) {
    hintEl.textContent =
      safeMin === 0
        ? 'Đã đặt: Không giới hạn thời gian.'
        : `Đã áp dụng: ${safeMin} phút${safeInc > 0 ? ` +${safeInc}s/nước` : ''} (đồng hồ đã đặt lại).`;
  }
});

function returnToMainMenu() {
  gameEpoch += 1;
  animator.cancelAll();
  busy = false;
  cancelPendingFlip();
  finishOpeningIntro();
  closeDrawer();
  closeOnlineModal();
  closeWaitingModal();
  closeSettings();
  if (gameMode === 'online' || onlineRoom) {
    online.leaveRoom();
    onlineRoom = null;
    myOnlineColor = null;
    pendingOnlineFinishRoom = null;
    gameMode = 'ai';
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'ai'));
    document.getElementById('ai-level-group').style.display = 'block';
  }
  camArc = null;
  gameStarted = false;
  orbitVictory = false;
  syncOnlineUi();
  document.getElementById('gameover-modal').classList.add('hidden');
  document.getElementById('hud').classList.add('hidden');
  document.getElementById('start-screen').classList.remove('hidden');
}

function handleRestartClick() {
  if (gameMode === 'online') {
    if (onlineRoom?.status === 'playing' && !window.confirm('Rời phòng đấu Online hiện tại và về sảnh?')) return;
    online.leaveRoom();
    onlineRoom = null;
    myOnlineColor = null;
    pendingOnlineFinishRoom = null;
    closeWaitingModal();
    syncOnlineUi();
    openOnlineModal('play');
    return;
  }
  startGame();
}

function handleResignClick() {
  if (gameMode !== 'online' || !onlineRoom || onlineRoom.status !== 'playing') return;
  if (window.confirm('Bạn chắc chắn muốn đầu hàng ván đấu này?')) {
    void online.resign();
  }
}

document.getElementById('btn-start').addEventListener('click', startGame);
document.getElementById('btn-restart').addEventListener('click', handleRestartClick);
document.getElementById('btn-resign')?.addEventListener('click', handleResignClick);
document.getElementById('btn-go-replay').addEventListener('click', () => {
  if (gameMode === 'online' && onlineRoom?.status === 'finished') {
    void online.rematch();
    showToast('Đã gửi yêu cầu tái đấu (đổi màu quân).');
    return;
  }
  startGame();
});
document.getElementById('btn-go-menu').addEventListener('click', returnToMainMenu);

// Promotion modal choice
document.querySelectorAll('.promo-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById('promo-modal').classList.add('hidden');
    if (pendingPromotion) {
      const { from, to } = pendingPromotion;
      pendingPromotion = null;
      if (gameMode === 'online') {
        void online.makeMove(from, to, btn.dataset.piece, rules.getHistory().length);
      } else {
        void executeMove(from, to, btn.dataset.piece);
      }
    }
  });
});

// Shared action helpers for Desktop Dock & Mobile Drawer
async function handleHintAction() {
  if (gameMode === 'online') {
    showToast('Không dùng gợi ý trong trận Online.');
    return;
  }
  if (busy || isUiBlocked() || timeoutWinner || rules.isGameOver()) return;
  const best = await computeBestMoveAsync(rules.getFen(), 'medium');
  if (best && !busy && !rules.isGameOver()) {
    board3D.setHint(best.from, best.to);
    sound.playSelect();
  }
}

function handleUndoAction() {
  if (gameMode === 'online') {
    showToast('Không được đi lại trong trận Online.');
    return;
  }
  if (busy) return;
  gameEpoch += 1;
  animator.cancelAll();
  orbitVictory = false;
  timeoutWinner = null;
  document.getElementById('gameover-modal').classList.add('hidden');
  if (gameMode === 'ai' && rules.getHistory().length >= 2) {
    rules.undo();
    rules.undo();
  } else {
    rules.undo();
  }
  selectedSquare = null;
  legalMoves = [];
  updatePieceHint(null);
  board3D.clearSelection();
  board3D.setHint(null, null);
  spawnPiecesFromBoard();
  renderHud();
  updateClockUi(true);
  syncAutoFlipForTurn(0);
}

const CAM_ORDER = ['tactical', 'top', 'overhead'];
function handleCycleCam() {
  const next = CAM_ORDER[(CAM_ORDER.indexOf(cameraPreset) + 1) % CAM_ORDER.length];
  setCameraPreset(next);
}

function handleFlipBoard() {
  cancelPendingFlip();
  flipped = !flipped;
  setCameraPreset(cameraPreset);
}

// Bottom Dock Controls
document.getElementById('btn-hint').addEventListener('click', handleHintAction);
document.getElementById('btn-undo').addEventListener('click', handleUndoAction);
document.getElementById('btn-cam-toggle').addEventListener('click', handleCycleCam);
document.getElementById('btn-cam-tactical').addEventListener('click', () => setCameraPreset('tactical'));
document.getElementById('btn-cam-top').addEventListener('click', () => setCameraPreset('top'));
document.getElementById('btn-cam-overhead').addEventListener('click', () => setCameraPreset('overhead'));
document.getElementById('btn-flip').addEventListener('click', handleFlipBoard);

// Mobile Hamburger & Drawer Controls
document.getElementById('btn-hamburger')?.addEventListener('click', openDrawer);
document.getElementById('btn-drawer-close')?.addEventListener('click', closeDrawer);
document.getElementById('mobile-drawer-backdrop')?.addEventListener('click', closeDrawer);
document.getElementById('m-btn-hint')?.addEventListener('click', () => { closeDrawer(); handleHintAction(); });
document.getElementById('m-btn-undo')?.addEventListener('click', () => { closeDrawer(); handleUndoAction(); });
document.getElementById('m-btn-cam')?.addEventListener('click', () => { closeDrawer(); handleCycleCam(); });
document.getElementById('m-btn-flip')?.addEventListener('click', () => { closeDrawer(); handleFlipBoard(); });
document.getElementById('m-btn-settings')?.addEventListener('click', () => { closeDrawer(); openSettings(); });
document.getElementById('m-btn-history')?.addEventListener('click', () => {
  closeDrawer();
  document.getElementById('side-panel')?.classList.toggle('mobile-show');
});
document.getElementById('m-btn-online')?.addEventListener('click', () => openOnlineModal('play'));
document.getElementById('m-btn-resign')?.addEventListener('click', () => { closeDrawer(); handleResignClick(); });
document.getElementById('m-btn-restart')?.addEventListener('click', () => { closeDrawer(); handleRestartClick(); });
document.getElementById('m-btn-menu')?.addEventListener('click', returnToMainMenu);

// Online Lobby Events
document.querySelectorAll('[data-otab]').forEach((btn) => {
  btn.addEventListener('click', () => switchOnlineTab(btn.dataset.otab));
});
document.querySelectorAll('[data-otime]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-otime]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    onlineTimeLimitSec = Number(btn.dataset.otime);
  });
});
document.querySelectorAll('[data-ovis]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-ovis]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    onlineVisibility = btn.dataset.ovis;
  });
});
document.getElementById('btn-online-close')?.addEventListener('click', closeOnlineModal);
document.getElementById('online-modal')?.addEventListener('click', (e) => {
  if (e.target.id === 'online-modal') closeOnlineModal();
});
document.getElementById('btn-create-room')?.addEventListener('click', () => {
  const name = document.getElementById('input-player-name')?.value?.trim() || 'Anh Hùng';
  online.setName(name);
  setOnlineStatus('Đang tạo phòng trên máy chủ...');
  void online.createRoom({ timeLimitSec: onlineTimeLimitSec, timeIncSec: 0, visibility: onlineVisibility });
});
document.getElementById('btn-random-match')?.addEventListener('click', () => {
  const name = document.getElementById('input-player-name')?.value?.trim() || 'Kỳ thủ';
  online.setName(name);
  setOnlineStatus('Đang tìm đối thủ ngẫu nhiên...');
  void online.findRandom({ timeLimitSec: onlineTimeLimitSec, timeIncSec: 0 });
});
document.getElementById('btn-join-code')?.addEventListener('click', () => {
  const code = document.getElementById('input-room-code')?.value?.trim().toUpperCase() || '';
  if (code.length < 4) {
    setOnlineStatus('Vui lòng nhập mã phòng gồm 6 ký tự.', true);
    return;
  }
  const name = document.getElementById('input-player-name')?.value?.trim() || 'Kỳ thủ';
  online.setName(name);
  setOnlineStatus(`Đang vào phòng ${code}...`);
  void online.joinRoom(code);
});
document.getElementById('btn-copy-room')?.addEventListener('click', () => copyRoomInvite(onlineRoom?.code));
document.getElementById('btn-waiting-copy')?.addEventListener('click', () => copyRoomInvite(onlineRoom?.code));
document.getElementById('btn-waiting-cancel')?.addEventListener('click', () => {
  if (inWaitingQueue) {
    inWaitingQueue = false;
    void online.cancelRandom();
  } else {
    online.leaveRoom();
    onlineRoom = null;
    myOnlineColor = null;
    closeWaitingModal();
    syncOnlineUi();
    openOnlineModal('play');
  }
});
document.getElementById('btn-refresh-rooms')?.addEventListener('click', () => void refreshPublicRooms());
document.getElementById('btn-refresh-history')?.addEventListener('click', () => void refreshMatchHistory());
document.getElementById('btn-refresh-rank')?.addEventListener('click', () => void refreshLeaderboard());

document.getElementById('btn-auto-flip').addEventListener('click', () => {
  setAutoFlipPvp(!autoFlipPvp);
});

document.getElementById('btn-settings').addEventListener('click', openSettings);
document.getElementById('btn-settings-close').addEventListener('click', closeSettings);
document.getElementById('btn-settings-close-x').addEventListener('click', closeSettings);
document.getElementById('settings-modal').addEventListener('click', (e) => {
  if (e.target.id === 'settings-modal') closeSettings();
});
window.addEventListener('keydown', (e) => {
  if (openingIntro && (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape')) {
    finishOpeningIntro();
    return;
  }
  if (e.key !== 'Escape') return;
  if (settingsOpen) closeSettings();
  else if (shopModalOpen) closeShopModal();
  else if (onlineModalOpen) closeOnlineModal();
  else closeDrawer();
});

document.getElementById('btn-badges').addEventListener('click', () => {
  setBadgesVisible(!showBadges);
});

document.getElementById('btn-sound').addEventListener('click', (e) => {
  sound.setMuted(!sound.muted);
  e.currentTarget.textContent = sound.muted ? '🔇 Tắt' : '🔊 Bật';
  e.currentTarget.classList.toggle('active', !sound.muted);
});

document.getElementById('btn-toggle-panel').addEventListener('click', (e) => {
  const panel = document.getElementById('side-panel');
  if (window.innerWidth <= 768) {
    panel.classList.remove('mobile-show');
    return;
  }
  const collapsed = panel.classList.toggle('collapsed');
  e.currentTarget.textContent = collapsed ? '+' : '−';
});

// ---- Account, Play-Earned Shop & Inventory ----
function applyBoardThemeFromItem(itemId) {
  const themeKey = itemId === 'board_obsidian_dunes' ? 'obsidian-dunes' : 'steppe-royal';
  activeBoardTheme = themeKey;
  board3D.setBoardTheme(themeKey);
  steppeWorld.setBoardTheme(themeKey);
  markShadowDirty();
}

function setShopStatus(msg, isError = false) {
  const el = document.getElementById('shop-status-msg');
  if (!el) return;
  el.textContent = msg;
  el.style.color = isError ? '#fda4af' : '';
}

function syncAccountUi() {
  const guestPanel = document.getElementById('account-guest-panel');
  const userPanel = document.getElementById('account-user-panel');
  const shopWallet = document.getElementById('shop-wallet-pill');
  if (currentUser) {
    guestPanel?.classList.add('hidden');
    userPanel?.classList.remove('hidden');
    const nameEl = document.getElementById('acc-display-name');
    const statsEl = document.getElementById('acc-stats-line');
    const balEl = document.getElementById('acc-wallet-pill');
    if (nameEl) nameEl.textContent = `${currentUser.displayName} (@${currentUser.username})`;
    if (statsEl) statsEl.textContent = `Thắng ${currentUser.wins} · Hòa ${currentUser.draws} · Thua ${currentUser.losses}`;
    if (balEl) balEl.textContent = `🪙 ${currentUser.walletBalance} xu`;
    if (shopWallet) shopWallet.textContent = `🪙 ${currentUser.walletBalance} xu`;
    if (currentUser.equipped?.board) {
      applyBoardThemeFromItem(currentUser.equipped.board);
    }
  } else {
    guestPanel?.classList.remove('hidden');
    userPanel?.classList.add('hidden');
    if (shopWallet) shopWallet.textContent = 'Chưa đăng nhập';
  }
}

async function refreshShopCatalog() {
  const listEl = document.getElementById('shop-catalog-list');
  if (!listEl) return;
  listEl.innerHTML = '<div class="setting-hint">Đang tải cửa hàng...</div>';
  try {
    const data = await online.getCatalog();
    listEl.innerHTML = renderShopCatalogHtml(data.items || [], Boolean(currentUser));
    bindShopItemButtons(listEl);
  } catch (err) {
    listEl.textContent = err.message || 'Không tải được cửa hàng.';
  }
}

async function refreshInventory() {
  const listEl = document.getElementById('inventory-list');
  if (!listEl) return;
  if (!currentUser) {
    listEl.innerHTML = '<div class="setting-hint">Đăng nhập ở tab Tài khoản để xem và trang bị vật phẩm.</div>';
    return;
  }
  listEl.innerHTML = '<div class="setting-hint">Đang tải kho đồ...</div>';
  try {
    const data = await online.getInventory();
    listEl.innerHTML = renderInventoryHtml(data.owned || [], data.equipped || {});
    bindShopItemButtons(listEl);
  } catch (err) {
    listEl.textContent = err.message || 'Không tải được kho đồ.';
  }
}

function bindShopItemButtons(container) {
  container.querySelectorAll('[data-buy-item]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const itemId = btn.dataset.buyItem;
      const idemKey = `buy_${itemId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      btn.disabled = true;
      try {
        const res = await online.purchaseItem(itemId, idemKey);
        if (currentUser) currentUser.walletBalance = res.balance;
        syncAccountUi();
        showToast('Mua vật phẩm thành công!');
        await Promise.all([refreshShopCatalog(), refreshInventory()]);
      } catch (err) {
        showToast(err.message || 'Không mua được vật phẩm.', 3200);
      } finally {
        btn.disabled = false;
      }
    });
  });
  container.querySelectorAll('[data-equip-item]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const itemId = btn.dataset.equipItem;
      btn.disabled = true;
      try {
        const res = await online.equipItem(itemId);
        if (currentUser) currentUser.equipped = res.equipped;
        syncAccountUi();
        showToast('Đã trang bị vật phẩm!');
        await Promise.all([refreshShopCatalog(), refreshInventory()]);
      } catch (err) {
        showToast(err.message || 'Không trang bị được vật phẩm.', 3200);
      } finally {
        btn.disabled = false;
      }
    });
  });
}

function switchShopTab(tab) {
  document.querySelectorAll('[data-stab]').forEach((b) => b.classList.toggle('active', b.dataset.stab === tab));
  document.querySelectorAll('.stab-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `stab-${tab}`));
  if (tab === 'shop') void refreshShopCatalog();
  else if (tab === 'inventory') void refreshInventory();
}

function openShopModal(tab = 'account') {
  closeDrawer();
  closeSettings();
  closeOnlineModal();
  shopModalOpen = true;
  syncAccountUi();
  document.getElementById('shop-modal')?.classList.remove('hidden');
  switchShopTab(tab);
}

function closeShopModal() {
  shopModalOpen = false;
  document.getElementById('shop-modal')?.classList.add('hidden');
}

document.getElementById('btn-shop')?.addEventListener('click', () => openShopModal('shop'));
document.getElementById('btn-start-shop')?.addEventListener('click', () => openShopModal('account'));
document.getElementById('m-btn-shop')?.addEventListener('click', () => openShopModal('shop'));
document.getElementById('btn-shop-close')?.addEventListener('click', closeShopModal);
document.getElementById('shop-modal')?.addEventListener('click', (e) => {
  if (e.target.id === 'shop-modal') closeShopModal();
});
document.querySelectorAll('[data-stab]').forEach((btn) => {
  btn.addEventListener('click', () => switchShopTab(btn.dataset.stab));
});
document.getElementById('btn-refresh-inventory')?.addEventListener('click', () => void refreshInventory());

document.getElementById('btn-auth-register')?.addEventListener('click', async () => {
  const username = document.getElementById('auth-username')?.value?.trim() || '';
  const password = document.getElementById('auth-password')?.value || '';
  const displayName = document.getElementById('auth-display-name')?.value?.trim() || username;
  setShopStatus('Đang tạo tài khoản...');
  try {
    const res = await online.register({ username, password, displayName });
    currentUser = res.user;
    online.setName(currentUser.displayName);
    syncAccountUi();
    setShopStatus('Đăng ký thành công! Bạn nhận được 150 xu khởi đầu.');
    showToast(`Chào mừng ${currentUser.displayName}! (+150 xu)`);
  } catch (err) {
    setShopStatus(err.message || 'Đăng ký thất bại.', true);
  }
});

document.getElementById('btn-auth-login')?.addEventListener('click', async () => {
  const username = document.getElementById('auth-username')?.value?.trim() || '';
  const password = document.getElementById('auth-password')?.value || '';
  setShopStatus('Đang đăng nhập...');
  try {
    const res = await online.login({ username, password });
    currentUser = res.user;
    online.setName(currentUser.displayName);
    syncAccountUi();
    setShopStatus('Đăng nhập thành công!');
    showToast(`Xin chào ${currentUser.displayName}!`);
  } catch (err) {
    setShopStatus(err.message || 'Đăng nhập thất bại.', true);
  }
});

document.getElementById('btn-auth-logout')?.addEventListener('click', async () => {
  try {
    await online.logout();
  } catch {
    // Ignore logout network error
  }
  currentUser = null;
  applyBoardThemeFromItem('board_steppe_royal');
  syncAccountUi();
  setShopStatus('Đã đăng xuất (tiếp tục chơi chế độ Khách).');
  showToast('Đã đăng xuất.');
});

// Restore session silently if user is logged in
online.getMe().then((res) => {
  if (res?.user) {
    currentUser = res.user;
    online.setName(currentUser.displayName);
    syncAccountUi();
  }
}).catch(() => {});

// Resize & Orientation change + WebGL context loss recovery
let resizeTimer = null;
function handleViewportResize() {
  const maxDpr = QUALITY_PRESETS[qualityLevel]?.maxDpr ?? 1.25;
  activeDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(activeDpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  markShadowDirty();
}
window.addEventListener('resize', () => {
  handleViewportResize();
  if (gameStarted && !busy) {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => setCameraPreset(cameraPreset), 180);
  }
});
window.addEventListener('orientationchange', () => {
  setTimeout(() => {
    handleViewportResize();
    if (gameStarted) setCameraPreset(cameraPreset);
  }, 150);
});
renderer.domElement.addEventListener('webglcontextlost', (ev) => {
  ev.preventDefault();
  showToast('Đồ họa WebGL tạm bị ngắt — đang chờ khôi phục...', 4500);
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  markShadowDirty();
  showToast('Đã khôi phục đồ họa 3D!', 2600);
});

// Initial live diorama behind the title screen — wait for KayKit GLBs so old fallback models never flash!
const startBtnEl = document.getElementById('btn-start');
if (startBtnEl) {
  startBtnEl.disabled = true;
  startBtnEl.textContent = '⏳ Đang tải quân cờ 3D...';
  startBtnEl.style.opacity = '0.75';
}
glbManager.setPalette(paletteMode);
glbManager.preloadAll().finally(() => {
  const loaded = glbManager.getLoadedSummary();
  if (loaded.length > 0) console.info('[Steppe Chess] Custom GLB models active:', loaded);
  glbManager.setPalette(paletteMode);
  spawnPiecesFromBoard();
  renderHud();
  updateClockUi(true);
  if (startBtnEl) {
    startBtnEl.disabled = false;
    startBtnEl.textContent = '⚔ Khai Chiến';
    startBtnEl.style.opacity = '1';
  }
  // Auto-open Online Join dialog if user opened a shared ?room=CODE invite URL!
  const inviteCode = new URLSearchParams(window.location.search).get('room');
  if (inviteCode && /^[a-zA-Z0-9]{4,8}$/.test(inviteCode.trim())) {
    const clean = inviteCode.trim().toUpperCase();
    gameMode = 'online';
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'online'));
    document.getElementById('ai-level-group').style.display = 'none';
    const codeInput = document.getElementById('input-room-code');
    if (codeInput) codeInput.value = clean;
    setOnlineStatus(`Bạn được mời vào phòng ${clean} — nhập tên và bấm Vào phòng!`);
    openOnlineModal('play');
  }
});
syncOnlineUi();
renderHud();

// ---- Main Animation Loop ----
const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  elapsed += dt;

  // Title screen slow scenic orbit around the steppe battlefield!
  if (!gameStarted) {
    titleOrbitAngle += dt * 0.14;
    camera.position.set(
      Math.sin(titleOrbitAngle) * 16.5,
      6.2 + Math.sin(elapsed * 0.32) * 0.5,
      Math.cos(titleOrbitAngle) * 16.5
    );
    controls.target.set(0, 1.3, 0);
  } else if (orbitVictory && camGoalTarget) {
    titleOrbitAngle += dt * 0.35;
    camera.position.set(
      camGoalTarget.x + Math.sin(titleOrbitAngle) * 6.8,
      3.8,
      camGoalTarget.z + Math.cos(titleOrbitAngle) * 6.8
    );
    controls.target.lerp(camGoalTarget, dt * 3);
  } else if (camArc) {
    camArc.t = Math.min(1, camArc.t + dt / camArc.dur);
    const e = camArc.t < 0.5 ? 4 * camArc.t * camArc.t * camArc.t : 1 - Math.pow(-2 * camArc.t + 2, 3) / 2;
    const sph = new THREE.Spherical(
      THREE.MathUtils.lerp(camArc.r0, camArc.r1, e),
      THREE.MathUtils.lerp(camArc.phi0, camArc.phi1, e),
      camArc.theta0 + camArc.dTheta * e
    );
    controls.target.lerpVectors(camArc.target0, camArc.target1, e);
    camera.position.setFromSpherical(sph).add(controls.target);
    if (camArc.t >= 1) camArc = null;
  } else if (camGoalPos && camGoalTarget) {
    camera.position.lerp(camGoalPos, Math.min(1, dt * 4.8));
    controls.target.lerp(camGoalTarget, Math.min(1, dt * 5.2));
    if (camera.position.distanceTo(camGoalPos) < 0.08 && controls.target.distanceTo(camGoalTarget) < 0.08) {
      camGoalPos = null;
      camGoalTarget = null;
    }
  }

  // Tick live chess clock only during active play (pauses during animations & settings modal!)
  const onlinePlaying = gameMode === 'online' && onlineRoom?.status === 'playing';
  const localPlaying = gameMode !== 'online' && !busy && !isUiBlocked() && !timeoutWinner && !rules.isGameOver();
  if (gameStarted && timeLimitSec > 0 && (onlinePlaying ? !rules.isGameOver() && !timeoutWinner : localPlaying)) {
    const turn = rules.getTurn();
    clocks[turn] = Math.max(0, clocks[turn] - dt);
    if (clocks[turn] <= 0 && gameMode !== 'online') {
      handleTimeout(turn);
    } else {
      updateClockUi(false);
    }
  }

  // Dramatic battle lighting dip + board theme lighting (sunlit meadow vs moonlit dunes!)
  const moodLerp = Math.min(1, dt * 8);
  const isDunes = activeBoardTheme === 'obsidian-dunes';
  const baseSun = isDunes ? 1.12 : 1.82;
  const baseHemi = isDunes ? 0.36 : 0.48;
  const baseRim = isDunes ? 0.68 : 0.42;
  const baseExp = isDunes ? 0.90 : 0.96;
  sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, battleMoodActive ? 0.68 : baseSun, moodLerp);
  hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, battleMoodActive ? 0.24 : baseHemi, moodLerp);
  rimLight.intensity = THREE.MathUtils.lerp(rimLight.intensity, battleMoodActive ? 0.92 : baseRim, moodLerp);
  renderer.toneMappingExposure = THREE.MathUtils.lerp(renderer.toneMappingExposure, battleMoodActive ? 0.80 : baseExp, moodLerp);

  // Stop auto-transition if user manually grabs camera
  controls.update();
  updateHoverFromPendingPointer();

  // Single unified animation tick: intro, tweens, world, board, GLB skeletons, idle & VFX!
  updateOpeningIntro(dt);
  animator.update(dt);
  steppeWorld.update(elapsed, dt);
  board3D.update(elapsed);
  glbManager.update(dt, QUALITY_PRESETS[qualityLevel]?.throttle ?? true);

  // Living breathing idle for every warrior on the battlefield
  for (const mesh of pieceMeshes.values()) {
    updateWarriorIdle(mesh, elapsed);
  }

  // Battle VFX + micro screen shake
  effects.update(dt, camera);
  if (effects.shakeIntensity > 0.001) {
    const s = effects.shakeIntensity;
    camera.position.x += (Math.random() - 0.5) * s;
    camera.position.y += (Math.random() - 0.5) * s * 0.65;
  }

  // Smart Shadow Cache: every 2nd frame during moves/duels (halves shadow cost!); calm 1Hz while idle!
  if (renderer.shadowMap.enabled) {
    if (busy || animator.activeTweens.length > 0) {
      shadowIdleTimer = 0;
      shadowMoveToggle ^= 1;
      if (shadowMoveToggle === 0) renderer.shadowMap.needsUpdate = true;
    } else {
      shadowIdleTimer += dt;
      if (shadowIdleTimer >= 1.0) {
        shadowIdleTimer = 0;
        renderer.shadowMap.needsUpdate = true;
      }
    }
  }

  // Gentle Adaptive Dynamic Pixel Ratio for steady smooth FPS on integrated GPUs
  if (!document.hidden && dt > 0 && dt < 0.049) {
    fpsWindowTime += dt;
    fpsWindowFrames += 1;
    if (fpsWindowTime >= 1.25) {
      const avgFps = fpsWindowFrames / fpsWindowTime;
      const cfg = QUALITY_PRESETS[qualityLevel] || QUALITY_PRESETS.balanced;
      const maxDpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
      const minDpr = Math.min(maxDpr, cfg.minDpr);
      if (avgFps < 44 && activeDpr > minDpr + 0.02) {
        activeDpr = Math.max(minDpr, +(activeDpr - 0.1).toFixed(2));
        renderer.setPixelRatio(activeDpr);
        highFpsStreak = 0;
      } else if (avgFps > 57 && activeDpr < maxDpr - 0.02) {
        highFpsStreak += 1;
        if (highFpsStreak >= 2) {
          activeDpr = Math.min(maxDpr, +(activeDpr + 0.08).toFixed(2));
          renderer.setPixelRatio(activeDpr);
          highFpsStreak = 0;
        }
      } else {
        highFpsStreak = 0;
      }
      fpsWindowTime = 0;
      fpsWindowFrames = 0;
    }
  }

  renderer.render(scene, camera);
}

// Cancel camera preset glide on user drag
controls.addEventListener('start', () => {
  if (gameStarted && !busy) {
    cancelPendingFlip();
    camArc = null;
    camGoalPos = null;
    camGoalTarget = null;
  }
});

animate();


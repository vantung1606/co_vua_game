import * as THREE from 'three';

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w = 512, h = 512) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Lush stylized medieval limestone & emerald meadow courtyard tiles matching KayKit armies! */
export function createTurfTexture(variant = 'light') {
  const rand = seededRandom(variant === 'light' ? 101 : variant === 'dark' ? 202 : 303);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');

  if (variant === 'light' || variant === 'ivory' || variant === 'mono-light') {
    // Sun-warmed cream travertine sandstone (extra bright ivory in colorblind/mono modes)
    ctx.fillStyle = variant === 'mono-light' ? '#f1f3f5' : variant === 'ivory' ? '#f0ead8' : '#e7dcc0';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const r = 14 + rand() * 52;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const p = rand();
      g.addColorStop(0, p > 0.45 ? 'rgba(255, 252, 242, 0.28)' : 'rgba(190, 178, 152, 0.18)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 252, 242, 0.22)' : 'rgba(150, 140, 118, 0.12)';
      ctx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 3, 2 + rand() * 3);
    }
    ctx.strokeStyle = 'rgba(255, 252, 242, 0.60)';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 498, 498);
    ctx.strokeStyle = 'rgba(150, 138, 114, 0.34)';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, 476, 476);
  } else if (variant === 'slate' || variant === 'mono-dark') {
    // Colorblind-safe cool slate-blue / charcoal stone (eliminates red-green confusion!)
    ctx.fillStyle = variant === 'mono-dark' ? '#4a4f57' : '#3d5870';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 480; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const r = 12 + rand() * 54;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const p = rand();
      g.addColorStop(
        0,
        variant === 'mono-dark'
          ? (p > 0.48 ? 'rgba(116, 122, 132, 0.22)' : 'rgba(34, 38, 44, 0.28)')
          : (p > 0.48 ? 'rgba(92, 128, 158, 0.24)' : 'rgba(28, 44, 62, 0.28)')
      );
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = rand() > 0.48 ? 'rgba(180, 204, 224, 0.14)' : 'rgba(18, 28, 38, 0.18)';
      ctx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 3.5, 2 + rand() * 3.5);
    }
    ctx.strokeStyle = 'rgba(190, 214, 232, 0.22)';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 498, 498);
    ctx.strokeStyle = 'rgba(22, 34, 46, 0.46)';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, 476, 476);
  } else if (variant === 'dark') {
    // Rich mossy emerald-jade slate (pops bright steel/blue/gold Adventurers beautifully!)
    ctx.fillStyle = '#4c7958';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 480; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const r = 12 + rand() * 54;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const p = rand();
      g.addColorStop(0, p > 0.48 ? 'rgba(104, 162, 106, 0.24)' : 'rgba(34, 62, 46, 0.28)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = rand() > 0.48 ? 'rgba(130, 188, 118, 0.16)' : 'rgba(26, 48, 34, 0.18)';
      ctx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 3.5, 2 + rand() * 3.5);
    }
    ctx.strokeStyle = 'rgba(140, 192, 134, 0.26)';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 498, 498);
    ctx.strokeStyle = 'rgba(28, 52, 36, 0.44)';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, 476, 476);
  } else {
    // Lush sunlit KayKit-harmonized spring emerald meadow terrain
    ctx.fillStyle = '#5c944c';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 650; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const r = 12 + rand() * 56;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const p = rand();
      g.addColorStop(0, p > 0.5 ? 'rgba(134, 188, 88, 0.24)' : 'rgba(56, 108, 52, 0.24)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 4000; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const len = 3 + rand() * 9;
      const ang = -Math.PI / 2 + (rand() - 0.5) * 1.1;
      ctx.strokeStyle = rand() > 0.42
        ? `rgba(156, 206, 98, ${0.14 + rand() * 0.16})`
        : `rgba(42, 82, 38, ${0.16 + rand() * 0.18})`;
      ctx.lineWidth = 0.8 + rand() * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (variant === 'steppe') tex.repeat.set(22, 22);
  tex.anisotropy = 8;
  return tex;
}

/** Authentic Ancient Chinese Lamellar Scale Armor texture (Giáp Ngư Lân / Giáp Lá Liễu) */
export function createLamellarArmorTexture(side = 'w') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const isW = side === 'w';
  ctx.fillStyle = isW ? '#b9b09a' : '#1b1d22';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 14;
  const cols = 10;
  const rh = 256 / rows;
  const cw = 256 / cols;

  for (let r = 0; r <= rows; r++) {
    const ox = (r % 2) * (cw / 2);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + ox;
      const y = r * rh;
      const grad = ctx.createLinearGradient(x, y, x, y + rh);
      if (isW) {
        grad.addColorStop(0, '#eee7d6');
        grad.addColorStop(0.55, '#c8bea6');
        grad.addColorStop(1, '#7a705a');
      } else {
        grad.addColorStop(0, '#494e58');
        grad.addColorStop(0.55, '#252830');
        grad.addColorStop(1, '#101216');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 1, cw - 2, rh + 3, [2, 2, 7, 7]);
      ctx.fill();

      // Tiny gold/bronze lacing studs
      ctx.fillStyle = isW ? '#d4a63a' : '#b8542a';
      ctx.fillRect(x + cw * 0.25, y + 2, 3, 3);
      ctx.fillRect(x + cw * 0.72, y + 2, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  return tex;
}

/** Imperial Chinese Brocade Silk texture (Long Bào / Chiến Bào gấm thêu mây vàng) */
export function createSilkBrocadeTexture(side = 'w') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const isW = side === 'w';
  ctx.fillStyle = isW ? '#1d4a7a' : '#631419';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle woven golden cloud-scroll medallions
  ctx.strokeStyle = isW ? 'rgba(236, 198, 102, 0.36)' : 'rgba(218, 128, 62, 0.34)';
  ctx.lineWidth = 2.4;
  for (let y = 32; y < 256; y += 64) {
    for (let x = 32; x < 256; x += 64) {
      const ox = (y / 64) % 2 === 0 ? 0 : 32;
      ctx.beginPath();
      ctx.arc((x + ox) % 256, y, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc((x + ox) % 256, y, 9, 0.4, Math.PI * 1.6);
      ctx.stroke();
    }
  }

  // Fine diagonal silk weave
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  for (let i = -256; i < 512; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Traditional Chinese Rattan/Iron Shield (Đằng Bài / Phương Bài) emblem */
export function createChineseShieldTexture(side = 'w') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const isW = side === 'w';
  ctx.fillStyle = isW ? '#8f6c3d' : '#2c1618';
  ctx.fillRect(0, 0, 256, 256);

  // Concentric woven rattan rings
  for (let r = 115; r > 18; r -= 14) {
    ctx.strokeStyle = isW ? 'rgba(220, 185, 118, 0.35)' : 'rgba(180, 90, 56, 0.3)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Stylized fierce tiger/taotie face motif
  ctx.fillStyle = isW ? '#f2d37a' : '#d86238';
  ctx.beginPath();
  ctx.arc(128, 128, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isW ? '#1d4a7a' : '#1a1214';
  // Eyes
  ctx.beginPath();
  ctx.moveTo(88, 112); ctx.lineTo(114, 102); ctx.lineTo(114, 124); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(168, 112); ctx.lineTo(142, 102); ctx.lineTo(142, 124); ctx.closePath(); ctx.fill();
  // Mouth / fang crest
  ctx.fillRect(104, 144, 48, 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStoneTexture(seed = 404, warm = true) {
  const rand = seededRandom(seed);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = warm ? '#8b8372' : '#404448';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1800; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1 + rand() * 7;
    const bright = rand() > 0.5;
    ctx.fillStyle = warm
      ? (bright ? 'rgba(218, 208, 184, 0.12)' : 'rgba(62, 54, 42, 0.14)')
      : (bright ? 'rgba(130, 136, 142, 0.1)' : 'rgba(22, 24, 28, 0.18)');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = 4;
  return tex;
}

export function createCoordTexture(label) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(242, 224, 174, 0.78)';
  ctx.font = 'bold 68px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 7;
  ctx.fillText(label, 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Vibrant Medieval Kingdom War Banner with colorblind-safe Blue Crown vs Amber/Obsidian Skull Crest! */
export function createBannerTexture(side = 'w', palette = 'colorblind') {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (side === 'w') {
    if (palette === 'mono') {
      grad.addColorStop(0, '#e2e8f0');
      grad.addColorStop(0.55, '#f8fafc');
      grad.addColorStop(1, '#cbd5e1');
    } else {
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(0.55, '#0ea5e9');
      grad.addColorStop(1, '#0369a1');
    }
  } else {
    if (palette === 'classic') {
      grad.addColorStop(0, '#991b1b');
      grad.addColorStop(0.55, '#be123c');
      grad.addColorStop(1, '#4c0519');
    } else if (palette === 'mono') {
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(0.55, '#0f172a');
      grad.addColorStop(1, '#020617');
    } else {
      // Vivid high-contrast dark charcoal + amber-orange heraldry
      grad.addColorStop(0, '#27272a');
      grad.addColorStop(0.55, '#18181b');
      grad.addColorStop(1, '#09090b');
    }
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Double heraldic border
  ctx.strokeStyle =
    side === 'w'
      ? (palette === 'mono' ? '#1e293b' : '#ffffff')
      : (palette === 'classic' ? '#fbbf24' : palette === 'mono' ? '#e2e8f0' : '#fb923c');
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, 224, 468);
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 30, 196, 440);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 12;

  if (side === 'w') {
    // Bold Royal Crown emblem
    ctx.fillStyle = palette === 'mono' ? '#0f172a' : '#fef08a';
    ctx.beginPath();
    ctx.moveTo(64, 290);
    ctx.lineTo(54, 185);
    ctx.lineTo(96, 228);
    ctx.lineTo(128, 150);
    ctx.lineTo(160, 228);
    ctx.lineTo(202, 185);
    ctx.lineTo(192, 290);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(68, 302, 120, 20);
  } else {
    // Bold Skeleton Skull emblem
    ctx.fillStyle = palette === 'classic' ? '#fef3c7' : palette === 'mono' ? '#e2e8f0' : '#fb923c';
    ctx.beginPath();
    ctx.arc(128, 225, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(96, 266, 64, 42);
    ctx.fillStyle = palette === 'classic' ? '#f59e0b' : '#09090b';
    ctx.beginPath();
    ctx.arc(106, 226, 16, 0, Math.PI * 2);
    ctx.arc(150, 226, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette === 'classic' ? '#7f1d1d' : '#18181b';
    ctx.fillRect(114, 286, 6, 18);
    ctx.fillRect(125, 286, 6, 18);
    ctx.fillRect(136, 286, 6, 18);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftParticleTexture() {
  const c = makeCanvas(64, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

import { DynamicTexture, Scene, Texture } from '@babylonjs/core';
import { KiteTheme } from './types';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates an authentic Indian Patang translucent paper texture mapped to a [0..1] diamond UV space.
 * The diamond corners map to:
 *   Top (0.5, 0.05), Right (0.95, 0.5), Bottom (0.5, 0.95), Left (0.05, 0.5)
 */
export function createPatangPaperTexture(scene: Scene, theme: KiteTheme): DynamicTexture {
  const size = 512;
  const tex = new DynamicTexture(`patang_tex_${theme.id}`, size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;

  ctx.clearRect(0, 0, size, size);

  // Base paper color
  ctx.fillStyle = theme.primary;
  ctx.fillRect(0, 0, size, size);

  // Traditional Indian Uttarayan graphic patterns
  const cx = size * 0.5;
  const cy = size * 0.48;

  if (theme.pattern === 'sunburst') {
    // Upper warm cream band + golden sunburst emblem in center
    ctx.fillStyle = theme.secondary;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.52);
    ctx.lineTo(size, size * 0.52);
    ctx.lineTo(size, size);
    ctx.lineTo(0, size);
    ctx.closePath();
    ctx.fill();

    // Accent V stripe
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.62);
    ctx.lineTo(0, size * 0.45);
    ctx.lineTo(0, size * 0.54);
    ctx.lineTo(cx, size * 0.72);
    ctx.lineTo(size, size * 0.54);
    ctx.lineTo(size, size * 0.45);
    ctx.closePath();
    ctx.fill();

    // Sun rays
    ctx.fillStyle = theme.accent;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, size * 0.36);
      ctx.lineTo(cx + Math.cos(a - 0.1) * 115, size * 0.36 + Math.sin(a - 0.1) * 115);
      ctx.lineTo(cx + Math.cos(a + 0.1) * 115, size * 0.36 + Math.sin(a + 0.1) * 115);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = theme.secondary;
    ctx.beginPath();
    ctx.arc(cx, size * 0.36, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.primary;
    ctx.beginPath();
    ctx.arc(cx, size * 0.36, 36, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme.pattern === 'diamond') {
    // Bold concentric diamond inset (classic Ahmedabad tukkal/patang look)
    ctx.fillStyle = theme.secondary;
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.16);
    ctx.lineTo(size * 0.82, cy);
    ctx.lineTo(cx, size * 0.82);
    ctx.lineTo(size * 0.18, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.25);
    ctx.lineTo(size * 0.72, cy);
    ctx.lineTo(cx, size * 0.71);
    ctx.lineTo(size * 0.28, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = theme.primary;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.secondary;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme.pattern === 'band') {
    // Classic three-band horizontal Uttarayan patang
    ctx.fillStyle = theme.secondary;
    ctx.fillRect(0, size * 0.32, size, size * 0.22);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, size * 0.30, size, size * 0.045);
    ctx.fillRect(0, size * 0.525, size, size * 0.045);

    // Traditional circular chand/gola motif on top half
    ctx.fillStyle = theme.secondary;
    ctx.beginPath();
    ctx.arc(cx, size * 0.19, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(cx, size * 0.43, 38, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme.pattern === 'chevron') {
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = k % 2 === 0 ? theme.secondary : theme.accent;
      const y = size * (0.14 + k * 0.15);
      ctx.beginPath();
      ctx.moveTo(0, y + 70);
      ctx.lineTo(cx, y);
      ctx.lineTo(size, y + 70);
      ctx.lineTo(size, y + 108);
      ctx.lineTo(cx, y + 38);
      ctx.lineTo(0, y + 108);
      ctx.closePath();
      ctx.fill();
    }
  } else if (theme.pattern === 'lotus') {
    ctx.fillStyle = theme.secondary;
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.5);
    ctx.lineTo(0, 0);
    ctx.lineTo(size, 0);
    ctx.closePath();
    ctx.fill();

    // Stylized 8-petal lotus center
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? theme.accent : theme.primary;
      ctx.beginPath();
      ctx.ellipse(0, -68, 22, 54, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = theme.secondary;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Classic split-half patang with diagonal sash
    ctx.fillStyle = theme.secondary;
    ctx.fillRect(cx, 0, cx, size);
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.62);
    ctx.lineTo(size, size * 0.28);
    ctx.lineTo(size, size * 0.42);
    ctx.lineTo(0, size * 0.76);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = theme.secondary;
    ctx.beginPath();
    ctx.arc(size * 0.3, size * 0.34, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.primary;
    ctx.beginPath();
    ctx.arc(size * 0.7, size * 0.66, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle folded tissue paper fiber grain so it never looks like flat plastic
  const rand = seededRandom(theme.id.length * 137 + 42);
  ctx.save();
  ctx.globalAlpha = 0.08;
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 22;
    const ang = rand() * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? '#ffffff' : '#1e1b18';
    ctx.lineWidth = 0.8 + rand() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.restore();

  // Faint shadow line where the vertical bamboo spine & bow press against the paper from behind
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.strokeStyle = '#3b2410';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, size);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, size * 0.5);
  ctx.quadraticCurveTo(cx, size * 0.12, size, size * 0.5);
  ctx.stroke();
  ctx.restore();

  // Subtle diamond paper seam border
  ctx.save();
  ctx.strokeStyle = theme.border;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.01);
  ctx.lineTo(size * 0.99, size * 0.5);
  ctx.lineTo(size * 0.5, size * 0.99);
  ctx.lineTo(size * 0.01, size * 0.5);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  tex.update(false);
  tex.anisotropicFilteringLevel = 8;
  return tex;
}

/**
 * Weathered Ahmedabad lime-concrete terrace slab texture with expansion joints and warm sunlit patina.
 */
export function createTerraceConcreteTexture(scene: Scene): { albedo: DynamicTexture; bump: DynamicTexture } {
  const size = 512;
  const albedo = new DynamicTexture('terrace_albedo', size, scene, true);
  const bump = new DynamicTexture('terrace_bump', size, scene, true);
  const actx = albedo.getContext() as CanvasRenderingContext2D;
  const bctx = bump.getContext() as CanvasRenderingContext2D;

  // Base warm sun-baked concrete
  actx.fillStyle = '#c8beae';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rand = seededRandom(9012);
  // Subtle aggregate speckles and weathering patches
  for (let i = 0; i < 45; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 30 + rand() * 85;
    const grad = actx.createRadialGradient(x, y, 4, x, y, r);
    const tone = i % 3 === 0 ? 'rgba(130, 118, 102, 0.14)' : i % 3 === 1 ? 'rgba(218, 209, 194, 0.16)' : 'rgba(154, 146, 134, 0.12)';
    grad.addColorStop(0, tone);
    grad.addColorStop(1, 'rgba(200, 190, 174, 0)');
    actx.fillStyle = grad;
    actx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 2.2;
    const dark = rand() > 0.45;
    actx.fillStyle = dark ? 'rgba(92, 84, 74, 0.18)' : 'rgba(235, 228, 214, 0.18)';
    actx.fillRect(x, y, s, s);
    bctx.fillStyle = dark ? 'rgba(65, 65, 65, 0.4)' : 'rgba(195, 195, 195, 0.35)';
    bctx.fillRect(x, y, s, s);
  }

  // China mosaic / concrete slab expansion seams
  const grid = 4;
  const step = size / grid;
  actx.strokeStyle = 'rgba(84, 76, 66, 0.42)';
  actx.lineWidth = 2.2;
  bctx.strokeStyle = 'rgba(28, 28, 28, 0.85)';
  bctx.lineWidth = 3;
  for (let i = 0; i <= grid; i++) {
    const pos = i * step;
    actx.beginPath();
    actx.moveTo(pos, 0);
    actx.lineTo(pos, size);
    actx.stroke();
    actx.beginPath();
    actx.moveTo(0, pos);
    actx.lineTo(size, pos);
    actx.stroke();

    bctx.beginPath();
    bctx.moveTo(pos, 0);
    bctx.lineTo(pos, size);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, pos);
    bctx.lineTo(size, pos);
    bctx.stroke();
  }

  albedo.uScale = 3;
  albedo.vScale = 3;
  bump.uScale = 3;
  bump.vScale = 3;
  albedo.wrapU = Texture.WRAP_ADDRESSMODE;
  albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.wrapU = Texture.WRAP_ADDRESSMODE;
  bump.wrapV = Texture.WRAP_ADDRESSMODE;
  albedo.anisotropicFilteringLevel = 8;
  bump.anisotropicFilteringLevel = 4;
  albedo.update(false);
  bump.update(false);

  return { albedo, bump };
}

/**
 * Generates an Ahmedabad residential building facade texture with weathered plaster,
 * recessed windows, sun-shade chhajjas, balconies, and subtle rainwater marks.
 */
export function createFacadeTexture(
  scene: Scene,
  id: string,
  baseColor: string,
  trimColor: string,
  floors: number,
  bays: number
): DynamicTexture {
  const w = 512;
  const h = 512;
  const tex = new DynamicTexture(`facade_${id}`, { width: w, height: h }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(id.charCodeAt(0) * 31 + floors * 17 + bays * 7);

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  // Vertical sun weathering gradient (slightly warmer/darker near bottom street level & roof lip)
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(60, 48, 38, 0.22)');
  g.addColorStop(0.12, 'rgba(255, 245, 230, 0.04)');
  g.addColorStop(0.85, 'rgba(0, 0, 0, 0.0)');
  g.addColorStop(1, 'rgba(55, 42, 32, 0.26)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle plaster streaks
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.05)' : 'rgba(60,50,40,0.06)';
    ctx.fillRect(rand() * w, rand() * h, 10 + rand() * 35, 3 + rand() * 14);
  }

  const floorH = h / floors;
  const bayW = w / bays;

  for (let f = 0; f < floors; f++) {
    const fy = f * floorH;
    // Slab band
    ctx.fillStyle = trimColor;
    ctx.fillRect(0, fy, w, 6);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, fy + 6, w, 4);

    for (let b = 0; b < bays; b++) {
      const bx = b * bayW;
      const winW = bayW * 0.44;
      const winH = floorH * 0.48;
      const wx = bx + (bayW - winW) * 0.5;
      const wy = fy + floorH * 0.28;

      // Chhajja sun-shade overhang shadow
      ctx.fillStyle = 'rgba(25, 20, 18, 0.28)';
      ctx.fillRect(wx - 8, wy - 4, winW + 16, 10);
      ctx.fillStyle = trimColor;
      ctx.fillRect(wx - 10, wy - 10, winW + 20, 7);

      // Window frame
      ctx.fillStyle = '#3f3832';
      ctx.fillRect(wx - 3, wy, winW + 6, winH + 3);

      // Recessed glass / curtain shade
      const lit = rand();
      if (lit > 0.72) {
        ctx.fillStyle = '#5c7c94';
      } else if (lit > 0.42) {
        ctx.fillStyle = '#314252';
      } else {
        ctx.fillStyle = '#1f2933';
      }
      ctx.fillRect(wx, wy + 3, winW, winH - 2);

      // Subtle sky reflection slash
      ctx.fillStyle = 'rgba(195, 224, 245, 0.16)';
      ctx.beginPath();
      ctx.moveTo(wx, wy + winH * 0.65);
      ctx.lineTo(wx + winW * 0.55, wy + 3);
      ctx.lineTo(wx + winW * 0.78, wy + 3);
      ctx.lineTo(wx, wy + winH * 0.9);
      ctx.closePath();
      ctx.fill();

      // Metal window grill lines (distinctive Indian residential detail)
      ctx.strokeStyle = 'rgba(20, 20, 22, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(wx + winW * 0.5, wy + 3);
      ctx.lineTo(wx + winW * 0.5, wy + winH);
      ctx.stroke();
      for (let r = 1; r <= 2; r++) {
        const gy = wy + (winH * r) / 3;
        ctx.beginPath();
        ctx.moveTo(wx, gy);
        ctx.lineTo(wx + winW, gy);
        ctx.stroke();
      }
    }
  }

  tex.anisotropicFilteringLevel = 8;
  tex.update(false);
  return tex;
}

/**
 * Generates corrugated black/blue plastic Sintex-style rooftop water tank texture.
 */
export function createWaterTankTexture(scene: Scene, colorHex: string): DynamicTexture {
  const tex = new DynamicTexture(`tank_${colorHex}`, { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;

  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal molded ribs
  for (let y = 16; y < 248; y += 18) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(0, y + 4, 256, 5);
  }

  // Subtle dusty band near bottom
  const g = ctx.createLinearGradient(0, 180, 0, 256);
  g.addColorStop(0, 'rgba(180,160,130,0)');
  g.addColorStop(1, 'rgba(180,160,130,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 180, 256, 76);

  tex.update(false);
  return tex;
}

/**
 * Natural bamboo culm texture with warm golden-brown nodes.
 */
export function createBambooTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('bamboo_tex', { width: 256, height: 64 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;

  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#c89d58');
  g.addColorStop(0.5, '#dfbd7c');
  g.addColorStop(1, '#9c7338');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 64);

  // Longitudinal fiber grain
  ctx.strokeStyle = 'rgba(110, 72, 28, 0.22)';
  ctx.lineWidth = 1;
  for (let y = 2; y < 64; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Bamboo joints/nodes
  for (const x of [64, 152, 224]) {
    ctx.fillStyle = '#6f4c1e';
    ctx.fillRect(x - 2, 0, 4, 64);
    ctx.fillStyle = 'rgba(255, 232, 185, 0.4)';
    ctx.fillRect(x + 2, 0, 3, 64);
  }

  tex.update(false);
  return tex;
}

/**
 * Soft layered daylight cumulus cloud texture with alpha transparency.
 */
export function createCloudTexture(scene: Scene, seed: number): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture(`cloud_tex_${seed}`, size, scene, true);
  tex.hasAlpha = true;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, size, size);

  const rand = seededRandom(seed * 97 + 13);
  const puffs = 14;
  for (let i = 0; i < puffs; i++) {
    const px = size * (0.2 + rand() * 0.6);
    const py = size * (0.38 + rand() * 0.26);
    const r = 34 + rand() * 44;
    const isTop = py < size * 0.48;
    const grad = ctx.createRadialGradient(px, py - r * 0.12, r * 0.1, px, py, r);
    if (isTop) {
      grad.addColorStop(0, 'rgba(255, 253, 248, 0.85)');
      grad.addColorStop(0.55, 'rgba(244, 248, 255, 0.55)');
      grad.addColorStop(1, 'rgba(230, 238, 250, 0.0)');
    } else {
      grad.addColorStop(0, 'rgba(234, 239, 248, 0.68)');
      grad.addColorStop(0.6, 'rgba(202, 214, 232, 0.38)');
      grad.addColorStop(1, 'rgba(195, 210, 230, 0.0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  tex.update(false);
  return tex;
}

/**
 * Wound manjha thread texture for the wooden rooftop firki spool.
 */
export function createFirkiThreadTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('firki_thread', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;

  // Classic bright magenta/crimson glass-coated manjha spool
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#9f1239');
  g.addColorStop(0.5, '#e11d48');
  g.addColorStop(1, '#881337');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal criss-cross wound thread sheen
  ctx.strokeStyle = 'rgba(255, 228, 230, 0.25)';
  ctx.lineWidth = 1.2;
  for (let i = -256; i < 512; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 140, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 256);
    ctx.lineTo(i + 140, 0);
    ctx.stroke();
  }

  tex.update(false);
  return tex;
}

/**
 * Soft radial confetti particle texture.
 */
export function createPaperParticleTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('confetti_tex', { width: 32, height: 32 }, scene, true);
  tex.hasAlpha = true;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(4, 6, 24, 20);
  tex.update(false);
  return tex;
}

import type {
  Butterfly,
  FlowerSpeciesId,
  GardenBgStyle,
  LetterNode,
  Palette,
  PlantedPoppy,
  Point,
  PollinatorKind,
  Stem,
} from '../types/garden';
import { isLightBg } from '../data/palettes';
import { clamp, easeOutCubic, hash2, lerp, springScale } from './math';

const FONT_SPEC = (size: number) => `600 ${size}px "Playfair Display", Georgia, serif`;

export interface RenderBackend {
  isSvg: boolean;
  ctx?: CanvasRenderingContext2D;
  fillStyle(col: string): void;
  strokeStyle(col: string, w: number): void;
  fillSmoothClosed(pts: Point[]): void;
  strokePolyline(pts: Point[]): void;
  fillCircle(x: number, y: number, r: number): void;
  fillEllipse(x: number, y: number, rx: number, ry: number, rot?: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  drawLetter(ch: string, x: number, y: number, size: number, color: string): void;
}

export function createCanvasBackend(c: CanvasRenderingContext2D): RenderBackend {
  return {
    isSvg: false,
    ctx: c,
    fillStyle(col) {
      c.fillStyle = col;
    },
    strokeStyle(col, w) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.lineCap = 'round';
      c.lineJoin = 'round';
    },
    fillSmoothClosed(pts) {
      if (pts.length < 3) return;
      c.beginPath();
      const n = pts.length;
      c.moveTo((pts[n - 1].x + pts[0].x) * 0.5, (pts[n - 1].y + pts[0].y) * 0.5);
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const next = pts[(i + 1) % n];
        c.quadraticCurveTo(p.x, p.y, (p.x + next.x) * 0.5, (p.y + next.y) * 0.5);
      }
      c.closePath();
      c.fill();
    },
    strokePolyline(pts) {
      if (pts.length < 2) return;
      c.beginPath();
      c.moveTo(pts[0].x, pts[0].y);
      if (pts.length === 2) {
        c.lineTo(pts[1].x, pts[1].y);
      } else {
        for (let i = 1; i < pts.length - 1; i++) {
          c.quadraticCurveTo(
            pts[i].x,
            pts[i].y,
            (pts[i].x + pts[i + 1].x) * 0.5,
            (pts[i].y + pts[i + 1].y) * 0.5
          );
        }
        const last = pts[pts.length - 1];
        c.lineTo(last.x, last.y);
      }
      c.stroke();
    },
    fillCircle(x, y, r) {
      if (r <= 0.05) return;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    },
    fillEllipse(x, y, rx, ry, rot = 0) {
      if (rx <= 0.05 || ry <= 0.05) return;
      c.beginPath();
      c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
      c.fill();
    },
    fillRect(x, y, w, h) {
      c.fillRect(x, y, w, h);
    },
    drawLetter(ch, x, y, size, color) {
      c.fillStyle = color;
      c.font = FONT_SPEC(size);
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      c.fillText(ch, x, y);
    },
  };
}

export function createSvgBackend(W: number, H: number, bg: string | null) {
  const els: string[] = [];
  if (bg) {
    els.push(`<rect width="${W}" height="${H}" fill="${bg}"/>`);
  }
  let curFill = '#000';
  let curStroke = '#000';
  let curStrokeW = 1;
  const fmt = (n: number) => Math.round(n * 100) / 100;

  const backend: RenderBackend & { toSvgString: () => string } = {
    isSvg: true,
    fillStyle(col) {
      curFill = col;
    },
    strokeStyle(col, w) {
      curStroke = col;
      curStrokeW = w;
    },
    fillSmoothClosed(pts) {
      if (pts.length < 3) return;
      const n = pts.length;
      const m0x = (pts[n - 1].x + pts[0].x) * 0.5;
      const m0y = (pts[n - 1].y + pts[0].y) * 0.5;
      let d = `M${fmt(m0x)} ${fmt(m0y)}`;
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const next = pts[(i + 1) % n];
        d += `Q${fmt(p.x)} ${fmt(p.y)} ${fmt((p.x + next.x) * 0.5)} ${fmt((p.y + next.y) * 0.5)}`;
      }
      d += 'Z';
      els.push(`<path d="${d}" fill="${curFill}"/>`);
    },
    strokePolyline(pts) {
      if (pts.length < 2) return;
      let d = `M${fmt(pts[0].x)} ${fmt(pts[0].y)}`;
      if (pts.length === 2) {
        d += `L${fmt(pts[1].x)} ${fmt(pts[1].y)}`;
      } else {
        for (let i = 1; i < pts.length - 1; i++) {
          d += `Q${fmt(pts[i].x)} ${fmt(pts[i].y)} ${fmt((pts[i].x + pts[i + 1].x) * 0.5)} ${fmt((pts[i].y + pts[i + 1].y) * 0.5)}`;
        }
        const last = pts[pts.length - 1];
        d += `L${fmt(last.x)} ${fmt(last.y)}`;
      }
      els.push(
        `<path d="${d}" fill="none" stroke="${curStroke}" stroke-width="${fmt(curStrokeW)}" stroke-linecap="round" stroke-linejoin="round"/>`
      );
    },
    fillCircle(x, y, r) {
      if (r <= 0.05) return;
      els.push(`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="${curFill}"/>`);
    },
    fillEllipse(x, y, rx, ry, rot = 0) {
      if (rx <= 0.05 || ry <= 0.05) return;
      const deg = fmt((rot * 180) / Math.PI);
      const tr = rot !== 0 ? ` transform="rotate(${deg} ${fmt(x)} ${fmt(y)})"` : '';
      els.push(`<ellipse cx="${fmt(x)}" cy="${fmt(y)}" rx="${fmt(rx)}" ry="${fmt(ry)}" fill="${curFill}"${tr}/>`);
    },
    fillRect(x, y, w, h) {
      els.push(`<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="${curFill}"/>`);
    },
    drawLetter(ch, x, y, size, color) {
      const esc = ch.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      els.push(
        `<text x="${fmt(x)}" y="${fmt(y)}" font-family="'Playfair Display', Georgia, serif" font-weight="600" font-size="${fmt(size)}" text-anchor="middle" fill="${color}">${esc}</text>`
      );
    },
    toSvgString() {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">\n${els.join('\n')}\n</svg>`;
    },
  };
  return backend;
}

function getBoil(id: number, boilFrame: number, S: number, noBoil: boolean) {
  if (noBoil) return { dx: 0, dy: 0, dr: 0 };
  const amp = Math.max(0.8, 0.01 * S);
  return {
    dx: (hash2(id, boilFrame) * 2 - 1) * amp,
    dy: (hash2(id + 7919, boilFrame) * 2 - 1) * amp,
    dr: (hash2(id + 15485863, boilFrame) * 2 - 1) * 0.035,
  };
}

function drawFeatheryLeaf(
  bk: RenderBackend,
  x: number,
  y: number,
  angle: number,
  lenPx: number,
  bend: number,
  pal: Palette,
  boil: { dx: number; dy: number; dr: number }
) {
  if (lenPx <= 0.5) return;
  const steps = 44;
  const leftPts: Point[] = [];
  const rightPts: Point[] = [];
  const a = angle + boil.dr;
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);
  const px = x + boil.dx;
  const py = y + boil.dy;

  const toWorld = (lx: number, ly: number) => ({
    x: px + lx * cosA - ly * sinA,
    y: py + lx * sinA + ly * cosA,
  });

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const spineX = u * lenPx;
    const spineY = bend * 0.15 * lenPx * Math.sin(Math.PI * u);
    const env = Math.sin(Math.PI * Math.pow(u, 0.8));

    const tL = (u * 5.5) % 1;
    const toothL = tL < 0.7 ? tL / 0.7 : 1 - (tL - 0.7) / 0.3;
    const hwL = 0.3 * lenPx * env * (0.28 + 0.72 * toothL);

    const tR = ((u + 0.09) * 5.5) % 1;
    const toothR = tR < 0.7 ? tR / 0.7 : 1 - (tR - 0.7) / 0.3;
    const hwR = 0.3 * lenPx * env * (0.28 + 0.72 * toothR);

    leftPts.push(toWorld(spineX, spineY - hwL));
    rightPts.push(toWorld(spineX, spineY + hwR));
  }

  bk.fillStyle(pal.stem);
  bk.fillSmoothClosed(leftPts.concat(rightPts.reverse()));

  const veinPts: Point[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = lerp(0.05, 0.85, i / 10);
    veinPts.push(toWorld(u * lenPx, bend * 0.15 * lenPx * Math.sin(Math.PI * u)));
  }
  bk.strokeStyle(pal.bg, Math.max(0.7, 0.022 * lenPx));
  bk.strokePolyline(veinPts);
}

function drawSeedPod(
  bk: RenderBackend,
  x: number,
  y: number,
  angle: number,
  L: number,
  pal: Palette,
  boil: { dx: number; dy: number; dr: number }
) {
  if (L <= 0.5) return;
  const a = angle + boil.dr;
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);
  const px = x + boil.dx;
  const py = y + boil.dy;

  const toWorld = (lx: number, ly: number) => ({
    x: px + lx * cosA - ly * sinA,
    y: py + lx * sinA + ly * cosA,
  });

  const capC = toWorld(0.55 * L, 0);
  bk.fillStyle(pal.stem);
  bk.fillEllipse(capC.x, capC.y, 0.55 * L, 0.44 * L, a);

  const crownC = toWorld(1.12 * L, 0);
  bk.fillEllipse(crownC.x, crownC.y, 0.10 * L, 0.36 * L, a);

  bk.strokeStyle(pal.stem, Math.max(0.7, 0.055 * L));
  for (let i = -2; i <= 2; i++) {
    const rayA = i * 0.25;
    bk.strokePolyline([
      toWorld(1.06 * L, i * 0.09 * L),
      toWorld(1.24 * L, i * 0.09 * L + Math.sin(rayA) * 0.16 * L),
    ]);
  }

  bk.strokeStyle(pal.bg, Math.max(0.7, 0.045 * L));
  [-0.18, 0, 0.18].forEach((off) => {
    const ribPts: Point[] = [];
    for (let i = 0; i <= 8; i++) {
      const u = lerp(0.15, 0.95, i / 8);
      const bulge = Math.sin(Math.PI * ((u - 0.1) / 0.9));
      ribPts.push(toWorld(u * L, off * L * bulge * 1.4));
    }
    bk.strokePolyline(ribPts);
  });
}

function createFlowerTransform(
  x: number,
  y: number,
  R: number,
  rot: number,
  faceVec: Point,
  boil: { dx: number; dy: number; dr: number }
) {
  const faceMag = Math.hypot(faceVec.x, faceVec.y);
  const faceAng = faceMag > 0.001 ? Math.atan2(faceVec.y, faceVec.x) : 0;
  const squash = 1 - 0.28 * Math.min(1, faceMag);
  const baseRot = rot + boil.dr + 0.22 * faceVec.x;
  const px = x + boil.dx;
  const py = y + boil.dy;

  const transformPt = (lx: number, ly: number, depth: number): Point => {
    const cr = Math.cos(baseRot);
    const sr = Math.sin(baseRot);
    let wx = lx * cr - ly * sr;
    let wy = lx * sr + ly * cr;

    if (faceMag > 0.001) {
      const cf = Math.cos(-faceAng);
      const sf = Math.sin(-faceAng);
      const fx = wx * cf - wy * sf;
      const fy = wx * sf + wy * cf;
      const sfx = fx * squash;
      const cf2 = Math.cos(faceAng);
      const sf2 = Math.sin(faceAng);
      wx = sfx * cf2 - fy * sf2;
      wy = sfx * sf2 + fy * cf2;
    }

    wx += faceVec.x * depth * R * 0.45;
    wy += faceVec.y * depth * R * 0.45;
    return { x: px + wx, y: py + wy };
  };

  return { baseRot, transformPt };
}

function drawPoppy(
  bk: RenderBackend,
  x: number,
  y: number,
  R: number,
  rot: number,
  phase1: number,
  phase2: number,
  variant: number,
  elapsedMs: number,
  faceVec: Point,
  pal: Palette,
  boil: { dx: number; dy: number; dr: number },
  isReducedMotion: boolean
) {
  if (R <= 0.5) return;
  const { baseRot, transformPt } = createFlowerTransform(x, y, R, rot, faceVec, boil);

  const petals =
    variant === 1
      ? [
          { cx: -0.36, cy: -0.28, rx: 0.54, ry: 0.58, r: -0.32, depth: 0.0, delay: 0 },
          { cx: 0.38, cy: -0.26, rx: 0.54, ry: 0.58, r: 0.32, depth: 0.0, delay: 85 },
          { cx: -0.32, cy: 0.20, rx: 0.56, ry: 0.48, r: 0.22, depth: 0.12, delay: 170 },
          { cx: 0.34, cy: 0.22, rx: 0.56, ry: 0.48, r: -0.22, depth: 0.12, delay: 255 },
        ]
      : variant === 3
        ? [
            { cx: -0.44, cy: -0.22, rx: 0.58, ry: 0.54, r: -0.45, depth: 0.0, delay: 0 },
            { cx: 0.42, cy: -0.26, rx: 0.60, ry: 0.52, r: 0.35, depth: 0.0, delay: 75 },
            { cx: -0.02, cy: -0.34, rx: 0.50, ry: 0.46, r: 0.08, depth: 0.05, delay: 145 },
            { cx: -0.36, cy: 0.24, rx: 0.58, ry: 0.48, r: 0.28, depth: 0.12, delay: 205 },
            { cx: 0.38, cy: 0.24, rx: 0.58, ry: 0.50, r: -0.32, depth: 0.12, delay: 265 },
          ]
        : [
            { cx: -0.42, cy: -0.24, rx: 0.60, ry: 0.56, r: -0.4, depth: 0.0, delay: 0 },
            { cx: 0.44, cy: -0.22, rx: 0.60, ry: 0.56, r: 0.4, depth: 0.0, delay: 85 },
            { cx: -0.38, cy: 0.24, rx: 0.60, ry: 0.50, r: 0.3, depth: 0.12, delay: 170 },
            { cx: 0.40, cy: 0.26, rx: 0.60, ry: 0.50, r: -0.3, depth: 0.12, delay: 255 },
          ];

  const crinkleMul = variant === 2 ? 1.55 : 1.0;

  petals.forEach((pet, pIdx) => {
    const tSec = (elapsedMs - pet.delay) / 1000;
    if (tSec <= 0) return;
    const s = isReducedMotion ? 1 : springScale(tSec, 14, 8);
    if (s <= 0.02) return;

    const openRot = (1 - clamp(s, 0, 1)) * 0.5 * (pet.cx < 0 ? -1 : 1);
    const pRot = pet.r + openRot;
    const cp = Math.cos(pRot);
    const sp = Math.sin(pRot);

    const pts: Point[] = [];
    const count = 34;
    for (let i = 0; i < count; i++) {
      const theta = (i / count) * Math.PI * 2;
      const crinkle =
        1 +
        crinkleMul *
          (0.045 * Math.sin(5 * theta + phase1 + pIdx) +
            0.03 * Math.sin(9 * theta + phase2) +
            0.012 * Math.sin(15 * theta + 2 * pIdx));
      const ex = Math.cos(theta) * pet.rx * R * crinkle;
      const ey = Math.sin(theta) * pet.ry * R * crinkle;
      const lx = pet.cx * R + ex * cp - ey * sp;
      const ly = pet.cy * R + ex * sp + ey * cp;
      const sx = lx * s;
      const sy = 0.45 * R + (ly - 0.45 * R) * s;
      pts.push(transformPt(sx, sy, pet.depth));
    }

    bk.fillStyle(pal.flower);
    bk.fillSmoothClosed(pts);

    if (R >= 10 && s > 0.4) {
      const lineProg = isReducedMotion ? 1 : clamp((s - 0.4) / 0.5, 0, 1);
      const centerDist = Math.hypot(pet.cx, pet.cy) * R;
      const baseAng = Math.atan2(pet.cy, pet.cx);
      const lineSpecs = [
        { off: -0.32, wMul: 0.75 },
        { off: 0.05, wMul: 0.9 },
        { off: 0.36, wMul: 0.75 },
      ];
      lineSpecs.forEach((ls, lIdx) => {
        const ang = baseAng + ls.off;
        const reach = centerDist + (0.55 + lIdx * 0.05) * Math.max(pet.rx, pet.ry) * R;
        const rStart = 0.32 * reach;
        const rEnd = lerp(rStart, reach, lineProg);
        const lPts: Point[] = [];
        for (let k = 0; k <= 5; k++) {
          const u = k / 5;
          const rr = lerp(rStart, rEnd, u);
          const bow = Math.sin(u * Math.PI) * 0.04 * R * (ls.off >= 0 ? 1 : -1);
          lPts.push(
            transformPt(
              Math.cos(ang) * rr - Math.sin(ang) * bow,
              Math.sin(ang) * rr + Math.cos(ang) * bow,
              pet.depth
            )
          );
        }
        bk.strokeStyle(pal.flowerLine, Math.max(0.5, 0.032 * R * ls.wMul));
        bk.strokePolyline(lPts);
      });
    }
  });

  const centerProg = isReducedMotion ? 1 : easeOutCubic((elapsedMs - 335) / 520);
  if (centerProg > 0.01) {
    const coreR = 0.24 * R * centerProg;
    const corePts: Point[] = [];
    for (let i = 0; i < 20; i++) {
      const th = (i / 20) * Math.PI * 2;
      const w = 1 + 0.06 * Math.sin(5 * th + phase1);
      corePts.push(
        transformPt(
          Math.cos(th) * coreR * w,
          -0.02 * R + Math.sin(th) * coreR * 0.86 * w,
          0.30
        )
      );
    }
    bk.fillStyle(pal.core);
    bk.fillSmoothClosed(corePts);

    if (R >= 9) {
      for (let i = 0; i < 11; i++) {
        const dotProg = clamp((centerProg - i * 0.05) / 0.45, 0, 1);
        if (dotProg <= 0) continue;
        const th = (i / 11) * Math.PI * 2 + phase2;
        const pt = transformPt(Math.cos(th) * 0.33 * R, -0.02 * R + Math.sin(th) * 0.33 * R, 0.30);
        bk.fillStyle(pal.core);
        bk.fillCircle(pt.x, pt.y, 0.045 * R * dotProg);
      }
    }

    const capPt = transformPt(0, -0.02 * R, 0.36);
    bk.fillStyle(pal.stem);
    bk.fillEllipse(capPt.x, capPt.y, 0.085 * R * centerProg, 0.075 * R * centerProg, baseRot);
  }
}

function drawDaisy(
  bk: RenderBackend,
  x: number,
  y: number,
  R: number,
  rot: number,
  phase1: number,
  phase2: number,
  variant: number,
  elapsedMs: number,
  faceVec: Point,
  pal: Palette,
  boil: { dx: number; dy: number; dr: number },
  isReducedMotion: boolean
) {
  if (R <= 0.5) return;
  const { baseRot, transformPt } = createFlowerTransform(x, y, R, rot, faceVec, boil);
  const petalCount = variant === 3 ? 12 : 10;

  for (let pIdx = 0; pIdx < petalCount; pIdx++) {
    const delay = (pIdx % 5) * 45;
    const tSec = (elapsedMs - delay) / 1000;
    if (tSec <= 0) continue;
    const s = isReducedMotion ? 1 : springScale(tSec, 15, 8);
    if (s <= 0.02) continue;

    const ang = (pIdx / petalCount) * Math.PI * 2 + 0.08 * Math.sin(phase1 + pIdx * 1.7);
    const lenMul = (0.86 + 0.14 * Math.sin(phase2 + pIdx * 2.3)) * clamp(s, 0, 1.15);
    const widthMul = variant === 2 ? 0.19 : 0.22;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);

    const pts: Point[] = [];
    const steps = 16;
    for (let i = 0; i < steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      const u = 0.5 + 0.5 * Math.cos(th);
      const profile = Math.sin(Math.pow(u, 0.72) * Math.PI);
      const radial = (0.18 + 0.92 * lenMul * u) * R;
      const lat = Math.sin(th) * widthMul * R * (0.45 + 0.75 * profile);
      pts.push(transformPt(ca * radial - sa * lat, sa * radial + ca * lat, (pIdx % 2) * 0.05));
    }

    bk.fillStyle(pal.flower);
    bk.fillSmoothClosed(pts);

    if (R >= 10 && s > 0.45) {
      const p0 = transformPt(ca * 0.25 * R, sa * 0.25 * R, 0.05);
      const p1 = transformPt(ca * (0.22 + 0.65 * lenMul) * R, sa * (0.22 + 0.65 * lenMul) * R, 0.05);
      bk.strokeStyle(pal.flowerLine, Math.max(0.45, 0.024 * R));
      bk.strokePolyline([p0, p1]);
    }
  }

  const centerProg = isReducedMotion ? 1 : easeOutCubic((elapsedMs - 160) / 420);
  if (centerProg > 0.01) {
    const coreR = 0.28 * R * centerProg;
    const cPt = transformPt(0, 0, 0.24);
    bk.fillStyle(pal.core);
    bk.fillEllipse(cPt.x, cPt.y, coreR, coreR * 0.92, baseRot);

    if (R >= 9) {
      for (let i = 0; i < 8; i++) {
        const th = (i / 8) * Math.PI * 2 + phase1;
        const dPt = transformPt(Math.cos(th) * 0.16 * R * centerProg, Math.sin(th) * 0.16 * R * centerProg, 0.26);
        bk.fillStyle(pal.flowerLine);
        bk.fillCircle(dPt.x, dPt.y, Math.max(0.6, 0.028 * R * centerProg));
      }
    }
  }
}

function drawLavender(
  bk: RenderBackend,
  x: number,
  y: number,
  R: number,
  rot: number,
  phase1: number,
  phase2: number,
  _variant: number,
  elapsedMs: number,
  faceVec: Point,
  pal: Palette,
  boil: { dx: number; dy: number; dr: number },
  isReducedMotion: boolean
) {
  if (R <= 0.5) return;
  const { transformPt } = createFlowerTransform(x, y, R, rot, faceVec, boil);

  const spikeProg = isReducedMotion ? 1 : easeOutCubic(elapsedMs / 360);
  if (spikeProg <= 0.01) return;

  // Central rachis
  const rachisPts: Point[] = [];
  for (let i = 0; i <= 5; i++) {
    const u = i / 5;
    const ly = (0.55 - 1.55 * u * spikeProg) * R;
    const lx = Math.sin(u * Math.PI + phase1) * 0.08 * R;
    rachisPts.push(transformPt(lx, ly, 0.04));
  }
  bk.strokeStyle(pal.stem, Math.max(0.7, 0.055 * R));
  bk.strokePolyline(rachisPts);

  const tiers = [
    { u: 0.18, spread: 0.28, size: 0.23, delay: 40 },
    { u: 0.42, spread: 0.26, size: 0.22, delay: 105 },
    { u: 0.66, spread: 0.21, size: 0.20, delay: 170 },
    { u: 0.88, spread: 0.12, size: 0.17, delay: 235 },
  ];

  tiers.forEach((tier, tIdx) => {
    const tSec = (elapsedMs - tier.delay) / 1000;
    if (tSec <= 0) return;
    const s = isReducedMotion ? 1 : springScale(tSec, 15, 8);
    if (s <= 0.02) return;

    const baseY = (0.55 - 1.55 * tier.u) * R;
    const swayX = Math.sin(tier.u * Math.PI + phase1) * 0.08 * R;
    const offsets =
      tIdx === tiers.length - 1
        ? [{ dx: 0, dy: -0.08, tilt: 0 }]
        : [
            { dx: -tier.spread, dy: 0.04, tilt: -0.55 },
            { dx: tier.spread, dy: 0.04, tilt: 0.55 },
            { dx: 0.02 * Math.sin(phase2 + tIdx), dy: -0.04, tilt: 0.05 },
          ];

    offsets.forEach((off, oIdx) => {
      const fR = tier.size * R * clamp(s, 0, 1.12);
      const pts: Point[] = [];
      for (let i = 0; i < 14; i++) {
        const th = (i / 14) * Math.PI * 2;
        const rx = fR * 0.72 * (1 - 0.18 * Math.sin(th));
        const ry = fR * 1.05;
        const ct = Math.cos(off.tilt);
        const st = Math.sin(off.tilt);
        const ex = Math.cos(th) * rx;
        const ey = Math.sin(th) * ry;
        const lx = swayX + off.dx * R + ex * ct - ey * st;
        const ly = baseY + off.dy * R + ex * st + ey * ct;
        pts.push(transformPt(lx, ly, oIdx === 2 ? 0.18 : 0.08));
      }
      bk.fillStyle(pal.flower);
      bk.fillSmoothClosed(pts);

      if (R >= 10) {
        const c0 = transformPt(swayX + off.dx * R * 0.7, baseY + off.dy * R + fR * 0.45, 0.2);
        bk.fillStyle(pal.core);
        bk.fillCircle(c0.x, c0.y, Math.max(0.6, 0.035 * R));
      }
    });
  });
}

function drawRose(
  bk: RenderBackend,
  x: number,
  y: number,
  R: number,
  rot: number,
  phase1: number,
  phase2: number,
  _variant: number,
  elapsedMs: number,
  faceVec: Point,
  pal: Palette,
  boil: { dx: number; dy: number; dr: number },
  isReducedMotion: boolean
) {
  if (R <= 0.5) return;
  const { transformPt } = createFlowerTransform(x, y, R, rot, faceVec, boil);

  const rings = [
    { count: 5, rad: 0.56, rx: 0.48, ry: 0.36, delay: 0, depth: 0.0 },
    { count: 4, rad: 0.34, rx: 0.38, ry: 0.28, delay: 110, depth: 0.14 },
    { count: 3, rad: 0.17, rx: 0.26, ry: 0.20, delay: 210, depth: 0.26 },
  ];

  rings.forEach((ring, rIdx) => {
    const tSec = (elapsedMs - ring.delay) / 1000;
    if (tSec <= 0) return;
    const s = isReducedMotion ? 1 : springScale(tSec, 13, 8);
    if (s <= 0.02) return;

    for (let i = 0; i < ring.count; i++) {
      const ang = (i / ring.count) * Math.PI * 2 + rIdx * 0.65 + phase1 * 0.4;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const cx = ca * ring.rad * R * clamp(s, 0, 1.1);
      const cy = sa * ring.rad * R * clamp(s, 0, 1.1);
      const pRot = ang + Math.PI / 2;
      const cp = Math.cos(pRot);
      const sp = Math.sin(pRot);

      const pts: Point[] = [];
      for (let k = 0; k < 20; k++) {
        const th = (k / 20) * Math.PI * 2;
        const wave = 1 + 0.05 * Math.sin(3 * th + phase2 + i);
        const ex = Math.cos(th) * ring.rx * R * wave * clamp(s, 0, 1.08);
        const ey = Math.sin(th) * ring.ry * R * wave * clamp(s, 0, 1.08);
        pts.push(transformPt(cx + ex * cp - ey * sp, cy + ex * sp + ey * cp, ring.depth));
      }
      bk.fillStyle(pal.flower);
      bk.fillSmoothClosed(pts);

      if (R >= 8) {
        const arcPts: Point[] = [];
        for (let k = 0; k <= 6; k++) {
          const th = lerp(-0.9, 0.9, k / 6);
          const ex = Math.sin(th) * ring.rx * 0.72 * R * clamp(s, 0, 1.05);
          const ey = -Math.cos(th) * ring.ry * 0.68 * R * clamp(s, 0, 1.05);
          arcPts.push(transformPt(cx + ex * cp - ey * sp, cy + ex * sp + ey * cp, ring.depth + 0.03));
        }
        bk.strokeStyle(pal.flowerLine, Math.max(0.5, 0.026 * R));
        bk.strokePolyline(arcPts);
      }
    }
  });

  const centerProg = isReducedMotion ? 1 : easeOutCubic((elapsedMs - 260) / 420);
  if (centerProg > 0.01) {
    const cPt = transformPt(0, 0, 0.34);
    bk.fillStyle(pal.core);
    bk.fillCircle(cPt.x, cPt.y, 0.14 * R * centerProg);
  }
}

function drawSunburst(
  bk: RenderBackend,
  x: number,
  y: number,
  R: number,
  rot: number,
  phase1: number,
  phase2: number,
  variant: number,
  elapsedMs: number,
  faceVec: Point,
  pal: Palette,
  boil: { dx: number; dy: number; dr: number },
  isReducedMotion: boolean
) {
  if (R <= 0.5) return;
  const { baseRot, transformPt } = createFlowerTransform(x, y, R, rot, faceVec, boil);
  const rayCount = variant === 3 ? 16 : 14;

  for (let pIdx = 0; pIdx < rayCount; pIdx++) {
    const delay = (pIdx % 4) * 35;
    const tSec = (elapsedMs - delay) / 1000;
    if (tSec <= 0) continue;
    const s = isReducedMotion ? 1 : springScale(tSec, 15, 8);
    if (s <= 0.02) continue;

    const ang = (pIdx / rayCount) * Math.PI * 2 + 0.04 * Math.sin(phase1 + pIdx);
    const lenMul = (pIdx % 2 === 0 ? 1.02 : 0.88) * clamp(s, 0, 1.12);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);

    const pts: Point[] = [];
    const steps = 14;
    for (let i = 0; i < steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      const u = 0.5 + 0.5 * Math.cos(th);
      const taper = Math.sin(Math.pow(u, 0.6) * Math.PI) * (1 - 0.35 * u);
      const radial = (0.28 + 0.82 * lenMul * u) * R;
      const lat = Math.sin(th) * 0.17 * R * taper;
      pts.push(transformPt(ca * radial - sa * lat, sa * radial + ca * lat, (pIdx % 2) * 0.06));
    }

    bk.fillStyle(pal.flower);
    bk.fillSmoothClosed(pts);

    if (R >= 10 && s > 0.4) {
      const p0 = transformPt(ca * 0.34 * R, sa * 0.34 * R, 0.06);
      const p1 = transformPt(ca * (0.28 + 0.58 * lenMul) * R, sa * (0.28 + 0.58 * lenMul) * R, 0.06);
      bk.strokeStyle(pal.flowerLine, Math.max(0.45, 0.022 * R));
      bk.strokePolyline([p0, p1]);
    }
  }

  const centerProg = isReducedMotion ? 1 : easeOutCubic((elapsedMs - 140) / 420);
  if (centerProg > 0.01) {
    const coreR = 0.38 * R * centerProg;
    const cPt = transformPt(0, 0, 0.25);
    bk.fillStyle(pal.core);
    bk.fillEllipse(cPt.x, cPt.y, coreR, coreR * 0.94, baseRot);

    if (R >= 9) {
      for (let i = 0; i < 10; i++) {
        const th = i * 2.39996 + phase2;
        const rr = 0.28 * R * Math.sqrt((i + 0.5) / 10) * centerProg;
        const dPt = transformPt(Math.cos(th) * rr, Math.sin(th) * rr, 0.28);
        bk.fillStyle(pal.stem);
        bk.fillCircle(dPt.x, dPt.y, Math.max(0.6, 0.028 * R * centerProg));
      }
    }
  }
}

function drawFlowerBySpecies(
  species: Exclude<FlowerSpeciesId, 'mixed'> | undefined,
  bk: RenderBackend,
  x: number,
  y: number,
  R: number,
  rot: number,
  phase1: number,
  phase2: number,
  variant: number,
  elapsedMs: number,
  faceVec: Point,
  pal: Palette,
  boil: { dx: number; dy: number; dr: number },
  isReducedMotion: boolean
) {
  switch (species) {
    case 'daisy':
      drawDaisy(bk, x, y, R, rot, phase1, phase2, variant, elapsedMs, faceVec, pal, boil, isReducedMotion);
      break;
    case 'lavender':
      drawLavender(bk, x, y, R, rot, phase1, phase2, variant, elapsedMs, faceVec, pal, boil, isReducedMotion);
      break;
    case 'rose':
      drawRose(bk, x, y, R, rot, phase1, phase2, variant, elapsedMs, faceVec, pal, boil, isReducedMotion);
      break;
    case 'sunburst':
      drawSunburst(bk, x, y, R, rot, phase1, phase2, variant, elapsedMs, faceVec, pal, boil, isReducedMotion);
      break;
    case 'poppy':
    default:
      drawPoppy(bk, x, y, R, rot, phase1, phase2, variant, elapsedMs, faceVec, pal, boil, isReducedMotion);
      break;
  }
}

export function drawButterfly(
  bk: RenderBackend,
  x: number,
  y: number,
  s: number,
  tilt: number,
  open: number,
  pal: Palette
) {
  const scaleX = 0.12 + 0.88 * open;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);

  const toWorld = (lx: number, ly: number) => ({
    x: x + lx * ct - ly * st,
    y: y + lx * st + ly * ct,
  });

  function drawWingEllipse(cx: number, cy: number, rx: number, ry: number, rot: number, side: number) {
    const pts: Point[] = [];
    for (let i = 0; i < 18; i++) {
      const th = (i / 18) * Math.PI * 2;
      const wave = 1 + 0.04 * Math.sin(4 * th);
      const ex = Math.cos(th) * rx * s * wave;
      const ey = Math.sin(th) * ry * s * wave;
      const cr = Math.cos(rot);
      const sr = Math.sin(rot);
      const lx = (cx * s + ex * cr - ey * sr) * side * scaleX;
      const ly = cy * s + ex * sr + ey * cr;
      pts.push(toWorld(lx, ly));
    }
    bk.fillStyle(pal.type);
    bk.fillSmoothClosed(pts);
  }

  [-1, 1].forEach((side) => {
    drawWingEllipse(0.46, 0.28, 0.36, 0.30, 0.5 * side, side);
    drawWingEllipse(0.55, -0.32, 0.55, 0.36, -0.55 * side, side);

    if (open > 0.3) {
      const spot = toWorld(0.76 * s * side * scaleX, -0.45 * s);
      bk.fillStyle(pal.flower);
      bk.fillCircle(spot.x, spot.y, 0.11 * s * scaleX);

      bk.strokeStyle(pal.bg, Math.max(0.6, 0.025 * s));
      const v0 = toWorld(0.12 * s * side * scaleX, -0.1 * s);
      bk.strokePolyline([v0, toWorld(0.65 * s * side * scaleX, -0.42 * s)]);
      bk.strokePolyline([v0, toWorld(0.55 * s * side * scaleX, -0.18 * s)]);
    }

    bk.strokeStyle(pal.stem, Math.max(0.7, 0.03 * s));
    bk.strokePolyline([
      toWorld(0.03 * s * side, -0.35 * s),
      toWorld(0.14 * s * side, -0.55 * s),
      toWorld(0.24 * s * side, -0.68 * s),
    ]);
  });

  bk.fillStyle(pal.stem);
  bk.fillEllipse(x, y, 0.07 * s, 0.46 * s, tilt);
}

export function drawHoneyBee(
  bk: RenderBackend,
  x: number,
  y: number,
  s: number,
  tilt: number,
  open: number,
  pal: Palette
) {
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const toWorld = (lx: number, ly: number) => ({
    x: x + lx * ct - ly * st,
    y: y + lx * st + ly * ct,
  });
  const wingSpread = 0.45 + 0.55 * open;

  // Translucent fluttering wings (adapt to light/white vs dark backgrounds)
  const wingFill = isLightBg(pal.bg) ? 'rgba(30,30,28,0.16)' : 'rgba(255,255,255,0.42)';
  [-1, 1].forEach((side) => {
    const w1 = toWorld(0.32 * s * side * wingSpread, -0.08 * s);
    bk.fillStyle(wingFill);
    bk.fillEllipse(w1.x, w1.y, 0.34 * s, 0.16 * s, tilt + side * 0.45 * wingSpread);
    const w2 = toWorld(0.22 * s * side * wingSpread, 0.12 * s);
    bk.fillEllipse(w2.x, w2.y, 0.22 * s, 0.11 * s, tilt + side * 0.75 * wingSpread);
  });

  // Golden-amber abdomen + stripes
  const abd = toWorld(0, 0.14 * s);
  bk.fillStyle('#E8A838');
  bk.fillEllipse(abd.x, abd.y, 0.18 * s, 0.26 * s, tilt);

  [-0.02, 0.14, 0.28].forEach((dy, idx) => {
    const w = idx === 1 ? 0.16 * s : 0.12 * s;
    const p0 = toWorld(-w, dy * s);
    const p1 = toWorld(w, dy * s);
    bk.strokeStyle('#1D1C1A', Math.max(1.2, 0.065 * s));
    bk.strokePolyline([p0, p1]);
  });

  // Thorax & head
  const thx = toWorld(0, -0.14 * s);
  bk.fillStyle('#2A2622');
  bk.fillCircle(thx.x, thx.y, 0.13 * s);
  const head = toWorld(0, -0.3 * s);
  bk.fillCircle(head.x, head.y, 0.085 * s);

  // Delicate antennae
  [-1, 1].forEach((side) => {
    bk.strokeStyle(pal.stem, Math.max(0.7, 0.024 * s));
    bk.strokePolyline([
      toWorld(0.03 * s * side, -0.36 * s),
      toWorld(0.14 * s * side, -0.5 * s),
    ]);
  });
}

export function drawDragonfly(
  bk: RenderBackend,
  x: number,
  y: number,
  s: number,
  tilt: number,
  open: number,
  pal: Palette
) {
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const toWorld = (lx: number, ly: number) => ({
    x: x + lx * ct - ly * st,
    y: y + lx * st + ly * ct,
  });
  const wingSpread = 0.65 + 0.35 * open;

  // 4 elongated shimmering wings (adapt to light/white vs dark backgrounds)
  const dfWingFill = isLightBg(pal.bg) ? 'rgba(30,30,28,0.14)' : 'rgba(240,248,255,0.36)';
  [-1, 1].forEach((side) => {
    const fPos = toWorld(0.45 * s * side * wingSpread, -0.12 * s);
    bk.fillStyle(dfWingFill);
    bk.fillEllipse(fPos.x, fPos.y, 0.52 * s, 0.11 * s, tilt - side * 0.22);

    const bPos = toWorld(0.4 * s * side * wingSpread, 0.08 * s);
    bk.fillEllipse(bPos.x, bPos.y, 0.44 * s, 0.1 * s, tilt + side * 0.18);

    bk.strokeStyle(pal.type, Math.max(0.5, 0.015 * s));
    bk.strokePolyline([
      toWorld(0.05 * s * side, -0.1 * s),
      toWorld(0.82 * s * side * wingSpread, -0.2 * s),
    ]);
  });

  // Slender segmented abdomen & thorax
  bk.strokeStyle(pal.stem, Math.max(1.5, 0.075 * s));
  bk.strokePolyline([toWorld(0, -0.22 * s), toWorld(0, 0.62 * s)]);
  const head = toWorld(0, -0.26 * s);
  bk.fillStyle(pal.flower);
  bk.fillCircle(head.x, head.y, 0.085 * s);
}

export function drawLadybug(
  bk: RenderBackend,
  x: number,
  y: number,
  s: number,
  tilt: number,
  pal: Palette
) {
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const toWorld = (lx: number, ly: number) => ({
    x: x + lx * ct - ly * st,
    y: y + lx * st + ly * ct,
  });
  const r = Math.max(4, s * 0.34);
  bk.fillStyle(pal.flower);
  bk.fillEllipse(x, y, r, r * 1.15, tilt);

  // Wing seam & head
  bk.strokeStyle(pal.core, Math.max(0.8, r * 0.12));
  bk.strokePolyline([toWorld(0, -r * 0.8), toWorld(0, r * 1.05)]);
  const head = toWorld(0, -r * 0.95);
  bk.fillStyle(pal.core);
  bk.fillCircle(head.x, head.y, r * 0.42);

  // Spots
  [
    [-0.42, -0.15],
    [0.42, -0.15],
    [-0.36, 0.42],
    [0.36, 0.42],
  ].forEach(([sx, sy]) => {
    const sp = toWorld(sx * r, sy * r);
    bk.fillCircle(sp.x, sp.y, r * 0.18);
  });
}

export function drawPollinator(
  bk: RenderBackend,
  kind: PollinatorKind,
  x: number,
  y: number,
  s: number,
  tilt: number,
  open: number,
  pal: Palette
) {
  switch (kind) {
    case 'bee':
      drawHoneyBee(bk, x, y, s, tilt, open, pal);
      break;
    case 'dragonfly':
      drawDragonfly(bk, x, y, s, tilt, open, pal);
      break;
    case 'ladybug':
      drawLadybug(bk, x, y, s, tilt, pal);
      break;
    case 'butterfly':
    default:
      drawButterfly(bk, x, y, s, tilt, open, pal);
      break;
  }
}

export interface LetterRenderState {
  letter: LetterNode;
  cx: number;
  cy: number;
  S: number;
  elapsedMs: number;
  witherScale: number;
  birthT: number;
  leanX: number;
  leanY: number;
  faceX: number;
  faceY: number;
  isLastInWord: boolean;
  cutElapsedMs: number;
  tendrilMaxFrac: number;
  showLetter: boolean;
  extraRot?: number;
  extraDisplacement?: (x: number, y: number, h: number, cx: number) => { dx: number; dy: number };
}

export interface SceneRenderOpts {
  W: number;
  H: number;
  pal: Palette;
  bgStyle?: GardenBgStyle;
  windIntensity?: number;
  growthSpeed?: number;
  S: number;
  now: number;
  boilFrame: number;
  noBoil: boolean;
  transparentBg?: boolean;
  isReducedMotion?: boolean;
  letterStates: LetterRenderState[];
  extraPoppies: PlantedPoppy[];
  extraButterflies: Array<Pick<Butterfly, 'x' | 'y' | 's' | 'tilt' | 'open'> & { kind?: PollinatorKind }>;
  lightDisc: { x: number; y: number; r: number } | null;
  showCaret: boolean;
  caretPos: Point;
  caretH: number;
  caretW: number;
  view3d?: { yaw: number; pitch: number };
}

export function renderScene(bk: RenderBackend, opts: SceneRenderOpts) {
  const {
    W,
    H,
    pal,
    bgStyle = 'solid',
    windIntensity = 0,
    growthSpeed = 1,
    S,
    now,
    boilFrame,
    noBoil,
    transparentBg,
    isReducedMotion = false,
    letterStates,
    extraPoppies,
    extraButterflies,
    lightDisc,
    showCaret,
    caretPos,
    caretH,
    caretW,
    view3d,
  } = opts;

  if (!transparentBg) {
    bk.fillStyle(pal.bg);
    bk.fillRect(0, 0, W, H);
    if (!bk.isSvg && bk.ctx && bgStyle !== 'solid') {
      const c = bk.ctx;
      c.save();
      const grad = c.createRadialGradient(
        W * 0.5,
        H * 0.45,
        Math.min(W, H) * 0.08,
        W * 0.5,
        H * 0.5,
        Math.max(W, H) * 0.72
      );
      if (bgStyle === 'radial') {
        grad.addColorStop(0, 'rgba(217, 96, 58, 0.12)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
      } else {
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.03)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0.36)');
      }
      c.fillStyle = grad;
      c.fillRect(0, 0, W, H);
      c.restore();
    }
  }

  const layer0: Array<() => void> = [];
  const layer1: Array<() => void> = [];
  const boilOff = noBoil || isReducedMotion;

  function transformPoint(pt: Point, ls: LetterRenderState): Point {
    let x = ls.cx + pt.x * ls.S;
    let y = ls.cy + pt.y * ls.S;

    if (ls.witherScale < 1) {
      x = ls.cx + (x - ls.cx) * ls.witherScale;
      y = ls.cy + (y - ls.cy) * ls.witherScale;
    }

    const h = clamp(-pt.y, 0, 2.5);

    if (!isReducedMotion && ls.birthT >= 0 && ls.birthT < 2.5) {
      const dirSign = ls.letter.indexInWord % 2 === 0 ? 1 : -1;
      const env = Math.exp(-3.2 * ls.birthT);
      x += dirSign * 0.07 * ls.S * h * env * Math.sin(11 * ls.birthT);
      y += dirSign * 0.035 * ls.S * h * env * Math.sin(11 * ls.birthT + 1.2);
    }

    const leanFac = 0.5 * h * h + 0.5 * h;
    x += ls.leanX * 0.1 * ls.S * leanFac;
    y += ls.leanY * 0.05 * ls.S * leanFac;

    // Organic ambient wind movement when windIntensity > 0
    if (!isReducedMotion && windIntensity > 0.01 && !ls.extraDisplacement) {
      const phase = now * 0.0014 + ls.cx * 0.003 + ls.letter.id * 0.35;
      x += Math.sin(phase) * 0.014 * ls.S * h * windIntensity;
      y += Math.cos(phase * 0.8) * 0.004 * ls.S * h * windIntensity;
    }

    if (ls.extraDisplacement) {
      const d = ls.extraDisplacement(x, y, h, ls.cx);
      x += d.dx;
      y += d.dy;
    }

    return { x, y };
  }

  function collectStem(
    stem: Stem,
    ls: LetterRenderState,
    stemElapsedMs: number,
    maxFrac = 1
  ) {
    const localElapsed = isReducedMotion ? 10000 : stemElapsedMs - stem.delay;
    if (localElapsed <= 0) return;

    const drawProg = isReducedMotion ? 1 : easeOutCubic(localElapsed / stem.drawDur);
    const frac = clamp(drawProg, 0, 1) * maxFrac;
    if (frac <= 0.005) return;

    const pts = stem.pts;
    const nPts = pts.length;
    const boil = getBoil(stem.id, boilFrame, ls.S, boilOff);
    const strokeW = (stem.isBranch ? 0.82 : 1) * 0.017 * ls.S * ls.witherScale;

    const sampleAtU = (u: number): Point => {
      const fIdx = clamp(u, 0, 1) * (nPts - 1);
      const i0 = Math.floor(fIdx);
      const i1 = Math.min(nPts - 1, i0 + 1);
      const t = fIdx - i0;
      return { x: lerp(pts[i0].x, pts[i1].x, t), y: lerp(pts[i0].y, pts[i1].y, t) };
    };

    stem.segments.forEach((seg) => {
      if (frac <= seg.u0) return;
      const uEnd = Math.min(frac, seg.u1);
      if (uEnd <= seg.u0) return;

      const segPts: Point[] = [];
      const steps = Math.max(2, Math.ceil((uEnd - seg.u0) * 32));
      for (let i = 0; i <= steps; i++) {
        const u = lerp(seg.u0, uEnd, i / steps);
        const p = transformPoint(sampleAtU(u), ls);
        segPts.push({ x: p.x + boil.dx, y: p.y + boil.dy });
      }

      const bucket = seg.layer === 0 ? layer0 : layer1;
      bucket.push(() => {
        bk.strokeStyle(pal.stem, strokeW);
        bk.strokePolyline(segPts);
      });
    });

    stem.hairs.forEach((hr) => {
      if (frac < hr.u) return;
      const p0 = sampleAtU(hr.u);
      const p1 = sampleAtU(Math.min(1, hr.u + 0.02));
      const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x) + hr.side * 2.5;
      const w0 = transformPoint(p0, ls);
      const hLen = 0.035 * ls.S * ls.witherScale;
      const w1 = { x: w0.x + Math.cos(ang) * hLen, y: w0.y + Math.sin(ang) * hLen };
      const bucket = hr.layer === 0 ? layer0 : layer1;
      bucket.push(() => {
        bk.strokeStyle(pal.stem, 0.012 * ls.S * ls.witherScale);
        bk.strokePolyline([w0, w1]);
      });
    });

    stem.leaves.forEach((lf) => {
      if (frac < lf.u) return;
      const reachTime = stem.delay + stem.drawDur * lf.u;
      const lfSec = isReducedMotion ? 10 : Math.max(0, (stemElapsedMs - reachTime) / 1000);
      const sp = isReducedMotion ? 1 : springScale(lfSec, 15, 7);
      const p0 = sampleAtU(lf.u);
      const p1 = sampleAtU(Math.min(1, lf.u + 0.03));
      const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x) + lf.angleOff + (ls.extraRot || 0);
      const w0 = transformPoint(p0, ls);
      const lfBoil = getBoil(lf.id, boilFrame, ls.S, boilOff);
      const bucket = lf.layer === 0 ? layer0 : layer1;
      bucket.push(() => {
        drawFeatheryLeaf(bk, w0.x, w0.y, ang, lf.len * ls.S * sp * ls.witherScale, lf.bend, pal, lfBoil);
      });
    });

    if (stem.tip && maxFrac >= 0.99) {
      const tipElapsed = isReducedMotion ? 10000 : stemElapsedMs - stem.tip.delay;
      if (tipElapsed > 0) {
        const tp = transformPoint({ x: stem.tip.x, y: stem.tip.y }, ls);
        const tBoil = getBoil(stem.tip.id, boilFrame, ls.S, boilOff);
        const bucket = stem.tip.layer === 0 ? layer0 : layer1;

        if (stem.tip.type === 'poppy') {
          const tip = stem.tip;
          const R = tip.R * ls.S * ls.witherScale;
          const rot = tip.rot + (ls.extraRot || 0);
          bucket.push(() => {
            drawFlowerBySpecies(
              tip.species,
              bk,
              tp.x,
              tp.y,
              R,
              rot,
              tip.phase1,
              tip.phase2,
              tip.variant,
              tipElapsed,
              { x: ls.faceX, y: ls.faceY },
              pal,
              tBoil,
              isReducedMotion
            );
          });
          tip._worldX = tp.x;
          tip._worldY = tp.y;
          tip._worldR = R;
          tip._openMs = tipElapsed;

          if (tip.twin && tipElapsed > tip.twin.delayOffset) {
            const tw = tip.twin;
            const twPt = transformPoint({ x: tw.x, y: tw.y }, ls);
            const twBoil = getBoil(tw.id, boilFrame, ls.S, boilOff);
            const twBucket = tw.layer === 0 ? layer0 : layer1;
            twBucket.push(() => {
              drawFlowerBySpecies(
                tip.species,
                bk,
                twPt.x,
                twPt.y,
                tw.R * ls.S * ls.witherScale,
                tw.rot + (ls.extraRot || 0),
                tw.phase1,
                tw.phase2,
                tw.variant,
                tipElapsed - tw.delayOffset,
                { x: ls.faceX, y: ls.faceY },
                pal,
                twBoil,
                isReducedMotion
              );
            });
          }
        } else if (stem.tip.type === 'pod') {
          const tip = stem.tip;
          const sp = isReducedMotion ? 1 : springScale(tipElapsed / 1000, 15, 7);
          const L = tip.len * ls.S * sp * ls.witherScale;
          bucket.push(() => {
            drawSeedPod(bk, tp.x, tp.y, tip.angle + (ls.extraRot || 0), L, pal, tBoil);
          });
        } else if (stem.tip.type === 'leaf') {
          const tip = stem.tip;
          const sp = isReducedMotion ? 1 : springScale(tipElapsed / 1000, 15, 7);
          const L = tip.len * ls.S * sp * ls.witherScale;
          bucket.push(() => {
            drawFeatheryLeaf(bk, tp.x, tp.y, tip.angle + (ls.extraRot || 0), L, tip.bend, pal, tBoil);
          });
        }
      }
    }

    if (stem.branch) {
      collectStem(stem.branch, ls, stemElapsedMs, 1);
    }
  }

  letterStates.forEach((ls) => {
    if (ls.letter.ch === ' ' || ls.letter.ch === '\n') return;
    const scaledElapsed = ls.elapsedMs * growthSpeed;
    const scaledCutElapsed = ls.cutElapsedMs >= 0 ? ls.cutElapsedMs * growthSpeed : -1;
    ls.letter.garden.stems.forEach((st) => collectStem(st, ls, scaledElapsed));
    if (ls.isLastInWord && ls.letter.garden.tendril) {
      collectStem(ls.letter.garden.tendril, ls, scaledElapsed, ls.tendrilMaxFrac);
    }
    if (ls.letter.garden.cutStems?.length > 0 && scaledCutElapsed >= 0) {
      ls.letter.garden.cutStems.forEach((st) => collectStem(st, ls, scaledCutElapsed));
    }
  });

  const pX = view3d ? view3d.yaw * Math.min(W, H) * 0.045 : 0;
  const pY = view3d ? view3d.pitch * Math.min(W, H) * 0.045 : 0;
  const withDepthPlane = (
    mul: number,
    shadowMul: number,
    drawFn: () => void
  ) => {
    if (!view3d || bk.isSvg || !bk.ctx) {
      drawFn();
      return;
    }
    const c = bk.ctx;
    c.save();
    c.translate(pX * mul, pY * mul);
    if (shadowMul > 0) {
      c.shadowColor = isLightBg(pal.bg) ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.48)';
      c.shadowBlur = Math.max(6, Math.min(W, H) * 0.014 * shadowMul);
      c.shadowOffsetX = -pX * 0.32 * shadowMul;
      c.shadowOffsetY = -pY * 0.32 * shadowMul + 4 * shadowMul;
    }
    drawFn();
    c.restore();
  };

  withDepthPlane(-0.15, 0.35, () => {
    layer0.forEach((fn) => fn());
  });

  withDepthPlane(0.35, 0.9, () => {
    letterStates.forEach((ls) => {
      if (!ls.showLetter || ls.letter.ch === ' ' || ls.letter.ch === '\n') return;
      const sz = ls.S * ls.witherScale;
      if (sz > 0.5) {
        bk.drawLetter(ls.letter.ch, ls.cx, ls.cy, sz, pal.type);
      }
    });
  });

  withDepthPlane(0.95, 1.15, () => {
    layer1.forEach((fn) => fn());
  });

  if (lightDisc) {
    bk.fillStyle(pal.flowerLine);
    bk.fillCircle(lightDisc.x, lightDisc.y, lightDisc.r);
  }

  withDepthPlane(0.95, 1.15, () => {
    extraPoppies.forEach((pp) => {
      const age = now - pp.bornAt;
      if (age < 0 || age > 60000) return;
      let scale = 1;
      let sinkY = 0;
      if (age > 57800) {
        const f = clamp((age - 57800) / 2200, 0, 1);
        scale = 1 - f;
        sinkY = f * 18;
      }
      const pBoil = getBoil(pp.id, boilFrame, S, boilOff);
      drawFlowerBySpecies(
        pp.species ?? 'poppy',
        bk,
        pp.x,
        pp.y + sinkY,
        pp.R * scale,
        pp.rot,
        pp.phase1,
        pp.phase2,
        pp.variant,
        isReducedMotion ? 10000 : age,
        { x: 0, y: 0 },
        pal,
        pBoil,
        isReducedMotion
      );
    });
  });

  withDepthPlane(1.45, 1.3, () => {
    extraButterflies.forEach((bf) => {
      drawPollinator(bk, bf.kind ?? 'butterfly', bf.x, bf.y, bf.s, bf.tilt, bf.open, pal);
    });
  });

  if (showCaret && caretH > 0.5) {
    bk.fillStyle(pal.type);
    bk.fillRect(caretPos.x - caretW * 0.5, caretPos.y - caretH * 0.5, caretW, caretH);
  }
}

import { useEffect, useRef } from "react";
import handsUrl from "../../assets/art/hands.jpg";

// The hero artwork (two reaching hands + PROJECT.EXE window) rebuilt as live
// pixel particles sampled from the source image:
//  · particles fly in from both sides and assemble on load
//  · the cursor pushes particles away, they spring back
//  · pointing between the fingertips makes the hands reach for each other and
//    fire a "handshake" spark
// Rendered into a low-res ImageData buffer (1 particle = 1 pixel) and scaled
// up with pixelated sampling, so ~20k particles stay cheap. Pauses when off
// screen; draws a still frame for prefers-reduced-motion.

const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54,
  22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29,
  53, 21,
].map((v) => (v + 0.5) / 64);

// landmarks in source-image pixels (1080×1080)
const GAP = { x: 556, y: 577 }; // between the two fingertips
const WIN = { x0: 400, x1: 731, y0: 419, y1: 662, bar: 446 }; // PROJECT.EXE frame

const toRgb = (str, fb) => {
  const m = /^#?([0-9a-f]{6})$/i.exec((str || "").trim());
  if (!m) return fb;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const pack = ([r, g, b], a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;

let srcCache = null; // decoded image shared across mounts

function loadSource() {
  if (srcCache) return Promise.resolve(srcCache);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      const { data } = ctx.getImageData(0, 0, c.width, c.height);
      const lum = new Uint8Array(c.width * c.height);
      for (let i = 0, j = 0; i < lum.length; i++, j += 4) lum[i] = (data[j] * 3 + data[j + 1] * 6 + data[j + 2]) / 10;
      // vertical extent of the artwork
      let minY = c.height;
      let maxY = 0;
      for (let y = 0; y < c.height; y++) {
        let n = 0;
        for (let x = 0; x < c.width; x++) if (lum[y * c.width + x] > 140) n++;
        if (n > 3) {
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
      srcCache = { w: c.width, h: c.height, lum, minY: Math.max(0, minY - 6), maxY: Math.min(c.height - 1, maxY + 6) };
      resolve(srcCache);
    };
    img.onerror = reject;
    img.src = handsUrl;
  });
}

export default function HandsField({ cell = 3, anchor = 0.6, className = "" }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const readoutRef = useRef(null);
  const shakeRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return undefined;
    const host = wrap.closest("section") || wrap.parentElement || wrap;
    const ctx = canvas.getContext("2d");
    const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const finePointer = !!window.matchMedia?.("(pointer: fine)").matches;

    let src = null;
    let W = 0;
    let H = 0;
    let img = null;
    let buf = null;
    let N = 0;
    let hx, hy, x, y, vx, vy, reachW, flags;
    let gap = { x: 0, y: 0 };
    let scale = 1;
    let OX = 0;
    let OY = 0;
    let raf = 0;
    let last = 0;
    let visible = true;
    let alive = true;
    let fg = pack([241, 240, 236]);
    let dim = pack([241, 240, 236], 150);
    let acc = pack([255, 107, 31]);
    let kS = 0;
    let shaken = false;
    const sparks = [];
    const ptr = { x: -9999, y: -9999, cssX: 0, cssY: 0, active: false };

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      const f = toRgb(cs.getPropertyValue("--fg"), [241, 240, 236]);
      fg = pack(f);
      dim = pack(f, 140);
      acc = pack(toRgb(cs.getPropertyValue("--accent"), [255, 107, 31]));
    };

    const build = (intro) => {
      const rect = canvas.getBoundingClientRect();
      W = Math.max(40, Math.floor(rect.width / cell));
      H = Math.max(40, Math.floor(rect.height / cell));
      canvas.width = W;
      canvas.height = H;
      img = ctx.createImageData(W, H);
      buf = new Uint32Array(img.data.buffer);

      const bandSrcH = src.maxY - src.minY;
      // fit width, but never let the band exceed ~70% of the height
      // narrow screens: "cover" — fill the height and centre on the fingertips
      const cover = rect.width < 768;
      scale = cover ? (H * 0.86) / bandSrcH : Math.min(W / src.w, (H * 0.88) / bandSrcH);
      const bandW = Math.floor(src.w * scale);
      const bandH = Math.floor(bandSrcH * scale);
      const ox = cover ? Math.floor(W / 2 - GAP.x * scale) : Math.floor((W - bandW) / 2);
      const gxFrom = Math.max(0, -ox);
      const gxTo = Math.min(bandW, W - ox);
      const oy = Math.floor(Math.min(H - bandH, Math.max(0, H * anchor - bandH / 2)));
      OX = ox;
      OY = oy;
      gap = { x: ox + GAP.x * scale, y: oy + (GAP.y - src.minY) * scale };

      // The PROJECT.EXE box is rebuilt as a crisp, immovable frame drawn
      // behind the hands; only white (hand) pixels on its edges stay dynamic.
      const L = WIN;
      const onLine = (sx, sy) =>
        sx >= L.x0 &&
        sx <= L.x1 &&
        sy >= L.y0 &&
        sy <= L.y1 &&
        (sx < L.x0 + 6 || sx > L.x1 - 6 || sy < L.y0 + 4 || (sy > L.bar - 5 && sy < L.bar + 1) || sy > L.y1 - 9);
      const inTitle = (sx, sy) => sx > L.x0 + 6 && sx < L.x1 - 6 && sy >= L.y0 + 4 && sy <= L.bar - 5;
      const nearEdge = (sx, sy) =>
        sx > L.x0 - 6 &&
        sx < L.x1 + 6 &&
        sy > L.y0 - 6 &&
        sy < L.y1 + 6 &&
        (sx < L.x0 + 10 || sx > L.x1 - 10 || sy < L.bar + 4 || sy > L.y1 - 13);

      const lumAt = (sx, sy) => src.lum[Math.max(0, Math.min(src.h - 1, sy)) * src.w + Math.max(0, Math.min(src.w - 1, sx))];
      const coveredAcross = (sx, sy) => {
        const vert = sx < L.x0 + 10 || sx > L.x1 - 10; // on a side edge → look left/right
        const D = 14;
        return vert
          ? lumAt(sx - D, sy) > 170 && lumAt(sx + D, sy) > 170
          : lumAt(sx, sy - D) > 170 && lumAt(sx, sy + D) > 170;
      };

      const framePts = [];
      const handPts = [];
      for (let gy = 0; gy < bandH; gy++) {
        const sy = src.minY + (gy + 0.5) / scale;
        for (let gx = gxFrom; gx < gxTo; gx++) {
          const sx = (gx + 0.5) / scale;
          if (onLine(sx, sy)) framePts.push(ox + gx, oy + gy, 1);
          const x0 = Math.floor(sx);
          const y0 = Math.floor(sy);
          const i0 = y0 * src.w + x0;
          // 2×2 average keeps the halftone texture without aliasing
          const l = (src.lum[i0] + src.lum[i0 + 1] + src.lum[i0 + src.w] + src.lum[i0 + src.w + 1]) / 1020;
          if (l < 0.1) continue;
          if (inTitle(sx, sy)) {
            if (l > 0.3) framePts.push(ox + gx, oy + gy, 1); // title text + controls, solid
            continue;
          }
          // frame pixels are replaced by the synthetic frame above; a pixel on
          // the frame band only counts as hand if the hand also covers the
          // area either side of the line
          if (nearEdge(sx, sy) && !coveredAcross(x0, y0)) continue;
          if (l <= BAYER[((gy & 7) << 3) + (gx & 7)] * 0.9 + 0.04) continue;
          handPts.push(ox + gx, oy + gy, 0);
        }
      }
      // frame first so the hands render on top of it
      const pts = framePts.concat(handPts);
      N = pts.length / 3;
      hx = new Float32Array(N);
      hy = new Float32Array(N);
      x = new Float32Array(N);
      y = new Float32Array(N);
      vx = new Float32Array(N);
      vy = new Float32Array(N);
      reachW = new Float32Array(N);
      flags = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const px = pts[i * 3];
        const py = pts[i * 3 + 1];
        hx[i] = px;
        hy[i] = py;
        flags[i] = pts[i * 3 + 2];
        const side = px < gap.x ? -1 : 1;
        // fingertips move most, shoulders stay anchored at the edges
        reachW[i] = flags[i] ? 0 : Math.max(0, 1 - Math.abs(px - gap.x) / (W * 0.55)) * -side;
        if (intro && !reduced && !flags[i]) {
          x[i] = px + side * W * (0.45 + Math.random() * 0.5);
          y[i] = py + (Math.random() - 0.5) * H * 0.5;
        } else {
          x[i] = px;
          y[i] = py;
        }
        vx[i] = 0;
        vy[i] = 0;
      }
    };

    const render = () => {
      buf.fill(0);
      const hot = ptr.active;
      const RR = 900;
      for (let i = 0; i < N; i++) {
        const ix = (x[i] + 0.5) | 0;
        const iy = (y[i] + 0.5) | 0;
        if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
        if (flags[i]) {
          buf[iy * W + ix] = dim;
          continue;
        }
        let c = fg;
        if (hot && (i & 15) === 0) {
          const dx = x[i] - ptr.x;
          const dy = y[i] - ptr.y;
          if (dx * dx + dy * dy < RR) c = acc;
        }
        buf[iy * W + ix] = c;
      }
      for (const s of sparks) {
        const ix = s.x | 0;
        const iy = s.y | 0;
        if (ix >= 0 && iy >= 0 && ix < W && iy < H) buf[iy * W + ix] = acc;
      }
      ctx.putImageData(img, 0, 0);
    };

    const step = (t) => {
      // how close the pointer is to the fingertip gap → reach amount
      let kT = 0;
      if (ptr.active) {
        const dx = ptr.x - gap.x;
        const dy = ptr.y - gap.y;
        const R = W * 0.11;
        kT = Math.exp(-(dx * dx + dy * dy) / (R * R));
      }
      kS += (kT - kS) * 0.07;
      const reach = kS * 30 * scale;
      const breathe = 0.7;
      const RR = 26 * 26;
      const px = ptr.x;
      const py = ptr.y;
      for (let i = 0; i < N; i++) {
        if (flags[i]) continue; // PROJECT.EXE frame is immovable
        const tx = hx[i] + reachW[i] * reach;
        const ty = hy[i] + Math.sin(t * 1.3 + hx[i] * 0.045) * breathe;
        let ax = (tx - x[i]) * 0.055;
        let ay = (ty - y[i]) * 0.055;
        const dx = x[i] - px;
        const dy = y[i] - py;
        const d2 = dx * dx + dy * dy;
        if (d2 < RR && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const f = (1 - d / 26) * 2.4 * (1 - kS * 0.85);
          ax += (dx / d) * f;
          ay += (dy / d) * f;
        }
        vx[i] = (vx[i] + ax) * 0.84;
        vy[i] = (vy[i] + ay) * 0.84;
        x[i] += vx[i];
        y[i] += vy[i];
      }

      // handshake: sparks + overlay
      if (kS > 0.72) {
        for (let k = 0; k < 3; k++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 0.6 + Math.random() * 1.8;
          sparks.push({ x: gap.x, y: gap.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 22 + Math.random() * 20 });
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.95;
        s.vy *= 0.95;
        if (--s.life <= 0) sparks.splice(i, 1);
      }
      if (sparks.length > 160) sparks.splice(0, sparks.length - 160);

      const on = kS > 0.72;
      if (on !== shaken && shakeRef.current) {
        shaken = on;
        shakeRef.current.dataset.on = on ? "1" : "0";
      }
    };

    const loop = (ms) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden || !N) return;
      if (ms - last < 1000 / 50) return;
      last = ms;
      step(ms / 1000);
      render();
    };

    const placeOverlay = () => {
      if (shakeRef.current) {
        shakeRef.current.style.left = `${gap.x * cell}px`;
        shakeRef.current.style.top = `${gap.y * cell}px`;
      }
    };

    // pointer → grid coords, parallax vars on the host, crosshair readout
    let pr = 0;
    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      ptr.cssX = e.clientX - r.left;
      ptr.cssY = e.clientY - r.top;
      ptr.x = ptr.cssX / cell;
      ptr.y = ptr.cssY / cell;
      ptr.active = true;
      if (pr) return;
      pr = requestAnimationFrame(() => {
        pr = 0;
        const hr = host.getBoundingClientRect();
        host.style.setProperty("--px", (((e.clientX - hr.left) / hr.width) * 2 - 1).toFixed(3));
        host.style.setProperty("--py", (((e.clientY - hr.top) / hr.height) * 2 - 1).toFixed(3));
        const ro = readoutRef.current;
        if (ro && finePointer) {
          ro.style.opacity = "1";
          ro.style.transform = `translate(${ptr.cssX + 16}px, ${ptr.cssY + 16}px)`;
          const sx = Math.round((ptr.x - OX) / scale);
          const sy = Math.round(src.minY + (ptr.y - OY) / scale);
          ro.textContent = `X:${String(Math.max(0, sx)).padStart(4, "0")} Y:${String(Math.max(0, sy)).padStart(4, "0")}`;
        }
      });
    };
    // touch: a tap acts like hovering there for a moment
    let tapTimer = 0;
    const onDown = (e) => {
      onMove(e);
      if (e.pointerType !== "mouse") {
        clearTimeout(tapTimer);
        tapTimer = setTimeout(onLeave, 1600);
      }
    };
    const onLeave = () => {
      ptr.active = false;
      ptr.x = ptr.y = -9999;
      host.style.setProperty("--px", "0");
      host.style.setProperty("--py", "0");
      if (readoutRef.current) readoutRef.current.style.opacity = "0";
    };

    const onTheme = () =>
      requestAnimationFrame(() => {
        readColors();
        if (reduced && N) render();
      });

    let ro = null;
    let io = null;

    loadSource()
      .then((s) => {
        if (!alive) return;
        src = s;
        readColors();
        build(true);
        placeOverlay();
        if (reduced) {
          render();
        } else {
          host.addEventListener("pointermove", onMove);
          host.addEventListener("pointerleave", onLeave);
          host.addEventListener("pointerdown", onDown);
          raf = requestAnimationFrame(loop);
        }
        ro = new ResizeObserver(() => {
          const r = canvas.getBoundingClientRect();
          if (Math.floor(r.width / cell) === W && Math.floor(r.height / cell) === H) return;
          build(false);
          placeOverlay();
          if (reduced) render();
        });
        ro.observe(canvas);
        io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
        io.observe(canvas);
      })
      .catch(() => {
        /* artwork failed to load — the hero still works without it */
      });

    window.addEventListener("themechange", onTheme);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(pr);
      ro?.disconnect();
      io?.disconnect();
      window.removeEventListener("themechange", onTheme);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("pointerdown", onDown);
      clearTimeout(tapTimer);
    };
  }, [cell, anchor]);

  return (
    <div ref={wrapRef} className={`relative h-full w-full ${className}`}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Pixel artwork of two hands reaching toward each other around a PROJECT.EXE window"
        className="pixelated block h-full w-full"
      />
      {/* fingertip handshake label */}
      <div
        ref={shakeRef}
        data-on="0"
        aria-hidden="true"
        className="pointer-events-none absolute -translate-x-1/2 -translate-y-14 whitespace-nowrap border border-accent bg-bg/90 px-2 py-1 font-mono text-[10.5px] uppercase tracking-[0.18em] text-accent-text opacity-0 transition-all duration-300 data-[on=1]:-translate-y-[4.5rem] data-[on=1]:opacity-100"
      >
        &gt; handshake: 200 OK
      </div>
      {/* crosshair coordinate readout (mouse only) */}
      <div
        ref={readoutRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 font-mono text-[10px] tracking-[0.14em] text-muted opacity-0 transition-opacity duration-200"
      />
    </div>
  );
}

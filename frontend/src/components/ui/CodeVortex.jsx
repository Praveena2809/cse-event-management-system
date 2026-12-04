import { useEffect, useRef } from "react";

// "Event horizon": streams of source code spiralling into a glowing singularity.
// Each stream is one line of code laid along a spiral path of a funnel that
// opens toward the right; glyphs flow inward, shrink, warm to the accent colour
// and vanish behind the hole. Canvas 2D, ~30fps, pauses off screen, still
// frame for prefers-reduced-motion. The screen is always dark (a CRT inset).

const CODE = [
  "const event = await Event.findById(id);",
  "if (!user.verified) throw new AuthError();",
  "registrations.push({ user, event, ts });",
  "SELECT * FROM events WHERE status='live';",
  "router.post('/api/auth/login', login);",
  "for (let i = 0; i < seats; i++) assign(i);",
  "jwt.sign({ id, role }, SECRET, { exp });",
  "qr.scan().then(markAttendance);",
  "certificate.render(template, participant);",
  "while (alive) { learn(); build(); ship(); }",
  "git commit -m 'hello, world'",
  "export default function App() { ... }",
  "0x7f3a 0x00ff 0xdead 0xbeef 0xcafe",
  "socket.emit('announcement', payload);",
  "leaderboard.sort((a, b) => b.pts - a.pts);",
  "fn main() { println!(\"cse//events\"); }",
  "def handshake(a, b): return a ^ b",
  "#include <stdio.h> int main(void)",
];

const STREAMS = 40;
const PER = 58;

export default function CodeVortex({ className = "" }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return undefined;
    const ctx = canvas.getContext("2d");
    const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let W = 0;
    let H = 0;
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let visible = true;
    let acc = [255, 107, 31];
    const tilt = { x: 0, y: 0, tx: 0, ty: 0 };

    // static star field
    let stars = [];
    // one glyph per slot: stream s, slot k
    const glyphs = [];
    for (let s = 0; s < STREAMS; s++) {
      const line = CODE[s % CODE.length];
      const off = Math.floor(Math.random() * line.length);
      for (let k = 0; k < PER; k++) {
        glyphs.push({ s, k, ch: line[(off + k) % line.length] });
      }
    }

    const readAccent = () => {
      const v = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
      const m = /^#?([0-9a-f]{6})$/i.exec(v);
      if (m) {
        const n = parseInt(m[1], 16);
        acc = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      }
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width;
      H = r.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      stars = Array.from({ length: Math.round((W * H) / 2600) }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        a: 0.15 + Math.random() * 0.5,
        s: Math.random() < 0.08 ? 1.6 : 1,
      }));
    };

    // funnel geometry: u in (0,1], 1 = far outer wall, 0 = event horizon
    const geo = () => {
      const R = Math.min(W, H) * 0.1; // horizon radius
      return {
        cx: W * 0.3 + tilt.x * 8,
        cy: H * 0.64 + tilt.y * 8,
        R,
        Rmax: Math.max(W, H) * 0.78,
      };
    };

    const project = (g, u, th) => {
      const r = g.R * 1.08 + g.Rmax * Math.pow(u, 1.7);
      // ellipse squashed vertically, cone opening to the right
      const x = g.cx + Math.cos(th) * r * 0.62 + Math.pow(u, 1.25) * W * 0.95;
      const y = g.cy + Math.sin(th) * r * 0.9 * (1 - u * 0.25) - Math.pow(u, 1.25) * H * 0.14 + tilt.y * u * 18;
      return [x, y, r];
    };

    const drawHole = (g, t) => {
      const { cx, cy, R } = g;
      const [ar, ag, ab] = acc;
      // outer glow
      let grad = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 3.2);
      grad.addColorStop(0, `rgba(${ar},${ag},${ab},0.45)`);
      grad.addColorStop(0.35, `rgba(${ar},${ag},${ab},0.12)`);
      grad.addColorStop(1, `rgba(${ar},${ag},${ab},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 3.2, 0, Math.PI * 2);
      ctx.fill();

      // accretion disc: tilted ellipse rings
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.38);
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 3; i++) {
        const k = 1.25 + i * 0.18;
        ctx.strokeStyle = `rgba(${ar},${Math.min(255, ag + 60 + i * 20)},${ab + 20},${0.42 - i * 0.12})`;
        ctx.lineWidth = 1.8 - i * 0.45;
        ctx.beginPath();
        ctx.ellipse(0, 0, R * k * 1.55, R * k * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // shimmering hot spot travelling around the disc
      const a = t * 0.9;
      ctx.fillStyle = "rgba(255,236,200,0.85)";
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * R * 1.55 * 1.3, Math.sin(a) * R * 0.34 * 1.3, 2.2, 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // shadow
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();

      // photon ring (lensed light hugging the shadow)
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.shadowColor = `rgb(${ar},${ag},${ab})`;
      ctx.shadowBlur = 18;
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(255,${Math.min(255, ag + 110)},${Math.min(255, ab + 90)},0.95)`;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.04, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},0.6)`;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.16, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.restore();

      // front half of the disc passes in front of the shadow
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.38);
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `rgba(255,${Math.min(255, ag + 100)},${ab + 40},0.9)`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 1.2 * 1.55, R * 1.2 * 0.34, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    };

    const frame = (t) => {
      tilt.x += (tilt.tx - tilt.x) * 0.06;
      tilt.y += (tilt.ty - tilt.y) * 0.06;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#060606";
      ctx.fillRect(0, 0, W, H);

      for (const s of stars) {
        ctx.fillStyle = `rgba(241,240,236,${s.a})`;
        ctx.fillRect(s.x, s.y, s.s, s.s);
      }

      const g = geo();
      const [ar, ag, ab] = acc;
      const flow = reduced ? 0 : t * 0.045;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "600 20px 'JetBrains Mono', ui-monospace, monospace";

      const back = [];
      const front = [];
      for (const gl of glyphs) {
        let v = (gl.k + 0.5) / PER - flow - (gl.s % 3) * 0.006;
        v -= Math.floor(v);
        const u = Math.pow(v, 0.7);
        if (u < 0.015) continue;
        const swirl = Math.pow(1 - u, 2.4) * 3.4;
        const th = (gl.s / STREAMS) * Math.PI * 2 + swirl + (reduced ? 0 : t * 0.05);
        const [x, y] = project(g, u, th);
        if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
        const hx = x - g.cx;
        const hy = y - g.cy;
        if (hx * hx + hy * hy < g.R * g.R * 1.1) continue; // swallowed by the shadow
        const item = { x, y, u, ch: gl.ch };
        (Math.sin(th) < 0 ? back : front).push(item);
      }

      const drawGlyphs = (list) => {
        for (const it of list) {
          const { u } = it;
          const size = 0.24 + u * 0.5; // scale of a 20px glyph
          const fade = Math.min(1, (1 - u) * 6) * Math.min(1, (u - 0.015) * 14);
          // warm toward the horizon
          const w = Math.max(0, 1 - u * 2.4);
          const r = Math.round(236 + (ar - 236) * w * 0.2 + 19 * w);
          const gg = Math.round(232 + (Math.min(255, ag + 70) - 232) * w);
          const b = Math.round(220 + (ab - 220) * w);
          ctx.globalAlpha = fade * (0.35 + 0.6 * (1 - u));
          ctx.fillStyle = `rgb(${r},${gg},${b})`;
          ctx.setTransform(dpr * size, 0, 0, dpr * size, it.x * dpr, it.y * dpr);
          ctx.fillText(it.ch, 0, 0);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = 1;
      };

      drawGlyphs(back);
      drawHole(g, t);
      ctx.globalCompositeOperation = "source-over";
      drawGlyphs(front);

      // vignette keeps the frame edges calm
      const v = ctx.createRadialGradient(W * 0.45, H * 0.5, Math.min(W, H) * 0.35, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
      v.addColorStop(0, "rgba(6,6,6,0)");
      v.addColorStop(1, "rgba(6,6,6,0.85)");
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, W, H);
    };

    const loop = (ms) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden) return;
      if (ms - last < 1000 / 30) return;
      last = ms;
      frame(ms / 1000);
    };

    const onMove = (e) => {
      const r = wrap.getBoundingClientRect();
      tilt.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      tilt.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
    };
    const onLeave = () => {
      tilt.tx = 0;
      tilt.ty = 0;
    };
    const onTheme = () => requestAnimationFrame(() => {
      readAccent();
      if (reduced) frame(0);
    });

    readAccent();
    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (reduced) frame(0);
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    window.addEventListener("themechange", onTheme);

    // wait for the mono font so glyphs don't swap mid-animation
    let alive = true;
    const start = () => {
      if (!alive) return;
      if (reduced) frame(0);
      else {
        wrap.addEventListener("pointermove", onMove);
        wrap.addEventListener("pointerleave", onLeave);
        raf = requestAnimationFrame(loop);
      }
    };
    (document.fonts?.ready || Promise.resolve()).then(start, start);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("themechange", onTheme);
      wrap.removeEventListener("pointermove", onMove);
      wrap.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div ref={wrapRef} className={`overflow-hidden ${className || "relative h-full w-full"}`}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Lines of source code spiralling into a glowing black hole"
        className="absolute inset-0 block h-full w-full"
      />
    </div>
  );
}

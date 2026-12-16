// Living dot-matrix background: a slow breathing wave, and dots that wake up around the cursor.
import { getLook } from './look.js';

export function startBg(canvas) {
  const ctx = canvas.getContext('2d');
  const touch = matchMedia('(hover: none)').matches;
  const G = touch ? 30 : 26;
  const FRAME = touch ? 50 : 33; // ~20 fps on phones to save battery
  let w = 0, h = 0, mx = -1e4, my = -1e4, tx = -1e4, ty = -1e4, last = 0, colors = {}, enabled = true, boost = 0;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  const readColors = () => {
    const cs = getComputedStyle(document.documentElement);
    colors = { dot: cs.getPropertyValue('--dot').trim(), accent: cs.getPropertyValue('--accent').trim() || '#D71921' };
    if (colors.accent.startsWith('var')) colors.accent = cs.getPropertyValue('--fg').trim();
    enabled = getLook().bg;
    canvas.style.opacity = enabled ? 1 : 0;
  };
  const size = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  addEventListener('resize', size);
  addEventListener('pointerup', () => { if (touch) setTimeout(() => { tx = ty = -1e4; }, 600); });
  addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; if (mx < -1e3) { mx = tx; my = ty; } });
  document.addEventListener('pointerleave', () => { tx = ty = -1e4; });
  document.addEventListener('look', readColors);
  // A little pulse when something is saved.
  document.addEventListener('dot:pulse', () => { boost = 1; });

  function frame(t) {
    requestAnimationFrame(frame);
    if (!enabled || document.hidden || t - last < FRAME) return;
    last = t;
    mx += (tx - mx) * 0.14; my += (ty - my) * 0.14;
    boost *= 0.95;
    const time = reduce.matches ? 0 : t / 1000;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.55;
    for (let y = G / 2; y < h; y += G) {
      for (let x = G / 2; x < w; x += G) {
        const dx = x - mx, dy = y - my;
        const near = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 170);
        const wave = (Math.sin(x * 0.011 + time * 0.55) + Math.sin(y * 0.016 - time * 0.42) + 2) / 4; // 0..1
        let ring = 0;
        if (boost > 0.02) {
          const rd = Math.hypot(x - cx, y - cy), front = (1 - boost) * Math.max(w, h);
          ring = Math.max(0, 1 - Math.abs(rd - front) / 60) * boost;
        }
        const k = Math.max(near, ring);
        ctx.globalAlpha = 0.35 + wave * 0.5 + k * 0.6;
        ctx.fillStyle = k > 0.3 ? colors.accent : colors.dot;
        ctx.beginPath();
        ctx.arc(x, y, 0.85 + wave * 0.35 + k * 1.7, 0, 6.2832);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  size(); readColors(); requestAnimationFrame(frame);
}

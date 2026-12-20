/* Paysage pixel-art procédural (ciel, nuages, collines, arbres). Partagé par le site et le launcher. */
function PixelLandscape(canvas, opts = {}) {
  const B = opts.block || 8, seed0 = opts.seed || 1337, night = !!opts.night;
  const ctx = canvas.getContext("2d");
  let W, H, cols, rows, world, clouds, t = 0, raf;
  const rnd = s => { s = Math.sin(s * 12.9898 + seed0 * 78.233) * 43758.5453; return s - Math.floor(s); };
  const noise = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return rnd(i) * (1 - u) + rnd(i + 1) * u; };
  const C = {grass: ["#5d9c38", "#6aae41", "#4f8a2e"], dirt: ["#79553a", "#6c4a30", "#866043"], stone: ["#7d7d7d", "#6a6a6a", "#868686"],
    log: ["#6b4f2a", "#5a4223"], leaf: ["#3f7d23", "#4a8f2a", "#356b1d"], water: ["#3b62c4", "#4570d4"], sand: ["#dbcf8e", "#d1c47f"]};
  function build() {
    W = canvas.width = canvas.clientWidth; H = canvas.height = canvas.clientHeight;
    cols = Math.ceil(W / B) + 1; rows = Math.ceil(H / B) + 1; world = [];
    const base = rows * 0.62, sea = Math.floor(rows * 0.74);
    for (let x = 0; x < cols; x++) {
      const h = Math.floor(base - noise(x / 22) * rows * 0.28 - noise(x / 7 + 50) * rows * 0.07);
      const col = [];
      for (let y = 0; y < rows; y++) {
        let c = null;
        if (y >= h) { const d = y - h; const pal = h >= sea - 1 ? (d < 3 ? C.sand : C.stone) : d === 0 ? C.grass : d < 4 ? C.dirt : C.stone;
          c = pal[Math.floor(rnd(x * 977 + y * 131) * pal.length)]; }
        else if (y >= sea) c = C.water[(x + y) % 2];
        col.push(c);
      }
      world.push({h, col});
    }
    for (let x = 3; x < cols - 3; x += 1) {           // arbres
      const g = world[x];
      if (g.h < sea - 1 && rnd(x * 31.7) > 0.88 && world[x - 1].h === g.h) {
        const th = 4 + Math.floor(rnd(x) * 3);
        for (let i = 1; i <= th; i++) if (g.h - i >= 0) g.col[g.h - i] = C.log[i % 2];
        for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 1; dy++) {
          const xx = x + dx, yy = g.h - th + dy; if (Math.abs(dx) === 2 && (dy === -2 || dy === 1)) continue;
          if (world[xx] && yy >= 0 && !world[xx].col[yy]) world[xx].col[yy] = C.leaf[Math.floor(rnd(xx * 7 + yy) * 3)];
        }
        x += 5;
      }
    }
    clouds = Array.from({length: Math.ceil(cols / 18)}, (_, i) => ({x: rnd(i * 3.3) * cols, y: 2 + rnd(i * 7.1) * rows * 0.22,
      w: 6 + Math.floor(rnd(i * 5.5) * 10), s: 0.02 + rnd(i) * 0.03}));
  }
  function draw() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (night) { g.addColorStop(0, "#0b1030"); g.addColorStop(1, "#2a2f5a"); } else { g.addColorStop(0, "#6aa7ff"); g.addColorStop(1, "#bfe0ff"); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (night) { ctx.fillStyle = "#fff"; for (let i = 0; i < 60; i++) if ((Math.floor(t / 30) + i) % 7) ctx.fillRect(Math.floor(rnd(i) * cols) * B, Math.floor(rnd(i + 99) * rows * 0.4) * B, B / 4, B / 4); }
    ctx.fillStyle = night ? "#e8e8f0" : "#fff3a0"; const sx = Math.floor(cols * 0.78) * B, sy = Math.floor(rows * 0.12) * B; ctx.fillRect(sx, sy, B * 5, B * 5);
    ctx.fillStyle = night ? "#cfcfe0" : "#ffe45c"; ctx.fillRect(sx + B, sy + B, B * 3, B * 3);
    ctx.fillStyle = night ? "rgba(200,200,230,.35)" : "rgba(255,255,255,.92)";
    for (const c of clouds) { c.x -= c.s; if (c.x + c.w < 0) c.x = cols + 2; const cx = Math.floor(c.x) * B, cy = Math.floor(c.y) * B;
      ctx.fillRect(cx, cy, c.w * B, B * 2); ctx.fillRect(cx + B * 2, cy - B, (c.w - 4) * B, B); }
    for (let x = 0; x < cols; x++) { const col = world[x].col;
      for (let y = 0; y < rows; y++) if (col[y]) { ctx.fillStyle = col[y]; ctx.fillRect(x * B, y * B, B, B); } }
    t++; raf = requestAnimationFrame(draw);
  }
  build(); draw();
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(build, 150); });
  return {stop: () => cancelAnimationFrame(raf)};
}

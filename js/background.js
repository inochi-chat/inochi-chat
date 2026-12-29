// =========================
// 白い風景背景（動く）
// 切り抜きが目立たない明るい空＋花びら＋雲
// =========================

export function initBackground() {
  if (document.getElementById("bgCanvas")) return;

  const canvas = document.createElement("canvas");
  canvas.id = "bgCanvas";
  canvas.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;" +
    "pointer-events:none;z-index:0;";
  document.body.prepend(canvas);

  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let petals = [];
  let clouds = [];
  let sparkles = [];

  let lastWidth = 0;
  let lastHeight = 0;
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(innerWidth * dpr);
    const height = Math.round(innerHeight * dpr);
    // 同じ大きさのresize（キーボード開閉等）で作り直さない
    if (width === lastWidth && height === lastHeight) return;
    lastWidth = width;
    lastHeight = height;
    canvas.width = width;
    canvas.height = height;

    petals = Array.from({ length: 26 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: (Math.random() * 7 + 4) * dpr,
      speed: (Math.random() * 0.35 + 0.15) * dpr,
      sway: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI,
      color: ["255,170,200", "255,205,170", "255,240,200", "255,255,255"]
        [Math.floor(Math.random() * 4)]
    }));

    clouds = Array.from({ length: 6 }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: canvas.height * (0.06 + i * 0.09),
      w: (Math.random() * 180 + 140) * dpr,
      speed: (Math.random() * 0.08 + 0.03) * dpr
    }));

    sparkles = Array.from({ length: 40 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: (Math.random() * 1.6 + 0.6) * dpr,
      phase: Math.random() * Math.PI * 2
    }));
  }
  resize();
  addEventListener("resize", resize);

  const pointer = { x: 0, y: 0 };
  const shift = { x: 0, y: 0 };
  addEventListener("pointermove", event => {
    pointer.x = event.clientX / innerWidth - 0.5;
    pointer.y = event.clientY / innerHeight - 0.5;
  }, { passive: true });

  function drawCloud(x, y, w) {
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,.75)";
    for (const [dx, dy, r] of [
      [0, 0, 0.32], [0.28, -0.08, 0.4],
      [0.58, 0, 0.34], [0.3, 0.1, 0.42]
    ]) {
      ctx.beginPath();
      ctx.ellipse(x + dx * w, y + dy * w, r * w, r * w * 0.55,
        0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  let lastDrawAt = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    // カスタム背景で隠れている間は描かない
    if (canvas.style.display === "none") return;
    // 動きを減らす設定では静止画で十分（毎フレーム描き直さない）
    if (reduced && now - lastDrawAt < 1000) return;
    lastDrawAt = now;
    const t = now / 1000;
    const W = canvas.width, H = canvas.height;
    shift.x += (pointer.x - shift.x) * 0.03;
    shift.y += (pointer.y - shift.y) * 0.03;

    // 白い空のグラデーション
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#ffffff");
    sky.addColorStop(0.45, "#fff5f8");
    sky.addColorStop(0.75, "#eef9ff");
    sky.addColorStop(1, "#ffeef5");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // 柔らかい光
    const glow = ctx.createRadialGradient(
      W * 0.78, H * 0.16, 0, W * 0.78, H * 0.16, W * 0.75
    );
    glow.addColorStop(0, "rgba(255,190,220,.45)");
    glow.addColorStop(1, "rgba(255,190,220,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // 遠くの丘（うっすら）
    ctx.fillStyle = "rgba(190,225,215,.35)";
    ctx.beginPath();
    ctx.moveTo(0, H * 0.86);
    for (let x = 0; x <= W; x += W / 24) {
      ctx.lineTo(x, H * 0.86
        - Math.sin(x / W * Math.PI * 2 + 0.6) * H * 0.025);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();

    ctx.fillStyle = "rgba(255,205,225,.4)";
    ctx.beginPath();
    ctx.moveTo(0, H * 0.93);
    for (let x = 0; x <= W; x += W / 24) {
      ctx.lineTo(x, H * 0.93
        - Math.sin(x / W * Math.PI * 2 + 2.2) * H * 0.02);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();

    // 雲（ゆっくり流れる）
    for (const cloud of clouds) {
      if (!reduced) {
        cloud.x += cloud.speed;
        if (cloud.x - cloud.w > W) cloud.x = -cloud.w;
      }
      drawCloud(
        cloud.x - shift.x * 14,
        cloud.y - shift.y * 8,
        cloud.w
      );
    }

    // きらめき
    for (const s of sparkles) {
      const a = reduced ? 0.5
        : 0.3 + 0.35 * Math.sin(t * 1.8 + s.phase);
      ctx.beginPath();
      ctx.arc(s.x - shift.x * 20, s.y - shift.y * 12, s.r,
        0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,170,210,${a})`;
      ctx.fill();
    }

    // 花びら（舞い落ちる）
    for (const petal of petals) {
      if (!reduced) {
        petal.y += petal.speed;
        petal.sway += 0.012;
        petal.rot += 0.008;
        if (petal.y > H + 20) {
          petal.y = -20;
          petal.x = Math.random() * W;
        }
      }
      const x = petal.x + Math.sin(petal.sway) * 26 - shift.x * 26;
      ctx.save();
      ctx.translate(x, petal.y - shift.y * 14);
      ctx.rotate(petal.rot);
      ctx.fillStyle = `rgba(${petal.color},.75)`;
      ctx.beginPath();
      ctx.ellipse(0, 0, petal.r, petal.r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  requestAnimationFrame(frame);
}

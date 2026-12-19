// =========================
// 背景の星と奥行き
// ゆっくり漂う星＋時間帯で色味が変わる
// =========================

export function initBackground() {
  if (document.getElementById("bgCanvas")) return;

  const canvas = document.createElement("canvas");
  canvas.id = "bgCanvas";
  canvas.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;" +
    "pointer-events:none;z-index:0;";
  document.body.prepend(canvas);

  const ctx = canvas.getContext("2d");
  const reduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  const hour = new Date().getHours();
  const tint =
    hour >= 5 && hour < 10 ? "255, 190, 160" :
    hour >= 10 && hour < 16 ? "150, 200, 255" :
    hour >= 16 && hour < 19 ? "255, 150, 190" :
    "165, 150, 255";

  let stars = [];
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    const count = Math.round(innerWidth * innerHeight / 9000);
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: (Math.random() * 1.4 + 0.4) * dpr,
      speed: (Math.random() * 0.12 + 0.03) * dpr,
      phase: Math.random() * Math.PI * 2,
      depth: Math.random() * 0.7 + 0.3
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

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const t = now / 1000;
    shift.x += (pointer.x - shift.x) * 0.03;
    shift.y += (pointer.y - shift.y) * 0.03;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const star of stars) {
      if (!reduced) {
        star.y -= star.speed;
        if (star.y < -4) {
          star.y = canvas.height + 4;
          star.x = Math.random() * canvas.width;
        }
      }
      const twinkle = reduced
        ? 0.7
        : 0.45 + 0.4 * Math.sin(t * 1.6 + star.phase);
      ctx.beginPath();
      ctx.arc(
        star.x - shift.x * 18 * star.depth,
        star.y - shift.y * 12 * star.depth,
        star.r,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = `rgba(${tint}, ${twinkle})`;
      ctx.fill();
    }
  }
  requestAnimationFrame(frame);
}

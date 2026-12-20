// =========================
// 高画質パーツ再生（エス／花火）
// 元イラストそのまま＋範囲マスクでパーツ分け
// 呼吸・まばたき・視線・口パク・髪/耳の揺れ
// =========================

const CHARACTERS = {
  es: {
    src: "es_hq.png?v=1032",
    viewW: 1229, viewH: 2048,
    centerX: 616, neckY: 520, feetY: 1980,
    displayScale: 1.22, displayX: 0.04, bottomY: 1420,
    skin: "#f3ddd8",
    head: { x: 288, y: 16, w: 896, h: 608 },
    hair: { x: 272, y: 32, w: 832, h: 520 },
    ears: [],
    eyes: [
      { x: 480, y: 328, w: 120, h: 62 },
      { x: 688, y: 328, w: 120, h: 62 }
    ],
    mouth: { x: 640, y: 456, w: 96, h: 64 },
    motion: { earTwitch: false, tilt: 0.5, wander: 0.6 }
  },
  maru: {
    src: "hanabi_hq.jpg?v=1032",
    viewW: 1546, viewH: 2554,
    centerX: 784, neckY: 1330, feetY: 2450,
    displayScale: 1.28, displayX: 0.03, bottomY: 1780,
    skin: "#f7e3dc",
    head: { x: 336, y: 0, w: 1260, h: 1260 },
    hair: { x: 420, y: 112, w: 1190, h: 980 },
    ears: [
      { x: 322, y: 0, w: 462, h: 504 },
      { x: 1064, y: 126, w: 482, h: 476 }
    ],
    eyes: [
      { x: 588, y: 966, w: 190, h: 110 },
      { x: 1008, y: 966, w: 190, h: 110 }
    ],
    mouth: { x: 777, y: 1225, w: 84, h: 52 },
    motion: { earTwitch: true, tilt: 1, wander: 1 }
  }
};

const characterName =
  new URLSearchParams(location.search).get("char")
  || localStorage.getItem("inochiCharacter")
  || "es";
const CFG = CHARACTERS[characterName] || CHARACTERS.es;

window.setCharacter = name => {
  if (!CHARACTERS[name]) return;
  localStorage.setItem("inochiCharacter", name);
  location.reload();
};

export async function initPartsPlayer() {
  const img = document.getElementById("characterImage");
  if (!img || document.getElementById("partsCanvas")) return;

  const loaded = new Image();
  loaded.src = CFG.src;
  try {
    await loaded.decode();
  } catch (error) {
    // 読み込めないときは通常の画像表示に切り替える
    img.src = CFG.src;
    img.style.opacity = "1";
    console.warn("キャラ画像を読み込めませんでした:", error);
    return;
  }

  // 花火の絵は背景込みの四角い画像なので、
  // 四辺をぼかして白い風景背景に溶け込ませる
  let base = loaded;
  if (characterName === "maru") {
    const feathered = document.createElement("canvas");
    feathered.width = CFG.viewW;
    feathered.height = CFG.viewH;
    const fctx = feathered.getContext("2d");
    fctx.drawImage(loaded, 0, 0, CFG.viewW, CFG.viewH);
    fctx.globalCompositeOperation = "destination-in";

    const side = fctx.createLinearGradient(0, 0, CFG.viewW, 0);
    side.addColorStop(0, "rgba(0,0,0,0)");
    side.addColorStop(0.10, "rgba(0,0,0,1)");
    side.addColorStop(0.90, "rgba(0,0,0,1)");
    side.addColorStop(1, "rgba(0,0,0,0)");
    fctx.fillStyle = side;
    fctx.fillRect(0, 0, CFG.viewW, CFG.viewH);

    const vertical = fctx.createLinearGradient(0, 0, 0, CFG.viewH);
    vertical.addColorStop(0, "rgba(0,0,0,0)");
    vertical.addColorStop(0.05, "rgba(0,0,0,1)");
    vertical.addColorStop(0.88, "rgba(0,0,0,1)");
    vertical.addColorStop(1, "rgba(0,0,0,0)");
    fctx.fillStyle = vertical;
    fctx.fillRect(0, 0, CFG.viewW, CFG.viewH);

    base = feathered;
  }

  const canvas = document.createElement("canvas");
  canvas.id = "partsCanvas";
  canvas.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;" +
    "pointer-events:none;z-index:1;";
  img.parentElement.appendChild(canvas);
  img.style.opacity = "0";
  document.body.classList.add("parts-active");

  // キャラ切替ボタン（会話ボタンの下）
  const otherName = characterName === "maru" ? "es" : "maru";
  const otherLabel =
    localStorage.getItem(`inochiCharacterName_${otherName}`)
    || (otherName === "maru" ? "花火" : "エス");
  const switchButton = document.createElement("button");
  switchButton.type = "button";
  switchButton.textContent = `${otherLabel}に切替`;
  switchButton.style.cssText =
    "position:fixed;right:12px;top:120px;z-index:40;" +
    "padding:8px 12px;border-radius:999px;" +
    "border:1px solid rgba(255,95,210,.55);" +
    "background:rgba(18,12,48,.78);color:#fff;" +
    "font-size:13px;backdrop-filter:blur(10px);" +
    "box-shadow:0 0 12px rgba(255,95,210,.25);min-height:40px;";
  switchButton.addEventListener("click", () => {
    window.setCharacter(otherName);
  });
  document.body.appendChild(switchButton);

  function placeSwitchButton() {
    const historyButton = document.getElementById("historyOpen");
    if (!historyButton) return;
    const rect = historyButton.getBoundingClientRect();
    if (rect.width === 0) return;
    switchButton.style.left =
      `${Math.max(8, rect.right - switchButton.offsetWidth)}px`;
    switchButton.style.top = `${rect.bottom + 8}px`;
    switchButton.style.right = "auto";
  }
  placeSwitchButton();
  requestAnimationFrame(placeSwitchButton);
  addEventListener("resize", placeSwitchButton);

  const charLabel =
    localStorage.getItem(`inochiCharacterName_${characterName}`)
    || (characterName === "maru" ? "花火" : "エス");
  const inputElement = document.getElementById("input");
  if (inputElement) inputElement.placeholder = `${charLabel}に話しかけてね…`;
  const thinkingElement = document.getElementById("thinking");
  if (thinkingElement) thinkingElement.textContent = `${charLabel}が考えています…`;
  img.alt = charLabel;

  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const pointer = { x: 0, y: 0 };
  const gaze = { x: 0, y: 0 };
  let lastPointerAt = 0;
  addEventListener("pointermove", event => {
    pointer.x = (event.clientX / innerWidth - 0.5) * 2;
    pointer.y = (event.clientY / innerHeight - 0.5) * 2;
    lastPointerAt = performance.now();
  }, { passive: true });

  const wander = { x: 0, y: 0, nextAt: 0 };
  const tilt = { angle: 0, target: 0, nextAt: 0 };
  const earTwitch = { side: -1, until: 0, nextAt: 0 };
  const hair = { angle: 0, velocity: 0 };

  let bounce = 0, bounceVelocity = 0;
  img.parentElement.addEventListener("pointerdown", () => {
    bounceVelocity = -3.2;
  });

  let blinkStart = -1;
  let nextBlink = performance.now() + 1800;
  let blinkQueued = false;

  let speaking = false;
  window.setEsSpeaking = value => { speaking = !!value; };
  let state = "idle";
  let mouthOpen = 0, mouthAmount = 0, lean = 0;
  window.setEsState = value => {
    state = ["idle", "thinking", "speaking"].includes(value) ? value : "idle";
  };

  let keyboardLift = 0, keyboardTarget = 0;
  if (window.visualViewport) {
    const updateLift = () => {
      const vv = window.visualViewport;
      keyboardTarget = Math.max(0, Math.min(260,
        innerHeight - vv.height - vv.offsetTop));
    };
    visualViewport.addEventListener("resize", updateLift);
    visualViewport.addEventListener("scroll", updateLift);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 3);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
  }
  resize();
  addEventListener("resize", resize);

  // 範囲を楕円マスクで切り取って描く
  function drawRegion(region, dx, dy, angle, pivotX, pivotY, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.ellipse(
      region.x + region.w / 2 + dx,
      region.y + region.h / 2 + dy,
      region.w / 2, region.h / 2,
      0, 0, Math.PI * 2
    );
    ctx.clip();
    ctx.translate(pivotX + dx, pivotY + dy);
    ctx.rotate(angle);
    ctx.translate(-pivotX, -pivotY);
    ctx.drawImage(base, 0, 0, CFG.viewW, CFG.viewH);
    ctx.restore();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const vrmMode = img.style.display === "none";
    canvas.style.display = vrmMode ? "none" : "";
    if (vrmMode || document.hidden) return;

    const t = now / 1000;
    const breathPhase = (t % 4.4) / 4.4;
    const breath = reduced ? 0 :
      breathPhase < 0.38
        ? Math.sin(breathPhase / 0.38 * Math.PI / 2)
        : Math.cos((breathPhase - 0.38) / 0.62 * Math.PI / 2);
    const sway = reduced ? 0 :
      Math.sin(t * 0.42) * 0.004 + Math.sin(t * 0.17 + 1.3) * 0.003;

    if (!reduced && now >= wander.nextAt) {
      wander.x = (Math.random() - 0.5) * 0.9 * CFG.motion.wander;
      wander.y = (Math.random() - 0.5) * 0.5 * CFG.motion.wander;
      wander.nextAt = now + 2200 + Math.random() * 2600;
    }
    if (!reduced && now >= tilt.nextAt) {
      tilt.target = (Math.random() - 0.5) * 0.04 * CFG.motion.tilt;
      tilt.nextAt = now + 5000 + Math.random() * 6000;
    }
    tilt.angle += (tilt.target - tilt.angle) * 0.02;
    if (CFG.motion.earTwitch && !reduced && now >= earTwitch.nextAt) {
      earTwitch.side = Math.random() < 0.5 ? 0 : 1;
      earTwitch.until = now + 260;
      earTwitch.nextAt = now + 3500 + Math.random() * 6000;
    }

    const pointerActive = now - lastPointerAt < 5000;
    const gazeTargetX = state === "thinking" ? -0.65
      : pointerActive ? pointer.x : wander.x;
    const gazeTargetY = state === "thinking" ? -0.55
      : pointerActive ? pointer.y : wander.y;
    gaze.x += (gazeTargetX - gaze.x) * 0.09;
    gaze.y += (gazeTargetY - gaze.y) * 0.09;

    lean += ((state === "speaking" ? 1 : 0) - lean) * 0.05;
    keyboardLift += (keyboardTarget - keyboardLift) * 0.12;
    bounceVelocity += (-bounce * 0.18 - bounceVelocity * 0.12);
    bounce += bounceVelocity;

    const headAngle = sway * 1.6 + gaze.x * 0.014 + tilt.angle
      + (state === "thinking" ? 0.03 : 0)
      + (state === "speaking" && !reduced ? Math.sin(t * 2.2) * 0.007 : 0);
    hair.velocity += ((headAngle * 1.7 - hair.angle) * 0.045
      - hair.velocity * 0.10);
    hair.angle += hair.velocity;

    let blink = 0;
    if (!reduced && blinkStart < 0 && now >= nextBlink) blinkStart = now;
    if (blinkStart >= 0) {
      const p = (now - blinkStart) / 220;
      if (p >= 1) {
        blinkStart = -1;
        if (!blinkQueued && Math.random() < 0.18) {
          blinkQueued = true;
          nextBlink = now + 240;
        } else {
          blinkQueued = false;
          nextBlink = now + 2400 + Math.random() * 2800;
        }
      } else {
        blink = Math.sin(p * Math.PI);
      }
    }

    const scale = Math.min(canvas.width / CFG.viewW,
      canvas.height / CFG.viewH) * CFG.displayScale * (1 + lean * 0.02);
    const offsetX = (canvas.width - CFG.viewW * scale) / 2
      + canvas.width * CFG.displayX;
    const offsetY = canvas.height - CFG.bottomY * scale
      - keyboardLift * (canvas.height / innerHeight);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    ctx.translate(CFG.centerX, CFG.feetY + bounce);
    ctx.rotate(sway);
    ctx.translate(-CFG.centerX, -CFG.feetY);

    // 体（呼吸で少し上下）
    ctx.save();
    ctx.translate(0, breath * 3);
    ctx.drawImage(base, 0, 0, CFG.viewW, CFG.viewH);
    ctx.restore();

    const headDx = gaze.x * 5;
    const headDy = breath * 4.5;

    // 耳（花火だけぴくぴく）
    CFG.ears.forEach((ear, index) => {
      let angle = headAngle;
      if (index === earTwitch.side && now < earTwitch.until) {
        angle += Math.sin((earTwitch.until - now) / 260 * Math.PI) * 0.05;
      }
      drawRegion(ear, headDx, headDy, angle, CFG.centerX, CFG.neckY);
    });

    // 頭
    drawRegion(CFG.head, headDx, headDy, headAngle,
      CFG.centerX, CFG.neckY);
    // 前髪（遅れて揺れる）
    drawRegion(CFG.hair, headDx, headDy, headAngle + hair.angle,
      CFG.centerX, CFG.neckY, 0.96);

    // 目：視線方向へ少しずらす
    for (const eye of CFG.eyes) {
      const region = {
        x: eye.x - eye.w / 2, y: eye.y - eye.h / 2,
        w: eye.w, h: eye.h
      };
      drawRegion(region,
        headDx + gaze.x * 4, headDy + gaze.y * 2.5,
        headAngle, CFG.centerX, CFG.neckY);
    }

    // まばたき：肌色パッチ＋まつ毛ライン
    if (blink > 0.02) {
      for (const eye of CFG.eyes) {
        ctx.save();
        ctx.globalAlpha = blink;
        ctx.translate(CFG.centerX + headDx, CFG.neckY + headDy);
        ctx.rotate(headAngle);
        ctx.translate(-CFG.centerX, -CFG.neckY);
        const eyeGrad = ctx.createRadialGradient(
          eye.x, eye.y, eye.h * 0.2,
          eye.x, eye.y, eye.w * 0.62
        );
        eyeGrad.addColorStop(0, CFG.skin);
        eyeGrad.addColorStop(0.75, CFG.skin);
        eyeGrad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = eyeGrad;
        ctx.beginPath();
        ctx.ellipse(eye.x, eye.y, eye.w * 0.62, eye.h * 0.72,
          0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(70,40,45,.85)";
        ctx.lineWidth = Math.max(3, eye.h * 0.07);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(eye.x - eye.w * 0.42, eye.y);
        ctx.quadraticCurveTo(eye.x, eye.y + eye.h * 0.22,
          eye.x + eye.w * 0.42, eye.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 口：普段は閉じ口、話すときだけ元の口
    const mouthTarget = (speaking || state === "speaking") ? 1 : 0;
    mouthAmount += (mouthTarget - mouthAmount) * 0.3;
    const openTarget = mouthTarget && !reduced
      ? 0.5 + 0.5 * Math.sin(t * 10) : 0;
    mouthOpen += (openTarget - mouthOpen) * 0.35;
    const m = CFG.mouth;
    if (mouthAmount < 0.98) {
      ctx.save();
      ctx.globalAlpha = 1 - mouthAmount;
      ctx.translate(CFG.centerX + headDx, CFG.neckY + headDy);
      ctx.rotate(headAngle);
      ctx.translate(-CFG.centerX, -CFG.neckY);
      const mouthGrad = ctx.createRadialGradient(
        m.x, m.y, m.h * 0.25,
        m.x, m.y, m.w * 0.78
      );
      mouthGrad.addColorStop(0, CFG.skin);
      mouthGrad.addColorStop(0.72, CFG.skin);
      mouthGrad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = mouthGrad;
      ctx.beginPath();
      ctx.ellipse(m.x, m.y, m.w * 0.78, m.h * 0.85,
        0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(196,112,122,.95)";
      ctx.lineWidth = Math.max(3, m.h * 0.07);
      ctx.lineCap = "round";
      ctx.beginPath();
      if (characterName === "maru") {
        ctx.moveTo(m.x - m.w * 0.34, m.y - m.h * 0.08);
        ctx.quadraticCurveTo(m.x, m.y + m.h * 0.22,
          m.x + m.w * 0.34, m.y - m.h * 0.08);
      } else {
        ctx.moveTo(m.x - m.w * 0.36, m.y);
        ctx.lineTo(m.x + m.w * 0.36, m.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  requestAnimationFrame(frame);
}

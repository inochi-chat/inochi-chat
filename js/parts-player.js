// =========================
// パーツ再生（Canvas）エス／マル共通
// PSDパーツを1枚にまとめた画像を読み込み、
// 呼吸・髪の揺れ・まばたき・視線追従で滑らかに動かす
// キャラ切替: 画面左下のボタン / URLに ?char=maru
// 読み込みに失敗したら今までの立ち絵表示のままになる
// =========================

const ATLAS_SCALE = 2; // 画像は2倍解像度で用意してある

const CHARACTERS = {
  es: {
    atlas: "es_parts_2x.png?v=1019",
    viewW: 344, viewH: 768,
    centerX: 179, neckY: 125, feetY: 753, headTopY: 20,
    displayScale: 1.45, displayX: 0.05, bottomY: 440,
    closedMouth: [400, 0],
    // エス: 落ち着いた動き（耳は動かさない）
    motion: { earTwitch: false, earSway: 0, tilt: 0.5, wander: 0.6, tail: false },
    parts: [{"name": "back hair", "x": 112, "y": 0, "w": 121, "h": 155, "ax": 1082, "ay": 0}, {"name": "footwear", "x": 61, "y": 598, "w": 217, "h": 155, "ax": 1328, "ay": 0}, {"name": "legwear", "x": 94, "y": 331, "w": 162, "h": 277, "ax": 530, "ay": 0}, {"name": "handwear-r", "x": 20, "y": 127, "w": 110, "h": 277, "ax": 858, "ay": 0}, {"name": "neck", "x": 158, "y": 77, "w": 40, "h": 50, "ax": 138, "ay": 596}, {"name": "handwear-l", "x": 221, "y": 129, "w": 103, "h": 289, "ax": 320, "ay": 0}, {"name": "topwear", "x": 96, "y": 106, "w": 158, "h": 296, "ax": 0, "ay": 0}, {"name": "neckwear", "x": 150, "y": 113, "w": 61, "h": 50, "ax": 222, "ay": 596}, {"name": "ears-r", "x": 128, "y": 66, "w": 22, "h": 26, "ax": 380, "ay": 596}, {"name": "ears-l", "x": 193, "y": 48, "w": 14, "h": 28, "ax": 348, "ay": 596}, {"name": "face", "x": 131, "y": 36, "w": 67, "h": 70, "ax": 0, "ay": 596}, {"name": "eyelash-r", "x": 139, "y": 66, "w": 21, "h": 12, "ax": 504, "ay": 596}, {"name": "mouth", "x": 163, "y": 84, "w": 19, "h": 12, "ax": 550, "ay": 596}, {"name": "nose", "x": 164, "y": 72, "w": 11, "h": 13, "ax": 428, "ay": 596}, {"name": "eyebrow-r", "x": 137, "y": 62, "w": 21, "h": 4, "ax": 768, "ay": 596}, {"name": "eyelash-l", "x": 171, "y": 55, "w": 23, "h": 13, "ax": 454, "ay": 596}, {"name": "eyebrow-l", "x": 168, "y": 51, "w": 22, "h": 11, "ax": 592, "ay": 596}, {"name": "eyewhite-r", "x": 142, "y": 68, "w": 17, "h": 9, "ax": 682, "ay": 596}, {"name": "eyewhite-l", "x": 173, "y": 57, "w": 19, "h": 11, "ax": 640, "ay": 596}, {"name": "irides-r", "x": 147, "y": 68, "w": 10, "h": 8, "ax": 744, "ay": 596}, {"name": "irides-l", "x": 177, "y": 58, "w": 10, "h": 9, "ax": 720, "ay": 596}, {"name": "front hair", "x": 113, "y": 2, "w": 96, "h": 144, "ax": 1766, "ay": 0}]
  },
  maru: {
    atlas: "maru_parts_2x.png?v=1019",
    viewW: 410, viewH: 768,
    centerX: 195, neckY: 165, feetY: 754, headTopY: 30,
    displayScale: 1.35, displayX: 0.075, bottomY: 450,
    closedMouth: [264, 0],
    // 花火: 猫らしく耳・尻尾が動く
    motion: { earTwitch: true, earSway: 0.012, tilt: 1, wander: 1, tail: true },
    parts: [{"name": "tail", "x": 180, "y": 209, "w": 218, "h": 280, "ax": 268, "ay": 0}, {"name": "back hair", "x": 108, "y": 13, "w": 175, "h": 173, "ax": 270, "ay": 606}, {"name": "legwear", "x": 128, "y": 370, "w": 132, "h": 301, "ax": 0, "ay": 0}, {"name": "footwear", "x": 127, "y": 657, "w": 139, "h": 97, "ax": 1422, "ay": 606}, {"name": "handwear-r", "x": 14, "y": 178, "w": 150, "h": 269, "ax": 1660, "ay": 0}, {"name": "neck", "x": 181, "y": 114, "w": 28, "h": 53, "ax": 1952, "ay": 606}, {"name": "handwear-l", "x": 231, "y": 177, "w": 143, "h": 270, "ax": 1370, "ay": 0}, {"name": "bottomwear", "x": 30, "y": 286, "w": 329, "h": 276, "ax": 708, "ay": 0}, {"name": "topwear", "x": 131, "y": 159, "w": 133, "h": 184, "ax": 0, "ay": 606}, {"name": "eyebrow-l", "x": 207, "y": 94, "w": 22, "h": 4, "ax": 410, "ay": 978}, {"name": "eyebrow-r", "x": 162, "y": 92, "w": 22, "h": 5, "ax": 362, "ay": 978}, {"name": "face", "x": 151, "y": 50, "w": 90, "h": 103, "ax": 1238, "ay": 606}, {"name": "nose", "x": 194, "y": 123, "w": 5, "h": 6, "ax": 348, "ay": 978}, {"name": "mouth", "x": 187, "y": 130, "w": 20, "h": 15, "ax": 304, "ay": 978}, {"name": "eyewhite-r", "x": 163, "y": 105, "w": 23, "h": 17, "ax": 180, "ay": 978}, {"name": "eyewhite-l", "x": 208, "y": 105, "w": 23, "h": 18, "ax": 130, "ay": 978}, {"name": "irides-r", "x": 167, "y": 106, "w": 17, "h": 16, "ax": 230, "ay": 978}, {"name": "irides-l", "x": 210, "y": 106, "w": 16, "h": 16, "ax": 268, "ay": 978}, {"name": "eyelash-l", "x": 205, "y": 102, "w": 31, "h": 22, "ax": 0, "ay": 978}, {"name": "eyelash-r", "x": 157, "y": 102, "w": 30, "h": 22, "ax": 66, "ay": 978}, {"name": "ears-l", "x": 211, "y": 14, "w": 60, "h": 56, "ax": 1828, "ay": 606}, {"name": "ears-r", "x": 122, "y": 14, "w": 60, "h": 57, "ax": 1704, "ay": 606}, {"name": "front hair", "x": 126, "y": 30, "w": 136, "h": 142, "ax": 624, "ay": 606}, {"name": "headwear", "x": 111, "y": 49, "w": 167, "h": 110, "ax": 900, "ay": 606}]
  }
};

const characterName =
  new URLSearchParams(location.search).get("char")
  || localStorage.getItem("inochiCharacter")
  || "es";
const CFG = CHARACTERS[characterName] || CHARACTERS.es;
const PARTS = CFG.parts;
const VIEW_W = CFG.viewW;
const VIEW_H = CFG.viewH;
const DISPLAY_SCALE = CFG.displayScale;
const DISPLAY_X = CFG.displayX;
const DISPLAY_BOTTOM_Y = CFG.bottomY;

// キャラ切替（保存して再読み込み）
window.setCharacter = name => {
  if (!CHARACTERS[name]) return;
  localStorage.setItem("inochiCharacter", name);
  location.reload();
};

const HEAD_PARTS = new Set([
  "face", "nose", "mouth",
  "eyebrow-r", "eyebrow-l",
  "eyelash-r", "eyelash-l",
  "eyewhite-r", "eyewhite-l",
  "irides-r", "irides-l",
  "ears-r", "ears-l", "headwear"
]);
const EYE_PARTS = new Set([
  "eyelash-r", "eyelash-l",
  "eyewhite-r", "eyewhite-l",
  "irides-r", "irides-l"
]);
const TORSO_PARTS = new Set([
  "topwear", "neckwear", "neck"
]);

export async function initPartsPlayer() {
  const img = document.getElementById("characterImage");
  if (!img || document.getElementById("partsCanvas")) return;

  const atlas = new Image();
  atlas.src = CFG.atlas;
  await atlas.decode(); // 失敗したら例外 → 立ち絵のまま

  const canvas = document.createElement("canvas");
  canvas.id = "partsCanvas";
  canvas.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;" +
    "pointer-events:none;z-index:1;";
  img.parentElement.appendChild(canvas);
  img.style.opacity = "0"; // 立ち絵は隠してパーツ描画に切り替え
  document.body.classList.add("parts-active");

  // キャラ切替ボタン
  const switchButton = document.createElement("button");
  switchButton.type = "button";
  const otherName = characterName === "maru" ? "es" : "maru";
  const otherLabel =
    localStorage.getItem(`inochiCharacterName_${otherName}`)
    || (otherName === "maru" ? "花火" : "エス");
  switchButton.textContent = `${otherLabel}に切替`;
  switchButton.style.cssText =
    "position:fixed;right:12px;top:120px;z-index:40;" +
    "padding:8px 12px;border-radius:999px;" +
    "border:1px solid rgba(210,213,255,.35);" +
    "background:rgba(15,19,42,.75);color:#fff;" +
    "font-size:13px;backdrop-filter:blur(10px);";
  switchButton.addEventListener("click", () => {
    window.setCharacter(characterName === "maru" ? "es" : "maru");
  });
  document.body.appendChild(switchButton);

  // 「会話」ボタンの真下に配置する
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
  window.addEventListener("resize", placeSwitchButton);

  // キャラ名に合わせて入力欄などの表示を変える
  const charLabel =
    localStorage.getItem(`inochiCharacterName_${characterName}`)
    || (characterName === "maru" ? "花火" : "エス");
  const inputElement = document.getElementById("input");
  if (inputElement) {
    inputElement.placeholder = `${charLabel}に話しかけてね…`;
  }
  const thinkingElement = document.getElementById("thinking");
  if (thinkingElement) {
    thinkingElement.textContent = `${charLabel}が考えています…`;
  }
  img.alt = charLabel;

  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const reduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  // 視線・傾きの目標と現在値（lerpで滑らかに追従）
  const pointer = { x: 0, y: 0 };
  const gaze = { x: 0, y: 0 };
  let lastPointerAt = 0;
  window.addEventListener("pointermove", event => {
    pointer.x = (event.clientX / window.innerWidth - 0.5) * 2;
    pointer.y = (event.clientY / window.innerHeight - 0.5) * 2;
    lastPointerAt = performance.now();
  }, { passive: true });

  // 待っている間の視線さまよい・首かしげ
  const wander = { x: 0, y: 0, nextAt: 0 };
  const tilt = { angle: 0, target: 0, nextAt: 0 };
  // 耳のぴくぴく（ランダム）
  const earTwitch = { side: "", until: 0, nextAt: 0 };

  // タップで小さく跳ねる
  let bounce = 0;
  let bounceVelocity = 0;
  img.parentElement.addEventListener("pointerdown", () => {
    bounceVelocity = -2.4;
  });

  // 髪のばね（頭の動きに遅れて揺れる）
  const hair = { angle: 0, velocity: 0 };
  const backHair = { angle: 0, velocity: 0 };

  // まばたき（閉じる→開くを滑らかに）
  let blinkStart = -1;
  let nextBlink = performance.now() + 1800;
  let blinkQueued = false;

  // 口パク用：音声再生側から window.setEsSpeaking(true/false)
  let speaking = false;
  window.setEsSpeaking = value => { speaking = !!value; };

  // 状態：idle / thinking / speaking
  let state = "idle";
  let mouthOpen = 0; // 口の開き具合（滑らかに変化）
  let mouthAmount = 0; // 閉じ口→開き口の切り替え具合
  let lean = 0; // 話し中の前のめり量
  window.setEsState = value => {
    state = ["idle", "thinking", "speaking"].includes(value)
      ? value
      : "idle";
  };

  // キーボード表示時にキャラを少し上へ
  let keyboardLift = 0;
  let keyboardTarget = 0;
  if (window.visualViewport) {
    const updateLift = () => {
      const vv = window.visualViewport;
      keyboardTarget = Math.max(
        0,
        Math.min(260, window.innerHeight - vv.height - vv.offsetTop)
      );
    };
    window.visualViewport.addEventListener("resize", updateLift);
    window.visualViewport.addEventListener("scroll", updateLift);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
  }
  resize();
  window.addEventListener("resize", resize);

  function drawPart(part, dx, dy, angle, pivotX, pivotY, scaleY = 1, alpha = 1, srcAx = null, srcAy = null) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(pivotX + dx, pivotY + dy);
    ctx.rotate(angle);
    ctx.scale(1, scaleY);
    ctx.translate(-pivotX, -pivotY);
    ctx.drawImage(
      atlas,
      (srcAx ?? part.ax), (srcAy ?? part.ay), part.w * ATLAS_SCALE, part.h * ATLAS_SCALE,
      part.x, part.y, part.w, part.h
    );
    ctx.restore();
  }

  function frame(now) {
    requestAnimationFrame(frame);

    // VRM表示中は隠す
    const vrmMode = img.style.display === "none";
    canvas.style.display = vrmMode ? "none" : "";
    if (vrmMode || document.hidden) return;

    const t = now / 1000;
    // 呼吸：吸うのは短く、吐くのは長く（自然なリズム）
    const breathPhase = (t % 4.4) / 4.4;
    const breath = reduced ? 0 :
      breathPhase < 0.38
        ? Math.sin(breathPhase / 0.38 * Math.PI / 2)
        : Math.cos((breathPhase - 0.38) / 0.62 * Math.PI / 2);
    // 体重移動のようなゆっくりした揺れ（2つの周期の合成）
    const sway = reduced ? 0 :
      Math.sin(t * 0.42) * 0.005 + Math.sin(t * 0.17 + 1.3) * 0.004;

    // 視線：考え中は斜め上、待機中はときどきさまよう
    if (!reduced && now >= wander.nextAt) {
      wander.x = (Math.random() - 0.5) * 0.9 * CFG.motion.wander;
      wander.y = (Math.random() - 0.5) * 0.5 * CFG.motion.wander;
      wander.nextAt = now + 2200 + Math.random() * 2600;
    }
    if (!reduced && now >= tilt.nextAt) {
      tilt.target = (Math.random() - 0.5) * 0.045 * CFG.motion.tilt;
      tilt.nextAt = now + 5000 + Math.random() * 6000;
    }
    tilt.angle += (tilt.target - tilt.angle) * 0.02;
    if (CFG.motion.earTwitch && !reduced && now >= earTwitch.nextAt) {
      earTwitch.side = Math.random() < 0.5 ? "ears-r" : "ears-l";
      earTwitch.until = now + 260;
      earTwitch.nextAt = now + 3500 + Math.random() * 6000;
    }
    const pointerActive = now - lastPointerAt < 5000;
    const gazeTargetX = state === "thinking" ? -0.65
      : pointerActive ? pointer.x : wander.x;
    const gazeTargetY = state === "thinking" ? -0.55
      : pointerActive ? pointer.y : wander.y;
    // 視線は少し速く、頭は遅れてついていく
    gaze.x += (gazeTargetX - gaze.x) * 0.09;
    gaze.y += (gazeTargetY - gaze.y) * 0.09;

    // 話し中は少し前のめり、キーボード分だけ上へ
    lean += ((state === "speaking" ? 1 : 0) - lean) * 0.05;
    keyboardLift += (keyboardTarget - keyboardLift) * 0.12;

    // 跳ねのばね
    bounceVelocity += (-bounce * 0.18 - bounceVelocity * 0.12);
    bounce += bounceVelocity;

    // 頭の角度と髪の遅れ
    const headAngle = sway * 1.6 + gaze.x * 0.016 + tilt.angle
      + (state === "thinking" ? 0.035 : 0)
      + (state === "speaking" && !reduced
        ? Math.sin(t * 2.2) * 0.008
        : 0);
    hair.velocity += ((headAngle * 1.8 - hair.angle) * 0.045
      - hair.velocity * 0.10);
    hair.angle += hair.velocity;
    backHair.velocity += ((headAngle * 2.4 - backHair.angle) * 0.03
      - backHair.velocity * 0.08);
    backHair.angle += backHair.velocity;

    // まばたきの進行 0=開 1=閉
    let blink = 0;
    if (!reduced && blinkStart < 0 && now >= nextBlink) {
      blinkStart = now;
    }
    if (blinkStart >= 0) {
      const p = (now - blinkStart) / 220; // 220msで閉じて開く
      if (p >= 1) {
        blinkStart = -1;
        if (!blinkQueued && Math.random() < 0.18) {
          blinkQueued = true;
          nextBlink = now + 240; // 二重まばたき
        } else {
          blinkQueued = false;
          nextBlink = now + 2400 + Math.random() * 2800;
        }
      } else {
        blink = Math.sin(p * Math.PI); // 滑らかに閉じて開く
      }
    }
    const eyeScaleY = 1 - blink * 0.92;

    // 描画範囲（下寄せで立ち絵と同じ見え方に）
    const scale =
      Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H)
      * DISPLAY_SCALE
      * (1 + lean * 0.025);
    const offsetX =
      (canvas.width - VIEW_W * scale) / 2
      + canvas.width * DISPLAY_X;
    const offsetY =
      canvas.height - DISPLAY_BOTTOM_Y * scale
      - keyboardLift * (canvas.height / window.innerHeight);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    // 全体の揺れ（足元を軸に）＋跳ね
    ctx.translate(CFG.centerX, CFG.feetY + bounce);
    ctx.rotate(sway);
    ctx.translate(-CFG.centerX, -CFG.feetY);

    // まつ毛は白目・虹彩の上に描く（見えなくならないように）
    const drawOrder = [
      ...PARTS.filter(part => !part.name.startsWith("eyelash")),
    ];
    const lashIndex = drawOrder.findIndex(
      part => part.name === "front hair"
    );
    drawOrder.splice(
      lashIndex < 0 ? drawOrder.length : lashIndex,
      0,
      ...PARTS.filter(part => part.name.startsWith("eyelash"))
    );

    for (const part of drawOrder) {
      const name = part.name;
      let dx = 0;
      let dy = breath * 0.7;
      let angle = 0;
      let pivotX = part.x + part.w / 2;
      let pivotY = part.y;
      let scaleY = 1;

      if (TORSO_PARTS.has(name)) {
        dy = breath * 1.5; // 呼吸で上半身が上下
      }
      if (name === "handwear-r" || name === "handwear-l") {
        dy = breath * 1.2;
        angle = Math.sin(t * 0.9 + (name.endsWith("-r") ? 0 : 1.4)) * 0.012;
        pivotY = part.y + 10; // 肩を軸に袖が揺れる
      }
      if (name === "back hair") {
        angle = backHair.angle;
        pivotX = CFG.centerX; pivotY = CFG.headTopY;
        dy = breath * 0.9;
      }
      if (HEAD_PARTS.has(name)) {
        angle = headAngle;
        pivotX = CFG.centerX; pivotY = CFG.neckY; // 首を軸に頭が傾く
        dy = breath * 1.1;
        dx = gaze.x * 1.2;
      }
      if (name === "front hair") {
        angle = headAngle + hair.angle;
        pivotX = CFG.centerX; pivotY = CFG.neckY;
        dy = breath * 1.1;
        dx = gaze.x * 1.2;
      }
      if (name === "neck") {
        // 首は頭の動きに半分ついていく（境目の線が出にくい）
        angle = headAngle * 0.55;
        pivotX = CFG.centerX;
        pivotY = CFG.neckY;
        dy = breath * 1.05;
        dx = gaze.x * 0.7;
      }
      if (name === "tail" && CFG.motion.tail) {
        angle = Math.sin(t * 1.1) * 0.03 + Math.sin(t * 2.3 + 0.8) * 0.012;
        pivotX = part.x + 12;
        pivotY = part.y + 50;
        dy = breath * 0.8;
      }
      if (name === "bottomwear") {
        dy = breath * 0.8;
      }
      if (name.startsWith("ears-") && CFG.motion.earSway > 0) {
        angle += Math.sin(t * 1.4 + (name.endsWith("-r") ? 0 : 2)) * CFG.motion.earSway;
        if (name === earTwitch.side && now < earTwitch.until) {
          angle += Math.sin((earTwitch.until - now) / 260 * Math.PI) * 0.06;
        }
      }
      if (name.startsWith("eyebrow")) {
        // 話し中は少し上がり、考え中は少し寄る
        dy += state === "speaking" ? -0.8
          : state === "thinking" ? 0.5 : 0;
      }
      if (name.startsWith("irides")) {
        dx += gaze.x * 2.2; // 虹彩だけ視線方向へ
        dy += gaze.y * 1.2;
      }
      if (EYE_PARTS.has(name)) {
        scaleY = eyeScaleY;
        pivotY = part.y + part.h / 2; // 目の中心で潰れる
        angle = headAngle;
        pivotX = CFG.centerX;
      }
      if (name === "mouth") {
        // 上唇を固定して下側だけ少し開く（片側だけ上がらない）
        const target =
          (speaking || state === "speaking") && !reduced
            ? 0.5 + 0.5 * Math.sin(t * 10)
            : 0;
        mouthOpen += (target - mouthOpen) * 0.35;
        const amountTarget =
          (speaking || state === "speaking") ? 1 : 0;
        mouthAmount += (amountTarget - mouthAmount) * 0.18;
        scaleY = 1 + mouthOpen * 0.32;
        pivotY = part.y + 2;
      }

      if (name === "mouth") {
        // 普段は閉じ口、話すときだけ開き口へクロスフェード
        drawPart(part, dx, dy, angle, pivotX, part.y + part.h / 2,
          1, 1 - mouthAmount, CFG.closedMouth[0], CFG.closedMouth[1]);
        if (mouthAmount > 0.01) {
          drawPart(part, dx, dy, angle, pivotX, pivotY,
            scaleY, mouthAmount);
        }
      } else {
        drawPart(part, dx, dy, angle, pivotX, pivotY, scaleY);
      }
    }

    ctx.restore();
  }

  requestAnimationFrame(frame);
}

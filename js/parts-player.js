// =========================
// エス パーツ再生（Canvas）
// PSDパーツを1枚にまとめた es_parts.png を読み込み、
// 呼吸・髪の揺れ・まばたき・視線追従で滑らかに動かす
// 読み込みに失敗したら今までの立ち絵表示のままになる
// =========================

const ATLAS_SRC = "es_parts_2x.png?v=2335";
const ATLAS_SCALE = 2; // 画像は2倍解像度で用意してある
const VIEW_W = 344;   // キャラ範囲の幅
const VIEW_H = 768;   // キャラ範囲の高さ

// 表示調整（ここを変えると大きさと位置が変わる）
const DISPLAY_SCALE = 1.45; // 大きさ（上半身メイン）
const DISPLAY_X = 0.05;     // 右へ寄せる量（画面幅の割合）
const DISPLAY_BOTTOM_Y = 440; // 画面下端に合わせる高さ（440で腰あたり）

// name: パーツ名 / x,y,w,h: 立ち絵での位置と大きさ
// ax,ay: es_parts.png の中の位置
const PARTS = [{"name": "back hair", "x": 112, "y": 0, "w": 121, "h": 155, "ax": 1082, "ay": 0}, {"name": "footwear", "x": 61, "y": 598, "w": 217, "h": 155, "ax": 1328, "ay": 0}, {"name": "legwear", "x": 94, "y": 331, "w": 162, "h": 277, "ax": 530, "ay": 0}, {"name": "handwear-r", "x": 20, "y": 127, "w": 110, "h": 277, "ax": 858, "ay": 0}, {"name": "neck", "x": 158, "y": 77, "w": 40, "h": 50, "ax": 138, "ay": 596}, {"name": "handwear-l", "x": 221, "y": 129, "w": 103, "h": 289, "ax": 320, "ay": 0}, {"name": "topwear", "x": 96, "y": 106, "w": 158, "h": 296, "ax": 0, "ay": 0}, {"name": "neckwear", "x": 150, "y": 113, "w": 61, "h": 50, "ax": 222, "ay": 596}, {"name": "ears-r", "x": 128, "y": 66, "w": 22, "h": 26, "ax": 380, "ay": 596}, {"name": "ears-l", "x": 193, "y": 48, "w": 14, "h": 28, "ax": 348, "ay": 596}, {"name": "face", "x": 131, "y": 36, "w": 67, "h": 70, "ax": 0, "ay": 596}, {"name": "eyelash-r", "x": 139, "y": 66, "w": 21, "h": 12, "ax": 504, "ay": 596}, {"name": "mouth", "x": 163, "y": 84, "w": 19, "h": 12, "ax": 550, "ay": 596}, {"name": "nose", "x": 164, "y": 72, "w": 11, "h": 13, "ax": 428, "ay": 596}, {"name": "eyebrow-r", "x": 137, "y": 62, "w": 21, "h": 4, "ax": 768, "ay": 596}, {"name": "eyelash-l", "x": 171, "y": 55, "w": 23, "h": 13, "ax": 454, "ay": 596}, {"name": "eyebrow-l", "x": 168, "y": 51, "w": 22, "h": 11, "ax": 592, "ay": 596}, {"name": "eyewhite-r", "x": 142, "y": 68, "w": 17, "h": 9, "ax": 682, "ay": 596}, {"name": "eyewhite-l", "x": 173, "y": 57, "w": 19, "h": 11, "ax": 640, "ay": 596}, {"name": "irides-r", "x": 147, "y": 68, "w": 10, "h": 8, "ax": 744, "ay": 596}, {"name": "irides-l", "x": 177, "y": 58, "w": 10, "h": 9, "ax": 720, "ay": 596}, {"name": "front hair", "x": 113, "y": 2, "w": 96, "h": 144, "ax": 1766, "ay": 0}];

const HEAD_PARTS = new Set([
  "face", "nose", "mouth",
  "eyebrow-r", "eyebrow-l",
  "eyelash-r", "eyelash-l",
  "eyewhite-r", "eyewhite-l",
  "irides-r", "irides-l",
  "ears-r", "ears-l"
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
  atlas.src = ATLAS_SRC;
  await atlas.decode(); // 失敗したら例外 → 立ち絵のまま

  const canvas = document.createElement("canvas");
  canvas.id = "partsCanvas";
  canvas.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;" +
    "pointer-events:none;z-index:1;";
  img.parentElement.appendChild(canvas);
  img.style.opacity = "0"; // 立ち絵は隠してパーツ描画に切り替え
  document.body.classList.add("parts-active");

  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const reduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  // 視線・傾きの目標と現在値（lerpで滑らかに追従）
  const pointer = { x: 0, y: 0 };
  const gaze = { x: 0, y: 0 };
  window.addEventListener("pointermove", event => {
    pointer.x = (event.clientX / window.innerWidth - 0.5) * 2;
    pointer.y = (event.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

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
    const breath = reduced ? 0 : Math.sin(t * Math.PI / 2); // 4秒周期
    const sway = reduced ? 0 : Math.sin(t * 0.45) * 0.006;

    // 視線を滑らかに追従（考え中は斜め上を見る）
    const gazeTargetX = state === "thinking" ? -0.65 : pointer.x;
    const gazeTargetY = state === "thinking" ? -0.55 : pointer.y;
    gaze.x += (gazeTargetX - gaze.x) * 0.05;
    gaze.y += (gazeTargetY - gaze.y) * 0.05;

    // 話し中は少し前のめり、キーボード分だけ上へ
    lean += ((state === "speaking" ? 1 : 0) - lean) * 0.05;
    keyboardLift += (keyboardTarget - keyboardLift) * 0.12;

    // 跳ねのばね
    bounceVelocity += (-bounce * 0.18 - bounceVelocity * 0.12);
    bounce += bounceVelocity;

    // 頭の角度と髪の遅れ
    const headAngle = sway * 1.6 + gaze.x * 0.02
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
    ctx.translate(179, 753 + bounce);
    ctx.rotate(sway);
    ctx.translate(-179, -753);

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
        pivotX = 179; pivotY = 20;
        dy = breath * 0.9;
      }
      if (HEAD_PARTS.has(name)) {
        angle = headAngle;
        pivotX = 179; pivotY = 125; // 首を軸に頭が傾く
        dy = breath * 1.1;
        dx = gaze.x * 1.2;
      }
      if (name === "front hair") {
        angle = headAngle + hair.angle;
        pivotX = 179; pivotY = 125;
        dy = breath * 1.1;
        dx = gaze.x * 1.2;
      }
      if (name.startsWith("irides")) {
        dx += gaze.x * 2.2; // 虹彩だけ視線方向へ
        dy += gaze.y * 1.2;
      }
      if (EYE_PARTS.has(name)) {
        scaleY = eyeScaleY;
        pivotY = part.y + part.h / 2; // 目の中心で潰れる
        angle = headAngle;
        pivotX = 179;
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
          1, 1 - mouthAmount, 400, 0);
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

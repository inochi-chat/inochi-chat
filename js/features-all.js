// =========================
// チャット側：表情切替（返答の感情）＋背景読込
// js/main.js に import 1行足すだけ
// =========================

// 返答文から感情を判定する。強い・具体的な感情を先に見る
// （例:「大好き」は smile ではなく love、「恥ずかしい」は shy）
export function detectEmotion(text) {
  const t = String(text || "");
  if (/怒|むかつ|ムカつ|イライラ|いらいら|許せない|ふざけ|腹が立|頭に来|💢/.test(t)) {
    return "angry";
  }
  if (/驚|びっくり|えっ[！?？]|まさか|うそ[！?？]|信じられ|😲/.test(t)) {
    return "surprise";
  }
  if (/恥ずかし|照れ|顔が熱|頬が熱|もじもじ|ドキドキ|どきどき|😳|🫣/.test(t)) {
    return "shy";
  }
  if (/大好き|愛して|愛してる|好きだよ|好きです|ぎゅっ|ハグ|♡|♥|💕|💗|❤/.test(t)) {
    return "love";
  }
  if (/悲し|つらい|辛い|ごめん|困|泣|寂し|さみし|落ち込|しょんぼり|😢|😭/.test(t)) {
    return "sad";
  }
  if (/嬉し|うれし|楽しい|ありがとう|やった|最高|笑|にこにこ|わーい|♪|😊|😄/.test(t)) {
    return "smile";
  }
  return "normal";
}

const BG_KEY = "inochiCustomBackground";

function applyBackground(dataUrl) {
  // 保存値が画像データでなければ使わない（CSS注入・外部読込防止）
  if (dataUrl && !/^data:image\//.test(dataUrl)) dataUrl = null;
  let layer = document.getElementById("customBackgroundLayer");
  // 動く風景キャンバスは不透明なので、読み込んだ背景を
  // 隠してしまわないよう、カスタム背景の間は止めて隠す
  const scenery = document.getElementById("bgCanvas");
  if (!dataUrl) {
    layer?.remove();
    if (scenery) scenery.style.display = "";
    return;
  }
  if (scenery) scenery.style.display = "none";
  if (!layer) {
    layer = document.createElement("div");
    layer.id = "customBackgroundLayer";
    layer.style.cssText =
      "position:fixed;inset:0;z-index:0;pointer-events:none;" +
      "background-size:cover;background-position:center;";
    document.body.prepend(layer);
  }
  layer.style.backgroundImage = `url("${dataUrl}")`;
}

export function initializeFeaturesAll() {
  if (document.getElementById("featuresAllChat")) return;

  // 保存済み背景を復元
  try { applyBackground(localStorage.getItem(BG_KEY)); } catch {}

  // 返答文の感情で表情切替
  const reply = document.getElementById("esReply");
  if (reply) {
    let lastText = "";
    let timer = 0;
    const observer = new MutationObserver(() => {
      // タイプライター表示が落ち着いてから全文で判定する
      clearTimeout(timer);
      timer = setTimeout(() => {
        const text = reply.textContent.trim();
        if (!text || text === lastText) return;
        lastText = text;
        window.setExpression?.(detectEmotion(text));
      }, 600);
    });
    observer.observe(reply, { childList: true, characterData: true, subtree: true });
  }

  // 背景読込ボタン（下部メニューへ。無ければ従来位置）
  const gameMenu = document.getElementById("gameMenu");
  const wrap = document.createElement("div");
  wrap.id = "featuresAllChat";
  if (!gameMenu) {
    wrap.style.cssText =
      "position:fixed;right:12px;bottom:150px;z-index:40;" +
      "display:flex;flex-direction:column;gap:8px;";
  }
  const bgButton = document.createElement("button");
  bgButton.type = "button";
  const setBgLabel = text => {
    if (gameMenu) {
      bgButton.innerHTML =
        `<span class="game-menu-icon">🖼️</span>` +
        `<span class="game-menu-label">${text}</span>`;
    } else {
      bgButton.textContent = `🖼 ${text}`;
    }
  };
  setBgLabel("背景");
  if (gameMenu) {
    bgButton.className = "game-menu-button";
    bgButton.dataset.menuKey = "background";
    bgButton.setAttribute("aria-label", "背景読込（長押しで消す）");
  } else {
    bgButton.style.cssText =
      "padding:8px 12px;border-radius:999px;min-height:44px;" +
      "border:1px solid rgba(255,170,210,.7);" +
      "background:rgba(255,255,255,.82);color:#4a3560;font-size:13px;";
  }
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.hidden = true;
  let suppressClick = false;
  bgButton.addEventListener("click", () => {
    // 長押しで消した直後のクリックでファイル選択を開かない
    if (suppressClick) { suppressClick = false; return; }
    fileInput.click();
  });
  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) {
      setBgLabel("画像を選んでね");
      setTimeout(() => setBgLabel("背景"), 2000);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      setBgLabel("読めませんでした");
      setTimeout(() => setBgLabel("背景"), 2000);
    };
    reader.onload = () => {
      // 大きすぎる画像は縮小して保存
      const img = new Image();
      img.onerror = reader.onerror;
      img.onload = () => {
        if (!img.naturalWidth || !img.naturalHeight) {
          reader.onerror();
          return;
        }
        const scale = Math.min(1, 900 / img.naturalWidth);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) { reader.onerror(); return; }
        context.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        applyBackground(dataUrl);
        try {
          localStorage.setItem(BG_KEY, dataUrl);
        } catch {
          // 保存できなかったら次回は戻ることを伝える
          setBgLabel("保存容量不足");
          setTimeout(() => setBgLabel("背景"), 2400);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  // 長押しで背景を消す
  let pressTimer = 0;
  bgButton.addEventListener("pointerdown", () => {
    pressTimer = setTimeout(() => {
      suppressClick = true;
      applyBackground(null);
      try { localStorage.removeItem(BG_KEY); } catch {}
      setBgLabel("消しました");
      setTimeout(() => setBgLabel("背景"), 1600);
    }, 700);
  });
  bgButton.addEventListener("pointerup", () => clearTimeout(pressTimer));
  bgButton.addEventListener("pointerleave", () => clearTimeout(pressTimer));
  bgButton.addEventListener("pointercancel", () => clearTimeout(pressTimer));

  if (gameMenu) {
    gameMenu.appendChild(bgButton);
    document.body.appendChild(fileInput);
    document.body.appendChild(wrap);
  } else {
    wrap.append(bgButton, fileInput);
    document.body.appendChild(wrap);
  }
}

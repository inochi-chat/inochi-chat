// =========================
// 育成ゲーム風サイバーポップUI
// キャラ主体の縦画面: 上部HUD / 名前プレート /
// 下部メニュー / ゲーム風セリフ窓の土台を作る。
// 既存機能のボタンはこのメニューへ移して使う。
// =========================

const CHARACTERS = ["es", "maru", "custom"];

// localStorage が使えない環境でも画面全体を止めない
function storageGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function storageSet(key, value) {
  try { localStorage.setItem(key, value); } catch { /* 続行 */ }
}

function currentCharacter() {
  const fromUrl = new URLSearchParams(location.search).get("char");
  const saved = storageGet("inochiCharacter");
  const character = fromUrl || saved || "es";
  return CHARACTERS.includes(character) ? character : "es";
}

function characterLabel(character) {
  return storageGet(`inochiCharacterName_${character}`)
    || (character === "maru" ? "花火"
      : character === "custom" ? "自作キャラ" : "エス");
}

function conversationCount(character) {
  try {
    const saved = storageGet(
      `inochiChatHistory_${character}`)
      || (character === "es"
        ? storageGet("inochiChatHistory") : null);
    const messages = JSON.parse(saved || "[]");
    if (!Array.isArray(messages)) return 0;
    return messages.filter(item =>
      item && (item.role === "user" || item.role === "assistant")
    ).length;
  } catch {
    return 0;
  }
}

function tapCount(character) {
  const value = Number(
    storageGet(`inochiTapCount_${character}`) || 0);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function initGameUi() {
  if (document.getElementById("gameHud")) return;
  document.body.classList.add("game-ui");

  const character = currentCharacter();
  const label = characterLabel(character);

  // 日付・時間・予定カードは見える状態を初期表示にする
  if (!storageGet("inochiScheduleCardShown")) {
    storageSet("inochiDashboardCollapsed", "false");
    storageSet("inochiScheduleCardShown", "1");
  }

  // ---- 上部HUD（日付・会話数・なかよし度） ----
  const hud = document.createElement("div");
  hud.id = "gameHud";
  hud.innerHTML = `
    <div class="game-hud-date"></div>
    <div class="game-hud-stats">
      <span class="game-hud-chip" id="gameTalkChip"></span>
      <span class="game-hud-chip game-hearts" id="gameHearts"
        aria-label="なかよし度"></span>
    </div>`;
  document.body.appendChild(hud);

  // ---- 名前プレート＋気分 ----
  const plate = document.createElement("div");
  plate.id = "gameNamePlate";
  plate.innerHTML = `
    <span class="game-level"></span>
    <span class="game-name"></span>
    <span class="game-mood">♪ ごきげん</span>`;
  plate.querySelector(".game-name").textContent = label;
  document.body.appendChild(plate);

  const reply = document.getElementById("esReply");
  if (reply) reply.dataset.name = label;

  function refreshHud() {
    const now = new Date();
    const weekday = ["日", "月", "火", "水", "木", "金", "土"]
      [now.getDay()];
    hud.querySelector(".game-hud-date").textContent =
      `${now.getMonth() + 1}/${now.getDate()}（${weekday}）`;
    const talks = conversationCount(character);
    const taps = tapCount(character);
    document.getElementById("gameTalkChip").textContent =
      `💬 ${talks}`;
    // なかよし度: 会話とタップで少しずつ増える（実データ由来）
    const points = talks + Math.floor(taps / 5);
    const hearts = Math.min(5, Math.floor(points / 10));
    document.getElementById("gameHearts").textContent =
      "♥".repeat(hearts) + "♡".repeat(5 - hearts);
    plate.querySelector(".game-level").textContent =
      `Lv.${Math.floor(talks / 20) + 1}`;
  }
  refreshHud();
  setInterval(() => { if (!document.hidden) refreshHud(); }, 30000);
  if (reply) {
    // 台詞は1文字ずつ変わるので、そのたびに履歴を読み直さない。
    // 最後の変化から少し待って1回だけ更新する
    let hudTimer = 0;
    new MutationObserver(() => {
      clearTimeout(hudTimer);
      hudTimer = setTimeout(refreshHud, 800);
    }).observe(reply, {
      childList: true, characterData: true, subtree: true
    });
  }

  // 気分表示: 考え中／話し中／待機をセリフ窓と連動
  const mood = plate.querySelector(".game-mood");
  const thinking = document.getElementById("thinking");
  setInterval(() => {
    if (document.hidden) return;
    const thinkingVisible = thinking
      && thinking.style.display === "block"
      && thinking.textContent.trim();
    if (thinkingVisible) {
      mood.textContent = "…考え中";
    } else if (reply && reply.textContent.trim()) {
      mood.textContent = "♪ おはなし中";
    } else {
      mood.textContent = "♪ ごきげん";
    }
  }, 800);

  // ---- 下部メニュー（丸アイコンボタン列） ----
  const menu = document.createElement("nav");
  menu.id = "gameMenu";
  menu.setAttribute("aria-label", "メニュー");
  document.body.appendChild(menu);

  // 既存の「会話」「設定」ボタンをメニューへ移す
  const historyButton = document.getElementById("historyOpen");
  if (historyButton) {
    historyButton.innerHTML =
      `<span class="game-menu-icon">💬</span>` +
      `<span class="game-menu-label">会話</span>`;
    historyButton.classList.add("game-menu-button");
    menu.appendChild(historyButton);
  }
  const settingsButton = document.getElementById("settingsButton");
  if (settingsButton) {
    settingsButton.innerHTML =
      `<span class="game-menu-icon">⚙️</span>` +
      `<span class="game-menu-label">設定</span>`;
    settingsButton.classList.add("game-menu-button");
    // 設定は一番右に置きたいので後で並べ直す
    settingsButton.dataset.menuOrder = "90";
    menu.appendChild(settingsButton);
  }

  // parts-player / features-all が後から追加するボタンも
  // 順番どおりに並べる（切替→スタジオ→読込→背景→設定）
  const order = {
    switch: 10, studio: 20, import: 30, background: 40,
    delete: 50
  };
  new MutationObserver(() => {
    const current = [...menu.children];
    const sorted = [...current].sort((a, b) =>
      (order[a.dataset.menuKey] ?? Number(a.dataset.menuOrder || 0))
      - (order[b.dataset.menuKey]
        ?? Number(b.dataset.menuOrder || 0)));
    // 既に並んでいれば何もしない（無限ループ防止）
    if (sorted.some((node, index) => node !== current[index])) {
      sorted.forEach(node => menu.appendChild(node));
    }
  }).observe(menu, { childList: true });

  // ---- キャラタップ反応（ハート＋笑顔） ----
  const area = document.getElementById("characterArea");
  if (area) {
    let tapStart = null;
    area.addEventListener("pointerdown", event => {
      tapStart = { x: event.clientX, y: event.clientY,
        at: performance.now(), id: event.pointerId };
    });
    area.addEventListener("pointerup", event => {
      // ドラッグ移動と区別する: ほとんど動かず短いタップだけ反応
      if (!tapStart || tapStart.id !== event.pointerId) return;
      const moved = Math.hypot(
        event.clientX - tapStart.x, event.clientY - tapStart.y);
      const elapsed = performance.now() - tapStart.at;
      tapStart = null;
      if (moved > 10 || elapsed > 500) return;
      if (event.target.closest(
        "button, input, textarea, a, .home-dashboard")) return;
      const taps = tapCount(character) + 1;
      storageSet(
        `inochiTapCount_${character}`, String(taps));
      refreshHud();
      window.setExpression?.("smile");
      for (let i = 0; i < 5; i++) {
        const heart = document.createElement("span");
        heart.className = "game-tap-heart";
        heart.textContent = i % 2 ? "✦" : "♥";
        heart.style.left = `${event.clientX + (Math.random() * 70 - 35)}px`;
        heart.style.top = `${event.clientY - 10}px`;
        heart.style.animationDelay = `${i * 60}ms`;
        document.body.appendChild(heart);
        setTimeout(() => heart.remove(), 1300);
      }
    });
  }

  // ---- キーボード回避（下部UIをキーボードの上へ） ----
  if (window.visualViewport) {
    const updateKeyboard = () => {
      const vv = window.visualViewport;
      const kb = Math.max(0, Math.min(420,
        window.innerHeight - vv.height - vv.offsetTop));
      document.documentElement.style.setProperty(
        "--game-kb", `${kb}px`);
      document.body.classList.toggle("game-keyboard", kb > 40);
    };
    window.visualViewport.addEventListener("resize", updateKeyboard);
    window.visualViewport.addEventListener("scroll", updateKeyboard);
    updateKeyboard();
  }
}

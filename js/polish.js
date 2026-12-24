// =========================
// 小さな不具合修正（?v=2600）
// 1. 自動挨拶の内部指示文が「あなた」の発言として
//    履歴に残ってしまう問題の救済。
//    内部文と一致するものだけを取り除くので、
//    本物の発言は消えない。
// 2. 会話ウィンドウの台詞（#esReply）が履歴パネルの
//    開閉などで途中まで（「おっ」等）縮んでしまう
//    問題の防御。es-reply.js 自体は置き換えず、
//    外側から表示を監視して全文へ戻す。
// =========================

// greeting.js が送る内部指示文（キャラ名部分だけ可変）
const INTERNAL_GREETING_PATTERN =
  /^ログインしてきたお前に、.+から自然に最初の一言をかけて。短く話しかけて。$/;

export function isInternalGreeting(text) {
  return typeof text === "string"
    && INTERNAL_GREETING_PATTERN.test(text.trim());
}

const HISTORY_KEYS = [
  "inochiChatHistory",
  "inochiChatHistory_es",
  "inochiChatHistory_maru",
  "inochiChatHistory_custom"
];

// 保存済み履歴から、内部指示文とその直後の挨拶返答を
// 取り除く（会話数・Lvの水増しもこれで戻る）
export function purgeInternalGreetings(storage) {
  let removed = 0;
  for (const key of HISTORY_KEYS) {
    try {
      const saved = storage.getItem(key);
      if (!saved) continue;
      const messages = JSON.parse(saved);
      if (!Array.isArray(messages)) continue;

      const kept = [];
      for (let i = 0; i < messages.length; i++) {
        const item = messages[i];
        if (item && item.role === "user"
          && isInternalGreeting(item.content)) {
          removed++;
          // 直後の返答は挨拶そのものなので一緒に除く
          const next = messages[i + 1];
          if (next && next.role === "assistant") {
            removed++;
            i++;
          }
          continue;
        }
        kept.push(item);
      }

      if (kept.length !== messages.length) {
        storage.setItem(key, JSON.stringify(kept));
      }
    } catch {
      // 壊れた保存データはそのまま触らない
    }
  }
  return removed;
}

// =========================
// 台詞が「おっ」に縮まない防御
// =========================
//
// #esReply の表示を監視し、打ち終わって安定した全文を
// 保持する。その後、表示が全文の途中まで（接頭辞）に
// 縮んだら全文へ復元する。
//
// タイプライターの途中表示を邪魔しないための判定:
// ・空から1文字ずつ増えていく間は「打ち途中」とみなし、
//   復元も固定もしない。新しい台詞はこの経路で来る。
// ・全文から一気に短い接頭辞へ縮んだ場合だけ復元を
//   予約する。予約中も文字が増え続ける（打ち直し中）
//   なら予約を先送りし、途中で止まったら復元する。
//   全文まで打ち直せば予約は消える。
// ・履歴パネルの開閉直後は、打ち直しの途中表示が
//   途中で止まっても復元できるよう監視を強める。
// ・全文と食い違う文字列が来たら新しい台詞とみなし、
//   安定した時点で保持をそちらへ更新する。
// ・空のまま安定したら「消去された」とみなし保持も消す
//   （打ち始めの一瞬の空では消えない）。

export function createReplyGuard(element, options = {}) {
  const stableMs = options.stableMs ?? 400;
  const restoreDelayMs = options.restoreDelayMs ?? 250;
  const historyWindowMs = options.historyWindowMs ?? 1000;
  const setTimer = options.setTimeout
    ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimeout
    ?? ((id) => clearTimeout(id));
  const now = options.now ?? (() => Date.now());

  let heldFull = element.textContent || "";
  let lastShown = heldFull;
  let restoring = false;
  let historyWindowUntil = 0;
  let stableTimer = null;
  let restoreTimer = null;
  // 一度「縮んだ」と判定したら、打ち直しが空から
  // 始まっても、全文か新しい台詞に届くまでは覚えておく
  let restoreArmed = false;

  const isShortened = (shown) =>
    heldFull.length > 0
    && shown.length > 0
    && shown.length < heldFull.length
    && heldFull.startsWith(shown);

  function cancelStable() {
    if (stableTimer !== null) clearTimer(stableTimer);
    stableTimer = null;
  }

  function cancelRestore() {
    if (restoreTimer !== null) clearTimer(restoreTimer);
    restoreTimer = null;
  }

  // 表示が落ち着いたら、その文字列を「完結した台詞」
  // として保持する（空なら消去として保持も消す）
  function scheduleStable(shown) {
    cancelStable();
    stableTimer = setTimer(() => {
      stableTimer = null;
      if (element.textContent === shown) {
        heldFull = shown;
        lastShown = shown;
        if (!shown) restoreArmed = false;
      }
    }, stableMs);
  }

  // 縮んだ表示を全文へ戻す予約。打ち直しが続いて
  // 文字が増えるたびに先送りされるので、途中表示を
  // 固定してしまうことはない
  function scheduleRestore() {
    restoreArmed = true;
    cancelRestore();
    cancelStable();
    restoreTimer = setTimer(() => {
      restoreTimer = null;
      const shown = element.textContent;
      if (isShortened(shown)) {
        restoring = true;
        element.textContent = heldFull;
        restoring = false;
        restoreArmed = false;
        lastShown = heldFull;
      }
    }, restoreDelayMs);
  }

  function handleChange() {
    if (restoring) return;
    const shown = element.textContent || "";
    if (shown === lastShown) return;
    const previous = lastShown;
    lastShown = shown;

    // 全文そのまま／打ち直しが全文まで届いた
    if (shown === heldFull && heldFull) {
      restoreArmed = false;
      cancelRestore();
      cancelStable();
      return;
    }

    if (isShortened(shown)) {
      const shrank = shown.length < previous.length;
      const grewFromEmpty = previous === "";
      const inHistoryWindow = now() <= historyWindowUntil;
      if (shrank || inHistoryWindow || restoreArmed) {
        // 外部から切り取られた／履歴開閉に伴う縮み。
        // 打ち直し中なら scheduleRestore が先送りされる
        scheduleRestore();
      } else if (grewFromEmpty || shown.length > previous.length) {
        // 空から増えている途中表示。新しい台詞かも
        // しれないので邪魔せず、安定したら保持を更新
        scheduleStable(shown);
      }
      return;
    }

    if (!shown) {
      // 空は打ち始めか消去かまだ分からない。復元の
      // 予約だけ止め、空のまま安定したら保持も消す
      cancelRestore();
      scheduleStable(shown);
      return;
    }

    // 全文と食い違う／全文より長い＝新しい台詞の途中
    // または完結。復元予約は取り消し、安定したら
    // 保持を新しい台詞へ更新する
    restoreArmed = false;
    cancelRestore();
    scheduleStable(shown);
  }

  // 履歴パネル開閉の直後は縮みを強めに監視する
  function handleHistoryToggle() {
    historyWindowUntil = now() + historyWindowMs;
    const shown = element.textContent || "";
    if (isShortened(shown)) {
      lastShown = shown;
      scheduleRestore();
    }
  }

  return {
    handleChange,
    handleHistoryToggle,
    getHeldFull: () => heldFull
  };
}

export function initReplyGuard(doc = document) {
  const element = doc.getElementById("esReply");
  if (!element) return null;
  const guard = createReplyGuard(element);

  if (typeof MutationObserver === "function") {
    const observer = new MutationObserver(
      () => guard.handleChange());
    observer.observe(element, {
      childList: true, characterData: true, subtree: true
    });
  }

  for (const id of ["historyOpen", "historyClose"]) {
    const button = doc.getElementById(id);
    if (button) {
      button.addEventListener(
        "click", () => guard.handleHistoryToggle());
    }
  }

  return guard;
}

// main.js の最初（履歴読み込み・HUDの会話数計算より前）に呼ぶ
export function initPolish() {
  try {
    purgeInternalGreetings(localStorage);
  } catch {
    // localStorage が使えない環境では何もしない
  }
  try {
    initReplyGuard();
  } catch {
    // 台詞要素が無い環境では何もしない
  }
}

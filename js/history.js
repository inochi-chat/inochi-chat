// =========================
// 会話履歴（キャラごとに分けて保存）
// エス / 花火 / 自作キャラで別々の履歴を持つ。
// 切替はページ再読み込み方式なので、読み込み時の
// キャラの履歴だけを画面とAIの文脈に使う。
// =========================

const LEGACY_CHAT_STORAGE_KEY = "inochiChatHistory";
const MAX_SAVED_MESSAGES = 200;
const HISTORY_CHARACTERS = ["es", "maru", "custom"];

// 今表示しているキャラ（URLの ?char= が優先）
export function getHistoryCharacter() {
  const fromUrl =
    new URLSearchParams(location.search).get("char");
  const saved = localStorage.getItem("inochiCharacter");
  const character = fromUrl || saved || "es";
  return HISTORY_CHARACTERS.includes(character)
    ? character
    : "es";
}

export function historyStorageKey(character) {
  const key = HISTORY_CHARACTERS.includes(character)
    ? character
    : "es";
  return `inochiChatHistory_${key}`;
}

// 新しい会話履歴を作成
export function createChatHistory(systemPrompt) {
  return [
    {
      role: "system",
      content: systemPrompt
    }
  ];
}

function parseSavedMessages(saved) {
  if (!saved) return null;
  const parsed = JSON.parse(saved);
  if (!Array.isArray(parsed)) return null;
  return parsed
    .filter(item =>
      item &&
      (item.role === "user" || item.role === "assistant") &&
      typeof item.content === "string"
    )
    .slice(-MAX_SAVED_MESSAGES);
}

// 保存済みの会話履歴を読み込む（キャラ別）
// 分割前の履歴（inochiChatHistory）は、消えないよう
// エスの履歴として引き継ぐ。元のキーは念のため残す。
export function loadChatHistory(
  systemPrompt,
  character = getHistoryCharacter()
) {
  try {
    const key = historyStorageKey(character);
    let saved = localStorage.getItem(key);

    if (!saved && character === "es") {
      const legacy = localStorage.getItem(
        LEGACY_CHAT_STORAGE_KEY
      );
      if (legacy) {
        localStorage.setItem(key, legacy);
        saved = legacy;
      }
    }

    const messages = parseSavedMessages(saved);
    if (!messages) {
      return createChatHistory(systemPrompt);
    }

    return [
      {
        role: "system",
        content: systemPrompt
      },
      ...messages
    ];

  } catch (error) {
    console.error("会話履歴の読み込みエラー:", error);
    return createChatHistory(systemPrompt);
  }
}

// 会話履歴を保存（キャラ別）
export function saveChatHistory(
  chatHistory,
  character = getHistoryCharacter()
) {
  try {
    const messages = chatHistory
      .filter(item =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string"
      )
      .slice(-MAX_SAVED_MESSAGES);

    localStorage.setItem(
      historyStorageKey(character),
      JSON.stringify(messages)
    );

  } catch (error) {
    console.error("会話履歴の保存エラー:", error);
  }
}

// プロンプト変更を履歴に反映
export function updateHistoryPrompt(
  chatHistory,
  systemPrompt,
  character = getHistoryCharacter()
) {
  if (chatHistory.length === 0) {
    chatHistory.push({
      role: "system",
      content: systemPrompt
    });
  } else {
    chatHistory[0] = {
      role: "system",
      content: systemPrompt
    };
  }

  saveChatHistory(chatHistory, character);
}

// 会話履歴をリセット（今のキャラの分だけ）
export function resetChatHistory({
  chatHistory,
  systemPrompt,
  messages,
  closeSettings,
  input,
  character = getHistoryCharacter()
}) {
  chatHistory.length = 0;

  chatHistory.push({
    role: "system",
    content: systemPrompt
  });

  saveChatHistory(chatHistory, character);

  messages.innerHTML = "";

  closeSettings();
  input.focus();
}

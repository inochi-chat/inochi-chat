
const CHAT_STORAGE_KEY = "inochiChatHistory";
const MAX_SAVED_MESSAGES = 200;

// 新しい会話履歴を作成
export function createChatHistory(systemPrompt) {
  return [
    {
      role: "system",
      content: systemPrompt
    }
  ];
}

// 保存済みの会話履歴を読み込む
export function loadChatHistory(systemPrompt) {
  try {
    const saved = localStorage.getItem(CHAT_STORAGE_KEY);

    if (!saved) {
      return createChatHistory(systemPrompt);
    }

    const parsed = JSON.parse(saved);

    if (!Array.isArray(parsed)) {
      return createChatHistory(systemPrompt);
    }

    const messages = parsed
      .filter(item =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string"
      )
      .slice(-MAX_SAVED_MESSAGES);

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

// 会話履歴を保存
export function saveChatHistory(chatHistory) {
  try {
    const messages = chatHistory
      .filter(item =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string"
      )
      .slice(-MAX_SAVED_MESSAGES);

    localStorage.setItem(
      CHAT_STORAGE_KEY,
      JSON.stringify(messages)
    );

  } catch (error) {
    console.error("会話履歴の保存エラー:", error);
  }
}

// プロンプト変更を履歴に反映
export function updateHistoryPrompt(
  chatHistory,
  systemPrompt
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

  saveChatHistory(chatHistory);
}

// 会話履歴をリセット
export function resetChatHistory({
  chatHistory,
  systemPrompt,
  messages,
  closeSettings,
  input
}) {
  chatHistory.length = 0;

  chatHistory.push({
    role: "system",
    content: systemPrompt
  });

  saveChatHistory(chatHistory);

  messages.innerHTML = "";

  closeSettings();
  input.focus();
}

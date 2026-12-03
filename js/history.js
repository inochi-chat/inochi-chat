// 会話履歴を作成
export function createChatHistory(systemPrompt) {
  return [
    {
      role: "system",
      content: systemPrompt
    }
  ];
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
    return;
  }

  chatHistory[0] = {
    role: "system",
    content: systemPrompt
  };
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

  messages.innerHTML = "";

  closeSettings();
  input.focus();
}

export function createGeminiClient({
  workerUrl,
  getSystemPrompt,
  chatHistory
}) {
  async function getAIReply(text) {
    chatHistory.push({
      role: "user",
      content: text
    });

    const response = await fetch(workerUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: text,
        systemPrompt: getSystemPrompt(),
        history: chatHistory
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        "Gemini接続エラー: " + JSON.stringify(data)
      );
    }

    const reply = data?.reply;

    if (!reply) {
      throw new Error(
        "Geminiから返答がありませんでした"
      );
    }

    chatHistory.push({
      role: "assistant",
      content: reply
    });

    return data;
  }

  return getAIReply;
}

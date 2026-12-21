
import { saveChatHistory } from "./history.js?v=1900";

export function createGeminiClient({
  workerUrl,
  getSystemPrompt,
  chatHistory,
  voiceToggle,
  character
}) {
  async function getAIReply(text) {
    chatHistory.push({
      role: "user",
      content: text
    });

    saveChatHistory(chatHistory, character);

    try {
      const response = await fetch(workerUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: text,
          systemPrompt: getSystemPrompt(),
          history: chatHistory,
          voiceEnabled: voiceToggle?.checked === true
        })
      });

      const data = await response.json();

      if (!response.ok) {
        if (data?.code === "CHAT_LIMIT") {
          throw new Error(
            "今月のAI利用上限（1000回）に達しました。翌月1日にリセットされます。"
          );
        }

        if (data?.code === "RATE_LIMIT") {
          throw new Error(
            "送信が多すぎます。1分ほど待ってからもう一度送信してください。"
          );
        }

        throw new Error(
          data?.error || "Gemini接続エラー"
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

      saveChatHistory(chatHistory, character);

      window.dispatchEvent(
        new Event("inochi-usage-updated")
      );

      return data;

    } catch (error) {
      console.error("AIチャットエラー:", error);
      throw error;
    }
  }

  return getAIReply;
}

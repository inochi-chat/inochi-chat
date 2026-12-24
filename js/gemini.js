
import { saveChatHistory } from "./history.js?v=2600";
import { isInternalGreeting } from "./polish.js?v=2600";

export function createGeminiClient({
  workerUrl,
  getSystemPrompt,
  chatHistory,
  voiceToggle,
  character
}) {
  async function getAIReply(text) {
    // 自動挨拶の内部指示文は履歴に残さない
    // （「あなた」の発言として残ったり、会話数・Lvが
    // 増えたりしないように）。AIへは文脈として渡すだけ。
    const ephemeral = isInternalGreeting(text);

    if (!ephemeral) {
      chatHistory.push({
        role: "user",
        content: text
      });

      saveChatHistory(chatHistory, character);
    }

    const requestHistory = ephemeral
      ? [...chatHistory, { role: "user", content: text }]
      : chatHistory;

    try {
      const response = await fetch(workerUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: text,
          systemPrompt: getSystemPrompt(),
          history: requestHistory,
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

      if (!ephemeral) {
        chatHistory.push({
          role: "assistant",
          content: reply
        });

        saveChatHistory(chatHistory, character);
      }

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


import { saveChatHistory } from "./history.js?v=2900";
import { isInternalGreeting } from "./polish.js?v=2900";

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

    // 応答が返らないまま固まらないよう時間制限を付ける
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);
    try {
      const response = await fetch(workerUrl, {
        signal: controller.signal,
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: text,
          systemPrompt: getSystemPrompt(),
          // 送信量が際限なく増えないよう直近だけ渡す
          // （保存済み履歴そのものは消さない）
          history: requestHistory.slice(-61),
          voiceEnabled: voiceToggle?.checked === true
        })
      });

      // エラー時にHTML等が返っても落ちないよう安全に読む
      const data = await response.json().catch(() => null);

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

      if (typeof reply !== "string" || !reply.trim()) {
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
      if (error?.name === "AbortError") {
        throw new Error(
          "返事が返ってくるまで時間がかかりすぎたみたい。" +
          "通信状態を確認して、もう一度送ってね。");
      }
      if (error instanceof TypeError) {
        throw new Error(
          "通信できませんでした。電波やWi-Fiを確認してね。");
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return getAIReply;
}

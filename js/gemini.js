
import { saveChatHistory } from "./history.js";
export function createGeminiClient({
  workerUrl,
  getSystemPrompt,
  chatHistory,
  voiceToggle
}) {
  async function getAIReply(text) {
    chatHistory.push({
      role: "user",
      content: text
    });

    saveChatHistory(chatHistory);
    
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

    saveChatHistory(chatHistory);
    
    window.dispatchEvent(new Event("inochi-usage-updated"));
    
    return data;
  }

  return getAIReply;
}

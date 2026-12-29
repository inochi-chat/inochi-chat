
import { saveChatHistory } from "./history.js?v=2900";
import { isInternalGreeting } from "./polish.js?v=2900";

export function initChat({
  input,
  send,
  messages,
  thinking,
  getAIReply,
  playVoice,
  showEsReply,
  handleLocalCommand,
  chatHistory,
  character,
  characterName = "エス"
}) {
  if (!input || !send || !messages || !thinking) {
    console.error("チャットの要素が見つかりません");
    return;
  }
  function addMessage(text, user) {
    const message = document.createElement("div");
    message.className = user ? "message user" : "message";

    const name = document.createElement("div");
    name.className = "message-name";
    name.textContent = user ? "あなた" : characterName;

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = text;

    message.appendChild(name);
    message.appendChild(bubble);
    messages.appendChild(message);
    messages.scrollTop = messages.scrollHeight;
  }

    // 保存済みの会話を画面に復元
  if (Array.isArray(chatHistory)) {
    chatHistory.forEach(item => {
      // 内部指示文が残っていたら画面にも出さない
      if (item.role === "user"
        && isInternalGreeting(item.content)) {
        return;
      }
      if (
        item.role === "user" ||
        item.role === "assistant"
      ) {
        addMessage(
          item.content,
          item.role === "user"
        );
      }
    });
  }
  
  async function sendMessage() {
    const text = input.value.trim();
    if (!text || send.disabled) return;

    addMessage(text, true);
    input.value = "";
    thinking.style.display = "block";
    if (typeof window.setEsState === "function") {
      window.setEsState("thinking"); // 考え中の仕草
    }
    send.disabled = true;

    try {
      const localReply = handleLocalCommand
        ? handleLocalCommand(text)
        : null;

      if (localReply) {
        thinking.style.display = "none";
        // ローカル返答も今のキャラの履歴に残す
        chatHistory.push(
          { role: "user", content: text },
          { role: "assistant", content: localReply }
        );
        saveChatHistory(chatHistory, character);
        showEsReply(localReply);
        addMessage(localReply, false);
        return;
      }

      const data = await getAIReply(text);

      thinking.style.display = "none";
      showEsReply(data.reply);
      addMessage(data.reply, false);

      if (data.audio && typeof playVoice === "function") {
        playVoice(data.audio);
      }

    } catch (error) {
      console.error(error);
      thinking.style.display = "none";
      if (typeof window.setEsState === "function") {
        window.setEsState("idle");
      }
      addMessage("接続エラー: " + (error?.message || error), false);

    } finally {
      thinking.style.display = "none";
      send.disabled = false;
      input.focus();
    }
  }

  send.addEventListener("click", sendMessage);

  input.addEventListener("keydown", event => {
    // 日本語変換中のEnterでは送信しない
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") {
      event.preventDefault();
      sendMessage();
    }
  });
}

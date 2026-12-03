
export function initChat({
  input,
  send,
  messages,
  thinking,
  getAIReply,
  playVoice,
  showEsReply
}) {
  function addMessage(text, user) {
    const message = document.createElement("div");
    message.className = user ? "message user" : "message";

    const name = document.createElement("div");
    name.className = "message-name";
    name.textContent = user ? "あなた" : "エス";

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = text;

    message.appendChild(name);
    message.appendChild(bubble);
    messages.appendChild(message);
    messages.scrollTop = messages.scrollHeight;
  }

  async function sendMessage() {
    const text = input.value.trim();

    if (!text) return;

    addMessage(text, true);
    input.value = "";
    thinking.style.display = "block";
    send.disabled = true;

    try {
      const data = await getAIReply(text);

      thinking.style.display = "none";
      showEsReply(data.reply);
      addMessage(data.reply, false);
      if (data.audio) playVoice(data.audio);

    } catch (error) {
      console.error(error);
      thinking.style.display = "none";

      addMessage(
        "接続エラー: " + error.message,
        false
      );

    } finally {
      send.disabled = false;
      input.focus();
    }
  }

  send.addEventListener("click", sendMessage);

  input.addEventListener("keydown", function(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      sendMessage();
    }
  });
}

// エスのセリフ表示
export function initEsReply() {
  const replyElement = document.getElementById("esReply");

  function showEsReply(text) {
    if (!replyElement) return;

    replyElement.textContent = text || "";
  }

  function clearEsReply() {
    if (!replyElement) return;

    replyElement.textContent = "";
  }

  return {
    showEsReply,
    clearEsReply
  };
}

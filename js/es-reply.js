// エスのセリフ表示（1文字ずつ＋話し中状態）
export function initEsReply() {
  const replyElement = document.getElementById("esReply");
  let timer = null;

  function setState(state) {
    if (typeof window.setEsState === "function") {
      window.setEsState(state);
    }
  }

  function showEsReply(text) {
    if (!replyElement) return;
    const fullText = text || "";
    if (timer) clearInterval(timer);

    if (!fullText) {
      replyElement.textContent = "";
      setState("idle");
      return;
    }

    // 話している間は口パク・前のめり
    setState("speaking");
    replyElement.textContent = "";
    let index = 0;
    timer = setInterval(() => {
      index += 1;
      replyElement.textContent = fullText.slice(0, index);
      if (index >= fullText.length) {
        clearInterval(timer);
        timer = null;
        // 読み終わる頃に通常状態へ
        setTimeout(() => setState("idle"), 600);
      }
    }, 45);
  }

  function clearEsReply() {
    if (!replyElement) return;
    if (timer) clearInterval(timer);
    timer = null;
    replyElement.textContent = "";
    setState("idle");
  }

  return {
    showEsReply,
    clearEsReply
  };
}

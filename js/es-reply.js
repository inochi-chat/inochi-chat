// エスのセリフ表示（1文字ずつ＋話し中状態）
export function initEsReply() {
  const replyElement = document.getElementById("esReply");
  let timer = null;
  let generation = 0;

  function setState(state) {
    if (typeof window.setEsState === "function") {
      window.setEsState(state);
    }
  }

  function showEsReply(text) {
    if (!replyElement) return;
    const fullText = typeof text === "string" ? text : "";
    const myGeneration = ++generation;
    if (timer) clearInterval(timer);

    if (!fullText) {
      replyElement.textContent = "";
      setState("idle");
      return;
    }

    // 話している間は口パク・前のめり
    setState("speaking");
    replyElement.textContent = "";
    // 絵文字を途中で割らないよう文字単位に分ける
    const chars = Array.from(fullText);
    let index = 0;
    timer = setInterval(() => {
      index += 1;
      replyElement.textContent = chars.slice(0, index).join("");
      if (index >= chars.length) {
        clearInterval(timer);
        timer = null;
        // 読み終わる頃に通常状態へ（新しい台詞が来ていたら触らない）
        setTimeout(() => {
          if (generation === myGeneration) setState("idle");
        }, 600);
      }
    }, 45);
  }

  function clearEsReply() {
    generation++;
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

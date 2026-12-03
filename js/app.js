export function initApp() {
  const historyPanel = document.getElementById("historyPanel");
  const historyOpen = document.getElementById("historyOpen");
  const historyClose = document.getElementById("historyClose");

  if (!historyPanel || !historyOpen || !historyClose) {
    console.error("履歴パネルの要素が見つかりません");
    return;
  }

  historyOpen.addEventListener("click", () => {
    historyPanel.classList.add("open");
  });

  historyClose.addEventListener("click", () => {
    historyPanel.classList.remove("open");
  });
}

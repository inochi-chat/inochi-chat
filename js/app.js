
const historyPanel = document.getElementById("historyPanel");
const historyOpen = document.getElementById("historyOpen");
const historyClose = document.getElementById("historyClose");

historyOpen.addEventListener("click", () => {
  historyPanel.classList.add("open");
});

historyClose.addEventListener("click", () => {
  historyPanel.classList.remove("open");
});

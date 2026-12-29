
export function initCyberDashboard() {
  const panel = document.querySelector(".daily-tools-panel");

  if (!panel) {
    console.warn("サイバーダッシュボードが見つかりません。");
    return;
  }

  // ショートカットボタン
  document.querySelectorAll(".cyber-shortcuts [data-target]").forEach(button => {
    button.addEventListener("click", () => {
      const targetId = button.dataset.target;
      const target = document.getElementById(targetId);

      if (!target) {
        console.warn("移動先が見つかりません:", targetId);
        return;
      }

      target.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    });
  });

  // 保存データから件数を読み込む
  function readData(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value)
        ? value.filter(item => item && typeof item === "object")
        : [];
    } catch {
      return [];
    }
  }

  function updateSummary() {
    const todos = readData("inochi_todos");
    const shopping = readData("inochi_shopping");
    const events = readData("inochi_events");

    const todoCount = todos.filter(item => !item.done).length;
    const shoppingCount = shopping.filter(item => !item.done).length;
    const eventCount = events.length;

    const todoElement = document.getElementById("cyberTodoCount");
    const shoppingElement = document.getElementById("cyberShoppingCount");
    const eventElement = document.getElementById("cyberEventCount");

    if (todoElement) todoElement.textContent = todoCount;
    if (shoppingElement) shoppingElement.textContent = shoppingCount;
    if (eventElement) eventElement.textContent = eventCount;
  }

  // AIや他の機能からの更新にも対応
  window.addEventListener("inochi-data-change", updateSummary);
  window.addEventListener("storage", updateSummary);

  // 同じ画面内での追加・削除も反映
  updateSummary();
  // 変更通知で即時更新されるので、定期確認は保険としてゆっくりに
  setInterval(() => {
    if (!document.hidden) updateSummary();
  }, 10000);

  console.log("サイバーダッシュボード起動完了");
}

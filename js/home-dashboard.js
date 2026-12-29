
export function initHomeDashboard() {
  const $ = id => document.getElementById(id);

  const clock = $("homeClock");
  const dateLabel = $("homeDate");
  const eventsArea = $("homeEvents");
  const todosArea = $("homeTodos");
  const openButton = $("homeOpenDaily");

  if (!clock || !dateLabel || !eventsArea || !todosArea) {
    console.warn("ホームダッシュボードのHTMLが見つかりません。");
    return;
  }

  function loadData(key) {
    try {
      const data = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(data)
        ? data.filter(item => item && typeof item === "object")
        : [];
    } catch {
      return [];
    }
  }

  function todayString() {
    const now = new Date();
    const pad = n => String(n).padStart(2, "0");

    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  function updateClock() {
    const now = new Date();

    clock.textContent = now.toLocaleTimeString("ja-JP", {
      hour: "2-digit",
      minute: "2-digit"
    });

    dateLabel.textContent = now.toLocaleDateString("ja-JP", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "short"
    });
  }

  function showEmpty(element, message) {
    element.textContent = message;
  }

  function updateLists() {
    const today = todayString();

    const events = loadData("inochi_events")
      .filter(item => item.date === today)
      .sort((a, b) =>
        String(a.time || "").localeCompare(String(b.time || ""))
      );

    const todos = loadData("inochi_todos")
      .filter(item => !item.done)
      .sort((a, b) => {
        if (!a.due) return 1;
        if (!b.due) return -1;
        return String(a.due).localeCompare(String(b.due));
      });

    eventsArea.replaceChildren();

    if (!events.length) {
      showEmpty(eventsArea, "今日は予定なし ✨");
    } else {
      events.slice(0, 3).forEach(event => {
        const row = document.createElement("div");
        row.className = "home-info-item";

        const time = document.createElement("span");
        time.className = "home-info-time";
        time.textContent = event.time || "終日";

        const title = document.createElement("span");
        title.textContent = event.title;

        row.append(time, title);
        eventsArea.appendChild(row);
      });

      if (events.length > 3) {
        const more = document.createElement("small");
        more.textContent = `ほか ${events.length - 3} 件`;
        eventsArea.appendChild(more);
      }
    }

    todosArea.replaceChildren();

    if (!todos.length) {
      showEmpty(todosArea, "ToDoは全部完了！ 🎉");
    } else {
      todos.slice(0, 3).forEach(todo => {
        const row = document.createElement("div");
        row.className = "home-info-item";

        const marker = document.createElement("span");
        marker.className = "home-todo-marker";
        marker.textContent = "◇";

        const title = document.createElement("span");
        title.textContent = todo.title;

        row.append(marker, title);
        todosArea.appendChild(row);
      });

      if (todos.length > 3) {
        const more = document.createElement("small");
        more.textContent = `ほか ${todos.length - 3} 件`;
        todosArea.appendChild(more);
      }
    }
  }

  openButton?.addEventListener("click", () => {
    const dailyButton = $("dailyToolsButton");
    const dailyOverlay = $("dailyToolsOverlay");

    if (!dailyButton || !dailyOverlay) return;

    if (!dailyOverlay.classList.contains("open")) {
      dailyButton.click();
    }

    setTimeout(() => {
      $("daily-todo")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }, 300);
  });

  function refresh() {
    updateClock();
    updateLists();
  }

  refresh();

  // 時計は分表示なので頻繁な更新は不要。
  // 一覧は変更通知で即時更新し、定期確認は保険としてゆっくりに
  setInterval(() => { if (!document.hidden) updateClock(); }, 15000);
  setInterval(() => { if (!document.hidden) updateLists(); }, 30000);

  window.addEventListener("inochi-data-change", refresh);
  window.addEventListener("storage", refresh);

  console.log("ホームダッシュボード起動完了");
}

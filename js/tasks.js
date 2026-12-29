
export function initTasks() {
  const $ = id => document.getElementById(id);

  const load = (key, fallback) => {
    try {
      const parsed = JSON.parse(localStorage.getItem(key));
      return Array.isArray(parsed)
        ? parsed.filter(item => item && typeof item === "object")
        : fallback;
    } catch {
      return fallback;
    }
  };

  const save = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      window.dispatchEvent(new Event("inochi-data-change"));
      return true;
    } catch (error) {
      console.error(error);
      return false;
    }
  };

  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const makeId = () =>
    `${Date.now()}_${Math.random().toString(36).slice(2)}`;

  let todos = load("inochi_todos", []);
  let shopping = load("inochi_shopping", []);
  let habits = load("inochi_habits", []);
  let reminders = load("inochi_reminders", []);

  // =========================
  // 共通
  // =========================

  function status(id, message) {
    const element = $(id);
    if (element) element.textContent = message;
  }

  function makeButton(label, className, callback) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.className = className;
    button.addEventListener("click", callback);
    return button;
  }

  // =========================
  // TODO
  // =========================

  function renderTodos() {
    const list = $("todoList");
    list.innerHTML = "";

    if (!todos.length) {
      const empty = document.createElement("p");
      empty.className = "daily-empty";
      empty.textContent = "ToDoはまだありません。";
      list.appendChild(empty);
      return;
    }

    todos.forEach(todo => {
      const item = document.createElement("div");
      item.className = "task-item";

      const label = document.createElement("label");
      label.className = "task-check";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = !!todo.done;

      checkbox.addEventListener("change", () => {
        todo.done = checkbox.checked;
        const saved = save("inochi_todos", todos);
        renderTodos();
      });

      const text = document.createElement("span");
      text.textContent = todo.title;

      if (todo.done) text.classList.add("task-completed");

      label.append(checkbox, text);

      const detail = document.createElement("small");
      detail.textContent = todo.due
        ? `期限：${todo.due}`
        : "期限なし";

      const remove = makeButton("削除", "task-delete", () => {
        todos = todos.filter(item => item.id !== todo.id);
        save("inochi_todos", todos);
        renderTodos();
      });

      item.append(label, detail, remove);
      list.appendChild(item);
    });
  }

  $("todoForm").addEventListener("submit", event => {
    event.preventDefault();

    const title = $("todoTitle").value.trim();
    const due = $("todoDue").value;

    if (!title) return;

    todos.push({
      id: makeId(),
      title,
      due,
      done: false,
      createdAt: Date.now()
    });

    save("inochi_todos", todos);

    $("todoTitle").value = "";
    $("todoDue").value = "";

    status("todoStatus", saved ? "ToDoを追加しました。"
      : "保存できませんでした。容量を確認してね。");
    renderTodos();
  });

  renderTodos();

  // =========================
  // SHOPPING MEMO
  // =========================

  function renderShopping() {
    const list = $("shoppingList");
    list.innerHTML = "";

    if (!shopping.length) {
      const empty = document.createElement("p");
      empty.className = "daily-empty";
      empty.textContent = "買い物メモは空です。";
      list.appendChild(empty);
      return;
    }

    shopping.forEach(item => {
      const row = document.createElement("div");
      row.className = "task-item";

      const label = document.createElement("label");
      label.className = "task-check";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = !!item.done;

      checkbox.addEventListener("change", () => {
        item.done = checkbox.checked;
        const saved = save("inochi_shopping", shopping);
        renderShopping();
      });

      const name = document.createElement("span");
      name.textContent = item.name;

      if (item.done) name.classList.add("task-completed");

      label.append(checkbox, name);

      const remove = makeButton("削除", "task-delete", () => {
        shopping = shopping.filter(x => x.id !== item.id);
        save("inochi_shopping", shopping);
        renderShopping();
      });

      row.append(label, remove);
      list.appendChild(row);
    });
  }

  $("shoppingForm").addEventListener("submit", event => {
    event.preventDefault();

    const name = $("shoppingName").value.trim();
    if (!name) return;

    shopping.push({
      id: makeId(),
      name,
      done: false
    });

    save("inochi_shopping", shopping);

    $("shoppingName").value = "";
    status("shoppingStatus", saved ? "買い物メモに追加しました。"
      : "保存できませんでした。容量を確認してね。");
    renderShopping();
  });

  $("shoppingClearDone").addEventListener("click", () => {
    shopping = shopping.filter(item => !item.done);
    save("inochi_shopping", shopping);
    renderShopping();
    status("shoppingStatus", "チェック済み項目を整理しました。");
  });

  renderShopping();

  // =========================
  // HABITS
  // =========================

  function renderHabits() {
    const list = $("habitList");
    list.innerHTML = "";

    const date = today();

    if (!habits.length) {
      const empty = document.createElement("p");
      empty.className = "daily-empty";
      empty.textContent = "習慣を登録してみよう。";
      list.appendChild(empty);
      return;
    }

    habits.forEach(habit => {
      const row = document.createElement("div");
      row.className = "task-item";

      const label = document.createElement("label");
      label.className = "task-check";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      if (!habit.records || typeof habit.records !== "object"
          || Array.isArray(habit.records)) {
        habit.records = {};
      }
      checkbox.checked = !!habit.records[date];

      checkbox.addEventListener("change", () => {

        if (checkbox.checked) {
          habit.records[date] = true;
        } else {
          delete habit.records[date];
        }

        const saved = save("inochi_habits", habits);
        renderHabits();
      });

      const name = document.createElement("span");
      name.textContent = habit.name;

      label.append(checkbox, name);

      const count = Object.values(habit.records || {})
        .filter(Boolean).length;

      const detail = document.createElement("small");
      detail.textContent = `達成記録：${count}日`;

      const remove = makeButton("削除", "task-delete", () => {
        habits = habits.filter(x => x.id !== habit.id);
        save("inochi_habits", habits);
        renderHabits();
      });

      row.append(label, detail, remove);
      list.appendChild(row);
    });
  }

  $("habitForm").addEventListener("submit", event => {
    event.preventDefault();

    const name = $("habitName").value.trim();
    if (!name) return;

    habits.push({
      id: makeId(),
      name,
      records: {}
    });

    save("inochi_habits", habits);

    $("habitName").value = "";
    status("habitStatus", saved ? "習慣を登録しました。"
      : "保存できませんでした。容量を確認してね。");
    renderHabits();
  });

  renderHabits();

  // =========================
  // REMINDERS
  // =========================

  function renderReminders() {
    const list = $("reminderList");
    list.innerHTML = "";

    if (!reminders.length) {
      const empty = document.createElement("p");
      empty.className = "daily-empty";
      empty.textContent = "リマインダーはありません。";
      list.appendChild(empty);
      return;
    }

    reminders
      .slice()
      .sort((a, b) => String(a.at || "").localeCompare(String(b.at || "")))
      .forEach(reminder => {
        const row = document.createElement("div");
        row.className = "task-item";

        const info = document.createElement("div");
        info.className = "task-reminder-info";

        const title = document.createElement("strong");
        title.textContent = reminder.title;

        const time = document.createElement("small");
        time.textContent = String(reminder.at || "").replace("T", " ");

        const state = document.createElement("small");
        state.textContent = reminder.fired
          ? "通知済み"
          : "待機中";

        info.append(title, time, state);

        const remove = makeButton("削除", "task-delete", () => {
          reminders = reminders.filter(x => x.id !== reminder.id);
          const saved = save("inochi_reminders", reminders);
          renderReminders();
        });

        row.append(info, remove);
        list.appendChild(row);
      });
  }

  $("reminderForm").addEventListener("submit", event => {
    event.preventDefault();

    const title = $("reminderTitle").value.trim();
    const at = $("reminderAt").value;

    if (!title || !at) {
      status("reminderStatus", "内容と日時を入力してください。");
      return;
    }

    if (new Date(at).getTime() <= Date.now()) {
      status("reminderStatus", "未来の日時を指定してください。");
      return;
    }

    reminders.push({
      id: makeId(),
      title,
      at,
      fired: false
    });

    save("inochi_reminders", reminders);

    $("reminderTitle").value = "";
    $("reminderAt").value = "";

    status("reminderStatus", saved ? "リマインダーを登録しました。"
      : "保存できませんでした。容量を確認してね。");
    renderReminders();
  });

  function notifyReminder(reminder) {
    status("reminderStatus", `🔔 ${reminder.title}`);

    try {
      const AudioContext =
        window.AudioContext || window.webkitAudioContext;

      if (AudioContext) {
        const context = new AudioContext();
        const oscillator = context.createOscillator();
        const gain = context.createGain();

        oscillator.frequency.value = 880;
        gain.gain.value = 0.18;

        oscillator.connect(gain);
        gain.connect(context.destination);

        oscillator.start();
        oscillator.stop(context.currentTime + 0.5);

        setTimeout(() => context.close().catch(() => {}), 800);
      }
    } catch (error) {
      console.warn("通知音を再生できません:", error);
    }

    if ("Notification" in window &&
        Notification.permission === "granted") {
      try {
        new Notification("イノチチャットのリマインダー", {
          body: String(reminder.title || "")
        });
      } catch { /* 表示と音だけでも知らせる */ }
    }

    renderReminders();
  }

  function checkReminders() {
    const now = Date.now();
    let changed = false;

    reminders.forEach(reminder => {
      if (reminder.fired) return;

      if (new Date(reminder.at).getTime() <= now) {
        reminder.fired = true;
        changed = true;
        notifyReminder(reminder);
      }
    });

    if (changed) {
      save("inochi_reminders", reminders);
    }
  }

  $("reminderPermission").addEventListener("click", async () => {
    if (!("Notification" in window)) {
      status("reminderStatus", "このブラウザは通知に対応していません。");
      return;
    }

    try {
      const permission = await Notification.requestPermission();

      status(
        "reminderStatus",
        permission === "granted"
          ? "通知を許可しました。"
          : "通知は許可されませんでした。"
      );
    } catch {
      status("reminderStatus", "通知の許可を取得できませんでした。");
    }
  });

  renderReminders();
  checkReminders();

  const reminderInterval = setInterval(checkReminders, 5000);

  window.addEventListener("beforeunload", () => {
    clearInterval(reminderInterval);
  });
  
  // AIからの変更を画面に反映
  window.addEventListener("inochi-data-change", () => {
    todos = load("inochi_todos", []);
    shopping = load("inochi_shopping", []);
    habits = load("inochi_habits", []);
    reminders = load("inochi_reminders", []);

    renderTodos();
    renderShopping();
    renderHabits();
    renderReminders();
  });

}


function getDateText(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);

  const pad = n => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function read(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key));
    return Array.isArray(parsed)
      ? parsed.filter(item => item && typeof item === "object")
      : [];
  } catch {
    return [];
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new Error(
      "保存容量がいっぱいで登録できませんでした。" +
      "不要なデータを整理してね。");
  }
  window.dispatchEvent(new Event("inochi-data-change"));
}

function makeId() {
  return `${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function extractDate(text) {
  if (text.includes("明後日")) return getDateText(2);
  if (text.includes("明日")) return getDateText(1);
  if (text.includes("今日")) return getDateText(0);

  const match = text.match(/(\d{1,2})月(\d{1,2})日/);
  if (match) {
    const month = Number(match[1]);
    const day = Number(match[2]);
    const year = new Date().getFullYear();
    // 13月40日のような存在しない日付は受け付けない
    const check = new Date(year, month - 1, day);
    if (check.getMonth() !== month - 1 || check.getDate() !== day) {
      return null;
    }
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  return null;
}

function extractTime(text) {
  const match = text.match(/(\d{1,2})時(?:(\d{1,2})分)?/);
  if (!match) return "";
  const hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  if (hour > 23 || minute > 59) return "";

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function cleanTitle(text) {
  return text
    .replace(/明後日|明日|今日/g, "")
    .replace(/\d{1,2}月\d{1,2}日/g, "")
    .replace(/\d{1,2}時(?:(?:\d{1,2})分)?/g, "")
    .replace(/予定に|予定を|予定|追加して|追加|登録して|登録|入れて|入れといて|リマインドして|リマインダーに|リマインダー|ToDoに|タスクに|買い物メモに|買い物リストに|ToDo|タスク|買い物メモ|買い物リスト|を|に|して|ください|お願い/g, "")
    .replace(/[「」『』]/g, "")
    .trim();
}

export function handleLocalCommand(text) {
  const message = String(text ?? "").trim();

  // 予定の確認
  if (/予定.*(教えて|確認|見せて|ある)|スケジュール.*(教えて|確認)/.test(message)) {
    const date = extractDate(message) || getDateText(0);
    const events = read("inochi_events")
      .filter(item => item.date === date)
      .sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));

    if (!events.length) {
      return `${date} の予定はありません。`;
    }

    return `${date} の予定だよ。\n` +
      events.map(item => `・${item.time || "時間指定なし"} ${item.title}`).join("\n");
  }

  // 予定の追加
  if (/予定.*(追加|登録|入れて)|予定に/.test(message)) {
    const date = extractDate(message);
    const time = extractTime(message);
    const title = cleanTitle(message);

    if (!date) {
      return "予定を追加する日付を教えてね。「明日の15時に病院」のように言ってね。";
    }

    if (!title) {
      return "予定の内容を教えてね。";
    }

    const events = read("inochi_events");
    events.push({
      id: makeId(),
      title,
      date,
      time
    });

    write("inochi_events", events);
    return `${date} ${time || ""} に「${title}」を予定に追加したよ！`;
  }

  // ToDoの追加
  if (/ToDo|タスク/.test(message) && /(追加|登録|入れて)/.test(message)) {
    const title = cleanTitle(message);
    if (!title) return "追加するToDoの内容を教えてね。";

    const todos = read("inochi_todos");
    todos.push({
      id: makeId(),
      title,
      due: "",
      done: false,
      createdAt: Date.now()
    });

    write("inochi_todos", todos);
    return `ToDoに「${title}」を追加したよ！`;
  }

  // 買い物メモの追加
  if (/買い物/.test(message) && /(追加|登録|入れて|買うもの)/.test(message)) {
    const name = cleanTitle(message);
    if (!name) return "買い物メモに追加する品物を教えてね。";

    const shopping = read("inochi_shopping");
    shopping.push({
      id: makeId(),
      name,
      done: false
    });

    write("inochi_shopping", shopping);
    return `買い物メモに「${name}」を追加したよ！`;
  }

  // ToDoの確認
  if (/ToDo|タスク/.test(message) && /(確認|教えて|見せて|一覧)/.test(message)) {
    const todos = read("inochi_todos").filter(item => !item.done);

    if (!todos.length) return "未完了のToDoはないよ。";

    return "残っているToDoだよ。\n" +
      todos.map(item => `・${item.title}${item.due ? `（期限：${item.due}）` : ""}`).join("\n");
  }

  // 買い物メモの確認
  if (/買い物/.test(message) && /(確認|教えて|見せて|一覧)/.test(message)) {
    const items = read("inochi_shopping").filter(item => !item.done);

    if (!items.length) return "買い物メモは空だよ。";

    return "買うものはこれだよ。\n" +
      items.map(item => `・${item.name}`).join("\n");
  }

  // 習慣の確認
  if (/習慣/.test(message) && /(確認|教えて|チェック|一覧)/.test(message)) {
    const habits = read("inochi_habits");
    const today = getDateText();

    if (!habits.length) return "まだ習慣が登録されていないよ。";

    return "今日の習慣チェックだよ。\n" +
      habits.map(item =>
        `${item.records?.[today] ? "☑" : "□"} ${item.name}`
      ).join("\n");
  }

  // リマインダー追加
  if (/リマインド|リマインダー/.test(message)) {
    const date = extractDate(message);
    const time = extractTime(message);
    const title = cleanTitle(message);

    if (!date || !time) {
      return "日時を教えてね。「明日の9時に病院をリマインドして」のように言ってね。";
    }

    if (!title) return "何をリマインドするか教えてね。";

    const at = `${date}T${time}`;

    if (new Date(at).getTime() <= Date.now()) {
      return "その日時は過ぎているみたい。未来の日時を指定してね。";
    }

    const reminders = read("inochi_reminders");
    reminders.push({
      id: makeId(),
      title,
      at,
      fired: false
    });

    write("inochi_reminders", reminders);
    return `${date} ${time} に「${title}」をリマインダーに登録したよ！`;
  }

  return null;
}


export function initDailyTools() {
  const $ = id => document.getElementById(id);

  const overlay = $("dailyToolsOverlay");
  const openButton = $("dailyToolsButton");
  const closeButton = $("dailyToolsClose");

  if (!overlay || !openButton || !closeButton) {
    console.error("日常機能のHTMLが見つかりません。");
    return;
  }

  const pad = n => String(n).padStart(2, "0");

  const localDate = date => {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  };

  const today = new Date();

  let shownYear = today.getFullYear();
  let shownMonth = today.getMonth();
  let selectedDate = localDate(today);

  let timerInterval = null;
  let timerRemaining = 5 * 60;
  let timerEndAt = null;

  let stopwatchInterval = null;
  let stopwatchStartedAt = null;
  let stopwatchElapsed = 0;

  let alarmInterval = null;
  let lastAlarmMinute = "";

  let events = loadJSON("inochi_events", []);
  let alarm = loadJSON("inochi_alarm", {
    enabled: false,
    time: "07:00"
  });

  function loadJSON(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      const parsed = value ? JSON.parse(value) : fallback;
      // 保存データの形が崩れていても画面を止めない
      if (Array.isArray(fallback)) {
        return Array.isArray(parsed)
          ? parsed.filter(item => item && typeof item === "object")
          : fallback;
      }
      return parsed && typeof parsed === "object"
        ? { ...fallback, ...parsed }
        : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      window.dispatchEvent(new Event("inochi-data-change"));
      return true;
    } catch (error) {
      console.error(error);
      return false;
    }
  }

  function showStatus(id, message) {
    const element = $(id);
    if (element) element.textContent = message;
  }

  // 画面を開閉
  openButton.addEventListener("click", () => {
    overlay.classList.add("open");
    updateClock();
    renderCalendar();
  });

  closeButton.addEventListener("click", () => {
    overlay.classList.remove("open");
  });

  overlay.addEventListener("click", event => {
    if (event.target === overlay) {
      overlay.classList.remove("open");
    }
  });

  // 時計
  function updateClock() {
    const now = new Date();

    $("dailyClock").textContent =
      `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    $("dailyDate").textContent =
      `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;

    const week = ["日", "月", "火", "水", "木", "金", "土"];

    $("dailyWeekday").textContent =
      `${week[now.getDay()]}曜日`;
  }

  updateClock();
  setInterval(() => {
    // 閉じている・見えていない間は時計を更新しない
    if (!document.hidden && overlay.classList.contains("open")) {
      updateClock();
    }
  }, 1000);

  // アラーム
  $("alarmTime").value = alarm.time;
  $("alarmEnabled").checked = alarm.enabled;

  $("alarmSave").addEventListener("click", () => {
    alarm.time = $("alarmTime").value || "07:00";
    alarm.enabled = $("alarmEnabled").checked;

    saveJSON("inochi_alarm", alarm);

    showStatus(
      "alarmStatus",
      alarm.enabled
        ? `${alarm.time} にアラームを設定しました。`
        : "アラームを停止しました。"
    );
  });

  $("alarmTest").addEventListener("click", () => {
    playAlarmSound();
    showStatus("alarmStatus", "テスト音を再生しました。");
  });

  function playAlarmSound() {
    try {
      const AudioContext =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContext) return;

      const context = new AudioContext();

      [0, 0.35, 0.7].forEach(delay => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();

        oscillator.type = "sine";
        oscillator.frequency.value = 880;

        gain.gain.setValueAtTime(0.0001, context.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(
          0.25,
          context.currentTime + delay + 0.03
        );
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          context.currentTime + delay + 0.25
        );

        oscillator.connect(gain);
        gain.connect(context.destination);

        oscillator.start(context.currentTime + delay);
        oscillator.stop(context.currentTime + delay + 0.3);
      });

      setTimeout(() => context.close().catch(() => {}), 1500);
    } catch (error) {
      console.warn("アラーム音を再生できません:", error);
    }
  }

  function checkAlarm() {
    if (!alarm.enabled) return;

    const now = new Date();
    const currentTime =
      `${pad(now.getHours())}:${pad(now.getMinutes())}`;

    const minuteKey =
      `${localDate(now)}-${currentTime}`;

    if (
      currentTime === alarm.time &&
      minuteKey !== lastAlarmMinute
    ) {
      lastAlarmMinute = minuteKey;
      playAlarmSound();

      showStatus(
        "alarmStatus",
        "⏰ アラームの時刻です！"
      );

      if ("Notification" in window &&
          Notification.permission === "granted") {
        try {
          new Notification("イノチチャット", {
            body: "設定したアラームの時刻です。"
          });
        } catch { /* 通知が出せなくても音と表示は出す */ }
      }
    }
  }

  alarmInterval = setInterval(checkAlarm, 1000);

  $("notificationPermission").addEventListener("click", async () => {
    if (!("Notification" in window)) {
      showStatus("alarmStatus", "このブラウザは通知に対応していません。");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      showStatus(
        "alarmStatus",
        permission === "granted"
          ? "通知を許可しました。"
          : "通知は許可されませんでした。"
      );
    } catch {
      showStatus("alarmStatus", "通知の設定に失敗しました。");
    }
  });

  // タイマー
  function formatTime(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;

    return hours > 0
      ? `${pad(hours)}:${pad(minutes)}:${pad(secs)}`
      : `${pad(minutes)}:${pad(secs)}`;
  }

  function updateTimerDisplay() {
    $("timerDisplay").textContent =
      formatTime(timerRemaining);
  }

  function stopTimerInterval() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function tickTimer() {
    if (timerEndAt === null) return;

    timerRemaining =
      Math.max(0, (timerEndAt - Date.now()) / 1000);

    updateTimerDisplay();

    if (timerRemaining <= 0) {
      stopTimerInterval();
      timerEndAt = null;
      playAlarmSound();
      showStatus("timerStatus", "タイマー終了！");
    }
  }

  $("timerStart").addEventListener("click", () => {
    if (timerInterval) return;

    if (timerRemaining <= 0) {
      const minutes = Number($("timerMinutes").value);
      const seconds = Number($("timerSeconds").value);

      timerRemaining =
        Math.max(0, minutes * 60 + seconds);

      if (timerRemaining <= 0) {
        showStatus("timerStatus", "時間を入力してください。");
        return;
      }
    }

    timerEndAt = Date.now() + timerRemaining * 1000;

    timerInterval = setInterval(tickTimer, 200);

    showStatus("timerStatus", "タイマー動作中");
  });

  $("timerPause").addEventListener("click", () => {
    tickTimer();
    stopTimerInterval();
    timerEndAt = null;

    showStatus("timerStatus", "一時停止中");
  });

  $("timerReset").addEventListener("click", () => {
    stopTimerInterval();
    timerEndAt = null;

    const minutes = Number($("timerMinutes").value) || 0;
    const seconds = Number($("timerSeconds").value) || 0;

    timerRemaining = Math.max(0, minutes * 60 + seconds);

    updateTimerDisplay();
    showStatus("timerStatus", "リセットしました。");
  });

  $("timerMinutes").addEventListener("change", () => {
    if (!timerInterval) {
      timerRemaining =
        Math.max(0, Number($("timerMinutes").value) * 60 +
        Number($("timerSeconds").value));

      updateTimerDisplay();
    }
  });

  $("timerSeconds").addEventListener("change", () => {
    if (!timerInterval) {
      timerRemaining =
        Math.max(0, Number($("timerMinutes").value) * 60 +
        Number($("timerSeconds").value));

      updateTimerDisplay();
    }
  });

  updateTimerDisplay();

  // ストップウォッチ
  function stopwatchValue() {
    return stopwatchElapsed +
      (stopwatchStartedAt
        ? Date.now() - stopwatchStartedAt
        : 0);
  }

  function updateStopwatch() {
    const total = Math.floor(stopwatchValue() / 10);
    const minutes = Math.floor(total / 6000);
    const seconds = Math.floor((total % 6000) / 100);
    const tenths = total % 100;

    $("stopwatchDisplay").textContent =
      `${pad(minutes)}:${pad(seconds)}.${pad(tenths)}`;
  }

  $("stopwatchStart").addEventListener("click", () => {
    if (stopwatchStartedAt !== null) return;

    stopwatchStartedAt = Date.now();
    stopwatchInterval = setInterval(updateStopwatch, 50);
  });

  $("stopwatchPause").addEventListener("click", () => {
    if (stopwatchStartedAt === null) return;

    stopwatchElapsed = stopwatchValue();
    stopwatchStartedAt = null;

    clearInterval(stopwatchInterval);
    stopwatchInterval = null;

    updateStopwatch();
  });

  $("stopwatchReset").addEventListener("click", () => {
    stopwatchElapsed = 0;
    stopwatchStartedAt = null;

    clearInterval(stopwatchInterval);
    stopwatchInterval = null;

    updateStopwatch();
  });

  updateStopwatch();

  // カレンダー
  const monthLabel = $("calendarMonth");
  const calendarGrid = $("calendarGrid");
  const eventList = $("eventList");

  function renderCalendar() {
    monthLabel.textContent =
      `${shownYear}年 ${shownMonth + 1}月`;

    calendarGrid.innerHTML = "";

    const weekdays = ["日", "月", "火", "水", "木", "金", "土"];

    weekdays.forEach(day => {
      const cell = document.createElement("div");
      cell.className = "calendar-weekday";
      cell.textContent = day;
      calendarGrid.appendChild(cell);
    });

    const firstDay =
      new Date(shownYear, shownMonth, 1).getDay();

    const lastDate =
      new Date(shownYear, shownMonth + 1, 0).getDate();

    const previousLastDate =
      new Date(shownYear, shownMonth, 0).getDate();

    for (let i = 0; i < 42; i++) {
      let dayNumber;
      let dateString;
      let outside = false;

      if (i < firstDay) {
        dayNumber = previousLastDate - firstDay + i + 1;
        const d = new Date(shownYear, shownMonth - 1, dayNumber);
        dateString = localDate(d);
        outside = true;
      } else if (i >= firstDay + lastDate) {
        dayNumber = i - firstDay - lastDate + 1;
        const d = new Date(shownYear, shownMonth + 1, dayNumber);
        dateString = localDate(d);
        outside = true;
      } else {
        dayNumber = i - firstDay + 1;
        dateString = localDate(
          new Date(shownYear, shownMonth, dayNumber)
        );
      }

      const day = document.createElement("button");
      day.type = "button";
      day.className = "calendar-day";
      day.textContent = dayNumber;

      if (outside) day.classList.add("outside");

      if (dateString === localDate(new Date())) {
        day.classList.add("today");
      }

      if (dateString === selectedDate) {
        day.classList.add("selected");
      }

      if (events.some(event => event.date === dateString)) {
        day.classList.add("has-event");
      }

      day.addEventListener("click", () => {
        selectedDate = dateString;

        const selected = new Date(`${dateString}T12:00:00`);
        shownYear = selected.getFullYear();
        shownMonth = selected.getMonth();

        renderCalendar();
        renderEvents();
      });

      calendarGrid.appendChild(day);
    }

    renderEvents();
  }

  $("calendarPrev").addEventListener("click", () => {
    shownMonth--;

    if (shownMonth < 0) {
      shownMonth = 11;
      shownYear--;
    }

    renderCalendar();
  });

  $("calendarNext").addEventListener("click", () => {
    shownMonth++;

    if (shownMonth > 11) {
      shownMonth = 0;
      shownYear++;
    }

    renderCalendar();
  });

  $("calendarToday").addEventListener("click", () => {
    const now = new Date();

    shownYear = now.getFullYear();
    shownMonth = now.getMonth();
    selectedDate = localDate(now);

    renderCalendar();
  });

  // 予定の追加・編集・削除
  function renderEvents() {
    eventList.innerHTML = "";

    const dayEvents = events
      .filter(event => event.date === selectedDate)
      .sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));

    $("selectedDateLabel").textContent =
      `${selectedDate} の予定`;

    if (!dayEvents.length) {
      const empty = document.createElement("p");
      empty.className = "daily-empty";
      empty.textContent = "この日の予定はありません。";
      eventList.appendChild(empty);
      return;
    }

    dayEvents.forEach(event => {
      const item = document.createElement("div");
      item.className = "daily-event";

      const info = document.createElement("div");
      info.className = "daily-event-info";

      const title = document.createElement("strong");
      title.textContent = event.title;

      const time = document.createElement("span");
      time.textContent = event.time || "時間指定なし";

      info.append(title, time);

      const actions = document.createElement("div");
      actions.className = "daily-event-actions";

      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "編集";
      edit.addEventListener("click", () => {
        $("eventTitle").value = event.title;
        $("eventTime").value = event.time || "";
        $("eventDate").value = event.date;
        $("eventEditId").value = event.id;
        showStatus("eventStatus", "予定を編集しています。");
      });

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "削除";
      remove.addEventListener("click", () => {
        events = events.filter(item => item.id !== event.id);
        if (!saveJSON("inochi_events", events)) {
          showStatus("eventStatus", "削除を保存できませんでした。");
        }
        renderCalendar();
      });

      actions.append(edit, remove);
      item.append(info, actions);
      eventList.appendChild(item);
    });
  }

  $("eventDate").value = selectedDate;

  $("eventForm").addEventListener("submit", event => {
    event.preventDefault();

    const title = $("eventTitle").value.trim();
    const date = $("eventDate").value;
    const time = $("eventTime").value;
    const editId = $("eventEditId").value;

    if (!title || !date) {
      showStatus("eventStatus", "予定名と日付を入力してください。");
      return;
    }

    if (editId && !events.some(item => item.id === editId)) {
      showStatus("eventStatus",
        "編集中の予定が見つかりませんでした。");
      $("eventEditId").value = "";
      return;
    }

    if (editId) {
      events = events.map(item =>
        item.id === editId
          ? { ...item, title, date, time }
          : item
      );
    } else {
      events.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2)}`,
        title,
        date,
        time
      });
    }

    if (!saveJSON("inochi_events", events)) {
      showStatus("eventStatus", "保存できませんでした。");
      return;
    }

    selectedDate = date;

    const selected = new Date(`${date}T12:00:00`);
    shownYear = selected.getFullYear();
    shownMonth = selected.getMonth();

    $("eventTitle").value = "";
    $("eventTime").value = "";
    $("eventEditId").value = "";
    $("eventDate").value = selectedDate;

    showStatus("eventStatus", "予定を保存しました。");
    renderCalendar();
  });

  $("eventCancelEdit").addEventListener("click", () => {
    $("eventTitle").value = "";
    $("eventTime").value = "";
    $("eventEditId").value = "";
    $("eventDate").value = selectedDate;

    showStatus("eventStatus", "編集を取り消しました。");
  });

  renderCalendar();

  // 初期状態のフォーム日付を今日に合わせる
  $("eventDate").value = selectedDate;

  // アプリを閉じるまでアラームを監視
  window.addEventListener("beforeunload", () => {
    stopTimerInterval();
    clearInterval(stopwatchInterval);
    clearInterval(alarmInterval);
  });
  
  // AIからの予定追加をカレンダーに反映
  window.addEventListener("inochi-data-change", () => {
    events = loadJSON("inochi_events", []);
    renderCalendar();
  });

}

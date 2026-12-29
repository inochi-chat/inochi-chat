
import { handleLocalCommand } from "./ai-commands.js?v=2900";
import { showConfirm } from "./confirm-dialog.js?v=2900";

import { initChat } from "./chat.js?v=2900";
import { initVoice } from "./voice.js?v=2900";
import { initSettings } from "./settings.js?v=2900";
import { initVRM } from "./vrm.js?v=2900";
import { initDailyTools } from "./daily-tools.js?v=2900";
import { initTasks } from "./tasks.js?v=2900";
import { initCyberDashboard } from "./cyber-dashboard.js?v=2900";
import { initHomeDashboard } from "./home-dashboard.js?v=2900";

import {
  getSystemPrompt,
  saveSystemPrompt,
  getDefaultPrompt,
  getCurrentCharacter,
  getCharacterName,
  applyCharacterName
} from "./prompt.js?v=2900";

import { initCharacterSettings } from "./character-settings.js?v=2900";

import { createGeminiClient } from "./gemini.js?v=2900";

import {
  loadMemories,
  addMemory,
  deleteMemory,
  clearMemories,
  loadMemorySuggestions,
  addMemorySuggestion,
  removeMemorySuggestion
} from "./memory.js?v=2900";

import {
  loadChatHistory,
  updateHistoryPrompt,
  resetChatHistory,
  getHistoryCharacter
} from "./history.js?v=2900";

import { initEsReply } from "./es-reply.js?v=2900";
import { startEsLoginGreeting } from "./greeting.js?v=2900";
import { initApp } from "./app.js?v=2900";
import { initGameUi } from "./game-ui.js?v=2900";
import { initPolish } from "./polish.js?v=2900";

// 自動挨拶の内部文が履歴に残っていたら先に取り除く
// （HUDの会話数・Lv計算より前にやる）
initPolish();

// 育成ゲーム風UIの土台（下部メニュー等）を先に作る
initGameUi();

// =========================
// ELEMENTS
// =========================

const input = document.getElementById("input");
const send = document.getElementById("send");
const messages = document.getElementById("messages");
const thinking = document.getElementById("thinking");

const settingsButton = document.getElementById("settingsButton");
const settingsOverlay = document.getElementById("settingsOverlay");
const settingsPanel = document.getElementById("settingsPanel");
const settingsClose = document.getElementById("settingsClose");

const voiceToggle = document.getElementById("voiceToggle");

const promptEditor = document.getElementById("promptEditor");
const savePromptButton = document.getElementById("savePromptButton");
const resetPromptButton = document.getElementById("resetPromptButton");
const promptStatus = document.getElementById("promptStatus");

const resetButton = document.getElementById("resetButton");

const characterArea = document.getElementById("characterArea");
const vrmCanvas = document.getElementById("vrmCanvas");
const vrmLoadButton = document.getElementById("vrmLoadButton");
const vrmFileInput = document.getElementById("vrmFileInput");
const pngButton = document.getElementById("pngButton");
const vrmStatus = document.getElementById("vrmStatus");
const vrmDeleteButton = document.getElementById("vrmDeleteButton");
const poseEditButton = document.getElementById("poseEditButton");
const poseEditor = document.getElementById("poseEditor");
const poseCloseButton = document.getElementById("poseCloseButton");
const poseStatus = document.getElementById("poseStatus");

// =========================
// VOICE SETTINGS
// =========================

if (voiceToggle) {
  try {
    voiceToggle.checked =
      localStorage.getItem("voiceEnabled") === "true";
  } catch { /* 読めなければOFFのまま */ }

  voiceToggle.addEventListener("change", () => {
    try {
      localStorage.setItem(
        "voiceEnabled",
        String(voiceToggle.checked)
      );
    } catch { /* 保存できなくても切替は効く */ }
  });
}

// =========================
// SETTINGS
// =========================

const closeSettings = initSettings({
  settingsButton,
  settingsOverlay,
  settingsPanel,
  settingsClose
});

// =========================
// VOICE
// =========================

const playVoice = initVoice(voiceToggle);

// =========================
// PROMPT
// =========================

const CURRENT_CHARACTER = getCurrentCharacter();
// 会話履歴はエス／花火／自作キャラで分ける
const HISTORY_CHARACTER = getHistoryCharacter();
const HISTORY_CHARACTER_NAME =
  HISTORY_CHARACTER === "custom"
    ? (() => {
        try {
          return localStorage.getItem("inochiCharacterName_custom");
        } catch { return null; }
      })() || "自作キャラ"
    : getCharacterName(HISTORY_CHARACTER);
let SYSTEM_PROMPT = getSystemPrompt(CURRENT_CHARACTER);

if (promptEditor) {
  promptEditor.value = SYSTEM_PROMPT;
}

// 名前変更UI（キャラごとに保存）
initCharacterSettings(CURRENT_CHARACTER);

// =========================
// CHAT HISTORY
// =========================

const chatHistory = loadChatHistory(SYSTEM_PROMPT, HISTORY_CHARACTER);

// =========================
// GEMINI WORKER
// =========================

const workerUrl =
  "https://inochi-gemini.0207yokotayu.workers.dev/";

// =========================
// AI USAGE
// =========================

const chatUsageText =
  document.getElementById("chatUsageText");

const chatUsageBar =
  document.getElementById("chatUsageBar");

const chatRemainingText =
  document.getElementById("chatRemainingText");

const voiceUsageText =
  document.getElementById("voiceUsageText");

const voiceUsageBar =
  document.getElementById("voiceUsageBar");

const voiceRemainingText =
  document.getElementById("voiceRemainingText");

const usageUpdatedAt =
  document.getElementById("usageUpdatedAt");

const refreshUsageButton =
  document.getElementById("refreshUsageButton");

let usageLoading = false;
async function loadUsage() {
  if (usageLoading) return;
  if (
    !chatUsageText ||
    !chatUsageBar ||
    !chatRemainingText ||
    !voiceUsageText ||
    !voiceUsageBar ||
    !voiceRemainingText ||
    !usageUpdatedAt
  ) {
    return;
  }

  usageLoading = true;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(workerUrl, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal
    });

    const result = await response.json().catch(() => null);

    if (!response.ok || !result?.success || !result.usage) {
      throw new Error("利用状況を取得できませんでした");
    }

    const usage = result.usage;

    const chats = Number(usage.chats) || 0;
    const chatLimit = Number(usage.chatLimit) || 0;
    const chatsRemaining = Number(usage.chatsRemaining) || 0;

    const voiceChars = Number(usage.voiceChars) || 0;
    const voiceLimit = Number(usage.voiceLimit) || 0;
    const voiceRemaining = Number(usage.voiceRemaining) || 0;

    const chatPercent = chatLimit > 0
      ? Math.min(100, chats / chatLimit * 100)
      : 0;

    const voicePercent = voiceLimit > 0
      ? Math.min(100, voiceChars / voiceLimit * 100)
      : 0;

    chatUsageText.textContent =
      `${chats.toLocaleString()} / ${chatLimit.toLocaleString()}回`;

    chatUsageBar.style.width = `${chatPercent}%`;

    chatRemainingText.textContent =
      `残り ${chatsRemaining.toLocaleString()}回`;

    voiceUsageText.textContent =
      `${voiceChars.toLocaleString()} / ${voiceLimit.toLocaleString()}文字`;

    voiceUsageBar.style.width = `${voicePercent}%`;

    voiceRemainingText.textContent =
      `残り ${voiceRemaining.toLocaleString()}文字`;

    usageUpdatedAt.textContent =
      `更新：${new Date().toLocaleTimeString("ja-JP")}`;

  } catch (error) {
    console.error("AI利用状況エラー:", error);

    chatUsageText.textContent = "取得できません";
    voiceUsageText.textContent = "取得できません";

    chatRemainingText.textContent = "通信状態を確認してね";
    voiceRemainingText.textContent = "通信状態を確認してね";

    usageUpdatedAt.textContent =
      "利用状況の取得に失敗しました";
  } finally {
    clearTimeout(timeoutId);
    usageLoading = false;
  }
}

if (refreshUsageButton) {
  refreshUsageButton.addEventListener("click", loadUsage);
}

if (settingsButton) {
  settingsButton.addEventListener("click", loadUsage);
}

window.addEventListener("inochi-usage-updated", loadUsage);

loadUsage();

// =========================
// GEMINI CLIENT
// =========================

const getAIReply = createGeminiClient({
  workerUrl,
  character: HISTORY_CHARACTER,

  getSystemPrompt: () => {
    const memories = loadMemories();

    const memoryText = memories.length > 0
      ? memories.map(item => `・${item.text}`).join("\n")
      : "まだ記憶はありません。";

    return `${applyCharacterName(SYSTEM_PROMPT, CURRENT_CHARACTER)}

【長期記憶】
以下は過去に保存された情報です。
会話の参考にしてください。
記憶にない情報を勝手に作らないでください。

${memoryText}`;
  },

  chatHistory,
  voiceToggle
});


// =========================
// ES REPLY
// =========================

const {
  showEsReply,
  clearEsReply
} = initEsReply();

// =========================
// CHAT
// =========================

initChat({
  input,
  send,
  messages,
  thinking,
  getAIReply,
  playVoice,
  handleLocalCommand,
  showEsReply,
  chatHistory,
  character: HISTORY_CHARACTER,
  characterName: HISTORY_CHARACTER_NAME
});

// =========================
// PROMPT SAVE
// =========================

if (savePromptButton && promptEditor) {
  savePromptButton.addEventListener("click", () => {
    const newPrompt = promptEditor.value.trim();

    if (!newPrompt) {
      if (promptStatus) promptStatus.textContent = "プロンプトを入力してね。";
      return;
    }

    SYSTEM_PROMPT = newPrompt;

    saveSystemPrompt(SYSTEM_PROMPT, CURRENT_CHARACTER);
    updateHistoryPrompt(
      chatHistory, SYSTEM_PROMPT, HISTORY_CHARACTER);

    if (promptStatus) promptStatus.textContent =
      `${getCharacterName(CURRENT_CHARACTER)}の設定を保存したよ！次の返事から反映されます。`;
  });
}

// =========================
// PROMPT RESET
// =========================

if (resetPromptButton && promptEditor) {
  resetPromptButton.addEventListener("click", () => {
    SYSTEM_PROMPT = getDefaultPrompt(CURRENT_CHARACTER);

    promptEditor.value = SYSTEM_PROMPT;

    saveSystemPrompt(SYSTEM_PROMPT, CURRENT_CHARACTER);
    updateHistoryPrompt(
      chatHistory, SYSTEM_PROMPT, HISTORY_CHARACTER);

    if (promptStatus) promptStatus.textContent =
      "初期設定に戻したよ！";
  });
}

// =========================
// CHAT RESET
// =========================

if (resetButton) {
  resetButton.addEventListener("click", async () => {
    const confirmed = await showConfirm(
      `${HISTORY_CHARACTER_NAME}との会話履歴を消しますか？\n` +
      "ほかのキャラの履歴は残ります。この操作は戻せません。",
      { confirmLabel: "消す" }
    );
    if (!confirmed) return;
    // リセットは今のキャラの履歴だけ
    resetChatHistory({
      chatHistory,
      systemPrompt: SYSTEM_PROMPT,
      messages,
      closeSettings,
      input,
      character: HISTORY_CHARACTER
    });

    clearEsReply();
  });
}


// =========================
// CACHE CLEAR
// =========================

const clearCacheButton =
  document.getElementById("clearCacheButton");

const cacheStatus =
  document.getElementById("cacheStatus");

if (clearCacheButton) {
  clearCacheButton.addEventListener("click", async () => {
    const confirmed = await showConfirm(
      "イノチチャットの一時キャッシュを削除する？\n会話履歴や設定は削除されません。",
      { confirmLabel: "削除する" }
    );

    if (!confirmed) return;

    try {
      if (!("caches" in window)) {
        if (cacheStatus) cacheStatus.textContent =
          "このブラウザではキャッシュ削除に対応していません。";
        return;
      }

      const cacheNames = await caches.keys();

      const appCaches = cacheNames.filter(name =>
        /^inochi([:-]|$)/i.test(name)
      );

      let deletedCount = 0;

      for (const name of appCaches) {
        const deleted = await caches.delete(name);
        if (deleted) deletedCount++;
      }

      if (cacheStatus) cacheStatus.textContent =
        deletedCount > 0
          ? `${deletedCount}個の一時キャッシュを削除しました。`
          : "削除対象の一時キャッシュはありませんでした。";

    } catch (error) {
      console.error("キャッシュ削除エラー:", error);

      if (cacheStatus) cacheStatus.textContent =
        "キャッシュ削除に失敗しました。";
    }
  });
}


// =========================
// VRM
// =========================

initVRM({
  characterArea,
  vrmCanvas,
  vrmLoadButton,
  vrmFileInput,
  pngButton,
  vrmStatus,
  vrmDeleteButton,
  poseEditButton,
  poseEditor,
  poseCloseButton,
  poseStatus,
  closeSettings
});

// =========================
// LOGIN GREETING
// =========================

startEsLoginGreeting({
  thinking,
  getAIReply,
  showEsReply
});

// =========================
// DAILY TOOLS
// =========================

initDailyTools();

initTasks();

initCyberDashboard();

initHomeDashboard();

// =========================
// APP
// =========================

initApp();


// =========================
// LONG TERM MEMORY
// =========================

const memoryInput = document.getElementById("memoryInput");
const addMemoryButton = document.getElementById("addMemoryButton");
const memoryStatus = document.getElementById("memoryStatus");
const memoryList = document.getElementById("memoryList");
const clearMemoriesButton = document.getElementById("clearMemoriesButton");

function renderMemories() {
  if (!memoryList) return;

  const memories = loadMemories();

  memoryList.innerHTML = "";

  if (memories.length === 0) {
    memoryList.textContent = "まだ記憶はありません。";
    return;
  }

  memories.forEach((memory, index) => {
    const item = document.createElement("div");

    item.style.cssText =
      "display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px;margin-top:8px;border-radius:10px;background:rgba(15,19,42,.8);";

    const text = document.createElement("span");
    text.textContent = memory.text;
    text.style.cssText = "flex:1;overflow-wrap:anywhere;";

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "削除";
    button.className = "settings-button-wide danger";
    button.style.cssText = "width:auto;margin:0;padding:8px 12px;";

    button.addEventListener("click", () => {
      deleteMemory(index);
      renderMemories();
      if (memoryStatus) memoryStatus.textContent = "記憶を削除したよ。";
    });

    item.append(text, button);
    memoryList.appendChild(item);
  });
}

if (addMemoryButton && memoryInput) {
  addMemoryButton.addEventListener("click", () => {
    const value = memoryInput.value.trim();

    if (!value) {
      if (memoryStatus) {
        memoryStatus.textContent = "覚えてほしいことを入力してね。";
      }
      return;
    }

    const beforeCount = loadMemories().length;

    const memories = addMemory(value);

    memoryInput.value = "";

    if (memoryStatus) memoryStatus.textContent =
      memories.length > beforeCount
        ? `${HISTORY_CHARACTER_NAME}が覚えたよ！`
        : "その内容はすでに記憶しているよ。";

    renderMemories();
  });
}

if (clearMemoriesButton) {
  clearMemoriesButton.addEventListener("click", async () => {
    const confirmed = await showConfirm(
      "保存した長期記憶をすべて削除する？\nこの操作は戻せません。",
      { confirmLabel: "削除する" }
    );

    if (!confirmed) return;

    clearMemories();

    if (memoryStatus) {
      memoryStatus.textContent = "すべての記憶を削除したよ。";
    }

    renderMemories();
  });
}

renderMemories();

// =========================
// MEMORY SUGGESTIONS
// =========================

const memorySuggestionList =
  document.getElementById("memorySuggestionList");

function renderMemorySuggestions() {
  if (!memorySuggestionList) return;

  const suggestions = loadMemorySuggestions(HISTORY_CHARACTER);

  memorySuggestionList.innerHTML = "";

  if (suggestions.length === 0) {
    memorySuggestionList.textContent =
      "まだ記憶候補はありません。";
    return;
  }

  suggestions.forEach((suggestion, index) => {
    const item = document.createElement("div");

    item.style.cssText =
      "padding:12px;margin-top:8px;border-radius:10px;background:rgba(15,19,42,.8);";

    const text = document.createElement("div");
    text.textContent = suggestion;
    text.style.cssText =
      "overflow-wrap:anywhere;margin-bottom:10px;";

    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.textContent = "記憶に登録";
    saveButton.className = "settings-button-wide";

    saveButton.addEventListener("click", () => {
      addMemory(suggestion);
      removeMemorySuggestion(index, HISTORY_CHARACTER);
      renderMemories();
      renderMemorySuggestions();

      if (memoryStatus) {
        memoryStatus.textContent = "記憶に登録したよ！";
      }
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "今回は登録しない";
    deleteButton.className = "settings-button-wide danger";

    deleteButton.addEventListener("click", () => {
      removeMemorySuggestion(index, HISTORY_CHARACTER);
      renderMemorySuggestions();
    });

    item.append(text, saveButton, deleteButton);
    memorySuggestionList.appendChild(item);
  });
}

renderMemorySuggestions();

console.log("イノチチャット起動完了");

// =========================
// 瞬き（安全読み込み）
// blink.js の読み込みに失敗しても、
// 他の機能が止まらないように最後に読み込む
// =========================

import("./blink.js?v=2900")
  .then(({ initBlink }) => initBlink())
  .catch(error => {
    console.warn("瞬きを読み込めませんでした:", error);
  });

import("./parts-player.js?v=2900")
  .then(({ initPartsPlayer }) => initPartsPlayer())
  .catch(error => {
    console.warn("追加機能を読み込めませんでした:", error);
  });

import("./background.js?v=2900")
  .then(({ initBackground }) => initBackground())
  .catch(error => {
    console.warn("追加機能を読み込めませんでした:", error);
  });

import("./ui-tweaks.js?v=2900")
  .then(({ initUiTweaks }) => initUiTweaks())
  .catch(error => {
    console.warn("追加機能を読み込めませんでした:", error);
  });

import("./features-all.js?v=2900")
  .then(({ initializeFeaturesAll }) => initializeFeaturesAll())
  .catch(error => {
    console.warn("追加機能を読み込めませんでした:", error);
  });

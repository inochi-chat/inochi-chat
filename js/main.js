
import * as THREE from "three";

import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { handleLocalCommand } from "./ai-commands.js";

import {
  VRMLoaderPlugin,
  VRMUtils
} from "@pixiv/three-vrm";

import { initChat } from "./chat.js";
import { initVoice } from "./voice.js";
import { initBlink } from "./blink.js";
import { initSettings } from "./settings.js";
import { initVRM } from "./vrm.js";
import { initDailyTools } from "./daily-tools.js";
import { initTasks } from "./tasks.js";
import { initCyberDashboard } from "./cyber-dashboard.js";
import { initHomeDashboard } from "./home-dashboard.js";

import {
  getSystemPrompt,
  saveSystemPrompt,
  DEFAULT_SYSTEM_PROMPT
} from "./prompt.js";

import { createGeminiClient } from "./gemini.js";

import {
  loadMemories,
  addMemory,
  deleteMemory,
  clearMemories,
  loadMemorySuggestions,
  addMemorySuggestion,
  removeMemorySuggestion
} from "./memory.js";

import {
  loadChatHistory,
  updateHistoryPrompt,
  resetChatHistory
} from "./history.js";

import { initEsReply } from "./es-reply.js";
import { startEsLoginGreeting } from "./greeting.js";
import { initApp } from "./app.js";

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
  const savedVoice = localStorage.getItem("voiceEnabled");
  voiceToggle.checked = savedVoice === "true";

  voiceToggle.addEventListener("change", () => {
    localStorage.setItem(
      "voiceEnabled",
      String(voiceToggle.checked)
    );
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
initBlink();

// =========================
// PROMPT
// =========================

let SYSTEM_PROMPT = getSystemPrompt();

if (promptEditor) {
  promptEditor.value = SYSTEM_PROMPT;
}

// =========================
// CHAT HISTORY
// =========================

const chatHistory = loadChatHistory(SYSTEM_PROMPT);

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

async function loadUsage() {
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

  try {
    const response = await fetch(workerUrl, {
      method: "GET",
      cache: "no-store"
    });

    const result = await response.json();

    if (!response.ok || !result.success || !result.usage) {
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

  getSystemPrompt: () => {
    const memories = loadMemories();

    const memoryText = memories.length > 0
      ? memories.map(item => `・${item.text}`).join("\n")
      : "まだ記憶はありません。";

    return `${SYSTEM_PROMPT}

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
  chatHistory
});

// =========================
// PROMPT SAVE
// =========================

if (savePromptButton) {
  savePromptButton.addEventListener("click", () => {
    const newPrompt = promptEditor.value.trim();

    if (!newPrompt) {
      promptStatus.textContent = "プロンプトを入力してね。";
      return;
    }

    SYSTEM_PROMPT = newPrompt;

    saveSystemPrompt(SYSTEM_PROMPT);
    updateHistoryPrompt(chatHistory, SYSTEM_PROMPT);

    promptStatus.textContent =
      "保存したよ！次の返事から反映されるぜ。";
  });
}

// =========================
// PROMPT RESET
// =========================

if (resetPromptButton) {
  resetPromptButton.addEventListener("click", () => {
    SYSTEM_PROMPT = DEFAULT_SYSTEM_PROMPT;

    promptEditor.value = SYSTEM_PROMPT;

    saveSystemPrompt(SYSTEM_PROMPT);
    updateHistoryPrompt(chatHistory, SYSTEM_PROMPT);

    promptStatus.textContent =
      "初期設定に戻したよ！";
  });
}

// =========================
// CHAT RESET
// =========================

if (resetButton) {
  resetButton.addEventListener("click", () => {
    resetChatHistory({
      chatHistory,
      systemPrompt: SYSTEM_PROMPT,
      messages,
      closeSettings,
      input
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
    const confirmed = window.confirm(
      "イノチチャットの一時キャッシュを削除する？\n会話履歴や設定は削除されません。"
    );

    if (!confirmed) return;

    try {
      if (!("caches" in window)) {
        cacheStatus.textContent =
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

      cacheStatus.textContent =
        deletedCount > 0
          ? `${deletedCount}個の一時キャッシュを削除しました。`
          : "削除対象の一時キャッシュはありませんでした。";

    } catch (error) {
      console.error("キャッシュ削除エラー:", error);

      cacheStatus.textContent =
        "キャッシュ削除に失敗しました。";
    }
  });
}


// =========================
// VRM
// =========================

initVRM({
  THREE,
  GLTFLoader,
  VRMLoaderPlugin,
  VRMUtils,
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
      memoryStatus.textContent = "記憶を削除したよ。";
    });

    item.append(text, button);
    memoryList.appendChild(item);
  });
}

// =========================
// MEMORY SUGGESTIONS
// =========================

const memorySuggestionList =
  document.getElementById("memorySuggestionList");

function renderMemorySuggestions() {
  if (!memorySuggestionList) return;

  const suggestions = loadMemorySuggestions();

  memorySuggestionList.innerHTML = "";

  if (suggestions.length === 0) {
    memorySuggestionList.textContent =
      "現在、記憶候補はありません。";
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

    saveButton.addEventListener("click", () => {
      addMemory(suggestion);
      removeMemorySuggestion(index);
      renderMemories();
      renderMemorySuggestions();

      if (memoryStatus) {
        memoryStatus.textContent = "候補を記憶に登録したよ！";
      }
    });

    const rejectButton = document.createElement("button");
    rejectButton.type = "button";
    rejectButton.textContent = "今回は登録しない";
    rejectButton.style.marginLeft = "8px";

    rejectButton.addEventListener("click", () => {
      removeMemorySuggestion(index);
      renderMemorySuggestions();
    });

    item.append(text, saveButton, rejectButton);
    memorySuggestionList.appendChild(item);
  });
}

renderMemorySuggestions();

if (addMemoryButton) {
  addMemoryButton.addEventListener("click", () => {
    const value = memoryInput.value.trim();

    if (!value) {
      memoryStatus.textContent = "覚えてほしいことを入力してね。";
      return;
    }

    const beforeCount = loadMemories().length;

    const memories = addMemory(value);

    memoryInput.value = "";

    memoryStatus.textContent =
      memories.length > beforeCount
        ? "エスが覚えたよ！"
        : "その内容はすでに記憶しているよ。";

    renderMemories();
  });
}

if (clearMemoriesButton) {
  clearMemoriesButton.addEventListener("click", () => {
    const confirmed = window.confirm(
      "保存した長期記憶をすべて削除する？"
    );

    if (!confirmed) return;

    clearMemories();

    memoryStatus.textContent = "すべての記憶を削除したよ。";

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

  const suggestions = loadMemorySuggestions();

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
      removeMemorySuggestion(index);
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
      removeMemorySuggestion(index);
      renderMemorySuggestions();
    });

    item.append(text, saveButton, deleteButton);
    memorySuggestionList.appendChild(item);
  });
}

renderMemorySuggestions();

console.log("イノチチャット起動完了");

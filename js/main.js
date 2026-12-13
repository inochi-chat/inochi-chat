import * as THREE from "three";

import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { handleLocalCommand } from "./ai-commands.js";

import {
  VRMLoaderPlugin,
  VRMUtils
} from "@pixiv/three-vrm";

import { initChat } from "./chat.js";
import { initVoice } from "./voice.js";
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
  createChatHistory,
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

// 保存された音声設定を読み込む
const savedVoice = localStorage.getItem("voiceEnabled");
voiceToggle.checked = savedVoice === "true";

// ON/OFFが変更されたら保存
voiceToggle.addEventListener("change", () => {
  localStorage.setItem(
    "voiceEnabled",
    String(voiceToggle.checked)
  );
});

const playVoice = initVoice(voiceToggle);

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

let SYSTEM_PROMPT = getSystemPrompt();

promptEditor.value = SYSTEM_PROMPT;

// =========================
// CHAT HISTORY
// =========================

const chatHistory = createChatHistory(SYSTEM_PROMPT);

// =========================
// GEMINI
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

    const chatPercent = usage.chatLimit > 0
      ? Math.min(100, usage.chats / usage.chatLimit * 100)
      : 0;

    const voicePercent = usage.voiceLimit > 0
      ? Math.min(100, usage.voiceChars / usage.voiceLimit * 100)
      : 0;

    chatUsageText.textContent =
      `${usage.chats.toLocaleString()} / ${usage.chatLimit.toLocaleString()}回`;

    chatUsageBar.style.width = `${chatPercent}%`;

    chatRemainingText.textContent =
      `残り ${usage.chatsRemaining.toLocaleString()}回`;

    voiceUsageText.textContent =
      `${usage.voiceChars.toLocaleString()} / ${usage.voiceLimit.toLocaleString()}文字`;

    voiceUsageBar.style.width = `${voicePercent}%`;

    voiceRemainingText.textContent =
      `残り ${usage.voiceRemaining.toLocaleString()}文字`;

    usageUpdatedAt.textContent =
      `更新：${new Date().toLocaleTimeString("ja-JP")}`;

  } catch (error) {
    chatUsageText.textContent = "取得できません";
    voiceUsageText.textContent = "取得できません";

    chatRemainingText.textContent = "通信状態を確認してね";
    voiceRemainingText.textContent = "通信状態を確認してね";

    usageUpdatedAt.textContent =
      "利用状況の取得に失敗しました";
  }
}

refreshUsageButton?.addEventListener("click", loadUsage);

settingsButton?.addEventListener("click", loadUsage);

window.addEventListener("inochi-usage-updated", loadUsage);

loadUsage();


const getAIReply = createGeminiClient({
  workerUrl,
  getSystemPrompt: () => SYSTEM_PROMPT,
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
  showEsReply
});

// =========================
// PROMPT SAVE
// =========================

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

// =========================
// PROMPT RESET
// =========================

resetPromptButton.addEventListener("click", () => {
  SYSTEM_PROMPT = DEFAULT_SYSTEM_PROMPT;

  promptEditor.value = SYSTEM_PROMPT;

  saveSystemPrompt(SYSTEM_PROMPT);
  updateHistoryPrompt(chatHistory, SYSTEM_PROMPT);

  promptStatus.textContent =
    "初期設定に戻したよ！";
});

// =========================
// CHAT RESET
// =========================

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

initDailyTools();
initTasks();
initCyberDashboard();
initHomeDashboard();

initApp();

console.log("イノチチャット起動完了");

// =========================
// キャラごとの名前変更UI
// 設定画面のプロンプト欄の上に名前入力を追加する
// =========================

import {
  getCharacterName,
  saveCharacterName
} from "./prompt.js?v=2900";

export function initCharacterSettings(character) {
  const promptEditor = document.getElementById("promptEditor");
  if (!promptEditor || document.getElementById("characterNameInput")) {
    return;
  }

  const label = document.createElement("label");
  label.htmlFor = "characterNameInput";
  label.className = "settings-description";
  label.textContent = "キャラクターの名前";
  label.style.marginTop = "12px";

  const input = document.createElement("input");
  input.id = "characterNameInput";
  input.type = "text";
  input.maxLength = 20;
  input.value = getCharacterName(character);
  input.placeholder = "名前を入力";
  input.style.cssText =
    "width:100%;box-sizing:border-box;margin-top:6px;" +
    "padding:11px 12px;border-radius:12px;" +
    "border:1px solid var(--border);" +
    "background:rgba(15,19,42,.8);color:white;font-size:15px;";

  const note = document.createElement("div");
  note.className = "settings-description";
  note.style.marginTop = "6px";
  note.textContent =
    "名前と下のプロンプトはキャラごとに別々に保存されます。";

  promptEditor.before(label, input, note);

  function applyName() {
    const name = saveCharacterName(character, input.value);
    input.value = name;

    const chatInput = document.getElementById("input");
    if (chatInput) {
      chatInput.placeholder = `${name}に話しかけてね…`;
    }
    const thinking = document.getElementById("thinking");
    if (thinking) {
      thinking.textContent = `${name}が考えています…`;
    }
    const title = promptEditor
      .closest(".settings-section")
      ?.querySelector(".settings-section-title");
    if (title) {
      title.textContent = `✨ ${name}の性格・会話設定`;
    }
    promptEditor.placeholder = `${name}の性格や口調を入力...`;
    // 記憶・音声・設定まわりの「エス」表記も今のキャラ名に合わせる
    document.querySelectorAll(
      ".settings-section-title, .settings-description," +
      " .settings-label, .cyber-welcome p"
    ).forEach(el => {
      if (!el.dataset.nameTemplate) {
        if (!el.textContent.includes("エス")) return;
        el.dataset.nameTemplate =
          el.textContent.replaceAll("エス", "{name}");
      }
      el.textContent =
        el.dataset.nameTemplate.replaceAll("{name}", name);
    });
    const img = document.getElementById("characterImage");
    if (img) img.alt = name;
    const reply = document.getElementById("esReply");
    if (reply) reply.dataset.name = name;
    const plateName = document.querySelector(".game-name");
    if (plateName) plateName.textContent = name;
  }

  input.addEventListener("change", applyName);
  input.addEventListener("blur", applyName);
  applyName();
}

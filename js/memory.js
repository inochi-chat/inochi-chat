
const MEMORY_STORAGE_KEY = "inochiLongTermMemory";

const MAX_MEMORIES = 100;

export function loadMemories() {
  try {
    const saved = localStorage.getItem(MEMORY_STORAGE_KEY);

    if (!saved) return [];

    const memories = JSON.parse(saved);

    if (!Array.isArray(memories)) return [];

    return memories
      .filter(item =>
        item &&
        typeof item.text === "string"
      )
      .slice(-MAX_MEMORIES);

  } catch (error) {
    console.error("記憶の読み込みエラー:", error);
    return [];
  }
}

export function saveMemories(memories) {
  try {
    localStorage.setItem(
      MEMORY_STORAGE_KEY,
      JSON.stringify(memories.slice(-MAX_MEMORIES))
    );
  } catch (error) {
    console.error("記憶の保存エラー:", error);
  }
}

export function addMemory(text) {
  const value = String(text ?? "").trim().slice(0, 1000);

  if (!value) return loadMemories();

  const memories = loadMemories();

  const exists = memories.some(
    item => item.text === value
  );

  if (!exists) {
    memories.push({
      text: value,
      createdAt: new Date().toISOString()
    });
  }

  const updated = memories.slice(-MAX_MEMORIES);

  saveMemories(updated);

  return updated;
}

export function deleteMemory(index) {
  const memories = loadMemories();

  if (index < 0 || index >= memories.length) {
    return memories;
  }

  memories.splice(index, 1);

  saveMemories(memories);

  return memories;
}

export function clearMemories() {
  try {
    localStorage.removeItem(MEMORY_STORAGE_KEY);
  } catch (error) {
    console.error("記憶の削除エラー:", error);
  }
}


// 記憶候補は会話から出るものなのでキャラごとに分ける。
// 分割前の候補はエスの分として引き継ぐ。
// （長期記憶そのものはユーザーについての情報なので共通のまま）
const MEMORY_SUGGESTION_KEY = "inochiMemorySuggestions";

function memorySuggestionKey(character) {
  const key = ["es", "maru", "custom"].includes(character)
    ? character
    : "es";
  return `${MEMORY_SUGGESTION_KEY}_${key}`;
}

export function loadMemorySuggestions(character = "es") {
  try {
    let saved = localStorage.getItem(
      memorySuggestionKey(character)
    );

    if (!saved && character === "es") {
      const legacy = localStorage.getItem(
        MEMORY_SUGGESTION_KEY
      );
      if (legacy) {
        localStorage.setItem(
          memorySuggestionKey(character), legacy);
        saved = legacy;
      }
    }

    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed)
      ? parsed.filter(item => typeof item === "string").slice(-20)
      : [];

  } catch (error) {
    console.error("記憶候補の読み込みエラー:", error);
    return [];
  }
}

export function addMemorySuggestion(text, character = "es") {
  const value = String(text ?? "").trim().slice(0, 300);

  if (!value) return loadMemorySuggestions(character);

  const suggestions = loadMemorySuggestions(character);

  if (!suggestions.includes(value)) {
    suggestions.push(value);
  }

  try {
    localStorage.setItem(
      memorySuggestionKey(character),
      JSON.stringify(suggestions.slice(-20))
    );
  } catch (error) {
    console.error("記憶候補の保存エラー:", error);
  }

  return suggestions.slice(-20);
}

export function removeMemorySuggestion(index, character = "es") {
  const suggestions = loadMemorySuggestions(character);

  if (index < 0 || index >= suggestions.length) {
    return suggestions;
  }
  suggestions.splice(index, 1);

  try {
    localStorage.setItem(
      memorySuggestionKey(character),
      JSON.stringify(suggestions)
    );
  } catch (error) {
    console.error("記憶候補の保存エラー:", error);
  }

  return suggestions;
}


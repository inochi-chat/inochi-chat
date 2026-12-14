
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
  const value = text.trim();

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
  localStorage.removeItem(MEMORY_STORAGE_KEY);
}


const MEMORY_SUGGESTION_KEY = "inochiMemorySuggestions";

export function loadMemorySuggestions() {
  try {
    const saved = localStorage.getItem(
      MEMORY_SUGGESTION_KEY
    );

    return saved ? JSON.parse(saved) : [];

  } catch (error) {
    console.error("記憶候補の読み込みエラー:", error);
    return [];
  }
}

export function addMemorySuggestion(text) {
  const value = text.trim();

  if (!value) return loadMemorySuggestions();

  const suggestions = loadMemorySuggestions();

  if (!suggestions.includes(value)) {
    suggestions.push(value);
  }

  localStorage.setItem(
    MEMORY_SUGGESTION_KEY,
    JSON.stringify(suggestions.slice(-20))
  );

  return suggestions;
}

export function removeMemorySuggestion(index) {
  const suggestions = loadMemorySuggestions();

  suggestions.splice(index, 1);

  localStorage.setItem(
    MEMORY_SUGGESTION_KEY,
    JSON.stringify(suggestions)
  );

  return suggestions;
}


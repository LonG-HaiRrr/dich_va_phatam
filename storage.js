window.TransApp = window.TransApp || {};

TransApp.Storage = (function () {
  const { HISTORY, THEME } = TransApp.CONFIG.STORAGE_KEYS;
  const MAX_HISTORY = TransApp.CONFIG.MAX_HISTORY;

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY) : [];
    } catch {
      return [];
    }
  }

  function saveHistoryList(list) {
    try {
      localStorage.setItem(HISTORY, JSON.stringify(list.slice(0, MAX_HISTORY)));
    } catch {
      // Bỏ qua nếu bộ nhớ đầy hoặc bị chặn ẩn danh
    }
  }

  function addHistory(entry) {
    const cleanSource = (entry.sourceText || "").trim();
    const cleanTarget = (entry.translatedText || "").trim();
    if (!cleanSource || !cleanTarget) return loadHistory();

    const list = loadHistory().filter((item) => {
      const sameText = item.sourceText.toLowerCase() === cleanSource.toLowerCase();
      const samePair =
        item.sourceLang === entry.sourceLang && item.targetLang === entry.targetLang;
      return !(sameText && samePair);
    });

    list.unshift({
      id: Date.now() + Math.floor(Math.random() * 1000),
      sourceText: cleanSource,
      translatedText: cleanTarget,
      sourceLang: entry.sourceLang,
      targetLang: entry.targetLang,
      sourceRomaji: entry.sourceRomaji || "",
      targetRomaji: entry.targetRomaji || "",
      timestamp: Date.now()
    });

    const trimmed = list.slice(0, MAX_HISTORY);
    saveHistoryList(trimmed);
    return trimmed;
  }

  function removeHistoryItem(id) {
    const next = loadHistory().filter((item) => item.id !== id);
    saveHistoryList(next);
    return next;
  }

  function clearHistory() {
    try {
      localStorage.removeItem(HISTORY);
    } catch {
      // ignore
    }
    return [];
  }

  function loadTheme() {
    try {
      const saved = localStorage.getItem(THEME);
      return saved === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(THEME, theme === "light" ? "light" : "dark");
    } catch {
      // ignore
    }
  }

  return {
    loadHistory,
    addHistory,
    removeHistoryItem,
    clearHistory,
    loadTheme,
    saveTheme
  };
})();

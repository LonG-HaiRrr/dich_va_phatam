window.TransApp = window.TransApp || {};

TransApp.CONFIG = {
  // Chỉ 3 ngôn ngữ chính + Phát hiện ngôn ngữ (chỉ ở bên nhập)
  SOURCE_LANGS: [
    { code: "auto", label: "Phát hiện ngôn ngữ" },
    { code: "ja", label: "Nhật" },
    { code: "en", label: "Anh" },
    { code: "vi", label: "Việt" }
  ],
  TARGET_LANGS: [
    { code: "vi", label: "Việt" },
    { code: "en", label: "Anh" },
    { code: "ja", label: "Nhật" }
  ],
  SUPPORTED_CODES: ["en", "vi", "ja"],
  LANG_LABELS: {
    auto: "Phát hiện ngôn ngữ",
    en: "Anh",
    vi: "Việt",
    ja: "Nhật"
  },
  SPEECH_LOCALES: {
    en: "en-US",
    vi: "vi-VN",
    ja: "ja-JP"
  },
  MAX_CHARS: 5000,
  MAX_HISTORY: 20,
  TRANSLATE_DEBOUNCE_MS: 420,
  HISTORY_SAVE_DELAY_MS: 1400,
  STORAGE_KEYS: {
    HISTORY: "quick_dich_history_v1",
    THEME: "quick_dich_theme_v1"
  }
};

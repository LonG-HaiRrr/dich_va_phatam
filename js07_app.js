(function () {
  const { CONFIG, Storage, API, Dictionary, Pronunciation, Speech, UI } = window.TransApp;
  const { el } = UI;

  const state = {
    theme: Storage.loadTheme(),
    sourceLang: "auto",
    targetLang: "vi",
    detectedLang: "en",
    micLang: "en",
    translatedText: "",
    sourceRomaji: "",
    targetRomaji: "",
    history: Storage.loadHistory(),
    translateTimer: null,
    historyTimer: null,
    translateAbort: null,
    suggestAbort: null,
    dictAbort: null,
    reqId: 0,
    speakingTarget: null,
    activeAccentBtn: null
  };

  function getEffectiveSourceLang() {
    if (state.sourceLang !== "auto") return state.sourceLang;
    const text = el.sourceInput.value.trim();
    if (!text) return state.micLang;
    return state.detectedLang || API.detectLocalLanguage(text);
  }

  function getMicTargetLang() {
    return state.sourceLang === "auto" ? state.micLang : state.sourceLang;
  }

  function syncTabsAndBadge() {
    const hasText = el.sourceInput.value.trim().length > 0;
    UI.renderTabs(
      state.sourceLang,
      state.targetLang,
      state.detectedLang,
      hasText,
      handleSelectSource,
      handleSelectTarget
    );
    UI.setMicLangBadge(state.sourceLang, state.micLang);
  }

  function clearTimers() {
    if (state.translateTimer) {
      clearTimeout(state.translateTimer);
      state.translateTimer = null;
    }
    if (state.historyTimer) {
      clearTimeout(state.historyTimer);
      state.historyTimer = null;
    }
  }

  function saveCurrentToHistory() {
    const src = el.sourceInput.value.trim();
    const tgt = state.translatedText.trim();
    if (!src || !tgt) return;

    state.history = Storage.addHistory({
      sourceText: src,
      translatedText: tgt,
      sourceLang: getEffectiveSourceLang(),
      targetLang: state.targetLang,
      sourceRomaji: state.sourceRomaji,
      targetRomaji: state.targetRomaji
    });
    renderHistoryPanel();
  }

  function scheduleHistorySave() {
    if (state.historyTimer) clearTimeout(state.historyTimer);
    state.historyTimer = setTimeout(() => {
      saveCurrentToHistory();
    }, CONFIG.HISTORY_SAVE_DELAY_MS);
  }

  function applySuggestionText(word) {
    el.sourceInput.value = word;
    UI.setCharCount(word.length);
    UI.renderSpellSuggestion("", () => {});
    UI.renderWordSuggestions([], () => {});
    runTranslate(true);
  }

  async function runSuggestions(text) {
    if (state.suggestAbort) state.suggestAbort.abort();
    state.suggestAbort = new AbortController();

    try {
      const items = await API.fetchSuggestions(
        text,
        state.sourceLang,
        state.history,
        state.suggestAbort.signal
      );
      UI.renderWordSuggestions(items, applySuggestionText);
    } catch (err) {
      if (err.name !== "AbortError") {
        UI.renderWordSuggestions([], () => {});
      }
    }
  }

  function handleSpeakWithAccent(text, lang, localeOverride, btnEl) {
    if (!text) return;

    if (state.activeAccentBtn === btnEl) {
      Speech.stopSpeaking();
      state.activeAccentBtn = null;
      UI.clearAccentSpeaking();
      return;
    }

    Speech.speak(text, lang, {
      localeOverride,
      onStart: () => {
        state.speakingTarget = null;
        UI.setSpeakingState(null, false);
        UI.clearAccentSpeaking();
        state.activeAccentBtn = btnEl;
        btnEl.classList.add("is-speaking");
      },
      onEnd: () => {
        state.activeAccentBtn = null;
        UI.clearAccentSpeaking();
      },
      onError: (msg) => {
        state.activeAccentBtn = null;
        UI.clearAccentSpeaking();
        UI.showToast(msg);
      }
    });
  }

  async function runDictLookup({ sourceText, effSource, targetText, targetLang, dictGroups, reqId }) {
    if (state.dictAbort) state.dictAbort.abort();
    state.dictAbort = new AbortController();
    const signal = state.dictAbort.signal;

    const lookupSourceEn = effSource === "en" && Dictionary.isSingleEnglishWord(sourceText);
    const lookupTargetEn = targetLang === "en" && Dictionary.isSingleEnglishWord(targetText);

    const quickSourceCard = Dictionary.buildCardData({
      word: sourceText,
      lang: effSource,
      enData: null,
      dictGroups
    });
    UI.renderDictCard("source", quickSourceCard, handleSpeakWithAccent);
    UI.renderDictCard("target", null, handleSpeakWithAccent);

    if (!lookupSourceEn && !lookupTargetEn) return;

    try {
      const [srcEnData, tgtEnData] = await Promise.all([
        lookupSourceEn ? Dictionary.lookupEnglish(sourceText, signal) : Promise.resolve(null),
        lookupTargetEn ? Dictionary.lookupEnglish(targetText, signal) : Promise.resolve(null)
      ]);
      if (reqId !== state.reqId) return;

      const sourceCard = Dictionary.buildCardData({
        word: sourceText,
        lang: effSource,
        enData: srcEnData,
        dictGroups
      });
      const targetCard = lookupTargetEn
        ? Dictionary.buildCardData({
            word: targetText,
            lang: "en",
            enData: tgtEnData,
            dictGroups: []
          })
        : null;

      UI.renderDictCard("source", sourceCard, handleSpeakWithAccent);
      UI.renderDictCard("target", targetCard, handleSpeakWithAccent);
    } catch (err) {
      if (err.name !== "AbortError") {
        // Giữ nguyên dữ liệu dt=bd đã hiển thị nếu API từ điển bị nghẽn
      }
    }
  }

  async function runTranslate(saveImmediately = false, skipHistory = false) {
    const text = el.sourceInput.value.trim();
    const currentReqId = ++state.reqId;

    if (state.translateAbort) state.translateAbort.abort();
    if (state.dictAbort) state.dictAbort.abort();

    if (!text) {
      state.translatedText = "";
      state.sourceRomaji = "";
      state.targetRomaji = "";
      UI.setLoading(false);
      UI.renderOutput("", "");
      UI.renderSourceRomaji("");
      UI.renderSpellSuggestion("", () => {});
      UI.renderWordSuggestions([], () => {});
      UI.renderDictCard("source", null, handleSpeakWithAccent);
      UI.renderDictCard("target", null, handleSpeakWithAccent);
      syncTabsAndBadge();
      return;
    }

    if (state.sourceLang !== "auto" && state.sourceLang === state.targetLang) {
      state.translatedText = text;
      state.sourceRomaji = "";
      state.targetRomaji = "";
      UI.setLoading(false);
      UI.renderOutput(text, "");
      UI.renderDictCard("source", null, handleSpeakWithAccent);
      UI.renderDictCard("target", null, handleSpeakWithAccent);
      syncTabsAndBadge();
      return;
    }

    state.translateAbort = new AbortController();
    UI.setLoading(true);
    runSuggestions(text);

    try {
      const res = await API.translate(
        text,
        state.sourceLang,
        state.targetLang,
        state.translateAbort.signal
      );
      if (currentReqId !== state.reqId) return;

      state.detectedLang = res.detectedLang || API.detectLocalLanguage(text);
      const effSource = state.sourceLang === "auto" ? state.detectedLang : state.sourceLang;
      if (state.sourceLang === "auto") {
        state.micLang = state.detectedLang;
      }
      state.translatedText = res.translatedText;
      state.sourceRomaji = res.sourceRomaji;
      state.targetRomaji = res.targetRomaji;

      UI.setLoading(false);
      UI.renderSourceRomaji(state.sourceRomaji);
      UI.renderOutput(state.translatedText, state.targetRomaji);
      UI.renderSpellSuggestion(res.spellSuggestion, applySuggestionText);
      syncTabsAndBadge();

      runDictLookup({
        sourceText: text,
        effSource,
        targetText: state.translatedText,
        targetLang: state.targetLang,
        dictGroups: res.dictGroups || [],
        reqId: currentReqId
      });

      if (!skipHistory) {
        if (saveImmediately) {
          saveCurrentToHistory();
        } else {
          scheduleHistorySave();
        }
      }
    } catch (err) {
      if (err.name === "AbortError") return;
      UI.setLoading(false);
      UI.showToast("Không kết nối được dịch vụ dịch. Vui lòng thử lại.");
    }
  }

  function handleSelectSource(code) {
    if (code === state.sourceLang) return;
    if (code !== "auto" && code === state.targetLang) {
      state.targetLang = CONFIG.TARGET_LANGS.find((l) => l.code !== code).code;
    }
    state.sourceLang = code;
    if (code !== "auto") {
      state.micLang = code;
    }
    syncTabsAndBadge();
    if (el.sourceInput.value.trim()) runTranslate(false);
  }

  function handleSelectTarget(code) {
    if (code === state.targetLang) return;
    if (state.sourceLang !== "auto" && code === state.sourceLang) {
      state.sourceLang = CONFIG.SUPPORTED_CODES.find((c) => c !== code);
      state.micLang = state.sourceLang;
    }
    state.targetLang = code;
    syncTabsAndBadge();
    if (el.sourceInput.value.trim()) runTranslate(false);
  }

  function handleSwapLangs() {
    const oldSrcEffective =
      state.sourceLang === "auto" ? state.detectedLang || "en" : state.sourceLang;
    const oldTgt = state.targetLang;
    if (oldSrcEffective === oldTgt) return;

    const oldOutput = state.translatedText;
    state.sourceLang = oldTgt;
    state.targetLang = oldSrcEffective;
    state.micLang = oldTgt;

    if (oldOutput) {
      el.sourceInput.value = oldOutput;
      UI.setCharCount(oldOutput.length);
    }
    UI.renderPronResult(null);
    syncTabsAndBadge();
    if (el.sourceInput.value.trim()) runTranslate(true);
  }

  function handleToggleSpeak(target) {
    const text = target === "source" ? el.sourceInput.value.trim() : state.translatedText.trim();
    const lang = target === "source" ? getEffectiveSourceLang() : state.targetLang;

    if (!text) {
      UI.showToast(target === "source" ? "Chưa có văn bản để đọc." : "Chưa có bản dịch để đọc.");
      return;
    }

    if (state.speakingTarget === target) {
      Speech.stopSpeaking();
      state.speakingTarget = null;
      UI.setSpeakingState(null, false);
      return;
    }

    Speech.speak(text, lang, {
      onStart: () => {
        state.activeAccentBtn = null;
        UI.clearAccentSpeaking();
        state.speakingTarget = target;
        UI.setSpeakingState(target, true);
      },
      onEnd: () => {
        state.speakingTarget = null;
        UI.setSpeakingState(null, false);
      },
      onError: (msg) => {
        state.speakingTarget = null;
        UI.setSpeakingState(null, false);
        UI.showToast(msg);
      }
    });
  }

  function handleToggleDictation() {
    if (Speech.getActiveMode() === "dictation") {
      Speech.stopAllMic();
      UI.setDictationState(false);
      return;
    }

    const baseText = el.sourceInput.value.trim();
    const lang = getMicTargetLang();
    const separator = baseText && lang !== "ja" ? " " : "";

    Speech.startDictation(lang, {
      onStart: () => {
        UI.setPronCheckState(false);
        UI.setDictationState(true);
        UI.showToast(`Đang nghe (${CONFIG.LANG_LABELS[lang]})...`);
      },
      onInterim: (interim) => {
        const merged = `${baseText}${separator}${interim}`;
        el.sourceInput.value = merged;
        UI.setCharCount(merged.length);
      },
      onFinal: (finalText) => {
        const merged = `${baseText}${separator}${finalText}`;
        el.sourceInput.value = merged;
        UI.setCharCount(merged.length);
        runTranslate(true);
      },
      onEnd: () => UI.setDictationState(false),
      onError: (msg) => {
        UI.setDictationState(false);
        UI.showToast(msg);
      }
    });
  }

  function handleTogglePronCheck() {
    const targetText = el.sourceInput.value.trim();
    if (!targetText) {
      UI.showToast("Hãy nhập từ hoặc câu cần kiểm tra phát âm trước.");
      return;
    }

    if (Speech.getActiveMode() === "proncheck") {
      Speech.stopAllMic();
      UI.setPronCheckState(false);
      return;
    }

    const lang = getEffectiveSourceLang();
    Speech.startPronunciationCheck(lang, {
      onStart: () => {
        UI.setDictationState(false);
        UI.setPronCheckState(true);
        UI.showToast(`Hãy đọc to (${CONFIG.LANG_LABELS[lang]}): "${targetText}"`);
      },
      onResult: (spokenText) => {
        const analysis = Pronunciation.analyze(
          targetText,
          spokenText,
          lang,
          state.sourceRomaji
        );
        UI.renderPronResult(analysis);
        el.pronResultPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      },
      onEnd: () => UI.setPronCheckState(false),
      onError: (msg) => {
        UI.setPronCheckState(false);
        UI.showToast(msg);
      }
    });
  }

  function renderHistoryPanel() {
    UI.renderHistory(
      state.history,
      (item) => {
        state.sourceLang = item.sourceLang;
        state.targetLang = item.targetLang;
        state.micLang = item.sourceLang;
        el.sourceInput.value = item.sourceText;
        state.translatedText = item.translatedText;
        state.sourceRomaji = item.sourceRomaji || "";
        state.targetRomaji = item.targetRomaji || "";

        UI.setCharCount(item.sourceText.length);
        UI.renderSourceRomaji(state.sourceRomaji);
        UI.renderOutput(state.translatedText, state.targetRomaji);
        UI.renderPronResult(null);
        UI.toggleHistoryDrawer(false);
        syncTabsAndBadge();
        runTranslate(false, true);
      },
      (id) => {
        state.history = Storage.removeHistoryItem(id);
        renderHistoryPanel();
      }
    );
  }

  function bindEvents() {
    el.themeToggleBtn.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      Storage.saveTheme(state.theme);
      UI.applyTheme(state.theme);
    });

    el.swapLangBtn.addEventListener("click", handleSwapLangs);

    el.sourceInput.addEventListener("input", () => {
      clearTimers();
      UI.setCharCount(el.sourceInput.value.length);
      UI.renderPronResult(null);

      state.translateTimer = setTimeout(() => {
        runTranslate(false);
      }, CONFIG.TRANSLATE_DEBOUNCE_MS);
    });

    el.sourceInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        clearTimers();
        runTranslate(true);
      }
    });

    el.clearInputBtn.addEventListener("click", () => {
      clearTimers();
      Speech.stopSpeaking();
      Speech.stopAllMic();
      state.activeAccentBtn = null;
      UI.clearAccentSpeaking();
      el.sourceInput.value = "";
      UI.setCharCount(0);
      UI.setDictationState(false);
      UI.setPronCheckState(false);
      UI.renderPronResult(null);
      runTranslate(false);
      el.sourceInput.focus();
    });

    el.micLangBadge.addEventListener("click", () => {
      const idx = CONFIG.SUPPORTED_CODES.indexOf(state.micLang);
      state.micLang = CONFIG.SUPPORTED_CODES[(idx + 1) % CONFIG.SUPPORTED_CODES.length];
      syncTabsAndBadge();
      UI.showToast(`Mic sẽ nghe tiếng ${CONFIG.LANG_LABELS[state.micLang]}`);
    });

    el.sourceSpeakBtn.addEventListener("click", () => handleToggleSpeak("source"));
    el.targetSpeakBtn.addEventListener("click", () => handleToggleSpeak("target"));
    el.dictationBtn.addEventListener("click", handleToggleDictation);
    el.pronCheckBtn.addEventListener("click", handleTogglePronCheck);

    el.pronReplayBtn.addEventListener("click", () => handleToggleSpeak("source"));
    el.pronCloseBtn.addEventListener("click", () => UI.renderPronResult(null));

    el.copyOutputBtn.addEventListener("click", async () => {
      if (!state.translatedText) return;
      try {
        await navigator.clipboard.writeText(state.translatedText);
        UI.showToast("Đã sao chép bản dịch!");
      } catch {
        UI.showToast("Không sao chép được. Hãy bôi đen thủ công.");
      }
    });

    el.historyToggleBtn.addEventListener("click", () => UI.toggleHistoryDrawer(true));
    el.historyCloseBtn.addEventListener("click", () => UI.toggleHistoryDrawer(false));
    el.historyBackdrop.addEventListener("click", () => UI.toggleHistoryDrawer(false));
    el.historyClearAllBtn.addEventListener("click", () => {
      state.history = Storage.clearHistory();
      renderHistoryPanel();
      UI.showToast("Đã xóa toàn bộ nhật ký.");
    });
  }

  function init() {
    UI.applyTheme(state.theme);
    syncTabsAndBadge();
    UI.setCharCount(0);
    renderHistoryPanel();
    bindEvents();
  }

  init();
})();

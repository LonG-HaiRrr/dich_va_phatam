window.TransApp = window.TransApp || {};

TransApp.UI = (function () {
  const { SOURCE_LANGS, TARGET_LANGS, LANG_LABELS, MAX_CHARS } = TransApp.CONFIG;
  const escapeHtml = TransApp.Pronunciation.escapeHtml;

  const SPEAKER_SVG =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">' +
    '<path d="M11 5 6 9H3a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h3l5 4a1 1 0 0 0 1.6-.8V5.8A1 1 0 0 0 11 5Z"></path>' +
    '<path d="M15.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>' +
    '<path d="M18.6 5.8a8.8 8.8 0 0 1 0 12.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>' +
    "</svg>";

  const el = {
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    themeIconSun: document.getElementById("themeIconSun"),
    themeIconMoon: document.getElementById("themeIconMoon"),
    sourceTabs: document.getElementById("sourceTabs"),
    targetTabs: document.getElementById("targetTabs"),
    swapLangBtn: document.getElementById("swapLangBtn"),
    sourceInput: document.getElementById("sourceInput"),
    clearInputBtn: document.getElementById("clearInputBtn"),
    sourceRomaji: document.getElementById("sourceRomaji"),
    sourceDictCard: document.getElementById("sourceDictCard"),
    spellSuggestBox: document.getElementById("spellSuggestBox"),
    spellSuggestBtn: document.getElementById("spellSuggestBtn"),
    wordSuggestList: document.getElementById("wordSuggestList"),
    sourceSpeakBtn: document.getElementById("sourceSpeakBtn"),
    pronCheckBtn: document.getElementById("pronCheckBtn"),
    pronCheckLabel: document.getElementById("pronCheckLabel"),
    charCount: document.getElementById("charCount"),
    micLangBadge: document.getElementById("micLangBadge"),
    dictationBtn: document.getElementById("dictationBtn"),
    outputText: document.getElementById("outputText"),
    outputLoading: document.getElementById("outputLoading"),
    targetRomaji: document.getElementById("targetRomaji"),
    targetDictCard: document.getElementById("targetDictCard"),
    targetSpeakBtn: document.getElementById("targetSpeakBtn"),
    copyOutputBtn: document.getElementById("copyOutputBtn"),
    pronResultPanel: document.getElementById("pronResultPanel"),
    pronScoreBadge: document.getElementById("pronScoreBadge"),
    pronTargetDisplay: document.getElementById("pronTargetDisplay"),
    pronSpokenDisplay: document.getElementById("pronSpokenDisplay"),
    pronRomajiCompare: document.getElementById("pronRomajiCompare"),
    pronDiffDisplay: document.getElementById("pronDiffDisplay"),
    pronTipsWrap: document.getElementById("pronTipsWrap"),
    pronTipsList: document.getElementById("pronTipsList"),
    pronReplayBtn: document.getElementById("pronReplayBtn"),
    pronCloseBtn: document.getElementById("pronCloseBtn"),
    historyToggleBtn: document.getElementById("historyToggleBtn"),
    historyBadge: document.getElementById("historyBadge"),
    historyBackdrop: document.getElementById("historyBackdrop"),
    historyDrawer: document.getElementById("historyDrawer"),
    historyCloseBtn: document.getElementById("historyCloseBtn"),
    historyClearAllBtn: document.getElementById("historyClearAllBtn"),
    historyList: document.getElementById("historyList"),
    toastContainer: document.getElementById("toastContainer")
  };

  function applyTheme(theme) {
    const mode = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", mode);
    if (mode === "dark") {
      el.themeIconSun.classList.remove("hidden");
      el.themeIconMoon.classList.add("hidden");
    } else {
      el.themeIconSun.classList.add("hidden");
      el.themeIconMoon.classList.remove("hidden");
    }
  }

  function renderTabs(sourceLang, targetLang, detectedLang, hasText, onSelectSource, onSelectTarget) {
    el.sourceTabs.innerHTML = "";
    for (const lang of SOURCE_LANGS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lang-tab" + (lang.code === sourceLang ? " active" : "");
      if (lang.code === "auto" && sourceLang === "auto" && hasText && detectedLang) {
        btn.textContent = `${LANG_LABELS[detectedLang]} - Đã phát hiện`;
      } else {
        btn.textContent = lang.label;
      }
      btn.addEventListener("click", () => onSelectSource(lang.code));
      el.sourceTabs.appendChild(btn);
    }

    el.targetTabs.innerHTML = "";
    for (const lang of TARGET_LANGS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lang-tab" + (lang.code === targetLang ? " active" : "");
      btn.textContent = lang.label;
      btn.addEventListener("click", () => onSelectTarget(lang.code));
      el.targetTabs.appendChild(btn);
    }
  }

  function setCharCount(len) {
    el.charCount.textContent = `${len} / ${MAX_CHARS}`;
    el.clearInputBtn.classList.toggle("hidden", len === 0);
  }

  function setLoading(isLoading) {
    el.outputLoading.classList.toggle("hidden", !isLoading);
  }

  function renderOutput(text, romaji) {
    const clean = (text || "").trim();
    if (!clean) {
      el.outputText.textContent = "Bản dịch";
      el.outputText.classList.add("is-placeholder");
    } else {
      el.outputText.textContent = clean;
      el.outputText.classList.remove("is-placeholder");
    }

    if (romaji) {
      el.targetRomaji.textContent = romaji;
      el.targetRomaji.classList.remove("hidden");
    } else {
      el.targetRomaji.textContent = "";
      el.targetRomaji.classList.add("hidden");
    }
  }

  function renderSourceRomaji(romaji) {
    if (romaji) {
      el.sourceRomaji.textContent = romaji;
      el.sourceRomaji.classList.remove("hidden");
    } else {
      el.sourceRomaji.textContent = "";
      el.sourceRomaji.classList.add("hidden");
    }
  }

  function clearAccentSpeaking() {
    document.querySelectorAll(".accent-btn.is-speaking").forEach((btn) => {
      btn.classList.remove("is-speaking");
    });
  }

  function renderDictCard(side, cardData, onSpeakAccent) {
    const container = side === "source" ? el.sourceDictCard : el.targetDictCard;
    if (!container) return;

    if (!cardData) {
      container.innerHTML = "";
      container.classList.add("hidden");
      return;
    }

    const posBadgesHtml = cardData.posTags
      .map(
        (p) =>
          `<span class="pos-badge ${escapeHtml(p.cls)}" title="${escapeHtml(p.label)}">${escapeHtml(p.code)}</span>`
      )
      .join("");

    let phoneticsHtml = "";
    if (cardData.lang === "en") {
      if (cardData.ukIpa || cardData.usIpa) {
        const ukPart = `
          <div class="ipa-row">
            <button type="button" class="accent-btn uk" data-locale="en-GB" title="Nghe giọng Anh-Anh (UK)">
              ${SPEAKER_SVG}<span>UK</span>
            </button>
            <span class="ipa-text">${escapeHtml(cardData.ukIpa || cardData.genericIpa || "—")}</span>
          </div>`;
        const usPart = `
          <div class="ipa-row">
            <button type="button" class="accent-btn us" data-locale="en-US" title="Nghe giọng Anh-Mỹ (US)">
              ${SPEAKER_SVG}<span>US</span>
            </button>
            <span class="ipa-text">${escapeHtml(cardData.usIpa || cardData.genericIpa || "—")}</span>
          </div>`;
        phoneticsHtml = `<div class="dict-phonetics">${ukPart}${usPart}</div>`;
      } else if (cardData.genericIpa) {
        phoneticsHtml = `
          <div class="dict-phonetics">
            <div class="ipa-row">
              <button type="button" class="accent-btn uk" data-locale="en-GB" title="Nghe giọng Anh-Anh (UK)">
                ${SPEAKER_SVG}<span>UK</span>
              </button>
              <button type="button" class="accent-btn us" data-locale="en-US" title="Nghe giọng Anh-Mỹ (US)">
                ${SPEAKER_SVG}<span>US</span>
              </button>
              <span class="ipa-text">${escapeHtml(cardData.genericIpa)}</span>
            </div>
          </div>`;
      }
    }

    const groupsHtml = cardData.groups.length
      ? `<div class="dict-groups">${cardData.groups
          .map(
            (g) => `
            <div class="dict-group-row">
              <span class="pos-badge ${escapeHtml(g.cls)}" title="${escapeHtml(g.label)}">${escapeHtml(g.code)}</span>
              <span class="dict-group-terms">${escapeHtml(g.terms.join(", "))}</span>
            </div>`
          )
          .join("")}</div>`
      : "";

    const defsHtml = cardData.enDefs.length
      ? `<details class="dict-defs">
          <summary>Định nghĩa tiếng Anh</summary>
          <ul>${cardData.enDefs
            .map((d) => `<li><strong>${escapeHtml(d.code)}:</strong> ${escapeHtml(d.definition)}</li>`)
            .join("")}</ul>
        </details>`
      : "";

    container.innerHTML = `
      <div class="dict-head-row">
        <span class="dict-word">${escapeHtml(cardData.word)}</span>
        ${posBadgesHtml}
      </div>
      ${phoneticsHtml}
      ${groupsHtml}
      ${defsHtml}
    `;

    container.querySelectorAll(".accent-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        onSpeakAccent(cardData.word, cardData.lang, btn.dataset.locale, btn);
      });
    });

    container.classList.remove("hidden");
  }

  function renderSpellSuggestion(suggestion, onApply) {
    if (!suggestion) {
      el.spellSuggestBox.classList.add("hidden");
      el.spellSuggestBtn.textContent = "";
      el.spellSuggestBtn.onclick = null;
      return;
    }
    el.spellSuggestBtn.textContent = suggestion;
    el.spellSuggestBtn.onclick = () => onApply(suggestion);
    el.spellSuggestBox.classList.remove("hidden");
  }

  function renderWordSuggestions(items, onPick) {
    el.wordSuggestList.innerHTML = "";
    if (!items || items.length === 0) {
      el.wordSuggestList.classList.add("hidden");
      return;
    }
    for (const word of items) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "suggest-chip";
      chip.textContent = word;
      chip.addEventListener("click", () => onPick(word));
      el.wordSuggestList.appendChild(chip);
    }
    el.wordSuggestList.classList.remove("hidden");
  }

  function setSpeakingState(target, isActive) {
    el.sourceSpeakBtn.classList.toggle("is-speaking", target === "source" && isActive);
    el.targetSpeakBtn.classList.toggle("is-speaking", target === "target" && isActive);
  }

  function setDictationState(isListening) {
    el.dictationBtn.classList.toggle("is-listening", isListening);
    el.dictationBtn.title = isListening
      ? "Đang nghe... Nhấn để dừng"
      : "Nhập văn bản bằng giọng nói (kiểu iPhone)";
  }

  function setPronCheckState(isListening) {
    el.pronCheckBtn.classList.toggle("is-listening", isListening);
    el.pronCheckLabel.textContent = isListening ? "Đang nghe..." : "Check phát âm";
  }

  function setMicLangBadge(sourceLang, micLang) {
    if (sourceLang === "auto") {
      el.micLangBadge.classList.remove("hidden");
      el.micLangBadge.textContent = micLang.toUpperCase();
    } else {
      el.micLangBadge.classList.add("hidden");
    }
  }

  function renderPronResult(result) {
    if (!result) {
      el.pronResultPanel.classList.add("hidden");
      return;
    }

    el.pronScoreBadge.textContent = `${result.score}%`;
    el.pronScoreBadge.className =
      "score-badge " +
      (result.score >= 85 ? "score-high" : result.score >= 60 ? "score-mid" : "score-low");

    el.pronTargetDisplay.textContent = result.targetText;
    el.pronSpokenDisplay.textContent = result.spokenText || "(không nhận diện được)";

    if (result.romajiCompareText) {
      el.pronRomajiCompare.textContent = result.romajiCompareText;
      el.pronRomajiCompare.classList.remove("hidden");
    } else {
      el.pronRomajiCompare.textContent = "";
      el.pronRomajiCompare.classList.add("hidden");
    }

    el.pronDiffDisplay.innerHTML = result.tokens
      .map(
        (tok) => `
        <span class="diff-token ${tok.type}">
          <span>${tok.html}</span>
          ${tok.sub ? `<small>${escapeHtml(tok.sub)}</small>` : ""}
        </span>`
      )
      .join("");

    if (result.tips && result.tips.length > 0) {
      el.pronTipsList.innerHTML = result.tips.map((tip) => `<li>${tip}</li>`).join("");
      el.pronTipsWrap.classList.remove("hidden");
    } else {
      el.pronTipsWrap.classList.add("hidden");
    }

    el.pronResultPanel.classList.remove("hidden");
  }

  function formatRelativeTime(ts) {
    const diffSec = Math.floor((Date.now() - ts) / 1000);
    if (diffSec < 60) return "Vừa xong";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
    return new Date(ts).toLocaleDateString("vi-VN");
  }

  function renderHistory(list, onRestore, onDelete) {
    const count = list.length;
    el.historyBadge.textContent = String(count);
    el.historyBadge.classList.toggle("hidden", count === 0);

    el.historyList.innerHTML = "";
    if (count === 0) {
      el.historyList.innerHTML =
        '<div class="history-empty">Chưa có từ nào trong nhật ký.</div>';
      return;
    }

    for (const item of list) {
      const card = document.createElement("div");
      card.className = "history-item";

      const content = document.createElement("div");
      content.className = "history-item-content";

      const meta = document.createElement("div");
      meta.className = "history-meta";
      meta.textContent = `${LANG_LABELS[item.sourceLang] || item.sourceLang} → ${LANG_LABELS[item.targetLang] || item.targetLang} · ${formatRelativeTime(item.timestamp)}`;

      const src = document.createElement("div");
      src.className = "history-src";
      src.textContent = item.sourceText;

      content.appendChild(meta);
      content.appendChild(src);

      if (item.sourceRomaji) {
        const rom = document.createElement("div");
        rom.className = "history-romaji";
        rom.textContent = item.sourceRomaji;
        content.appendChild(rom);
      }

      const tgt = document.createElement("div");
      tgt.className = "history-tgt";
      tgt.textContent = item.translatedText;
      content.appendChild(tgt);

      content.addEventListener("click", () => onRestore(item));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "icon-btn history-del-btn";
      delBtn.title = "Xóa mục này";
      delBtn.setAttribute("aria-label", "Xóa mục này");
      delBtn.innerHTML =
        '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        onDelete(item.id);
      });

      card.appendChild(content);
      card.appendChild(delBtn);
      el.historyList.appendChild(card);
    }
  }

  function toggleHistoryDrawer(open) {
    el.historyDrawer.classList.toggle("hidden", !open);
    el.historyBackdrop.classList.toggle("hidden", !open);
  }

  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    el.toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 2800);
  }

  return {
    el,
    applyTheme,
    renderTabs,
    setCharCount,
    setLoading,
    renderOutput,
    renderSourceRomaji,
    clearAccentSpeaking,
    renderDictCard,
    renderSpellSuggestion,
    renderWordSuggestions,
    setSpeakingState,
    setDictationState,
    setPronCheckState,
    setMicLangBadge,
    renderPronResult,
    renderHistory,
    toggleHistoryDrawer,
    showToast
  };
})();

window.TransApp = window.TransApp || {};

TransApp.API = (function () {
  const SUPPORTED = TransApp.CONFIG.SUPPORTED_CODES;

  // Bảng chuyển Kana sang Romaji (dự phòng khi không có mạng/API & hỗ trợ soi phát âm Nhật)
  const DIGRAPHS = {
    きゃ: "kya", きゅ: "kyu", きょ: "kyo",
    しゃ: "sha", しゅ: "shu", しょ: "sho",
    ちゃ: "cha", ちゅ: "chu", ちょ: "cho",
    にゃ: "nya", にゅ: "nyu", にょ: "nyo",
    ひゃ: "hya", ひゅ: "hyu", ひょ: "hyo",
    みゃ: "mya", みゅ: "myu", みょ: "myo",
    りゃ: "rya", りゅ: "ryu", りょ: "ryo",
    ぎゃ: "gya", ぎゅ: "gyu", ぎょ: "gyo",
    じゃ: "ja",  じゅ: "ju",  じょ: "jo",
    びゃ: "bya", びゅ: "byu", びょ: "byo",
    ぴゃ: "pya", ぴゅ: "pyu", ぴょ: "pyo"
  };

  const KANA_MAP = {
    あ: "a", い: "i", う: "u", え: "e", お: "o",
    か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
    さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
    た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
    な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
    は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
    ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
    や: "ya", ゆ: "yu", よ: "yo",
    ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
    わ: "wa", を: "o", ん: "n",
    が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
    ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
    だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
    ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
    ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
    ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o",
    ゃ: "ya", ゅ: "yu", ょ: "yo"
  };

  function katakanaToHiragana(str) {
    return str.replace(/[\u30a1-\u30f6]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0x60)
    );
  }

  function isPureKana(text) {
    return /^[\u3040-\u30ffー\s.,!?。、！？「」]+$/.test((text || "").trim());
  }

  function kanaToRomaji(text) {
    if (!text) return "";
    const h = katakanaToHiragana(text);
    let out = "";

    for (let i = 0; i < h.length; i++) {
      const ch = h[i];

      // Âm ngắt っ (gấp đôi phụ âm tiếp theo)
      if (ch === "っ") {
        const nextTwo = h.slice(i + 1, i + 3);
        const nextRomaji = DIGRAPHS[nextTwo] || KANA_MAP[h[i + 1]] || "";
        if (nextRomaji) {
          out += nextRomaji.startsWith("ch") ? "t" : nextRomaji[0];
        }
        continue;
      }

      // Trường âm ー
      if (ch === "ー") {
        const match = out.match(/[aeiou]$/);
        if (match) out += match[0];
        continue;
      }

      const pair = h.slice(i, i + 2);
      if (DIGRAPHS[pair]) {
        out += DIGRAPHS[pair];
        i++;
        continue;
      }

      out += KANA_MAP[ch] || ch;
    }

    return out.trim();
  }

  // Nhận diện nhanh ngôn ngữ tại chỗ (fallback khi Google trả ngoài Anh/Việt/Nhật)
  function detectLocalLanguage(text) {
    const s = (text || "").trim();
    if (/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]/.test(s)) {
      return "ja";
    }
    if (/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(s)) {
      return "vi";
    }
    return "en";
  }

  function stripHtmlTags(str) {
    return (str || "").replace(/<[^>]*>/g, "").trim();
  }


    async function translateWithGoogle(text, sourceLang, targetLang, signal) {
    const url =
      "https://translate.googleapis.com/translate_a/single" +
      "?client=gtx" +
      `&sl=${encodeURIComponent(sourceLang)}` +
      `&tl=${encodeURIComponent(targetLang)}` +
      "&dt=t&dt=rm&dt=qc&dt=bd" +
      `&q=${encodeURIComponent(text)}`;

    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    let translatedText = "";
    let targetRomaji = "";
    let sourceRomaji = "";

    if (Array.isArray(data[0])) {
      for (const seg of data[0]) {
        if (!Array.isArray(seg)) continue;
        if (typeof seg[0] === "string") {
          translatedText += seg[0];
        } else if (seg[0] === null && seg[1] === null) {
          if (typeof seg[2] === "string" && seg[2].trim()) targetRomaji = seg[2].trim();
          if (typeof seg[3] === "string" && seg[3].trim()) sourceRomaji = seg[3].trim();
        }
      }
    }

    // Nhóm loại từ & nghĩa phụ (từ data[1])
    const dictGroups = [];
    if (Array.isArray(data[1])) {
      for (const group of data[1]) {
        if (!Array.isArray(group) || typeof group[0] !== "string") continue;
        const terms = Array.isArray(group[1])
          ? group[1].filter((t) => typeof t === "string" && t.trim()).slice(0, 6)
          : [];
        if (terms.length > 0) {
          dictGroups.push({
            rawPos: group[0].trim(),
            terms
          });
        }
      }
    }

    const rawDetected = typeof data[2] === "string" ? data[2].toLowerCase().split("-")[0] : "";
    const detectedLang = SUPPORTED.includes(rawDetected)
      ? rawDetected
      : detectLocalLanguage(text);

    // Gợi ý sửa chính tả "Did you mean"
    let spellSuggestion = "";
    if (Array.isArray(data[7])) {
      const candidate =
        typeof data[7][1] === "string" && data[7][1].trim()
          ? data[7][1].trim()
          : stripHtmlTags(data[7][0]);
      if (candidate && candidate.toLowerCase() !== text.trim().toLowerCase()) {
        spellSuggestion = candidate;
      }
    }

    return {
      translatedText: translatedText.trim(),
      detectedLang,
      sourceRomaji,
      targetRomaji,
      spellSuggestion,
      dictGroups,
      provider: "google"
    };
  }

  async function translateWithMyMemory(text, sourceLang, targetLang, signal) {
    const resolvedSource =
      sourceLang === "auto" ? detectLocalLanguage(text) : sourceLang;

    if (resolvedSource === targetLang) {
      return {
        translatedText: text.trim(),
        detectedLang: resolvedSource,
        sourceRomaji: resolvedSource === "ja" && isPureKana(text) ? kanaToRomaji(text) : "",
        targetRomaji: targetLang === "ja" && isPureKana(text) ? kanaToRomaji(text) : "",
        spellSuggestion: "",
        dictGroups: [],
        provider: "local"
      };
    }

    const url =
      "https://api.mymemory.translated.net/get" +
      `?q=${encodeURIComponent(text)}` +
      `&langpair=${encodeURIComponent(resolvedSource)}|${encodeURIComponent(targetLang)}`;

    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const translatedText = data?.responseData?.translatedText || "";
    return {
      translatedText: translatedText.trim(),
      detectedLang: resolvedSource,
      sourceRomaji: "",
      targetRomaji: "",
      spellSuggestion: "",
      dictGroups: [],
      provider: "mymemory"
    };
  }

  async function translate(text, sourceLang, targetLang, signal) {
    const cleanText = (text || "").trim();
    if (!cleanText) {
      return {
        translatedText: "",
        detectedLang: sourceLang === "auto" ? detectLocalLanguage("") : sourceLang,
        sourceRomaji: "",
        targetRomaji: "",
        spellSuggestion: "",
        dictGroups: []
      };
    }

    let result;
    try {
      result = await translateWithGoogle(cleanText, sourceLang, targetLang, signal);
    } catch (err) {
      if (err.name === "AbortError") throw err;
      result = await translateWithMyMemory(cleanText, sourceLang, targetLang, signal);
    }

    const effSource = sourceLang === "auto" ? result.detectedLang : sourceLang;

    if (effSource === "ja" && !result.sourceRomaji && isPureKana(cleanText)) {
      result.sourceRomaji = kanaToRomaji(cleanText);
    } else if (effSource !== "ja") {
      result.sourceRomaji = "";
    }

    if (targetLang === "ja" && !result.targetRomaji && isPureKana(result.translatedText)) {
      result.targetRomaji = kanaToRomaji(result.translatedText);
    } else if (targetLang !== "ja") {
      result.targetRomaji = "";
    }

    return result;
  }



  // Gợi ý hoàn thành từ (tiếng Anh qua Datamuse API miễn phí, kèm lọc lịch sử nội bộ)
  async function fetchSuggestions(text, lang, historyList, signal) {
    const q = (text || "").trim();
    if (q.length < 2) return [];

    const suggestions = [];
    const seen = new Set([q.toLowerCase()]);

    const pushUnique = (word) => {
      const clean = (word || "").trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        suggestions.push(clean);
      }
    };

    // 1. Gợi ý khớp tiền tố từ lịch sử 20 từ gần nhất
    if (Array.isArray(historyList)) {
      for (const item of historyList) {
        if (item.sourceText.toLowerCase().startsWith(q.toLowerCase())) {
          pushUnique(item.sourceText);
          if (suggestions.length >= 2) break;
        }
      }
    }

    // 2. Với từ tiếng Anh (1 từ, không dấu tiếng Việt/Nhật), gọi Datamuse autocomplete
    const isSingleLatinWord = /^[a-zA-Z'-]{2,30}$/.test(q);
    if (isSingleLatinWord && (lang === "en" || lang === "auto")) {
      try {
        const res = await fetch(
          `https://api.datamuse.com/sug?s=${encodeURIComponent(q)}&max=6`,
          { signal }
        );
        if (res.ok) {
          const items = await res.json();
          for (const item of items) {
            pushUnique(item.word);
            if (suggestions.length >= 6) break;
          }
        }
      } catch (err) {
        if (err.name === "AbortError") throw err;
      }
    }

    return suggestions.slice(0, 6);
  }

  return {
    translate,
    fetchSuggestions,
    detectLocalLanguage,
    kanaToRomaji,
    isPureKana
  };
})();

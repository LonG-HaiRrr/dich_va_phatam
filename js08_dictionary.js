window.TransApp = window.TransApp || {};

TransApp.Dictionary = (function () {
  const enCache = new Map();

  // Quy đổi tên loại từ (Anh / Việt / Nhật) sang nhãn gọn N, V, adj, adv, O...
  const POS_MAP = {
    noun: { code: "N", label: "Danh từ", cls: "pos-n" },
    "danh từ": { code: "N", label: "Danh từ", cls: "pos-n" },
    名詞: { code: "N", label: "Danh từ", cls: "pos-n" },

    verb: { code: "V", label: "Động từ", cls: "pos-v" },
    "auxiliary verb": { code: "V", label: "Trợ động từ", cls: "pos-v" },
    auxiliary: { code: "V", label: "Trợ động từ", cls: "pos-v" },
    "động từ": { code: "V", label: "Động từ", cls: "pos-v" },
    "trợ động từ": { code: "V", label: "Trợ động từ", cls: "pos-v" },
    動詞: { code: "V", label: "Động từ", cls: "pos-v" },

    adjective: { code: "adj", label: "Tính từ", cls: "pos-adj" },
    "tính từ": { code: "adj", label: "Tính từ", cls: "pos-adj" },
    形容詞: { code: "adj", label: "Tính từ", cls: "pos-adj" },

    adverb: { code: "adv", label: "Trạng từ", cls: "pos-adv" },
    "trạng từ": { code: "adv", label: "Trạng từ", cls: "pos-adv" },
    "phó từ": { code: "adv", label: "Trạng từ", cls: "pos-adv" },
    副詞: { code: "adv", label: "Trạng từ", cls: "pos-adv" },

    pronoun: { code: "pron", label: "Đại từ", cls: "pos-other" },
    "đại từ": { code: "pron", label: "Đại từ", cls: "pos-other" },
    代名詞: { code: "pron", label: "Đại từ", cls: "pos-other" },

    preposition: { code: "prep", label: "Giới từ", cls: "pos-other" },
    "giới từ": { code: "prep", label: "Giới từ", cls: "pos-other" },
    前置詞: { code: "prep", label: "Giới từ", cls: "pos-other" },

    conjunction: { code: "conj", label: "Liên từ", cls: "pos-other" },
    "liên từ": { code: "conj", label: "Liên từ", cls: "pos-other" },
    接続詞: { code: "conj", label: "Liên từ", cls: "pos-other" },

    interjection: { code: "int", label: "Thán từ", cls: "pos-other" },
    exclamation: { code: "int", label: "Thán từ", cls: "pos-other" },
    "thán từ": { code: "int", label: "Thán từ", cls: "pos-other" },
    感動詞: { code: "int", label: "Thán từ", cls: "pos-other" },

    determiner: { code: "det", label: "Từ hạn định", cls: "pos-other" },
    article: { code: "det", label: "Mạo từ", cls: "pos-other" },
    "từ hạn định": { code: "det", label: "Từ hạn định", cls: "pos-other" },
    "mạo từ": { code: "det", label: "Mạo từ", cls: "pos-other" },

    numeral: { code: "num", label: "Số từ", cls: "pos-other" },
    number: { code: "num", label: "Số từ", cls: "pos-other" },
    "số từ": { code: "num", label: "Số từ", cls: "pos-other" },

    particle: { code: "O", label: "Trợ từ", cls: "pos-o" },
    "trợ từ": { code: "O", label: "Trợ từ", cls: "pos-o" },
    助詞: { code: "O", label: "Trợ từ", cls: "pos-o" }
  };

  function normalizePos(rawPos) {
    const key = (rawPos || "").trim().toLowerCase();
    if (POS_MAP[key]) return POS_MAP[key];
    return {
      code: "O",
      label: (rawPos || "Khác").trim(),
      cls: "pos-o"
    };
  }

  function isSingleEnglishWord(text) {
    const clean = (text || "").trim();
    return /^[a-zA-Z][a-zA-Z'-]{0,38}$/.test(clean);
  }

  function ensureSlashes(ipa) {
    const s = (ipa || "").trim();
    if (!s) return "";
    const core = s.replace(/^\/+|\/+$/g, "");
    return core ? `/${core}/` : "";
  }

  function parseEnglishEntries(entries) {
    let ukIpa = "";
    let usIpa = "";
    let genericIpa = "";
    const posSeen = new Set();
    const posTags = [];
    const defSeen = new Set();
    const enDefs = [];

    for (const entry of entries) {
      if (!entry || typeof entry !== "object") continue;

      if (Array.isArray(entry.phonetics)) {
        for (const p of entry.phonetics) {
          const text = ensureSlashes(p?.text);
          const audio = (p?.audio || "").toLowerCase();
          if (!text) continue;

          if (audio.includes("-uk") || audio.includes("_gb") || audio.includes("/uk")) {
            if (!ukIpa) ukIpa = text;
          } else if (audio.includes("-us") || audio.includes("_us") || audio.includes("/us")) {
            if (!usIpa) usIpa = text;
          } else if (!genericIpa) {
            genericIpa = text;
          }
        }
      }

      if (!ukIpa && !usIpa && !genericIpa && entry.phonetic) {
        genericIpa = ensureSlashes(entry.phonetic);
      }

      if (Array.isArray(entry.meanings)) {
        for (const m of entry.meanings) {
          const norm = normalizePos(m?.partOfSpeech);
          if (!posSeen.has(norm.code)) {
            posSeen.add(norm.code);
            posTags.push(norm);
          }

          if (enDefs.length < 3 && Array.isArray(m?.definitions) && !defSeen.has(norm.code)) {
            const firstDef = m.definitions.find((d) => d?.definition)?.definition;
            if (firstDef) {
              defSeen.add(norm.code);
              enDefs.push({
                code: norm.code,
                cls: norm.cls,
                definition: firstDef
              });
            }
          }
        }
      }
    }

    return { ukIpa, usIpa, genericIpa, posTags, enDefs };
  }

  async function lookupEnglish(word, signal) {
    const clean = (word || "").trim().toLowerCase();
    if (!isSingleEnglishWord(clean)) return null;

    if (enCache.has(clean)) {
      return enCache.get(clean);
    }

    try {
      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`,
        { signal }
      );
      if (res.status === 404) {
        enCache.set(clean, null);
        return null;
      }
      if (!res.ok) return null;

      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) return null;

      const parsed = parseEnglishEntries(data);
      enCache.set(clean, parsed);
      return parsed;
    } catch (err) {
      if (err.name === "AbortError") throw err;
      return null;
    }
  }

  function buildCardData({ word, lang, enData, dictGroups }) {
    const cleanWord = (word || "").trim();
    if (!cleanWord) return null;

    const posSeen = new Set();
    const posTags = [];
    const addPos = (norm) => {
      if (!posSeen.has(norm.code)) {
        posSeen.add(norm.code);
        posTags.push(norm);
      }
    };

    const groups = [];
    if (Array.isArray(dictGroups)) {
      for (const g of dictGroups.slice(0, 4)) {
        const norm = normalizePos(g.rawPos);
        addPos(norm);
        groups.push({
          code: norm.code,
          label: norm.label,
          cls: norm.cls,
          terms: g.terms || []
        });
      }
    }

    if (enData && Array.isArray(enData.posTags)) {
      for (const p of enData.posTags) {
        addPos(p);
      }
    }

    const ukIpa = enData?.ukIpa || "";
    const usIpa = enData?.usIpa || "";
    const genericIpa = enData?.genericIpa || "";
    const enDefs = enData?.enDefs || [];

    if (!posTags.length && !ukIpa && !usIpa && !genericIpa && !groups.length) {
      return null;
    }

    return {
      word: cleanWord,
      lang,
      posTags,
      ukIpa,
      usIpa,
      genericIpa,
      groups,
      enDefs
    };
  }

  return {
    isSingleEnglishWord,
    normalizePos,
    lookupEnglish,
    buildCardData
  };
})();

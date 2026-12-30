window.TransApp = window.TransApp || {};

TransApp.Pronunciation = (function () {
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeText(text, lang) {
    let s = (text || "")
      .toLowerCase()
      .replace(/[.,!?;:'"“”‘’()[\]{}。、！？「」『』・…—–-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (lang === "ja") {
      s = s.replace(/\s+/g, "");
    }
    return s;
  }

  // Levenshtein mức ký tự + trả về thao tác chi tiết để tô màu chỗ sai
  function diffChars(a, b) {
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        if (a[i - 1] === b[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1];
        } else {
          dp[i][j] = Math.min(
            dp[i - 1][j - 1] + 1,
            dp[i - 1][j] + 1,
            dp[i][j - 1] + 1
          );
        }
      }
    }

    const ops = [];
    let i = m;
    let j = n;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
        ops.push({ type: "ok", target: a[i - 1], spoken: b[j - 1] });
        i--;
        j--;
      } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
        ops.push({ type: "wrong", target: a[i - 1], spoken: b[j - 1] });
        i--;
        j--;
      } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
        ops.push({ type: "miss", target: a[i - 1], spoken: "" });
        i--;
      } else {
        ops.push({ type: "extra", target: "", spoken: b[j - 1] });
        j--;
      }
    }

    return { distance: dp[m][n], ops: ops.reverse() };
  }

  // Căn chỉnh mức từ (Anh / Việt) để so cặp từ gần giống nhau
  function alignWords(targetWords, spokenWords) {
    const m = targetWords.length;
    const n = spokenWords.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const tw = targetWords[i - 1];
        const sw = spokenWords[j - 1];
        if (tw === sw) {
          dp[i][j] = dp[i - 1][j - 1];
        } else {
          const { distance } = diffChars(tw, sw);
          const subCost = 0.5 + 0.5 * (distance / Math.max(tw.length, sw.length, 1));
          dp[i][j] = Math.min(
            dp[i - 1][j - 1] + subCost,
            dp[i - 1][j] + 1,
            dp[i][j - 1] + 1
          );
        }
      }
    }

    const tokens = [];
    let i = m;
    let j = n;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && targetWords[i - 1] === spokenWords[j - 1]) {
        tokens.push({ type: "ok", target: targetWords[i - 1], spoken: spokenWords[j - 1] });
        i--;
        j--;
      } else if (i > 0 && j > 0) {
        const tw = targetWords[i - 1];
        const sw = spokenWords[j - 1];
        const { distance } = diffChars(tw, sw);
        const subCost = 0.5 + 0.5 * (distance / Math.max(tw.length, sw.length, 1));
        if (Math.abs(dp[i][j] - (dp[i - 1][j - 1] + subCost)) < 1e-6) {
          tokens.push({ type: "replace", target: tw, spoken: sw });
          i--;
          j--;
        } else if (Math.abs(dp[i][j] - (dp[i - 1][j] + 1)) < 1e-6) {
          tokens.push({ type: "miss", target: tw, spoken: "" });
          i--;
        } else {
          tokens.push({ type: "extra", target: "", spoken: sw });
          j--;
        }
      } else if (i > 0) {
        tokens.push({ type: "miss", target: targetWords[i - 1], spoken: "" });
        i--;
      } else {
        tokens.push({ type: "extra", target: "", spoken: spokenWords[j - 1] });
        j--;
      }
    }

    return tokens.reverse();
  }

  function buildWordDiffHtml(targetWord, spokenWord) {
    const { ops } = diffChars(targetWord, spokenWord);
    const missing = [];
    const wrongPairs = [];
    const extra = [];

    const html = ops
      .map((op) => {
        if (op.type === "ok") return escapeHtml(op.target);
        if (op.type === "miss") {
          missing.push(op.target);
          return `<span class="diff-char-miss" title="Thiếu âm '${escapeHtml(op.target)}'">${escapeHtml(op.target)}</span>`;
        }
        if (op.type === "wrong") {
          wrongPairs.push({ from: op.target, to: op.spoken });
          return `<span class="diff-char-wrong" title="Nghe thành '${escapeHtml(op.spoken)}'">${escapeHtml(op.target)}</span>`;
        }
        extra.push(op.spoken);
        return `<span class="diff-char-extra" title="Thừa âm '${escapeHtml(op.spoken)}'">${escapeHtml(op.spoken)}</span>`;
      })
      .join("");

    // Kiểm tra xem có phải thiếu âm cuối hay không
    const trailingOps = [];
    for (let k = ops.length - 1; k >= 0; k--) {
      if (ops[k].type === "miss") trailingOps.unshift(ops[k].target);
      else break;
    }

    return {
      html,
      missing: missing.join(""),
      trailingMissing: trailingOps.join(""),
      wrongPairs,
      extra: extra.join("")
    };
  }

  function analyzeWordLanguage(normTarget, normSpoken) {
    const targetWords = normTarget.split(" ").filter(Boolean);
    const spokenWords = normSpoken.split(" ").filter(Boolean);
    const tokens = alignWords(targetWords, spokenWords);
    const charResult = diffChars(normTarget, normSpoken);
    const score = Math.max(
      0,
      Math.round((1 - charResult.distance / Math.max(normTarget.length, normSpoken.length, 1)) * 100)
    );

    const tips = [];
    const tokenViews = tokens.map((tok) => {
      if (tok.type === "ok") {
        return {
          type: "ok",
          html: escapeHtml(tok.target),
          sub: ""
        };
      }
      if (tok.type === "miss") {
        tips.push(`Bị bỏ sót từ <strong>${escapeHtml(tok.target)}</strong> — thử đọc chậm và rõ hơn.`);
        return {
          type: "miss",
          html: escapeHtml(tok.target),
          sub: "thiếu từ"
        };
      }
      if (tok.type === "extra") {
        tips.push(`Máy nghe dư từ <strong>${escapeHtml(tok.spoken)}</strong> không có trong câu gốc.`);
        return {
          type: "extra",
          html: escapeHtml(tok.spoken),
          sub: "dư từ"
        };
      }

      const detail = buildWordDiffHtml(tok.target, tok.spoken);
      if (detail.trailingMissing) {
        tips.push(
          `Từ <strong>${escapeHtml(tok.target)}</strong> thiếu âm cuối <strong>-${escapeHtml(detail.trailingMissing)}</strong> (máy nghe thành <strong>${escapeHtml(tok.spoken)}</strong>). Hãy bật rõ âm đuôi.`
        );
      } else if (detail.missing) {
        tips.push(
          `Từ <strong>${escapeHtml(tok.target)}</strong> bị nuốt âm <strong>${escapeHtml(detail.missing)}</strong> (máy nghe thành <strong>${escapeHtml(tok.spoken)}</strong>).`
        );
      }
      if (detail.wrongPairs.length > 0) {
        const orig = detail.wrongPairs.map((p) => p.from).join("");
        const got = detail.wrongPairs.map((p) => p.to).join("");
        tips.push(
          `Từ <strong>${escapeHtml(tok.target)}</strong> bị nghe thành <strong>${escapeHtml(tok.spoken)}</strong> — kiểm tra chỗ âm <strong>${escapeHtml(orig)}</strong> (đang giống <strong>${escapeHtml(got)}</strong>).`
        );
      } else if (!detail.missing && detail.extra) {
        tips.push(
          `Từ <strong>${escapeHtml(tok.target)}</strong> bị đọc thừa âm <strong>${escapeHtml(detail.extra)}</strong> (máy nghe thành <strong>${escapeHtml(tok.spoken)}</strong>).`
        );
      }

      return {
        type: "replace",
        html: detail.html,
        sub: `nghe: ${tok.spoken}`
      };
    });

    if (score === 100) {
      tips.push("Rất chuẩn! Máy nhận diện khớp hoàn toàn với từ/câu gốc.");
    }

    return {
      score,
      tokens: tokenViews,
      tips: tips.slice(0, 6),
      romajiCompareText: ""
    };
  }

  function analyzeJapanese(rawTarget, rawSpoken, sourceRomaji) {
    const normTarget = normalizeText(rawTarget, "ja");
    const normSpoken = normalizeText(rawSpoken, "ja");
    const api = TransApp.API;

    const cleanTargetRomaji = (sourceRomaji || (api.isPureKana(rawTarget) ? api.kanaToRomaji(rawTarget) : ""))
      .toLowerCase()
      .replace(/[^a-z]/g, "");
    const spokenRomaji = api.isPureKana(rawSpoken)
      ? api.kanaToRomaji(rawSpoken).toLowerCase().replace(/[^a-z]/g, "")
      : "";

    let compareA = normTarget;
    let compareB = normSpoken;
    let romajiCompareText = "";

    // Nếu cả hai chuyển được sang Romaji thì so theo âm tiết Romaji để không báo sai do khác Kanji/Hiragana
    if (normTarget !== normSpoken && cleanTargetRomaji && spokenRomaji) {
      compareA = cleanTargetRomaji;
      compareB = spokenRomaji;
      romajiCompareText = `So sánh Romaji: Gốc "${cleanTargetRomaji}" ↔ Máy nghe "${spokenRomaji}"`;
    } else if (sourceRomaji) {
      romajiCompareText = `Romaji gốc: "${sourceRomaji}"`;
    }

    const { distance, ops } = diffChars(compareA, compareB);
    const score =
      normTarget === normSpoken
        ? 100
        : Math.max(0, Math.round((1 - distance / Math.max(compareA.length, compareB.length, 1)) * 100));

    const tips = [];
    const tokens = ops.map((op) => {
      if (op.type === "ok") {
        return { type: "ok", html: escapeHtml(op.target), sub: "" };
      }
      if (op.type === "miss") {
        return { type: "miss", html: escapeHtml(op.target), sub: "thiếu" };
      }
      if (op.type === "extra") {
        return { type: "extra", html: escapeHtml(op.spoken), sub: "thừa" };
      }
      return {
        type: "replace",
        html: `<span class="diff-char-wrong">${escapeHtml(op.target)}</span>`,
        sub: op.spoken
      };
    });

    if (score === 100) {
      tips.push("Phát âm rất chuẩn! Nhận diện khớp hoàn toàn.");
    } else {
      const missed = ops.filter((o) => o.type === "miss").map((o) => o.target).join("");
      const wrongList = ops
        .filter((o) => o.type === "wrong")
        .map((o) => `${o.target}→${o.spoken}`);
      if (missed) {
        tips.push(`Thiếu âm/ký tự: <strong>${escapeHtml(missed)}</strong> (kiểm tra trường âm, âm ngắt っ hoặc âm mũi ん).`);
      }
      if (wrongList.length > 0) {
        tips.push(`Chỗ bị nghe nhầm: <strong>${escapeHtml(wrongList.slice(0, 6).join(", "))}</strong>.`);
      }
      if (!missed && wrongList.length === 0) {
        tips.push("Có âm bị kéo dài hoặc đọc dư. Thử nghe lại mẫu rồi đọc chậm theo nhịp từng mora.");
      }
    }

    return {
      score,
      tokens,
      tips,
      romajiCompareText
    };
  }

  function analyze(targetText, spokenText, lang, sourceRomaji) {
    const rawTarget = (targetText || "").trim();
    const rawSpoken = (spokenText || "").trim();

    if (lang === "ja") {
      return {
        targetText: rawTarget,
        spokenText: rawSpoken,
        ...analyzeJapanese(rawTarget, rawSpoken, sourceRomaji)
      };
    }

    const normTarget = normalizeText(rawTarget, lang);
    const normSpoken = normalizeText(rawSpoken, lang);
    return {
      targetText: rawTarget,
      spokenText: rawSpoken,
      ...analyzeWordLanguage(normTarget, normSpoken)
    };
  }

  return {
    analyze,
    escapeHtml
  };
})();

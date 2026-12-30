window.TransApp = window.TransApp || {};

TransApp.Speech = (function () {
  const LOCALES = TransApp.CONFIG.SPEECH_LOCALES;
  const SpeechRecognitionCtor =
    window.SpeechRecognition || window.webkitSpeechRecognition || null;

  let activeRecognition = null;
  let activeMode = null; // "dictation" | "proncheck" | null
  let cachedVoices = [];

  function refreshVoices() {
    if (!("speechSynthesis" in window)) return;
    cachedVoices = window.speechSynthesis.getVoices() || [];
  }

  if ("speechSynthesis" in window) {
    refreshVoices();
    window.speechSynthesis.onvoiceschanged = refreshVoices;
  }

  function isTTSSupported() {
    return "speechSynthesis" in window;
  }

  function isSTTSupported() {
    return Boolean(SpeechRecognitionCtor);
  }



  function stopSpeaking() {
    if (isTTSSupported()) {
      window.speechSynthesis.cancel();
    }
  }


    function pickVoice(locale) {
    if (!cachedVoices.length) refreshVoices();
    const normLocale = locale.toLowerCase().replace("_", "-");
    const prefix = normLocale.split("-")[0];
    return (
      cachedVoices.find((v) => v.lang.toLowerCase().replace("_", "-") === normLocale) ||
      cachedVoices.find((v) => v.lang.toLowerCase().replace("_", "-").startsWith(prefix)) ||
      null
    );
  }

  function speak(text, langCode, { onStart, onEnd, onError, localeOverride } = {}) {
    if (!isTTSSupported()) {
      if (onError) onError("Trình duyệt không hỗ trợ đọc văn bản.");
      return;
    }

    const clean = (text || "").trim();
    if (!clean) return;

    const locale = localeOverride || LOCALES[langCode] || "en-US";
    const wasSpeaking = window.speechSynthesis.speaking;
    window.speechSynthesis.cancel();

    const startNow = () => {
      const utter = new SpeechSynthesisUtterance(clean);
      utter.lang = locale;
      utter.rate = langCode === "ja" ? 0.9 : 0.95;

      const voice = pickVoice(locale);
      if (voice) utter.voice = voice;

      utter.onstart = () => onStart && onStart();
      utter.onend = () => onEnd && onEnd();
      utter.onerror = () =>
        onError && onError(`Không phát được giọng đọc (${locale}). Kiểm tra âm lượng hoặc giọng cài trên máy.`);

      window.speechSynthesis.speak(utter);
    };

    if (wasSpeaking) {
      setTimeout(startNow, 40);
    } else {
      startNow();
    }
  }



  function stopAllMic() {
    if (activeRecognition) {
      try {
        activeRecognition.onresult = null;
        activeRecognition.onerror = null;
        activeRecognition.onend = null;
        activeRecognition.abort();
      } catch {
        // ignore
      }
    }
    activeRecognition = null;
    activeMode = null;
  }

  function mapMicError(code) {
    switch (code) {
      case "not-allowed":
      case "service-not-allowed":
        return "Chưa cấp quyền micro. Hãy cho phép micro trên trình duyệt.";
      case "no-speech":
        return "Không nghe thấy giọng nói. Hãy thử nói gần mic hơn.";
      case "audio-capture":
        return "Không tìm thấy micro trên thiết bị.";
      case "network":
        return "Lỗi mạng khi nhận diện giọng nói.";
      default:
        return "Không nhận diện được giọng nói. Vui lòng thử lại.";
    }
  }

  // Chế độ nhập văn bản bằng giọng nói (nút mic kiểu bàn phím iPhone)
  function startDictation(langCode, { onStart, onInterim, onFinal, onEnd, onError } = {}) {
    if (!isSTTSupported()) {
      onError && onError("Trình duyệt này chưa hỗ trợ nhập giọng nói (nên dùng Chrome, Edge hoặc Safari).");
      return;
    }

    stopSpeaking();
    stopAllMic();

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = LOCALES[langCode] || "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    activeRecognition = recognition;
    activeMode = "dictation";

    recognition.onstart = () => onStart && onStart();

    recognition.onresult = (event) => {
      let interim = "";
      let finalText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += transcript;
        } else {
          interim += transcript;
        }
      }
      if (interim && onInterim) onInterim(interim);
      if (finalText && onFinal) onFinal(finalText.trim());
    };

    recognition.onerror = (event) => {
      if (event.error === "aborted") return;
      onError && onError(mapMicError(event.error));
    };

    recognition.onend = () => {
      activeRecognition = null;
      activeMode = null;
      onEnd && onEnd();
    };

    try {
      recognition.start();
    } catch {
      stopAllMic();
      onError && onError("Không mở được micro. Vui lòng thử lại.");
    }
  }

  // Chế độ thu âm kiểm tra phát âm
  function startPronunciationCheck(langCode, { onStart, onResult, onEnd, onError } = {}) {
    if (!isSTTSupported()) {
      onError && onError("Trình duyệt này chưa hỗ trợ thu âm kiểm tra phát âm (nên dùng Chrome, Edge hoặc Safari).");
      return;
    }

    stopSpeaking();
    stopAllMic();

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = LOCALES[langCode] || "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    activeRecognition = recognition;
    activeMode = "proncheck";

    recognition.onstart = () => onStart && onStart();

    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || "";
      if (onResult) onResult(spoken.trim());
    };

    recognition.onerror = (event) => {
      if (event.error === "aborted") return;
      onError && onError(mapMicError(event.error));
    };

    recognition.onend = () => {
      activeRecognition = null;
      activeMode = null;
      onEnd && onEnd();
    };

    try {
      recognition.start();
    } catch {
      stopAllMic();
      onError && onError("Không mở được micro để kiểm tra phát âm.");
    }
  }

  function getActiveMode() {
    return activeMode;
  }

  return {
    isTTSSupported,
    isSTTSupported,
    speak,
    stopSpeaking,
    startDictation,
    startPronunciationCheck,
    stopAllMic,
    getActiveMode
  };
})();

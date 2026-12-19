// =========================
// 音声再生＋口パク連動
// 再生中だけ window.setEsSpeaking(true) を送り、
// パーツ再生の口が動く
// =========================

export function initVoice(voiceToggle) {
  let currentAudio = null;
  let currentUrl = null;

  function setSpeaking(value) {
    if (typeof window.setEsSpeaking === "function") {
      window.setEsSpeaking(value);
    }
  }

  function stopCurrent() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    if (currentUrl) {
      URL.revokeObjectURL(currentUrl);
      currentUrl = null;
    }
    setSpeaking(false);
  }

  function playVoice(base64Audio) {
    if (!voiceToggle.checked) {
      return;
    }

    if (!base64Audio) {
      return;
    }

    try {
      // 前の音声が残っていたら止める（重なり防止）
      stopCurrent();

      const audioBytes =
        Uint8Array.from(
          atob(base64Audio),
          c => c.charCodeAt(0)
        );

      const audioBlob =
        new Blob(
          [audioBytes],
          {
            type: "audio/mpeg"
          }
        );

      const audioUrl =
        URL.createObjectURL(audioBlob);

      const audio =
        new Audio(audioUrl);

      currentAudio = audio;
      currentUrl = audioUrl;

      audio.onplay = () => {
        setSpeaking(true); // 口パク開始
      };

      audio.onended = () => {
        setSpeaking(false); // 口パク終了
        URL.revokeObjectURL(audioUrl);
        if (currentAudio === audio) {
          currentAudio = null;
          currentUrl = null;
        }
      };

      audio.onpause = () => {
        setSpeaking(false);
      };

      audio.onerror = () => {
        setSpeaking(false);
      };

      audio.play()
        .catch(error => {
          setSpeaking(false);
          console.warn(
            "音声再生できませんでした:",
            error
          );
        });

    } catch (error) {
      setSpeaking(false);
      console.error(
        "音声処理エラー:",
        error
      );
    }
  }

  return playVoice;
}

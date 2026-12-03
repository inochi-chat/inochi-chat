
export function initVoice(voiceToggle) {
  function playVoice(base64Audio) {
    if (!voiceToggle.checked) {
      return;
    }

    if (!base64Audio) {
      return;
    }

    try {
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

      audio.play()
        .catch(error => {
          console.warn(
            "音声再生できませんでした:",
            error
          );
        });

      audio.onended = () => {
        URL.revokeObjectURL(audioUrl);
      };

    } catch (error) {
      console.error(
        "音声処理エラー:",
        error
      );
    }
  }

  return playVoice;
}

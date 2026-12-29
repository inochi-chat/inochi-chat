// =========================
// 音声再生＋口パク連動
// 再生中だけ window.setEsSpeaking(true) を送り、
// パーツ再生の口が動く。
// さらに WebAudio の AnalyserNode で実際の音量（RMS）を測って
// window.setMouthLevel(0..1) を送り、声に合わせた口パクにする。
// 解析が使えない環境では何も送らず、従来の口パクに任せる。
// =========================

export function initVoice(voiceToggle) {
  let currentAudio = null;
  let currentUrl = null;
  // 解析用（AudioContext は使い回す。要素ごとの source は都度作る）
  let audioContext = null;
  let analyserState = null; // { audio, source, analyser, rafId }

  function setSpeaking(value) {
    if (typeof window.setEsSpeaking === "function") {
      window.setEsSpeaking(value);
    }
  }

  function setMouthLevel(value) {
    if (typeof window.setMouthLevel === "function") {
      window.setMouthLevel(value);
    }
  }

  function ensureAudioContext() {
    if (audioContext) return audioContext;
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      audioContext = new AudioContextClass();
    } catch (error) {
      audioContext = null;
    }
    return audioContext;
  }

  // 最初のユーザー操作で AudioContext を起こしておく
  // （音声再生は非同期の返答後なので、その時点では
  //  ユーザー操作の許可が切れていることがある）
  const unlockAudio = () => {
    const context = ensureAudioContext();
    if (context && context.state === "suspended") {
      context.resume().catch(() => {});
    }
  };
  window.addEventListener("pointerdown", unlockAudio, { passive: true });
  window.addEventListener("keydown", unlockAudio);

  function stopAnalyser(audio) {
    if (!analyserState) return;
    if (audio && analyserState.audio !== audio) return;
    cancelAnimationFrame(analyserState.rafId);
    try { analyserState.source.disconnect(); } catch (error) {}
    try { analyserState.analyser.disconnect(); } catch (error) {}
    analyserState = null;
    setMouthLevel(null); // 解析なし＝従来の口パクへ戻す
  }

  // audio 要素を AnalyserNode 経由で鳴らし、音量を送り続ける。
  // 経由させると AudioContext が止まっている間は無音になるので、
  // 動いているときだけ配線し、駄目なら通常再生に任せる。
  async function startAnalyser(audio) {
    if (analyserState?.audio === audio) return;
    const context = ensureAudioContext();
    if (!context) return;
    try {
      if (context.state === "suspended") {
        // 再開できなければ諦める（無音事故を避ける）
        await Promise.race([
          context.resume(),
          new Promise(resolve => setTimeout(resolve, 300))
        ]);
      }
      if (context.state !== "running" || currentAudio !== audio) return;

      const source = context.createMediaElementSource(audio);
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.55;
      source.connect(analyser);
      analyser.connect(context.destination);

      const state = { audio, source, analyser, rafId: 0 };
      analyserState = state;
      const samples = new Float32Array(analyser.fftSize);
      const byteSamples = new Uint8Array(analyser.fftSize);
      let smoothed = 0;

      const tick = () => {
        if (analyserState !== state) return;
        let rms = 0;
        if (typeof analyser.getFloatTimeDomainData === "function") {
          analyser.getFloatTimeDomainData(samples);
          for (const sample of samples) rms += sample * sample;
          rms = Math.sqrt(rms / samples.length);
        } else {
          analyser.getByteTimeDomainData(byteSamples);
          for (const sample of byteSamples) {
            const value = (sample - 128) / 128;
            rms += value * value;
          }
          rms = Math.sqrt(rms / byteSamples.length);
        }
        // 声のRMS（おおよそ0.02〜0.3）を口の開き具合へ
        const level = Math.max(0, Math.min(1, (rms - 0.008) * 3.6));
        // 開くのは速く、閉じるのは少しゆっくり
        smoothed += (level - smoothed) * (level > smoothed ? 0.65 : 0.3);
        setMouthLevel(smoothed);
        state.rafId = requestAnimationFrame(tick);
      };
      state.rafId = requestAnimationFrame(tick);
    } catch (error) {
      // CORS・非対応などで解析できないときは黙って従来方式へ。
      // source を作った後なら、音だけは出るよう直接つなぎ直す
      if (analyserState?.audio === audio) {
        try {
          analyserState.source.disconnect();
          analyserState.source.connect(context.destination);
        } catch (connectError) {}
        cancelAnimationFrame(analyserState.rafId);
        analyserState = null;
      }
      setMouthLevel(null);
    }
  }

  function stopCurrent() {
    if (currentAudio) {
      stopAnalyser(currentAudio);
      currentAudio.pause();
      currentAudio = null;
    }
    if (currentUrl) {
      URL.revokeObjectURL(currentUrl);
      currentUrl = null;
    }
    setSpeaking(false);
    setMouthLevel(null);
  }

  function playVoice(base64Audio) {
    if (!voiceToggle?.checked) {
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
        startAnalyser(audio); // 音量解析（失敗時は従来方式）
      };

      audio.onended = () => {
        stopAnalyser(audio);
        setSpeaking(false); // 口パク終了
        URL.revokeObjectURL(audioUrl);
        if (currentAudio === audio) {
          currentAudio = null;
          currentUrl = null;
        }
      };

      audio.onpause = () => {
        // stopCurrent からの pause では解析は止め済み。
        // それ以外の一時停止でも口は閉じる
        if (currentAudio === audio && !audio.ended) {
          stopAnalyser(audio);
        }
        setSpeaking(false);
      };

      audio.onerror = () => {
        stopAnalyser(audio);
        setSpeaking(false);
      };

      audio.play()
        .catch(error => {
          stopAnalyser(audio);
          setSpeaking(false);
          console.warn(
            "音声再生できませんでした:",
            error
          );
        });

    } catch (error) {
      setSpeaking(false);
      setMouthLevel(null);
      console.error(
        "音声処理エラー:",
        error
      );
    }
  }

  return playVoice;
}

// =========================
// 瞬き（まばたき）
// image.png と es_blink.png（目を閉じた画像）を
// 一瞬だけ差し替えて瞬きさせる
// =========================

export function initBlink() {
  const image = document.getElementById("characterImage");
  const area = document.getElementById("characterArea");
  if (!image) return;

  const OPEN_SRC = "image.png";
  const BLINK_SRC = "es_blink.png";

  // 動きを減らす設定の人には瞬きも止める
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  // 開いた目の画像でなければ瞬き対象ではない
  // （存在しない画像を取りに行って404にしない）
  if (!image.getAttribute("src")?.endsWith(OPEN_SRC)) {
    return;
  }

  // 瞬き画像を先に読み込んでおく（差し替え時のチラつき防止）
  const preload = new Image();
  preload.src = BLINK_SRC;

  let timer = null;

  function canBlink() {
    // VRM表示中・画面が見えていない時は瞬きしない
    if (document.hidden) return false;
    if (area?.classList.contains("vrm-mode")) return false;
    // 別の画像に変わっていたら触らない
    return image.getAttribute("src")?.endsWith(OPEN_SRC);
  }

  function blinkOnce(done) {
    if (!canBlink()) {
      done?.();
      return;
    }
    image.src = BLINK_SRC;
    setTimeout(() => {
      image.src = OPEN_SRC;
      done?.();
    }, 140); // 目を閉じている時間（ミリ秒）
  }

  function schedule() {
    // 2.4〜5.2秒のランダムな間隔で瞬き
    const wait = 2400 + Math.random() * 2800;
    timer = setTimeout(() => {
      blinkOnce(() => {
        // たまに二回続けて瞬きすると生きてる感が出る
        if (Math.random() < 0.18) {
          setTimeout(() => blinkOnce(schedule), 220);
        } else {
          schedule();
        }
      });
    }, wait);
  }

  schedule();

  // 必要になったら止められるように返す
  return () => clearTimeout(timer);
}

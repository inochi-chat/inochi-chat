// =========================
// アプリ内 確認／お知らせダイアログ
// ブラウザ標準の alert / confirm はスマホで見た目が浮き、
// 画面の流れも止めてしまうので、アプリ内の小さな窓で聞く。
// DOMが使えない環境では標準ダイアログへフォールバックする。
// =========================

let openDialog = null;

function buildDialog(message, { confirmLabel, cancelLabel }) {
  return new Promise(resolve => {
    if (!document.body) {
      resolve(cancelLabel ? window.confirm(message) : true);
      return;
    }
    // 前のダイアログが残っていたら閉じてから開く
    openDialog?.(false);

    const previouslyFocused = document.activeElement;
    const overlay = document.createElement("div");
    overlay.className = "inochi-dialog-overlay";

    const box = document.createElement("div");
    box.className = "inochi-dialog";
    box.setAttribute("role", "alertdialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", message);

    const text = document.createElement("p");
    text.className = "inochi-dialog-message";
    text.textContent = message;

    const actions = document.createElement("div");
    actions.className = "inochi-dialog-actions";

    const finish = value => {
      document.removeEventListener("keydown", onKeydown, true);
      overlay.remove();
      if (openDialog === finish) openDialog = null;
      previouslyFocused?.focus?.();
      resolve(value);
    };
    openDialog = finish;

    const onKeydown = event => {
      if (event.key === "Escape") {
        event.preventDefault();
        finish(false);
      }
    };
    document.addEventListener("keydown", onKeydown, true);
    overlay.addEventListener("click", event => {
      if (event.target === overlay) finish(false);
    });

    if (cancelLabel) {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "inochi-dialog-button";
      cancel.textContent = cancelLabel;
      cancel.addEventListener("click", () => finish(false));
      actions.appendChild(cancel);
    }

    const confirm = document.createElement("button");
    confirm.type = "button";
    confirm.className = "inochi-dialog-button primary";
    confirm.textContent = confirmLabel;
    confirm.addEventListener("click", () => finish(true));
    actions.appendChild(confirm);

    box.append(text, actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    // 誤タップ防止に、確認系はキャンセル側へ初期フォーカス
    (cancelLabel ? actions.firstChild : confirm).focus();
  });
}

export function showConfirm(message, options = {}) {
  return buildDialog(String(message), {
    confirmLabel: options.confirmLabel || "OK",
    cancelLabel: options.cancelLabel || "キャンセル"
  });
}

export function showNotice(message, options = {}) {
  return buildDialog(String(message), {
    confirmLabel: options.confirmLabel || "OK",
    cancelLabel: null
  });
}

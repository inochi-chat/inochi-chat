// =========================
// 画面の使いやすさ調整
// ダッシュボード折りたたみ／返答タップで消す
// =========================

export function initUiTweaks() {
  // ダッシュボード：見出しタップで折りたたみ
  const dashboard = document.querySelector(".home-dashboard");
  const dashboardHeader =
    document.querySelector(".home-dashboard-header");

  if (dashboard && dashboardHeader) {
    dashboardHeader.style.cursor = "pointer";
    dashboardHeader.title = "タップで折りたたみ";

    const applyCollapsed = collapsed => {
      dashboard.classList.toggle("collapsed", collapsed);
      localStorage.setItem(
        "inochiDashboardCollapsed",
        String(collapsed)
      );
    };

    applyCollapsed(
      localStorage.getItem("inochiDashboardCollapsed") === "true"
    );

    dashboardHeader.addEventListener("click", () => {
      applyCollapsed(!dashboard.classList.contains("collapsed"));
    });
  }

  // 返答吹き出し：タップで消す＋12秒で自動フェード
  const reply = document.getElementById("esReply");
  if (reply) {
    let fadeTimer = null;

    const scheduleFade = () => {
      if (fadeTimer) clearTimeout(fadeTimer);
      reply.style.opacity = "";
      if (!reply.textContent.trim()) return;
      fadeTimer = setTimeout(() => {
        reply.style.opacity = "0";
      }, 12000);
    };

    new MutationObserver(scheduleFade).observe(reply, {
      childList: true,
      characterData: true,
      subtree: true
    });

    reply.addEventListener("click", () => {
      reply.style.opacity = "0";
    });
  }
}

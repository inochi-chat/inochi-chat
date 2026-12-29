// =========================
// 画面の使いやすさ調整
// ダッシュボード折りたたみ
// セリフ窓は育成ゲーム風に常時表示（自動で消さない）
// =========================

export function initUiTweaks() {
  const dashboard = document.querySelector(".home-dashboard");
  const dashboardHeader =
    document.querySelector(".home-dashboard-header");

  if (dashboard && dashboardHeader) {
    dashboardHeader.style.cursor = "pointer";
    dashboardHeader.title = "タップで折りたたみ";

    const applyCollapsed = collapsed => {
      dashboard.classList.toggle("collapsed", collapsed);
      dashboardHeader.setAttribute(
        "aria-expanded", String(!collapsed));
      try {
        localStorage.setItem(
          "inochiDashboardCollapsed",
          String(collapsed)
        );
      } catch { /* 保存できなくても表示は続ける */ }
    };

    let savedCollapsed = false;
    try {
      savedCollapsed =
        localStorage.getItem("inochiDashboardCollapsed") === "true";
    } catch { /* 読めなければ開いた状態 */ }
    applyCollapsed(savedCollapsed);

    const toggle = () =>
      applyCollapsed(!dashboard.classList.contains("collapsed"));
    dashboardHeader.setAttribute("role", "button");
    dashboardHeader.setAttribute("tabindex", "0");
    dashboardHeader.setAttribute("aria-label", "予定カードの開閉");
    dashboardHeader.addEventListener("click", toggle);
    dashboardHeader.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    });
  }
}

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
}

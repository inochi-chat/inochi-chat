
export function initSettings({
  settingsButton,
  settingsOverlay,
  settingsPanel,
  settingsClose
}) {
  function openSettings() {
    settingsOverlay?.classList.add("open");
    settingsButton?.setAttribute("aria-expanded", "true");
  }

  function closeSettings() {
    settingsOverlay?.classList.remove("open");
    settingsButton?.setAttribute("aria-expanded", "false");
  }

  settingsButton?.addEventListener(
    "click",
    openSettings
  );

  settingsClose?.addEventListener(
    "click",
    closeSettings
  );

  settingsOverlay?.addEventListener(
    "click",
    function(event) {
      if (event.target === settingsOverlay) {
        closeSettings();
      }
    }
  );

  settingsPanel?.addEventListener(
    "click",
    function(event) {
      event.stopPropagation();
    }
  );

  document.addEventListener(
    "keydown",
    function(event) {
      if (event.key === "Escape") {
        closeSettings();
      }
    }
  );

  return closeSettings;
}

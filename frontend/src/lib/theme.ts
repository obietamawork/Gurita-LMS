export type Theme = "light" | "dark" | "system";

const SETTINGS_KEY = "user-settings";

export function readTheme(): Theme {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    if (["light", "dark", "system"].includes(stored.theme)) {
      return stored.theme as Theme;
    }
  } catch {
    // Invalid legacy settings are safely replaced on the next save.
  }
  return "system";
}

export function applyTheme(theme: Theme) {
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.classList.toggle(
    "dark",
    theme === "dark" || (theme === "system" && prefersDark),
  );
}

export function saveTheme(theme: Theme) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ theme }));
  applyTheme(theme);
}

export function initializeTheme() {
  applyTheme(readTheme());
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const handleChange = () => {
    const currentTheme = readTheme();
    if (currentTheme === "system") applyTheme(currentTheme);
  };
  media.addEventListener("change", handleChange);
  return () => media.removeEventListener("change", handleChange);
}

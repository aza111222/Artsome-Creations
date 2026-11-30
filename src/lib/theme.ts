export type Theme = "light" | "dark";

/**
 * Returns the theme to switch to and the value to remember.
 * Choosing the same theme as the device stores nothing, so the app follows the device again.
 */
export function toggleTheme(current: Theme, device: Theme) {
  const next: Theme = current === "dark" ? "light" : "dark";
  return { next, stored: next === device ? null : next };
}

/** Runs before first paint so a saved theme does not flash. */
export const themeScript = `try{var t=localStorage.getItem("artsome.theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

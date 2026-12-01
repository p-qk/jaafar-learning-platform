export const themes = [
  { id: "forest", name: "الغابة", colors: ["#1f5b4e", "#f5f6f1", "#e2cd99"] },
  { id: "ocean", name: "البحر", colors: ["#256986", "#edf5f8", "#b6dce9"] },
  { id: "plum", name: "البنفسج", colors: ["#78518a", "#f5eff7", "#e4c9e9"] },
  { id: "rose", name: "الورد", colors: ["#a64f72", "#fbf1f5", "#f1bbd0"] },
  { id: "sand", name: "الرمل", colors: ["#9c6040", "#f9f2e8", "#e8c798"] },
] as const;

export type ThemeId = typeof themes[number]["id"];
const storageKey = "educational-platform-theme";

export function isTheme(value: unknown): value is ThemeId {
  return themes.some((theme) => theme.id === value);
}

export function applyTheme(value: unknown) {
  if (typeof document === "undefined" || !isTheme(value)) return;
  document.documentElement.dataset.theme = value;
  localStorage.setItem(storageKey, value);
}

export function loadSavedTheme() {
  if (typeof window === "undefined") return;
  applyTheme(localStorage.getItem(storageKey));
}

// Apply the saved surface before React, activation, or the 3D engine load.
try {
  const preference = localStorage.getItem("atelier-theme") || "system";
  const dark =
    preference === "dark" ||
    (preference === "system" &&
      matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.style.backgroundColor = dark ? "#151917" : "#e5e4dd";
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
} catch {
  /* System CSS remains available if storage is disabled. */
}

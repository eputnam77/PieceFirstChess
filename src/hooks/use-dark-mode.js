import { useState, useEffect, useCallback } from "react";

// Not the older "chess-dark-mode": that was saved on the first visit, before
// anyone had chosen, so it doesn't say what the learner wants.
const KEY = "chess-theme";

const readChoice = () => {
  try {
    return localStorage.getItem(KEY) === "dark";
  } catch {
    return false;
  }
};

/**
 * Light unless the learner has chosen dark. The choice is saved only when they
 * make it. `index.html` reads it too, before the page is drawn.
 */
const useDarkMode = () => {
  const [isDarkMode, setIsDarkMode] = useState(readChoice);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDarkMode);
  }, [isDarkMode]);

  const toggleDarkMode = useCallback(() => {
    const isDark = !isDarkMode;
    setIsDarkMode(isDark);
    try {
      localStorage.setItem(KEY, isDark ? "dark" : "light");
    } catch {
      // Storage is blocked: the choice lasts until the page closes.
    }
  }, [isDarkMode]);

  return { isDarkMode, toggleDarkMode };
};

export default useDarkMode;

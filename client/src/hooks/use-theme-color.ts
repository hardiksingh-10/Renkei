import { useTheme } from "next-themes";
import { useEffect } from "react";

export function useThemeColor() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');

    if (themeColorMeta) {
      themeColorMeta.setAttribute(
        "content",
        resolvedTheme === "dark" ? "#0a0a0a" : "#eef1f7",
      );
    }
  }, [resolvedTheme]);
}

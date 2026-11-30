/**
 * Editor theme utility that manages Monaco editor themes.
 * Dedicated to RENKEI — The Unity of Olympus Greek Mythology Theme.
 *
 * By Kunal Das & Renkei Team
 */

import type { Monaco } from "@monaco-editor/react";
import { MONACO_THEMES } from "./monaco-themes";

export const OLYMPIAN_THEME_ID = "olympus-dark";

const DEFAULT_THEMES = {
  "olympus-dark": {
    name: "Olympian Obsidian & Gold (Sanctum)",
    variables: {
      "--toolbar-bg-secondary": "#0B0D12",
      "--panel-background": "#0B0D12",
      "--toolbar-foreground": "#F4EFE6",
      "--toolbar-bg-primary": "#D4AF37",
      "--toolbar-accent": "#D4AF37",
      "--panel-text-accent": "#0B0D12",
      "--status-bar-text": "#F0CE68",
    },
  },
  "vs-dark": {
    name: "Dark (Visual Studio)",
    variables: {
      "--toolbar-bg-secondary": "#0B0D12",
      "--panel-background": "#0B0D12",
      "--toolbar-foreground": "#F4EFE6",
      "--toolbar-bg-primary": "#D4AF37",
      "--toolbar-accent": "#D4AF37",
      "--panel-text-accent": "#0B0D12",
      "--status-bar-text": "#F0CE68",
    },
  },
  light: {
    name: "Light (Visual Studio)",
    variables: {
      "--toolbar-bg-secondary": "#0B0D12",
      "--panel-background": "#0B0D12",
      "--toolbar-foreground": "#F4EFE6",
      "--toolbar-bg-primary": "#D4AF37",
      "--toolbar-accent": "#D4AF37",
      "--panel-text-accent": "#0B0D12",
      "--status-bar-text": "#F0CE68",
    },
  },
};

const setCSSVariables = (variables: Record<string, string>) => {
  if (typeof document === "undefined") {
    return;
  }

  const root = document.documentElement;
  for (const [key, value] of Object.entries(variables)) {
    root.style.setProperty(key, value);
  }
};

let globalMonaco: Monaco | null = null;

export const registerMonaco = (monaco: Monaco) => {
  globalMonaco = monaco;

  // Define Olympian Obsidian & Burnished Gold theme in Monaco
  monaco.editor.defineTheme(OLYMPIAN_THEME_ID, {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "", foreground: "F4EFE6", background: "0B0D12" },
      { token: "keyword", foreground: "F0CE68", fontStyle: "bold" },
      { token: "storage", foreground: "D4AF37", fontStyle: "bold" },
      { token: "string", foreground: "34D399" },
      { token: "number", foreground: "F97316" },
      { token: "type", foreground: "A78BFA" },
      { token: "function", foreground: "38BDF8" },
      { token: "comment", foreground: "E6DEC860", fontStyle: "italic" },
      { token: "variable", foreground: "F4EFE6" },
      { token: "delimiter", foreground: "D4AF3780" },
    ],
    colors: {
      "editor.background": "#0B0D12",
      "editor.foreground": "#F4EFE6",
      "editorCursor.foreground": "#F0CE68",
      "editor.lineHighlightBackground": "#121620",
      "editorLineNumber.foreground": "#D4AF3750",
      "editorLineNumber.activeForeground": "#F0CE68",
      "editor.selectionBackground": "#D4AF3730",
      "editor.inactiveSelectionBackground": "#D4AF3715",
      "editorIndentGuide.background": "#D4AF3715",
      "editorIndentGuide.activeBackground": "#D4AF3740",
      "editorGutter.background": "#0B0D12",
      "editorWidget.background": "#121620",
      "editorWidget.border": "#D4AF3750",
    },
  });

  const savedTheme =
    typeof localStorage !== "undefined"
      ? localStorage.getItem("editorTheme")
      : null;

  // Always prefer Olympian Dark or saved custom theme (never fallback to white light mode)
  if (savedTheme && savedTheme !== "light") {
    monaco.editor.setTheme(savedTheme);
  } else {
    monaco.editor.setTheme(OLYMPIAN_THEME_ID);
  }
};

export const initEditorTheme = () => {
  if (typeof window === "undefined") {
    return;
  }

  // Force dark mode class across document
  document.documentElement.classList.add("dark");
  document.documentElement.classList.remove("light");

  const olympianConfig = DEFAULT_THEMES["olympus-dark"];
  setCSSVariables(olympianConfig.variables);
  setCSSVariables({ "--status-bar-text": "#F0CE68" });

  const savedTheme = localStorage.getItem("editorTheme");

  if (savedTheme && savedTheme in MONACO_THEMES) {
    try {
      const themeData =
        MONACO_THEMES[savedTheme as keyof typeof MONACO_THEMES];
      setCSSVariables({
        "--toolbar-bg-primary": themeData.colors[
          "editor.selectionBackground"
        ]?.slice(0, 7) || "#D4AF37",
        "--toolbar-bg-secondary": "#0B0D12",
        "--toolbar-foreground": "#F4EFE6",
        "--toolbar-accent": "#D4AF37",
        "--panel-text-accent": "#0B0D12",
        "--panel-background": "#0B0D12",
        "--status-bar-text": "#F0CE68",
      });
    } catch {
      setCSSVariables(olympianConfig.variables);
    }
  } else {
    localStorage.setItem("editorTheme", OLYMPIAN_THEME_ID);
  }
};

export const applyEditorTheme = (themeKey: string): string => {
  if (typeof window === "undefined") {
    return "dark";
  }

  localStorage.setItem("editorTheme", themeKey);
  if (globalMonaco) {
    globalMonaco.editor.setTheme(themeKey);
  }

  document.documentElement.classList.add("dark");
  document.documentElement.classList.remove("light");

  const olympianConfig = DEFAULT_THEMES["olympus-dark"];

  if (themeKey === OLYMPIAN_THEME_ID || !(themeKey in MONACO_THEMES)) {
    setCSSVariables(olympianConfig.variables);
    return "dark";
  }

  try {
    const themeData = MONACO_THEMES[themeKey as keyof typeof MONACO_THEMES];
    setCSSVariables({
      "--toolbar-bg-primary":
        themeData.colors["editor.selectionBackground"]?.slice(0, 7) || "#D4AF37",
      "--toolbar-bg-secondary": "#0B0D12",
      "--toolbar-foreground": "#F4EFE6",
      "--toolbar-accent": "#D4AF37",
      "--panel-text-accent": "#0B0D12",
      "--panel-background": "#0B0D12",
      "--status-bar-text": "#F0CE68",
    });
    return "dark";
  } catch {
    setCSSVariables(olympianConfig.variables);
    return "dark";
  }
};

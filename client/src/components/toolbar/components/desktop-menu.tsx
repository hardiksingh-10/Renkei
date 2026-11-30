/**
 * Desktop menubar component that provides keyboard shortcuts and actions.
 * Features:
 * - Menu categories with keyboard shortcuts
 * - Panel toggle actions
 * - Editor command bindings
 *
 * By Kunal Das
 */

import { useEffect, useRef } from "react";

import {
  Menubar,
  MenubarContent,
  MenubarMenu,
  MenubarTrigger,
} from "@/components/ui/menubar";

import { createMenuConfig } from "../menu-config";
import type { MenuProps } from "../types";
import { SharedMenuItem } from "./shared-menu-item";

const DesktopMenu = ({
  modKey,
  actions,
  notepad,
  terminal,
  webcam,
  livePreview,
}: MenuProps) => {
  const menuConfig = createMenuConfig(
    modKey,
    notepad,
    terminal,
    webcam,
    livePreview,
  );

  const menubarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Alt" && !e.ctrlKey && !e.shiftKey && !e.metaKey) {
        e.preventDefault();
        menubarRef.current?.focus();
      }
    };

    window.addEventListener("keyup", handleKeyUp);
    return () => window.removeEventListener("keyup", handleKeyUp);
  }, []);

  return (
    <Menubar
      className="hidden h-fit border-none bg-transparent p-0 md:flex"
      ref={menubarRef}
    >
      {menuConfig.map((group) => (
        <MenubarMenu key={group.label}>
          <MenubarTrigger className="px-2.5 py-1 font-['Cinzel',serif] text-xs font-semibold tracking-wider text-[#E6DEC8] transition-colors hover:bg-[#D4AF37]/15 hover:text-[#F0CE68] cursor-pointer rounded">
            {group.label}
          </MenubarTrigger>
          <MenubarContent className="ml-1 border border-[#D4AF37]/30 bg-[#0B0D12] text-[#F4EFE6] shadow-[0_8px_32px_rgba(0,0,0,0.85)]" loop>
            {group.items.map((item, index) => (
              <SharedMenuItem
                actions={actions}
                item={item}
                key={typeof item === "string" ? `sep-${index}` : item.label}
              />
            ))}
          </MenubarContent>
        </MenubarMenu>
      ))}
    </Menubar>
  );
};

export { DesktopMenu };

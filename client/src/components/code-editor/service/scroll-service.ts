import type { Scroll } from "@/types/scroll";

import type * as monaco from "monaco-editor";
import type { RefObject } from "react";

import { storage } from "@/lib/services/storage";

export const updateScroll = (
  editorInstanceRef: RefObject<monaco.editor.IStandaloneCodeEditor | null>,
  userID: string,
  scroll: Scroll,
): void => {
  const editor = editorInstanceRef.current;
  if (!editor) {
    return;
  }

  if (storage.getFollowUserId() !== userID) {
    return;
  }

  editor.setScrollPosition({ scrollLeft: scroll[0], scrollTop: scroll[1] });
};

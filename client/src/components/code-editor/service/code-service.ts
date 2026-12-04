import type { EditOp } from "@/types/operation";

import type * as monaco from "monaco-editor";
import type { RefObject } from "react";

export const updateCode = (
  op: EditOp,
  editorInstanceRef: RefObject<monaco.editor.IStandaloneCodeEditor | null>,
  skipUpdateRef: RefObject<boolean>,
): void => {
  const editor = editorInstanceRef.current;
  if (!editor) {
    return;
  }

  skipUpdateRef.current = true;
  const model = editor.getModel();
  if (model) {
    model.pushEditOperations(
      [],
      [
        {
          forceMoveMarkers: true,
          text: op[0],
          range: {
            startLineNumber: op[1],
            startColumn: op[2],
            endLineNumber: op[3],
            endColumn: op[4],
          },
        },
      ],
      () => [],
    );
  }
  skipUpdateRef.current = false;
};

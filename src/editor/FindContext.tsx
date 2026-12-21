import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { Editor } from "@tiptap/core";

interface FindRegistry {
  register: (editor: Editor) => () => void;
  editors: () => Editor[];
  /** Changes every time an editor is registered/unregistered */
  version: number;
}

const Ctx = createContext<FindRegistry | null>(null);

/** Groups a page's editors so Ctrl+F searches all of them. */
export function FindProvider({ children }: { children: ReactNode }) {
  const set = useRef(new Set<Editor>());
  const [version, setVersion] = useState(0);

  const register = useCallback((editor: Editor) => {
    set.current.add(editor);
    setVersion((v) => v + 1);
    return () => {
      set.current.delete(editor);
      setVersion((v) => v + 1);
    };
  }, []);

  // In on-screen order
  const editors = useCallback(
    () =>
      [...set.current]
        .filter((e) => !e.isDestroyed)
        .sort((a, b) =>
          a.view.dom.compareDocumentPosition(b.view.dom) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
        ),
    [],
  );

  const value = useMemo(() => ({ register, editors, version }), [register, editors, version]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFindRegistry() {
  return useContext(Ctx);
}

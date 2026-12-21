import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

export interface DismissOptions {
  /** Elements that also count as inside for clicks (e.g. the button that opens the panel) */
  anchors?: RefObject<Element | null>[];
  /** Close on Escape pressed anywhere in the window */
  escape?: boolean;
  /** Attach the outside-click listener on the next tick, so the click that opened the panel doesn't close it */
  defer?: boolean;
  /** Listen for the outside mousedown in the capture phase */
  capture?: boolean;
  /** Close when anything outside the panel scrolls */
  scroll?: boolean;
  /** Close when the window is resized */
  resize?: boolean;
  /** Close when the window loses focus */
  blur?: boolean;
}

/**
 * Closes a floating panel while `open`: on a mousedown outside `panel` (and the `anchors`), and optionally
 * on Escape, outside scroll, window resize or window blur. `onClose` may change between renders.
 */
export function useDismiss(
  open: boolean,
  panel: RefObject<Element | null>,
  onClose: () => void,
  { anchors = [], escape = false, defer = false, capture = false, scroll = false, resize = false, blur = false }: DismissOptions = {},
) {
  const latest = useRef({ onClose, anchors });
  useLayoutEffect(() => { latest.current = { onClose, anchors }; });

  useEffect(() => {
    if (!open) return;
    const close = () => latest.current.onClose();
    const isInside = (t: Node) => panel.current?.contains(t) || latest.current.anchors.some((a) => a.current?.contains(t));
    const onDown = (e: MouseEvent) => { if (!isInside(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const onScroll = (e: Event) => { if (!panel.current?.contains(e.target as Node)) close(); };

    let timer: ReturnType<typeof setTimeout> | undefined;
    if (defer) timer = setTimeout(() => window.addEventListener("mousedown", onDown, capture));
    else window.addEventListener("mousedown", onDown, capture);
    if (escape) window.addEventListener("keydown", onKey);
    if (scroll) window.addEventListener("scroll", onScroll, true);
    if (resize) window.addEventListener("resize", close);
    if (blur) window.addEventListener("blur", close);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("mousedown", onDown, capture);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [open, panel, defer, capture, escape, scroll, resize, blur]);
}

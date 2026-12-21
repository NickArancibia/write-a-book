import { cloneElement, useEffect, useRef, useState, type ReactElement, type Ref } from "react";
import { createPortal } from "react-dom";

interface Props {
  label: string;
  /** A single element that accepts a ref and events (e.g. <button>) */
  children: ReactElement<{
    ref?: Ref<HTMLElement>; onMouseEnter?: () => void; onMouseLeave?: () => void; onFocus?: () => void; onBlur?: () => void;
    onPointerDown?: (e: React.PointerEvent<HTMLElement>) => void;
  }>;
  side?: "top" | "bottom";
  delay?: number;
}

/** Custom tooltip (replaces the system's native `title`). */
export function Tooltip({ label, children, side = "top", delay = 350 }: Props) {
  const anchor = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number; side: "top" | "bottom" } | null>(null);

  const show = () => {
    timer.current = setTimeout(() => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const s = side === "top" && r.top < 44 ? "bottom" : side;
      setPos({ x: r.left + r.width / 2, y: s === "top" ? r.top : r.bottom, side: s });
    }, delay);
  };
  const hide = () => {
    if (timer.current) clearTimeout(timer.current);
    setPos(null);
  };
  useEffect(() => hide, []);

  return (
    <>
      {cloneElement(children, {
        ref: anchor,
        onMouseEnter: show,
        onMouseLeave: hide,
        // Shown for keyboard focus; the focus left by a click doesn't show it again
        onFocus: () => { if (anchor.current?.matches(":focus-visible")) show(); },
        onBlur: hide,
        // Hidden on click: if the button disappears or moves (e.g. collapsing the sidebar), it doesn't linger
        onPointerDown: (e: React.PointerEvent<HTMLElement>) => { hide(); children.props.onPointerDown?.(e); },
      })}
      {pos &&
        createPortal(
          <div
            role="tooltip"
            className={`ui-tooltip ui-tooltip--${pos.side}`}
            style={{ left: Math.min(Math.max(pos.x, 70), window.innerWidth - 70), top: pos.y }}
          >
            {label}
          </div>,
          document.body,
        )}
    </>
  );
}

import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDismiss } from "./useDismiss";

interface Props {
  /** Button that opens/closes: receives whether it's open and the toggle function */
  trigger: (open: boolean, toggle: () => void, ref: React.RefObject<HTMLButtonElement | null>) => ReactNode;
  children: (close: () => void) => ReactNode;
  width?: number;
  ariaLabel: string;
}

/** Floating panel anchored to a button (closes on outside click or Esc). */
export function Popover({ trigger, children, width = 260, ariaLabel }: Props) {
  const anchor = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const close = () => setRect(null);
  const toggle = () => setRect(rect ? null : anchor.current?.getBoundingClientRect() ?? null);

  // the outside-click listener starts after the click that opened it
  useDismiss(!!rect, pop, close, { anchors: [anchor], escape: true, defer: true });

  return (
    <>
      {trigger(!!rect, toggle, anchor)}
      {rect && createPortal(
        <div
          ref={pop}
          role="dialog"
          aria-label={ariaLabel}
          className="ui-popover ui-popover--panel"
          style={{
            width,
            left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 12)),
            ...(window.innerHeight - rect.bottom < 320 ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
          }}
          onMouseDown={(e) => { if ((e.target as HTMLElement).closest("button")) e.preventDefault(); }}
        >
          {children(close)}
        </div>,
        document.body,
      )}
    </>
  );
}

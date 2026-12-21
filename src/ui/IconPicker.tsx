import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { useDismiss } from "./useDismiss";

interface Props {
  value: string;
  icons: Record<string, LucideIcon>;
  onChange: (key: string) => void;
  ariaLabel: string;
  /** Optional text next to the icon in the button */
  label?: string;
}

/** Pick an icon from a grid (custom popover). */
export function IconPicker({ value, icons, onChange, ariaLabel, label }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const Current = icons[value];

  useDismiss(!!rect, pop, () => setRect(null), { anchors: [trigger], escape: true });

  const width = 296;
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`ui-icon-picker ${rect ? "is-open" : ""}`}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        onClick={() => setRect(rect ? null : trigger.current!.getBoundingClientRect())}
      >
        <span className="ui-icon-picker__icon">{Current && <Current size={16} />}</span>
        {label && <span className="ui-icon-picker__label">{label}</span>}
        <ChevronDown size={14} className="ui-select__chevron" />
      </button>
      {rect &&
        createPortal(
          <div
            ref={pop}
            role="dialog"
            aria-label={ariaLabel}
            className="ui-popover ui-icon-grid"
            style={{
              width,
              left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 12)),
              ...(window.innerHeight - rect.bottom < 280 ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
            }}
          >
            {Object.entries(icons).map(([key, Icon]) => (
              <button
                key={key}
                type="button"
                className={`ui-icon-grid__item ${key === value ? "is-selected" : ""}`}
                aria-label={key}
                onClick={() => { onChange(key); setRect(null); }}
              >
                <Icon size={17} />
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

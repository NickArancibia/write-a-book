import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { useDismiss } from "./useDismiss";

export interface SelectOption {
  value: string;
  label: string;
  /** Indentation to show hierarchies (province within nation…) */
  depth?: number;
  muted?: boolean;
  /** Render the option in this typeface (e.g. a font picker) */
  fontFamily?: string;
  /** Heading of an option group: not selectable (hidden while searching) */
  heading?: boolean;
}

interface Props {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  searchPlaceholder?: string;
  emptyLabel?: string;
  /** Shows a search box from this number of options on */
  searchThreshold?: number;
  /** Accepts values that aren't in the list: turns what's typed in the box on top into an option (null = not valid) */
  custom?: (typed: string) => SelectOption | null;
  size?: "sm" | "md";
  ariaLabel?: string;
}

/** Custom dropdown (replaces the native <select>). Keyboard: ↑ ↓ Enter Esc. */
export function Select({ value, options, onChange, searchPlaceholder = "", emptyLabel = "—", searchThreshold = 8, custom, size = "md", ariaLabel }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const current = options.find((o) => o.value === value);
  const searchable = !!custom || options.length >= searchThreshold;
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) return options;
    const found = options.filter((o) => !o.heading && o.label.toLocaleLowerCase().includes(q));
    // What was typed goes first, so Enter picks exactly that
    const typed = custom?.(q);
    return typed ? [typed, ...found.filter((o) => o.value !== typed.value)] : found;
  }, [options, query, custom]);
  /** Next selectable option from `i` in direction `dir` (headings are skipped) */
  const step = (i: number, dir: 1 | -1) => {
    for (let k = i + dir; k >= 0 && k < filtered.length; k += dir) if (!filtered[k].heading) return k;
    return i;
  };

  const openMenu = () => {
    setRect(trigger.current?.getBoundingClientRect() ?? null);
    setQuery("");
    const at = options.findIndex((o) => o.value === value && !o.heading);
    setActive(at >= 0 ? at : Math.max(0, options.findIndex((o) => !o.heading)));
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };
  const choose = (o: SelectOption | undefined) => {
    if (!o || o.heading) return;
    onChange(o.value);
    close();
  };

  // Close on outside click, on scroll or on window resize
  useDismiss(open, pop, () => close(false), { anchors: [trigger], scroll: true, resize: true });

  useLayoutEffect(() => {
    if (open) (pop.current?.querySelector("input") ?? pop.current)?.focus();
  }, [open]);

  useEffect(() => {
    pop.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => step(i, 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => step(i, -1)); }
    else if (e.key === "Enter") { e.preventDefault(); choose(filtered[active]); }
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); close(); }
  };

  // Open upward if it doesn't fit below
  const below = rect ? window.innerHeight - rect.bottom : 0;
  const placeAbove = rect ? below < 260 && rect.top > below : false;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`ui-select ui-select--${size} ${open ? "is-open" : ""}`}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={(e) => {
          if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openMenu(); }
        }}
      >
        <span className={current && !current.muted ? "" : "ui-select__placeholder"} style={{ fontFamily: current?.fontFamily }}>{current?.label ?? emptyLabel}</span>
        <ChevronsUpDown size={14} className="ui-select__chevron" />
      </button>
      {open && rect &&
        createPortal(
          <div
            ref={pop}
            className={`ui-popover ${placeAbove ? "ui-popover--above" : ""}`}
            style={{
              // Never past the window's right edge
              left: Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 220) - 12)),
              width: Math.max(rect.width, 220),
              ...(placeAbove ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
            }}
            tabIndex={-1}
            onKeyDown={onKey}
          >
            {searchable && (
              <div className="ui-popover__search">
                {!custom && <Search size={13} />}
                <input
                  value={query}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder || ariaLabel}
                  onChange={(e) => { setQuery(e.target.value); setActive(0); }}
                />
              </div>
            )}
            <ul role="listbox" className="ui-popover__list">
              {filtered.map((o, i) => o.heading ? (
                <li key={`h:${o.value}`} role="presentation" className="ui-option ui-option--heading">{o.label}</li>
              ) : (
                <li
                  key={o.value}
                  role="option"
                  aria-selected={o.value === value}
                  data-index={i}
                  className={`ui-option ${i === active ? "is-active" : ""} ${o.muted ? "is-muted" : ""}`}
                  style={{ paddingLeft: 12 + (query ? 0 : (o.depth ?? 0) * 14), fontFamily: o.fontFamily }}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => { e.preventDefault(); choose(o); }}
                >
                  <span>{o.label}</span>
                  {o.value === value && <Check size={14} />}
                </li>
              ))}
              {filtered.length === 0 && <li className="ui-option is-empty">—</li>}
            </ul>
          </div>,
          document.body,
        )}
    </>
  );
}

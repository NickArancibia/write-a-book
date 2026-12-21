import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDismiss } from "./useDismiss";

export type MenuEntry =
  | { kind?: "item"; label: string; icon?: ReactNode; shortcut?: string; danger?: boolean; disabled?: boolean; onSelect: () => void }
  | { kind: "heading"; label: string }
  | { kind: "separator" };

const isAction = (it: MenuEntry): it is Extract<MenuEntry, { onSelect: () => void }> => "onSelect" in it;

interface Props {
  /** Anchor point (cursor or a button's edge), in window coordinates */
  at: { x: number; y: number };
  items: MenuEntry[];
  onClose: () => void;
  ariaLabel?: string;
}

/** Action menu (right-click or ⋯ button). Keyboard: ↑ ↓ Enter Esc. */
export function Menu({ at, items, onClose, ariaLabel }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(at);
  const actionable = items.map((it, i) => (isAction(it) && !it.disabled ? i : -1)).filter((i) => i >= 0);
  const [active, setActive] = useState(-1);

  // Keep the menu inside the window
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    setPos({
      x: at.x + width > window.innerWidth - 8 ? Math.max(8, at.x - width) : at.x,
      y: at.y + height > window.innerHeight - 8 ? Math.max(8, at.y - height) : at.y,
    });
    el.focus();
  }, [at]);

  useDismiss(true, ref, onClose, { capture: true, scroll: true, resize: true, blur: true });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    return () => { previous?.focus?.(); };
  }, [onClose]);

  const choose = (i: number) => {
    const it = items[i];
    if (!it || !isAction(it) || it.disabled) return;
    onClose();
    it.onSelect();
  };

  const onKey = (e: React.KeyboardEvent) => {
    const at = actionable.indexOf(active);
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(actionable[(at + 1) % actionable.length]); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(actionable[(at - 1 + actionable.length) % actionable.length]); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(active); }
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); onClose(); }
  };

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={ariaLabel}
      tabIndex={-1}
      className="ui-menu"
      style={{ left: pos.x, top: pos.y }}
      onKeyDown={onKey}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((it, i) =>
        it.kind === "separator" ? (
          <div key={i} className="ui-menu__sep" role="separator" />
        ) : it.kind === "heading" ? (
          <div key={i} className="ui-menu__heading" role="presentation">{it.label}</div>
        ) : (
          <button
            key={i}
            type="button"
            role="menuitem"
            disabled={it.disabled}
            className={`ui-menu__item ${it.danger ? "is-danger" : ""} ${i === active ? "is-active" : ""}`}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(-1)}
            onClick={() => choose(i)}
          >
            <span className="ui-menu__icon">{it.icon}</span>
            <span className="ui-menu__label">{it.label}</span>
            {it.shortcut && <span className="ui-menu__shortcut">{it.shortcut}</span>}
          </button>
        ),
      )}
    </div>,
    document.body,
  );
}

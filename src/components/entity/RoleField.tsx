import { useRef, useState } from "react";
import { ChevronsUpDown } from "lucide-react";
import { Menu, Select, type SelectOption } from "../../ui";
import { DraftInput } from "../../editor/DraftInput";

interface Props {
  value: string;
  options: SelectOption[];
  /** Value meaning "other relation": typed by hand instead of picked from the list */
  otherValue: string;
  note: string;
  placeholder: string;
  ariaLabel: string;
  autoFocus?: boolean;
  onChange: (value: string) => void;
  onNote: (note: string) => void;
}

/**
 * Relation type: a list of options, except "Otra…" (Other…), which turns into a free-text
 * field in the same spot (with a small arrow to go back to the list).
 */
export function RoleField({ value, options, otherValue, note, placeholder, ariaLabel, autoFocus, onChange, onNote }: Props) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [focusNext, setFocusNext] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  if (value !== otherValue) {
    return (
      <Select
        size="sm"
        value={value}
        options={options}
        ariaLabel={ariaLabel}
        onChange={(v) => { if (v === otherValue) setFocusNext(true); onChange(v); }}
      />
    );
  }
  return (
    <div ref={wrap} className="role-free">
      <DraftInput
        variant="bare"
        className="role-free__input"
        value={note}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoFocus={autoFocus || focusNext}
        onCommit={onNote}
      />
      <button
        type="button"
        className="role-free__toggle"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        onClick={() => { const r = wrap.current!.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 4 }); }}
      >
        <ChevronsUpDown size={14} />
      </button>
      {menu && (
        <Menu
          at={menu}
          ariaLabel={ariaLabel}
          onClose={() => setMenu(null)}
          items={options.map((o) => ({ label: String(o.label), onSelect: () => { setMenu(null); if (o.value !== otherValue) onChange(o.value); } }))}
        />
      )}
    </div>
  );
}

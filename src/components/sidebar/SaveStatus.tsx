import { Check } from "lucide-react";
import { useApp } from "../../store";
import { useT } from "../../i18n";
import { useEditorsDirty } from "../../editor/pendingEdits";

type SaveStatusValue = "editing" | "saving" | "saved" | "error";

/** Combined state: editors with undelivered changes + pending disk write. */
function useSaveStatus(): SaveStatusValue {
  const dirty = useEditorsDirty();
  const saveState = useApp((s) => s.saveState);
  if (saveState === "error") return "error";
  if (dirty) return "editing";
  return saveState === "pending" ? "saving" : "saved";
}

/** Text + status dot (used by the sidebar). */
export function SaveStatusText() {
  const t = useT();
  const status = useSaveStatus();
  return (
    <span className={`save-status save-status--${status}`}>
      {status === "saved" ? <Check size={12} strokeWidth={3} /> : <span className="save-status__dot" />}
      {t.save[status]}
    </span>
  );
}

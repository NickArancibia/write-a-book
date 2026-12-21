import { CircleDot } from "lucide-react";
import { useT } from "../../i18n";
import { usePendingEntries } from "../../hooks/usePendingEntries";
import { Heading } from "../../ui";
import { PendingList } from "./PendingList";

export function PendingView() {
  const t = useT();
  const entries = usePendingEntries();

  return (
    <div className="editor-page">
      <Heading aside={entries.length || undefined}>{t.pend.title}</Heading>
      <p className="page-hint">{t.pend.hint}</p>
      {entries.length === 0 ? (
        <div className="empty-state">
          <CircleDot size={22} />
          <p>{t.pend.empty}</p>
        </div>
      ) : (
        <PendingList entries={entries} grouped />
      )}
    </div>
  );
}

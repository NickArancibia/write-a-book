import type { ReactNode } from "react";
import { X } from "lucide-react";
import { useApp } from "../../store";
import { useT } from "../../i18n";
import { IconButton, Select, type SelectOption } from "../../ui";

type Target = Parameters<ReturnType<typeof useApp.getState>["select"]>[0];

/** "+ Add …" dropdown of a link list: shows `label` and never keeps the picked value. */
export function AddPicker({ label, options, onAdd, searchThreshold = 6 }: {
  label: string;
  options: SelectOption[];
  onAdd: (id: string) => void;
  searchThreshold?: number;
}) {
  const t = useT();
  return (
    <Select
      size="sm"
      value=""
      emptyLabel={`+ ${label}`}
      options={options}
      searchThreshold={searchThreshold}
      searchPlaceholder={t.sidebar.search}
      onChange={onAdd}
    />
  );
}

/** Name in a link row: opens the linked entry (or chapter). */
export function LinkName({ to, children }: { to: Target; children: ReactNode }) {
  const select = useApp((s) => s.select);
  return <button className="link-name" onClick={() => select(to)}>{children}</button>;
}

/** Remove button at the end of a link row: deletes the relation. */
export function RemoveLink({ relationId, label }: { relationId: string; label: string }) {
  const removeRelation = useApp((s) => s.removeRelation);
  return <IconButton label={label} icon={<X size={14} />} onClick={() => removeRelation(relationId)} />;
}

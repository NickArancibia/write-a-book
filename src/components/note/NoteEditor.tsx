import { useState } from "react";
import { StickyNote, Trash2 } from "lucide-react";
import { useApp } from "../../store";
import { useT } from "../../i18n";
import { RichText } from "../../editor/RichText";
import { FindProvider } from "../../editor/FindContext";
import { FindBar } from "../../editor/FindBar";
import { Badge, ConfirmDialog, IconButton } from "../../ui";
import { DraftInput } from "../../editor/DraftInput";

export function NoteEditor({ id }: { id: string }) {
  const t = useT();
  const doc = useApp((s) => s.docs.find((d) => d.id === id));
  const content = useApp((s) => s.contents[id] ?? "");
  const updateDocMeta = useApp((s) => s.updateDocMeta);
  const updateDocContent = useApp((s) => s.updateDocContent);
  const deleteDoc = useApp((s) => s.deleteDoc);
  const [confirming, setConfirming] = useState(false);

  if (!doc) return null;
  const docId = doc.id;

  return (
    <FindProvider>
      <div className="editor-page" key={doc.id}>
        <FindBar />
        <header className="page-head">
          <Badge tone="neutral" icon={<StickyNote size={12} strokeWidth={2.4} />}>{t.note.chip}</Badge>
          <div className="page-head__actions">
            <IconButton label={t.note.delete} tone="danger" icon={<Trash2 size={16} />} onClick={() => setConfirming(true)} />
          </div>
        </header>
        <DraftInput
          variant="display"
          className="page-title"
          placeholder={t.note.titlePlaceholder}
          value={doc.title}
          autoFocus={doc.title === ""}
          onCommit={(title) => updateDocMeta(docId, { title })}
        />
        <RichText
          appearance="page"
          ownerId={doc.id}
          field="content"
          value={content}
          placeholder={t.note.placeholder}
          onChange={(v) => updateDocContent(doc.id, v)}
        />
        {confirming && (
          <ConfirmDialog
            title={t.note.confirmTitle}
            message={t.common.deleteForever(doc.title || t.common.untitled)}
            confirmLabel={t.common.delete}
            cancelLabel={t.common.cancel}
            danger
            onCancel={() => setConfirming(false)}
            onConfirm={() => { setConfirming(false); void deleteDoc(doc.id); }}
          />
        )}
      </div>
    </FindProvider>
  );
}

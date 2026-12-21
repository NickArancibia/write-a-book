import { ExternalLink } from "lucide-react";
import { useT } from "../i18n";
import { Button, Modal } from "../ui";
import { openExternal } from "../lib/openExternal";
import { LANGUAGETOOL_URL } from "./grammarClient";

/** Before turning the grammar check on for the first time: what it does and where the text goes. */
export function GrammarDialog({ onAccept, onClose }: { onAccept: () => void; onClose: () => void }) {
  const t = useT();
  return (
    <Modal
      title={t.grammar.dialogTitle}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>{t.grammar.decline}</Button>
          <Button variant="primary" onClick={onAccept} autoFocus>{t.grammar.accept}</Button>
        </>
      }
    >
      <div className="grammar-dialog">
        {t.grammar.dialogBody.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
        <button type="button" className="grammar-dialog__link" onClick={() => void openExternal(LANGUAGETOOL_URL)}>
          <ExternalLink size={14} /> {t.grammar.more}
        </button>
      </div>
    </Modal>
  );
}

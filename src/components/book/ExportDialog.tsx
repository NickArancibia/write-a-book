import { useState } from "react";
import { useApp } from "../../store";
import { dictFor, useT } from "../../i18n";
import { baseLanguage } from "../../model/language";
import { ExportFormat, collectBook, exportFileName, renderExport, saveFile, type ExportOptions } from "../../export";
import { EXPORT_FORMATS, loadExportChoices, saveExportChoices, type ExportChoices } from "./exportChoices";
import { Button, Checkbox, Modal, Segmented } from "../../ui";
import { DocKind } from "../../model/documents";

type Status = { kind: "idle" } | { kind: "working"; text: string } | { kind: "done"; path: string } | { kind: "error" };

/** Export a book: pick the format and a couple of options, then where to save it. */
export function ExportDialog({ bookId, onClose }: { bookId: string; onClose: () => void }) {
  const t = useT();
  const [choice, setChoice] = useState(loadExportChoices);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const book = useApp((s) => s.docs.find((d) => d.id === bookId));
  const hasChapters = useApp((s) => s.docs.some((d) => d.parentId === bookId && d.kind === DocKind.Chapter));
  if (!book) return null;

  const update = (next: ExportChoices) => { setChoice(next); saveExportChoices(next); };
  const setOption = (key: keyof ExportOptions, on: boolean) => update({ ...choice, options: { ...choice.options, [key]: on } });

  const run = async () => {
    const { docs, contents, bookFormat } = useApp.getState();
    const lang = baseLanguage(bookFormat.language);
    const data = collectBook(book, docs, contents, bookFormat, choice.options, lang, dictFor(lang).export.chapterWord);
    setStatus({ kind: "working", text: t.export.working });
    try {
      const bytes = await renderExport(data, choice.format, (done, total) => setStatus({ kind: "working", text: t.export.progress(done, total) }));
      const path = await saveFile(exportFileName(data.title, choice.format, t.manuscript.book), bytes, { name: t.export.formats[choice.format], extension: choice.format });
      setStatus(path ? { kind: "done", path } : { kind: "idle" });
    } catch (err) {
      console.error(err);
      setStatus({ kind: "error" });
    }
  };

  const working = status.kind === "working";
  const empty = !hasChapters;
  return (
    <Modal
      title={t.export.title(book.title)}
      onClose={working ? () => undefined : onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose} disabled={working}>{status.kind === "done" ? t.export.close : t.common.cancel}</Button>
          <Button variant="primary" onClick={() => void run()} disabled={working || empty}>{t.export.run}</Button>
        </>
      }
    >
      <div className="export-form">
        <Segmented<ExportFormat> size="sm" ariaLabel={t.export.format} value={choice.format}
          options={EXPORT_FORMATS.map((f) => ({ value: f, label: t.export.formats[f] }))} onChange={(format) => update({ ...choice, format })} />
        <Checkbox checked={choice.options.titlePage} onChange={(on) => setOption("titlePage", on)} label={t.export.titlePage} />
        <Checkbox checked={choice.options.numberChapters} onChange={(on) => setOption("numberChapters", on)} label={t.export.numberChapters} />
        {empty && <p className="export-form__status">{t.export.noChapters}</p>}
        {status.kind === "working" && <p className="export-form__status is-working">{status.text}</p>}
        {status.kind === "done" && <p className="export-form__status is-done">{t.export.saved(status.path)}</p>}
        {status.kind === "error" && <p className="export-form__status is-error">{t.export.failed}</p>}
      </div>
    </Modal>
  );
}

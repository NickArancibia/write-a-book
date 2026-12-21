import { useMemo, useRef, useState } from "react";
import { FileText } from "lucide-react";
import { useApp } from "../../store";
import { useLocale, useT } from "../../i18n";
import { bestSplit, splitBook, splitOptions, type BookSection, type SplitMode } from "../../import/bookSections";
import type { WordDocument } from "../../import/docx";
import { Badge, Button, Checkbox, Field, Modal, Select, TextInput } from "../../ui";

type Step =
  | { name: "intro"; error?: string }
  | { name: "reading" }
  | { name: "review"; document: WordDocument; fileName: string; error?: string }
  | { name: "saving"; document: WordDocument; fileName: string };

/** Brings in a book from a Word document: choose it, check the chapters found, and create the book. */
export function WordImportDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  const importBook = useApp((s) => s.importBook);
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>({ name: "intro" });
  const [mode, setMode] = useState<SplitMode>("none");
  const [title, setTitle] = useState("");
  /** Sections left out, by position (they change with the way of splitting) */
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());

  const document = "document" in step ? step.document : null;
  const options = useMemo(() => (document ? splitOptions(document) : []), [document]);
  const book = useMemo(() => (document ? splitBook(document, mode) : null), [document, mode]);
  const nameOf = (s: BookSection) => s.title || (s.opening ? t.wordImport.opening : t.wordImport.untitled);

  const read = async (file: File) => {
    setStep({ name: "reading" });
    try {
      const { readDocx } = await import("../../import/docx"); // only when it's needed
      const found = await readDocx(await file.arrayBuffer());
      if (!found.paragraphs.some((p) => p.text)) { setStep({ name: "intro", error: t.wordImport.empty }); return; }
      const best = bestSplit(found);
      const fileName = file.name.replace(/\.docx$/i, "");
      setMode(best);
      setSkipped(new Set());
      setTitle(splitBook(found, best).title || fileName);
      setStep({ name: "review", document: found, fileName });
    } catch (err) {
      console.error(err);
      setStep({ name: "intro", error: t.wordImport.error });
    }
  };

  const picker = (
    <input ref={input} type="file" accept=".docx" hidden onChange={(e) => {
      const file = e.target.files?.[0];
      e.target.value = ""; // so the same one can be chosen again
      if (file) void read(file);
    }} />
  );
  const choose = () => input.current?.click();

  if (!document || !book) {
    return (
      <Modal
        title={t.wordImport.title}
        onClose={onClose}
        actions={
          <>
            <Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button>
            <Button variant="primary" icon={<FileText size={16} />} onClick={choose} disabled={step.name === "reading"}>
              {step.name === "reading" ? t.wordImport.reading : t.wordImport.choose}
            </Button>
          </>
        }
      >
        <p>{t.wordImport.intro}</p>
        <p className="import-muted">{t.wordImport.tip}</p>
        {step.name === "intro" && step.error && <p className="import-error">{step.error}</p>}
        {picker}
      </Modal>
    );
  }

  const saving = step.name === "saving";
  const included = book.sections.filter((_, i) => !skipped.has(i));
  const free = included.filter((s) => s.free).length;
  const modeLabel = (m: SplitMode, count: number) =>
    m === "none" ? t.wordImport.modes.none
    : m === "lines" || m === "pages" ? t.wordImport.modes[m](count)
    : t.wordImport.modes.heading(Number(m.slice(1)), count);

  const save = async () => {
    const { fileName } = step as Extract<Step, { name: "review" }>;
    setStep({ name: "saving", document, fileName });
    try {
      // What has no title of its own on the page still needs a name on the lists
      await importBook(title.trim(), included.map((s) => (s.opening ? { ...s, title: nameOf(s) } : s)));
      onClose();
    } catch (err) {
      console.error(err);
      setStep({ name: "review", document, fileName, error: t.wordImport.saveError });
    }
  };

  return (
    <Modal
      title={t.wordImport.title}
      size="lg"
      onClose={saving ? () => {} : onClose}
      actions={
        <>
          <Button variant="ghost" onClick={choose} disabled={saving}>{t.wordImport.changeFile}</Button>
          <span style={{ flex: 1 }} />
          <Button variant="ghost" onClick={onClose} disabled={saving}>{t.common.cancel}</Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving || included.length === 0}>
            {saving ? t.wordImport.saving : t.wordImport.confirm}
          </Button>
        </>
      }
    >
      <div className="word-import__form">
        <Field label={t.wordImport.bookTitle}>
          <TextInput value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field as="div" label={t.wordImport.splitBy}>
          <Select value={mode} searchThreshold={99} options={options.map((o) => ({ value: o.mode, label: modeLabel(o.mode, o.count) }))}
            onChange={(m) => { setMode(m as SplitMode); setSkipped(new Set()); }} />
        </Field>
      </div>
      <p className="import-muted">{t.wordImport.found(included.length - free, free)}</p>
      {(document.footnotes > 0 || document.images > 0) && <p className="import-error">{t.wordImport.lost(document.footnotes, document.images)}</p>}
      {step.name === "review" && step.error && <p className="import-error">{step.error}</p>}
      <ul className="import-list word-import__list">
        {book.sections.map((s, i) => (
          <li key={`${mode}:${i}`} className={`import-row ${skipped.has(i) ? "is-off" : ""}`}>
            <Checkbox checked={!skipped.has(i)} ariaLabel={nameOf(s)} onChange={(on) => {
              const next = new Set(skipped);
              if (on) next.delete(i); else next.add(i);
              setSkipped(next);
            }} />
            <div className="import-row__main"><span className="import-row__name">{nameOf(s)}</span></div>
            {s.free && <Badge tone="neutral">{t.manuscript.freePage}</Badge>}
            <span className="word-import__words">{t.manuscript.words(s.words, locale)}</span>
          </li>
        ))}
      </ul>
      {picker}
    </Modal>
  );
}

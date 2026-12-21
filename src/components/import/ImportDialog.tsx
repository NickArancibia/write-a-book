import { useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { FolderOpen, Users } from "lucide-react";
import { useApp, type ImportSummary } from "../../store";
import { useT } from "../../i18n";
import { ENTITY_ORDER } from "../../model/entities";
import { findPendingMatches } from "../../editor/detectPending";
import {
  buildImportPlan, nameKey, topFolder, type ImportItem, type ImportKind, type MarkdownFile,
} from "../../model/importer";
import { Badge, Button, Checkbox, Modal, Select, type SelectOption } from "../../ui";
import { DocKind } from "../../model/documents";
import { groupBy } from "../../lib/collections";

interface ScanResult {
  files: MarkdownFile[];
  truncated: boolean;
}

type Step =
  | { name: "intro"; error?: string }
  | { name: "scanning" }
  | { name: "review"; truncated: boolean }
  | { name: "importing" }
  | { name: "done"; summary: ImportSummary };

export function ImportDialog({ onClose, previewFiles }: { onClose: () => void; previewFiles?: MarkdownFile[] }) {
  const t = useT();
  const entities = useApp((s) => s.entities);
  const importItems = useApp((s) => s.importItems);
  const select = useApp((s) => s.select);
  const existing = useMemo(() => new Set(entities.map((e) => nameKey(e.type, e.name))), [entities]);
  // previewFiles: only for the development preview
  const [step, setStep] = useState<Step>(previewFiles ? { name: "review", truncated: false } : { name: "intro" });
  const [items, setItems] = useState<ImportItem[]>(() => (previewFiles ? buildImportPlan(previewFiles, existing) : []));

  const kindOptions: SelectOption[] = useMemo(
    () => [
      ...ENTITY_ORDER.map((k) => ({ value: k, label: t.types[k].label })),
      { value: DocKind.Note, label: t.note.chip },
    ],
    [t],
  );

  const chooseFolder = async () => {
    const dir = await open({ directory: true, multiple: false, title: t.importer.choose });
    if (typeof dir !== "string") return;
    setStep({ name: "scanning" });
    try {
      const result = await invoke<ScanResult>("scan_markdown", { root: dir });
      if (result.files.length === 0) {
        setStep({ name: "intro", error: t.importer.noFiles });
        return;
      }
      setItems(buildImportPlan(result.files, existing));
      setStep({ name: "review", truncated: result.truncated });
    } catch (err) {
      console.error(err);
      setStep({ name: "intro", error: t.importer.error });
    }
  };

  const update = (relPath: string, patch: Partial<ImportItem>) =>
    setItems((list) => list.map((it) => (it.relPath === relPath ? { ...it, ...patch } : it)));

  const groups = useMemo(() => [...groupBy(items, topFolder).entries()], [items]);

  const included = items.filter((i) => i.include);
  const counts = useMemo(() => {
    const c = new Map<ImportKind | "lists", number>();
    for (const i of included) {
      c.set(i.kind, (c.get(i.kind) ?? 0) + 1);
      if (i.kind === DocKind.Note && i.splitList) c.set("lists", (c.get("lists") ?? 0) + i.listedPeople.length);
    }
    return c;
  }, [included]);
  const pendingCount = useMemo(
    () => included.reduce((n, i) => n + findPendingMatches(i.content).length, 0),
    [included],
  );

  const runImport = async () => {
    setStep({ name: "importing" });
    const summary = await importItems(items);
    setStep({ name: "done", summary });
  };

  /* ---------- Steps ---------- */

  if (step.name === "done") {
    const s = step.summary;
    return (
      <Modal
        title={t.importer.doneTitle}
        onClose={onClose}
        actions={
          <>
            <Button variant="ghost" onClick={onClose}>{t.importer.close}</Button>
            <Button variant="primary" onClick={() => { select({ kind: "pending" }); onClose(); }}>
              {t.importer.seePendingItems}
            </Button>
          </>
        }
      >
        <p>{t.importer.done(s.entities, s.notes, s.people)}</p>
        {s.skipped > 0 && <p className="import-muted">{t.importer.skipped(s.skipped)}</p>}
      </Modal>
    );
  }

  if (step.name !== "review" && step.name !== "importing") {
    return (
      <Modal
        title={t.importer.title}
        onClose={onClose}
        actions={
          <>
            <Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button>
            <Button variant="primary" icon={<FolderOpen size={16} />} onClick={chooseFolder} disabled={step.name === "scanning"}>
              {step.name === "scanning" ? t.importer.scanning : t.importer.choose}
            </Button>
          </>
        }
      >
        <p>{t.importer.intro}</p>
        <p className="import-muted">{t.importer.tip}</p>
        {step.name === "intro" && step.error && <p className="import-error">{step.error}</p>}
      </Modal>
    );
  }

  const busy = step.name === "importing";
  return (
    <Modal
      title={t.importer.title}
      size="lg"
      onClose={busy ? () => {} : onClose}
      actions={
        <>
          <Button variant="ghost" onClick={chooseFolder} disabled={busy}>{t.importer.changeFolder}</Button>
          <span style={{ flex: 1 }} />
          <Button variant="ghost" onClick={onClose} disabled={busy}>{t.common.cancel}</Button>
          <Button variant="primary" onClick={runImport} disabled={busy || included.length === 0}>
            {busy ? t.importer.importing : t.importer.confirm(included.length)}
          </Button>
        </>
      }
    >
      <div className="import-summary">
        <span className="import-summary__label">{t.importer.summary}</span>
        {[...ENTITY_ORDER, DocKind.Note].map((k) =>
          counts.get(k) ? (
            <span key={k} className="import-count">
              <strong>{counts.get(k)}</strong> {k === DocKind.Note ? t.sidebar.notes : t.types[k].plural}
            </span>
          ) : null,
        )}
        {counts.get("lists") ? (
          <span className="import-count"><strong>{counts.get("lists")}</strong> {t.importer.fromLists}</span>
        ) : null}
        {pendingCount > 0 && <Badge tone="amber">{t.importer.pendingFound(pendingCount)}</Badge>}
      </div>
      {step.name === "review" && step.truncated && <p className="import-error">{t.importer.truncated(items.length)}</p>}

      {groups.map(([folder, list]) => {
        const all = list.every((i) => i.include);
        const some = list.some((i) => i.include);
        return (
          <section key={folder} className="import-group">
            <header className="import-group__head">
              <Checkbox
                checked={all}
                indeterminate={some && !all}
                onChange={(v) => setItems((xs) => xs.map((x) => (topFolder(x) === folder ? { ...x, include: v } : x)))}
                label={<span className="import-group__name">{folder || t.importer.root}</span>}
              />
              <span className="import-group__count">{list.filter((i) => i.include).length}/{list.length}</span>
            </header>
            <ul className="import-list">
              {list.map((it) => {
                const dup = it.kind !== DocKind.Note && existing.has(nameKey(it.kind, it.name));
                const sub = it.folder.split("/").slice(1).join(" / ");
                return (
                  <li key={it.relPath} className={`import-row ${it.include ? "" : "is-off"}`}>
                    <Checkbox checked={it.include} onChange={(v) => update(it.relPath, { include: v })} ariaLabel={it.name} />
                    <div className="import-row__main">
                      <span className="import-row__name">{it.name}</span>
                      {sub && <span className="import-row__folder">{sub}</span>}
                    </div>
                    {dup && <Badge tone="neutral">{t.importer.exists}</Badge>}
                    {!it.content && !dup && <Badge tone="neutral">{t.importer.empty}</Badge>}
                    <div className="import-row__kind">
                      <Select
                        size="sm"
                        ariaLabel={t.importer.kindLabel}
                        value={it.kind}
                        options={kindOptions}
                        onChange={(v) => update(it.relPath, { kind: v as ImportKind })}
                      />
                    </div>
                    {it.kind === DocKind.Note && it.listedPeople.length > 0 && (
                      <div className="import-row__list">
                        <Checkbox
                          checked={it.splitList}
                          onChange={(v) => update(it.relPath, { splitList: v })}
                          label={t.importer.splitList(it.listedPeople.length)}
                        />
                        <div className="import-people">
                          <Users size={13} />
                          {it.listedPeople.map((p) => (
                            <span key={p.name} className="import-person">
                              {p.name} <em>{p.role}</em>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </Modal>
  );
}

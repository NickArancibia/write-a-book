import { useEffect, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { useApp } from "../../store";
import { useLocale, useT } from "../../i18n";
import { listBackups } from "../../data/backups";
import { PROJECT_EXT } from "../../data/recentProjects";
import { backupDate } from "../../model/backups";
import { Button, Modal } from "../../ui";

/**
 * The copies the app made of a project. Getting one back writes it as a file wherever the user chooses and opens it:
 * the project as it is now isn't touched.
 */
export function BackupsDialog({ path, title, onClose }: { path: string; title: string; onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  const recoverProject = useApp((s) => s.recoverProject);
  const [names, setNames] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    listBackups(path).then((list) => setNames([...list].reverse())).catch((err) => { console.error(err); setNames([]); });
  }, [path]);

  const label = (date: Date) => date.toLocaleString(locale, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false });

  const recover = async (name: string, date: Date) => {
    setFailed(false);
    const day = date.toLocaleDateString(locale, { day: "numeric", month: "long" });
    const folder = path.slice(0, path.length - (path.split(/[\\/]/).pop() ?? "").length);
    let to = await save({
      title: t.backups.saveTitle,
      defaultPath: `${folder}${title.replace(/[\\/:*?"<>|]/g, "")} (${t.backups.copyOf(day)}).${PROJECT_EXT}`,
      filters: [{ name: t.welcome.fileFilter, extensions: [PROJECT_EXT] }],
    });
    if (!to) return;
    if (!to.toLowerCase().endsWith(`.${PROJECT_EXT}`)) to += `.${PROJECT_EXT}`;
    try {
      await recoverProject(path, name, to);
      onClose();
    } catch (err) {
      console.error(err);
      setFailed(true);
    }
  };

  return (
    <Modal title={t.backups.title} onClose={onClose} actions={<Button variant="ghost" onClick={onClose}>{t.backups.close}</Button>}>
      <p>{t.backups.intro}</p>
      {names?.length === 0 && <p className="backups__empty">{t.backups.empty}</p>}
      {names && names.length > 0 && (
        <ul className="backups">
          {names.map((name) => {
            const date = backupDate(name);
            return date && (
              <li key={name} className="backups__row">
                <span className="backups__date">{label(date)}</span>
                <Button size="sm" onClick={() => void recover(name, date)}>{t.backups.recover}</Button>
              </li>
            );
          })}
        </ul>
      )}
      {failed && <p className="backups__error">{t.backups.failed}</p>}
    </Modal>
  );
}

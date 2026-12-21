import { useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { FolderOpen, History, Plus, X } from "lucide-react";
import { useApp } from "../../store";
import { forgetRecent, getRecent, PROJECT_EXT, type RecentProject } from "../../data/recentProjects";
import { projectExists } from "../../data/backups";
import { NewerFileError } from "../../data/migrations";
import { useT } from "../../i18n";
import { Button, IconButton } from "../../ui";
import { BackupsDialog } from "./BackupsDialog";
import { LangSelect } from "./LangSelect";
import { ModeToggle } from "./ModeToggle";

export function Welcome() {
  const t = useT();
  const openProject = useApp((s) => s.openProject);
  const [recent, setRecent] = useState<RecentProject[]>(getRecent);
  const [error, setError] = useState<string | null>(null);
  const [backupsOf, setBackupsOf] = useState<RecentProject | null>(null);
  const filters = [{ name: t.welcome.fileFilter, extensions: [PROJECT_EXT] }];

  const tryOpen = async (path: string, isNew = false) => {
    setError(null);
    try {
      if (!isNew && !(await projectExists(path))) { setError(t.welcome.missing(path)); return; }
      await openProject(path);
    } catch (err) {
      console.error(err);
      setError(err instanceof NewerFileError ? t.welcome.newerFile : t.welcome.openError(path));
    }
  };

  const onNew = async () => {
    let path = await save({ title: t.welcome.create, defaultPath: `${t.welcome.defaultName}.${PROJECT_EXT}`, filters });
    if (!path) return;
    if (!path.toLowerCase().endsWith(`.${PROJECT_EXT}`)) path += `.${PROJECT_EXT}`;
    await tryOpen(path, true);
  };

  const onOpen = async () => {
    const path = await open({ title: t.welcome.open, multiple: false, directory: false, filters });
    if (typeof path === "string") await tryOpen(path);
  };

  const onForget = (path: string) => {
    forgetRecent(path);
    setRecent(getRecent());
  };

  return (
    <div className="welcome grain">
      <div className="welcome-settings"><LangSelect size="md" /><ModeToggle /></div>
      <div className="welcome-card">
        <img className="welcome-icon" src="/app-icon.svg" alt="" width={88} height={88} />
        <h1 className="welcome-title">Write <em>A</em> Book</h1>
        <p className="welcome-tagline">{t.app.tagline}</p>

        <div className="welcome-actions">
          <Button variant="primary" size="lg" icon={<Plus size={18} />} onClick={onNew}>{t.welcome.create}</Button>
          <Button size="lg" icon={<FolderOpen size={18} />} onClick={onOpen}>{t.welcome.open}</Button>
        </div>

        {error && <p className="welcome-error">{error}</p>}

        {recent.length > 0 && (
          <div className="recent">
            <h4 className="section-label">{t.welcome.recent}</h4>
            <ul>
              {recent.map((r) => (
                <li key={r.path}>
                  <button className="recent-item" onClick={() => tryOpen(r.path)}>
                    <span className="recent-title">{r.title}</span>
                    <span className="recent-path">{r.path}</span>
                  </button>
                  <IconButton label={t.backups.title} icon={<History size={14} />} onClick={() => setBackupsOf(r)} />
                  <IconButton label={t.welcome.forget} icon={<X size={14} />} onClick={() => onForget(r.path)} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {backupsOf && <BackupsDialog path={backupsOf.path} title={backupsOf.title} onClose={() => setBackupsOf(null)} />}
    </div>
  );
}

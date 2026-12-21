// Files of the automatic backups. When to make one, which ones to keep and how they're shown is decided in the frontend
// (src/data/backups.ts); here there's only what needs the file system. Each project has a folder of copies in the app's
// data folder, so they survive if the project's own folder is deleted.

use std::fs;
use std::path::{Path, PathBuf};
use tauri::Manager;

const EXTENSION: &str = "wab";
/// Copy being made: it only gets its name once it's complete
const UNFINISHED: &str = ".unfinished.wab";

/// FNV-1a: tells apart projects with the same file name in different folders (must never change between versions).
fn path_hash(s: &str) -> u64 {
    s.bytes().fold(0xcbf2_9ce4_8422_2325, |h, b| (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3))
}

fn folder_name(project: &str) -> String {
    let stem = Path::new(project).file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
    let readable: String = stem.chars().map(|c| if c.is_alphanumeric() { c } else { '-' }).take(40).collect();
    format!("{readable}-{:016x}", path_hash(project))
}

fn folder(app: &tauri::AppHandle, project: &str) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("backups").join(folder_name(project)))
}

/// Copies are named by date ("2026-01-31 18-05-00"): nothing else is accepted as a name.
fn copy_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    if name.is_empty() || !name.chars().all(|c| c.is_ascii_digit() || c == '-' || c == ' ') {
        return Err(format!("not a backup: {name}"));
    }
    Ok(dir.join(format!("{name}.{EXTENSION}")))
}

fn names(dir: &Path) -> Vec<String> {
    let Ok(entries) = fs::read_dir(dir) else { return Vec::new() };
    let mut out: Vec<String> = entries
        .filter_map(Result::ok)
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == EXTENSION))
        .filter_map(|p| p.file_stem().map(|s| s.to_string_lossy().to_string()))
        .filter(|n| copy_path(dir, n).is_ok())
        .collect();
    out.sort();
    out
}

/// Gives the finished copy its name and removes the old ones. If nothing changed since the last copy, it's discarded.
fn finish(dir: &Path, name: &str, remove: &[String]) -> Result<bool, String> {
    let unfinished = dir.join(UNFINISHED);
    let text = |e: std::io::Error| e.to_string();
    if let Some(last) = names(dir).last() {
        if fs::read(copy_path(dir, last)?).map_err(text)? == fs::read(&unfinished).map_err(text)? {
            fs::remove_file(&unfinished).map_err(text)?;
            return Ok(false);
        }
    }
    fs::rename(&unfinished, copy_path(dir, name)?).map_err(text)?;
    for old in remove {
        fs::remove_file(copy_path(dir, old)?).map_err(text)?;
    }
    Ok(true)
}

fn restore(dir: &Path, name: &str, to: &str) -> Result<(), String> {
    fs::copy(copy_path(dir, name)?, to).map_err(|e| format!("{to}: {e}"))?;
    // Leftovers of a file that was there before would be applied to this one
    for suffix in ["-wal", "-shm", "-journal"] {
        let _ = fs::remove_file(format!("{to}{suffix}"));
    }
    Ok(())
}

/// Whether the project's file is still there (opening one that isn't would create it, empty).
#[tauri::command]
pub fn project_exists(path: String) -> bool {
    Path::new(&path).is_file()
}

/// Names of a project's copies, oldest first.
#[tauri::command]
pub fn list_backups(app: tauri::AppHandle, project: String) -> Result<Vec<String>, String> {
    Ok(names(&folder(&app, &project)?))
}

/// Where to write a new copy (SQLite makes it, see src/data/backups.ts).
#[tauri::command]
pub fn start_backup(app: tauri::AppHandle, project: String) -> Result<String, String> {
    let dir = folder(&app, &project)?;
    fs::create_dir_all(&dir).map_err(|e| format!("{}: {e}", dir.display()))?;
    let path = dir.join(UNFINISHED);
    let _ = fs::remove_file(&path); // one left halfway
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn finish_backup(app: tauri::AppHandle, project: String, name: String, remove: Vec<String>) -> Result<bool, String> {
    finish(&folder(&app, &project)?, &name, &remove)
}

/// Writes a copy as a project file wherever the user chose.
#[tauri::command]
pub fn restore_backup(app: tauri::AppHandle, project: String, name: String, to: String) -> Result<(), String> {
    restore(&folder(&app, &project)?, &name, &to)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_project_has_its_own_folder() {
        assert_ne!(folder_name("/a/Novel.wab"), folder_name("/b/Novel.wab"));
        assert!(folder_name("/a/Mi novela: ñandú.wab").starts_with("Mi-novela--ñandú-"));
        // Must not change: the copies already made would be lost from sight
        assert_eq!(folder_name("/a/Novel.wab"), format!("Novel-{:016x}", path_hash("/a/Novel.wab")));
        assert_eq!(path_hash("a"), 0xaf63_dc4c_8601_ec8c);
    }

    #[test]
    fn keeps_what_changed_and_removes_the_old_ones() {
        let dir = std::env::temp_dir().join(format!("wab-backup-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let write = |text: &str| fs::write(dir.join(UNFINISHED), text).unwrap();

        write("one");
        assert!(finish(&dir, "2026-01-01 10-00-00", &[]).unwrap());
        write("one");
        assert!(!finish(&dir, "2026-01-02 10-00-00", &["2026-01-01 10-00-00".into()]).unwrap());
        assert_eq!(names(&dir), ["2026-01-01 10-00-00"]);
        write("two");
        assert!(finish(&dir, "2026-01-03 10-00-00", &["2026-01-01 10-00-00".into()]).unwrap());
        assert_eq!(names(&dir), ["2026-01-03 10-00-00"]);

        let to = dir.join("out.txt").to_string_lossy().to_string();
        fs::write(format!("{to}-wal"), "old").unwrap();
        restore(&dir, "2026-01-03 10-00-00", &to).unwrap();
        assert_eq!(fs::read_to_string(&to).unwrap(), "two");
        assert!(!Path::new(&format!("{to}-wal")).exists());
        assert!(restore(&dir, "../secret", &to).is_err());
        fs::remove_dir_all(&dir).unwrap();
    }
}

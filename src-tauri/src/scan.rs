use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

/// Safety limit: don't read huge folders by accident (e.g. picking the home folder).
const MAX_FILES: usize = 3000;
/// .md files larger than this are ignored.
const MAX_FILE_BYTES: u64 = 5 * 1024 * 1024;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkdownFile {
    /// Path relative to the chosen folder, with "/" as separator
    pub rel_path: String,
    /// File name without extension
    pub name: String,
    /// Relative folder that contains it ("" if it is at the root)
    pub folder: String,
    pub content: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanResult {
    pub files: Vec<MarkdownFile>,
    /// true if the scan stopped after reaching MAX_FILES
    pub truncated: bool,
}

/// Recursively reads every .md under `root`, skipping hidden folders/files
/// (.obsidian, .trash, .git…) and symlinks.
#[tauri::command]
pub fn scan_markdown(root: String) -> Result<ScanResult, String> {
    let root = PathBuf::from(root);
    if !root.is_dir() {
        return Err(format!("Not a folder: {}", root.display()));
    }
    let mut files = Vec::new();
    let mut truncated = false;
    walk(&root, &root, &mut files, &mut truncated).map_err(|e| e.to_string())?;
    files.sort_by(|a, b| a.rel_path.cmp(&b.rel_path));
    Ok(ScanResult { files, truncated })
}

fn walk(root: &Path, dir: &Path, out: &mut Vec<MarkdownFile>, truncated: &mut bool) -> std::io::Result<()> {
    let mut entries: Vec<_> = fs::read_dir(dir)?.filter_map(Result::ok).collect();
    entries.sort_by_key(|e| e.file_name());
    for entry in entries {
        if out.len() >= MAX_FILES {
            *truncated = true;
            return Ok(());
        }
        let file_name = entry.file_name().to_string_lossy().to_string();
        if file_name.starts_with('.') {
            continue;
        }
        let file_type = entry.file_type()?;
        if file_type.is_symlink() {
            continue;
        }
        let path = entry.path();
        if file_type.is_dir() {
            walk(root, &path, out, truncated)?;
            continue;
        }
        let is_md = path.extension().map(|x| x.eq_ignore_ascii_case("md")).unwrap_or(false);
        if !is_md || entry.metadata()?.len() > MAX_FILE_BYTES {
            continue;
        }
        let rel = path.strip_prefix(root).unwrap_or(&path);
        let to_slash = |p: &Path| p.components().map(|c| c.as_os_str().to_string_lossy()).collect::<Vec<_>>().join("/");
        out.push(MarkdownFile {
            rel_path: to_slash(rel),
            name: path.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default(),
            folder: rel.parent().map(to_slash).unwrap_or_default(),
            content: String::from_utf8_lossy(&fs::read(&path)?).to_string(),
        });
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scans_markdown_skipping_hidden_and_other_files() {
        let base = std::env::temp_dir().join(format!("wab-scan-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(base.join("Novela/Personajes")).unwrap();
        fs::create_dir_all(base.join(".obsidian")).unwrap();
        fs::write(base.join("Novela/Personajes/Ada Brook.md"), "+ Leader of the Nation").unwrap();
        fs::write(base.join("Novela/Trasfondo.MD"), "Historia").unwrap();
        fs::write(base.join("Novela/imagen.png"), [0u8, 1, 2]).unwrap();
        fs::write(base.join(".obsidian/workspace.md"), "oculto").unwrap();

        let result = scan_markdown(base.to_string_lossy().to_string()).unwrap();
        let paths: Vec<_> = result.files.iter().map(|f| f.rel_path.as_str()).collect();
        assert_eq!(paths, vec!["Novela/Personajes/Ada Brook.md", "Novela/Trasfondo.MD"]);
        let ada = &result.files[0];
        assert_eq!(ada.name, "Ada Brook");
        assert_eq!(ada.folder, "Novela/Personajes");
        assert_eq!(ada.content, "+ Leader of the Nation");
        assert_eq!(result.files[1].folder, "Novela");
        assert!(!result.truncated);

        assert!(scan_markdown(base.join("no-existe").to_string_lossy().to_string()).is_err());
        fs::remove_dir_all(&base).unwrap();
    }
}

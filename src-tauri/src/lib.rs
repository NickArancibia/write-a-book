// Almost all of the app's logic lives in the frontend (src/). Rust registers the
// plugins (SQLite, dialogs, opening web pages) and a few custom commands: read the
// Markdown notes in a folder (importing from Obsidian), write an exported book and
// handle the files of the automatic backups.

mod backup;
mod export;
mod scan;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            scan::scan_markdown,
            export::write_export,
            backup::project_exists,
            backup::list_backups,
            backup::start_backup,
            backup::finish_backup,
            backup::restore_backup,
        ])
        .run(tauri::generate_context!())
        .expect("error while starting Write A Book");
}

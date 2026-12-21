use tauri::ipc::{InvokeBody, Request};

/// Writes an exported book to the path the user picked in the save dialog.
/// The file's bytes arrive as the raw request body (no JSON encoding: a PDF can be several MB);
/// the path comes percent-encoded in the `x-path` header (headers must be ASCII).
#[tauri::command]
pub fn write_export(request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the file's bytes".into());
    };
    let header = request.headers().get("x-path").ok_or("missing path")?;
    let path = percent_decode(header.to_str().map_err(|e| e.to_string())?)?;
    std::fs::write(&path, bytes).map_err(|e| format!("{path}: {e}"))
}

/// Undoes JavaScript's encodeURIComponent.
fn percent_decode(s: &str) -> Result<String, String> {
    let input = s.as_bytes();
    let mut out = Vec::with_capacity(input.len());
    let mut i = 0;
    while i < input.len() {
        if input[i] == b'%' && i + 2 < input.len() {
            let hex = std::str::from_utf8(&input[i + 1..i + 3]).map_err(|e| e.to_string())?;
            out.push(u8::from_str_radix(hex, 16).map_err(|e| e.to_string())?);
            i += 3;
        } else {
            out.push(input[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::percent_decode;

    #[test]
    fn decodes_paths_with_accents_and_spaces() {
        assert_eq!(percent_decode("%2Fhome%2Fa%2FCap%C3%ADtulo%20uno.pdf").unwrap(), "/home/a/Capítulo uno.pdf");
        assert_eq!(percent_decode("plain").unwrap(), "plain");
    }
}

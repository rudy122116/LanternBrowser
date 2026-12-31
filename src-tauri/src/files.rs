// Only a completed native transfer can grant an open action. The shell supplies an ID.
use anyhow::{ensure, Context, Result};
use std::{
    cell::RefCell,
    collections::VecDeque,
    path::{Path, PathBuf},
    time::SystemTime,
};
struct Entry {
    id: u64,
    path: PathBuf,
    size: u64,
    modified: SystemTime,
}
thread_local! {static FILES:RefCell<VecDeque<Entry>>=const{RefCell::new(VecDeque::new())};}
// No startup directory walk or file body read. A handle is added only
// after the engine finishes streaming to disk. Revalidate it at open time.
const RECENT_LIMIT: usize = 20;
fn inspect(path: &Path) -> Result<(u64, SystemTime)> {
    let meta = path.symlink_metadata()?;
    ensure!(
        path.is_absolute() && meta.is_file(),
        "File moved or unavailable"
    );
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        ensure!(
            meta.file_attributes() & 0x400 == 0,
            "Cannot open a redirected file"
        );
    }
    Ok((meta.len(), meta.modified()?))
}
pub fn remember(id: u64, path: &Path) {
    if let Ok((size, modified)) = inspect(path) {
        FILES.with_borrow_mut(|list| {
            list.push_back(Entry {
                id,
                path: path.to_owned(),
                size,
                modified,
            });
            while list.len() > RECENT_LIMIT {
                list.pop_front();
            }
        });
    }
}
pub fn clear() {
    FILES.with_borrow_mut(|l| l.clear());
}
fn checked(id: u64, folder: bool) -> Result<PathBuf> {
    FILES.with_borrow(|list| {
        let item = list
            .iter()
            .find(|f| f.id == id)
            .context("Download unavailable. Check your downloads folder.")?;
        let path = &item.path;
        if folder {
            return Ok(path.parent().context("Missing parent")?.to_owned());
        }
        ensure!(
            inspect(path)? == (item.size, item.modified),
            "File has changed since download"
        );
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase();
        ensure!(
            matches!(
                ext.as_str(),
                "pdf"
                    | "txt"
                    | "md"
                    | "png"
                    | "jpeg"
                    | "jpg"
                    | "gif"
                    | "webp"
                    | "bmp"
                    | "avif"
                    | "heic"
                    | "mp3"
                    | "mp4"
                    | "wav"
                    | "m4a"
                    | "flac"
                    | "mkv"
                    | "mov"
                    | "webm"
                    | "ogg"
                    | "zip"
                    | "7z"
                    | "rar"
                    | "docx"
                    | "pptx"
                    | "xlsx"
                    | "odt"
                    | "ods"
                    | "odp"
                    | "epub"
                    | "rtf"
            ),
            "Use the folder to review this type of file."
        );
        ensure!(
            !crate::settings::misleading_name(
                &path.file_name().unwrap_or_default().to_string_lossy()
            ),
            "Check this filename in its folder."
        );
        Ok(path.clone())
    })
}
pub fn open(id: u64, folder: bool) -> Result<()> {
    launch(&checked(id, folder)?)
}
pub(super) fn launch(path: &Path) -> Result<()> {
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        #[link(name = "shell32")]
        extern "system" {
            fn ShellExecuteW(
                hwnd: isize,
                verb: *const u16,
                file: *const u16,
                args: *const u16,
                dir: *const u16,
                show: i32,
            ) -> isize;
        }
        let file: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
        let verb: Vec<u16> = "open\0".encode_utf16().collect();
        // Separate, null-terminated filename argument. No command interpreter.
        let ok = unsafe {
            ShellExecuteW(
                0,
                verb.as_ptr(),
                file.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                1,
            )
        };
        ensure!(ok > 32, "No application could open this download.");
    }
    #[cfg(not(windows))]
    {
        let mut child = std::process::Command::new(if cfg!(target_os = "macos") {
            "/usr/bin/open"
        } else {
            "xdg-open"
        })
        .arg(path)
        .spawn()?;
        std::thread::spawn(move || {
            let _ = child.wait();
        });
    }
    Ok(())
}
#[test]
fn only_unchanged_completed_files() {
    let d = tempfile::tempdir().unwrap();
    let p = d.path().join("photo.jpg");
    std::fs::write(&p, "test").unwrap();
    assert!(checked(42, false).is_err());
    remember(42, &p);
    assert_eq!(checked(42, false).unwrap(), p);
    std::fs::write(&p, "changed").unwrap();
    assert!(checked(42, false).is_err());
    let exe = d.path().join("program.exe");
    std::fs::write(&exe, "test").unwrap();
    remember(43, &exe);
    assert!(checked(43, false).is_err());
    assert_eq!(checked(43, true).unwrap(), d.path());
    clear();
    assert!(checked(43, true).is_err());
}

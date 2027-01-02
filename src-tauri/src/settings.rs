use anyhow::{ensure, Context, Result};
use directories::{ProjectDirs, UserDirs};
use serde_json::{json, Value};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};
pub fn directory() -> Result<PathBuf> {
    let root = ProjectDirs::from("org", "Lantern", "Lantern")
        .context("No user config directory")?
        .config_dir()
        .to_owned();
    fs::create_dir_all(&root)?;
    Ok(root)
}
pub fn read(path: &Path) -> Result<Value> {
    let f = match fs::File::open(path) {
        Ok(f) => f,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(json!({})),
        Err(e) => return Err(e.into()),
    };
    Ok(serde_json::from_reader(std::io::BufReader::with_capacity(
        64 * 1024,
        f,
    ))?)
}
pub fn save(path: &Path, v: &Value) -> Result<()> {
    let mut tmp = tempfile::NamedTempFile::new_in(path.parent().context("No parent")?)?;
    {
        let mut out = std::io::BufWriter::with_capacity(32768, tmp.as_file_mut());
        serde_json::to_writer(&mut out, v)?;
        out.flush()?;
    }
    tmp.as_file().sync_all()?;
    tmp.persist(path)?;
    Ok(())
}
pub fn downloads(s: &Value) -> Result<PathBuf> {
    let path = match s["downloads"].as_str().filter(|x| !x.is_empty()) {
        Some(p) => PathBuf::from(p),
        None => UserDirs::new()
            .context("Missing home")?
            .download_dir()
            .context("Set a download directory")?
            .to_owned(),
    };
    ensure!(
        path.is_absolute() && path.is_dir(),
        "Choose an existing absolute download folder"
    );
    Ok(path)
}
pub fn web(s: &str) -> bool {
    url::Url::parse(s).is_ok_and(|u| is_web_url(&u))
}
pub fn is_web_url(u: &url::Url) -> bool {
    matches!(u.scheme(), "http" | "https")
        && u.has_host()
        && u.username().is_empty()
        && u.password().is_none()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn atomic_replacement() -> Result<()> {
        let d = tempfile::tempdir()?;
        let file = d.path().join("state.json");
        assert_eq!(read(&file)?, json!({}));
        save(&file, &json!({"a":1}))?;
        save(&file, &json!({"a":2}))?;
        assert_eq!(read(&file)?, json!({"a":2}));
        Ok(())
    }
    #[test]
    fn web_only() {
        assert!(web("https://example.com/"));
        for url in [
            "file:///tmp/a",
            "javascript:alert(1)",
            "https://me:password@example.org",
            "data:text/html,test",
        ] {
            assert!(!web(url))
        }
    }
}

pub fn misleading_name(name: &str) -> bool {
    name.is_empty() || name.ends_with([' ','.']) || name.contains([':','/','\\']) ||
  name.chars().any(|c|c.is_control()||matches!(c,'\u{061c}'|'\u{200b}'..='\u{200f}'|'\u{202a}'..='\u{202e}'|'\u{2066}'..='\u{2069}'|'\u{feff}')) ||
  matches!(name.split('.').next().unwrap_or("").trim_end().to_ascii_uppercase().as_str(),"CON"|"PRN"|"NUL"|"AUX"|"COM1"|"COM2"|"COM3"|"COM4"|"COM5"|"COM6"|"COM7"|"COM8"|"COM9"|"LPT1"|"LPT2"|"LPT3"|"LPT4"|"LPT5"|"LPT6"|"LPT7"|"LPT8"|"LPT9")
}
pub fn archive(name: &str) -> bool {
    matches!(
        name.trim_end_matches([' ', '.'])
            .rsplit('.')
            .next()
            .unwrap_or("")
            .to_ascii_lowercase()
            .as_str(),
        "zip" | "7z" | "rar" | "tar" | "gz" | "xz" | "bz2" | "tgz" | "zst" | "cab" | "iso"
    )
}
#[test]
fn download_names() {
    for bad in [
        "CON.pdf",
        "Lpt1 .txt",
        "photo\u{2067}txt.png",
        "note.txt.",
        "a:b",
    ] {
        assert!(misleading_name(bad));
    }
    assert!(!misleading_name("東京 report.pdf"));
    assert!(archive("Notes.7Z"));
    assert!(!archive("file.pdf"));
    assert!(risky_filename("Invoice.MSIXBUNDLE"));
}
pub fn risky_filename(name: &str) -> bool {
    let name = name.trim_end_matches([' ', '.']).to_ascii_lowercase();
    name.is_empty()
        || name.contains([':', '/', '\\', '\u{202e}'])
        || matches!(
            name.rsplit('.').next(),
            Some(
                "bat"
                    | "cmd"
                    | "ps1"
                    | "psm1"
                    | "com"
                    | "exe"
                    | "msi"
                    | "msix"
                    | "scr"
                    | "lnk"
                    | "vbs"
                    | "vbe"
                    | "reg"
                    | "hta"
                    | "js"
                    | "jse"
                    | "wsf"
                    | "wsh"
                    | "jar"
                    | "dmg"
                    | "app"
                    | "pkg"
                    | "sh"
                    | "desktop"
                    | "url"
                    | "iso"
                    | "cpl"
                    | "dll"
                    | "pif"
                    | "msp"
                    | "msixbundle"
                    | "appx"
                    | "appxbundle"
                    | "appinstaller"
                    | "scf"
                    | "msc"
                    | "chm"
                    | "ws"
                    | "wsc"
                    | "sct"
                    | "psd1"
                    | "vhd"
                    | "vhdx"
                    | "img"
                    | "command"
                    | "workflow"
                    | "xll"
                    | "xlam"
                    | "xlsm"
                    | "docm"
                    | "dotm"
                    | "pptm"
                    | "ppam"
                    | "potm"
                    | "xltm"
                    | "xlsb"
                    | "appimage"
                    | "deb"
                    | "rpm"
            )
        )
}
#[test]
fn dangerous_extensions() {
    for s in [
        "image.jpg.EXE ",
        "click.lnk",
        "archive.zip:code",
        "../file",
        "sample.cmd",
        "Budget.XLSM",
        "attachment.DocM",
    ] {
        assert!(risky_filename(s));
    }
    assert!(!risky_filename("plan.xlsx"));
    assert!(!risky_filename("photo.webp"))
}

// One writer serializes atomic replacements. A pending snapshot supersedes
// earlier queued snapshots, keeping disk latency off the window event loop.
#[derive(Default)]
struct Pending {
    full: Option<Value>,
    selected: Option<u64>,
    counters: Option<Value>,
    visits: std::collections::VecDeque<Value>,
}
pub struct ProfileWriter {
    pending: std::sync::Arc<std::sync::Mutex<Pending>>,
    wake: Option<std::sync::mpsc::SyncSender<()>>,
    worker: Option<std::thread::JoinHandle<()>>,
}
impl ProfileWriter {
    pub fn new(path: PathBuf, failed: impl Fn() + Send + 'static) -> Result<Self> {
        use std::sync::{mpsc::sync_channel, Arc, Mutex};
        let pending = Arc::new(Mutex::new(Pending::default()));
        let queue = pending.clone();
        let (wake, rx) = sync_channel(1);
        let worker = std::thread::Builder::new()
            .name("profile-writer".into())
            .spawn(move || {
                let mut snapshot: Option<Value> = None;
                while rx.recv().is_ok() {
                    // Coalesce bursts off the UI thread, including simultaneous restores.
                    std::thread::sleep(std::time::Duration::from_millis(32));
                    let Pending {
                        full,
                        visits,
                        selected,
                        counters,
                    } = std::mem::take(&mut *queue.lock().unwrap());
                    if full.is_none()
                        && visits.is_empty()
                        && selected.is_none()
                        && counters.is_none()
                    {
                        continue;
                    }
                    if let Some(mut full) = full {
                        if full.get("history").is_none() {
                            if let Some(previous) = snapshot.as_mut() {
                                full["history"] = previous["history"].take();
                            }
                        }
                        snapshot = Some(full);
                    }
                    if let Some(state) = snapshot.as_mut() {
                        if let Some(index) = selected {
                            if state["session"]
                                .as_array()
                                .is_some_and(|tabs| index < tabs.len() as u64)
                            {
                                state["selected"] = index.into();
                            }
                        }
                        if let Some(mut stats) = counters {
                            for key in ["today", "total", "date", "week"] {
                                state[key] = stats[key].take();
                            }
                        }
                        let limit = state["prefs"]["historyLimit"]
                            .as_u64()
                            .unwrap_or(500)
                            .clamp(10, 1000) as usize;
                        if let Some(history) =
                            state.get_mut("history").and_then(Value::as_array_mut)
                        {
                            if !visits.is_empty() {
                                history.splice(..0, visits);
                                history.truncate(limit);
                            }
                        }
                        if let Err(e) = save(&path, state) {
                            eprintln!("Profile write failed: {e:#}");
                            failed();
                        }
                    } else {
                        failed();
                    }
                }
            })?;
        Ok(Self {
            pending,
            wake: Some(wake),
            worker: Some(worker),
        })
    }
    pub fn submit(&self, mut state: Value) -> Result<()> {
        let mut q = self.pending.lock().unwrap();
        // Missing history is a delta. An explicit empty list is a clear.
        if state.get("history").is_none() {
            if let Some(old) = q.full.as_mut() {
                if old.get("history").is_some() {
                    state["history"] = old["history"].take();
                }
            }
        } else {
            q.visits.clear();
        }
        q.full = Some(state);
        q.selected = None;
        q.counters = None;
        drop(q);
        self.notify()
    }
    pub fn visit(&self, visit: Value) -> Result<()> {
        ensure!(
            visit["url"].as_str().is_some_and(web) && visit["title"].is_string(),
            "Invalid history item"
        );
        {
            let mut queue = self.pending.lock().unwrap();
            queue.visits.push_front(visit);
            queue.visits.truncate(1000);
        }
        self.notify()
    }
    pub fn select(&self, index: u64) -> Result<()> {
        self.pending.lock().unwrap().selected = Some(index);
        self.notify()
    }
    pub fn counters(&self, stats: Value) -> Result<()> {
        ensure!(
            stats["today"].is_u64()
                && stats["total"].is_u64()
                && stats["week"].is_object()
                && stats["date"].is_string(),
            "Invalid counters"
        );
        self.pending.lock().unwrap().counters = Some(stats);
        self.notify()
    }
    fn notify(&self) -> Result<()> {
        use std::sync::mpsc::TrySendError;
        match self.wake.as_ref().context("Writer closed")?.try_send(()) {
            Ok(()) | Err(TrySendError::Full(_)) => Ok(()),
            Err(TrySendError::Disconnected(_)) => anyhow::bail!("Profile writer stopped"),
        }
    }
    pub fn finish(&mut self) {
        self.wake.take();
        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
    }
}
impl Drop for ProfileWriter {
    fn drop(&mut self) {
        self.finish();
    }
}

#[test]
fn latest_profile_is_flushed_on_exit() -> Result<()> {
    let dir = tempfile::tempdir()?;
    let path = dir.path().join("state.json");
    let mut writer = ProfileWriter::new(path.clone(), || panic!("write failed"))?;
    for n in 0..250 {
        writer.submit(json!({"n":n}))?;
    }
    writer.finish();
    assert_eq!(read(&path)?, json!({"n":249}));
    Ok(())
}

#[test]
fn coalesced_visits_respect_clear_and_limit() -> Result<()> {
    let d = tempfile::tempdir()?;
    let file = d.path().join("profile.json");
    let mut writer = ProfileWriter::new(file.clone(), || panic!("write failed"))?;
    writer.submit(json!({"history":[]}))?;
    writer.visit(json!({"url":"https://old.test/","title":"old"}))?;
    writer.submit(json!({"prefs":{"historyLimit":10},"history":[]}))?;
    for i in 0..15 {
        writer.visit(json!({"url":"https://test.example/","title":i.to_string()}))?;
    }
    writer.finish();
    let state = read(&file)?;
    assert_eq!(state["history"].as_array().unwrap().len(), 10);
    assert_eq!(state["history"][0]["title"], "14");
    assert_eq!(state["history"][9]["title"], "5");
    Ok(())
}

#[test]
fn incremental_profile_updates_merge_in_order() -> Result<()> {
    let d = tempfile::tempdir()?;
    let file = d.path().join("profile.json");
    let mut writer = ProfileWriter::new(file.clone(), || panic!("write failed"))?;
    writer.submit(
        json!({"session":["","https://example.test/"],"history":[],"prefs":{},"total":0}),
    )?;
    writer.select(1)?;
    writer.counters(
        json!({"today":1,"total":2,"week":{},"date":"2026-12-29","prefs":{"block":false}}),
    )?;
    writer.visit(json!({"title":"Doc","url":"https://example.test/"}))?;
    writer.finish();
    let state = read(&file)?;
    assert_eq!(state["selected"], 1);
    assert_eq!(state["total"], 2);
    assert_eq!(state["history"][0]["title"], "Doc");
    assert_eq!(state["prefs"], json!({}));
    Ok(())
}

// Never send the normal profile, saved sessions, URLs or custom assets into
// a private window. Only copy visual choices and protection preferences.
pub const PRIVATE_WEB: &str = "Lantern Private Web (Alpha)";
pub fn protected_engine(p: &serde_json::Value) -> bool {
    matches!(
        p["engine"].as_str(),
        Some(PRIVATE_WEB | "Lantern Local (Alpha)")
    )
}

pub fn private_state(state: &Value) -> Value {
    let mut prefs = serde_json::json!({"remember":false,"restore":false,"home":"","noRemoteArt":true,"wall":"Mist","block":true,"cosmetic":true,"stripTracking":true,"shieldDetails":false,"fingerprint":"Balanced","lists":""});
    for key in [
        "theme",
        "macFullscreen",
        "uiLanguage",
        "accent",
        "themeAccent",
        "liquidGlass",
        "glassLens",
        "glassLight",
        "toolbarOrder",
        "glassBounce",
        "glassType",
        "edgeLight",
        "reduceGlass",
        "animations",
        "motionSpeed",
        "density",
        "blur",
        "opacity",
        "solid",
        "highContrast",
        "uiFont",
        "uiSize",
        "tabs",
        "tabBudget",
        "fastText",
        "strict",
        "socialBlock",
        "hidePromos",
        "denyCamera",
        "denyMic",
        "denyLocation",
        "denyNotifications",
        "denyClipboard",
        "denyFonts",
        "devicePrivacy",
        "denySensors",
        "denyMultiple",
        "disableJs",
        "denyWindows",
        "disableDownloads",
        "guardNames",
        "guardArchives",
        "guardHttpFiles",
        "downloadGuard",
        "siteDeny",
        "localRules",
        "keys",
    ] {
        if let Some(v) = state["prefs"].get(key) {
            prefs[key] = v.clone();
        }
    }
    // Carry only the built-in privacy choices, never custom URLs or profile data.
    if protected_engine(&state["prefs"]) {
        prefs["engine"] = state["prefs"]["engine"].clone();
    }
    if state["prefs"]["fingerprint"] == "Strict" {
        prefs["fingerprint"] = "Strict".into();
    }
    serde_json::json!({"prefs":prefs,"designVersion":3,"bookmarks":[]})
}
#[test]
fn private_state_is_empty_and_never_resumes_a_profile() {
    let normal = serde_json::json!({"history":["secret"],"note":"secret","bookmarks":["secret"],"session":["secret"],"prefs":{"remember":true,"restore":true,"home":"secret","lists":"secret","theme":"Safari","fingerprint":"Strict"}});
    let clean = private_state(&normal);
    assert!(!clean.to_string().contains("secret"));
    assert_eq!(clean["prefs"]["remember"], false);
    assert_eq!(clean["prefs"]["restore"], false);
    assert_eq!(clean["prefs"]["theme"], "Safari");
    assert_eq!(clean["prefs"]["fingerprint"], "Strict");
}

#[test]
fn partial_profile_preserves_coalesced_visits_and_clear() -> Result<()> {
    let tmp = tempfile::tempdir()?;
    let file = tmp.path().join("test.json");
    let mut w = ProfileWriter::new(file.clone(), || panic!())?;
    w.submit(json!({"history":[{"url":"https://old.test/"}]}))?;
    w.visit(json!({"url":"https://new.test/","title":"new"}))?;
    w.submit(json!({"prefs":{"historyLimit":100}}))?;
    w.finish();
    assert_eq!(read(&file)?["history"].as_array().unwrap().len(), 2);
    let mut w = ProfileWriter::new(file.clone(), || panic!())?;
    w.submit(json!({"history":[]}))?;
    w.submit(json!({"prefs":{}}))?;
    w.finish();
    assert_eq!(read(&file)?["history"], json!([]));
    Ok(())
}

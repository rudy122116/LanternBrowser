// Keep WebView2 COM objects on the owning UI thread. Only file names and
// byte counts cross the shell bridge. No URLs or full local paths are sent.
use super::{Msg, Proxy};
use serde_json::{json, Value};
use std::{
    cell::RefCell,
    path::PathBuf,
    time::{Duration, Instant},
};
use webview2_com::{take_pwstr, DownloadStartingEventHandler, Microsoft::Web::WebView2::Win32::*};
use windows::core::{Interface, PWSTR};
use wry::{WebView, WebViewExtWindows};
// WebView2 owns the byte stream and writes it directly to disk. Keep only the
// handle and last counters here. No download body or duplicate buffer in Rust.
struct Job {
    id: u64,
    path: PathBuf,
    op: ICoreWebView2DownloadOperation,
    last: Option<(i64, i64)>,
    stalled: bool,
}
#[derive(Default)]
struct Registry {
    next: u64,
    jobs: Vec<Job>,
    due: Option<Instant>,
}
thread_local! {static ACTIVE:RefCell<Registry>=RefCell::new(Registry::default());}
pub fn attach(view: &WebView, proxy: Proxy) -> windows::core::Result<()> {
    // Wry registers the filename and download policy handler before this listener.
    unsafe {
        let core: ICoreWebView2_4 = view.webview().cast()?;
        core.add_DownloadStarting(
            &DownloadStartingEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let mut cancelled = Default::default();
                args.Cancel(&mut cancelled)?;
                if cancelled.as_bool() {
                    return Ok(());
                }
                let op = args.DownloadOperation()?;
                let mut raw = PWSTR::null();
                args.ResultFilePath(&mut raw)?;
                let path = PathBuf::from(take_pwstr(raw));
                let accepted = ACTIVE.with_borrow_mut(|reg| {
                    if reg
                        .jobs
                        .iter()
                        .any(|job| job.path.as_os_str().eq_ignore_ascii_case(path.as_os_str()))
                    {
                        return false;
                    }
                    reg.next += 1;
                    reg.jobs.push(Job {
                        id: reg.next,
                        path,
                        op,
                        last: None,
                        stalled: false,
                    });
                    reg.due = Some(Instant::now());
                    true
                });
                if accepted {
                    let _ = proxy.send_event(Msg::RefreshDownloads);
                } else {
                    args.SetCancel(true)?;
                    let _ = proxy.send_event(Msg::Notice("A download already uses that filename."));
                }
                Ok(())
            })),
            &mut Default::default(),
        )?;
    }
    Ok(())
}
pub fn cancel(id: u64) -> anyhow::Result<()> {
    let op = ACTIVE.with_borrow(|r| r.jobs.iter().find(|j| j.id == id).map(|j| j.op.clone()));
    if let Some(op) = op {
        unsafe {
            op.Cancel()?;
        }
    }
    Ok(())
}
fn sample(op: &ICoreWebView2DownloadOperation) -> windows::core::Result<(&'static str, i64, i64)> {
    unsafe {
        let mut state = COREWEBVIEW2_DOWNLOAD_STATE::default();
        op.State(&mut state)?;
        let mut got = 0;
        let mut total = -1;
        let _ = op.BytesReceived(&mut got);
        let _ = op.TotalBytesToReceive(&mut total);
        let status = if state == COREWEBVIEW2_DOWNLOAD_STATE_COMPLETED {
            "Complete"
        } else if state == COREWEBVIEW2_DOWNLOAD_STATE_IN_PROGRESS {
            "Downloading"
        } else {
            let mut reason = COREWEBVIEW2_DOWNLOAD_INTERRUPT_REASON::default();
            let _ = op.InterruptReason(&mut reason);
            if reason == COREWEBVIEW2_DOWNLOAD_INTERRUPT_REASON_USER_CANCELED {
                "Cancelled"
            } else {
                "Interrupted"
            }
        };
        Ok((status, got.max(0), total))
    }
}
pub fn active() -> bool {
    ACTIVE.with_borrow(|reg| !reg.jobs.is_empty())
}
pub fn poll() -> (Option<Instant>, Vec<Value>) {
    ACTIVE.with_borrow_mut(|reg| {
        let mut rows = Vec::new();
        if reg.due.is_some_and(|t| t <= Instant::now()) {
            reg.jobs.retain_mut(|job| {
                let Job {
                    id,
                    path,
                    op,
                    last,
                    stalled,
                } = job;
                let (status, got, total) = sample(op).unwrap_or(("Interrupted", 0, -1));
                if status == "Complete" {
                    crate::files::remember(*id, path);
                }
                // One unchanged sample resets the speed display. Skip later
                // duplicates and never suppress a terminal status.
                let same = *last == Some((got, total));
                if same && *stalled && status == "Downloading" {
                    return true;
                }
                *stalled = same;
                let name = if last.is_none() {
                    path.file_name().unwrap_or_default().to_string_lossy()
                } else {
                    std::borrow::Cow::Borrowed("")
                };
                *last = Some((got, total));
                rows.push(json!([id, name, status, got, total]));
                status == "Downloading"
            });
            reg.due = (!reg.jobs.is_empty()).then(|| Instant::now() + Duration::from_millis(500));
        }
        (reg.due, rows)
    })
}

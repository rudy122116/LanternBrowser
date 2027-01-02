#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]
include!(concat!(env!("OUT_DIR"), "/assets.rs"));
mod adblock;
#[cfg(target_os = "windows")]
mod downloads;
mod files;
mod filter_cache;
#[cfg_attr(windows, path = "windows_flyout.rs")]
mod flyout;
mod popup;
mod private_web;
mod profiles;
mod settings;
mod startup;
mod suggest;
mod updater;
#[cfg(any(target_os = "linux", target_os = "macos"))]
mod webkit_filter;
mod window;
#[cfg(target_os = "windows")]
mod windows_filter;
use adblock::{host, Rules};
use anyhow::{ensure, Context, Result};
use base64::Engine;
use serde_json::{json, Value as V};
use settings::web;
use std::{cell::RefCell, collections::HashMap, path::PathBuf, rc::Rc};
use tao::{
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopProxy},
};
use window::{acceleration, Frame};
use wry::{NewWindowResponse, PageLoadEvent, WebContext, WebView, WebViewBuilder};
enum Msg {
    Startup(Box<Result<startup::Prepared>>),
    Photo(Box<V>),
    #[cfg(any(target_os = "linux", target_os = "macos"))]
    Refresh,
    #[cfg(target_os = "windows")]
    RefreshDownloads,
    #[cfg(not(target_os = "windows"))]
    FileResult(Option<std::path::PathBuf>, bool),
    Update(Box<updater::Event>),
    Library(Result<V>),
    Chrome(String),
    Suggestions(u64, Vec<String>),
    IndexUpdate(Box<V>, bool),
    #[cfg(not(windows))]
    Panel(u64, String),
    Page(u64, V),
    Load(u64, bool),
    Title(u64, String),
    Blocked(u64, String),
    Notice(&'static str),
    // A rare list update should not enlarge every input and navigation event.
    Lists(u64, Box<Result<(String, Rules, V)>>),
}
type Proxy = EventLoopProxy<Msg>;
#[derive(Default)]
struct Policy {
    prefs: V,
    rules: Rules,
}
fn listed(v: &V, h: &str) -> bool {
    v.as_str()
        .unwrap_or("")
        .split_whitespace()
        .any(|d| d.eq_ignore_ascii_case(h))
}
impl Policy {
    fn active(&self, h: &str) -> bool {
        self.prefs["block"] == true && !listed(&self.prefs["allow"], h)
    }
    fn restricted(&self, h: &str) -> bool {
        self.prefs["siteDeny"]
            .as_str()
            .unwrap_or("")
            .split_whitespace()
            .any(|d| {
                let name = d.trim_end_matches('.').to_ascii_lowercase();
                !name.is_empty()
                    && (h == name || h.strip_suffix(&name).is_some_and(|s| s.ends_with('.')))
            })
    }
    fn permits(&self, url: &str) -> bool {
        url::Url::parse(url).is_ok_and(|u| settings::is_web_url(&u) && self.transport_allowed(&u))
    }
    fn transport_allowed(&self, u: &url::Url) -> bool {
        self.prefs["httpsOnly"] != true
            || u.scheme() == "https"
            || matches!(
                u.host_str().unwrap_or("").trim_end_matches('.'),
                "localhost" | "127.0.0.1" | "[::1]"
            )
    }
    fn early_player_sites(&self) -> String {
        [
            "www.youtube.com",
            "m.youtube.com",
            "youtube.com",
            "music.youtube.com",
            "www.youtube-nocookie.com",
            "youtube-nocookie.com",
        ]
        .into_iter()
        .filter(|h| self.active(h))
        .collect::<Vec<_>>()
        .join(",")
    }
    fn script(&self, url: &str) -> String {
        let h = host(url);
        let p = &self.prefs;
        let dark = if listed(&p["off"], &h) {
            false
        } else {
            listed(&p["on"], &h) || p["dark"] == true
        };
        let enabled = self.active(&h);
        let mut c = json!({"dark":dark,"media":p["media"],"strength":p["strength"],"contrast":p["contrast"],"block":enabled,"cosmetic":p["cosmetic"],"keys":p["keys"]});
        for name in [
            "reducedMotion",
            "minFont",
            "underline",
            "font",
            "lineSpace",
            "stopAnimations",
            "fastText",
        ] {
            c[name] = p[name].clone();
        }
        c["rules"] = if enabled {
            self.rules.for_page(&h, p["cosmetic"] == true)
        } else {
            json!({"css":[]})
        };
        format!("window.__lanternApply?.({c})")
    }
}
// Merge repeated network events without an idle timer. Flush before the next
// event-loop sleep, or after a bounded burst of distinct destinations.
#[derive(Default)]
struct BlockBatch(HashMap<(u64, String), u64>);
impl BlockBatch {
    fn record(&mut self, tab: u64, host: String) {
        *self.0.entry((tab, host)).or_default() += 1;
    }
    fn take(&mut self) -> V {
        V::Array(
            self.0
                .drain()
                .map(|((tab, host), count)| json!([tab, count, host]))
                .collect(),
        )
    }
}
struct App {
    session: std::sync::Arc<profiles::Session>,
    shell_ready: bool,
    prepared: Option<Box<Result<startup::Prepared>>>,
    initial_options: Option<V>,
    blocked: BlockBatch,
    #[cfg(not(target_os = "windows"))]
    waiting: HashMap<u64, String>,
    views: HashMap<u64, WebView>,
    shell: WebView,
    frame: Frame,
    ctx: WebContext,
    proxy: Proxy,
    policy: Rc<RefCell<Policy>>,
    root: PathBuf,
    writer: Option<settings::ProfileWriter>,
    private: bool,
    scratch: Option<tempfile::TempDir>,
    last_private: Option<std::time::Instant>,
    presented: bool,
    active: u64,
    peer: u64,
    right: bool,
    ratio: u32,
    updater: updater::Updater,
    autocomplete: suggest::Worker,
    web_search: private_web::Worker,
    flyout: flyout::Flyout,
    left: u32,
    top: u32,
    revision: u64,
    update_source: Option<V>,
    cache: String,
}
impl App {
    fn initialize(&mut self) -> Result<()> {
        if !self.shell_ready {
            return Ok(());
        }
        let Some(result) = self.prepared.take() else {
            return Ok(());
        };
        let prep = match *result {
            Ok(p) => p,
            Err(e) => {
                eprintln!("Profile error: {e}");
                self.shell.evaluate_script("document.body.removeAttribute('inert');document.body.textContent='Lantern could not read the profile. Close Lantern and check state.json. The file was left unchanged.'")?;
                self.present();
                return Ok(());
            }
        };
        self.cache = prep.data;
        self.policy.borrow_mut().rules = prep.rules;
        self.initial_options = Some(prep.options);
        let info = json!({"profileId":self.session.id,"profileName":self.session.name,"siteApp":self.session.app,"nativeFlyouts":!cfg!(windows),"clipFlyouts":cfg!(windows),"private":self.private,"version":env!("CARGO_PKG_VERSION"),"engine":wry::webview_version().unwrap_or_default(),"hasLocal":prep.local});
        self.shell.evaluate_script(&format!(
            "window.receive(['init',{},'{}',{}])",
            prep.state,
            std::env::consts::OS,
            info
        ))?;
        Ok(())
    }

    fn finish(&mut self) {
        self.flyout.clear();
        self.autocomplete.cancel();
        if let Some(writer) = self.writer.as_mut() {
            writer.finish();
        }
        if self.private {
            self.views.clear();
            self.scratch.take();
        }
    }
    fn new_private(&mut self) -> Result<()> {
        if self
            .last_private
            .is_some_and(|t| t.elapsed().as_millis() < 900)
        {
            return Ok(());
        }
        self.last_private = Some(std::time::Instant::now());
        let mut child = std::process::Command::new(std::env::current_exe()?)
            .arg("--private")
            .arg(format!("--profile={}", self.session.id))
            .spawn()
            .context("Unable to start a private window")?;
        std::thread::Builder::new()
            .name("private-window".into())
            .spawn(move || {
                let _ = child.wait();
            })?;
        Ok(())
    }
    fn flush_blocks(&mut self) -> Result<()> {
        if self.blocked.0.is_empty() {
            return Ok(());
        }
        let values = self.blocked.take();
        self.emit(V::Array(vec!["blockBatch".into(), values]))
    }
    fn emit(&self, v: V) -> Result<()> {
        self.shell
            .evaluate_script(&format!("window.receive({v})"))?;
        Ok(())
    }
    #[cfg(target_os = "windows")]
    fn memory(&self, changed: Option<([u64; 2], [u64; 2])>) {
        use wry::{MemoryUsageLevel, WebViewExtWindows};
        let reduce = self.policy.borrow().prefs["memory"] == true;
        let apply = |id: u64, v: &WebView| {
            let _ = v.set_memory_usage_level(if reduce && id != self.active && id != self.peer {
                MemoryUsageLevel::Low
            } else {
                MemoryUsageLevel::Normal
            });
        };
        if let Some((old, next)) = changed {
            for id in old.into_iter().chain(next) {
                if id != 0 && old.contains(&id) != next.contains(&id) {
                    if let Some(view) = self.views.get(&id) {
                        apply(id, view);
                    }
                }
            }
        } else {
            for (&id, view) in &self.views {
                apply(id, view);
            }
        }
    }
    fn present(&mut self) {
        if !self.presented {
            self.presented = true;
            self.frame.window.set_visible(true);
            self.frame.window.request_redraw();
        }
    }
    fn layout(&self) -> Result<()> {
        // Preserve the last drawable surface on minimize. Some window managers
        // emit a zero-sized resize before delivering a restore event.
        let size = self.frame.window.inner_size();
        if size.width == 0 || size.height == 0 || self.frame.window.is_minimized() {
            return Ok(());
        }
        self.frame.place(&self.shell, 0, 0)?;
        self.layout_pages()
    }
    fn layout_pages(&self) -> Result<()> {
        if self.active != 0 {
            if let Some(v) = self.views.get(&self.active) {
                let width = self
                    .frame
                    .window
                    .inner_size()
                    .to_logical::<u32>(self.frame.window.scale_factor())
                    .width
                    .saturating_sub(self.left);
                if let Some(other) = self.views.get(&self.peer) {
                    let (a, b) = if self.right { (other, v) } else { (v, other) };
                    let cut = width.saturating_mul(self.ratio) / 100;
                    self.frame.region(a, self.left, self.top, Some(cut))?;
                    self.frame.region(
                        b,
                        self.left + cut + 1,
                        self.top,
                        Some(width.saturating_sub(cut + 1)),
                    )?;
                    other.set_visible(true)?;
                } else {
                    self.frame.region(v, self.left, self.top, Some(width))?;
                }
                v.set_visible(true)?;
            }
        }
        Ok(())
    }
    fn page(&mut self, id: u64, url: &str, background: bool) -> Result<()> {
        ensure!(
            (url == "about:blank" || web(url)) && id > 0,
            "Only HTTP and HTTPS addresses are supported"
        );
        #[cfg(not(target_os = "windows"))]
        let _ = background;
        let nav = self.proxy.clone();

        let title = nav.clone();
        let load = nav.clone();
        let ipc = nav.clone();
        let policy = self.policy.clone();
        let dl = policy.clone();
        let download_notice = nav.clone();
        let mut bytes = [0u8; 24];
        getrandom::getrandom(&mut bytes)
            .map_err(|_| anyhow::anyhow!("Random source unavailable"))?;
        let token = bytes.iter().map(|b| format!("{b:02x}")).collect::<String>();
        let script = include_str!("../../ui/packed/content.js")
            .replace(
                "__PLAYER_SITES__",
                &self.policy.borrow().early_player_sites(),
            )
            .replace("__CHANNEL__", &token)
            .replace(
                "__NETWORK_MODE__",
                if cfg!(target_os = "windows") {
                    "native"
                } else {
                    "hybrid"
                },
            );
        let mut b = self
            .session
            .store(WebViewBuilder::new_with_web_context(&mut self.ctx))
            .with_incognito(self.private)
            .with_visible(false)
            .with_focused(false)
            .with_initialization_script_for_main_only(
                include_str!("../../ui/packed/privacy.js").replace(
                    "__MODE__",
                    if self.policy.borrow().prefs["devicePrivacy"] == true {
                        "Protected"
                    } else {
                        match self.policy.borrow().prefs["fingerprint"].as_str() {
                            Some("Off") => "Off",
                            Some("Strict") => "Strict",
                            _ => "Balanced",
                        }
                    },
                ),
                false,
            )
            .with_initialization_script_for_main_only(script, true)
            .with_ipc_handler(move |req| {
                if let Some(s) = req.body().strip_prefix(&token).filter(|s| s.len() < 16384) {
                    if let Ok(v) = serde_json::from_str(s) {
                        let _ = ipc.send_event(Msg::Page(id, v));
                    }
                }
            })
            .with_navigation_handler(move |s| {
                if s == "about:blank" {
                    return true;
                }
                let Ok(parsed) = url::Url::parse(&s) else {
                    return false;
                };
                if !settings::is_web_url(&parsed) {
                    return false;
                }
                let h = parsed.host_str().unwrap_or("").trim_end_matches('.');
                let p = policy.borrow();
                if !p.transport_allowed(&parsed) {
                    let _ = nav.send_event(Msg::Notice(
                        "Insecure navigation blocked. Check Privacy settings.",
                    ));
                    return false;
                }
                if p.restricted(h) {
                    let _ = nav.send_event(Msg::Notice("Navigation blocked by your site list."));
                    return false;
                }
                if p.active(h) && p.rules.blocks(h, parsed.path()) {
                    let _ = nav.send_event(Msg::Blocked(id, h.into()));
                    false
                } else {
                    true
                }
            })
            .with_download_started_handler(move |src, path| {
                if dl.borrow().prefs["guardHttpFiles"] == true
                    && src
                        .get(..7)
                        .is_some_and(|s| s.eq_ignore_ascii_case("http://"))
                {
                    let _ = download_notice.send_event(Msg::Notice("HTTP download blocked."));
                    return false;
                }
                if dl.borrow().prefs["disableDownloads"] == true {
                    let _ = download_notice
                        .send_event(Msg::Notice("Downloads are disabled in Security."));
                    return false;
                }
                let Ok(dir) = settings::downloads(&dl.borrow().prefs) else {
                    return false;
                };
                let Some(name) = path.file_name() else {
                    return false;
                };
                let display = name.to_string_lossy();
                if (dl.borrow().prefs["downloadGuard"] == true
                    && settings::risky_filename(&display))
                    || (dl.borrow().prefs["guardNames"] == true
                        && settings::misleading_name(&display))
                    || (dl.borrow().prefs["guardArchives"] == true && settings::archive(&display))
                {
                    let _ = download_notice.send_event(Msg::Notice(
                        "Download blocked by filename or file type protection.",
                    ));
                    return false;
                }
                let dest = dir.join(name);
                if dest.symlink_metadata().is_ok() {
                    let _ = download_notice
                        .send_event(Msg::Notice("File already exists. Download stopped."));
                    return false;
                }
                *path = dest;
                true
            })
            .with_document_title_changed_handler(move |s| {
                let _ = title.send_event(Msg::Title(id, s.chars().take(200).collect()));
            })
            .with_on_page_load_handler(move |e, _| {
                let _ = load.send_event(Msg::Load(id, matches!(e, PageLoadEvent::Finished)));
            })
            .with_back_forward_navigation_gestures(true);
        let p = &self.policy.borrow().prefs;
        // Wry sets the native per-view WebView2, WKWebView or GTK flag before navigation.
        if p["disableJs"] == true {
            b = b.with_javascript_disabled();
        }
        if let Some(ua) = p["ua"].as_str().filter(|s| !s.is_empty()) {
            b = b.with_user_agent(ua);
        }
        #[cfg(target_os = "windows")]
        let b = {
            use wry::{WebViewBuilderExtWindows, WebViewExtWindows};
            // Reuse only the website profile. The chrome keeps its own environment.
            if let Some(view) = self.views.values().next() {
                b = b.with_environment(view.environment());
            }
            b.with_additional_browser_args("")
                .with_browser_accelerator_keys(false)
        };
        #[cfg(not(target_os = "windows"))]
        let b = {
            let done = self.proxy.clone();
            b.with_download_completed_handler(move |_, path, ok| {
                let _ = done.send_event(Msg::FileResult(path, ok));
            })
        };
        #[cfg(not(target_os = "windows"))]
        let b = popup::configure(b, &self.policy, self.proxy.clone(), id);
        let v = self.frame.build(b)?;
        #[cfg(not(target_os = "windows"))]
        popup::require_gesture(&v);
        #[cfg(any(target_os = "linux", target_os = "macos"))]
        webkit_filter::attach(&v);
        #[cfg(target_os = "windows")]
        if self.private {
            windows_filter::verify_private(&v)?;
        }
        #[cfg(target_os = "windows")]
        windows_filter::attach(&v, self.policy.clone(), self.proxy.clone(), id)?;
        #[cfg(target_os = "windows")]
        downloads::attach(&v, self.proxy.clone())?;
        v.set_visible(false)?;
        acceleration(&v, p["gpu"] != false);
        v.zoom(p["zoom"].as_f64().unwrap_or(100.).clamp(50., 200.) / 100.)?;
        if (self.active == id || self.peer == id) && self.views.contains_key(&id) {
            self.flyout.clear();
        }
        if url == "about:blank" {
            self.views.insert(id, v);
            return Ok(());
        }
        #[cfg(target_os = "windows")]
        if p["memory"] == true && background && self.active != id && self.peer != id {
            use wry::WebViewExtWindows;
            let _ = v.set_memory_usage_level(wry::MemoryUsageLevel::Low);
        }
        #[cfg(target_os = "windows")]
        v.load_url(url)?;
        #[cfg(not(target_os = "windows"))]
        if webkit_filter::pending() {
            self.waiting.insert(id, url.to_owned());
        } else {
            v.load_url(url)?;
        }
        self.views.insert(id, v);
        if self.active == id || self.peer == id {
            #[cfg(target_os = "windows")]
            {
                use wry::WebViewExtWindows;
                let _ = self.views[&id].set_memory_usage_level(wry::MemoryUsageLevel::Normal);
            }
            self.layout_pages()?;
        }
        Ok(())
    }
    fn watch_clicks(&self, id: u64, on: bool) {
        if let Some(view) = self.views.get(&id).filter(|_| id != 0) {
            let _ = view.evaluate_script(if on {
                "window.__lanternWatch?.(true)"
            } else {
                "window.__lanternWatch?.(false)"
            });
        }
    }
    fn apply(&self, id: u64) -> Result<()> {
        if let Some(v) = self.views.get(&id) {
            let p = self.policy.borrow();
            v.evaluate_script(&p.script(&v.url()?))?;
        }
        Ok(())
    }
    #[cfg(any(target_os = "linux", target_os = "macos"))]
    fn compile_filters(&self) {
        webkit_filter::update(&self.policy.borrow(), self.proxy.clone(), &self.root);
    }
    fn refresh_lists(&mut self, p: &V) -> Result<()> {
        if self.private || self.session.app.is_some() {
            return Ok(());
        }
        if self.update_source.as_ref() == Some(&p["lists"])
            && p["lists"] == self.policy.borrow().prefs["lists"]
        {
            return Ok(());
        }
        self.revision += 1;
        let urls: Vec<String> = p["lists"]
            .as_str()
            .unwrap_or("")
            .split_whitespace()
            .map(str::to_owned)
            .collect();
        if urls.is_empty() {
            return Ok(());
        }
        // Keep only one downloader alive. A later source edit invalidates its
        // result and starts the latest selection when the worker finishes.
        if self.update_source.is_some() {
            return self.emit(json!([
                "listStatus",
                "Waiting to update the new filter sources…"
            ]));
        }
        let proxy = self.proxy.clone();
        let rev = self.revision;
        let prefs = p.clone();
        let root = self.root.clone();
        self.emit(json!(["listStatus", "Updating filter sources…"]))?;
        std::thread::Builder::new()
            .name("list-update".into())
            .spawn(move || {
                let result = adblock::download(urls).map(|data| {
                    let rules = filter_cache::index(&root, &data, &prefs, false).0;
                    (data, rules, prefs)
                });
                let _ = proxy.send_event(Msg::Lists(rev, Box::new(result)));
            })?;
        self.update_source = Some(p["lists"].clone());
        Ok(())
    }
    fn rule_summary(&self) -> Result<()> {
        self.emit(json!(["rules", self.policy.borrow().rules.summary()]))
    }
    fn configure(&mut self, p: V) -> Result<()> {
        if settings::protected_engine(&p) || p["onlineSuggest"] != true || p["suggestions"] != true
        {
            self.autocomplete.cancel();
        }
        #[cfg(target_os = "macos")]
        if self.policy.borrow().prefs["macFullscreen"] != p["macFullscreen"] {
            window::desktop_mode(&self.frame.window, p["macFullscreen"] == true);
        }
        let policy = self.policy.borrow();
        let old = &policy.prefs;
        if old == &p {
            return Ok(());
        }
        let prepared = self
            .initial_options
            .take()
            .is_some_and(|opts| opts == filter_cache::options(&p));
        let sources_changed = p["lists"] != old["lists"];
        let changed = sources_changed
            || ["strict", "socialBlock", "localRules", "hidePromos"]
                .iter()
                .any(|&k| p[k] != old[k]);
        drop(policy);
        if sources_changed {
            if !prepared {
                let cache = if p["lists"].as_str().unwrap_or("").trim().is_empty() {
                    V::Null
                } else {
                    settings::read(&self.root.join("filters.json")).unwrap_or_default()
                };
                self.cache = if cache["urls"] == p["lists"] {
                    cache["data"].as_str().unwrap_or("").into()
                } else {
                    String::new()
                };
            }
            self.emit(json!([
                "listStatus",
                if self.cache.is_empty() {
                    "Built-in filters ready"
                } else {
                    "Cached filters ready"
                }
            ]))?;
            self.refresh_lists(&p)?;
        }
        if changed {
            if !prepared {
                self.policy.borrow_mut().rules = Rules::compile(&self.cache, &p);
            }
            self.rule_summary()?;
        }
        let old = std::mem::replace(&mut self.policy.borrow_mut().prefs, p.clone());
        if old["zoom"] != p["zoom"] {
            let scale = p["zoom"].as_f64().unwrap_or(100.).clamp(50., 200.) / 100.;
            for v in self.views.values() {
                v.zoom(scale)?;
            }
        }
        #[cfg(any(target_os = "linux", target_os = "macos"))]
        if changed
            || [
                "strict",
                "allow",
                "block",
                "liteImages",
                "liteFonts",
                "liteExempt",
            ]
            .iter()
            .any(|&k| p[k] != old[k])
        {
            self.compile_filters();
        }
        let js_changed = (old["disableJs"] == true) != (p["disableJs"] == true);
        if js_changed
            || (old["devicePrivacy"] == true) != (p["devicePrivacy"] == true)
            || old["ua"] != p["ua"]
            || old["fingerprint"] != p["fingerprint"]
        {
            // Include primed blank views and navigations queued for content filters.
            let pages = self
                .views
                .iter()
                .filter(|(id, _)| **id != 0)
                .map(|(&id, v)| {
                    let target = v.url().unwrap_or_default();
                    #[cfg(not(target_os = "windows"))]
                    let target = self.waiting.get(&id).cloned().unwrap_or(target);
                    (id, target)
                })
                .collect::<Vec<_>>();
            if js_changed {
                self.flyout.clear();
                self.views.retain(|&id, _| id == 0);
                #[cfg(not(target_os = "windows"))]
                self.waiting.clear();
            }
            for (id, url) in pages {
                let target = if web(&url) { &url } else { "about:blank" };
                if let Err(e) = self.page(id, target, self.active != id && self.peer != id) {
                    eprintln!("Tab rebuild: {e}");
                    self.emit(json!([
                        "notice",
                        "A tab could not reload. Reopen it to try again."
                    ]))?;
                }
            }
        } else if changed
            || [
                "reducedMotion",
                "minFont",
                "underline",
                "font",
                "lineSpace",
                "stopAnimations",
                "fastText",
                "gpu",
                "keys",
                "allow",
                "strict",
                "block",
                "cosmetic",
                "dark",
                "contrast",
                "strength",
                "media",
                "on",
                "off",
            ]
            .iter()
            .any(|&k| p[k] != old[k])
        {
            for &id in self.views.keys() {
                if id != 0 {
                    self.apply(id)?;
                }
            }
        }
        #[cfg(target_os = "windows")]
        if p["memory"] != old["memory"] {
            self.memory(None);
        }
        if p["gpu"] != old["gpu"] {
            acceleration(&self.shell, p["gpu"] != false);
            for v in self.views.values() {
                acceleration(v, p["gpu"] != false);
            }
        }
        Ok(())
    }
    fn handle(&mut self, m: Msg) -> Result<()> {
        match m {
            Msg::Startup(v) => {
                self.prepared = Some(v);
                self.initialize()?;
            }
            Msg::Photo(v) => self.emit(*v)?,

            #[cfg(any(target_os = "linux", target_os = "macos"))]
            Msg::Refresh => {
                if webkit_filter::pending() {
                    return Ok(());
                }
                let mut waiting = std::mem::take(&mut self.waiting);
                for (&id, v) in &self.views {
                    if id != 0 {
                        webkit_filter::attach(v);
                        if let Some(url) = waiting.remove(&id) {
                            if let Err(e) = v.load_url(&url) {
                                eprintln!("Navigation failed: {e}");
                                self.emit(json!(["notice", "Could not load this page."]))?;
                            }
                        }
                    }
                }
            }
            Msg::Lists(rev, r) if rev == self.revision => {
                self.update_source = None;
                let (data, compiled, config) = match *r {
                    Ok(data) => data,
                    Err(_) => {
                        return self.emit(json!([
                            "listStatus",
                            "Update failed. Existing matching filters remain active."
                        ]))
                    }
                };
                self.cache = data;
                {
                    let mut p = self.policy.borrow_mut();
                    settings::save(
                        &self.root.join("filters.json"),
                        &json!({"urls":p.prefs["lists"],"data":self.cache}),
                    )?;
                    p.rules = if ["strict", "localRules", "socialBlock", "hidePromos"]
                        .iter()
                        .all(|&key| p.prefs[key] == config[key])
                    {
                        compiled
                    } else {
                        Rules::compile(&self.cache, &p.prefs)
                    };
                }
                for &id in self.views.keys() {
                    self.apply(id)?;
                }
                #[cfg(any(target_os = "linux", target_os = "macos"))]
                self.compile_filters();
                self.rule_summary()?;
                self.emit(json!(["listStatus", "Filter lists updated"]))?;
            }
            Msg::Lists(..) => {
                self.update_source = None;
                let prefs = self.policy.borrow().prefs.clone();
                self.refresh_lists(&prefs)?;
            }
            Msg::Title(id, s) => self.emit(json!(["title", id, s]))?,
            Msg::Notice(msg) => self.emit(json!(["notice", msg]))?,
            Msg::Blocked(id, h) => self.blocked.record(id, h),
            Msg::Load(id, finished) => {
                if let Some(v) = self.views.get(&id) {
                    let url = v.url()?;
                    if web(&url) {
                        self.emit(json!(["url", id, url, finished]))?;
                    }
                    // The document-start handshake delivers page preferences.
                    // Avoid sending another copy of the complete rule list at load end.
                }
            }
            Msg::Page(id, x) => {
                if let Some(v) = self.views.get(&id) {
                    match x[0].as_str().unwrap_or("") {
                        "ready" => {
                            self.apply(id)?;
                            if (self.peer != 0 && [self.peer, self.active].contains(&id))
                                || (self.flyout.open() && id == self.active)
                            {
                                self.watch_clicks(id, true);
                            }
                            self.emit(json!(["guard", id, "ready"]))?;
                        }
                        "guard"
                            if matches!(
                                x[1].as_str(),
                                Some("edit" | "play" | "quiet" | "safe")
                            ) =>
                        {
                            self.emit(json!(["guard", id, x[1]]))?
                        }
                        "location" => {
                            let url = v.url()?;
                            if web(&url) {
                                self.emit(json!(["url", id, url, false]))?;
                            }
                        }
                        "hit" => {
                            let p = self.policy.borrow();
                            if p.active(&host(&v.url()?))
                                && p.rules.blocks(
                                    x[1].as_str().unwrap_or(""),
                                    x[2].as_str().unwrap_or(""),
                                )
                            {
                                self.blocked
                                    .record(id, x[1].as_str().unwrap_or("").to_owned());
                            }
                        }
                        "activate" if id != 0 && id == self.active && self.flyout.open() => {
                            self.emit(json!(["outside"]))?
                        }
                        "activate" if id != 0 && self.peer == id => {
                            if self.flyout.open() {
                                self.emit(json!(["outside"]))?;
                            }
                            std::mem::swap(&mut self.active, &mut self.peer);
                            self.right = !self.right;
                            self.emit(json!(["activate", id]))?;
                        }
                        "lang" | "key" | "context" | "link" | "background" | "foreground"
                        | "toggleLink"
                            if id != 0 && id == self.active =>
                        {
                            self.emit(json!([x[0], id, x[1]]))?
                        }
                        _ => (),
                    }
                }
            }
            #[cfg(target_os = "windows")]
            Msg::RefreshDownloads => (),
            #[cfg(not(target_os = "windows"))]
            Msg::FileResult(path, ok) => {
                static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);
                let id = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                let name = path
                    .as_deref()
                    .and_then(|p| p.file_name())
                    .map(|n| n.to_string_lossy().into_owned())
                    .unwrap_or_else(|| "Download".into());
                if let Some(p) = path.filter(|_| ok) {
                    files::remember(id, &p);
                }
                self.emit(json!([
                    "transfers",
                    [[
                        id,
                        name,
                        if ok { "Complete" } else { "Interrupted" },
                        -1,
                        -1
                    ]]
                ]))?;
            }
            #[cfg(not(windows))]
            Msg::Panel(instance, text) => self.panel_message(instance, &text)?,
            Msg::IndexUpdate(value, finished) => {
                if finished {
                    self.web_search.finish();
                }
                let prefs = &self.policy.borrow().prefs;
                if prefs["engine"] == settings::PRIVATE_WEB && !self.private {
                    self.emit(json!(["indexUpdate", value, finished]))?;
                }
            }
            Msg::Suggestions(id, items) => {
                let p = &self.policy.borrow().prefs;
                if !self.private
                    && !settings::protected_engine(p)
                    && p["onlineSuggest"] == true
                    && p["suggestions"] == true
                {
                    self.emit(json!(["suggestions", id, items]))?;
                }
            }
            Msg::Library(answer) => match answer {
                Ok(v) => {
                    if let Some(item) = v[1]["profiles"]
                        .as_array()
                        .and_then(|list| list.iter().find(|p| p["id"] == self.session.id))
                    {
                        if let Some(name) = item["name"].as_str() {
                            self.frame.window.set_title(&format!("Lantern — {name}"));
                        }
                    }
                    self.emit(v)?;
                }
                Err(e) => self.emit(json!(["libraryError", e.to_string()]))?,
            },
            Msg::Update(event) => {
                let mut event = *event;
                if matches!(event, updater::Event::Staged(_)) {
                    #[cfg(windows)]
                    if downloads::active() {
                        event = updater::Event::Failed(
                            "Finish your active downloads before updating.".into(),
                        );
                    }
                    if self.private || self.policy.borrow().prefs["disableDownloads"] == true {
                        event = updater::Event::Failed("Downloads are disabled.".into());
                    }
                }
                let response = self.updater.finish(event);
                if response[1] == "launched" {
                    let _ = self.proxy.send_event(Msg::Chrome(r#"["quit"]"#.into()));
                } else {
                    self.emit(response)?;
                }
            }
            Msg::Chrome(raw) => {
                let mut a: V = serde_json::from_str(&raw)?;

                let id = a[1].as_u64().unwrap_or(0);

                match a[0].as_str().unwrap_or("") {
                    "checkUpdate" | "downloadUpdate"
                        if !self.private && self.session.app.is_none() =>
                    {
                        let download = a[0] == "downloadUpdate";
                        if download && self.policy.borrow().prefs["disableDownloads"] == true {
                            self.emit(json!([
                                "update",
                                "error",
                                "Downloads are disabled in Security."
                            ]))?;
                        } else if self.updater.start(self.proxy.clone(), download).is_err() {
                            self.emit(json!(["update", "error", "Check for updates again."]))?;
                        }
                    }
                    "webIndex" if !self.private && self.session.app.is_none() => {
                        let policy = self.policy.borrow();
                        if policy.prefs["engine"] == settings::PRIVATE_WEB {
                            let force = a[1] == "refresh";
                            let auto = policy.prefs["indexRefresh"] == true;
                            let allowed = private_web::publishers(|h| !policy.restricted(h));
                            if self
                                .web_search
                                .load(&self.proxy, &self.root, allowed, force, auto)
                                .is_err()
                            {
                                self.emit(json!(["indexUpdate",{"error":true},true]))?;
                            }
                        }
                    }
                    "suggest" if !self.private => {
                        let p = &self.policy.borrow().prefs;
                        if p["suggestions"] == true
                            && !settings::protected_engine(p)
                            && p["onlineSuggest"] == true
                        {
                            self.autocomplete.query(
                                &self.proxy,
                                id,
                                a[2].as_str().unwrap_or(""),
                            )?;
                        }
                    }
                    "cancelSuggest" => self.autocomplete.cancel(),
                    "float" => {
                        let first = !self.flyout.open();
                        self.show_float(a[1].take())?;
                        if first && self.peer == 0 {
                            self.watch_clicks(self.active, true);
                        }
                    }
                    "unfloat" => {
                        self.flyout.hide()?;
                        if self.peer == 0 {
                            self.watch_clicks(self.active, false);
                        }
                    }
                    "openFile" | "showFolder" => files::open(id, a[0] == "showFolder")?,
                    "forgetFiles" => files::clear(),
                    "present" => self.present(),
                    "privateWindow" => self.new_private()?,
                    "libraryCommand" if !self.private && self.session.app.is_none() => {
                        let url = if a[1] == "install" {
                            self.views
                                .get(&a[4].as_u64().unwrap_or_default())
                                .and_then(|v| v.url().ok())
                                .unwrap_or_default()
                        } else {
                            String::new()
                        };
                        let proxy = self.proxy.clone();
                        let session = self.session.clone();
                        std::thread::Builder::new()
                            .name("profile-actions".into())
                            .spawn(move || {
                                let _ = proxy.send_event(Msg::Library(session.command(&a, &url)));
                            })?;
                    }
                    "clear" | "wallpaper" | "refreshLists" | "downloadUpdate" | "checkUpdate"
                        if self.session.app.is_some() => {}
                    "visit" | "selected" | "counters" | "wallpaper" | "localArt"
                    | "refreshLists"
                        if self.private => {}
                    "visit" => {
                        if let Some(w) = &self.writer {
                            w.visit(a[1].take())?;
                        }
                    }
                    "selected" => {
                        if let Some(w) = &self.writer {
                            w.select(id)?;
                        }
                    }
                    "counters" => {
                        if let Some(w) = &self.writer {
                            w.counters(a[1].take())?;
                        }
                    }
                    "module" => {
                        if let Some(script) = a[1].as_str().and_then(asset) {
                            self.shell.evaluate_script(script)?;
                        }
                    }
                    "shellError" => {
                        eprintln!("[Lantern] interface error on line {}: {}", a[2], a[1])
                    }
                    "ready" => {
                        self.shell_ready = true;
                        if self.prepared.is_none() {
                            self.present();
                        }
                        self.initialize()?;
                    }
                    "localArt" | "art" => {
                        let proxy = self.proxy.clone();
                        let local = a[0] == "localArt";
                        let path = self.root.join("wallpaper.json");
                        let small = id <= 1152;
                        std::thread::Builder::new()
                            .name("wallpaper".into())
                            .spawn(move || {
                                let msg = if local {
                                    let v = settings::read(&path).ok().filter(|v| {
                                        v.as_str().is_some_and(|s| {
                                            s.starts_with("data:image/") && s.len() < 7_000_000
                                        })
                                    });
                                    json!(["localArt", v])
                                } else {
                                    let bytes: &[u8] = if small {
                                        include_bytes!("../../ui/art/Haven-medium.webp")
                                    } else {
                                        include_bytes!("../../ui/art/Haven.webp")
                                    };
                                    let photo =
                                        base64::engine::general_purpose::STANDARD.encode(bytes);
                                    json!([
                                        "art",
                                        format!("data:image/webp;base64,{photo}"),
                                        if small { 1152 } else { 1672 }
                                    ])
                                };
                                let _ = proxy.send_event(Msg::Photo(Box::new(msg)));
                            })?;
                    }
                    "refreshLists" => {
                        let p = self.policy.borrow().prefs.clone();
                        self.refresh_lists(&p)?;
                    }
                    "inspect" => {
                        let raw = a[1].as_str().unwrap_or("");
                        ensure!(raw.len() < 4096 && web(raw), "Enter a web address");
                        let u = url::Url::parse(raw)?;
                        let h = host(raw);
                        let p = self.policy.borrow();
                        let result = if p.restricted(&h) {
                            "Site list blocks navigation"
                        } else if !p.permits(raw) {
                            "HTTPS required"
                        } else if !p.active(&h) {
                            "Filtering paused"
                        } else {
                            p.rules.decision(&h, u.path())
                        };
                        self.emit(json!(["inspection", result, h]))?;
                    }
                    "wallpaper" => {
                        ensure!(
                            a[1].as_str().is_some_and(
                                |s| s.starts_with("data:image/") && s.len() < 7_000_000
                            ),
                            "Invalid image"
                        );
                        settings::save(&self.root.join("wallpaper.json"), &a[1])?;
                    }
                    "save" => {
                        let state = a[1].take();
                        let changed = (state["prefs"] != self.policy.borrow().prefs)
                            .then(|| state["prefs"].clone());
                        if let Some(w) = &self.writer {
                            w.submit(state)?;
                        };
                        if let Some(prefs) = changed {
                            self.configure(prefs)?;
                        }
                    }
                    #[cfg(target_os = "windows")]
                    "cancelTransfer" => downloads::cancel(id)?,
                    "configure" => self.configure(a[1].take())?,
                    "prepare" => {
                        // One empty native view at most. No query, URL or speculative request.
                        if id > 0 && self.views.is_empty() && self.active == 0 && !self.private {
                            self.page(id, "about:blank", false)?;
                        }
                    }
                    "open" => {
                        let mut parsed = url::Url::parse(a[2].as_str().context("Missing URL")?)?;
                        ensure!(settings::is_web_url(&parsed) && id > 0, "Invalid URL");
                        if !self.policy.borrow().transport_allowed(&parsed) {
                            parsed.set_scheme("https").map_err(|_| {
                                anyhow::anyhow!("Cannot use HTTPS for this address")
                            })?;
                        }
                        let u = parsed.as_str();
                        let h = parsed.host_str().unwrap_or("").trim_end_matches('.');
                        let (restricted, filtered) = {
                            let p = self.policy.borrow();
                            (
                                p.restricted(h),
                                p.active(h) && p.rules.blocks(h, parsed.path()),
                            )
                        };
                        if restricted || filtered {
                            // A rejected navigation must never relabel the old WebView
                            // with the requested destination.
                            let prior = self
                                .views
                                .get(&id)
                                .and_then(|v| v.url().ok())
                                .filter(|s| web(s))
                                .unwrap_or_default();
                            self.emit(json!(["refused", id, prior, a[2]]))?;
                            if restricted {
                                self.emit(json!([
                                    "notice",
                                    "Navigation blocked by your site list."
                                ]))?;
                            } else {
                                self.emit(json!(["blocked", id, 1, h]))?;
                                self.emit(json!([
                                    "notice",
                                    "Navigation blocked by a filter rule."
                                ]))?;
                            }
                            return Ok(());
                        }
                        if let Some(v) = self.views.get(&id) {
                            #[cfg(not(target_os = "windows"))]
                            if webkit_filter::pending() {
                                self.waiting.insert(id, u.to_owned());
                                return Ok(());
                            }
                            #[cfg(not(target_os = "windows"))]
                            self.waiting.remove(&id);
                            v.load_url(u)?
                        } else {
                            self.page(id, u, a[3] == true)?;
                        }
                    }
                    "show" => {
                        let peer = a[4]
                            .as_u64()
                            .filter(|n| id != 0 && *n != id && self.views.contains_key(n))
                            .unwrap_or(0);
                        let old = [self.active, self.peer];
                        let next = [id, peer];
                        let before = (self.left, self.top, self.right, self.ratio);
                        for previous in old {
                            if previous != 0 && !next.contains(&previous) {
                                if let Some(v) = self.views.get(&previous) {
                                    let _ = v.set_visible(false);
                                }
                            }
                        }
                        self.active = id;
                        self.peer = peer;
                        self.right = a[5].as_bool().unwrap_or(false);
                        self.ratio = a[6].as_u64().unwrap_or(50).clamp(30, 70) as u32;
                        #[cfg(target_os = "windows")]
                        if old != next {
                            self.memory(Some((old, next)));
                        }
                        self.left = a[2].as_u64().unwrap_or(0) as u32;
                        if old != next {
                            if old[1] != 0 || self.flyout.open() {
                                for old_id in old {
                                    if peer == 0 || !next.contains(&old_id) {
                                        self.watch_clicks(old_id, false);
                                    }
                                }
                            }
                            if peer != 0 {
                                for new_id in next {
                                    self.watch_clicks(new_id, true);
                                }
                            }
                            self.flyout.clear();
                        }
                        self.top = a[3].as_u64().unwrap_or(0) as u32;
                        if old != next || before != (self.left, self.top, self.right, self.ratio) {
                            self.layout_pages()?;
                        }
                        if let Some(v) = self.views.get(&id).filter(|_| id != 0 && a[8] != true) {
                            v.focus()?
                        } else {
                            self.shell.focus()?
                        }
                    }
                    "drop" => {
                        #[cfg(not(target_os = "windows"))]
                        self.waiting.remove(&id);
                        if self.peer == id {
                            self.flyout.clear();
                            self.peer = 0;
                        }
                        if self.active == id {
                            self.flyout.clear();
                            self.active = 0;
                            self.shell.focus()?;
                        }
                        if let Some(view) = self.views.remove(&id) {
                            let _ = view.set_visible(false);
                            drop(view);
                        }
                    }
                    "focus" => self.shell.focus()?,
                    "back" | "forward" | "reload" => {
                        if let Some(v) = self.views.get(&id) {
                            match a[0].as_str() {
                                Some("back") => v.evaluate_script("history.back()")?,
                                Some("forward") => v.evaluate_script("history.forward()")?,
                                _ => v.reload()?,
                            }
                        }
                    }
                    "clear" if !self.private => {
                        self.flyout.clear();
                        self.autocomplete.cancel();
                        files::clear();
                        self.views.clear();
                        #[cfg(not(target_os = "windows"))]
                        self.waiting.clear();
                        let v = self.frame.build(
                            self.session
                                .store(WebViewBuilder::new_with_web_context(&mut self.ctx))
                                .with_incognito(self.private)
                                .with_visible(false)
                                .with_html(" "),
                        )?;
                        v.clear_all_browsing_data()?;
                        self.views.insert(0, v);
                        self.emit(json!(["cleared"]))?;
                    }
                    "min" => self.frame.window.set_minimized(true),
                    "max" => self
                        .frame
                        .window
                        .set_maximized(!self.frame.window.is_maximized()),
                    "drag" => self.frame.window.drag_window()?,
                    "export" => {
                        let path = settings::downloads(&self.policy.borrow().prefs)?.join(format!(
                            "Lantern-{}.json",
                            chrono::Local::now().timestamp_millis()
                        ));
                        settings::save(&path, &a[1])?;
                        self.emit(json!(["notice", format!("Saved {}", path.display())]))?;
                    }
                    _ => (),
                }
            }
        }
        Ok(())
    }
}
fn main() -> Result<()> {
    let result = run();
    #[cfg(target_os = "windows")]
    if let Err(error) = &result {
        // Release builds have no console. Report the failing stage instead
        // of silently exiting or assuming every failure is a missing runtime.
        use windows::{
            core::{w, HSTRING},
            Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK},
        };
        let details = HSTRING::from(format!(
            "Lantern {} could not start.\n\n{error:#}",
            env!("CARGO_PKG_VERSION")
        ));
        unsafe {
            let _ = MessageBoxW(None, &details, w!("Lantern startup"), MB_OK | MB_ICONERROR);
        }
    }
    result
}

fn run() -> Result<()> {
    #[cfg(target_os = "linux")]
    gtk::init().context(
        "Lantern needs a working GTK display. Launch it in a graphical desktop session.",
    )?;
    let el = tao::event_loop::EventLoopBuilder::<Msg>::with_user_event().build();
    let frame = Frame::new(&el).context("Could not create the browser window")?;
    let private = std::env::args_os().skip(1).any(|s| s == "--private");
    let session = std::sync::Arc::new(profiles::Session::start(private)?);
    let scratch = if private {
        Some(
            tempfile::Builder::new()
                .prefix("Lantern-Private-")
                .tempdir()?,
        )
    } else {
        None
    };
    let root = match &scratch {
        Some(temp) => temp.path().to_owned(),
        None => session.root.clone(),
    };
    if private {
        frame.window.set_title("Lantern — Incognito");
    }
    if !private {
        if let Some(app) = &session.app {
            frame.window.set_title(&format!(
                "{} — {}",
                app["name"].as_str().unwrap_or("Lantern"),
                session.name
            ));
        } else {
            frame
                .window
                .set_title(&format!("Lantern — {}", session.name));
        }
    }
    let startup_proxy = el.create_proxy();
    let profile = if private {
        session.root.clone()
    } else {
        root.clone()
    };
    std::thread::Builder::new()
        .name("startup".into())
        .spawn(move || {
            let result = startup::load(&profile, private);
            let _ = startup_proxy.send_event(Msg::Startup(Box::new(result)));
        })?;
    let sender = el.create_proxy();
    let mut random = [0_u8; 24];
    getrandom::getrandom(&mut random)
        .map_err(|_| anyhow::anyhow!("Secure random source unavailable"))?;
    let nonce = base64::engine::general_purpose::STANDARD.encode(random);
    let html =
        include_str!(concat!(env!("OUT_DIR"), "/shell.html")).replace("__LANTERN_NONCE__", &nonce);
    // Give the child a real initial viewport, even before the first resize.
    let size = frame.window.inner_size();
    let builder = WebViewBuilder::new()
        .with_incognito(private)
        .with_bounds(wry::Rect {
            position: wry::dpi::PhysicalPosition::new(0, 0).into(),
            size: wry::dpi::PhysicalSize::new(size.width.max(1), size.height.max(1)).into(),
        })
        .with_background_color((38, 41, 46, 255))
        .with_transparent(cfg!(target_os = "macos"))
        .with_on_page_load_handler(|stage, _| {
            eprintln!(
                "[Lantern] shell {}",
                if matches!(stage, PageLoadEvent::Finished) {
                    "load finished"
                } else {
                    "load started"
                }
            );
        })
        .with_new_window_req_handler(|_, _| NewWindowResponse::Deny)
        .with_ipc_handler(move |r| {
            #[cfg(target_os = "windows")]
            if r.uri().scheme_str() != Some("https")
                || r.uri().authority().map(|a| a.as_str()) != Some("lantern.localhost")
                || r.uri().path() != "/"
            {
                return;
            }
            if r.body().len() <= 8_000_000 {
                let _ = sender.send_event(Msg::Chrome(r.body().clone()));
            }
        });

    #[cfg(target_os = "windows")]
    let builder = {
        use wry::WebViewBuilderExtWindows;
        // Wry maps lantern://localhost/ to https://lantern.localhost/ on
        // WebView2. Serve only the embedded shell, with no external server.
        // Wry initializes COM when it creates the WebView2 environment.
        // Query the version only after that, never as a prerequisite to installation.
        builder
            .with_browser_accelerator_keys(false)
            .with_https_scheme(true)
            .with_custom_protocol("lantern".into(), move |_, req| {
                let mut response =
                    wry::http::Response::new(std::borrow::Cow::Owned(Vec::<u8>::new()));
                if req.method() == wry::http::Method::GET
                    && req.uri().to_string() == "lantern://localhost/"
                {
                    eprintln!("[Lantern] serving embedded interface");
                    response.headers_mut().insert(
                        wry::http::header::CONTENT_TYPE,
                        wry::http::HeaderValue::from_static("text/html; charset=utf-8"),
                    );
                    response.headers_mut().insert(
                        wry::http::header::CACHE_CONTROL,
                        wry::http::HeaderValue::from_static("no-store"),
                    );
                    *response.body_mut() = std::borrow::Cow::Owned(html.as_bytes().to_vec());
                } else {
                    *response.status_mut() = wry::http::StatusCode::NOT_FOUND;
                }
                response
            })
            .with_navigation_handler(|s| {
                matches!(
                    s.as_str(),
                    "https://lantern.localhost/" | "lantern://localhost/" | "about:blank"
                )
            })
            .with_url("lantern://localhost/")
    };
    #[cfg(not(target_os = "windows"))]
    let builder = builder
        .with_html(html)
        .with_navigation_handler(|s| s == "about:blank");
    #[cfg(target_os = "windows")]
    let shell = frame.build(builder).map_err(|error| {
        let diagnostic = match wry::webview_version() {
            Ok(version) if !version.is_empty() => format!("WebView2 {version} was detected, but the browser view could not be created."),
            other => format!("The browser view could not be created. WebView2 version check returned {other:?}.\nCheck the Evergreen Runtime at https://developer.microsoft.com/microsoft-edge/webview2/"),
        };
        anyhow::anyhow!("{diagnostic}\n\n{error}")
    })?;
    #[cfg(not(target_os = "windows"))]
    let shell = frame.build(builder)?;
    shell.set_visible(true)?;
    let errors = el.create_proxy();
    let writer = if private || session.app.is_some() {
        None
    } else {
        Some(settings::ProfileWriter::new(
            root.join("state.json"),
            move || {
                let _ = errors.send_event(Msg::Notice(
                    "Could not save your profile. Check free disk space and folder permissions.",
                ));
            },
        )?)
    };
    let mut app = App {
        session,
        shell_ready: false,
        prepared: None,
        initial_options: None,
        private,
        scratch,
        last_private: None,
        blocked: BlockBatch::default(),
        writer,
        #[cfg(not(target_os = "windows"))]
        waiting: HashMap::new(),
        views: HashMap::new(),
        shell,
        frame,
        ctx: WebContext::new(Some(root.join("profile"))),
        proxy: el.create_proxy(),
        policy: Default::default(),
        root,
        presented: cfg!(target_os = "linux"),
        active: 0,
        peer: 0,
        right: false,
        ratio: 50,
        updater: Default::default(),
        autocomplete: Default::default(),
        web_search: Default::default(),
        flyout: Default::default(),
        left: 0,
        top: 88,
        revision: 0,
        update_source: None,
        cache: String::new(),
    };
    app.layout()?;
    #[cfg(target_os = "windows")]
    let mut maximized = false;
    let startup_deadline = std::time::Instant::now() + std::time::Duration::from_secs(4);
    el.run(move |e, _, flow| {
        *flow = ControlFlow::Wait;
        #[cfg(target_os = "windows")]
        {
            let (due, rows) = downloads::poll();
            if let Some(at) = due {
                *flow = ControlFlow::WaitUntil(at);
            }
            if !rows.is_empty() {
                let _ = app.emit(json!(["transfers", rows]));
            }
        }
        if !app.presented {
            if std::time::Instant::now() >= startup_deadline {
                app.present();
            } else {
                *flow = ControlFlow::WaitUntil(startup_deadline);
            }
        }
        let result = match e {
            Event::WindowEvent {
                event: WindowEvent::Focused(true),
                ..
            } => {
                // Do not tear down or hide webviews on app deactivation.
                app.frame.window.request_redraw();
                Ok(())
            }
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                app.finish();
                *flow = ControlFlow::Exit;
                return;
            }
            Event::WindowEvent {
                event: WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. },
                ..
            } => {
                #[cfg(target_os = "windows")]
                if !app.frame.window.is_minimized() && maximized != app.frame.window.is_maximized()
                {
                    maximized = !maximized;
                    let _ = app.emit(json!(["maximized", maximized]));
                }
                app.layout()
            }
            Event::UserEvent(Msg::Chrome(ref s)) if s == r#"["quit"]"# => {
                app.finish();
                *flow = ControlFlow::Exit;
                return;
            }
            Event::MainEventsCleared => app.flush_blocks(),
            Event::UserEvent(m) => {
                if app.blocked.0.len() >= 128 || matches!(m, Msg::Chrome(_)) {
                    let _ = app.flush_blocks();
                }
                app.handle(m)
            }
            _ => return,
        };
        if let Err(e) = result {
            eprintln!("{e:#}");
            let _ = app.emit(json!(["notice", e.to_string()]));
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn shield_totals_stay_separate() {
        let mut batch = BlockBatch::default();
        for _ in 0..100 {
            batch.record(1, "ads.test".into());
        }
        batch.record(2, "ads.test".into());
        let rows = batch.take();
        assert_eq!(rows.as_array().unwrap().len(), 2);
        assert!(rows
            .as_array()
            .unwrap()
            .contains(&json!([1, 100, "ads.test"])));
        assert_eq!(batch.take(), json!([]));
    }
    #[test]
    fn user_site_rules_are_label_anchored() {
        let p = Policy {
            prefs: json!({"siteDeny":"Example.org  news.test"}),
            rules: Rules::default(),
        };
        assert!(p.restricted("www.example.org"));
        assert!(!p.restricted("badexample.org"));
        assert!(!p.restricted("example.org.test"));
    }
    #[test]
    fn early_rules_follow_shield_and_do_not_disclose_other_hosts() {
        let mut p = Policy::default();
        assert_eq!(p.early_player_sites(), "");
        p.prefs = json!({"block":true,"allow":"www.youtube.com private.example"});
        let sites = p.early_player_sites();
        assert!(!sites.contains("private.example"));
        assert!(!sites.contains("www.youtube.com"));
        assert!(sites.contains("m.youtube.com"));
    }
    #[test]
    fn https_navigation() {
        let p = Policy {
            prefs: json!({"httpsOnly":true}),
            rules: Rules::default(),
        };
        assert!(p.permits("https://example.com/"));
        assert!(p.permits("http://localhost:3000/"));
        assert!(!p.permits("http://localhost.example.com"));
        assert!(!p.permits("file:///data"));
    }
    #[test]
    fn private_site_settings_stay_in_rust() {
        let p = Policy {
            prefs: json!({"block":true,"allow":"example.com","on":"secret.example.com","off":"other.test","dark":false}),
            rules: Rules::default(),
        };
        assert!(!p.active("example.com"));
        assert!(p.active("elsewhere.test"));
        let script = p.script("https://secret.example.com/");
        assert!(script.contains(r#""dark":true"#));
        assert!(!script.contains("secret.example.com"));
        assert!(!script.contains("other.test"));
    }
    #[test]
    fn webkit_exceptions_follow_block_rules() {
        let rules = Rules::parse("@@||allowed.example.org^", true);
        let v: V = serde_json::from_str(&rules.webkit("WWW.Example.org")).unwrap();
        let list = v.as_array().unwrap();
        assert_eq!(list[0]["action"]["type"], "block");
        assert_eq!(
            list.last().unwrap()["trigger"]["if-domain"][0],
            "www.example.org"
        );
        assert_eq!(
            list.last().unwrap()["action"]["type"],
            "ignore-previous-rules"
        )
    }
}

#[test]
fn queued_browser_events_stay_small() {
    let bytes = std::mem::size_of::<Msg>();
    assert!(bytes <= 64, "Browser event occupies {bytes} bytes");
}

// Keep window.open native. Replaying a URL in a tab loses the opener,
// pending POST, window name and the callback channel used by sign-in SDKs.
use super::{settings, Policy};

pub fn allowed(policy: &Policy, target: &str, gesture: bool) -> bool {
    if !gesture || policy.prefs["disableJs"] == true {
        return false;
    }
    // An SDK may synchronously reserve a blank window and navigate it later.
    if target == "about:blank" || target.is_empty() {
        return true;
    }
    let Ok(url) = url::Url::parse(target) else {
        return false;
    };
    if !settings::is_web_url(&url) {
        return false;
    }
    let host = url.host_str().unwrap_or("").trim_end_matches('.');
    (url.scheme() == "https" || matches!(host, "localhost" | "127.0.0.1" | "[::1]"))
        && !policy.restricted(host)
        && !(policy.active(host) && policy.rules.blocks(host, url.path()))
}

#[cfg(not(target_os = "windows"))]
pub fn configure<'a>(
    builder: wry::WebViewBuilder<'a>,
    policy: &std::rc::Rc<std::cell::RefCell<Policy>>,
    proxy: super::Proxy,
    id: u64,
) -> wry::WebViewBuilder<'a> {
    use std::{
        cell::RefCell,
        rc::{Rc, Weak},
    };
    use wry::NewWindowResponse;
    // The WebKit callbacks are synchronous on the UI thread. Keep the
    // window's live policy there rather than sending Rc across threads.
    thread_local! { static OWNER:RefCell<Weak<RefCell<Policy>>>=const{RefCell::new(Weak::new())}; }
    OWNER.with(|slot| slot.replace(Rc::downgrade(policy)));
    builder.with_new_window_req_handler(move |target, features| {
        // WebKit filters non-gesture requests before its create-window delegate.
        let ok = OWNER.with(|slot| {
            slot.borrow()
                .upgrade()
                .is_some_and(|p| p.try_borrow().is_ok_and(|p| allowed(&p, &target, true)))
        });
        if !ok {
            let _ = proxy.send_event(super::Msg::Blocked(id, "Pop-up".into()));
            return NewWindowResponse::Deny;
        }
        #[cfg(target_os = "macos")]
        {
            let _ = features;
            NewWindowResponse::Allow
        }
        #[cfg(target_os = "linux")]
        {
            use gtk::prelude::*;
            use webkit2gtk::WebViewExt;
            let webview = webkit2gtk::WebView::with_related_view(&features.opener.webview);
            let window = gtk::Window::new(gtk::WindowType::Toplevel);
            window.set_title("Lantern");
            window.set_default_size(540, 720);
            window.add(&webview);
            let weak = window.downgrade();
            webview.connect_close(move |_| {
                if let Some(window) = weak.upgrade() {
                    window.close()
                }
            });
            window.show_all();
            NewWindowResponse::Create { webview }
        }
    })
}
#[cfg(target_os = "macos")]
pub fn require_gesture(view: &wry::WebView) {
    use wry::WebViewExtMacOS;
    // The calling webview was just built on the AppKit main thread.
    unsafe {
        view.webview()
            .configuration()
            .preferences()
            .setJavaScriptCanOpenWindowsAutomatically(false);
    }
}
#[cfg(target_os = "linux")]
pub fn require_gesture(view: &wry::WebView) {
    use webkit2gtk::{SettingsExt, WebViewExt};
    use wry::WebViewExtUnix;
    if let Some(settings) = view.webview().settings() {
        settings.set_javascript_can_open_windows_automatically(false)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn gesture_and_destination() {
        let mut p = Policy::default();
        p.prefs = serde_json::json!({"siteDeny":"blocked.example","block":true});
        for target in [
            "",
            "about:blank",
            "https://accounts.google.com/o/oauth2/v2/auth",
            "https://appleid.apple.com/auth/authorize",
            "https://shop.example/login",
            "http://localhost:9000/auth",
        ] {
            assert!(allowed(&p, target, true), "{target}");
            assert!(!allowed(&p, target, false));
        }
        for target in [
            "file:///tmp/test",
            "http://example.org",
            "https://test@accounts.google.com",
            "javascript:void(0)",
            "data:text/html,test",
            "https://sub.blocked.example/login",
            "https://blocked.example./",
            "lantern://localhost",
        ] {
            assert!(!allowed(&p, target, true), "{target}");
        }
    }
}

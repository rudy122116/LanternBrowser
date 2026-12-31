// One compiled list per UI thread, shared by every website view. Discard
// late completions if settings changed during the asynchronous compilation.
use super::{Msg, Proxy};
use std::cell::{Cell, RefCell};
use wry::WebView;
thread_local! {
 static PENDING:Cell<bool>=const{Cell::new(false)};
 static VERSION:Cell<u64>=const{Cell::new(0)};
 static FILTER:RefCell<Option<native::Filter>>=const{RefCell::new(None)};
}
pub fn pending() -> bool {
    PENDING.with(Cell::get)
}
struct Job {
    version: u64,
    proxy: Proxy,
}
impl Job {
    fn finish(&self, f: Option<native::Filter>) {
        if VERSION.with(Cell::get) == self.version {
            PENDING.with(|s| s.set(false));
            if f.is_none() {
                eprintln!("WebKit rejected the content filter");
                let _ = self.proxy.send_event(Msg::Notice(
                    "WebKit rejected the updated rules. Check filter sources.",
                ));
                let _ = self.proxy.send_event(Msg::Refresh);
                return;
            }
            FILTER.with(|s| s.replace(f));
            let _ = self.proxy.send_event(Msg::Refresh);
        }
    }
}
pub fn update(p: &super::Policy, proxy: Proxy, root: &std::path::Path) {
    let version = VERSION.with(|s| {
        s.set(s.get() + 1);
        s.get()
    });
    let active = ["block", "liteFonts", "liteImages"]
        .iter()
        .any(|&k| p.prefs[k] == true);
    PENDING.with(|s| s.set(active));
    if !active {
        let _ = proxy.send_event(Msg::Refresh);
        FILTER.with(|s| s.replace(None));
    }
    if active {
        native::compile(
            p.rules.webkit_policy(&p.prefs),
            Job { version, proxy },
            root,
        );
    }
}
pub fn attach(v: &WebView) {
    FILTER.with(|s| native::attach(v, s.borrow().as_ref()))
}

#[cfg(target_os = "macos")]
mod native {
    use super::*;
    use block2::RcBlock;
    use objc2::{rc::Retained, MainThreadMarker};
    use objc2_foundation::{NSError, NSString};
    use objc2_web_kit::{WKContentRuleList, WKContentRuleListStore};
    use wry::WebViewExtMacOS;
    pub type Filter = Retained<WKContentRuleList>;
    pub fn compile(text: String, job: Job, root: &std::path::Path) {
        // Called from Tao's main thread. WebKit delivers the block there and
        // owns the result until the callback returns, so retain it for other tabs.
        unsafe {
            let Some(mtm) = MainThreadMarker::new() else {
                return job.finish(None);
            };
            let path = root.join("compiled");
            if std::fs::create_dir_all(&path).is_err() {
                return job.finish(None);
            }
            let Some(dir) = path.to_str() else {
                return job.finish(None);
            };
            let url = objc2_foundation::NSURL::fileURLWithPath_isDirectory(
                &NSString::from_str(dir),
                true,
            );
            let Some(store) = WKContentRuleListStore::storeWithURL(Some(&url), mtm) else {
                return job.finish(None);
            };
            let done = RcBlock::new(move |list: *mut WKContentRuleList, _: *mut NSError| {
                job.finish(Retained::retain(list))
            });
            store.compileContentRuleListForIdentifier_encodedContentRuleList_completionHandler(
                Some(&NSString::from_str("org.lantern.network")),
                Some(&NSString::from_str(&text)),
                Some(&done),
            );
        }
    }
    pub fn attach(v: &WebView, f: Option<&Filter>) {
        unsafe {
            let manager = v.webview().configuration().userContentController();
            manager.removeAllContentRuleLists();
            if let Some(list) = f {
                manager.addContentRuleList(list)
            }
        }
    }
}
#[cfg(target_os = "linux")]
mod native {
    use super::*;
    use gtk::{
        gio,
        glib::{self, translate::ToGlibPtr},
    };
    use std::{
        ffi::{c_void, CString},
        ptr,
    };
    use webkit2gtk::{ffi::*, WebViewExt};
    use wry::WebViewExtUnix;
    pub struct Filter(*mut WebKitUserContentFilter);
    impl Drop for Filter {
        fn drop(&mut self) {
            unsafe { webkit_user_content_filter_unref(self.0) }
        }
    }
    // GIO retains the store and source until completion. The callback consumes
    // the single boxed job and takes ownership of the returned filter reference.
    unsafe extern "C" fn done(
        store: *mut glib::gobject_ffi::GObject,
        res: *mut gio::ffi::GAsyncResult,
        data: *mut c_void,
    ) {
        let job = Box::from_raw(data.cast::<Job>());
        let list = webkit_user_content_filter_store_save_finish(store.cast(), res, ptr::null_mut());
        job.finish((!list.is_null()).then(|| Filter(list)));
    }
    pub fn compile(text: String, job: Job, root: &std::path::Path) {
        let path = root.join("compiled");
        if std::fs::create_dir_all(&path).is_err() {
            return job.finish(None);
        }
        let Ok(path) = CString::new(path.as_os_str().as_encoded_bytes()) else {
            return job.finish(None);
        };
        let source = glib::Bytes::from_owned(text.into_bytes());
        unsafe {
            let store = webkit_user_content_filter_store_new(path.as_ptr());
            if store.is_null() {
                return job.finish(None);
            }
            webkit_user_content_filter_store_save(
                store,
                c"lantern".as_ptr(),
                source.to_glib_none().0,
                ptr::null_mut(),
                Some(done),
                Box::into_raw(Box::new(job)).cast(),
            );
            glib::gobject_ffi::g_object_unref(store.cast());
        }
    }
    pub fn attach(v: &WebView, f: Option<&Filter>) {
        if let Some(m) = v.webview().user_content_manager() {
            unsafe {
                webkit_user_content_manager_remove_all_filters(m.to_glib_none().0);
                if let Some(list) = f {
                    webkit_user_content_manager_add_filter(m.to_glib_none().0, list.0)
                }
            }
        }
    }
}

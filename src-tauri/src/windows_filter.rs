// WebView2 invokes this handler on the WebView's owning STA thread.
use super::{host, Msg, Policy, Proxy};
use std::{cell::RefCell, rc::Rc};
use webview2_com::{
    take_pwstr, Microsoft::Web::WebView2::Win32::*, SourceChangedEventHandler,
    WebResourceRequestedEventHandler,
};
use windows::core::{w, Interface, PWSTR};
use wry::{WebView, WebViewExtWindows};
pub fn attach(
    view: &WebView,
    policy: Rc<RefCell<Policy>>,
    proxy: Proxy,
    id: u64,
) -> windows::core::Result<()> {
    let core = view.webview();
    let env = view.environment();
    let mut token = 0;
    // All pointers returned by Uri and Source are owned and freed by take_pwstr.
    unsafe {
        // Wry 0.53 defaults to Handled=true without a Rust popup callback.
        // Set the final decision synchronously on the owning STA. Returning
        // Handled=false lets WebView2 supply the original WindowProxy.
        let popup_policy = policy.clone();
        let popup_proxy = proxy.clone();
        core.add_NewWindowRequested(
            &webview2_com::NewWindowRequestedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                args.SetHandled(true)?;
                let mut user = windows::core::BOOL::default();
                args.IsUserInitiated(&mut user)?;
                let mut uri = PWSTR::null();
                args.Uri(&mut uri)?;
                let url = take_pwstr(uri);
                if popup_policy
                    .try_borrow()
                    .is_ok_and(|p| super::popup::allowed(&p, &url, user.as_bool()))
                {
                    args.SetHandled(false)?;
                } else {
                    let _ = popup_proxy.send_event(Msg::Blocked(id, "Pop-up".into()));
                }
                Ok(())
            })),
            &mut token,
        )?;
        // Respect the engine's normal prompt for every permission not explicitly denied.
        let permissions = policy.clone();
        core.add_PermissionRequested(
            &webview2_com::PermissionRequestedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let mut kind = COREWEBVIEW2_PERMISSION_KIND_UNKNOWN_PERMISSION;
                args.PermissionKind(&mut kind)?;
                let key = match kind {
                    COREWEBVIEW2_PERMISSION_KIND_CAMERA => "denyCamera",
                    COREWEBVIEW2_PERMISSION_KIND_MICROPHONE => "denyMic",
                    COREWEBVIEW2_PERMISSION_KIND_GEOLOCATION => "denyLocation",
                    COREWEBVIEW2_PERMISSION_KIND_NOTIFICATIONS => "denyNotifications",
                    COREWEBVIEW2_PERMISSION_KIND_CLIPBOARD_READ => "denyClipboard",
                    COREWEBVIEW2_PERMISSION_KIND_LOCAL_FONTS => "denyFonts",
                    COREWEBVIEW2_PERMISSION_KIND_OTHER_SENSORS => "denySensors",
                    COREWEBVIEW2_PERMISSION_KIND_MULTIPLE_AUTOMATIC_DOWNLOADS => "denyMultiple",
                    COREWEBVIEW2_PERMISSION_KIND_WINDOW_MANAGEMENT => "denyWindows",
                    _ => return Ok(()),
                };
                let policy = permissions.borrow();
                let denied = policy.prefs[key] == true
                    || (policy.prefs["devicePrivacy"] == true
                        && matches!(key, "denySensors" | "denyWindows" | "denyFonts"));
                if denied {
                    if let Ok(v3) = args.cast::<ICoreWebView2PermissionRequestedEventArgs3>() {
                        let _ = v3.SetSavesInProfile(false);
                    }
                    args.SetState(COREWEBVIEW2_PERMISSION_STATE_DENY)?;
                }
                Ok(())
            })),
            &mut token,
        )?;
        let changed = proxy.clone();
        core.add_SourceChanged(
            &SourceChangedEventHandler::create(Box::new(move |_, _| {
                let _ = changed.send_event(Msg::Page(id, serde_json::json!(["location"])));
                Ok(())
            })),
            &mut token,
        )?;
        // The legacy filter misses cross-origin frames. Request all sources
        // (including shared and service workers) on recent runtimes.
        let modern = core.cast::<ICoreWebView2_22>().and_then(|api| {
            api.AddWebResourceRequestedFilterWithRequestSourceKinds(
                w!("*"),
                COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
                COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_ALL,
            )
        });
        if modern.is_err() {
            core.AddWebResourceRequestedFilter(w!("*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
            let _ = proxy.send_event(Msg::Notice(
                "Update WebView2 for cross-origin frame and worker filtering.",
            ));
        }
        core.add_WebResourceRequested(
            &WebResourceRequestedEventHandler::create(Box::new(move |source, args| {
                let (Some(source), Some(args)) = (source, args) else {
                    return Ok(());
                };
                let p = policy.borrow();
                let lite = p.prefs["liteFonts"] == true || p.prefs["liteImages"] == true;
                if p.prefs["block"] != true && !lite {
                    return Ok(());
                }
                let mut raw = PWSTR::null();
                args.Request()?.Uri(&mut raw)?;
                let uri = take_pwstr(raw);
                if !uri.starts_with("https://") && !uri.starts_with("http://") {
                    return Ok(());
                }
                let filtered = if p.prefs["block"] == true {
                    p.rules.blocked_target(&uri)
                } else {
                    None
                };
                let skip = if lite {
                    let mut kind = COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL;
                    args.ResourceContext(&mut kind)?;
                    (p.prefs["liteFonts"] == true && kind == COREWEBVIEW2_WEB_RESOURCE_CONTEXT_FONT)
                        || (p.prefs["liteImages"] == true
                            && kind == COREWEBVIEW2_WEB_RESOURCE_CONTEXT_IMAGE)
                } else {
                    false
                };
                if !skip && filtered.is_none() {
                    return Ok(());
                }
                let needs_origin = ["allow", "liteExempt"]
                    .iter()
                    .any(|&key| p.prefs[key].as_str().is_some_and(|s| !s.trim().is_empty()));
                let site = if needs_origin {
                    let mut origin = PWSTR::null();
                    source.Source(&mut origin)?;
                    host(&take_pwstr(origin))
                } else {
                    String::new()
                };
                let hit = filtered.filter(|_| p.active(&site));
                if hit.is_some() || (skip && !super::listed(&p.prefs["liteExempt"], &site)) {
                    let response = env.CreateWebResourceResponse(
                        None,
                        403,
                        w!("Blocked by Lantern"),
                        w!("Cache-Control: no-store"),
                    )?;
                    args.SetResponse(&response)?;
                    if let Some(target) = hit {
                        let _ = proxy.send_event(Msg::Blocked(id, target.into_owned()));
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
    }
    Ok(())
}

// Older runtimes can silently ignore the controller's InPrivate option.
pub fn verify_private(view: &WebView) -> anyhow::Result<()> {
    let mut enabled = windows::core::BOOL::default();
    unsafe {
        view.webview()
            .cast::<ICoreWebView2_13>()?
            .Profile()?
            .IsInPrivateModeEnabled(&mut enabled)?;
    }
    anyhow::ensure!(
        enabled.as_bool(),
        "InPrivate unavailable. Update WebView2 before opening this page."
    );
    Ok(())
}

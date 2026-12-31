use anyhow::Result;
use tao::{
    dpi::LogicalSize,
    event_loop::EventLoop,
    window::{Window, WindowBuilder},
};
use wry::{dpi::LogicalPosition, Rect, WebView, WebViewBuilder};
pub struct Frame {
    pub window: Window,
    #[cfg(target_os = "linux")]
    pub(crate) fixed: gtk::Fixed,
}
impl Frame {
    pub fn new<T: 'static>(el: &EventLoop<T>) -> Result<Self> {
        let icon =
            tao::window::Icon::from_rgba(include_bytes!("../icons/window.rgba").to_vec(), 96, 96)
                .map_err(|e| anyhow::anyhow!("Icon load failed: {e:?}"))?;
        let b = WindowBuilder::new()
            .with_window_icon(Some(icon))
            .with_title("Lantern")
            // Keep the unpainted native surface off the desktop until shell layout.
            .with_visible(cfg!(target_os = "linux"))
            .with_background_color((38, 41, 46, 255))
            .with_inner_size(LogicalSize::new(1180., 790.))
            .with_min_inner_size(LogicalSize::new(820., 560.))
            .with_transparent(cfg!(target_os = "macos"));
        #[cfg(target_os = "macos")]
        let b = {
            use tao::platform::macos::WindowBuilderExtMacOS;
            b.with_title_hidden(true)
                .with_titlebar_transparent(true)
                .with_fullsize_content_view(true)
                .with_traffic_light_inset(tao::dpi::LogicalPosition::new(14., 23.))
        };
        #[cfg(not(target_os = "macos"))]
        let b = b.with_decorations(false);
        let window = b.build(el)?;
        #[cfg(target_os = "macos")]
        {
            desktop_mode(&window, false);
            install_menu();
        }
        #[cfg(target_os = "macos")]
        if let Err(e) = window_vibrancy::apply_vibrancy(
            &window,
            window_vibrancy::NSVisualEffectMaterial::Sidebar,
            None,
            None,
        ) {
            eprintln!("Vibrancy: {e:?}");
        }
        #[cfg(target_os = "linux")]
        let fixed = {
            use gtk::prelude::*;
            use tao::platform::unix::WindowExtUnix;
            let f = gtk::Fixed::new();
            window
                .default_vbox()
                .ok_or_else(|| anyhow::anyhow!("Missing GTK container"))?
                .pack_start(&f, true, true, 0);
            // GtkFixed otherwise restores each child to its natural size after
            // layout changes such as switching tabs or maximizing the window.
            f.connect_size_allocate(|parent, rect| {
                for child in parent.children() {
                    if child.is_visible() && child.widget_name() != "floating-panel" {
                        let x: i32 = parent.child_property(&child, "x");
                        let y: i32 = parent.child_property(&child, "y");
                        child.size_allocate(&gtk::Allocation::new(
                            x,
                            y,
                            child
                                .widget_name()
                                .strip_prefix("left-pane-")
                                .and_then(|v| v.parse::<i32>().ok())
                                .unwrap_or(rect.width() - x)
                                .max(1),
                            (rect.height() - y).max(1),
                        ));
                    }
                }
            });
            f.show();
            f
        };
        Ok(Self {
            window,
            #[cfg(target_os = "linux")]
            fixed,
        })
    }
    pub fn build(&self, b: WebViewBuilder<'_>) -> Result<WebView> {
        #[cfg(target_os = "linux")]
        {
            use wry::WebViewBuilderExtUnix;
            Ok(b.build_gtk(&self.fixed)?)
        }
        #[cfg(not(target_os = "linux"))]
        {
            Ok(b.build_as_child(&self.window)?)
        }
    }
    pub fn place(&self, v: &WebView, x: u32, y: u32) -> Result<()> {
        self.region(v, x, y, None)
    }
    pub fn region(&self, v: &WebView, x: u32, y: u32, width: Option<u32>) -> Result<()> {
        let size = self
            .window
            .inner_size()
            .to_logical::<u32>(self.window.scale_factor());
        let w = width
            .unwrap_or(u32::MAX)
            .min(size.width.saturating_sub(x))
            .max(1);
        let h = size.height.saturating_sub(y).max(1);
        #[cfg(target_os = "linux")]
        {
            use gtk::prelude::*;
            use wry::WebViewExtUnix;
            let view = v.webview();
            view.set_widget_name(
                &width
                    .map(|_| format!("left-pane-{w}"))
                    .unwrap_or_else(|| "lantern-view".into()),
            );
            self.fixed.move_(&view, x as i32, y as i32);
        }
        v.set_bounds(Rect {
            position: LogicalPosition::new(x, y).into(),
            size: wry::dpi::LogicalSize::new(w, h).into(),
        })?;
        Ok(())
    }
}
pub fn acceleration(_v: &WebView, _on: bool) {
    #[cfg(target_os = "linux")]
    {
        use webkit2gtk::{HardwareAccelerationPolicy, SettingsExt, WebViewExt};
        use wry::WebViewExtUnix;
        if let Some(s) = _v.webview().settings() {
            s.set_hardware_acceleration_policy(if _on {
                HardwareAccelerationPolicy::OnDemand
            } else {
                HardwareAccelerationPolicy::Never
            });
        }
    }
}

#[cfg(target_os = "macos")]
pub fn desktop_mode(window: &Window, immersive: bool) {
    use objc2_app_kit::{NSWindow, NSWindowCollectionBehavior as Mode};
    use tao::platform::macos::WindowExtMacOS;
    // Tao owns the NSWindow. The event loop invokes this on the AppKit thread.
    let native = unsafe { &*window.ns_window().cast::<NSWindow>() };
    if !immersive && window.fullscreen().is_some() {
        window.set_fullscreen(None);
    }
    let mut flags = native.collectionBehavior();
    flags.remove(Mode::FullScreenNone | Mode::FullScreenPrimary | Mode::FullScreenAuxiliary);
    flags.insert(if immersive {
        Mode::FullScreenPrimary
    } else {
        Mode::FullScreenNone
    });
    native.setCollectionBehavior(flags);
}

#[cfg(target_os = "macos")]
fn install_menu() {
    use objc2::{sel, MainThreadOnly};
    use objc2_app_kit::{NSApplication, NSMenu};
    use objc2_foundation::{MainThreadMarker, NSString};
    let Some(mtm) = MainThreadMarker::new() else {
        return;
    };
    let app = NSApplication::sharedApplication(mtm);
    let menu = NSMenu::new(mtm);
    let text = NSString::from_str;
    for (name, items) in [
        (
            "Lantern",
            &[
                ("Hide Lantern", sel!(hide:), "h"),
                ("Quit Lantern", sel!(performClose:), "q"),
            ][..],
        ),
        (
            "Edit",
            &[
                ("Undo", sel!(undo:), "z"),
                ("Redo", sel!(redo:), "Z"),
                ("Cut", sel!(cut:), "x"),
                ("Copy", sel!(copy:), "c"),
                ("Paste", sel!(paste:), "v"),
                ("Select All", sel!(selectAll:), "a"),
            ][..],
        ),
        (
            "Window",
            &[
                ("Minimize", sel!(performMiniaturize:), "m"),
                ("Zoom", sel!(zoom:), ""),
                ("Close Window", sel!(performClose:), ""),
            ][..],
        ),
    ] {
        let sub = NSMenu::initWithTitle(NSMenu::alloc(mtm), &text(name));
        // All actions use the standard single-sender AppKit responder signature.
        unsafe {
            let item = menu.addItemWithTitle_action_keyEquivalent(&text(name), None, &text(""));
            item.setSubmenu(Some(&sub));
            for &(label, action, key) in items {
                sub.addItemWithTitle_action_keyEquivalent(&text(label), Some(action), &text(key));
            }
        }
    }
    app.setMainMenu(Some(&menu));
}

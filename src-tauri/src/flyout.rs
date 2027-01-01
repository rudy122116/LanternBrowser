// Websites are sibling native views above the browser UI. Mirror just the
// visible popover above them. This view has no command bridge, only indices
// into the current render and a unique instance number for late callbacks.
use super::{ensure, json, App, Msg, NewWindowResponse, Result, WebView, WebViewBuilder, V};
#[derive(Default)]
pub struct Flyout {
    view: Option<WebView>,
    instance: u64,
    ready: bool,
    retiring: bool,
    panel: V,
}
impl Flyout {
    pub fn clear(&mut self) {
        self.instance = self.instance.wrapping_add(1);
        self.view = None;
        self.ready = false;
        self.retiring = false;
        self.panel = V::Null;
    }
    pub fn hide(&mut self) -> Result<()> {
        if self.ready && self.panel["kind"] == "pop" && !self.retiring {
            if let Some(view) = &self.view {
                self.retiring = true;
                view.evaluate_script("window.retire()")?;
                return Ok(());
            }
        }
        self.clear();
        Ok(())
    }
    pub fn open(&self) -> bool {
        self.view.is_some() && !self.retiring
    }
}
impl App {
    pub fn show_float(&mut self, panel: V) -> Result<()> {
        if self.active == 0 {
            return Ok(());
        }
        ensure!(
            matches!(panel["kind"].as_str(), Some("suggest" | "pop")) && panel["id"].is_u64(),
            "Invalid panel"
        );
        if self.flyout.retiring || self.flyout.panel["kind"] != panel["kind"] {
            self.flyout.clear()
        }
        self.flyout.panel = panel;
        if self.flyout.view.is_none() {
            let proxy = self.proxy.clone();
            let instance = self.flyout.instance;
            let builder = WebViewBuilder::new()
                .with_incognito(self.private)
                .with_transparent(true)
                .with_focused(false)
                .with_visible(false)
                .with_html(include_str!(concat!(env!("OUT_DIR"), "/panel.html")))
                .with_navigation_handler(|s| s == "about:blank")
                .with_new_window_req_handler(|_, _| NewWindowResponse::Deny)
                .with_ipc_handler(move |req| {
                    if req.body().len() < 80 {
                        let _ = proxy.send_event(Msg::Panel(instance, req.body().clone()));
                    }
                });
            #[cfg(target_os = "windows")]
            let builder = {
                use wry::{WebViewBuilderExtWindows, WebViewExtWindows};
                builder
                    .with_environment(self.shell.environment())
                    .with_browser_accelerator_keys(false)
            };
            self.flyout.view = Some(self.frame.build(builder)?);
        }
        self.paint_float()
    }
    fn paint_float(&self) -> Result<()> {
        if !self.flyout.ready {
            return Ok(());
        }
        let Some(view) = &self.flyout.view else {
            return Ok(());
        };
        let panel = &self.flyout.panel;
        let px = |k: &str| panel[k].as_u64().unwrap_or(0).min(65535) as u32;
        let x = px("x");
        // The card can overlap the tab strip above the website.
        let y = px("y");
        let win = &self.frame.window;
        let size = win.inner_size().to_logical::<u32>(win.scale_factor());
        let w = px("w").min(size.width.saturating_sub(x)).max(1);
        let h = px("h").min(size.height.saturating_sub(y)).max(1);
        #[cfg(target_os = "linux")]
        {
            use gtk::prelude::*;
            use wry::WebViewExtUnix;
            let child = view.webview();
            child.set_widget_name("floating-panel");
            self.frame.fixed.move_(&child, x as i32, y as i32);
            child.set_size_request(w as i32, h as i32);
        }
        view.set_bounds(wry::Rect {
            position: wry::dpi::LogicalPosition::new(x, y).into(),
            size: wry::dpi::LogicalSize::new(w, h).into(),
        })?;
        view.evaluate_script(&format!("window.paint({panel})"))?;
        view.set_visible(true)?;
        if panel["search"] == true {
            view.focus()?;
        }
        Ok(())
    }
    pub fn panel_message(&mut self, instance: u64, text: &str) -> Result<()> {
        if instance != self.flyout.instance || self.flyout.view.is_none() {
            return Ok(());
        }
        if text == "ready" && !self.flyout.ready {
            self.flyout.ready = true;
            return self.paint_float();
        }
        if let Ok((id, index)) = serde_json::from_str::<(u64, i32)>(text) {
            if self.flyout.panel["id"] != id {
                return Ok(());
            }
            if self.flyout.retiring {
                if index == -2 {
                    self.flyout.clear()
                }
            } else if index >= -1 {
                self.shell.focus()?;
                self.emit(json!(["panelAction", id, index]))?;
            }
        }
        Ok(())
    }
}

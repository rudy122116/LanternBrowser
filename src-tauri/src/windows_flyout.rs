// Each Wry child has its own WebView2 container HWND. Reveal the real chrome
// beneath the website only inside the flyout, preserving native hit testing.
use super::{ensure, App, Result, WebView, V};
use std::ffi::c_void;
use wry::WebViewExtWindows;
type Handle = *mut c_void;
#[link(name = "user32")]
extern "system" {
    fn GetWindowRect(hwnd: Handle, rect: *mut [i32; 4]) -> i32;
    fn SetWindowRgn(hwnd: Handle, region: Handle, redraw: i32) -> i32;
}
#[link(name = "gdi32")]
extern "system" {
    fn CreateRectRgn(l: i32, t: i32, r: i32, b: i32) -> Handle;
    fn CreateRoundRectRgn(l: i32, t: i32, r: i32, b: i32, w: i32, h: i32) -> Handle;
    fn CombineRgn(dest: Handle, a: Handle, b: Handle, mode: i32) -> i32;
    fn DeleteObject(obj: Handle) -> i32;
}
fn origin(view: &WebView) -> Result<(Handle, i32, i32)> {
    let mut hwnd = Default::default();
    let mut rect = [0; 4];
    unsafe {
        view.controller().ParentWindow(&mut hwnd)?;
        ensure!(
            !hwnd.0.is_null() && GetWindowRect(hwnd.0, &mut rect) != 0,
            "Missing webview bounds"
        );
    }
    Ok((hwnd.0, rect[0], rect[1]))
}
#[derive(Default)]
pub struct Flyout {
    // Cleared before either child is removed or replaced.
    children: Vec<(Handle, [i32; 5])>,
}
impl Flyout {
    pub fn clear(&mut self) {
        for (hwnd, _) in self.children.drain(..) {
            unsafe {
                SetWindowRgn(hwnd, std::ptr::null_mut(), 1);
            }
        }
    }
    pub fn hide(&mut self) -> Result<()> {
        self.clear();
        Ok(())
    }
    pub fn open(&self) -> bool {
        !self.children.is_empty()
    }
    fn clip(&mut self, hwnd: Handle, bounds: [i32; 5]) -> Result<()> {
        if self.children.contains(&(hwnd, bounds)) {
            return Ok(());
        }
        let [x, y, w, h, d] = bounds;
        unsafe {
            // The window itself bounds this region, including during resize.
            let page = CreateRectRgn(0, 0, 1 << 20, 1 << 20);
            let hole = CreateRoundRectRgn(x, y, x + w + 1, y + h + 1, d, d);
            let ok = !page.is_null()
                && !hole.is_null()
                && CombineRgn(page, page, hole, 4) != 0
                && SetWindowRgn(hwnd, page, 1) != 0;
            if !hole.is_null() {
                DeleteObject(hole);
            }
            // Windows owns the new region only after SetWindowRgn succeeds.
            if !ok && !page.is_null() {
                DeleteObject(page);
            }
            ensure!(ok, "Cannot reveal toolbar panel");
        }
        self.children.retain(|(old, _)| *old != hwnd);
        self.children.push((hwnd, bounds));
        Ok(())
    }
}
impl App {
    pub fn show_float(&mut self, panel: V) -> Result<()> {
        if self.active == 0 {
            return Ok(());
        }
        ensure!(
            matches!(panel["kind"].as_str(), Some("suggest" | "pop")),
            "Unknown panel"
        );
        let scale = self.frame.window.scale_factor();
        let px = |key: &str| {
            (panel[key].as_f64().unwrap_or_default().clamp(0., 65535.) * scale).round() as i32
        };
        let (shell, x, y) = origin(&self.shell)?;
        for id in [self.active, self.peer] {
            if id == 0 {
                continue;
            }
            if let Some(view) = self.views.get(&id) {
                let (hwnd, left, top) = origin(view)?;
                ensure!(hwnd != shell, "Invalid website container");
                self.flyout.clip(
                    hwnd,
                    [
                        x + px("x") - left,
                        y + px("y") - top,
                        px("w"),
                        px("h"),
                        2 * px("radius").min(128),
                    ],
                )?;
            }
        }
        Ok(())
    }
}

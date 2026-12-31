use crate::{adblock::Rules, filter_cache, settings};
use anyhow::Result;
use serde_json::Value;
use std::path::Path;
pub struct Prepared {
    pub state: String,
    pub options: Value,
    pub rules: Rules,
    pub data: String,
    pub local: bool,
}
pub fn load(profile: &Path, private: bool) -> Result<Prepared> {
    let state = settings::read(&profile.join("state.json"))?;
    let state = if private {
        settings::private_state(&state)
    } else {
        state
    };
    let p = &state["prefs"];
    let mut data = String::new();
    if !private && p["lists"].as_str().is_some_and(|s| !s.trim().is_empty()) {
        let mut cached = settings::read(&profile.join("filters.json")).unwrap_or_default();
        if cached["urls"] == p["lists"] {
            if let Value::String(text) = cached["data"].take() {
                data = text
            }
        }
    }
    let (rules, _) = filter_cache::index(profile, &data, p, private);
    Ok(Prepared {
        local: !private && profile.join("wallpaper.json").is_file(),
        options: filter_cache::options(p),
        state: serde_json::to_string(&state)?,
        rules,
        data,
    })
}

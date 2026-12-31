//! Offline preparation costs for a synthetic, maximum-history profile.
//! Uses a temporary directory and never touches a real user profile.
//! Run with cargo run --release --example preparation.
#![allow(dead_code)]
#[path = "../src/adblock.rs"]
mod adblock;
#[path = "../src/filter_cache.rs"]
mod filter_cache;
#[path = "../src/settings.rs"]
mod settings;
#[path = "../src/startup.rs"]
mod startup;
// Equivalent to the previous read path for an existing file.
fn read_whole(path: &std::path::Path) -> anyhow::Result<serde_json::Value> {
    Ok(serde_json::from_slice(&std::fs::read(path)?)?)
}
fn main() {
    let d = tempfile::tempdir().unwrap();
    let p = serde_json::json!({"strict":true});
    let h=(0..1000).map(|i|serde_json::json!({"title":format!("Page {i}"),"url":format!("https://example.test/{i}")})).collect::<Vec<_>>();
    let path = d.path().join("state.json");
    let content = serde_json::json!({"prefs":p,"history":h});
    settings::save(&path, &content).unwrap();
    println!("input_bytes = {}", path.metadata().unwrap().len());
    for test in [
        "old_read",
        "new_read",
        "old_prepare",
        "new_cache_miss",
        "new_cache_hit",
    ] {
        let mut us = Vec::new();
        for _ in 0..51 {
            if test == "new_cache_miss" {
                let _ = std::fs::remove_file(d.path().join("filter-index.bin"));
            }
            let t = std::time::Instant::now();
            match test {
                "old_read" | "new_read" => {
                    let v = if test == "old_read" {
                        read_whole(&path)
                    } else {
                        settings::read(&path)
                    }
                    .unwrap();
                    us.push(t.elapsed().as_micros());
                    assert_eq!(v, content);
                }
                "old_prepare" => {
                    let v = read_whole(&path).unwrap();
                    let rules = adblock::Rules::compile("", &v["prefs"]);
                    let text = serde_json::to_string(&v).unwrap();
                    us.push(t.elapsed().as_micros());
                    assert!(rules.blocks("doubleclick.net", "/") && text.contains("Page 999"));
                }
                _ => {
                    let v = startup::load(d.path(), false).unwrap();
                    us.push(t.elapsed().as_micros());
                    assert!(v.rules.blocks("doubleclick.net", "/") && v.state.contains("Page 999"));
                }
            }
        }
        us.sort();
        println!("{} median {} us", test, us[25]);
    }
}

// Versioned, per-platform binary index. A digest detects corrupt bytes, not
// malicious local writers. This file is disposable and never authoritative.
use crate::adblock::Rules;
use anyhow::{ensure, Result};
use bincode::Options;
use ring::digest::{self, Context, SHA256};
use serde_json::Value;
use std::{
    io::{Read, Write},
    path::Path,
};
const MAX: u64 = 32 * 1024 * 1024;
const NAME: &str = "filter-index.bin";
pub fn options(p: &Value) -> Value {
    serde_json::json!([
        p["strict"] == true,
        p["socialBlock"] == true,
        p["hidePromos"] == true,
        p["localRules"].as_str().unwrap_or(""),
        p["lists"].as_str().unwrap_or("")
    ])
}
fn key(data: &str, p: &Value) -> [u8; 32] {
    let mut hash = Context::new(&SHA256);
    for bytes in [
        b"Lantern.filters.v1".as_slice(),
        env!("CARGO_PKG_VERSION").as_bytes(),
        std::env::consts::OS.as_bytes(),
        include_bytes!("starter.txt").as_slice(),
        include_bytes!("adaway.txt").as_slice(),
        include_bytes!("strict.txt").as_slice(),
        options(p).to_string().as_bytes(),
        data.as_bytes(),
    ] {
        hash.update(&(bytes.len() as u64).to_le_bytes());
        hash.update(bytes);
    }
    hash.finish().as_ref().try_into().unwrap()
}
fn codec() -> impl Options {
    bincode::DefaultOptions::new()
        .with_limit(MAX)
        .reject_trailing_bytes()
}
fn load(path: &Path, key: &[u8; 32]) -> Result<Rules> {
    let mut file = std::fs::File::open(path)?;
    let n = file.metadata()?.len();
    ensure!((65..=MAX + 64).contains(&n), "invalid cache length");
    let mut head = [0; 64];
    file.read_exact(&mut head)?;
    ensure!(&head[..32] == key, "stale index");
    let mut payload = vec![0; (n - 64) as usize];
    file.read_exact(&mut payload)?;
    ensure!(
        digest::digest(&SHA256, &payload).as_ref() == &head[32..],
        "damaged index"
    );
    Ok(codec().deserialize(&payload)?)
}
fn store(root: &Path, key: &[u8; 32], rules: &Rules) -> Result<()> {
    let bytes = codec().serialize(rules)?;
    let mut file = tempfile::NamedTempFile::new_in(root)?;
    file.write_all(key)?;
    file.write_all(digest::digest(&SHA256, &bytes).as_ref())?;
    file.write_all(&bytes)?;
    file.persist(root.join(NAME))?;
    Ok(())
}
pub fn index(root: &Path, data: &str, p: &Value, private: bool) -> (Rules, bool) {
    let k = key(data, p);
    if let Ok(rules) = load(&root.join(NAME), &k) {
        return (rules, true);
    }
    let rules = Rules::compile(data, p);
    if !private {
        let _ = store(root, &k, &rules);
    }
    (rules, false)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rebuilds_on_change_or_damage_and_never_writes_private() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let p = serde_json::json!({});
        assert!(!index(root, "", &p, true).1);
        assert!(!root.join(NAME).exists());
        let (base, hit) = index(root, "", &p, false);
        assert!(!hit);
        let (loaded, hit) = index(root, "", &p, false);
        assert!(hit);
        assert_eq!(base.summary(), loaded.summary());
        assert!(loaded.blocks("doubleclick.net", "/"));
        assert!(!index(root, "", &serde_json::json!({"strict":true}), true).1);
        assert!(index(root, "", &p, true).1);
        let (updated, hit) = index(root, "||custom.test^", &p, false);
        assert!(!hit && updated.blocks("custom.test", "/"));
        let (custom, hit) = index(root, "||custom.test^", &p, true);
        assert!(hit && custom.blocks("sub.custom.test", "/"));
        let except = "||custom.test^\n@@||allowed.custom.test^";
        for expected_hit in [false, true] {
            let (compiled, hit) = index(root, except, &p, false);
            assert_eq!(hit, expected_hit);
            assert!(compiled.blocks("custom.test", "/"));
            assert!(!compiled.blocks("allowed.custom.test", "/"));
        }
        let file = root.join(NAME);
        let mut b = std::fs::read(&file).unwrap();
        b[90] ^= 1;
        std::fs::write(&file, b).unwrap();
        assert!(!index(root, except, &p, false).1);
        std::fs::write(file, b"truncated").unwrap();
        assert!(!index(root, "", &p, false).1);
    }
    #[test]
    #[ignore = "Run explicitly to benchmark on this device"]
    fn timings() {
        let d = tempfile::tempdir().unwrap();
        let p = serde_json::json!({"strict":true});
        for warm in [false, true] {
            let mut times = vec![];
            let _ = index(d.path(), "", &p, false);
            for _ in 0..51 {
                let t = std::time::Instant::now();
                let rules = if warm {
                    let (r, h) = index(d.path(), "", &p, false);
                    assert!(h);
                    r
                } else {
                    Rules::compile("", &p)
                };
                times.push(t.elapsed().as_micros());
                assert!(std::hint::black_box(rules).blocks("doubleclick.net", "/"))
            }
            times.sort();
            println!("cache_hit={warm}, median_us={}", times[25])
        }
    }
}

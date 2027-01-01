use anyhow::{ensure, Result};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet, HashSet};
use std::io::Read;
use url::Url;

#[derive(Default, serde::Serialize, serde::Deserialize)]
pub struct Rules {
    // Per-ruleset, bounded and never serialized. A path-dependent host
    // can only reuse a decision for an exact matching path.
    #[serde(skip)]
    recent: std::cell::RefCell<std::collections::HashMap<String, bool>>,
    #[serde(skip)]
    recent_paths: std::cell::RefCell<
        std::collections::HashMap<String, std::collections::HashMap<String, bool>>,
    >,
    deny: HashSet<String>,
    // Only the small, high-frequency subset is mirrored in each WebKit JS context.
    #[cfg(not(target_os = "windows"))]
    bridge: Vec<String>,
    #[cfg(not(target_os = "windows"))]
    bridge_paths: BTreeMap<String, BTreeSet<String>>,
    except: HashSet<String>,
    paths: BTreeMap<String, BTreeSet<String>>,
    scoped: BTreeMap<String, BTreeSet<String>>,
    unhide: BTreeMap<String, BTreeSet<String>>,
    ignored: usize,
    selector_count: usize,
    path_count: usize,
}
pub fn host(s: &str) -> String {
    Url::parse(s)
        .ok()
        .and_then(|u| {
            u.host_str()
                .map(|h| h.trim_end_matches('.').to_ascii_lowercase())
        })
        .unwrap_or_default()
}
fn suffixes(h: &str) -> impl Iterator<Item = &str> {
    std::iter::successors(Some(h), |name| name.split_once('.').map(|(_, tail)| tail))
}
pub fn domain(h: &str) -> bool {
    h.len() <= 253
        && h.contains('.')
        && h.split('.').all(|part| {
            !part.is_empty()
                && part.len() <= 63
                && !part.starts_with('-')
                && !part.ends_with('-')
                && part.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
        })
}
impl Rules {
    #[cfg(test)]
    pub fn parse(text: &str, strict: bool) -> Self {
        Self::compile(text, &json!({"strict":strict}))
    }
    pub fn compile(text: &str, p: &Value) -> Self {
        let mut r = Self::default();
        let sources = [
            include_str!("adaway.txt"),
            include_str!("starter.txt"),
            if p["strict"] == true {
                include_str!("strict.txt")
            } else {
                ""
            },
            if p["socialBlock"] == true {
                "||platform.twitter.com^\n||platform.linkedin.com^\n||www.facebook.com/plugins/\n||assets.pinterest.com/js/pinit"
            } else {
                ""
            },
            if p["hidePromos"] == true {
                "##.newsletter-popup\n##.newsletter-modal\n##.app-install-banner\n##.subscribe-popup\n##.push-notification-prompt"
            } else {
                ""
            },
            p["localRules"].as_str().unwrap_or(""),
            text,
        ];
        for (index, source) in sources.into_iter().enumerate() {
            #[cfg(target_os = "windows")]
            let _ = index;
            #[cfg(not(target_os = "windows"))]
            if index == 1 {
                r.bridge.reserve(320);
            }
            // Only bundled prefixes belong in untrusted page contexts.
            // User lists remain in the native content filter.
            #[cfg(not(target_os = "windows"))]
            if index == 5 {
                r.bridge_paths.clone_from(&r.paths);
            }
            for line in source.lines().map(str::trim) {
                if line.is_empty() || line.starts_with(['!', '[']) || line.starts_with("# ") {
                    continue;
                }
                #[cfg(not(target_os = "windows"))]
                if (1..=3).contains(&index) {
                    if let Some(h) = line
                        .strip_prefix("||")
                        .and_then(|s| s.strip_suffix('^'))
                        .filter(|h| domain(h))
                    {
                        r.bridge.push(h.to_owned());
                    }
                }
                if !r.add(line) {
                    r.ignored += 1;
                }
            }
        }
        // An exception may name a private host. If it overlaps a bundled
        // rule, leave that entire branch to native WebKit instead of
        // exposing exception hostnames to page JavaScript.
        #[cfg(not(target_os = "windows"))]
        if !r.except.is_empty() {
            let ancestors: HashSet<_> = r.except.iter().flat_map(|h| suffixes(h)).collect();
            let mirror =
                |h: &str| !ancestors.contains(h) && !suffixes(h).any(|s| r.except.contains(s));
            r.bridge.retain(|h| mirror(h));
            r.bridge_paths.retain(|h, _| mirror(h));
        }
        r
    }
    fn add(&mut self, line: &str) -> bool {
        if line.len() > 1024 {
            return false;
        }
        if let Some((sites, sel)) = line.split_once("#@#").or_else(|| line.split_once("##")) {
            if self.selector_count >= 12000
                || sel.is_empty()
                || sel.len() > 256
                || sel.contains(['{', '}', '@', '\\', ';', '(', '<', '>', '\0'])
                || sel.contains("/*")
                || !(sel.starts_with(['.', '#', '['])
                    || sel.contains(['.', '#', '['])
                    || sel.contains('-'))
            {
                return false;
            }
            if !sites.is_empty() && (!sites.split(',').all(domain) || sites.split(',').count() > 8)
            {
                return false;
            }
            let target = if line.contains("#@#") {
                &mut self.unhide
            } else {
                &mut self.scoped
            };
            self.selector_count += 1;
            for h in sites.split(',') {
                target
                    .entry(h.to_ascii_lowercase())
                    .or_default()
                    .insert(sel.into());
            }
            return true;
        }
        if let Some(rule) = line.strip_prefix("||") {
            if let Some((h, path)) = rule.split_once('/') {
                if self.path_count < 20000
                    && domain(h)
                    && !path.is_empty()
                    && path.len() < 180
                    && path
                        .bytes()
                        .all(|b| b.is_ascii_alphanumeric() || b"/-_.@".contains(&b))
                {
                    self.path_count += 1;
                    self.paths
                        .entry(h.to_ascii_lowercase())
                        .or_default()
                        .insert(format!("/{path}"));
                    return true;
                }
                return false;
            }
        }
        let (target, h) =
            if let Some(h) = line.strip_prefix("@@||").and_then(|s| s.strip_suffix('^')) {
                (&mut self.except, h)
            } else if let Some(h) = line.strip_prefix("||").and_then(|s| s.strip_suffix('^')) {
                (&mut self.deny, h)
            } else {
                let mut words = line.split('#').next().unwrap_or("").split_whitespace();
                let h = match words.next() {
                    Some("0.0.0.0" | "127.0.0.1" | "::" | "::1") => words.next().unwrap_or(""),
                    Some(name) => name,
                    None => return false,
                };
                if words.next().is_some() {
                    return false;
                }
                (&mut self.deny, h)
            };
        if target.len() >= 160000 || !domain(h) || h.parse::<std::net::IpAddr>().is_ok() {
            return false;
        }
        target.insert(h.to_ascii_lowercase());
        true
    }
    pub fn summary(&self) -> Value {
        json!({"hosts":self.deny.len(),"exceptions":self.except.len(),"paths":self.paths.values().map(BTreeSet::len).sum::<usize>(),"selectors":self.scoped.values().map(BTreeSet::len).sum::<usize>(),"ignored":self.ignored})
    }
    pub fn for_page(&self, h: &str, cosmetic: bool) -> Value {
        let mut css = BTreeSet::new();
        if cosmetic {
            for suffix in suffixes(h).chain([""]) {
                if let Some(items) = self.scoped.get(suffix) {
                    css.extend(items.iter());
                }
            }
            for suffix in suffixes(h).chain([""]) {
                if let Some(items) = self.unhide.get(suffix) {
                    for item in items {
                        css.remove(item);
                    }
                }
            }
        }
        // WebView2 handles network events natively. Never ship this index to Windows pages.
        #[cfg(target_os = "windows")]
        {
            json!({"css":css})
        }
        #[cfg(not(target_os = "windows"))]
        {
            json!({"css":css,"deny":self.bridge,"paths":self.bridge_paths})
        }
    }
    pub fn decision(&self, h: &str, path: &str) -> &'static str {
        let mut result = "No match";
        for suffix in suffixes(h.trim_end_matches('.')) {
            if self.except.contains(suffix) {
                return "Exception";
            }
            if self.deny.contains(suffix) {
                result = "Domain block";
            } else if self.paths.get(suffix).is_some_and(|paths| {
                if paths.len() < 32 {
                    paths.iter().any(|prefix| path.starts_with(prefix))
                } else {
                    // Only look up possible ASCII path prefixes. A long request
                    // cannot force a scan of all paths on a shared host.
                    (2..=path.len().min(180))
                        .any(|n| path.get(..n).is_some_and(|s| paths.contains(s)))
                }
            }) {
                result = "Path block";
            }
        }
        result
    }
    pub fn blocks(&self, h: &str, path: &str) -> bool {
        if let Some(&hit) = self.recent.borrow().get(h) {
            return hit;
        }
        if let Some(&hit) = self
            .recent_paths
            .borrow()
            .get(h)
            .and_then(|entries| entries.get(path))
        {
            return hit;
        }
        let blocked = matches!(self.decision(h, path), "Domain block" | "Path block");
        if h.len() <= 253
            && (self.paths.is_empty()
                || !suffixes(h.trim_end_matches('.')).any(|part| self.paths.contains_key(part)))
        {
            let mut recent = self.recent.borrow_mut();
            if recent.len() >= 256 {
                recent.clear()
            }
            recent.insert(h.to_owned(), blocked);
        } else if h.len() <= 253 && path.len() <= 180 {
            // At most eight path-sensitive hosts and 32 paths each. Never
            // retain query strings, and discard everything on rule changes.
            let mut hosts = self.recent_paths.borrow_mut();
            if hosts.len() >= 8 && !hosts.contains_key(h) {
                hosts.clear();
            }
            let paths = hosts.entry(h.to_owned()).or_default();
            if paths.len() >= 32 {
                paths.clear();
            }
            paths.insert(path.to_owned(), blocked);
        }
        blocked
    }
    // WebView2 supplies canonical URIs. Borrow the common ASCII host and literal
    // path without allocating another URL. Defer unusual authorities, ports and
    // normalization to the URL parser.
    #[cfg(any(target_os = "windows", test))]
    pub fn blocked_target<'a>(&self, uri: &'a str) -> Option<std::borrow::Cow<'a, str>> {
        let rest = uri
            .strip_prefix("https://")
            .or_else(|| uri.strip_prefix("http://"))?;
        if let Some((host, tail)) = rest.split_once('/') {
            if host.len() <= 253
                && host.bytes().all(|b| {
                    b.is_ascii_lowercase() || b.is_ascii_digit() || matches!(b, b'.' | b'-')
                })
            {
                let h = host.trim_end_matches('.');
                if let Some(&hit) = self.recent.borrow().get(h) {
                    return hit.then_some(h.into());
                }
                if self.paths.is_empty() {
                    return self.blocks(h, "/").then_some(h.into());
                }
                let path = &rest[host.len()..];
                let path = path.split(['?', '#']).next().unwrap_or("/");
                if !path.contains("/.") && !tail.contains('\\') {
                    return self.blocks(h, path).then_some(h.into());
                }
            }
        }
        let parsed = Url::parse(uri).ok()?;
        let h = parsed.host_str()?.trim_end_matches('.');
        self.blocks(h, parsed.path()).then(|| h.to_owned().into())
    }
    #[cfg(test)]
    pub fn webkit(&self, allow: &str) -> String {
        self.webkit_policy(&json!({"block":true,"allow":allow}))
    }
    #[cfg(any(target_os = "macos", target_os = "linux", test))]
    pub fn webkit_policy(&self, p: &Value) -> String {
        // Stream directly to the final UTF-8 buffer instead of holding a
        // nested serde_json::Value graph for every rule at the same time.
        let mut bytes = Vec::with_capacity(if p["block"] == true {
            self.deny.len().min(40000) * 110 + 256
        } else {
            256
        });
        bytes.push(b'[');
        let mut push = |v: Value| {
            if bytes.len() > 1 {
                bytes.push(b',');
            }
            serde_json::to_writer(&mut bytes, &v).expect("serializing a JSON value into memory");
        };
        let mut path_count = 0;
        let allow = p["allow"].as_str().unwrap_or("");
        if p["block"] == true {
            for (h, paths) in &self.paths {
                for path in paths {
                    if path_count >= 5000 {
                        break;
                    }
                    path_count += 1;
                    let re = format!(
                        r"^https?://([^/]+\.)?{}(:[0-9]+)?{}",
                        h.replace('.', r"\."),
                        path.replace('.', r"\.")
                    );
                    push(
                        json!({"trigger":{"url-filter":re,"url-filter-is-case-sensitive":true},"action":{"type":"block"}}),
                    );
                }
            }
            for (set, action) in [
                (&self.deny, "block"),
                (&self.except, "ignore-previous-rules"),
            ] {
                let mut names: Vec<_> = set.iter().collect();
                names.sort_unstable();
                for h in names.into_iter().take(40000) {
                    let re = format!(r"^https?://([^/]+\.)?{}[:/]", h.replace('.', r"\."));
                    push(json!({"trigger":{"url-filter":re},"action":{"type":action}}));
                }
            }
            let sites: Vec<_> = allow
                .split_whitespace()
                .map(str::to_ascii_lowercase)
                .filter(|s| domain(s) || s == "localhost")
                .collect();
            if !sites.is_empty() {
                push(
                    json!({"trigger":{"url-filter":".*","if-domain":sites},"action":{"type":"ignore-previous-rules"}}),
                );
            }
        }
        // Keep bandwidth settings independent of advertising exceptions.
        let mut types = Vec::new();
        if p["liteFonts"] == true {
            types.push("font");
        }
        if p["liteImages"] == true {
            types.push("image");
        }
        if !types.is_empty() {
            let mut trigger = json!({"url-filter":"^https?://","resource-type":types});
            let excluded: Vec<_> = p["liteExempt"]
                .as_str()
                .unwrap_or("")
                .split_whitespace()
                .map(str::to_ascii_lowercase)
                .filter(|s| domain(s) || s == "localhost")
                .collect();
            if !excluded.is_empty() {
                trigger["unless-domain"] = json!(excluded);
            }
            push(json!({"trigger":trigger,"action":{"type":"block"}}));
        }
        bytes.push(b']');
        String::from_utf8(bytes).expect("JSON output is valid UTF-8")
    }
}
pub fn download(urls: Vec<String>) -> Result<String> {
    ensure!(urls.len() <= 12, "Maximum 12 filter sources");
    let mut data = String::new();
    let agent = ureq::AgentBuilder::new()
        .redirects(0)
        .timeout(std::time::Duration::from_secs(30))
        .build();
    for url in urls {
        let u = Url::parse(&url)?;
        ensure!(
            u.scheme() == "https" && u.username().is_empty() && u.password().is_none(),
            "Filter lists require HTTPS without credentials"
        );
        let response = agent.get(u.as_str()).call()?;
        ensure!(
            response.status() == 200,
            "Filter list server did not return a complete response"
        );
        ensure!(
            !response
                .header("Content-Type")
                .unwrap_or("")
                .to_ascii_lowercase()
                .starts_with("text/html"),
            "Expected a filter list, received HTML"
        );
        let start = data.len();
        let mut reader = std::io::BufReader::with_capacity(64 * 1024, response.into_reader());
        let mut line = Vec::with_capacity(512);
        loop {
            line.clear();
            let n =
                std::io::BufRead::read_until(&mut reader.by_ref().take(65537), b'\n', &mut line)?;
            if n == 0 {
                break;
            }
            ensure!(
                n <= 65536 && data.len() + n < 12_000_000,
                "Oversized filter line or list"
            );
            data.push_str(std::str::from_utf8(&line)?);
        }
        ensure!(data.len() < 12_000_000, "Combined list size exceeds 12 MB");
        let body = data[start..].trim_start_matches('\u{feff}').trim_start();
        ensure!(
            !body.is_empty() && !body.starts_with('<') && !body.contains('\0'),
            "Expected a plain-text filter list"
        );
        data.push('\n');
    }
    Ok(data)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn boundaries() {
        let r = Rules::parse(
            "||example.org^\n@@||ok.example.org^\n||conditional.org^$script",
            false,
        );
        assert!(r.blocks("a.example.org", "/"));
        assert!(!r.blocks("badexample.org", "/"));
        assert!(!r.blocks("a.ok.example.org", "/"));
        assert!(!r.blocks("conditional.org", "/"));
        assert!(Rules::parse("", true).blocks("hotjar.com", "/"));
        assert!(!r.blocks("hotjar.com", "/"));
    }
    #[test]
    fn hosts_and_prefixes() {
        let r=Rules::parse("0.0.0.0 ads.example # comments\n127.0.0.1 a.example\n||site.example/ads/\n@@||ok.site.example^\nplain.example",false);
        for h in ["ads.example", "a.example", "sub.plain.example"] {
            assert!(r.blocks(h, "/"));
        }
        assert!(r.blocks("site.example", "/ads/unit"));
        assert!(!r.blocks("site.example", "/news/ads/"));
        assert!(!r.blocks("ok.site.example", "/ads/unit"));
    }
    #[test]
    fn large_path_index_and_trailing_dot() {
        let rules = (0..60)
            .map(|i| format!("||assets.example/p{i}/"))
            .collect::<Vec<_>>()
            .join("\n");
        let r = Rules::parse(&rules, false);
        assert!(r.blocks("static.assets.example.", "/p59/file.js"));
        assert!(!r.blocks("assets.example", "/p590/file.js"));
        assert!(!r.blocks("assets.example", "/π"));
        assert!(!r.blocks("assets.example", "/"));
    }
    #[test]
    fn scoped_selectors() {
        let r=Rules::parse("##.general\nnews.example##.specific\nnews.example#@#.general\n##.bad{color:red}\n##.bad/*",false);
        let css = r.for_page("m.news.example", true);
        let a = css["css"].as_array().unwrap();
        assert!(a.contains(&json!(".specific")));
        assert!(!a.contains(&json!(".general")));
        assert!(!r
            .for_page("other.example", true)
            .to_string()
            .contains(".specific"));
        assert_eq!(r.for_page("m.news.example", false)["css"], json!([]));
        assert_eq!(r.ignored, 2);
    }
    #[test]
    fn starter_and_options() {
        let r = Rules::compile(
            "",
            &json!({"socialBlock":true,"localRules":"||test.example^"}),
        );
        assert!(r.blocks("test.example", "/"));
        assert!(r.blocks("platform.twitter.com", "/"));
        assert!(r.deny.len() > 90);
        assert!(!domain("bad..example"));
        assert!(!domain(".example"));
    }
}

#[test]
fn webview_targets_and_resource_modes() {
    let rules = Rules::parse(
        "||ads.example^\n||a.example/promo/\n@@||allowed.ads.example^",
        false,
    );
    for (u, hit) in [
        ("https://ads.example/banner", true),
        ("https://notads.example/file", false),
        ("https://a.example/promo/x", true),
        ("https://a.example/?x=/promo/", false),
        ("https://a.example:8080/promo/x", true),
        ("https://allowed.ads.example/", false),
        ("https://a.example/ok/../promo/1", true),
        ("https://ads.example@other.example/", false),
    ] {
        assert_eq!(rules.blocked_target(u).is_some(), hit, "{u}");
    }
    let result: Value = serde_json::from_str(
        &rules.webkit_policy(&json!({"block":false,"liteImages":true,"liteExempt":"example.com"})),
    )
    .unwrap();
    assert_eq!(result.as_array().unwrap().len(), 1);
    assert_eq!(result[0]["trigger"]["unless-domain"][0], "example.com");
    assert_eq!(result[0]["trigger"]["resource-type"][0], "image");
}

#[test]
fn offline_protection_and_exceptions() {
    let rules = Rules::parse("", false);
    assert!(rules.deny.len() > 4200);
    for host in [
        "doubleclick.net",
        "pagead2.googlesyndication.com",
        "www.googletagmanager.com",
        "www.clarity.ms",
        "api.fpjs.io",
        "ad.doubleclick.net",
        "static.cloudflareinsights.com",
        "iadsdk.apple.com",
        "fpjscdn.net",
        "connect.facebook.net",
        "aax-us-east-retail-direct.amazon.com",
    ] {
        assert!(rules.blocks(host, "/"), "{host}");
    }
    for host in [
        "github.com",
        "www.google.com",
        "www.youtube.com",
        "www.facebook.com",
        "www.wikipedia.org",
        "accounts.google.com",
        "cdn.jsdelivr.net",
        "mydoubleclick.net",
    ] {
        assert!(!rules.blocks(host, "/"), "{host}");
    }
    assert!(rules.blocks(
        "cdn.jsdelivr.net",
        "/npm/@fingerprintjs/fingerprintjs/dist/fp.js"
    ));
    assert!(!rules.blocks("cdn.jsdelivr.net", "/npm/example/index.js"));
    assert!(!Rules::parse("@@||www.clarity.ms^", false).blocks("www.clarity.ms", "/"));
    assert_eq!(rules.ignored, 0);
}

#[test]
fn youtube_paths_do_not_block_player_or_media() {
    let r = Rules::parse("", false);
    for url in [
        "https://www.youtube.com/youtubei/v1/ads/log",
        "https://m.youtube.com/pagead/adview",
        "https://www.youtube-nocookie.com/api/stats/ads",
        "https://www.youtube-nocookie.com/youtubei/v1/player/ad_break",
    ] {
        assert!(r.blocked_target(url).is_some(), "{url}");
    }
    for url in [
        "https://www.youtube.com/youtubei/v1/player?key=test",
        "https://www.youtube-nocookie.com/youtubei/v1/player?key=test",
        "https://www.youtube.com/watch?v=hello",
        "https://rr1.googlevideo.com/videoplayback?id=1",
        "https://notyoutube.com/pagead/test",
    ] {
        assert!(r.blocked_target(url).is_none(), "{url}");
    }
}
#[cfg(not(target_os = "windows"))]
#[test]
fn custom_paths_only_enter_native_filter() {
    let r = Rules::parse(
        "||private.example/only-native\n@@||hidden.doubleclick.net^",
        false,
    );
    assert!(r.blocks("private.example", "/only-native"));
    assert!(!r.blocks("hidden.doubleclick.net", "/"));
    assert!(!r
        .for_page("other.example", true)
        .to_string()
        .contains("hidden.doubleclick.net"));
    assert!(!r.bridge.iter().any(|name| name == "doubleclick.net"));
    assert!(!r
        .for_page("other.example", true)
        .to_string()
        .contains("only-native"));
}

#[cfg(test)]
mod hot_tests {
    use super::*;
    #[test]
    fn no_cross_path_or_cross_policy_decisions() {
        let rules = Rules::compile(
            "||test.example/ads/
||tracker.example^
@@||safe.tracker.example^",
            &json!({}),
        );
        for _ in 0..3 {
            assert!(!rules.blocks("a.test.example", "/safe"));
            assert!(rules.blocks("a.test.example", "/ads/js"));
            assert!(rules.blocks("tracker.example", "/"));
            assert!(!rules.blocks("safe.tracker.example", "/"));
        }
        for i in 0..1000 {
            rules.blocks(&format!("host{i}.example"), "/");
        }
        assert!(rules.recent.borrow().len() <= 256);
        for n in 0..400 {
            let url = format!("https://{}.test.example/ads/{}?v=secret", n / 40, n);
            assert!(rules.blocked_target(&url).is_some());
        }
        let cache = rules.recent_paths.borrow();
        assert!(!cache.is_empty() && cache.len() <= 8);
        assert!(cache
            .values()
            .all(|v| v.len() <= 32 && v.keys().all(|k| !k.contains('?'))));
        assert!(!Rules::default().blocks("tracker.example", "/"));
    }
    #[test]
    #[ignore = "Run on demand to compare identical request traces"]
    fn repeated_hosts() {
        let rules = Rules::compile("||metrics.test^\n||site.test/ads/", &json!({}));
        let trace = [
            "static.cdn.example",
            "www.site.test",
            "images.example",
            "metrics.test",
            "cdn.site.example",
            "api.shop.example",
            "cdn.foo.example",
            "shop.example",
        ];
        let mut totals = [0; 2];
        for (i, total) in totals.iter_mut().enumerate() {
            let start = std::time::Instant::now();
            for n in 0..500000 {
                let h = std::hint::black_box(trace[n % trace.len()]);
                let hit = if i == 0 {
                    matches!(
                        rules.decision(h, "/images/photo.jpg"),
                        "Domain block" | "Path block"
                    )
                } else {
                    rules.blocks(h, "/images/photo.jpg")
                };
                *total += hit as usize;
            }
            println!(
                "{} {:?}, {} hits",
                ["uncached", "cached"][i],
                start.elapsed(),
                total
            );
        }
        assert_eq!(totals[0], totals[1]);
    }
}

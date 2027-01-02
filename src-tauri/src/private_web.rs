//! Lantern's query-independent publisher index. This module has no method that
//! accepts search terms or an arbitrary request URL. Ranking runs in the shell.
use crate::{settings, Msg, Proxy};
use serde_json::{json, Value as V};
use std::{
    io::Read,
    path::Path,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use url::Url;

const SOURCES: &[(&str, &str, &str)] = &[
    ("https://news.mit.edu/rss/feed", "news.mit.edu", "Science"),
    ("https://www.nasa.gov/feed/", "nasa.gov", "Science"),
    (
        "https://feeds.bbci.co.uk/news/world/rss.xml",
        "bbc.com",
        "News",
    ),
    (
        "https://blog.rust-lang.org/feed.xml",
        "blog.rust-lang.org",
        "Code",
    ),
    ("https://blog.python.org/rss.xml", "blog.python.org", "Code"),
    ("https://www.w3.org/blog/feed/", "w3.org", "Code"),
    (
        "https://www.smithsonianmag.com/rss/latest_articles/",
        "smithsonianmag.com",
        "Culture",
    ),
    ("https://www.eff.org/rss/updates.xml", "eff.org", "News"),
    (
        "https://www.mozilla.org/en-US/firefox/releases/feed.xml",
        "mozilla.org",
        "Code",
    ),
    (
        "https://www.esa.int/rssfeed/Our_Activities/Space_Science",
        "esa.int",
        "Science",
    ),
    (
        "https://www.nasa.gov/feeds/iotd-feed/",
        "nasa.gov",
        "Photos",
    ),
    (
        "https://www.esa.int/rssfeed/ESA_Multimedia/Images",
        "esa.int",
        "Photos",
    ),
    (
        "https://www.esa.int/rssfeed/ESA_Multimedia/Videos",
        "esa.int",
        "Videos",
    ),
    (
        "https://www.adafruit.com/new_products/rss",
        "adafruit.com",
        "Shopping",
    ),
    (
        "https://www.sparkfun.com/feeds/products",
        "sparkfun.com",
        "Shopping",
    ),
    (
        "https://feeds.bbci.co.uk/news/technology/rss.xml",
        "bbc.com",
        "News",
    ),
    (
        "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml",
        "bbc.com",
        "News",
    ),
    (
        "https://www.theguardian.com/world/rss",
        "theguardian.com",
        "News",
    ),
    (
        "https://www.theguardian.com/inpictures/rss",
        "theguardian.com",
        "Photos",
    ),
    (
        "https://www.theguardian.com/video/rss",
        "theguardian.com",
        "Videos",
    ),
    (
        "https://www.raspberrypi.com/news/feed/",
        "raspberrypi.com",
        "Code",
    ),
    ("https://www.wired.com/feed/rss", "wired.com", "News"),
    ("https://www.npr.org/rss/rss.php?id=1001", "npr.org", "News"),
    ("https://www.nature.com/nature.rss", "nature.com", "Science"),
    ("https://science.nasa.gov/feed/", "nasa.gov", "Science"),
    (
        "https://www.youtube.com/feeds/videos.xml?channel_id=UCLA_DiR1FfKNvjuUpBHmylQ",
        "youtube.com",
        "Videos",
    ),
    (
        "https://www.youtube.com/feeds/videos.xml?channel_id=UCsooa4yRKGN_zEE8iknghZA",
        "youtube.com",
        "Videos",
    ),
    (
        "https://www.youtube.com/feeds/videos.xml?channel_id=UCzF4x8RzGJMCUOkonujGAwQ",
        "youtube.com",
        "Videos",
    ),
];
pub fn publishers(allowed: impl Fn(&str) -> bool) -> Vec<usize> {
    SOURCES
        .iter()
        .enumerate()
        .filter(|(_, (url, domain, _))| allowed(domain) && allowed(url.split('/').nth(2).unwrap()))
        .map(|(i, _)| i)
        .collect()
}
#[derive(Default)]
pub struct Worker {
    busy: bool,
}
impl Worker {
    pub fn finish(&mut self) {
        self.busy = false
    }
    pub fn load(
        &mut self,
        proxy: &Proxy,
        root: &Path,
        allowed: Vec<usize>,
        force: bool,
        auto: bool,
    ) -> std::io::Result<()> {
        if self.busy {
            return Ok(());
        }
        let path = root.join("public-index-v1.json");
        let sender = proxy.clone();
        let run = move || {
            let now = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs();
            let mut db = settings::read(&path)
                .ok()
                .filter(V::is_object)
                .unwrap_or(json!({}));
            let last = db["checked"].as_u64().unwrap_or_default();
            let refresh = force || (auto && (last > now || now - last >= 86400));
            let snapshot = |db: &V, done: bool| {
                let mut pages = Vec::new();
                for &i in &allowed {
                    if let Some(items) = db[SOURCES[i].0].as_array() {
                        for item in items.iter().take(80) {
                            if let Some(url) =
                                item[0].as_str().and_then(|u| destination(u, SOURCES[i].1))
                            {
                                pages.push(json!([url, item[1], item[2], SOURCES[i].2]));
                            }
                        }
                    }
                }
                let state = json!({"pages":pages,"updated":db["updated"],"ok":db["ok"],"sources":allowed.iter().map(|&i|SOURCES[i].0).collect::<Vec<_>>(),"error":db["ok"]==0});
                sender
                    .send_event(Msg::IndexUpdate(Box::new(state), done))
                    .is_ok()
            };
            if !snapshot(&db, !refresh) || !refresh {
                return;
            }
            let mut ok = 0;
            // At most three simultaneous transports, one bounded download per feed.
            for batch in allowed.chunks(3) {
                std::thread::scope(|scope| {
                    let workers = batch
                        .iter()
                        .map(|&i| scope.spawn(move || fetch(i)))
                        .collect::<Vec<_>>();
                    for (&i, w) in batch.iter().zip(workers) {
                        if let Ok(Some(entries)) = w.join() {
                            db[SOURCES[i].0] = entries;
                            ok += 1;
                        }
                    }
                });
            }
            if ok > 0 {
                db["updated"] = now.into();
            }
            db["ok"] = ok.into();
            db["checked"] = now.into();
            let _ = settings::save(&path, &db);
            snapshot(&db, true);
        };
        std::thread::Builder::new()
            .name("publisher-index".into())
            .spawn(run)?;
        self.busy = true;
        Ok(())
    }
}
fn fetch(i: usize) -> Option<V> {
    let (address, domain, _) = SOURCES[i];
    let client = ureq::AgentBuilder::new()
        .https_only(true)
        .redirects(0)
        .timeout(Duration::from_secs(8))
        .user_agent("Lantern-FeedReader/1.0")
        .build();
    let response = client
        .get(address)
        .set(
            "Accept",
            "application/rss+xml, application/atom+xml, application/xml, text/xml",
        )
        .set("Accept-Encoding", "identity")
        .call()
        .ok()?;
    if response.status() != 200 {
        return None;
    }
    let mut body = String::new();
    response
        .into_reader()
        .take(1_048_577)
        .read_to_string(&mut body)
        .ok()?;
    if body.len() > 1_048_576 {
        return None;
    }
    parse(&body, domain)
}
fn destination(link: &str, domain: &str) -> Option<String> {
    if link.len() > 2048 {
        return None;
    }
    let mut url = Url::parse(link.trim()).ok()?;
    if url.scheme() != "https" || !settings::is_web_url(&url) || url.port().is_some() {
        return None;
    }
    let host = url.domain()?;
    let matches = |d: &str| host == d || host.strip_suffix(d).is_some_and(|s| s.ends_with('.'));
    if !matches(domain) && !(domain == "bbc.com" && matches("bbc.co.uk")) {
        return None;
    }
    url.set_fragment(None);
    if url.query().is_some() {
        let pairs = url
            .query_pairs()
            .filter(|(k, _)| {
                !k.starts_with("utm_")
                    && !matches!(k.as_ref(), "fbclid" | "gclid" | "at_medium" | "at_campaign")
            })
            .map(|(k, v)| (k.into_owned(), v.into_owned()))
            .collect::<Vec<_>>();
        url.set_query(None);
        if !pairs.is_empty() {
            url.query_pairs_mut().extend_pairs(pairs);
        }
    }
    Some(url.into())
}
fn decode(mut s: &str) -> String {
    let mut out = String::new();
    while let Some((before, after)) = s.split_once('&') {
        out.push_str(before);
        s = after;
        let end = s.bytes().take(12).position(|b| b == b';');
        let c = end.and_then(|n| match &s[..n] {
            "amp" => Some('&'),
            "lt" => Some('<'),
            "gt" => Some('>'),
            "quot" => Some('"'),
            "apos" => Some('\''),
            "nbsp" => Some(' '),
            "hellip" => Some('…'),
            "ndash" => Some('–'),
            "mdash" => Some('—'),
            v if v.starts_with("#x") || v.starts_with("#X") => u32::from_str_radix(&v[2..], 16)
                .ok()
                .and_then(char::from_u32),
            v if v.starts_with('#') => v[1..].parse().ok().and_then(char::from_u32),
            _ => None,
        });
        if let (Some(c), Some(n)) = (c, end) {
            out.push(c);
            s = &s[n + 1..]
        } else {
            out.push('&')
        }
    }
    out.push_str(s);
    out
}
fn plain(s: &str, limit: usize) -> String {
    let mut inside = false;
    let text: String = s
        .chars()
        .filter(|c| match c {
            '<' => {
                inside = true;
                false
            }
            '>' => {
                inside = false;
                false
            }
            '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}' => false,
            _ => !inside,
        })
        .take(4096)
        .collect();
    decode(&text)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .filter(|c| !matches!(c,'\u{202a}'..='\u{202e}'|'\u{2066}'..='\u{2069}'))
        .take(limit)
        .collect()
}
fn attr<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    let tail = tag.split_once(name)?.1.trim_start();
    let quote = tail.chars().next()?;
    if !matches!(quote, '"' | '\'') {
        return None;
    }
    Some(tail[1..].split_once(quote)?.0)
}
// Extract a small text-only subset of RSS/Atom. Never resolve DTDs or render markup.
fn value<'a>(item: &'a str, name: &str) -> Option<&'a str> {
    let tag = item.split_once(&format!("<{name}"))?.1;
    if !tag.starts_with('>') && !tag.starts_with(' ') {
        return None;
    }
    let t = tag
        .split_once('>')?
        .1
        .split_once(&format!("</{name}>"))?
        .0
        .trim();
    Some(
        t.strip_prefix("<![CDATA[")
            .and_then(|s| s.strip_suffix("]]>"))
            .unwrap_or(t),
    )
}
fn parse(body: &str, domain: &str) -> Option<V> {
    if body.contains("<!DOCTYPE") || body.contains("<!ENTITY") {
        return None;
    }
    let atom = body.contains("<entry");
    let (begin, end) = if atom {
        ("<entry", "</entry>")
    } else {
        ("<item", "</item>")
    };
    let mut pages = Vec::new();
    for part in body.split(begin).skip(1).take(100) {
        let Some((item, _)) = part.split_once(end) else {
            continue;
        };
        let Some(title) = value(item, "title")
            .map(|s| plain(&decode(s), 160))
            .filter(|s| !s.is_empty())
        else {
            continue;
        };
        let href = if atom {
            item.split("<link").skip(1).find_map(|tag| {
                let head = tag.split_once('>')?.0;
                if attr(head, " rel=").is_some_and(|rel| rel != "alternate") {
                    return None;
                }
                attr(head, " href=")
            })
        } else {
            value(item, "link")
        };
        let Some(url) = href.and_then(|s| destination(&decode(s), domain)) else {
            continue;
        };
        let text = value(item, if atom { "summary" } else { "description" })
            .or_else(|| value(item, "media:description"))
            .or_else(|| value(item, "content"))
            .map(|s| plain(&decode(s), 240))
            .unwrap_or_default();
        pages.push(json!([url, title, text]));
        if pages.len() == 80 {
            break;
        }
    }
    (!pages.is_empty()).then_some(V::Array(pages))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rss_sanitizes_and_limits() {
        let sample="<item><title><![CDATA[Space &amp; Earth]]></title><link>https://www.nasa.gov/a?utm_source=x&amp;ok=1#article</link><description>&lt;b&gt;New&lt;/b&gt; discovery</description></item>";
        let rows = parse(&sample.repeat(110), "nasa.gov").unwrap();
        assert_eq!(
            rows[0],
            json!([
                "https://www.nasa.gov/a?ok=1",
                "Space & Earth",
                "New discovery"
            ])
        );
        assert_eq!(rows.as_array().unwrap().len(), 80);
        assert!(parse(&format!("<!DOCTYPE rss>{sample}"), "nasa.gov").is_none());
    }
    #[test]
    fn video_feed_keeps_only_the_publisher_video() {
        let xml = r#"<entry><title>Launch</title><link rel="alternate" href="https://www.youtube.com/watch?v=abc&amp;utm_source=test"/><media:description>Space</media:description></entry>"#;
        assert_eq!(
            parse(xml, "youtube.com").unwrap()[0],
            json!(["https://www.youtube.com/watch?v=abc", "Launch", "Space"])
        );
        assert!(parse(xml, "esa.int").is_none());
        assert_eq!(publishers(|_| true).len(), 28);
    }
    #[test]
    fn atom_and_host_boundary() {
        let item = r#"<entry><title>Rust</title><link rel="self" href="https://rust-lang.org/x"/><link href="https://blog.rust-lang.org/y"/><summary>Hello</summary></entry>"#;
        assert_eq!(
            parse(item, "blog.rust-lang.org").unwrap()[0][0],
            "https://blog.rust-lang.org/y"
        );
        for s in [
            "https://notnasa.gov/a",
            "https://nasa.gov.other.test/",
            "https://u:p@nasa.gov/",
            "javascript:alert(1)",
            "http://nasa.gov/",
        ] {
            assert!(destination(s, "nasa.gov").is_none())
        }
        assert!(publishers(|_| false).is_empty());
        assert!(SOURCES.iter().all(|(s, _, _)| s.starts_with("https://")
            && (!s.contains('?') || s.contains("?channel_id=") || s.ends_with("?id=1001"))));
    }
}

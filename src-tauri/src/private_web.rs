//! Stateless, user-submitted searches. Only the trusted shell sends this message.
//! No website WebView, browser data store, suggestion service or remote renderer.
use crate::{settings, Msg, Proxy};
use serde::Serialize;
use std::{io::Read, time::Duration};
use url::Url;

pub const HOST: &str = "html.duckduckgo.com";
const ENDPOINT: &str = "https://html.duckduckgo.com/html/";
const LIMIT: u64 = 1_048_576;
#[derive(Serialize, Debug)]
pub struct Hit {
    title: String,
    url: String,
    snippet: String,
}
pub type Answer = Result<Vec<Hit>, &'static str>;

// Keep no queue of searches. Each request has its own TLS client and drops it
// after a bounded response. Discard answers to tabs that no longer need them.
#[derive(Default)]
pub struct Worker {
    running: usize,
}
impl Worker {
    pub fn finish(&mut self) {
        self.running = self.running.saturating_sub(1);
    }
    pub fn submit(&mut self, proxy: &Proxy, id: u64, text: &str) -> Result<(), &'static str> {
        let text = text.trim();
        if id == 0
            || text.is_empty()
            || text.chars().count() > 512
            || text.chars().any(char::is_control)
        {
            return Err("invalid");
        }
        if self.running >= 3 {
            return Err("busy");
        }
        let query = text.to_owned();
        let sender = proxy.clone();
        std::thread::Builder::new()
            .name("private-web".to_owned())
            .spawn(move || {
                let result = fetch(client(true), ENDPOINT, &query);
                let _ = sender.send_event(Msg::WebAnswer(id, result));
            })
            .map_err(|_| "busy")?;
        self.running += 1;
        Ok(())
    }
}
fn client(secure: bool) -> ureq::Agent {
    ureq::AgentBuilder::new()
        .https_only(secure)
        .redirects(0)
        .timeout_connect(Duration::from_secs(5))
        .timeout(Duration::from_secs(12))
        .user_agent("Lantern")
        .build()
}
fn fetch(agent: ureq::Agent, endpoint: &str, query: &str) -> Answer {
    let response = agent
        .post(endpoint)
        .set("Accept", "text/html")
        .set("Accept-Encoding", "identity")
        .send_form(&[("q", query)])
        .map_err(|e| match e {
            ureq::Error::Status(403 | 429, _) => "limited",
            ureq::Error::Status(_, _) => "unavailable",
            _ => "network",
        })?;
    if response.status() == 202 {
        return Err("limited");
    }
    if response.status() != 200 || !response.content_type().eq_ignore_ascii_case("text/html") {
        return Err("unavailable");
    }
    let mut html = String::new();
    response
        .into_reader()
        .take(LIMIT + 1)
        .read_to_string(&mut html)
        .map_err(|_| "network")?;
    if html.len() as u64 > LIMIT {
        return Err("unavailable");
    }
    parse(&html)
}

// Decode the provider's limited text format only. Never return HTML to the UI.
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
fn destination(raw: &str) -> Option<String> {
    if raw.len() > 8192 {
        return None;
    }
    let link = decode(raw);
    let base = Url::parse(ENDPOINT).ok()?;
    let mut u = base.join(&link).ok()?;
    let provider = |u: &Url| {
        u.host_str()
            .is_some_and(|s| s == "duckduckgo.com" || s.ends_with(".duckduckgo.com"))
    };
    if provider(&u) {
        if !matches!(u.path(), "/l/" | "/l") {
            return None;
        }
        let inner = u.query_pairs().find(|(k, _)| k == "uddg")?.1;
        u = Url::parse(&inner).ok()?;
    }
    if !settings::is_web_url(&u) || provider(&u) || u.as_str().len() > 4096 {
        return None;
    }
    let domain = u.domain()?.trim_end_matches('.');
    if !domain.contains('.') || domain.ends_with(".localhost") || domain.ends_with(".local") {
        return None;
    }
    Some(u.into())
}
fn parse(html: &str) -> Answer {
    if html.contains("anomaly-modal") || html.contains("anomaly.js") {
        return Err("limited");
    }
    let mut hits = Vec::<Hit>::new();
    let mut pending = None;
    for anchor in html.split("<a").skip(1) {
        let Some((tag, body)) = anchor.split_once('>') else {
            continue;
        };
        let Some((label, _)) = body.split_once("</a>") else {
            continue;
        };
        let Some(class) = attr(tag, " class=") else {
            continue;
        };
        if class.split_whitespace().any(|c| c == "result__a") {
            if hits.len() >= 12 {
                break;
            }
            pending = None;
            let Some(url) = attr(tag, " href=").and_then(destination) else {
                continue;
            };
            let title = plain(label, 180);
            if title.is_empty() || hits.iter().any(|h| h.url == url) {
                continue;
            }
            pending = Some(hits.len());
            hits.push(Hit {
                url,
                title,
                snippet: String::new(),
            });
        } else if class.split_whitespace().any(|c| c == "result__snippet") {
            if let Some(i) = pending.take() {
                hits[i].snippet = plain(label, 360)
            }
        }
    }
    if hits.is_empty() && !html.contains("no-results") && !html.contains("No results found") {
        return Err("unavailable");
    }
    Ok(hits)
}

#[cfg(test)]
mod tests {
    use super::*;
    const PAGE: &str = r#"<a class="result__a" rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org%2Fpage%3Fa%3D1%26b%3D2&amp;rut=abc">A <b>guide</b> &amp; more</a>
 <a class="result__snippet">An &#xE9;clair &lt;img&gt;</a>
 <a href="https://example.org/page?a=1&amp;b=2" class="result__a">Duplicate</a>
 <a class="result__a" href="javascript:alert(1)">Unsafe</a>
 <a class="result__a" href="https://user:pass@bad.example/">Credentials</a>
 <a class="result__a" href="https://duckduckgo.com/y.js?ad=1">Ad</a>
 <a class="result__a" href="https://other.example/">Second</a>"#;
    #[test]
    fn result_text_and_destinations() {
        let hits = parse(PAGE).unwrap();
        assert_eq!(hits.len(), 2);
        assert_eq!(hits[0].url, "https://example.org/page?a=1&b=2");
        assert_eq!(hits[0].title, "A guide & more");
        assert_eq!(hits[0].snippet, "An éclair <img>");
        assert_eq!(hits[1].title, "Second");
        for url in [
            "file:///tmp/x",
            "http://127.0.0.1/",
            "https://x.local/",
            "https://[::1]/",
            "//duckduckgo.com/l/?uddg=data:secret",
        ] {
            assert!(destination(url).is_none())
        }
        assert_eq!(parse("<form id='anomaly-modal'>").unwrap_err(), "limited");
        assert_eq!(parse("unexpected response").unwrap_err(), "unavailable");
        assert!(parse("No results found").unwrap().is_empty());
    }
    #[test]
    fn incognito_carries_protected_engine_only() {
        for name in [settings::PRIVATE_WEB, "Lantern Local (Alpha)", "Custom"] {
            let state = serde_json::json!({"prefs":{"engine":name,"custom":"https://example.org/?q={q}","onlineSuggest":true},"history":["example"]});
            let private = settings::private_state(&state);
            assert_eq!(private["prefs"]["engine"] == name, name != "Custom");
            assert!(!private.to_string().contains("example"));
            assert_ne!(private["prefs"]["onlineSuggest"], true);
        }
    }
    // Capture the real serialized request behind the production transport on loopback.
    #[test]
    fn post_only_query_and_no_profile_headers() {
        use std::{
            io::{BufRead, BufReader, Write},
            net::TcpListener,
        };
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let endpoint = format!("http://{}/html/", listener.local_addr().unwrap());
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            stream
                .set_read_timeout(Some(Duration::from_secs(3)))
                .unwrap();
            let mut reader = BufReader::new(&stream);
            let mut len = 0;
            let mut headers = String::new();
            loop {
                let mut line = String::new();
                assert!(reader.read_line(&mut line).unwrap() > 0);
                if line == "\r\n" {
                    break;
                }
                if let Some(size) = line.to_lowercase().strip_prefix("content-length:") {
                    len = size.trim().parse().unwrap();
                }
                headers.push_str(&line.to_lowercase());
            }
            let mut body = vec![0; len];
            reader.read_exact(&mut body).unwrap();
            write!(stream,"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",PAGE.len(),PAGE).unwrap();
            (headers, body)
        });
        let hits = fetch(client(false), &endpoint, "café & rust").unwrap();
        let (headers, body) = server.join().unwrap();
        assert_eq!(hits.len(), 2);
        assert!(headers.starts_with("post /html/ http/1.1\r\n"));
        assert!(headers.contains("user-agent: lantern\r\n"));
        for key in [
            "cookie:",
            "authorization:",
            "referer:",
            "accept-language:",
            "origin:",
            "sec-ch-",
            "forwarded:",
        ] {
            assert!(!headers.contains(key))
        }
        assert_eq!(body, b"q=caf%C3%A9+%26+rust");
    }
}

/// Optional release smoke test. Sends this public test phrase to the actual provider.
#[test]
#[ignore = "Requires public network access and sends a fixed test query"]
fn live_provider() {
    let hits =
        fetch(client(true), ENDPOINT, "Rust programming language").expect("provider unavailable");
    assert!(!hits.is_empty());
}

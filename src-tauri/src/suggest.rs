// One in-flight request plus a single replaceable pending query. No cookies,
// redirects, disk cache, search engine URL or page IPC are involved.
use super::{Msg, Proxy, V};
use std::{
    io::Read,
    sync::{mpsc, Arc, Mutex},
    time::Duration,
};

type Slot = Arc<Mutex<Option<(u64, String)>>>;
#[derive(Default)]
pub struct Worker {
    pending: Slot,
    wake: Option<mpsc::SyncSender<()>>,
}
fn eligible(text: &str) -> bool {
    (2..=120).contains(&text.chars().count())
        && text
            .chars()
            .all(|c| c.is_alphanumeric() || " '-".contains(c))
        && !text.eq_ignore_ascii_case("localhost")
}
fn parse(reader: impl Read) -> Vec<String> {
    let Ok(data) = serde_json::from_reader::<_, V>(reader.take(32768)) else {
        return vec![];
    };
    data[1]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(V::as_str)
        .map(str::trim)
        .filter(|v| eligible(v))
        .take(5)
        .map(str::to_owned)
        .collect()
}
impl Worker {
    pub fn cancel(&self) {
        if let Ok(mut slot) = self.pending.lock() {
            *slot = None
        }
    }
    pub fn query(&mut self, proxy: &Proxy, id: u64, q: &str) -> std::io::Result<()> {
        if !eligible(q) {
            return Ok(());
        }
        if self.wake.is_none() {
            let (tx, rx) = mpsc::sync_channel(1);
            let pending = self.pending.clone();
            let sender = proxy.clone();
            std::thread::Builder::new()
                .name("autocomplete".into())
                .spawn(move || {
                    let client = ureq::AgentBuilder::new()
                        .redirects(0)
                        .timeout(Duration::from_secs(3))
                        .build();
                    while rx.recv().is_ok() {
                        let Some((id, text)) = pending.lock().ok().and_then(|mut slot| slot.take())
                        else {
                            continue;
                        };
                        if let Ok(response) = client
                            .get("https://duckduckgo.com/ac/")
                            .query("type", "list")
                            .query("q", &text)
                            .call()
                        {
                            if response.status() == 200 {
                                let items = parse(response.into_reader());
                                if !items.is_empty()
                                    && sender.send_event(Msg::Suggestions(id, items)).is_err()
                                {
                                    break;
                                }
                            }
                        }
                    }
                })?;
            self.wake = Some(tx);
        }
        if let Ok(mut slot) = self.pending.lock() {
            *slot = Some((id, q.to_owned()));
        }
        if let Some(tx) = &self.wake {
            let _ = tx.try_send(());
        }
        Ok(())
    }
}
#[test]
fn filters_queries_and_limits_responses() {
    for s in [
        "a",
        "https://secret.test",
        "user@test",
        "localhost",
        "10.0.0.1",
        "!g term",
        "bad\nline",
    ] {
        assert!(!eligible(s))
    }
    assert!(eligible("żółty kot"));
    assert_eq!(
        parse(br#"["q",["rust book","https://example.org",3,"<script>","rust code"]]"#.as_slice()),
        ["rust book", "rust code"]
    );
    assert!(parse(vec![b' '; 40000].as_slice()).is_empty());
}

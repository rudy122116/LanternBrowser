// Only the trusted shell can request a check. No command, URL, destination,
// checksum or version comes from IPC. Installation is always a user action.
use super::{json, Msg, Proxy, V};
use anyhow::{ensure, Context, Result};
use ring::digest::{Context as Digest, SHA256};
use std::{
    io::{Read, Write},
    path::{Path, PathBuf},
    time::Duration,
};

const ROOT: &str = "https://raw.githubusercontent.com/rudy122116/LanternBrowser/main";
const MAX: u64 = 128 * 1024 * 1024;
#[derive(Clone, Debug)]
pub struct Offer {
    version: String,
    name: String,
    hash: String,
    size: u64,
}
#[derive(Default)]
pub struct Updater {
    busy: bool,
    offer: Option<Offer>,
    folder: Option<PathBuf>,
}
pub enum Event {
    Checked(Option<Offer>),
    Saved(PathBuf),
    Failed(String),
}
fn number(s: &str) -> Result<[u32; 3]> {
    let mut v = [0; 3];
    let mut parts = s.split('.');
    for n in &mut v {
        let part = parts.next().context("Incomplete version")?;
        *n = part.parse()?;
        ensure!(part == n.to_string(), "Invalid version");
    }
    ensure!(parts.next().is_none(), "Invalid version");
    Ok(v)
}
fn parse(m: &V, current: &str, os: &str) -> Result<Option<Offer>> {
    let version = m["version"].as_str().context("Missing version")?;
    if number(version)? <= number(current)? {
        return Ok(None);
    }
    let name = match os {
        "windows" => format!("Lantern-Setup-{version}-x64.exe"),
        "macos" => format!("Lantern-{version}-universal.dmg"),
        _ => anyhow::bail!("Use the source package on this platform"),
    };
    let file = &m[os];
    let hash = file["sha256"].as_str().context("Missing checksum")?;
    let size = file["size"].as_u64().context("Missing size")?;
    ensure!(
        (1..=MAX).contains(&size)
            && hash.len() == 64
            && hash.bytes().all(|c| c.is_ascii_hexdigit()),
        "Invalid release metadata"
    );
    Ok(Some(Offer {
        version: version.into(),
        name,
        hash: hash.to_ascii_lowercase(),
        size,
    }))
}
fn get(path: &str, timeout: u64) -> Result<ureq::Response> {
    let response = ureq::AgentBuilder::new()
        .redirects(0)
        .timeout(Duration::from_secs(timeout))
        .build()
        .get(&format!("{ROOT}/{path}"))
        .set("Accept-Encoding", "identity")
        .call()?;
    ensure!(response.status() == 200, "Unexpected update response");
    Ok(response)
}
fn check() -> Result<Event> {
    let mut data = Vec::new();
    get("updates/stable.json", 12)?
        .into_reader()
        .take(16385)
        .read_to_end(&mut data)?;
    ensure!(data.len() <= 16384, "Manifest too large");
    Ok(Event::Checked(parse(
        &serde_json::from_slice(&data)?,
        env!("CARGO_PKG_VERSION"),
        std::env::consts::OS,
    )?))
}
fn stage(dir: &Path, offer: &Offer, mut reader: impl Read) -> Result<PathBuf> {
    let mut temp = tempfile::NamedTempFile::new_in(dir)?;
    let mut sum = Digest::new(&SHA256);
    let mut buf = [0; 32768];
    let mut total = 0;
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 {
            break;
        }
        total += n as u64;
        ensure!(total <= offer.size, "Installer larger than expected");
        sum.update(&buf[..n]);
        temp.write_all(&buf[..n])?;
    }
    let hash = sum
        .finish()
        .as_ref()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect::<String>();
    ensure!(
        total == offer.size && hash == offer.hash,
        "Update integrity check failed"
    );
    temp.as_file().sync_all()?;
    // Preserve native downloaded-file warnings. Never launch a downloaded file.
    #[cfg(windows)]
    {
        let mut stream = temp.path().as_os_str().to_os_string();
        stream.push(":Zone.Identifier");
        std::fs::write(stream, b"[ZoneTransfer]\r\nZoneId=3\r\n")?;
    }
    #[cfg(target_os = "macos")]
    {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)?
            .as_secs();
        ensure!(
            std::process::Command::new("/usr/bin/xattr")
                .args([
                    "-w",
                    "com.apple.quarantine",
                    &format!("0081;{stamp:x};Lantern;")
                ])
                .arg(temp.path())
                .status()?
                .success(),
            "Could not apply quarantine"
        );
    }
    let path = dir.join(&offer.name);
    temp.persist_noclobber(&path)
        .context("Could not save update. Check for an existing installer.")?;
    Ok(path)
}
impl Updater {
    pub fn start(&mut self, proxy: Proxy, download: bool) -> Result<()> {
        if self.busy {
            return Ok(());
        }
        let offer = if download {
            Some(self.offer.clone().context("Check for updates first")?)
        } else {
            self.offer = None;
            None
        };
        self.folder = None;
        std::thread::Builder::new()
            .name("lantern-updates".into())
            .spawn(move || {
                let result = (|| -> Result<Event> {
                    if let Some(o) = offer {
                        let dir = super::settings::downloads(&V::Null)?;
                        let response = get(&format!("downloads/{}/{}", o.version, o.name), 120)?;
                        Ok(Event::Saved(stage(&dir, &o, response.into_reader())?))
                    } else {
                        check()
                    }
                })();
                let event=result.unwrap_or_else(|err| {
   eprintln!("Update failed: {err}");
   let reason = if download {
    "Could not verify or save the installer. Check the connection, space and existing file."
   } else {
    "Could not check GitHub. Try again later."
   };
   Event::Failed(reason.into())
 });
                let _ = proxy.send_event(Msg::Update(Box::new(event)));
            })?;
        self.busy = true;
        Ok(())
    }
    pub fn finish(&mut self, event: Event) -> V {
        self.busy = false;
        match event {
            Event::Checked(Some(o)) => {
                let v = json!(["update", "available", o.version, o.size]);
                self.offer = Some(o);
                v
            }
            Event::Checked(None) => json!(["update", "current"]),
            Event::Saved(path) => {
                self.folder = path.parent().map(Path::to_owned);
                self.offer = None;
                json!([
                    "update",
                    "saved",
                    path.file_name().unwrap_or_default().to_string_lossy()
                ])
            }
            Event::Failed(s) => json!(["update", "error", s]),
        }
    }
    pub fn reveal(&self) -> Result<()> {
        let dir = self.folder.as_ref().context("No saved update")?;
        ensure!(dir.is_dir(), "Missing download folder");
        super::files::launch(dir)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn validates_versions_and_installer() {
        let mut m = json!({"version":"3.10.0","windows":{"size":3,"sha256":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}});
        m["macos"] = m["windows"].clone();
        let o = parse(&m, "3.9.9", "windows").unwrap().unwrap();
        assert!(parse(&m, "3.10.0", "windows").unwrap().is_none());
        assert!(parse(&m, "4.0.0", "windows").unwrap().is_none());
        assert!(parse(&m, "3.8.2", "macos")
            .unwrap()
            .unwrap()
            .name
            .ends_with(".dmg"));
        let d = tempfile::tempdir().unwrap();
        for body in ["ab", "abcx", "xxx"] {
            assert!(stage(d.path(), &o, body.as_bytes()).is_err());
        }
        assert_eq!(std::fs::read_dir(d.path()).unwrap().count(), 0);
        let file = stage(d.path(), &o, &b"abc"[..]).unwrap();
        assert!(stage(d.path(), &o, &b"abc"[..]).is_err());
        assert_eq!(std::fs::read(file).unwrap(), b"abc");
        for bad in ["../../../", "3.10.0/evil", "03.10.0", "3.10.0.1"] {
            m["version"] = json!(bad);
            assert!(parse(&m, "3.8.2", "windows").is_err());
        }
    }
}

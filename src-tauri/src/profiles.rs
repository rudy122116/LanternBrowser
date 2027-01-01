// Local identities and site launchers. Only opaque IDs cross the command line.
use super::{json, settings, V};
use anyhow::{ensure, Context, Result};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

pub struct Session {
    base: PathBuf,
    pub root: PathBuf,
    pub id: String,
    pub name: String,
    pub app: Option<V>,
    _lock: Option<fs::File>,
}
fn key() -> Result<String> {
    let mut bytes = [0u8; 16];
    getrandom::getrandom(&mut bytes).map_err(|_| anyhow::anyhow!("Random source unavailable"))?;
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}
fn valid(id: &str) -> bool {
    id.len() == 32
        && id
            .bytes()
            .all(|b| b.is_ascii_digit() || matches!(b, b'a'..=b'f'))
}
fn label(s: &str) -> Result<&str> {
    let s = s.trim();
    ensure!(
        (1..=42).contains(&s.chars().count())
            && !s
                .chars()
                .any(|c| c.is_control()
                    || matches!(c,'\u{202a}'..='\u{202e}'|'\u{2066}'..='\u{2069}')),
        "Choose a name of 1–42 characters"
    );
    Ok(s)
}
fn site(raw: &str) -> Result<String> {
    let mut u = url::Url::parse(raw)?;
    ensure!(
        u.scheme() == "https"
            && u.host_str().is_some()
            && u.username().is_empty()
            && u.password().is_none(),
        "Only HTTPS sites without embedded credentials can be installed"
    );
    u.set_query(None);
    u.set_fragment(None);
    ensure!(u.as_str().len() <= 2048, "Site address is too long");
    Ok(u.to_string())
}
fn supported() -> bool {
    static CHECK: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *CHECK.get_or_init(platform_support)
}
fn platform_support() -> bool {
    #[cfg(target_os = "macos")]
    return Command::new("/usr/bin/sw_vers")
        .arg("-productVersion")
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .and_then(|v| v.trim().split('.').next()?.parse::<u32>().ok())
        .is_some_and(|v| v >= 14);
    #[cfg(not(target_os = "macos"))]
    true
}
fn directory(base: &Path, id: &str) -> Result<(PathBuf, String)> {
    if id == "default" {
        return Ok((base.to_owned(), "Default".into()));
    }
    ensure!(
        valid(id) && supported(),
        "Named profiles require macOS 14 or newer on Mac"
    );
    let dir = base.join("profiles").join(id);
    let meta = settings::read(&dir.join("identity.json"))?;
    let name = label(meta["name"].as_str().context("Unknown profile")?)?;
    Ok((dir, name.into()))
}
fn lock(root: &Path) -> Result<fs::File> {
    let file = fs::OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(false)
        .open(root.join("window.lock"))?;
    file.try_lock()
        .context("This profile is already open. Switch to its window.")?;
    Ok(file)
}
fn entries(root: &Path) -> Vec<String> {
    let mut ids = vec![];
    if let Ok(files) = fs::read_dir(root) {
        for entry in files.flatten() {
            if let Some(id) = entry.file_name().to_str().filter(|s| valid(s)) {
                ids.push(id.to_owned());
            }
        }
    }
    ids.sort();
    ids
}
impl Session {
    pub fn start(private: bool) -> Result<Self> {
        let base = settings::directory()?;
        let option = |prefix: &str| {
            std::env::args_os()
                .skip(1)
                .find_map(|s| s.to_str()?.strip_prefix(prefix).map(String::from))
        };
        let id = option("--profile=").unwrap_or_else(|| "default".into());
        let (root, name) = directory(&base, &id)?;
        let app = option("--app=")
            .map(|key| read_app(&root, &key))
            .transpose()?;
        ensure!(
            !private || app.is_none(),
            "Site apps require a regular profile"
        );
        let guard = if private || app.is_some() {
            None
        } else {
            Some(lock(&root)?)
        };
        Ok(Self {
            base,
            root,
            id,
            name,
            app,
            _lock: guard,
        })
    }
    pub fn store<'a>(&self, b: wry::WebViewBuilder<'a>) -> wry::WebViewBuilder<'a> {
        #[cfg(target_os = "macos")]
        if self.id != "default" {
            use wry::WebViewBuilderExtDarwin;
            let mut uuid = [0u8; 16];
            for (i, b) in uuid.iter_mut().enumerate() {
                *b = u8::from_str_radix(&self.id[2 * i..2 * i + 2], 16)
                    .expect("validated profile id");
            }
            return b.with_data_store_identifier(uuid);
        }
        b
    }
    fn profiles(&self) -> Vec<V> {
        let mut list = vec![json!({"id":"default","name":"Default"})];
        for id in entries(&self.base.join("profiles")) {
            if let Ok((_, name)) = directory(&self.base, &id) {
                list.push(json!({"id":id,"name":name}));
            }
        }
        list
    }
    fn spawn(&self, profile: &str, app: Option<&str>) -> Result<()> {
        let (root, _) = directory(&self.base, profile)?;
        let mut cmd = Command::new(std::env::current_exe()?);
        cmd.arg(format!("--profile={profile}"));
        if let Some(id) = app {
            read_app(&root, id)?;
            cmd.arg(format!("--app={id}"));
        } else {
            drop(lock(&root)?);
        }
        let mut child = cmd.spawn()?;
        std::thread::spawn(move || {
            let _ = child.wait();
        });
        Ok(())
    }
    pub fn command(&self, args: &V, active: &str) -> Result<V> {
        let cmd = args[1].as_str().unwrap_or("");
        let param = args[2].as_str().unwrap_or("");
        let mut message = String::new();
        match cmd {
            "list" => {}
            "create" | "rename" => {
                ensure!(
                    supported(),
                    "Named profiles require macOS 14 or later on Mac"
                );
                let name = label(param)?;
                let profiles = self.profiles();
                ensure!(
                    !profiles
                        .iter()
                        .any(|p| p["name"].as_str().unwrap_or("").to_lowercase()
                            == name.to_lowercase()),
                    "That profile name is taken"
                );
                let dir = if cmd == "rename" {
                    ensure!(
                        self.id != "default",
                        "The default profile cannot be renamed"
                    );
                    self.root.clone()
                } else {
                    ensure!(profiles.len() < 32, "Profile limit reached");
                    let dir = self.base.join("profiles").join(key()?);
                    fs::create_dir_all(&dir)?;
                    dir
                };
                settings::save(&dir.join("identity.json"), &json!({"name":name}))?;
                message = if cmd == "create" {
                    "Profile created. Choose Open to use it."
                } else {
                    "Profile renamed."
                }
                .into();
            }
            "switch" => {
                self.spawn(param, None)?;
                message = "Opening profile…".into();
            }
            "launch" => {
                self.spawn(&self.id, Some(param))?;
                message = "Opening app…".into();
            }
            "install" => {
                let name = label(param)?;
                let url = site(active)?;
                ensure!(
                    args[3].as_str() == Some(url.as_str()),
                    "The address changed. Review it again."
                );
                let list = self.apps();
                ensure!(list.len() < 100, "App limit reached");
                ensure!(
                    !list.iter().any(|a| a["url"] == url),
                    "Already installed in this profile"
                );
                let id = key()?;
                let dir = self.root.join("apps").join(&id);
                fs::create_dir_all(&dir)?;
                let file = dir.join("site.json");
                settings::save(&file, &json!({"name":name,"url":url,"id":id}))?;
                let path = shortcut(name, &id)?;
                if let Err(e) = install(&path, &self.id, &id) {
                    eprintln!("Shortcut unavailable: {e}");
                    message = "Installed in Lantern. System shortcut unavailable.".into();
                } else {
                    message = "Installed. Choose Open to launch your app.".into();
                }
            }
            "remove" => {
                let app = read_app(&self.root, param)?;
                let path = shortcut(app["name"].as_str().unwrap(), param)?;
                if path.exists() {
                    #[cfg(target_os = "macos")]
                    {
                        ensure!(
                            fs::read_to_string(path.join("Contents/LanternSite"))? == param,
                            "Unrecognized launcher"
                        );
                        fs::remove_dir_all(path)?;
                    }
                    #[cfg(not(target_os = "macos"))]
                    fs::remove_file(path)?;
                }
                let dir = self.root.join("apps").join(param);
                fs::remove_file(dir.join("site.json"))?;
                let _ = fs::remove_dir(dir);
                message = "App removed. Site data was kept.".into();
            }
            _ => anyhow::bail!("Unknown profile action"),
        }
        Ok(
            json!(["libraryState",{"profiles":self.profiles(),"apps":self.apps(),"canCreate":supported(),"message":message}]),
        )
    }
    fn apps(&self) -> Vec<V> {
        entries(&self.root.join("apps"))
            .iter()
            .filter_map(|id| read_app(&self.root, id).ok())
            .collect()
    }
}
fn read_app(root: &Path, id: &str) -> Result<V> {
    ensure!(valid(id), "Invalid application ID");
    let app = settings::read(&root.join("apps").join(id).join("site.json"))?;
    ensure!(app["id"] == id, "Unknown site app");
    let name = label(app["name"].as_str().context("Missing app name")?)?;
    let url = site(app["url"].as_str().context("Missing address")?)?;
    Ok(json!({"id":id,"name":name,"url":url}))
}
fn shortcut(name: &str, id: &str) -> Result<PathBuf> {
    let safe: String = name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || " ._-".contains(c) {
                c
            } else {
                '_'
            }
        })
        .collect();
    let user = directories::BaseDirs::new().context("Missing user directory")?;
    #[cfg(windows)]
    let (dir, ext) = (
        user.data_dir()
            .join("Microsoft/Windows/Start Menu/Programs/Lantern/Apps"),
        "lnk",
    );
    #[cfg(target_os = "macos")]
    let (dir, ext) = (user.home_dir().join("Applications/Lantern Apps"), "app");
    #[cfg(target_os = "linux")]
    let (dir, ext) = (user.data_dir().join("applications"), "desktop");
    ensure!(valid(id), "Invalid application ID");
    Ok(dir.join(format!("{safe} - Lantern {}.{ext}", &id[..8])))
}
fn install(path: &Path, profile: &str, id: &str) -> Result<()> {
    ensure!(
        valid(id) && (profile == "default" || valid(profile)),
        "Invalid launcher"
    );
    fs::create_dir_all(path.parent().unwrap())?;
    ensure!(!path.exists(), "Launcher already exists");
    let args = format!("--profile={profile} --app={id}");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let shell = PathBuf::from(std::env::var_os("SystemRoot").context("No Windows directory")?)
            .join("System32/WindowsPowerShell/v1.0/powershell.exe");
        let result=Command::new(shell).creation_flags(0x08000000).env("LANTERN_LINK",path).env("LANTERN_PROGRAM",std::env::current_exe()?).env("LANTERN_ARGS",args)
            .args(["-NoProfile","-NonInteractive","-Command",r#"$ErrorActionPreference='Stop'; $link=(New-Object -ComObject WScript.Shell).CreateShortcut($env:LANTERN_LINK); $link.TargetPath=$env:LANTERN_PROGRAM; $link.Arguments=$env:LANTERN_ARGS; $link.Save()"#]).status()?;
        ensure!(
            result.success() && path.is_file(),
            "Could not create Start menu entry"
        );
    }
    #[cfg(target_os = "macos")]
    {
        let script =
            format!(r#"do shell script "/usr/bin/open -n -b org.lantern.browser --args {args}""#);
        ensure!(
            Command::new("/usr/bin/osacompile")
                .arg("-o")
                .arg(path)
                .arg("-e")
                .arg(script)
                .status()?
                .success(),
            "Could not create app"
        );
        fs::write(path.join("Contents/LanternSite"), id)?;
        ensure!(
            Command::new("/usr/bin/codesign")
                .args(["--force", "--sign", "-"])
                .arg(path)
                .status()?
                .success(),
            "Could not sign local launcher"
        );
    }
    #[cfg(target_os = "linux")]
    {
        let exe = std::env::current_exe()?;
        let exe = exe.to_str().context("Invalid executable path")?;
        ensure!(
            !exe.contains(['"', '\n', '\r', '\\', '`', '$', '%']),
            "Unsupported shortcut path"
        );
        let name = path.file_stem().unwrap().to_string_lossy();
        fs::write(path,format!("[Desktop Entry]\nType=Application\nName={name}\nExec=\"{exe}\" {args}\nIcon=web-browser\nTerminal=false\n"))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn boundaries_and_names() -> Result<()> {
        let d = tempfile::tempdir()?;
        let root = d.path().to_owned();
        let id = key()?;
        assert!(valid(&id));
        assert!(directory(&root, "../other").is_err());
        assert!(read_app(&root, "../../profile").is_err());
        assert!(label("   ").is_err());
        assert!(label("evil\u{202e}app").is_err());
        assert!(label("Własny profil").is_ok());
        let guard = lock(&root)?;
        assert!(lock(&root).is_err());
        drop(guard);
        let s = Session {
            base: root.clone(),
            root: root.clone(),
            name: "Default".into(),
            id: "default".into(),
            app: None,
            _lock: Some(lock(&root)?),
        };
        if supported() {
            let data = s.command(&json!([null, "create", "School"]), "")?;
            let school = data[1]["profiles"][1]["id"].as_str().unwrap();
            let (dir, name) = directory(&root, school)?;
            assert_eq!(name, "School");
            assert_ne!(root, dir);
            settings::save(&dir.join("state.json"), &json!({"note":"school"}))?;
            assert!(!root.join("state.json").exists());
            assert!(s.command(&json!([null, "create", "school"]), "").is_err());
        }
        assert!(s
            .command(
                &json!([null, "install", "Other", "https://unrelated.test/"]),
                "https://example.test/"
            )
            .is_err());
        assert!(s.apps().is_empty());
        Ok(())
    }
    #[test]
    fn site_app_records_are_scoped() -> Result<()> {
        for u in [
            "file:///etc/hosts",
            "javascript:evil()",
            "http://example.test",
            "https://a:b@site.test/",
        ] {
            assert!(site(u).is_err());
        }
        let d = tempfile::tempdir()?;
        let id = key()?;
        let root = d.path().join("first");
        let dir = root.join("apps").join(&id);
        fs::create_dir_all(&dir)?;
        settings::save(
            &dir.join("site.json"),
            &json!({"id":id,"name":"Notes","url":"https://EXAMPLE.test/editor?token=redacted#secret"}),
        )?;
        assert_eq!(read_app(&root, &id)?["url"], "https://example.test/editor");
        assert!(read_app(&d.path().join("other"), &id).is_err());
        assert!(shortcut("test/../../oops", &id)?.file_name().is_some());
        Ok(())
    }
}

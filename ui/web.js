// Session-only aggregates bound both memory and the lifetime of the report.
const reportSites = new Set(),
  protectedSites = new Set(),
  reportHits = new Map();
function resetReport() {
  reportSites.clear();
  protectedSites.clear();
  reportHits.clear();
  updateReport();
}
function reportVisit(t, url) {
  if (!p.shieldDetails || !rememberUrl(url) || !url) return;
  const h = host(url);
  if (h && reportSites.size < 512) reportSites.add(h);
}
function reportHit(t, name, n) {
  if (
    !p.shieldDetails ||
    !t.url ||
    !name ||
    name === "Pop-up" ||
    !rememberUrl(t.url)
  )
    return;
  const h = host(t.url);
  if (!h) return;
  if (reportSites.size < 512) reportSites.add(h);
  if (reportSites.has(h)) protectedSites.add(h);
  if (reportHits.size < 512 || reportHits.has(name))
    reportHits.set(name, (reportHits.get(name) || 0) + n);
}
function reportValues() {
  let most = "",
    count = 0;
  for (const [name, n] of reportHits)
    if (n > count) {
      count = n;
      most = name;
    }
  return (
    '<div class="reportStat"><span>' +
    tr("Blocked hosts") +
    "</span><strong>" +
    reportHits.size +
    '</strong></div><div class="reportStat"><span>' +
    tr("Sites with blocked requests") +
    "</span><strong>" +
    (reportSites.size
      ? Math.round((100 * protectedSites.size) / reportSites.size) + "%"
      : "—") +
    '</strong></div><div class="reportStat"><span>' +
    (most ? "Most blocked host" : "Privacy activity") +
    "</span><strong>" +
    esc(
      most
        ? most +
            " · " +
            count.toLocaleString(document.documentElement.lang) +
            " blocked"
        : p.shieldDetails
          ? db.today.toLocaleString(document.documentElement.lang) +
            tr(" requests blocked today")
          : "Host details are off",
    ) +
    "</strong></div>"
  );
}
function updateReport() {
  const el = $("#reportStats");
  if (el) el.innerHTML = reportValues();
}

// An original, portable seed index. Titles, addresses and descriptions are data,
// never scripts. New articles arrive independently of searches from the Rust feed reader.
const privateWeb = (() => {
  const seed = `
Photos
Alpine lake|images.unsplash.com/photo-1470770841072-f978cf4d019e|Mountain lake, reflections and a cabin. Landscape nature wallpaper.
Aurora|images.unsplash.com/photo-1483347756197-71ef80e95f73|Northern lights in the night sky. Nature and space wallpaper.
Architecture|images.unsplash.com/photo-1511818966892-d7d671e672a2|Minimal architecture, geometric lines and abstract urban design.
The Blue Marble|images.nasa.gov/details/AS17-148-22727|Earth from Apollo 17. NASA space photography.
Earthrise|images.nasa.gov/details/AS08-14-2383|Earth above the Moon on Apollo 8. NASA space photography.
Apollo 11 on the Moon|images.nasa.gov/details/AS11-40-5903|Buzz Aldrin on the lunar surface. NASA space photography.
Hubble image gallery|science.nasa.gov/mission/hubble/multimedia/images/|Space images of galaxies, nebulae and stars from the Hubble telescope.
Webb images|science.nasa.gov/mission/webb/multimedia/images/|Space photography from the James Webb Space Telescope.
ESA image gallery|www.esa.int/ESA_Multimedia/Images|European Space Agency images of Earth and space missions.
Mars rover photos|mars.nasa.gov/mars2020/multimedia/raw-images/|Pictures from the Perseverance rover on Mars.
National parks|www.nps.gov/subjects/photography/index.htm|Outdoor photography and landscapes from US national parks.
NASA Image of the Day|www.nasa.gov/image-of-the-day/|Space, planets and Earth photography.
Videos
Apollo 11 • NASA|www.youtube.com/watch?v=S9HdPi9Ikhk|Moon landing footage from the Apollo 11 mission. Space history.
Big Buck Bunny|www.youtube.com/watch?v=YE7VzlLtp-4|Blender animation short film.
Sintel|www.youtube.com/watch?v=eRsGyueVLvQ|Blender fantasy animation short film.
Tears of Steel|www.youtube.com/watch?v=R6MlUcmOul8|A Blender science fiction short film with visual effects.
Spring|www.youtube.com/watch?v=WhWc3b3KhnY|Blender short film about a shepherd girl and her dog.
Blender Studio films|studio.blender.org/films/|Open movie projects, animation and production breakdowns.
NASA+|plus.nasa.gov/|NASA space documentaries and live mission coverage.
ESA videos|www.esa.int/ESA_Multimedia/Videos|Space missions and science videos.
Khan Academy|www.youtube.com/@khanacademy/videos|Math and science education lessons.
TED-Ed|www.youtube.com/@TEDEd/videos|Animated educational films on history, nature and science.
MIT OpenCourseWare lectures|www.youtube.com/@mitocw/videos|University lectures in science, math and engineering.
Rust conference videos|www.youtube.com/@RustVideos/videos|Rust language videos and conference talks.
CS50|www.youtube.com/@cs50/videos|Computer science courses from Harvard.
Python • PyCon US|www.youtube.com/@PyConUS/videos|Python programming talks and tutorials.
Computerphile|www.youtube.com/@Computerphile/videos|Computing, software and hardware videos.
Shopping
MacBook Air|www.apple.com/shop/buy-mac/macbook-air|Apple Mac laptop computers. Choose a model and configuration.
MacBook Pro|www.apple.com/shop/buy-mac/macbook-pro|Apple Mac laptop computers for creative work.
Apple iPhone|www.apple.com/shop/buy-iphone|Apple mobile phones, models and configurations.
Apple iPad|www.apple.com/shop/buy-ipad|Tablets, accessories and models.
AirPods|www.apple.com/airpods/|Apple wireless headphones and earbuds.
Apple Watch|www.apple.com/watch/|Watches and wearable accessories.
Framework Laptop|frame.work/|Modular laptop computers, replacement parts and accessories.
ThinkPad|www.lenovo.com/us/en/c/laptops/thinkpad/|Lenovo laptop computers.
Microsoft Surface|www.microsoft.com/en-us/surface|Windows laptops and tablets.
Raspberry Pi 5|www.raspberrypi.com/products/raspberry-pi-5/|Single board computer for software and hardware projects.
Raspberry Pi Pico|www.raspberrypi.com/products/raspberry-pi-pico/|Microcontroller boards and technical specifications.
Arduino UNO R4 WiFi|store.arduino.cc/products/uno-r4-wifi|Microcontroller board for electronics projects.
Adafruit|www.adafruit.com/|Maker electronics, sensors, displays and accessories.
Mechanical keyboards|www.keychron.com/collections/all-keyboards|Keychron keyboards for Windows and Mac.
Logitech keyboards|www.logitech.com/en-us/products/keyboards.html|Computer keyboards and accessories.
Logitech mice|www.logitech.com/en-us/products/mice.html|Wireless and wired computer mice.
Sony headphones|electronics.sony.com/audio/headphones/c/all-headphones|Audio headphones and wireless earbuds.
Nintendo Switch|www.nintendo.com/us/gaming-systems/switch/|Game console hardware.
Steam Deck|www.steamdeck.com/|Handheld gaming PC and accessories.
LEGO space|www.lego.com/en-us/categories/space|Space sets, rockets and model spacecraft.
Books|bookshop.org/|Books and independent bookstores.
Maps
OpenStreetMap Wiki|wiki.openstreetmap.org/|Geography, navigation and mapping guides.
NASA Worldview|worldview.earthdata.nasa.gov/|Space satellite maps, Earth imagery and weather layers.
OpenRailwayMap|www.openrailwaymap.org/|Train routes and rail networks around the world.
OpenSeaMap|www.openseamap.org/|Nautical maps of coasts and ports.
OpenTopoMap|opentopomap.org/|Topographic terrain maps for hiking and outdoor travel.
Books
Project Gutenberg books|www.gutenberg.org/ebooks/|Free public domain books and ebooks.
Open Library collections|openlibrary.org/collections|Fiction, literature and history book collections.
Standard Ebooks|standardebooks.org/ebooks|Public domain literature in ebook formats.
Rust by Example|doc.rust-lang.org/rust-by-example/|Learn Rust programming with runnable examples.
The Python Language Reference|docs.python.org/3/reference/|Python programming language reference.
Web
Wikipedia|en.wikipedia.org/|A free encyclopedia of history, science, art and culture.
Wikipedia • Polski|pl.wikipedia.org/|Wolna encyklopedia po polsku. Historia, nauka i kultura.
Wiktionary|en.wiktionary.org/|Definitions, pronunciation and translations in many languages.
Wikimedia Commons|commons.wikimedia.org/|Openly licensed photos, illustrations, audio and video.
Internet Archive|archive.org/|An online library of books, software, movies and historical media.
Wayback Machine|web.archive.org/|Look up archived snapshots of websites.
OpenStreetMap|www.openstreetmap.org/|Explore world maps, locations, roads, trails and directions.
Google Maps|maps.google.com/|Maps, satellite images and public transport directions.
Wikivoyage|en.wikivoyage.org/|Travel guides for cities, countries and regions.
YouTube|www.youtube.com/|Watch videos, channels, livestreams and tutorials.
Reddit|www.reddit.com/|Communities, news, discussions and answers.
Discord|discord.com/|Voice and text chat for communities and friends.
Signal|signal.org/|Private messaging, voice calls and desktop downloads.
WhatsApp Web|web.whatsapp.com/|Use WhatsApp messaging on desktop.
Telegram Web|web.telegram.org/|Open Telegram conversations in the browser.
Mastodon|joinmastodon.org/|Explore a decentralized social network.
Bluesky|bsky.app/|Social networking, posts and communities.
Instagram|www.instagram.com/|Photo and video sharing.
Facebook|www.facebook.com/|Groups, social networking and messages.
LinkedIn|www.linkedin.com/|Professional networking and jobs.
X|x.com/|Public updates and discussions, formerly Twitter.
Gmail|mail.google.com/|Google email and inbox.
Google Drive|drive.google.com/|Cloud storage, files and shared documents.
Google Docs|docs.google.com/|Write and edit documents online.
Google Translate|translate.google.com/|Translate words, documents and pages.
DeepL|www.deepl.com/|Text translation and language tools.
Proton Mail|mail.proton.me/|Encrypted email and inbox.
Outlook|outlook.live.com/|Microsoft webmail and calendar.
iCloud|www.icloud.com/|Apple photos, notes and cloud files.
Apple|www.apple.com/|Mac, iPhone, iPad and Apple products.
Apple Support|support.apple.com/|Mac, iOS and device documentation.
Microsoft|www.microsoft.com/|Windows, Office and Surface products.
Microsoft Support|support.microsoft.com/|Windows, Edge, Office and device support.
Firefox|www.mozilla.org/firefox/|Mozilla desktop and mobile web browser downloads.
Chromium|www.chromium.org/|The open source browser project behind Chrome and other browsers.
Brave|brave.com/|Privacy-focused desktop and mobile browser.
ChatGPT|chatgpt.com/|Chat with OpenAI’s AI assistant.
OpenAI|openai.com/|Artificial intelligence research and product information.
Claude|claude.ai/|Anthropic’s AI assistant.
Hugging Face|huggingface.co/|Machine learning models and datasets.
Steam|store.steampowered.com/|PC games, software and community reviews.
itch.io|itch.io/|Independent video games and creative projects.
Twitch|www.twitch.tv/|Live streaming, gaming and creators.
Spotify|open.spotify.com/|Music, albums, playlists and podcasts.
Netflix|www.netflix.com/|Movies, television and streaming.
IMDb|www.imdb.com/|Film and TV casts, reviews and release information.
Figma|www.figma.com/|Collaborative interface design and prototyping.
Canva|www.canva.com/|Graphic design, photos and presentation tools.
Unsplash|unsplash.com/|Photography and high-resolution wallpapers.
Pexels|www.pexels.com/|Stock images and videos.
Blender|www.blender.org/|Open source 3D modeling, animation and rendering.
Krita|krita.org/|Digital illustration and painting software.
VLC|www.videolan.org/vlc/|Open source video and audio player.
OBS Studio|obsproject.com/|Screen recording and live video streaming.
Code
Lantern Browser|github.com/rudy122116/LanternBrowser|Rust desktop browser source, downloads and release notes.
Rust|rust-lang.org/|The Rust programming language for fast, memory-safe software.
The Rust Programming Language|doc.rust-lang.org/book/|Learn Rust from the official book, with tutorials and examples.
Rust • Getting started|rust-lang.org/learn/get-started/|Install the Rust toolchain, rustup and Cargo.
Understanding ownership in Rust|doc.rust-lang.org/book/ch04-00-understanding-ownership.html|Learn borrowing, references and slices in Rust.
Rust standard library|doc.rust-lang.org/std/|API documentation for standard types, collections and functions.
The Cargo Book|doc.rust-lang.org/cargo/|Build and manage Rust projects, dependencies and workspaces.
crates.io|crates.io/|Rust packages, libraries and dependency versions.
Docs.rs|docs.rs/|Browse Rust crate documentation and examples.
Servo|servo.org/|An experimental web browser rendering engine written in Rust.
Servo source|github.com/servo/servo|Rust browser engine implementation and development.
Tauri|v2.tauri.app/|Build native desktop and mobile applications with Rust and web technologies.
Wry|github.com/tauri-apps/wry|Cross-platform WebView library for Rust desktop applications.
WebKit|webkit.org/|The open source browser rendering engine used by many web views.
Microsoft Edge WebView2|developer.microsoft.com/microsoft-edge/webview2/|Embed web content in native Windows apps and download the runtime.
GitHub|github.com/|Open source projects, code hosting, repositories and pull requests.
GitHub Docs|docs.github.com/|Guides to Git, GitHub Actions, issues and releases.
Git|git-scm.com/|Distributed version control, downloads and the Pro Git book.
GitLab|gitlab.com/|Code collaboration and continuous integration.
Stack Overflow|stackoverflow.com/|Developer questions and programming answers.
MDN Web Docs|developer.mozilla.org/en-US/|Browser APIs, HTML, CSS and JavaScript reference.
MDN • JavaScript|developer.mozilla.org/en-US/docs/Web/JavaScript|Learn JavaScript syntax, functions, arrays and objects.
MDN • CSS|developer.mozilla.org/en-US/docs/Web/CSS|Style web pages with CSS layout, flexbox, grid and animation.
MDN • HTML|developer.mozilla.org/en-US/docs/Web/HTML|HTML elements, forms, attributes and web documents.
MDN • Fetch API|developer.mozilla.org/en-US/docs/Web/API/Fetch_API|Use JavaScript to make HTTP requests and read responses.
MDN • HTTP|developer.mozilla.org/en-US/docs/Web/HTTP|Headers, methods, caching and response status codes.
W3C|www.w3.org/|Open standards for the web and accessibility.
Web accessibility|www.w3.org/WAI/|WCAG resources and accessible web design.
JavaScript.info|javascript.info/|Modern JavaScript tutorials and browser programming examples.
TypeScript|www.typescriptlang.org/|JavaScript with types, a handbook and an online playground.
Python|www.python.org/|Python programming language downloads and community.
Python documentation|docs.python.org/3/|Standard library, language reference and tutorials.
The Python Tutorial|docs.python.org/3/tutorial/|Learn Python programming with examples and exercises.
PyPI|pypi.org/|The Python Package Index for libraries and tools.
Go|go.dev/|The Go programming language, tutorials and tools.
C++ reference|en.cppreference.com/|C and C++ language and library documentation.
Java|dev.java/|Java language tutorials and developer resources.
Swift|www.swift.org/|The Swift programming language for Apple and other platforms.
Apple Developer|developer.apple.com/|SwiftUI, macOS, iOS and Xcode developer documentation.
Microsoft Learn|learn.microsoft.com/|Windows, C#, .NET and cloud development tutorials.
Visual Studio Code|code.visualstudio.com/|Download the editor and learn about extensions and debugging.
Node.js|nodejs.org/|Server-side JavaScript runtime downloads and documentation.
npm|www.npmjs.com/|Packages and command-line tools for Node.js and JavaScript.
React|react.dev/|Build user interfaces with JavaScript components and hooks.
Vue|vuejs.org/|A progressive JavaScript framework for interfaces.
Svelte|svelte.dev/|Build web interfaces with a component compiler.
Vite|vite.dev/|Development server and frontend build tooling.
Tailwind CSS|tailwindcss.com/|Utility classes and responsive design documentation.
SQLite|sqlite.org/|Embedded SQL database documentation.
PostgreSQL|www.postgresql.org/|Relational database downloads and SQL documentation.
Docker|www.docker.com/|Build and run applications in containers.
Kubernetes|kubernetes.io/|Container deployment and orchestration documentation.
Linux kernel|www.kernel.org/|Linux source code and releases.
Ubuntu|ubuntu.com/|Linux desktop and server downloads.
ArchWiki|wiki.archlinux.org/|Linux system administration and troubleshooting guides.
Godot|godotengine.org/|An open source game engine for 2D and 3D projects.
Unity|unity.com/|Game engine and interactive 3D development tools.
Unreal Engine|www.unrealengine.com/|Game development, graphics and real-time 3D rendering.
Playwright|playwright.dev/|Test web applications across multiple browsers.
Speedometer 3.1|browserbench.org/Speedometer3.1/|Measure browser responsiveness with a web performance benchmark.
Science
NASA|www.nasa.gov/|Space exploration, astronauts, missions and research.
NASA Science|science.nasa.gov/|Discover planets, Earth, the solar system and the universe.
Solar System|science.nasa.gov/solar-system/|Explore planets and moons orbiting the Sun.
Mars|science.nasa.gov/mars/|The red planet, its moons and Mars rover missions.
Earth|science.nasa.gov/earth/|Satellite observations of weather, climate and oceans.
James Webb Space Telescope|science.nasa.gov/mission/webb/|NASA infrared astronomy, space images and galaxies.
Black holes|science.nasa.gov/universe/black-holes/|Learn about gravity, event horizons and stars.
Astronomy Picture of the Day|apod.nasa.gov/apod/astropix.html|A daily space photograph with an explanation.
European Space Agency|www.esa.int/|European space missions, science and Earth observation.
CERN|home.cern/|Particle physics and the Large Hadron Collider.
Nature|www.nature.com/|Science research, journals and reporting.
Science|www.science.org/|Scientific journals and research news.
arXiv|arxiv.org/|Open research papers in physics, mathematics and computer science.
Our World in Data|ourworldindata.org/|Charts and datasets on population, energy, health and climate.
NOAA|www.noaa.gov/|Oceans, atmosphere, weather forecasts and climate science.
Open-Meteo|open-meteo.com/|Weather forecasts and open data.
Desmos|www.desmos.com/calculator|Interactive graphing calculator for math and algebra.
GeoGebra|www.geogebra.org/|Interactive geometry, algebra and mathematics tools.
Khan Academy|www.khanacademy.org/|Free courses in mathematics, computer science and more.
MIT OpenCourseWare|ocw.mit.edu/|Free university lectures, notes and course materials.
PhET simulations|phet.colorado.edu/|Interactive physics, math and science learning.
Culture
Project Gutenberg|www.gutenberg.org/|Free ebooks and public domain literature.
Open Library|openlibrary.org/|Book catalog and digital library.
Library of Congress|www.loc.gov/|Historical collections, books, photographs and maps.
The Metropolitan Museum of Art|www.metmuseum.org/|Explore art collections, exhibitions and history.
Smithsonian|www.si.edu/|Museums, history, art and science collections.
Europeana|www.europeana.eu/|European art and cultural heritage collections.
Polona|polona.pl/|Polska biblioteka cyfrowa. Książki, historia i sztuka.
Wolne Lektury|wolnelektury.pl/|Polskie książki, lektury szkolne i audiobooki.
Słownik języka polskiego|sjp.pwn.pl/|Polski słownik, ortografia i znaczenia wyrazów.
Duolingo|www.duolingo.com/|Practice language learning with short lessons.
News
BBC News|www.bbc.com/news|World news, current events and international reporting.
Reuters|www.reuters.com/|World news, business and technology reporting.
Associated Press|apnews.com/|News coverage and photojournalism.
The Guardian|www.theguardian.com/|World news, culture and opinion.
MIT News|news.mit.edu/|University research and technology news.
Hacker News|news.ycombinator.com/|Software development, technology and startup discussions.
Ars Technica|arstechnica.com/|Technology, computer science and hardware news.
The Verge|www.theverge.com/|Technology and consumer electronics news.
Electronic Frontier Foundation|www.eff.org/|Digital privacy and online rights news.
Polska Agencja Prasowa|www.pap.pl/|Wiadomości z Polski i ze świata.
`;
  const verticals = [
    "All",
    "Photos",
    "Videos",
    "Shopping",
    "News",
    "Maps",
    "Books",
  ];
  let vocabulary = [],
    thumbnails,
    imported = [],
    packName = "",
    importSeq = 0;
  let docs,
    postings,
    status = {},
    updating = false,
    nextCheck = Infinity;
  const norm = (s) =>
    s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/ł/g, "l");
  const words = (s) => norm(s).match(/[\p{L}\p{N}]+(?:\+\+|#)?/gu) || [];
  const aliases = {
    programowanie: "programming",
    przegladarka: "browser",
    jezyk: "language",

    wiadomosci: "news",
    muzyka: "music",
    ksiazki: "books",
    szukaj: "search",
    js: "javascript",
    ts: "typescript",
    docs: "documentation",
    coding: "programming",
    films: "movies",
    yt: "youtube",
    gh: "github",
    fotografie: "photos",
    gra: "games",
    video: "videos",
    film: "videos",
    filmy: "videos",
    wideo: "videos",
    tutorials: "videos",
    zdjecie: "photos",
    zdjecia: "photos",
    obrazy: "photos",
    images: "photos",
    image: "photos",
    photo: "photos",
    pictures: "photos",
    shop: "shopping",
    buy: "shopping",
    zakupy: "shopping",
    sklep: "shopping",
    ksiazka: "books",
    map: "maps",
    mapy: "maps",
    gry: "games",
    kosmos: "space",
  };
  function build(pages = status.pages || []) {
    docs = [];
    postings = new Map();
    const seen = new Set();
    function put(url, title, text, kind, live) {
      if (
        typeof url !== "string" ||
        !url.startsWith("https://") ||
        !safeUrl(url) ||
        seen.has(url) ||
        typeof title !== "string" ||
        typeof text !== "string"
      )
        return;
      const domain = new URL(url).hostname.replace(/^www\./, "");
      seen.add(url);
      const id = docs.length;
      docs.push({
        url,
        title,
        text,
        kind,
        live,
        domain,
        hay: norm(title + " " + domain + " " + text),
      });
      for (const [field, weight] of [
        [title, 10],
        [domain, 6],
        [kind, 2],
        [text, 3],
      ]) {
        for (const key of new Set(words(field))) {
          if (!postings.has(key)) postings.set(key, new Map());
          const refs = postings.get(key);
          refs.set(id, (refs.get(id) || 0) + weight);
        }
      }
    }
    let kind;
    for (const line of seed.trim().split("\n")) {
      if (!line.includes("|")) {
        kind = line;
        continue;
      }
      const [title, path, text] = line.split("|");
      put("https://" + path, title, text, kind, false);
    }
    for (const row of [...pages, ...imported])
      if (Array.isArray(row)) put(row[0], row[1], row[2], row[3], true);
    vocabulary = Array.from(postings.keys()).sort();
  }
  // Restrict prefix and typo lookups to the matching range in the sorted vocabulary.
  function* startingWith(prefix) {
    let lo = 0,
      hi = vocabulary.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (vocabulary[mid] < prefix) lo = mid + 1;
      else hi = mid;
    }
    for (; lo < vocabulary.length && vocabulary[lo].startsWith(prefix); lo++)
      yield vocabulary[lo];
  }
  function near(a, b) {
    if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length !== b.length)
      return a.length > b.length
        ? a.slice(i + 1) === b.slice(i)
        : a.slice(i) === b.slice(i + 1);
    return (
      a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] &&
        a[i + 1] === b[i] &&
        a.slice(i + 2) === b.slice(i + 2))
    );
  }
  function rank(raw) {
    if (!docs) build();
    const phrases = [],
      negative = [];
    let site = "";
    let plain = norm(raw.trim())
      .replace(/(?:^|\s)site:([a-z0-9.-]+)/g, (_, s) => {
        site = s.replace(/^www\./, "");
        return " ";
      })
      .replace(/"([^"]+)"/g, (_, s) => {
        phrases.push(s);
        return " ";
      })
      .replace(/(?:^|\s)-([\p{L}\p{N}]+)/gu, (_, s) => {
        negative.push(s);
        return " ";
      });
    let terms = [...new Set(words(plain))];
    if (terms.length > 1)
      terms = terms.filter(
        (t) =>
          ![
            "the",
            "a",
            "and",
            "is",
            "of",
            "for",
            "in",
            "to",
            "how",
            "what",
            "on",
            "an",
            "i",
            "w",
            "z",
            "jak",
          ].includes(t),
      );
    if (!terms.length && !site && !phrases.length && !negative.length)
      return [];
    if (terms.length > 24) return [];
    let candidates;
    for (const key of terms) {
      const result = new Map();
      function merge(token, w) {
        const list = postings.get(token);
        if (!list) return;
        const idf = 1 + Math.log(1 + docs.length / list.size);
        for (const [id, count] of list)
          result.set(id, Math.max(result.get(id) || 0, w * idf * count));
      }
      merge(key, 1);
      if (aliases[key]) merge(aliases[key], 0.85);
      if (key.length >= 2)
        for (const token of startingWith(key))
          if (token.length > key.length && token.startsWith(key))
            merge(token, 0.5);
      if (!result.size && key.length >= 4)
        for (const token of startingWith(key[0]))
          if (near(token, key)) merge(token, 0.4);
      if (!candidates) candidates = result;
      else
        for (const [id, score] of candidates)
          if (result.has(id)) candidates.set(id, score + result.get(id));
          else candidates.delete(id);
      if (!candidates.size) return [];
    }
    if (!candidates) candidates = new Map(docs.map((_, i) => [i, 0]));
    const ranked = [];
    for (const [id, score] of candidates) {
      const d = docs[id];
      if (site && d.domain !== site && !d.domain.endsWith("." + site)) continue;
      if (
        phrases.some((q) => !d.hay.includes(q)) ||
        negative.some((q) => d.hay.includes(q))
      )
        continue;
      const title = norm(d.title);
      ranked.push({
        ...d,
        score:
          score +
          (title === plain
            ? 250
            : title.startsWith(plain) && plain.trim()
              ? 45
              : 0) +
          (terms.length === 1 && terms[0].length >= 4 && near(terms[0], title)
            ? 35
            : 0) +
          (d.live ? 1 : 0),
      });
    }
    return ranked.sort((a, b) => b.score - a.score);
  }
  function suggest(term) {
    const rows = [],
      seen = new Set();
    for (const item of [...tabs, ...db.bookmarks]) {
      if (
        !item.url ||
        item === current ||
        seen.has(item.url) ||
        !norm(item.title + " " + item.url).includes(norm(term)) ||
        !safeUrl(item.url)
      )
        continue;
      const tab = tabs.includes(item) ? item : null;
      rows.push({
        title: item.title || host(item.url),
        kind: tab ? "overview" : "bookmark",
        detail: host(item.url),
        url: item.url,
        tab,
      });
      seen.add(item.url);
      if (rows.length >= 3) break;
    }
    for (const d of rank(term)) {
      if (!seen.has(d.url))
        rows.push({
          title: d.title,
          kind: "search",
          detail: d.domain,
          url: d.url,
        });
      if (rows.length >= 6) break;
    }
    return rows;
  }
  function configure() {
    if (p.engine === WEB_ENGINE) {
      nextCheck = Date.now() + 86400000;
      if (!privateMode && !siteApp) send("webIndex", "load");
      return;
    }
    for (const tab of tabs)
      if (tab.web) {
        delete tab.web;
        delete tab.webTerm;
        tab.title = "";
      }
    imported = [];
    packName = "";
    importSeq++;
    docs = postings = null;
    vocabulary = [];
    status = {};
    updating = false;
  }
  function receive(index, done) {
    if (p.engine !== WEB_ENGINE || privateMode || siteApp) return;
    updating = !done;
    status = index || {};
    if (Array.isArray(index?.pages)) build(index.pages);
    if (current?.web && $("#webBody")) fill();
  }
  function open(term) {
    if (p.engine !== WEB_ENGINE || !term.trim() || term.length > 512)
      return notice("Enter up to 512 characters.");
    if (current.url || (p.newSearch && !current.web)) add("");
    current.web = { category: "All", limit: 20 };
    current.webTerm = term;
    current.title = "Lantern Private Web";
    selectTab(current);
    $("main").scrollTop = 0;
  }
  function fill() {
    const state = current.web,
      all = rank(current.webTerm);
    const names = [...new Set([...verticals, ...all.map((d) => d.kind)])];
    if (!names.includes(state.category)) state.category = "All";
    const matches = all.filter(
      (d) => state.category === "All" || d.kind === state.category,
    );
    if (state.category === "Photos" && thumbnails) {
      const preview = (d) =>
        Number(
          d.domain === "images.unsplash.com" &&
            !!thumbnails[new URL(d.url).pathname.slice(7)],
        );
      matches.sort((a, b) => preview(b) - preview(a));
    }
    const filters = $("#webFilters");
    filters.replaceChildren();
    for (const name of names) {
      const button = document.createElement("button");
      button.textContent = name;
      button.setAttribute("aria-pressed", String(name === state.category));
      button.onclick = () => {
        state.category = name;
        state.limit = 20;
        fill();
      };
      filters.append(button);
    }
    const area = $("#webBody");
    area.dataset.kind = state.category;
    $("#packStatus").textContent = packName
      ? packName + " · " + imported.length + " entries"
      : "Add a Lantern index file for this session.";
    $("#removePack").hidden = !packName;
    area.replaceChildren();
    $("#webCount").textContent =
      matches.length +
      " result" +
      (matches.length === 1 ? "" : "s") +
      " · " +
      docs.length +
      " pages indexed";
    const date = status.updated
      ? new Date(status.updated * 1000).toLocaleDateString(
          document.documentElement.lang,
        )
      : "";
    $("#webState").textContent = updating
      ? "Updating…"
      : privateMode || siteApp
        ? "Bundled pages only"
        : status.error
          ? "Refresh unavailable. Showing saved pages."
          : date
            ? "Last updated " + date + " · " + status.ok + " feeds"
            : "Bundled pages";
    $("#indexButton").disabled = updating;
    const sources = $("#indexHosts");
    sources.textContent = (status.sources || [])
      .map((s) => host(s))
      .join(" · ");
    for (const d of matches.slice(0, state.limit)) {
      const button = document.createElement("button");
      button.className = "webHit";
      button.dataset.url = d.url;
      button.title = d.url;
      button.innerHTML =
        '<small dir="ltr"></small><b dir="auto"></b><span dir="auto"></span>';
      button.children[0].textContent = d.domain + "  /  " + d.kind;
      button.children[1].textContent = d.title;
      button.children[2].textContent = d.text;
      if (d.kind === "Photos" && d.domain === "images.unsplash.com") {
        const id = new URL(d.url).pathname.slice(7);
        if (!thumbnails && typeof LanternPacks !== "undefined")
          LanternPacks.request("photos");
        if (thumbnails?.[id]) {
          const preview = document.createElement("img");
          preview.alt = "";
          preview.loading = "lazy";
          preview.src = thumbnails[id];
          button.prepend(preview);
        }
      }
      area.append(button);
    }
    if (!matches.length)
      area.innerHTML =
        '<div class="webEmpty"><h2>No matches in Lantern’s index</h2><p>Try a shorter phrase or remove a filter. The alpha covers a limited selection of sites and articles.</p></div>';
    if (!matches.length && all.length) {
      const reset = document.createElement("button");
      reset.textContent = "Show all " + all.length + " matches";
      reset.onclick = () => {
        state.category = "All";
        fill();
      };
      area.append(reset);
    }
    const more = $("#moreWeb");
    more.hidden = matches.length <= state.limit;
    more.onclick = () => {
      state.limit += 20;
      fill();
    };
  }
  function render() {
    const panel = $("#start");
    panel.previousMarkup = null;
    panel.innerHTML =
      '<section id="webResults"><div class="searchHead"><div class="webBrand">' +
      logoHTML +
      'Private Web <small>Alpha</small></div><label class="webField">' +
      icon("search") +
      '<input autocomplete="off" spellcheck="false" maxlength="512" id="webInput" aria-label="Search the web"><button id="webRun" title="Search">' +
      icon("forward") +
      '</button></label><button data-act="start">' +
      icon("home") +
      esc(tr("Start Page")) +
      "</button></div>" +
      '<div class="resultLayout"><section><div id="webFilters"></div><p id="webCount" role="status"></p><div id="webBody"></div><button id="moreWeb" hidden>Show more</button></section>' +
      '<section class="indexInfo"><h3>' +
      icon("shield") +
      'On-device search</h3><p>Lantern ranks this index on your device. Your query stays here.</p><div id="webState"></div>' +
      '<button id="indexButton" ' +
      (privateMode || siteApp ? "hidden" : "") +
      ">" +
      icon("reload") +
      "Refresh index</button><details " +
      (privateMode || siteApp ? "hidden" : "") +
      '><summary>About updates</summary><p>Updates fetch the same public feeds for everyone. Publishers see the connection’s IP address. Opening a result visits the site.</p><p id="indexHosts"></p></details>' +
      '<div class="packBox" ' +
      (privateMode || siteApp ? "hidden" : "") +
      '><h3>More websites</h3><p id="packStatus"></p><button id="addPack">Open index…</button><button id="removePack" hidden>Remove</button></div>' +
      '<h3>Search tips</h3><p><code>"exact phrase"</code> to match a phrase</p><p><code>site:nasa.gov</code> to limit results</p><p><code>-word</code> to exclude a term</p></section></div></section>';
    const input = $("#webInput");
    input.value = current.webTerm;
    $("#addPack").onclick = () => pickPack();
    $("#removePack").onclick = () => {
      importSeq++;
      imported = [];
      packName = "";
      build();
      fill();
    };

    input.onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        open(input.value);
      }
    };
    $("#webRun").onclick = () => open(input.value);
    $("#indexButton").onclick = () => {
      if (privateMode || siteApp || updating) return;
      updating = true;
      fill();
      send("webIndex", "refresh");
    };
    fill();
  }
  function photos(data) {
    thumbnails = data;
    if (current?.web && $("#webBody")) fill();
  }
  function pickPack() {
    if (privateMode || siteApp || p.engine !== WEB_ENGINE) return;
    const seq = ++importSeq;
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = ".json";
    picker.onchange = async () => {
      const f = picker.files?.[0];
      if (!f) return;
      try {
        if (f.size > 8388608) throw Error();
        const pack = JSON.parse(await f.text());
        if (seq !== importSeq || p.engine !== WEB_ENGINE) return;
        if (
          pack.format !== "lantern-index-1" ||
          !Array.isArray(pack.pages) ||
          !pack.pages.length ||
          pack.pages.length > 10000
        )
          throw Error();
        const kinds = new Set([
          ...verticals.slice(1),
          "Web",
          "Science",
          "Culture",
          "Code",
        ]);
        const clean = [];
        for (const row of pack.pages) {
          if (
            !Array.isArray(row) ||
            row.length !== 4 ||
            !row.every(
              (s) =>
                typeof s === "string" &&
                !/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(s),
            )
          )
            throw Error();
          const [url, title, summary, kind] = row;
          if (
            url.length > 2048 ||
            !safeUrl(url).startsWith("https://") ||
            !title.trim() ||
            title.length > 160 ||
            summary.length > 240 ||
            !kinds.has(kind)
          )
            throw Error();
          clean.push([safeUrl(url), title, summary, kind]);
        }
        imported = clean;
        packName = f.name;
        build();
        if (current?.web && $("#webBody")) fill();
      } catch {
        notice(
          "Choose a Lantern index JSON with up to 10,000 pages and 8 MiB.",
        );
      }
    };
    picker.click();
  }
  function tick() {
    if (p.engine === WEB_ENGINE && p.indexRefresh && Date.now() >= nextCheck)
      configure();
  }
  return { open, render, receive, configure, suggest, rank, tick, photos };
})();

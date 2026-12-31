"use strict";
// The reference shelf never modifies the user's bookmarks or downloads icons.
const originalSites = [
  ["Apple", "apple.com", "#f7f7f7", "apple"],
  ["iCloud", "icloud.com", "#f8f8fb", "cloud"],
  ["Yahoo", "yahoo.com", "#7d2ef5", "bang"],
  ["Bing", "bing.com", "#2097f4", "B"],
  ["Google", "google.com", "#4786ef", "G"],
  ["Wikipedia", "wikipedia.org", "#ffffff", "W"],
  ["Facebook", "facebook.com", "#0867ff", "facebook"],
  ["Twitter", "x.com", "#030303", "x"],
  ["LinkedIn", "linkedin.com", "#086aba", "L"],
  ["The Weather Channel", "weather.com", "#08398d", "weather"],
  ["Yelp", "yelp.com", "#696a70", "yelp"],
  ["TripAdvisor", "tripadvisor.com", "#29dfae", "owl"],
];
function shelfIcon(mark) {
  const svg = (path) =>
    '<svg viewBox="0 0 72 72" aria-hidden="true" fill="currentColor" style="fill:currentColor;stroke:none">' +
    path +
    "</svg>";
  if (mark === "cloud")
    return svg(
      '<defs><linearGradient id="cloudInk" x2="0" y2="1"><stop stop-color="#98d9ff"/><stop offset="1" stop-color="#309ffc"/></linearGradient></defs><path fill="url(#cloudInk)" d="M17 53a11 11 0 0 1-3-22 11 11 0 0 1 14-9 16 16 0 0 1 29 9A11 11 0 0 1 55 53Z"/>',
    );
  if (mark === "bang")
    return svg(
      '<path d="M37 5H56L36 44H22Z"/><circle cx="23" cy="57" r="10"/>',
    );
  if (mark === "weather")
    return '<span class="weatherWord">The<br>Weather<br>Channel</span>';
  if (mark === "owl")
    return svg(
      '<g stroke="#071817" stroke-width="4" fill="none"><circle cx="22" cy="37" r="14"/><circle cx="50" cy="37" r="14"/><path d="M11 27Q36 11 61 27M17 24H8L12 28M55 24H64L60 28"/></g><path fill="#071817" d="M36 58L27 47L36 36L45 47Z"/><circle fill="#071817" cx="22" cy="37" r="5"/><circle fill="#071817" cx="50" cy="37" r="5"/>',
    );
  if (mark === "yelp")
    return svg(
      '<circle cx="36" cy="36" r="30" fill="#ff253b"/><path d="M29 15Q30 12 35 13L38 32Q36 36 33 33L22 19Q20 16 29 15M45 24L53 31Q55 34 52 35L42 37Q39 36 40 33ZM43 40L55 43Q56 47 49 53L40 44Q39 41 43 40M36 45L37 56Q30 60 24 54L32 44Q34 42 36 45M29 39L18 43Q14 39 17 32L29 35Q32 37 29 39"/>',
    );
  if (mark === "W") return '<span class="wikiW">W</span>';
  if (mark === "facebook")
    return svg(
      '<path fill="white" d="M43 72H30V44H20V32H30V25Q30 11 45 11L54 12V23H47Q43 23 43 29V32H54L52 44H43Z"/>',
    );
  if (mark.length === 1 && mark !== "x") return mark;
  return (
    '<svg class="vector-' +
    mark +
    '" style="stroke:none;fill:currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
    brands[mark][2] +
    '"/></svg>'
  );
}
function safariFavorites() {
  if (!p.favorites) return "";
  const preset =
    p.safariSites === "Reference" ||
    (p.safariSites === "Automatic" &&
      db.bookmarks.length === 8 &&
      db.bookmarks.every(
        (b, i) =>
          b.url === initial[i]?.url &&
          !b.image &&
          !b.mark &&
          !b.mode &&
          b.title === initial[i].title,
      ));
  const items = preset
    ? originalSites
        .map(
          ([name, domain, color, key]) =>
            '<button class="coastTile" data-url="https://' +
            domain +
            '/" title="' +
            name +
            '"><span class="coastBadge" style="background:' +
            color +
            '">' +
            shelfIcon(key) +
            "</span><span>" +
            name +
            "</span></button>",
        )
        .join("")
    : db.bookmarks
        .map(
          (b, i) =>
            '<div class="favWrap"><button class="coastTile" data-fav="' +
            i +
            '" data-url="' +
            esc(b.url) +
            '" title="' +
            esc(b.title || b.url) +
            '">' +
            logo(b) +
            "<span>" +
            esc(b.title || host(b.url)) +
            '</span></button><button class="editFav" aria-label="Edit favorite" data-edit="' +
            i +
            '">•••</button></div>',
        )
        .join("");
  return (
    '<section class="coastFavorites"><div class="coastHeading"><h2>' +
    tr("Favorites") +
    "</h2>" +
    (!preset ? action("addFavorite", "Add", "new") : "") +
    '</div><div class="coastGrid">' +
    (items || action("addFavorite", "Add a favorite", "new")) +
    "</div></section>"
  );
}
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
    '<div class="coastStat"><span>' +
    tr("Blocked hosts") +
    "</span><strong>" +
    reportHits.size +
    '</strong></div><div class="coastStat"><span>' +
    tr("Sites with blocked requests") +
    "</span><strong>" +
    (reportSites.size
      ? Math.round((100 * protectedSites.size) / reportSites.size) + "%"
      : "—") +
    '</strong></div><div class="coastStat"><span>' +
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
  const el = $("#coastStats");
  if (el) el.innerHTML = reportValues();
}
function coastReport() {
  if (!p.report) return "";
  return (
    '<section class="coastReport"><h2>' +
    tr("Privacy Report") +
    '</h2><div class="coastGlass"><div class="coastInfo"><svg viewBox="0 0 48 52" aria-hidden="true"><defs><linearGradient id="protect" x1="0" y1="1" x2=".8" y2="0"><stop stop-color="#28eb0e"/><stop offset="1" stop-color="#94bcca"/></linearGradient></defs><path fill="url(#protect)" fill-rule="evenodd" d="M24 1L44 8V30Q43 42 24 51Q5 42 4 30V8ZM24 5V47Q40 39 40 29V11Z"/></svg><strong>' +
    (p.block
      ? tr("Lantern helps prevent tracking across websites.")
      : tr("Ad and tracker blocking is paused.")) +
    "</strong>" +
    action("privacy", "Show More") +
    '</div><div><div class="coastPeriod">' +
    tr("This session") +
    '</div><div id="coastStats">' +
    reportValues() +
    "</div></div></div></section>"
  );
}
function coastClosed() {
  if (!p.closed) return "";
  return (
    '<section class="coastClosed"><div class="coastHeading"><h2>' +
    tr("Recently Closed Tabs") +
    "</h2>" +
    (recentlyClosed.length ? action("clearClosed", "Clear All", "close") : "") +
    "</div>" +
    (recentlyClosed.length
      ? '<div class="closedPills">' +
        recentlyClosed
          .map(
            (x) =>
              '<button class="clip" data-url="' +
              esc(x.url) +
              '" title="' +
              esc(x.url) +
              '">' +
              esc(x.title || host(x.url)) +
              "</button>",
          )
          .join("") +
        "</div>"
      : "<p>" +
        tr("Tabs you close during this session will appear here.") +
        "</p>") +
    "</section>"
  );
}
function renderCoast(cards) {
  const panel = $("#start");
  const html =
    '<div class="coast">' +
    safariFavorites() +
    coastReport() +
    coastClosed() +
    cards +
    "</div>";
  if (panel.previousMarkup !== html || !panel.firstChild) {
    const text = $("#taskText")?.value;
    panel.innerHTML = html;
    panel.previousMarkup = html;
    if (text && $("#taskText")) $("#taskText").value = text;
  }
  tick();
}

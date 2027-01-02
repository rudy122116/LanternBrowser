"use strict";
const LOCAL_ENGINE = "Lantern Local (Alpha)";
const WEB_ENGINE = "Lantern Private Web (Alpha)";
function lanternSearch(name) {
    return name === LOCAL_ENGINE || name === WEB_ENGINE;
}
const engines = {
    DuckDuckGo: "https://duckduckgo.com/?q=",
    Google: "https://www.google.com/search?q=",
    Brave: "https://search.brave.com/search?q=",
    Bing: "https://www.bing.com/search?q=",
    Ecosia: "https://www.ecosia.org/search?q=",
    Wikipedia: "https://en.wikipedia.org/w/index.php?search=",
    Kagi: "https://kagi.com/search?q=",
};
const defaults = {
    macFullscreen: false,
    tabBudget: 8,
    warmLimit: 2,
    uiLanguage: "auto",
    fastText: true,
    liteFonts: false,
    liteImages: false,
    liteExempt: "",
    devicePrivacy: false,
    fingerprint: "Balanced",
    glassBounce: 58,
    glassType: true,
    liquidGlass: false,
    edgeLight: 54,
    reduceGlass: false,
    safariHome: true,
    safariWallpaper: false,
    safariSites: "Automatic",
    safariWidgets: false,
    homeStyle: "Lantern",
    rotateArt: "Fixed",
    widgetPositions: "",
    widgetOrder: "",
    tasks: true,
    calendar: false,
    world: false,
    eventCounter: false,
    mathBox: false,
    unitBox: false,
    weekReport: true,
    pinBoard: false,
    focusGoal: false,
    keyHelp: false,
    zoneOne: "Warsaw",
    zoneTwo: "New York",
    zoneThree: "Tokyo",
    monday: true,
    sessionsGoal: 4,
    siteDeny: "",
    guardHttpFiles: true,
    showIDN: true,
    protectLocal: true,
    localRules: "",
    socialBlock: false,
    hidePromos: false,
    shieldDetails: true,
    uiFont: "Clean",
    uiSize: 14,
    tabSize: 13,
    titleWeight: 600,
    letterSpace: -1,
    radius: 17,
    highContrast: false,
    solid: false,
    customAccent: false,
    accentHex: "#efa958",
    motionSpeed: "Swift",
    homeWidth: 920,
    topGap: 10,
    columns: 8,
    cardMode: "Glass",
    cardGap: 14,
    cardOrder: "Privacy",
    logoVisible: true,
    dateVisible: true,
    dateStyle: "Long",
    searchShape: "Rounded",
    skyStyle: "Halo",
    showSets: true,
    noteLines: 3,
    guardNames: true,
    guardArchives: false,
    disableDownloads: false,
    highlightHttp: true,
    showOrigin: false,
    historySkip: "",
    omitQuery: false,
    translateClean: false,
    noRemoteArt: false,
    maskNote: false,
    denyCamera: false,
    denyMic: false,
    denyLocation: false,
    denyNotifications: true,
    denyClipboard: true,
    denyFonts: true,
    denySensors: true,
    denyMultiple: true,
    denyWindows: true,
    disableJs: false,
    checkAtStartup: true,
    engine: "DuckDuckGo",
    custom: "https://www.ecosia.org/search?q={q}",
    home: "",
    downloads: "",
    restore: false,
    theme: "Dark",
    themeAccent: true,
    schedule: false,
    dayHour: 8,
    nightHour: 19,
    dayTheme: "Linen",
    nightTheme: "Fjord",
    splitRatio: 50,
    blur: 30,
    opacity: 72,
    tabs: "Separate",
    railWidth: 224,
    railSearch: true,
    protectPins: true,
    dragTabs: true,
    wall: "Mist",
    block: true,
    strict: false,
    cosmetic: true,
    lists: "",
    allow: "",
    dark: false,
    strength: 88,
    contrast: 75,
    media: true,
    on: "",
    off: "",
    language: "en",
    prompt: false,
    newTab: true,
    ua: "",
    gpu: true,
    favorites: true,
    frequent: true,
    report: true,
    clock: true,
    focusTimer: true,
    focusMinutes: 25,
    clockFormat: "24-hour",
    homeSearch: true,
    greeting: "",
    layout: "Favorites first",
    reading: true,
    notes: true,
    recent: false,
    closed: true,
    tabStats: true,
    maxLinks: 4,
    iconMode: "Original",
    showLabels: true,
    iconShape: "Rounded",
    accent: "Honey",
    density: "Comfortable",
    toolbarOrder: "",
    glassLens: 60,
    glassLight: true,
    toolbarStyle: "Outline",
    showHome: true,
    showMoon: true,
    showTranslator: true,
    showBookmarks: true,
    showShield: true,
    foreground: false,
    adjacent: true,
    middleClose: true,
    afterClose: "Next",
    tabIcons: true,
    tabWidth: 192,
    newHome: false,
    favNew: false,
    focusAddress: true,
    closedLimit: 12,
    newSearch: false,
    zoom: 100,
    minFont: 0,
    font: "Website",
    lineSpace: "Website",
    underline: false,
    reducedMotion: false,
    stopAnimations: false,
    historyLimit: 500,
    stripTracking: false,
    deferBackground: true,
    keepAwake: "",
    suggestions: true,
    onlineSuggest: false,
    recentSearches: false,
    searchBangs: true,
    hideEmpty: true,
    tabClose: "Always",
    animations: true,
    tileSize: 56,
    dim: 60,
    httpsOnly: true,
    remember: true,
    memory: true,
    sleepTabs: true,
    idleMinutes: 15,
    lazyRestore: true,
    fullAddress: false,
    downloadGuard: true,
    keys: {
        commands: "k",
        address: "l",
        reopen: "Shift+t",
        new: "t",
        overview: "Shift+a",
        close: "w",
        settings: ",",
        translate: "Shift+e",
        reload: "r",
        bookmark: "d",
        sidebar: "Shift+s",
    },
};
function safeUrl(s) {
    try {
        const u = new URL(s);
        return ["https:", "http:"].includes(u.protocol) &&
            !u.username &&
            !u.password
            ? u.href
            : "";
    }
    catch {
        return "";
    }
}
const bangs = {
    g: engines.Google,
    ddg: engines.DuckDuckGo,
    w: engines.Wikipedia,
    yt: "https://www.youtube.com/results?search_query=",
    gh: "https://github.com/search?q=",
};
function address(s, p, onQuery) {
    s = s.trim();
    if (!s)
        return "";
    const match = s.match(/^!(g|ddg|w|yt|gh)\s+(.+)$/i);
    if (!lanternSearch(p.engine) && p.searchBangs && match) {
        onQuery?.(s);
        return bangs[match[1].toLowerCase()] + encodeURIComponent(match[2]);
    }
    const direct = /^https?:/i.test(s) ? safeUrl(s) : "";
    if (direct)
        return direct;
    // Avoid submitting URL credentials and unsupported schemes to search.
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ||
        /^(javascript|file|data|mailto):/i.test(s) ||
        /^[^\s/]+:[^\s/]+@/.test(s))
        return "";
    if (!/\s/.test(s) &&
        /^(localhost\b|\[|[^/]+\.)/i.test(s) &&
        !s.includes("://")) {
        const u = safeUrl((/^(localhost|127\.)/i.test(s) ? "http" : "https") + "://" + s);
        if (u)
            return u;
    }
    onQuery?.(s);
    if (lanternSearch(p.engine))
        return "";
    const q = encodeURIComponent(s);
    if (p.engine === "Custom")
        return safeUrl(p.custom.replace("{q}", q));
    return (engines[p.engine] || engines.DuckDuckGo) + q;
}
function translated(url, target) {
    if (!safeUrl(url))
        return "";
    return ("https://translate.google.com/translate?sl=auto&tl=" +
        encodeURIComponent(target) +
        "&u=" +
        encodeURIComponent(url));
}
function day() {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
}
function domains(s) {
    return s.toLowerCase().split(/\s+/).filter(Boolean);
}
if (typeof module !== "undefined")
    module.exports = { address, translated, defaults, safeUrl };

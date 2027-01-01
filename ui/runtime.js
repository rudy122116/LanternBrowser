"use strict";
// Background pages, profile updates and display preferences.
let profileSent = false,
  retiredTabs = 0;
function protection(tab, keep) {
  if (!tab.url || tab.sleep) return "";
  if (tab === current || pair?.includes(tab)) return "Visible";
  if (tab.pinned) return "Pinned";
  if (tab.edited) return "Edited form";
  if (tab.playing) return "Playing media";
  if (keep.has(host(tab.url))) return "Always awake";
  return "";
}
function unloadIdle(now = Date.now(), force = false) {
  if (!force && !p.sleepTabs && !p.tabBudget) return 0;
  if ([...transfers.values()].some((t) => t.status === "Downloading")) return 0;
  const keep = new Set(domains(p.keepAwake));
  const live = tabs.filter((t) => t.url && !t.sleep);
  let excess = p.tabBudget ? Math.max(0, live.length - p.tabBudget) : 0,
    count = 0;
  if (!force && !p.sleepTabs && !excess) return 0;
  if (excess > 0) live.sort((a, b) => a.last - b.last);
  for (const t of live) {
    if (protection(t, keep)) continue;
    const age = now - t.last;
    const overtime = p.sleepTabs && age >= p.idleMinutes * 60000;
    // The automatic budget only considers pages that completed their handshake.
    if (!overtime && (!t.ready || age < 120000 || (!force && !excess)))
      continue;
    send("drop", t.id);
    t.sleep = true;
    t.ready = false;
    excess--;
    count++;
  }
  if (count) {
    retiredTabs += count;
    updateBar();
    updateActivity();
    updateMonitor();
  }
  return count;
}
function monitorStats() {
  const sites = tabs.filter((t) => t.url),
    loaded = sites.filter((t) => !t.sleep);
  const keep = new Set(domains(p.keepAwake));
  return (
    '<div class="meterStrip">' +
    [
      [loaded.length, "Loaded"],
      [sites.length - loaded.length, "Asleep"],
      [loaded.filter((t) => protection(t, keep)).length, "Protected"],
      [retiredTabs, "Released"],
    ]
      .map(([n, label]) => "<div><b>" + n + "</b>" + tr(label) + "</div>")
      .join("") +
    "</div>"
  );
}
function updateMonitor() {
  const el = $("#liveMonitor");
  if (el) el.innerHTML = monitorStats();
}
function performancePanel() {
  return (
    '<section class="perfPanel"><h3>' +
    tr("Tab activity") +
    '</h3><div id="liveMonitor">' +
    monitorStats() +
    "</div><p>Released counts unloads during this session. Pin a page or right-click its tab to keep its site awake. Release idle tabs unloads eligible pages after two minutes away. Unsaved changes and back history can be lost.</p>" +
    action("releaseIdle", "Release idle tabs", "clock") +
    action("cleanup", "Review tabs", "review") +
    action("leanPreset", "Use low memory settings", "dark") +
    "</section>"
  );
}
function performanceAction(a) {
  switch (a) {
    case "releaseIdle": {
      const n = unloadIdle(Date.now(), true);
      notice(
        n
          ? "Unloaded " + n + (n === 1 ? " page." : " pages.")
          : "No eligible pages. Active downloads pause unloading.",
      );
      break;
    }
    case "leanPreset":
      Object.assign(p, {
        memory: true,
        deferBackground: true,
        warmLimit: 0,
        lazyRestore: true,
        tabBudget: 4,
        fastText: true,
      });
      save();
      rows();
      notice("Low memory settings applied.");
      break;
    case "keepHost": {
      if (!menuTab?.url) return;
      const h = host(menuTab.url),
        names = new Set(domains(p.keepAwake));
      if (names.has(h)) names.delete(h);
      else names.add(h);
      p.keepAwake = [...names].join("\n");
      save();
      dismiss();
      notice(
        names.has(h)
          ? "Kept awake · " + h
          : "Automatic unloading allowed · " + h,
      );
      break;
    }
    case "liteSite": {
      if (!current.url) return;
      setDomain("liteExempt", !domains(p.liteExempt).includes(here()));
      save();
      dismiss();
      send("reload", current.id);
      break;
    }
    case "display":
      return settings(20);
    case "perf":
      return settings(7);
    case "glassToggle":
      p.liquidGlass = !p.liquidGlass;
      if (p.liquidGlass) p.solid = false;
      save();
      theme();
      if (!$("#settings").hidden) rows();
      else dismiss();
      break;
    case "safariTheme":
      p.theme = "Safari";
      p.schedule = false;
      p.safariHome = true;
      save();
      theme();
      if (current.url) selectTab(add());
      else dismiss();
      break;
    case "clearClosed":
      recentlyClosed = [];
      start();
      break;
    case "safariEdit":
      settings(13);
      break;
  }
}
function glassPreview() {
  return (
    '<div class="materialPreview"><button type="button" class="glassSample" aria-label="Preview Liquid Glass motion"><span>' +
    icon("home") +
    "Lantern</span><strong>" +
    (p.solid ? "Solid" : p.liquidGlass ? "Liquid Glass" : "Frosted glass") +
    "</strong><small>" +
    (p.liquidGlass && !p.solid
      ? "Press to preview"
      : "Enable Liquid Glass below") +
    "</small></button></div>" +
    '<div class="previewActions">' +
    action(
      "glassToggle",
      p.liquidGlass ? "Turn off Liquid Glass" : "Use Liquid Glass",
      "gallery",
    ) +
    "</div>"
  );
}
function safariHomeActive() {
  return (
    document.documentElement.dataset.activeTheme === "Safari" && p.safariHome
  );
}
function displayState() {
  const root = document.documentElement;
  const safari = safariHomeActive();
  root.classList.toggle("safariHome", safari);
  root.classList.toggle("liquid", p.liquidGlass && !p.solid);
  root.style.setProperty("--glassBlur", Math.min(p.blur, 18) + "px");
  root.style.setProperty("--edge", String(p.edgeLight / 100));
  root.classList.toggle("quietMotion", p.reduceGlass);
  root.style.setProperty("--lens-width", p.glassLens * 0.095 + "px");
  root.classList.toggle(
    "trackGlass",
    p.glassLight && p.glassLens > 0 && !p.reduceGlass && !p.highContrast,
  );
  root.classList.toggle("glassType", p.glassType);
  if (
    !p.liquidGlass ||
    p.solid ||
    !p.glassBounce ||
    !p.animations ||
    p.motionSpeed === "Instant"
  )
    glassMotion.reset();
  const gallery = $("#gallery");
  if (gallery.safari !== safari) {
    gallery.safari = safari;
    gallery.innerHTML = safari ? "Edit" : icon("gallery") + "Customize";
  }
}
function keepSiteAction(t) {
  if (!t?.url) return "";
  return action(
    "keepHost",
    domains(p.keepAwake).includes(host(t.url))
      ? "Allow site to sleep"
      : "Keep this site awake",
    "clock",
  );
}
function lightAction() {
  if (!current.url || !(p.liteImages || p.liteFonts)) return "";
  return action(
    "liteSite",
    domains(p.liteExempt).includes(here())
      ? "Use data saver here & reload"
      : "Load full site & reload",
    "reload",
  );
}

function commitSelection() {
  if (!profileSent || tabs.length !== db.session.length) return save();
  const index = tabs.indexOf(current);
  if (db.session[index] !== current.url) return save();
  if (db.selected !== index) {
    db.selected = index;
    send("selected", index);
  }
}
function commitCounters() {
  statsTimer = undefined;
  if (privateMode) return;
  if (!profileSent) return save();
  if (db.date === day()) recordDay();
  const { today, total, date, week } = db;
  send("counters", { today, total, date, week });
}

// A single, finite spring per control. Animating individual scale/translate
// leaves toolbar positioning and existing transforms alone.
const glassMotion = (() => {
  let running = new Map(),
    sampleAt = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function reset() {
    dim();
    for (const animations of running.values())
      for (const item of animations) item.cancel();
    running.clear();
  }
  reduced.addEventListener("change", reset);
  function enabled() {
    return (
      p?.liquidGlass &&
      !p.solid &&
      p.animations &&
      p.motionSpeed !== "Instant" &&
      p.glassBounce > 0 &&
      !reduced.matches
    );
  }
  const profile = JSON.parse(
    document.querySelector("meta[name=lantern-spring]")?.content ||
      "[0,0.28,0.62,0.58,0.36,0.12,-0.05,-0.06,-0.035,-0.01,0,0.005,0]",
  );
  let lit = null,
    frame = 0,
    x = 0,
    y = 0;
  function dim() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lit?.classList.remove("glint");
    lit = null;
  }
  function highlight(e) {
    if (
      !p?.liquidGlass ||
      !p.glassLight ||
      !p.glassLens ||
      p.solid ||
      p.reduceGlass ||
      p.highContrast ||
      reduced.matches ||
      !p.animations ||
      p.motionSpeed === "Instant"
    ) {
      if (lit) dim();
      return;
    }
    const el = e.target.closest(
      "#left,#right,#address,.glassSample,.homesearch,#gallery",
    );
    if (lit !== el) {
      dim();
      lit = el;
    }
    if (!el || frame) {
      x = e.clientX;
      y = e.clientY;
      return;
    }
    x = e.clientX;
    y = e.clientY;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!lit?.isConnected) return;
      const rect = lit.getBoundingClientRect();
      lit.style.setProperty("--light-x", Math.round(x - rect.left) + "px");
      lit.style.setProperty("--light-y", Math.round(y - rect.top) + "px");
      lit.classList.add("glint");
    });
  }
  for (const area of ["header", "#rows", "#start", "#gallery"]) {
    const surface = document.querySelector(area);
    surface.addEventListener("pointermove", highlight, { passive: true });
    surface.addEventListener("pointerleave", dim, { passive: true });
  }
  window.addEventListener("blur", dim);
  function spring(node) {
    if (
      !node ||
      !enabled() ||
      !node.isConnected ||
      running.has(node) ||
      node.matches(":disabled,[data-cat].selected")
    )
      return;
    if (typeof node.animate !== "function") return;
    const strength = p.glassBounce / 100;
    const duration = p.motionSpeed === "Relaxed" ? 570 : 420;
    const frames = (factor) =>
      profile.map((v, i) => {
        const d = v * strength * factor;
        return {
          offset: i / (profile.length - 1),
          scale: 1 - d * 0.108 + " " + (1 - d * 0.192),
          translate: "0 " + d * 1.65 + "px",
        };
      });
    const big = node.matches(
      "#address,.homesearch,.glassSample,[data-cat],.tabName,.closedPills button",
    );
    const main = node.animate(frames(big ? 0.53 : 1), { duration });
    const group = [main];
    if (p.glassType) {
      const label =
        node.querySelector(
          "strong,.glassLabel,.clip,.coastTile > span:last-child",
        ) || node;
      if (label !== node) group.push(label.animate(frames(1.16), { duration }));
      if (
        label.textContent.trim() &&
        (label !== node || node.matches("button"))
      )
        group.push(
          label.animate(
            [{ opacity: 1 }, { opacity: 0.83, offset: 0.21 }, { opacity: 1 }],
            { duration: duration * 0.86, easing: "ease-out" },
          ),
        );
    }
    running.set(node, group);
    main.onfinish = main.oncancel = () => {
      if (running.get(node) === group) running.delete(node);
    };
  }
  function activate(event) {
    if (
      !enabled() ||
      event.button > 0 ||
      event.isPrimary === false ||
      event.repeat
    )
      return;
    if (event.type === "keydown" && !["Enter", " "].includes(event.key)) return;
    const node = event.target.closest(
      'button,input[type="checkbox"],.glassSample,.homesearch,#address',
    );
    if (
      !node ||
      node.closest("#lights,#caption") ||
      (event.type === "keydown" &&
        event.target.matches("input:not([type=checkbox])"))
    )
      return;
    spring(node);
  }
  document.addEventListener("pointerdown", activate, {
    capture: true,
    passive: true,
  });
  document.addEventListener("keydown", activate, true);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) reset();
  });
  return {
    reset,
    spring,
    preview() {
      const t = performance.now();
      if (t - sampleAt < 420) return;
      sampleAt = t;
      spring(document.querySelector(".glassSample"));
    },
  };
})();

let privateMode = false;
function incognitoStart() {
  const panel = $("#start");
  if (
    panel.querySelector(".privateIntro") &&
    panel.dataset.lang === document.documentElement.lang
  )
    return;
  const draft = $("#homeSearch")?.value || "";
  panel.dataset.lang = document.documentElement.lang;
  panel.innerHTML =
    '<section class="privateIntro">' +
    icon("lock") +
    "<h1>" +
    tr("Incognito") +
    "</h1><p>" +
    esc(
      tr(
        "Tabs and site data stay separate from your regular window. This window won’t save browsing history, bookmarks or settings.",
      ),
    ) +
    '</p><div class="homesearch">' +
    icon("search") +
    '<input autocomplete="off" spellcheck="false" aria-label="Private search" id="homeSearch" placeholder="Search or enter a website"><button data-act="submitHome" title="Go">' +
    icon("forward") +
    "</button></div><p>" +
    esc(
      tr(
        "Files you download or export remain on your device. Websites and your network can still see your activity.",
      ),
    ) +
    "</p></section>";
  $("#homeSearch").value = draft;
  $("#homeSearch").placeholder = tr("Search or enter website name");
}
// Interface translations are local. Only application-owned strings are passed to tr.
const locales = {
  auto: "System default",
  en: "English",
  pl: "Polski",
  es: "Español",
  de: "Deutsch",
  fr: "Français",
  it: "Italiano",
  pt: "Português",
  uk: "Українська",
  ja: "日本語",
  zh: "简体中文",
  ko: "한국어",
  nl: "Nederlands",
  tr: "Türkçe",
  ru: "Русский",
  sv: "Svenska",
  id: "Bahasa Indonesia",
};
const localeKeys = [
  "Settings",
  "Browser language",
  "Search settings",
  "Search or enter website name",
  "New tab",
  "Close tab",
  "New incognito window",
  "Minimize",
  "Maximize",
  "Restore",
  "Close window",
  "back",
  "forward",
  "reload",
  "Toggle sidebar",
  "Toggle favorite",
  "Downloads",
  "Search open tabs",
  "Menu",
  "Website appearance",
  "Home",
  "Start Page",
  "Favorites",
  "Privacy Report",
  "Recently Closed Tabs",
  "Customize",
  "General",
  "Wallpaper",
  "Privacy & Adblock",
  "Website Dark Mode",
  "Translation",
  "Advanced & Keys",
  "Performance",
  "About Lantern",
  "Tabs",
  "Icons & Toolbar",
  "Search",
  "Reading",
  "Themes",
  "Typography",
  "Home Layout",
  "Security",
  "Site Permissions",
  "Widgets",
  "Filter Lab",
  "Display & Glass",
  "Browsing",
  "Appearance",
  "Protection",
  "Websites",
  "Search results",
  "Show More",
  "Clear All",
  "Incognito",
  "Theme",
  "Target language",
  "Prepare background tabs",
  "Limit background loading",
  "Quick commands",
  "Vertical tabs",
  "Horizontal tabs",
  "Review tabs",
  "Saved tab sets",
  "Bookmarks and History",
  "Reopen Closed Tab",
  "Apply Safari theme",
];
const localeText = {
  pl: [
    "Ustawienia",
    "Język przeglądarki",
    "Szukaj w ustawieniach",
    "Wyszukaj lub wpisz adres strony",
    "Nowa karta",
    "Zamknij kartę",
    "Nowe okno incognito",
    "Minimalizuj",
    "Maksymalizuj",
    "Przywróć",
    "Zamknij okno",
    "Wstecz",
    "Dalej",
    "Odśwież",
    "Pokaż lub ukryj pasek boczny",
    "Dodaj lub usuń z ulubionych",
    "Pobrane",
    "Szukaj w kartach",
    "Menu",
    "Wygląd stron",
    "Strona główna",
    "Strona startowa",
    "Ulubione",
    "Raport prywatności",
    "Ostatnio zamknięte karty",
    "Dostosuj",
    "Ogólne",
    "Tapeta",
    "Prywatność i blokowanie reklam",
    "Tryb ciemny stron",
    "Tłumaczenie",
    "Zaawansowane i skróty",
    "Wydajność",
    "O przeglądarce Lantern",
    "Karty",
    "Ikony i pasek narzędzi",
    "Wyszukiwanie",
    "Czytanie",
    "Motywy",
    "Typografia",
    "Układ strony głównej",
    "Bezpieczeństwo",
    "Uprawnienia witryn",
    "Widżety",
    "Laboratorium filtrów",
    "Wyświetlanie i szkło",
    "Przeglądanie",
    "Wygląd",
    "Ochrona",
    "Witryny",
    "Wyniki wyszukiwania",
    "Pokaż więcej",
    "Wyczyść wszystko",
    "Incognito",
    "Motyw",
    "Język docelowy",
    "Przygotuj karty w tle",
    "Ogranicz ładowanie w tle",
    "Szybkie polecenia",
    "Karty pionowe",
    "Karty poziome",
    "Przegląd kart",
    "Zapisane zestawy kart",
    "Zakładki i historia",
    "Otwórz ponownie zamkniętą kartę",
    "Zastosuj motyw Safari",
  ],
  es: [
    "Ajustes",
    "Idioma del navegador",
    "Buscar en ajustes",
    "Busca o escribe una dirección",
    "Nueva pestaña",
    "Cerrar pestaña",
    "Nueva ventana de incógnito",
    "Minimizar",
    "Maximizar",
    "Restaurar",
    "Cerrar ventana",
    "Atrás",
    "Adelante",
    "Recargar",
    "Alternar barra lateral",
    "Alternar favorito",
    "Descargas",
    "Buscar pestañas",
    "Menú",
    "Aspecto de sitios",
    "Inicio",
    "Página de inicio",
    "Favoritos",
    "Informe de privacidad",
    "Pestañas cerradas recientemente",
    "Personalizar",
    "General",
    "Fondo",
    "Privacidad y bloqueo",
    "Modo oscuro web",
    "Traducción",
    "Avanzado y atajos",
    "Rendimiento",
    "Acerca de Lantern",
    "Pestañas",
    "Iconos y barra",
    "Búsqueda",
    "Lectura",
    "Temas",
    "Tipografía",
    "Diseño de inicio",
    "Seguridad",
    "Permisos de sitios",
    "Widgets",
    "Laboratorio de filtros",
    "Pantalla y cristal",
    "Navegación",
    "Aspecto",
    "Protección",
    "Sitios web",
    "Resultados",
    "Mostrar más",
    "Borrar todo",
    "Incógnito",
    "Tema",
    "Idioma de destino",
    "Preparar pestañas en segundo plano",
    "Limitar carga en segundo plano",
    "Comandos rápidos",
    "Pestañas verticales",
    "Pestañas horizontales",
    "Revisar pestañas",
    "Grupos guardados",
    "Marcadores e historial",
    "Reabrir pestaña cerrada",
    "Aplicar tema Safari",
  ],
  de: [
    "Einstellungen",
    "Browsersprache",
    "Einstellungen durchsuchen",
    "Suchen oder Adresse eingeben",
    "Neuer Tab",
    "Tab schließen",
    "Neues Inkognitofenster",
    "Minimieren",
    "Maximieren",
    "Wiederherstellen",
    "Fenster schließen",
    "Zurück",
    "Vorwärts",
    "Neu laden",
    "Seitenleiste umschalten",
    "Favorit umschalten",
    "Downloads",
    "Tabs durchsuchen",
    "Menü",
    "Webseitendarstellung",
    "Start",
    "Startseite",
    "Favoriten",
    "Datenschutzbericht",
    "Zuletzt geschlossene Tabs",
    "Anpassen",
    "Allgemein",
    "Hintergrund",
    "Datenschutz und Werbeblocker",
    "Dunkle Webseiten",
    "Übersetzung",
    "Erweitert und Kürzel",
    "Leistung",
    "Über Lantern",
    "Tabs",
    "Symbole und Leiste",
    "Suche",
    "Lesen",
    "Designs",
    "Schrift",
    "Startseitenlayout",
    "Sicherheit",
    "Website-Rechte",
    "Widgets",
    "Filterlabor",
    "Anzeige und Glas",
    "Surfen",
    "Darstellung",
    "Schutz",
    "Websites",
    "Suchergebnisse",
    "Mehr anzeigen",
    "Alle löschen",
    "Inkognito",
    "Design",
    "Zielsprache",
    "Hintergrundtabs vorbereiten",
    "Hintergrundladen begrenzen",
    "Schnellbefehle",
    "Vertikale Tabs",
    "Horizontale Tabs",
    "Tabs prüfen",
    "Gespeicherte Gruppen",
    "Lesezeichen und Verlauf",
    "Geschlossenen Tab öffnen",
    "Safari-Design verwenden",
  ],
  fr: [
    "Réglages",
    "Langue du navigateur",
    "Rechercher un réglage",
    "Rechercher ou saisir une adresse",
    "Nouvel onglet",
    "Fermer l’onglet",
    "Nouvelle fenêtre privée",
    "Réduire",
    "Agrandir",
    "Restaurer",
    "Fermer la fenêtre",
    "Retour",
    "Suivant",
    "Actualiser",
    "Afficher la barre latérale",
    "Modifier les favoris",
    "Téléchargements",
    "Rechercher des onglets",
    "Menu",
    "Apparence des sites",
    "Accueil",
    "Page de démarrage",
    "Favoris",
    "Rapport de confidentialité",
    "Onglets récemment fermés",
    "Personnaliser",
    "Général",
    "Fond d’écran",
    "Confidentialité et publicités",
    "Sites en mode sombre",
    "Traduction",
    "Avancé et raccourcis",
    "Performances",
    "À propos de Lantern",
    "Onglets",
    "Icônes et barre",
    "Recherche",
    "Lecture",
    "Thèmes",
    "Typographie",
    "Disposition de l’accueil",
    "Sécurité",
    "Autorisations des sites",
    "Widgets",
    "Labo des filtres",
    "Affichage et verre",
    "Navigation",
    "Apparence",
    "Protection",
    "Sites web",
    "Résultats",
    "Afficher plus",
    "Tout effacer",
    "Navigation privée",
    "Thème",
    "Langue cible",
    "Préparer les onglets en arrière-plan",
    "Limiter le chargement en arrière-plan",
    "Commandes rapides",
    "Onglets verticaux",
    "Onglets horizontaux",
    "Examiner les onglets",
    "Groupes enregistrés",
    "Signets et historique",
    "Rouvrir l’onglet fermé",
    "Appliquer le thème Safari",
  ],
  it: [
    "Impostazioni",
    "Lingua del browser",
    "Cerca nelle impostazioni",
    "Cerca o inserisci un indirizzo",
    "Nuova scheda",
    "Chiudi scheda",
    "Nuova finestra in incognito",
    "Riduci",
    "Ingrandisci",
    "Ripristina",
    "Chiudi finestra",
    "Indietro",
    "Avanti",
    "Ricarica",
    "Mostra barra laterale",
    "Modifica preferiti",
    "Download",
    "Cerca schede",
    "Menu",
    "Aspetto siti",
    "Home",
    "Pagina iniziale",
    "Preferiti",
    "Resoconto privacy",
    "Schede chiuse di recente",
    "Personalizza",
    "Generali",
    "Sfondo",
    "Privacy e blocco annunci",
    "Siti in modalità scura",
    "Traduzione",
    "Avanzate e scorciatoie",
    "Prestazioni",
    "Informazioni su Lantern",
    "Schede",
    "Icone e strumenti",
    "Ricerca",
    "Lettura",
    "Temi",
    "Tipografia",
    "Layout iniziale",
    "Sicurezza",
    "Permessi siti",
    "Widget",
    "Laboratorio filtri",
    "Schermo e vetro",
    "Navigazione",
    "Aspetto",
    "Protezione",
    "Siti web",
    "Risultati",
    "Mostra altro",
    "Cancella tutto",
    "Incognito",
    "Tema",
    "Lingua di destinazione",
    "Prepara schede in background",
    "Limita caricamento in background",
    "Comandi rapidi",
    "Schede verticali",
    "Schede orizzontali",
    "Controlla schede",
    "Gruppi salvati",
    "Segnalibri e cronologia",
    "Riapri scheda chiusa",
    "Applica tema Safari",
  ],
  pt: [
    "Configurações",
    "Idioma do navegador",
    "Buscar configurações",
    "Pesquisar ou digitar endereço",
    "Nova aba",
    "Fechar aba",
    "Nova janela anônima",
    "Minimizar",
    "Maximizar",
    "Restaurar",
    "Fechar janela",
    "Voltar",
    "Avançar",
    "Recarregar",
    "Alternar barra lateral",
    "Alterar favoritos",
    "Downloads",
    "Buscar abas",
    "Menu",
    "Aparência dos sites",
    "Início",
    "Página inicial",
    "Favoritos",
    "Relatório de privacidade",
    "Abas fechadas recentemente",
    "Personalizar",
    "Geral",
    "Papel de parede",
    "Privacidade e bloqueio",
    "Modo escuro dos sites",
    "Tradução",
    "Avançado e atalhos",
    "Desempenho",
    "Sobre o Lantern",
    "Abas",
    "Ícones e barra",
    "Pesquisa",
    "Leitura",
    "Temas",
    "Tipografia",
    "Layout inicial",
    "Segurança",
    "Permissões de sites",
    "Widgets",
    "Laboratório de filtros",
    "Tela e vidro",
    "Navegação",
    "Aparência",
    "Proteção",
    "Sites",
    "Resultados",
    "Mostrar mais",
    "Limpar tudo",
    "Anônimo",
    "Tema",
    "Idioma de destino",
    "Preparar abas em segundo plano",
    "Limitar carregamento em segundo plano",
    "Comandos rápidos",
    "Abas verticais",
    "Abas horizontais",
    "Revisar abas",
    "Grupos salvos",
    "Favoritos e histórico",
    "Reabrir aba fechada",
    "Aplicar tema Safari",
  ],
  uk: [
    "Налаштування",
    "Мова браузера",
    "Пошук у налаштуваннях",
    "Пошук або введення адреси",
    "Нова вкладка",
    "Закрити вкладку",
    "Нове вікно інкогніто",
    "Згорнути",
    "Розгорнути",
    "Відновити",
    "Закрити вікно",
    "Назад",
    "Уперед",
    "Оновити",
    "Бічна панель",
    "Змінити обране",
    "Завантаження",
    "Пошук вкладок",
    "Меню",
    "Вигляд сайтів",
    "Домівка",
    "Початкова сторінка",
    "Обране",
    "Звіт про приватність",
    "Нещодавно закриті вкладки",
    "Налаштувати",
    "Загальні",
    "Шпалери",
    "Приватність і блокування",
    "Темні сайти",
    "Переклад",
    "Додатково та клавіші",
    "Швидкодія",
    "Про Lantern",
    "Вкладки",
    "Значки і панель",
    "Пошук",
    "Читання",
    "Теми",
    "Типографіка",
    "Макет домашньої сторінки",
    "Безпека",
    "Дозволи сайтів",
    "Віджети",
    "Лабораторія фільтрів",
    "Екран і скло",
    "Перегляд",
    "Вигляд",
    "Захист",
    "Вебсайти",
    "Результати",
    "Показати більше",
    "Очистити все",
    "Інкогніто",
    "Тема",
    "Мова перекладу",
    "Підготувати фонові вкладки",
    "Обмежити фонове завантаження",
    "Швидкі команди",
    "Вертикальні вкладки",
    "Горизонтальні вкладки",
    "Переглянути вкладки",
    "Збережені групи",
    "Закладки та історія",
    "Відкрити закриту вкладку",
    "Застосувати тему Safari",
  ],
  ja: [
    "設定",
    "ブラウザの言語",
    "設定を検索",
    "検索またはアドレスを入力",
    "新しいタブ",
    "タブを閉じる",
    "新しいシークレット ウィンドウ",
    "最小化",
    "最大化",
    "元に戻す",
    "ウィンドウを閉じる",
    "戻る",
    "進む",
    "再読み込み",
    "サイドバーを切り替え",
    "お気に入りを切り替え",
    "ダウンロード",
    "タブを検索",
    "メニュー",
    "サイトの外観",
    "ホーム",
    "スタートページ",
    "お気に入り",
    "プライバシーレポート",
    "最近閉じたタブ",
    "カスタマイズ",
    "一般",
    "壁紙",
    "プライバシーと広告ブロック",
    "サイトのダークモード",
    "翻訳",
    "詳細とショートカット",
    "パフォーマンス",
    "Lanternについて",
    "タブ",
    "アイコンとツールバー",
    "検索",
    "閲覧",
    "テーマ",
    "書体",
    "ホームの配置",
    "セキュリティ",
    "サイトの権限",
    "ウィジェット",
    "フィルターラボ",
    "表示とガラス",
    "ブラウジング",
    "外観",
    "保護",
    "ウェブサイト",
    "検索結果",
    "詳細を表示",
    "すべて消去",
    "シークレット",
    "テーマ",
    "翻訳先の言語",
    "バックグラウンドタブの準備",
    "バックグラウンド読み込みを制限",
    "クイックコマンド",
    "縦型タブ",
    "横型タブ",
    "タブの確認",
    "保存したグループ",
    "ブックマークと履歴",
    "閉じたタブを開く",
    "Safariテーマを適用",
  ],
  zh: [
    "设置",
    "浏览器语言",
    "搜索设置",
    "搜索或输入网址",
    "新建标签页",
    "关闭标签页",
    "新建无痕窗口",
    "最小化",
    "最大化",
    "还原",
    "关闭窗口",
    "后退",
    "前进",
    "刷新",
    "切换侧栏",
    "切换收藏",
    "下载",
    "搜索标签页",
    "菜单",
    "网站外观",
    "主页",
    "起始页",
    "收藏夹",
    "隐私报告",
    "最近关闭的标签页",
    "自定义",
    "常规",
    "壁纸",
    "隐私与广告拦截",
    "网站深色模式",
    "翻译",
    "高级与快捷键",
    "性能",
    "关于 Lantern",
    "标签页",
    "图标与工具栏",
    "搜索",
    "阅读",
    "主题",
    "字体",
    "主页布局",
    "安全",
    "网站权限",
    "小组件",
    "过滤实验室",
    "显示与玻璃效果",
    "浏览",
    "外观",
    "防护",
    "网站",
    "搜索结果",
    "显示更多",
    "全部清除",
    "无痕模式",
    "主题",
    "目标语言",
    "准备后台标签页",
    "限制后台加载",
    "快捷命令",
    "垂直标签页",
    "水平标签页",
    "检查标签页",
    "已保存的分组",
    "书签和历史记录",
    "重新打开关闭的标签页",
    "应用 Safari 主题",
  ],
  ko: [
    "설정",
    "브라우저 언어",
    "설정 검색",
    "검색 또는 주소 입력",
    "새 탭",
    "탭 닫기",
    "새 시크릿 창",
    "최소화",
    "최대화",
    "복원",
    "창 닫기",
    "뒤로",
    "앞으로",
    "새로고침",
    "사이드바 전환",
    "즐겨찾기 전환",
    "다운로드",
    "탭 검색",
    "메뉴",
    "웹사이트 모양",
    "홈",
    "시작 페이지",
    "즐겨찾기",
    "개인정보 보호 보고서",
    "최근 닫은 탭",
    "맞춤설정",
    "일반",
    "배경화면",
    "개인정보 및 광고 차단",
    "웹사이트 다크 모드",
    "번역",
    "고급 및 단축키",
    "성능",
    "Lantern 정보",
    "탭",
    "아이콘 및 도구 모음",
    "검색",
    "읽기",
    "테마",
    "글꼴",
    "홈 레이아웃",
    "보안",
    "사이트 권한",
    "위젯",
    "필터 실험실",
    "화면 및 유리 효과",
    "탐색",
    "모양",
    "보호",
    "웹사이트",
    "검색 결과",
    "더 보기",
    "모두 지우기",
    "시크릿",
    "테마",
    "대상 언어",
    "백그라운드 탭 준비",
    "백그라운드 로드 제한",
    "빠른 명령",
    "세로 탭",
    "가로 탭",
    "탭 검토",
    "저장된 그룹",
    "북마크 및 방문 기록",
    "닫은 탭 다시 열기",
    "Safari 테마 적용",
  ],
  nl: [
    "Instellingen",
    "Browsertaal",
    "Instellingen zoeken",
    "Zoek of typ een adres",
    "Nieuw tabblad",
    "Tabblad sluiten",
    "Nieuw incognitovenster",
    "Minimaliseren",
    "Maximaliseren",
    "Herstellen",
    "Venster sluiten",
    "Terug",
    "Vooruit",
    "Herladen",
    "Zijbalk tonen",
    "Favoriet wijzigen",
    "Downloads",
    "Tabbladen zoeken",
    "Menu",
    "Websiteweergave",
    "Start",
    "Startpagina",
    "Favorieten",
    "Privacyrapport",
    "Onlangs gesloten tabbladen",
    "Aanpassen",
    "Algemeen",
    "Achtergrond",
    "Privacy en advertenties",
    "Donkere websites",
    "Vertaling",
    "Geavanceerd en toetsen",
    "Prestaties",
    "Over Lantern",
    "Tabbladen",
    "Pictogrammen en werkbalk",
    "Zoeken",
    "Lezen",
    "Thema’s",
    "Typografie",
    "Startindeling",
    "Beveiliging",
    "Siterechten",
    "Widgets",
    "Filterlab",
    "Scherm en glas",
    "Browsen",
    "Weergave",
    "Bescherming",
    "Websites",
    "Resultaten",
    "Meer tonen",
    "Alles wissen",
    "Incognito",
    "Thema",
    "Doeltaal",
    "Tabbladen voorbereiden",
    "Laden op achtergrond beperken",
    "Snelle opdrachten",
    "Verticale tabbladen",
    "Horizontale tabbladen",
    "Tabbladen bekijken",
    "Opgeslagen groepen",
    "Bladwijzers en geschiedenis",
    "Gesloten tabblad heropenen",
    "Safari-thema toepassen",
  ],
  tr: [
    "Ayarlar",
    "Tarayıcı dili",
    "Ayarlarda ara",
    "Ara veya adres gir",
    "Yeni sekme",
    "Sekmeyi kapat",
    "Yeni gizli pencere",
    "Simge durumuna küçült",
    "Ekranı kapla",
    "Geri yükle",
    "Pencereyi kapat",
    "Geri",
    "İleri",
    "Yenile",
    "Kenar çubuğunu aç/kapat",
    "Favoriyi değiştir",
    "İndirilenler",
    "Sekmelerde ara",
    "Menü",
    "Site görünümü",
    "Ana sayfa",
    "Başlangıç sayfası",
    "Favoriler",
    "Gizlilik raporu",
    "Son kapatılan sekmeler",
    "Özelleştir",
    "Genel",
    "Duvar kağıdı",
    "Gizlilik ve reklam engelleme",
    "Sitelerde koyu mod",
    "Çeviri",
    "Gelişmiş ve kısayollar",
    "Performans",
    "Lantern hakkında",
    "Sekmeler",
    "Simgeler ve araçlar",
    "Arama",
    "Okuma",
    "Temalar",
    "Yazı biçimi",
    "Ana sayfa düzeni",
    "Güvenlik",
    "Site izinleri",
    "Araçlar",
    "Filtre laboratuvarı",
    "Ekran ve cam",
    "Gezinme",
    "Görünüm",
    "Koruma",
    "Siteler",
    "Arama sonuçları",
    "Daha fazla göster",
    "Tümünü temizle",
    "Gizli",
    "Tema",
    "Hedef dil",
    "Arka plan sekmelerini hazırla",
    "Arka planda yüklemeyi sınırla",
    "Hızlı komutlar",
    "Dikey sekmeler",
    "Yatay sekmeler",
    "Sekmeleri incele",
    "Kayıtlı gruplar",
    "Yer imleri ve geçmiş",
    "Kapatılan sekmeyi aç",
    "Safari temasını uygula",
  ],
  ru: [
    "Настройки",
    "Язык браузера",
    "Поиск настроек",
    "Поиск или ввод адреса",
    "Новая вкладка",
    "Закрыть вкладку",
    "Новое окно инкогнито",
    "Свернуть",
    "Развернуть",
    "Восстановить",
    "Закрыть окно",
    "Назад",
    "Вперёд",
    "Обновить",
    "Боковая панель",
    "Изменить избранное",
    "Загрузки",
    "Поиск вкладок",
    "Меню",
    "Оформление сайтов",
    "Домой",
    "Начальная страница",
    "Избранное",
    "Отчёт о конфиденциальности",
    "Недавно закрытые вкладки",
    "Настроить",
    "Основные",
    "Обои",
    "Приватность и блокировка",
    "Тёмные сайты",
    "Перевод",
    "Дополнительно и клавиши",
    "Производительность",
    "О Lantern",
    "Вкладки",
    "Значки и панель",
    "Поиск",
    "Чтение",
    "Темы",
    "Шрифты",
    "Макет главной",
    "Безопасность",
    "Разрешения сайтов",
    "Виджеты",
    "Лаборатория фильтров",
    "Экран и стекло",
    "Просмотр",
    "Оформление",
    "Защита",
    "Сайты",
    "Результаты",
    "Показать больше",
    "Очистить всё",
    "Инкогнито",
    "Тема",
    "Язык перевода",
    "Подготовить фоновые вкладки",
    "Ограничить фоновую загрузку",
    "Быстрые команды",
    "Вертикальные вкладки",
    "Горизонтальные вкладки",
    "Обзор вкладок",
    "Сохранённые группы",
    "Закладки и история",
    "Открыть закрытую вкладку",
    "Применить тему Safari",
  ],
  sv: [
    "Inställningar",
    "Webbläsarspråk",
    "Sök i inställningar",
    "Sök eller skriv en adress",
    "Ny flik",
    "Stäng flik",
    "Nytt inkognitofönster",
    "Minimera",
    "Maximera",
    "Återställ",
    "Stäng fönster",
    "Bakåt",
    "Framåt",
    "Läs in igen",
    "Visa sidofält",
    "Ändra favorit",
    "Hämtningar",
    "Sök flikar",
    "Meny",
    "Webbplatsutseende",
    "Hem",
    "Startsida",
    "Favoriter",
    "Integritetsrapport",
    "Nyligen stängda flikar",
    "Anpassa",
    "Allmänt",
    "Bakgrund",
    "Integritet och annonsblockering",
    "Mörka webbplatser",
    "Översättning",
    "Avancerat och kortkommandon",
    "Prestanda",
    "Om Lantern",
    "Flikar",
    "Ikoner och verktygsfält",
    "Sök",
    "Läsning",
    "Teman",
    "Typografi",
    "Startsidelayout",
    "Säkerhet",
    "Webbplatsbehörigheter",
    "Widgetar",
    "Filterlabb",
    "Skärm och glas",
    "Surfning",
    "Utseende",
    "Skydd",
    "Webbplatser",
    "Sökresultat",
    "Visa mer",
    "Rensa allt",
    "Inkognito",
    "Tema",
    "Målspråk",
    "Förbered bakgrundsflikar",
    "Begränsa bakgrundsladdning",
    "Snabbkommandon",
    "Lodräta flikar",
    "Vågräta flikar",
    "Granska flikar",
    "Sparade grupper",
    "Bokmärken och historik",
    "Öppna stängd flik",
    "Använd Safari-tema",
  ],
  id: [
    "Setelan",
    "Bahasa peramban",
    "Cari setelan",
    "Cari atau masukkan alamat",
    "Tab baru",
    "Tutup tab",
    "Jendela samaran baru",
    "Minimalkan",
    "Maksimalkan",
    "Pulihkan",
    "Tutup jendela",
    "Kembali",
    "Maju",
    "Muat ulang",
    "Alihkan bilah samping",
    "Ubah favorit",
    "Unduhan",
    "Cari tab",
    "Menu",
    "Tampilan situs",
    "Beranda",
    "Halaman awal",
    "Favorit",
    "Laporan privasi",
    "Tab yang baru ditutup",
    "Sesuaikan",
    "Umum",
    "Latar belakang",
    "Privasi dan blokir iklan",
    "Mode gelap situs",
    "Terjemahan",
    "Lanjutan dan pintasan",
    "Performa",
    "Tentang Lantern",
    "Tab",
    "Ikon dan bilah alat",
    "Pencarian",
    "Membaca",
    "Tema",
    "Tipografi",
    "Tata letak beranda",
    "Keamanan",
    "Izin situs",
    "Widget",
    "Lab filter",
    "Layar dan kaca",
    "Penjelajahan",
    "Tampilan",
    "Perlindungan",
    "Situs web",
    "Hasil pencarian",
    "Lihat lainnya",
    "Hapus semua",
    "Samaran",
    "Tema",
    "Bahasa tujuan",
    "Siapkan tab latar belakang",
    "Batasi pemuatan latar belakang",
    "Perintah cepat",
    "Tab vertikal",
    "Tab horizontal",
    "Tinjau tab",
    "Grup tersimpan",
    "Markah dan riwayat",
    "Buka kembali tab tertutup",
    "Gunakan tema Safari",
  ],
};
let localeMap = new Map();
const polishLabels = {
  "Browser language": "Język przeglądarki",
  Homepage: "Strona główna",
  "Restore previous session": "Przywróć poprzednią sesję",
  "Download directory": "Katalog pobierania",
  "Use native full screen for the green button":
    "Zielony przycisk włącza pełny ekran",
  Background: "Tło",
  "Offline wallpaper rotation": "Zmiana tapet offline",
  "Photo dimming": "Przyciemnienie zdjęć",
  "Background finish": "Wykończenie tła",
  "Disable online wallpaper requests": "Wyłącz pobieranie tapet z sieci",
  "Block ads and trackers": "Blokuj reklamy i elementy śledzące",
  "Tracking protection": "Ochrona przed śledzeniem",
  "Hide ad containers": "Ukrywaj miejsca po reklamach",
  "Fingerprint protection": "Ochrona przed identyfikacją urządzenia",
  "Allowed hosts": "Dozwolone hosty",
  "Show recent blocked hosts in the shield":
    "Pokaż ostatnio zablokowane hosty w panelu tarczy",
  "Privacy report": "Raport prywatności",
  "Record new visits": "Zapisuj nowe wizyty",
  "Maximum saved visits": "Maksymalna liczba zapisanych wizyt",
  "Exclude hosts from new history and recently closed tabs":
    "Pomijaj te hosty w historii i ostatnio zamkniętych kartach",
  "Remove queries and fragments from new history entries":
    "Pomijaj zapytania i fragmenty w nowych wpisach historii",
  "Remove common tracking parameters": "Usuwaj typowe parametry śledzące",
  "Clear selected data, history, block counts, notes, tasks, countdown and focus sessions":
    "Wyczyść wybrane dane, historię, liczniki, notatki, zadania, odliczanie i sesje skupienia",
  "Clear browsing data": "Wyczyść dane przeglądania",
  "Force dark mode": "Wymuś tryb ciemny",
  "Darkening intensity": "Poziom przyciemnienia",
  "Text contrast": "Kontrast tekstu",
  "Preserve original media": "Zachowaj oryginalne multimedia",
  "Always dark": "Zawsze ciemne",
  "Never dark": "Nigdy ciemne",
  "Target language": "Język docelowy",
  "Suggest translating foreign pages":
    "Proponuj tłumaczenie stron obcojęzycznych",
  "Translate in a new tab": "Tłumacz w nowej karcie",
  "Omit queries and fragments when translating":
    "Pomijaj zapytania i fragmenty przy tłumaczeniu",
  "Translation shortcut": "Skrót tłumaczenia",
  "Keyboard shortcuts": "Skróty klawiaturowe",
  "Export settings JSON": "Eksportuj ustawienia JSON",
  "Import settings JSON": "Importuj ustawienia JSON",
  "User-Agent override": "Własny identyfikator User-Agent",
  "DNS over HTTPS": "DNS przez HTTPS",
  "Start Page heading": "Nagłówek strony startowej",
  "Lantern mark": "Logo Lantern",
  "Search bar": "Pasek wyszukiwania",
  "Search shape": "Kształt paska wyszukiwania",
  "Clock and date": "Zegar i data",
  "Clock format": "Format zegara",
  "Date beside clock": "Data obok zegara",
  "Date format": "Format daty",
  Favorites: "Ulubione",
  "Frequently Visited": "Często odwiedzane",
  "Open favorites in new tabs": "Otwieraj ulubione w nowych kartach",
  "Favorite icon size": "Rozmiar ikon ulubionych",
  "Links per section": "Liczba odnośników w sekcji",
  "Shortcut strip": "Pasek skrótów",
  "Saved sets on Home": "Zapisane zestawy na stronie głównej",
  "Hide empty sections": "Ukryj puste sekcje",
  "Tab activity and memory settings": "Aktywność kart i ustawienia pamięci",
  "Target loaded tabs": "Docelowa liczba załadowanych kart",
  "Reduce background memory": "Ogranicz pamięć kart w tle",
  "Load restored tabs on demand": "Wczytuj przywrócone karty na żądanie",
  "Limit background loading": "Ogranicz ładowanie w tle",
  "Prepare background tabs": "Przygotuj karty w tle",
  "Unload idle background tabs": "Usypiaj nieaktywne karty w tle",
  "Minutes before unloading": "Minuty do uśpienia",
  "Always keep these sites active": "Zawsze utrzymuj aktywność tych stron",
  "Fast Text": "Szybkie wyświetlanie tekstu",
  "Skip downloadable fonts": "Pomiń pobieranie czcionek",
  "Skip website images": "Pomiń obrazy na stronach",
  "Always load the full site": "Zawsze wczytuj pełną stronę",
  "Hardware acceleration": "Przyspieszenie sprzętowe",
  "About Lantern version creator Rudy12 Rust language engine profile credits":
    "O przeglądarce Lantern",
  "Tab bar": "Pasek kart",
  "Maximum tab width": "Maksymalna szerokość karty",
  "Show icons in tabs": "Pokazuj ikony na kartach",
  "Show tab close buttons": "Pokazuj przyciski zamykania kart",
  "Vertical tab width": "Szerokość kart pionowych",
  "Show filter in vertical tabs": "Pokaż filtr kart pionowych",
  "Left pane width (%)": "Szerokość lewego panelu (%)",
  "Unpin before closing a pinned tab":
    "Wymagaj odpięcia karty przed zamknięciem",
  "Drag tabs to reorder": "Przeciągaj karty, aby zmienić kolejność",
  "Switch to tabs opened from links":
    "Przechodź do kart otwartych z odnośników",
  "Place linked tabs next to the current tab":
    "Umieszczaj nowe karty obok bieżącej",
  "Middle-click a tab to close it": "Zamykaj kartę środkowym przyciskiem myszy",
  "When closing the active tab": "Po zamknięciu aktywnej karty",
  "Open homepage in new tabs": "Otwieraj stronę główną w nowych kartach",
  "Focus address bar on new Start Pages":
    "Ustawiaj kursor w pasku adresu na stronie startowej",
  "Recently closed tabs to keep": "Liczba ostatnio zamkniętych kart",
  "Toolbar icons": "Ikony paska narzędzi",
  "Home button": "Przycisk strony głównej",
  "Bookmark button": "Przycisk zakładek",
  "Privacy shield": "Tarcza prywatności",
  "Reading button": "Przycisk czytania",
  "Translate button": "Przycisk tłumaczenia",
  "Favorite icons": "Ikony ulubionych",
  "Tile shape": "Kształt kafelków",
  "Show favorite names": "Pokazuj nazwy ulubionych",
  "Always show full website address": "Zawsze pokazuj pełny adres strony",
  "Show scheme, host and port when unfocused":
    "Pokazuj protokół, host i port poza edycją",
  "Mark unencrypted HTTP addresses": "Oznaczaj nieszyfrowane adresy HTTP",
  "Flag internationalized hostnames":
    "Oznaczaj umiędzynarodowione nazwy hostów",
  "Search engine": "Wyszukiwarka",
  "Custom search URL": "Własny adres wyszukiwania",
  "Search shortcuts": "Skróty wyszukiwania",
  "Open address and search entries in a new tab":
    "Otwieraj adresy i wyszukiwania w nowej karcie",
  "Default page zoom (%)": "Domyślne powiększenie stron (%)",
  "Minimum article text size": "Minimalny rozmiar tekstu artykułu",
  "Reading font": "Czcionka do czytania",
  "Reading line spacing": "Interlinia",
  "Underline text links": "Podkreślaj odnośniki tekstowe",
  "Reduce page transitions": "Ogranicz przejścia na stronach",
  "Pause CSS animations": "Wstrzymaj animacje CSS",
  Theme: "Motyw",
  "Safari theme and start page": "Motyw Safari i strona startowa",
  "Use Safari Home with the Safari theme":
    "Używaj strony startowej Safari z motywem Safari",
  "Safari favorites": "Ulubione Safari",
  "Show wallpaper on Safari Home": "Pokazuj tapetę na stronie startowej Safari",
  "Show additional Home widgets on Safari Home":
    "Pokazuj dodatkowe widżety na stronie startowej Safari",
  "Theme library": "Biblioteka motywów",
  "Use matching accents on color themes": "Dopasuj akcenty do kolorów motywu",
  "Accent color": "Kolor akcentu",
  "Use personal accent": "Użyj własnego akcentu",
  "Personal accent": "Własny akcent",
  "Switch themes automatically": "Automatycznie zmieniaj motywy",
  "Day theme": "Motyw dzienny",
  "Day starts at": "Początek dnia",
  "Night theme": "Motyw nocny",
  "Night starts at": "Początek nocy",
  "Interface typeface": "Krój pisma interfejsu",
  "Interface text size": "Rozmiar tekstu interfejsu",
  "Tab title size": "Rozmiar tytułów kart",
  "Heading weight": "Grubość nagłówków",
  "Letter spacing (hundredths of an em)":
    "Odstęp między literami (setne części em)",
  "Stronger secondary text": "Wzmocnij tekst pomocniczy",
  "Home layout": "Układ strony głównej",
  "Layout previews": "Podglądy układu",
  "Section order": "Kolejność sekcji",
  "Home width": "Szerokość strony głównej",
  "Top spacing (% of height)": "Górny odstęp (% wysokości)",
  "Favorites per row": "Ulubione w wierszu",
  "Saved Home setups": "Zapisane układy strony głównej",
  "Require HTTPS for navigation": "Wymagaj HTTPS podczas nawigacji",
  "Blocked websites": "Zablokowane witryny",
  "Keep local addresses out of Translate":
    "Nie wysyłaj adresów lokalnych do tłumaczenia",
  "Block risky downloads": "Blokuj ryzykowne pobrania",
  "Block misleading filenames": "Blokuj mylące nazwy plików",
  "Block common archive downloads": "Blokuj pobieranie popularnych archiwów",
  "Block all website downloads": "Blokuj pobieranie plików ze stron",
  "Block HTTP file downloads": "Blokuj pobieranie przez HTTP",
  "Block camera": "Blokuj kamerę",
  "Block microphone": "Blokuj mikrofon",
  "Block location": "Blokuj lokalizację",
  "Block notifications": "Blokuj powiadomienia",
  "Block clipboard reads": "Blokuj odczyt schowka",
  "Block local font enumeration": "Blokuj odczyt listy czcionek lokalnych",
  "Block other sensors": "Blokuj inne czujniki",
  "Block multiple automatic downloads":
    "Blokuj wielokrotne automatyczne pobieranie",
  "Block window management": "Blokuj zarządzanie oknami",
  "Widget presets": "Zestawy widżetów",
  "Arrange and show widgets": "Rozmieszczaj i wyświetlaj widżety",
  "Widget layout": "Układ widżetów",
  "Widget spacing": "Odstępy między widżetami",
  "First widget": "Pierwszy widżet",
  "Focus duration in minutes": "Czas skupienia w minutach",
  "Note height in lines": "Wysokość notatki w wierszach",
  "Hide note until clicked": "Ukrywaj notatkę do kliknięcia",
  "First clock": "Pierwszy zegar",
  "Second clock": "Drugi zegar",
  "Third clock": "Trzeci zegar",
  "Calendar weeks start on Monday": "Tydzień zaczyna się w poniedziałek",
  "Daily focus target": "Dzienny cel skupienia",
  "Privacy Report": "Raport prywatności",
  "Reading List": "Lista do przeczytania",
  "Quick Note": "Szybka notatka",
  "Focus Timer": "Minutnik skupienia",
  "Recently Closed": "Ostatnio zamknięte",
  "Recent Visits": "Ostatnie wizyty",
  "Tab Activity": "Aktywność kart",
  Checklist: "Lista zadań",
  Calendar: "Kalendarz",
  "World clocks": "Zegary światowe",
  Countdown: "Odliczanie",
  Calculator: "Kalkulator",
  "Unit converter": "Przelicznik jednostek",
  "Seven-day report": "Raport tygodniowy",
  "Pinned tabs": "Przypięte karty",
  "Focus goal": "Cel skupienia",
  "Shortcut guide": "Przewodnik po skrótach",
  "Filter checker": "Sprawdzanie filtrów",
  "Filter list URLs": "Adresy list filtrów",
  "Personal filters": "Własne filtry",
  "Block selected social embeds": "Blokuj wybrane treści społecznościowe",
  "Hide common newsletter and app prompts":
    "Ukrywaj typowe zachęty do newsletterów i aplikacji",
  "Liquid Glass preview": "Podgląd Liquid Glass",
  "Liquid Glass": "Liquid Glass",
  "Edge highlights": "Podświetlenie krawędzi",
  "Spring strength": "Siła sprężystości",
  "Liquid lettering": "Płynne litery",
  "Reduce transparency effects": "Ogranicz przezroczystość",
  "Glass blur": "Rozmycie szkła",
  "Glass opacity": "Krycie szkła",
  "Solid surfaces instead of glass":
    "Nieprzezroczyste powierzchnie zamiast szkła",
  "Interface animations": "Animacje interfejsu",
  "Animation pace": "Tempo animacji",
  "Interface spacing": "Odstępy w interfejsie",
  "Corner radius": "Promień narożników",
  "Menus, toolbar and settings. Some text stays in English.":
    "Menu, pasek narzędzi i ustawienia. Niektóre teksty pozostają po angielsku.",
  "Off loads every link you open immediately. On uses the limit below.":
    "Wyłącz, aby od razu ładować każdy otwarty odnośnik. Po włączeniu obowiązuje poniższy limit.",
  "Start loading this many links you open in the background. Zero waits for a click. Excludes incognito and restored tabs.":
    "Liczba odnośników wczytywanych z wyprzedzeniem. Zero oznacza wczytywanie po kliknięciu. Nie dotyczy kart przywróconych i incognito.",
  History: "Historia",
  "Reading list": "Lista do przeczytania",
  Light: "Jasny",
  Dark: "Ciemny",
  System: "Systemowy",
  Standard: "Standardowa",
  Strict: "Ścisła",
  Separate: "Osobny",
  Compact: "Kompaktowy",
  Vertical: "Pionowy",
  "Close Settings": "Zamknij ustawienia",
  "Send page URL to Google Translate": "Wyślij adres strony do Tłumacza Google",
  "Set as homepage": "Ustaw jako stronę główną",
  Tab: "Karta",
  "This session": "Ta sesja",
  "Blocked hosts": "Zablokowane hosty",
  "Sites with blocked requests": "Witryny z zablokowanymi żądaniami",
  "Privacy activity": "Aktywność ochrony",
  "Lantern helps prevent tracking across websites.":
    "Lantern pomaga zapobiegać śledzeniu między witrynami.",
  "Ad and tracker blocking is paused.":
    "Blokowanie reklam i śledzenia jest wstrzymane.",
  "Tabs you close during this session will appear here.":
    "Tutaj pojawią się karty zamknięte podczas tej sesji.",
  " requests blocked today": " zablokowanych żądań dzisiaj",
  "Save for Later": "Zapisz na później",
  "Split view": "Podziel widok",
  "Exit split view": "Zakończ podział widoku",
  "Current tab": "Bieżąca karta",
  "System default": "Język systemu",
};
// Extended catalogs use stable English source labels. Decode only the selected locale.
const settingLabels =
  "Browser language|Homepage|Restore previous session|Download directory|Use native full screen for the green button|Background|Offline wallpaper rotation|Photo dimming|Background finish|Disable online wallpaper requests|Block ads and trackers|Tracking protection|Hide ad containers|Fingerprint protection|Allowed hosts|Show recent blocked hosts in the shield|Privacy report|Record new visits|Maximum saved visits|Exclude hosts from new history and recently closed tabs|Remove queries and fragments from new history entries|Remove common tracking parameters|Clear selected data, history, block counts, notes, tasks, countdown and focus sessions|Clear browsing data|Force dark mode|Darkening intensity|Text contrast|Preserve original media|Always dark|Never dark|Target language|Suggest translating foreign pages|Translate in a new tab|Omit queries and fragments when translating|Translation shortcut|Keyboard shortcuts|Export settings JSON|Import settings JSON|User-Agent override|DNS over HTTPS|Start Page heading|Lantern mark|Search bar|Search shape|Clock and date|Clock format|Date beside clock|Date format|Favorites|Frequently Visited|Open favorites in new tabs|Favorite icon size|Links per section|Saved sets on Home|Hide empty sections|Tab activity and memory settings|Target loaded tabs|Reduce background memory|Load restored tabs on demand|Limit background loading|Prepare background tabs|Unload idle background tabs|Minutes before unloading|Always keep these sites active|Fast Text|Skip downloadable fonts|Skip website images|Always load the full site|Hardware acceleration|About Lantern version creator Rudy12 Rust language engine profile credits|Tab bar|Maximum tab width|Show icons in tabs|Show tab close buttons|Vertical tab width|Show filter in vertical tabs|Left pane width (%)|Unpin before closing a pinned tab|Drag tabs to reorder|Switch to tabs opened from links|Place linked tabs next to the current tab|Middle-click a tab to close it|When closing the active tab|Open homepage in new tabs|Focus address bar on new Start Pages|Recently closed tabs to keep|Toolbar icons|Home button|Bookmark button|Privacy shield|Reading button|Translate button|Favorite icons|Tile shape|Show favorite names|Always show full website address|Show scheme, host and port when unfocused|Mark unencrypted HTTP addresses|Flag internationalized hostnames|Search engine|Custom search URL|Search shortcuts|Open address and search entries in a new tab|Default page zoom (%)|Minimum article text size|Reading font|Reading line spacing|Underline text links|Reduce page transitions|Pause CSS animations|Theme|Safari theme and start page|Use Safari Home with the Safari theme|Safari favorites|Show wallpaper on Safari Home|Show additional Home widgets on Safari Home|Theme library|Use matching accents on color themes|Accent color|Use personal accent|Personal accent|Switch themes automatically|Day theme|Day starts at|Night theme|Night starts at|Interface typeface|Interface text size|Tab title size|Heading weight|Letter spacing (hundredths of an em)|Stronger secondary text|Home layout|Layout previews|Section order|Home width|Top spacing (% of height)|Favorites per row|Saved Home setups|Require HTTPS for navigation|Blocked websites|Keep local addresses out of Translate|Block risky downloads|Block misleading filenames|Block common archive downloads|Block all website downloads|Block HTTP file downloads|Block camera|Block microphone|Block location|Block notifications|Block clipboard reads|Block local font enumeration|Block other sensors|Block multiple automatic downloads|Block window management|Widget presets|Arrange and show widgets|Widget layout|Widget spacing|First widget|Focus duration in minutes|Note height in lines|Hide note until clicked|First clock|Second clock|Third clock|Calendar weeks start on Monday|Daily focus target|Privacy Report|Reading List|Quick Note|Focus Timer|Recently Closed|Recent Visits|Tab Activity|Checklist|Calendar|World clocks|Countdown|Calculator|Unit converter|Seven-day report|Pinned tabs|Focus goal|Shortcut guide|Filter checker|Filter list URLs|Personal filters|Block selected social embeds|Hide common newsletter and app prompts|Liquid Glass preview|Liquid Glass|Edge highlights|Spring strength|Liquid lettering|Reduce transparency effects|Glass blur|Glass opacity|Solid surfaces instead of glass|Interface animations|Animation pace|Interface spacing|Corner radius|Library|Search library|Close Library|Add favorite|Remove favorite|History|Save for Later|Close Settings|Website appearance|Send page URL to Google Translate|System default|Loaded|Asleep|Protected|Released|Incognito|New Tab|Blocked today|Search tabs|This session|Blocked hosts|Sites with blocked requests|Privacy activity|Lantern helps prevent tracking across websites.|Ad and tracker blocking is paused.|Tabs you close during this session will appear here.|Start|Pause|Resume|Clear data…|Export…|Import…";
const translatedLabels = {
  es: "Idioma del navegador|Página de inicio|Restaurar sesión anterior|Carpeta de descargas|Pantalla completa nativa con el botón verde|Fondo|Rotación sin conexión|Oscurecer foto|Acabado del fondo|Desactivar fondos en línea|Bloquear anuncios y rastreadores|Protección contra rastreo|Ocultar espacios publicitarios|Protección contra huellas digitales|Sitios permitidos|Mostrar bloqueos recientes en el escudo|Informe de privacidad|Guardar visitas|Límite de visitas guardadas|Excluir dominios del historial y pestañas cerradas|Omitir consultas y fragmentos del historial|Quitar parámetros de rastreo|Borrado selectivo|Borrar datos de navegación|Forzar modo oscuro|Intensidad|Contraste del texto|Conservar multimedia|Siempre oscuro|Nunca oscuro|Idioma de destino|Sugerir traducciones|Traducir en pestaña nueva|Omitir consultas y fragmentos al traducir|Atajo de traducción|Atajos de teclado|Exportar ajustes JSON|Importar ajustes JSON|Agente de usuario personalizado|DNS sobre HTTPS|Título de inicio|Logo de Lantern|Barra de búsqueda|Forma de la barra|Reloj y fecha|Formato de hora|Fecha junto al reloj|Formato de fecha|Favoritos|Sitios frecuentes|Abrir favoritos en nuevas pestañas|Tamaño de iconos|Enlaces por sección|Grupos en inicio|Ocultar secciones vacías|Actividad y memoria|Objetivo de pestañas cargadas|Reducir memoria en segundo plano|Restaurar pestañas bajo demanda|Limitar carga en segundo plano|Preparar pestañas en segundo plano|Suspender pestañas inactivas|Minutos antes de suspender|Mantener estos sitios activos|Texto rápido|Omitir fuentes descargables|Omitir imágenes web|Cargar siempre el sitio completo|Aceleración por hardware|Acerca de Lantern|Barra de pestañas|Ancho máximo|Iconos en pestañas|Botones de cierre|Ancho de pestañas verticales|Filtro de pestañas verticales|Ancho izquierdo (%)|Desfijar antes de cerrar|Arrastrar para reordenar|Cambiar a la pestaña del enlace|Abrir enlaces junto a la actual|Cerrar con clic central|Al cerrar la pestaña activa|Abrir inicio en nuevas pestañas|Enfocar la barra al abrir inicio|Límite de pestañas cerradas|Iconos de la barra|Botón de inicio|Botón de favoritos|Escudo de privacidad|Botón de lectura|Botón de traducción|Iconos favoritos|Forma de mosaicos|Nombres de favoritos|Mostrar dirección completa|Mostrar protocolo, dominio y puerto|Marcar direcciones HTTP|Avisar de dominios internacionalizados|Buscador|URL de búsqueda personalizada|Atajos de búsqueda|Abrir búsquedas en nueva pestaña|Zoom predeterminado (%)|Tamaño mínimo del texto|Fuente de lectura|Interlineado|Subrayar enlaces|Reducir transiciones|Pausar animaciones CSS|Tema|Tema e inicio Safari|Inicio Safari con tema Safari|Favoritos Safari|Fondo en inicio Safari|Widgets en inicio Safari|Biblioteca de temas|Acentos a juego|Color de acento|Usar acento propio|Acento propio|Cambiar tema automáticamente|Tema diurno|Inicio del día|Tema nocturno|Inicio de la noche|Fuente de interfaz|Tamaño del texto|Tamaño de títulos de pestañas|Grosor de títulos|Espaciado de letras|Reforzar texto secundario|Diseño de inicio|Vistas previas|Orden de secciones|Ancho de inicio|Margen superior (%)|Favoritos por fila|Diseños guardados|Exigir HTTPS|Sitios bloqueados|No traducir direcciones locales|Bloquear descargas peligrosas|Bloquear nombres engañosos|Bloquear archivos comprimidos|Bloquear todas las descargas|Bloquear descargas HTTP|Bloquear cámara|Bloquear micrófono|Bloquear ubicación|Bloquear notificaciones|Bloquear lectura del portapapeles|Bloquear lista de fuentes|Bloquear sensores|Bloquear descargas múltiples|Bloquear gestión de ventanas|Estilos de widgets|Organizar widgets|Diseño de widgets|Espacio entre widgets|Primer widget|Minutos de concentración|Líneas de nota|Ocultar nota hasta pulsar|Primer reloj|Segundo reloj|Tercer reloj|Semana desde el lunes|Objetivo diario|Informe de privacidad|Lista de lectura|Nota rápida|Temporizador|Cerradas recientemente|Visitas recientes|Actividad de pestañas|Tareas|Calendario|Relojes mundiales|Cuenta atrás|Calculadora|Conversor|Informe semanal|Pestañas fijadas|Objetivo de concentración|Guía de atajos|Comprobar filtros|URL de listas|Filtros personales|Bloquear contenido social|Ocultar avisos de suscripción|Vista previa de Liquid Glass|Liquid Glass|Brillo de bordes|Intensidad del rebote|Texto líquido|Reducir transparencia|Desenfoque|Opacidad|Superficies sólidas|Animaciones de interfaz|Velocidad de animación|Espaciado|Radio de esquinas|Biblioteca|Buscar en biblioteca|Cerrar biblioteca|Añadir favorito|Quitar favorito|Historial|Guardar para después|Cerrar ajustes|Apariencia del sitio|Traducir con Google|Predeterminado del sistema|Cargadas|Suspendidas|Protegidas|Liberadas|Modo incógnito|Nueva pestaña|Bloqueados hoy|Buscar pestañas|Esta sesión|Dominios bloqueados|Sitios con bloqueos|Actividad de privacidad|Lantern ayuda a evitar el rastreo entre sitios.|El bloqueo está en pausa.|Aquí aparecerán las pestañas que cierres.|Inicio|Pausa|Continuar|Borrar datos…|Exportar…|Importar…",
  de: "Browsersprache|Startseite|Letzte Sitzung wiederherstellen|Downloadordner|Grüne Taste für Vollbild|Hintergrund|Offline-Bildwechsel|Abdunklung|Hintergrundeffekt|Online-Hintergründe deaktivieren|Werbung und Tracker blockieren|Tracking-Schutz|Werbeflächen ausblenden|Schutz vor Fingerprinting|Erlaubte Hosts|Letzte Sperren im Schild|Datenschutzbericht|Besuche speichern|Besuchslimit|Hosts aus Verlauf und geschlossenen Tabs ausschließen|Abfragen und Fragmente aus Verlauf entfernen|Tracking-Parameter entfernen|Daten gezielt löschen|Browserdaten löschen|Dunkelmodus erzwingen|Abdunklung|Textkontrast|Medien beibehalten|Immer dunkel|Nie dunkel|Zielsprache|Übersetzung vorschlagen|In neuem Tab übersetzen|Abfragen und Fragmente weglassen|Übersetzungskürzel|Tastenkürzel|Einstellungen als JSON exportieren|JSON importieren|Eigener User-Agent|DNS über HTTPS|Startseitentitel|Lantern-Logo|Suchleiste|Suchfeldform|Uhr und Datum|Zeitformat|Datum neben Uhr|Datumsformat|Favoriten|Häufig besucht|Favoriten in neuen Tabs öffnen|Symbolgröße|Links pro Abschnitt|Gruppen auf Startseite|Leere Bereiche ausblenden|Tabaktivität und Speicher|Zielzahl geladener Tabs|Hintergrundspeicher reduzieren|Tabs bei Bedarf wiederherstellen|Hintergrundladen begrenzen|Hintergrundtabs vorbereiten|Inaktive Tabs entladen|Minuten bis zum Entladen|Diese Seiten aktiv halten|Schneller Text|Webfonts überspringen|Webbilder überspringen|Immer vollständig laden|Hardwarebeschleunigung|Über Lantern|Tableiste|Maximale Tabbreite|Tabsymbole|Schließen-Schaltflächen|Vertikale Tabbreite|Vertikaler Tabfilter|Linke Breite (%)|Vor dem Schließen lösen|Zum Sortieren ziehen|Zu geöffneten Links wechseln|Links neben aktuellem Tab öffnen|Mit Mittelklick schließen|Beim Schließen des aktiven Tabs|Startseite in neuen Tabs|Adressleiste auf Startseite fokussieren|Geschlossene Tabs behalten|Leistensymbole|Starttaste|Lesezeichentaste|Datenschutzschild|Lesetaste|Übersetzungstaste|Favoritensymbole|Kachelform|Favoritennamen|Vollständige Adresse anzeigen|Protokoll, Host und Port zeigen|HTTP-Adressen markieren|Internationale Hostnamen markieren|Suchmaschine|Eigene Such-URL|Suchkürzel|Suche in neuem Tab öffnen|Standardzoom (%)|Mindestschriftgröße|Leseschrift|Zeilenabstand|Links unterstreichen|Übergänge reduzieren|CSS-Animationen pausieren|Design|Safari-Design und Startseite|Safari-Startseite mit Safari-Design|Safari-Favoriten|Safari-Hintergrund anzeigen|Zusätzliche Safari-Widgets|Designbibliothek|Passende Akzente|Akzentfarbe|Eigenen Akzent verwenden|Eigener Akzent|Automatisch wechseln|Tagesdesign|Tagesbeginn|Nachtdesign|Nachtbeginn|Oberflächenschrift|Textgröße|Tabtitelgröße|Überschriftenstärke|Zeichenabstand|Sekundärtext verstärken|Startseitenlayout|Vorschau|Abschnittsfolge|Startseitenbreite|Oberer Abstand (%)|Favoriten pro Reihe|Gespeicherte Layouts|HTTPS erzwingen|Gesperrte Seiten|Lokale Adressen nicht übersetzen|Riskante Downloads sperren|Irreführende Dateinamen sperren|Archive sperren|Alle Downloads sperren|HTTP-Downloads sperren|Kamera sperren|Mikrofon sperren|Standort sperren|Benachrichtigungen sperren|Zwischenablage schützen|Schriftabfrage sperren|Sensoren sperren|Mehrfachdownloads sperren|Fensterverwaltung sperren|Widget-Vorlagen|Widgets anordnen|Widget-Layout|Widget-Abstand|Erstes Widget|Fokusdauer in Minuten|Notizzeilen|Notiz bis zum Klick verbergen|Erste Uhr|Zweite Uhr|Dritte Uhr|Woche beginnt montags|Tagesziel|Datenschutzbericht|Leseliste|Kurznotiz|Fokus-Timer|Zuletzt geschlossen|Letzte Besuche|Tabaktivität|Checkliste|Kalender|Weltuhren|Countdown|Rechner|Einheitenrechner|Wochenbericht|Angeheftete Tabs|Fokusziel|Tastenhilfe|Filterprüfung|Filterlisten-URLs|Eigene Filter|Soziale Einbettungen sperren|Abo- und App-Hinweise verbergen|Liquid Glass Vorschau|Liquid Glass|Kantenglanz|Federstärke|Fließende Schrift|Transparenz reduzieren|Unschärfe|Deckkraft|Feste Flächen|Animationen|Animationsgeschwindigkeit|Abstände|Eckenradius|Bibliothek|Bibliothek durchsuchen|Bibliothek schließen|Favorit hinzufügen|Favorit entfernen|Verlauf|Für später speichern|Einstellungen schließen|Webseitendarstellung|Mit Google übersetzen|Systemstandard|Geladen|Inaktiv|Geschützt|Entladen|Inkognito|Neuer Tab|Heute blockiert|Tabs durchsuchen|Diese Sitzung|Blockierte Hosts|Seiten mit Sperren|Datenschutzaktivität|Lantern schützt vor seitenübergreifendem Tracking.|Blockierung pausiert.|Hier erscheinen geschlossene Tabs dieser Sitzung.|Start|Pause|Fortsetzen|Daten löschen…|Exportieren…|Importieren…",
  fr: "Langue du navigateur|Page d’accueil|Restaurer la session|Dossier des téléchargements|Plein écran natif avec le bouton vert|Arrière-plan|Rotation hors ligne|Assombrissement|Finition|Désactiver les fonds en ligne|Bloquer publicités et traqueurs|Protection contre le suivi|Masquer les espaces publicitaires|Protection contre les empreintes|Hôtes autorisés|Afficher les blocages récents|Rapport de confidentialité|Enregistrer les visites|Limite de visites|Exclure ces sites de l’historique et des onglets fermés|Retirer requêtes et fragments de l’historique|Retirer les paramètres de suivi|Effacement sélectif|Effacer les données|Forcer le mode sombre|Intensité|Contraste du texte|Préserver les médias|Toujours sombre|Jamais sombre|Langue cible|Suggérer la traduction|Traduire dans un nouvel onglet|Omettre les requêtes et fragments|Raccourci de traduction|Raccourcis clavier|Exporter les réglages JSON|Importer les réglages JSON|Agent utilisateur personnalisé|DNS via HTTPS|Titre d’accueil|Logo Lantern|Barre de recherche|Forme de la barre|Horloge et date|Format horaire|Date près de l’heure|Format de date|Favoris|Sites fréquents|Ouvrir les favoris dans de nouveaux onglets|Taille des icônes|Liens par section|Groupes sur l’accueil|Masquer les sections vides|Activité et mémoire|Nombre cible d’onglets chargés|Réduire la mémoire en arrière-plan|Restaurer à la demande|Limiter le chargement en arrière-plan|Préparer les onglets en arrière-plan|Suspendre les onglets inactifs|Délai en minutes|Garder ces sites actifs|Texte rapide|Ignorer les polices web|Ignorer les images|Toujours charger le site complet|Accélération matérielle|À propos de Lantern|Barre d’onglets|Largeur maximale|Icônes des onglets|Boutons de fermeture|Largeur des onglets verticaux|Filtre vertical|Largeur à gauche (%)|Désépingler avant de fermer|Glisser pour réorganiser|Activer les onglets ouverts par lien|Placer les liens à côté|Fermer par clic central|À la fermeture de l’onglet actif|Accueil dans les nouveaux onglets|Activer la barre d’adresse au démarrage|Onglets fermés à garder|Icônes de la barre|Bouton d’accueil|Bouton des favoris|Bouclier de confidentialité|Bouton de lecture|Bouton de traduction|Icônes des favoris|Forme des tuiles|Noms des favoris|Afficher l’adresse complète|Afficher protocole, hôte et port|Signaler les adresses HTTP|Signaler les domaines internationalisés|Moteur de recherche|URL personnalisée|Raccourcis de recherche|Rechercher dans un nouvel onglet|Zoom par défaut (%)|Taille minimale du texte|Police de lecture|Interligne|Souligner les liens|Réduire les transitions|Suspendre les animations CSS|Thème|Thème et accueil Safari|Accueil Safari avec le thème Safari|Favoris Safari|Fond sur l’accueil Safari|Widgets sur l’accueil Safari|Bibliothèque de thèmes|Accents assortis|Couleur d’accent|Utiliser un accent personnel|Accent personnel|Changer automatiquement|Thème de jour|Début du jour|Thème de nuit|Début de nuit|Police de l’interface|Taille du texte|Taille des titres d’onglets|Graisse des titres|Espacement des lettres|Renforcer le texte secondaire|Disposition d’accueil|Aperçus|Ordre des sections|Largeur d’accueil|Marge supérieure (%)|Favoris par ligne|Dispositions enregistrées|Exiger HTTPS|Sites bloqués|Ne pas traduire les adresses locales|Bloquer les téléchargements risqués|Bloquer les noms trompeurs|Bloquer les archives|Bloquer tous les téléchargements|Bloquer les téléchargements HTTP|Bloquer la caméra|Bloquer le micro|Bloquer la position|Bloquer les notifications|Bloquer la lecture du presse-papiers|Bloquer la liste des polices|Bloquer les capteurs|Bloquer les téléchargements multiples|Bloquer la gestion des fenêtres|Modèles de widgets|Organiser les widgets|Disposition des widgets|Espacement des widgets|Premier widget|Durée en minutes|Hauteur de note en lignes|Masquer la note jusqu’au clic|Première horloge|Deuxième horloge|Troisième horloge|Semaine dès lundi|Objectif quotidien|Rapport de confidentialité|Liste de lecture|Note rapide|Minuteur|Fermés récemment|Visites récentes|Activité des onglets|Tâches|Calendrier|Horloges mondiales|Compte à rebours|Calculatrice|Convertisseur|Rapport hebdomadaire|Onglets épinglés|Objectif de concentration|Guide des raccourcis|Tester les filtres|Adresses des listes|Filtres personnels|Bloquer les contenus sociaux|Masquer les invitations et promotions|Aperçu Liquid Glass|Liquid Glass|Reflets des bords|Rebond|Lettres fluides|Réduire la transparence|Flou|Opacité|Surfaces opaques|Animations|Vitesse des animations|Espacement|Rayon des angles|Bibliothèque|Rechercher dans la bibliothèque|Fermer la bibliothèque|Ajouter aux favoris|Retirer des favoris|Historique|Garder pour plus tard|Fermer les réglages|Apparence des sites|Traduire avec Google|Langue du système|Chargés|Suspendus|Protégés|Libérés|Navigation privée|Nouvel onglet|Bloqués aujourd’hui|Rechercher des onglets|Cette session|Hôtes bloqués|Sites avec blocages|Activité de protection|Lantern limite le suivi entre les sites.|Blocage suspendu.|Les onglets fermés pendant cette session apparaîtront ici.|Démarrer|Pause|Reprendre|Effacer les données…|Exporter…|Importer…",
  it: "Lingua del browser|Pagina iniziale|Ripristina sessione|Cartella download|Schermo intero con il tasto verde|Sfondo|Rotazione offline|Oscuramento foto|Finitura|Disattiva sfondi online|Blocca pubblicità e traccianti|Protezione dal tracciamento|Nascondi spazi pubblicitari|Protezione dal fingerprinting|Siti consentiti|Blocchi recenti nello scudo|Resoconto privacy|Registra visite|Limite visite|Escludi siti da cronologia e schede chiuse|Rimuovi parametri e frammenti dalla cronologia|Elimina parametri di tracciamento|Cancellazione selettiva|Cancella dati di navigazione|Forza modalità scura|Intensità|Contrasto testo|Mantieni contenuti multimediali|Sempre scuro|Mai scuro|Lingua di destinazione|Proponi traduzione|Traduci in nuova scheda|Ometti parametri e frammenti|Scorciatoia traduzione|Scorciatoie da tastiera|Esporta impostazioni JSON|Importa impostazioni JSON|User-Agent personalizzato|DNS tramite HTTPS|Titolo iniziale|Logo Lantern|Barra di ricerca|Forma ricerca|Orologio e data|Formato ora|Data accanto all’ora|Formato data|Preferiti|Visitati spesso|Apri preferiti in nuove schede|Dimensione icone|Link per sezione|Gruppi nella pagina iniziale|Nascondi sezioni vuote|Attività e memoria|Obiettivo schede caricate|Riduci memoria in background|Ripristina su richiesta|Limita caricamento in background|Prepara schede in background|Sospendi schede inattive|Minuti prima della sospensione|Mantieni attivi questi siti|Testo rapido|Ignora font scaricabili|Ignora immagini|Carica sempre il sito completo|Accelerazione hardware|Informazioni su Lantern|Barra delle schede|Larghezza massima|Icone delle schede|Pulsanti di chiusura|Larghezza schede verticali|Filtro verticale|Larghezza sinistra (%)|Sblocca prima di chiudere|Trascina per riordinare|Passa alle schede dei link|Apri link accanto alla scheda attiva|Chiudi con clic centrale|Alla chiusura della scheda attiva|Pagina iniziale nelle nuove schede|Attiva barra degli indirizzi all’avvio|Schede chiuse da conservare|Icone della barra|Pulsante Home|Pulsante preferiti|Scudo privacy|Pulsante lettura|Pulsante traduzione|Icone preferiti|Forma riquadri|Nomi preferiti|Mostra indirizzo intero|Mostra protocollo, host e porta|Segnala indirizzi HTTP|Segnala domini internazionalizzati|Motore di ricerca|URL di ricerca|Scorciatoie di ricerca|Cerca in nuova scheda|Zoom predefinito (%)|Dimensione minima testo|Carattere di lettura|Interlinea|Sottolinea link|Riduci transizioni|Sospendi animazioni CSS|Tema|Tema e pagina Safari|Pagina Safari con il tema Safari|Preferiti Safari|Sfondo pagina Safari|Widget nella pagina Safari|Raccolta temi|Accenti coordinati|Colore accento|Usa accento personale|Accento personale|Cambio automatico|Tema giorno|Inizio giorno|Tema notte|Inizio notte|Carattere interfaccia|Dimensione testo|Dimensione titoli schede|Peso titoli|Spaziatura lettere|Rinforza testo secondario|Layout iniziale|Anteprime|Ordine sezioni|Larghezza iniziale|Margine superiore (%)|Preferiti per riga|Layout salvati|Richiedi HTTPS|Siti bloccati|Non tradurre indirizzi locali|Blocca download rischiosi|Blocca nomi ingannevoli|Blocca archivi|Blocca tutti i download|Blocca download HTTP|Blocca fotocamera|Blocca microfono|Blocca posizione|Blocca notifiche|Blocca lettura appunti|Blocca elenco font|Blocca sensori|Blocca download multipli|Blocca gestione finestre|Modelli widget|Organizza widget|Layout widget|Spazio tra widget|Primo widget|Minuti di concentrazione|Righe della nota|Nascondi nota fino al clic|Primo orologio|Secondo orologio|Terzo orologio|Settimana da lunedì|Obiettivo giornaliero|Resoconto privacy|Elenco lettura|Nota rapida|Timer|Chiuse di recente|Visite recenti|Attività schede|Attività|Calendario|Orologi mondiali|Conto alla rovescia|Calcolatrice|Convertitore|Resoconto settimanale|Schede bloccate|Obiettivo concentrazione|Guida scorciatoie|Verifica filtri|URL elenchi|Filtri personali|Blocca contenuti social|Nascondi inviti e promozioni|Anteprima Liquid Glass|Liquid Glass|Riflessi|Rimbalzo|Testo fluido|Riduci trasparenza|Sfocatura|Opacità|Superfici solide|Animazioni|Velocità animazioni|Spaziatura|Raggio angoli|Libreria|Cerca nella libreria|Chiudi libreria|Aggiungi ai preferiti|Rimuovi dai preferiti|Cronologia|Salva per dopo|Chiudi impostazioni|Aspetto siti|Traduci con Google|Predefinita di sistema|Caricate|Sospese|Protette|Liberate|Incognito|Nuova scheda|Bloccati oggi|Cerca schede|Questa sessione|Host bloccati|Siti con blocchi|Attività privacy|Lantern aiuta a prevenire il tracciamento tra siti.|Blocco sospeso.|Qui appariranno le schede chiuse durante la sessione.|Avvia|Pausa|Riprendi|Cancella dati…|Esporta…|Importa…",
  pt: "Idioma do navegador|Página inicial|Restaurar sessão|Pasta de downloads|Tela cheia no botão verde|Fundo|Rotação offline|Escurecer foto|Acabamento|Desativar fundos online|Bloquear anúncios e rastreadores|Proteção contra rastreamento|Ocultar espaços de anúncios|Proteção contra identificação digital|Sites permitidos|Bloqueios recentes no escudo|Relatório de privacidade|Registrar visitas|Limite de visitas|Excluir sites do histórico e das abas fechadas|Remover consultas e fragmentos do histórico|Remover parâmetros de rastreamento|Limpeza seletiva|Limpar dados de navegação|Forçar modo escuro|Intensidade|Contraste do texto|Preservar mídia|Sempre escuro|Nunca escuro|Idioma de destino|Sugerir tradução|Traduzir em nova aba|Omitir consultas e fragmentos|Atalho de tradução|Atalhos de teclado|Exportar configurações JSON|Importar configurações JSON|Agente de usuário personalizado|DNS sobre HTTPS|Título inicial|Logo do Lantern|Barra de pesquisa|Forma da busca|Relógio e data|Formato de hora|Data ao lado da hora|Formato de data|Favoritos|Visitas frequentes|Abrir favoritos em novas abas|Tamanho dos ícones|Links por seção|Grupos no início|Ocultar seções vazias|Atividade e memória|Meta de abas carregadas|Reduzir memória em segundo plano|Restaurar sob demanda|Limitar carregamento em segundo plano|Preparar abas em segundo plano|Suspender abas inativas|Minutos até suspender|Manter sites ativos|Texto rápido|Ignorar fontes externas|Ignorar imagens|Sempre carregar site completo|Aceleração de hardware|Sobre o Lantern|Barra de abas|Largura máxima|Ícones nas abas|Botões de fechar|Largura das abas verticais|Filtro vertical|Largura esquerda (%)|Desafixar antes de fechar|Arrastar para ordenar|Ativar abas abertas por links|Abrir links ao lado|Fechar com clique do meio|Ao fechar a aba ativa|Início em novas abas|Focar barra de endereços no início|Abas fechadas a guardar|Ícones da barra|Botão de início|Botão de favoritos|Escudo de privacidade|Botão de leitura|Botão de tradução|Ícones favoritos|Forma dos blocos|Nomes dos favoritos|Mostrar endereço completo|Mostrar protocolo, domínio e porta|Marcar endereços HTTP|Sinalizar domínios internacionais|Buscador|URL personalizada|Atalhos de busca|Pesquisar em nova aba|Zoom padrão (%)|Tamanho mínimo do texto|Fonte de leitura|Espaçamento entre linhas|Sublinhar links|Reduzir transições|Pausar animações CSS|Tema|Tema e início Safari|Início Safari com tema Safari|Favoritos Safari|Fundo no início Safari|Widgets no início Safari|Biblioteca de temas|Destaques combinados|Cor de destaque|Usar destaque pessoal|Destaque pessoal|Alternar automaticamente|Tema diurno|Início do dia|Tema noturno|Início da noite|Fonte da interface|Tamanho do texto|Tamanho dos títulos|Peso dos títulos|Espaço entre letras|Reforçar texto secundário|Layout inicial|Prévias|Ordem das seções|Largura inicial|Margem superior (%)|Favoritos por linha|Layouts salvos|Exigir HTTPS|Sites bloqueados|Não traduzir endereços locais|Bloquear downloads perigosos|Bloquear nomes enganosos|Bloquear arquivos compactados|Bloquear todos os downloads|Bloquear downloads HTTP|Bloquear câmera|Bloquear microfone|Bloquear localização|Bloquear notificações|Bloquear leitura da área de transferência|Bloquear lista de fontes|Bloquear sensores|Bloquear downloads múltiplos|Bloquear controle de janelas|Modelos de widgets|Organizar widgets|Layout de widgets|Espaço entre widgets|Primeiro widget|Minutos de foco|Linhas da nota|Ocultar nota até clicar|Primeiro relógio|Segundo relógio|Terceiro relógio|Semana começa na segunda|Meta diária|Relatório de privacidade|Lista de leitura|Nota rápida|Temporizador|Fechadas recentemente|Visitas recentes|Atividade das abas|Tarefas|Calendário|Relógios mundiais|Contagem regressiva|Calculadora|Conversor|Relatório semanal|Abas fixadas|Meta de foco|Guia de atalhos|Verificar filtros|URLs das listas|Filtros pessoais|Bloquear conteúdo social|Ocultar convites e promoções|Prévia do Liquid Glass|Liquid Glass|Brilho das bordas|Elasticidade|Letras fluidas|Reduzir transparência|Desfoque|Opacidade|Superfícies sólidas|Animações|Velocidade das animações|Espaçamento|Raio dos cantos|Biblioteca|Buscar na biblioteca|Fechar biblioteca|Adicionar favorito|Remover favorito|Histórico|Salvar para depois|Fechar configurações|Aparência dos sites|Traduzir com Google|Padrão do sistema|Carregadas|Suspensas|Protegidas|Liberadas|Anônimo|Nova aba|Bloqueados hoje|Buscar abas|Esta sessão|Domínios bloqueados|Sites com bloqueios|Atividade de privacidade|O Lantern ajuda a impedir o rastreamento entre sites.|Bloqueio pausado.|As abas fechadas nesta sessão aparecerão aqui.|Iniciar|Pausar|Continuar|Limpar dados…|Exportar…|Importar…",
  nl: "Browsertaal|Startpagina|Sessie herstellen|Downloadmap|Groene knop voor volledig scherm|Achtergrond|Offline wisselen|Foto dimmen|Afwerking|Online achtergronden uitschakelen|Advertenties en trackers blokkeren|Volgbeveiliging|Advertentieruimte verbergen|Bescherming tegen fingerprinting|Toegestane hosts|Recente blokkades in schild|Privacyrapport|Bezoeken opslaan|Bezoeklimiet|Sites uitsluiten van geschiedenis en gesloten tabs|Zoekparameters en fragmenten weglaten|Volgparameters verwijderen|Selectief wissen|Browsegegevens wissen|Donkere modus afdwingen|Sterkte|Tekstcontrast|Media behouden|Altijd donker|Nooit donker|Doeltaal|Vertaling voorstellen|Vertalen in nieuw tabblad|Parameters en fragmenten weglaten|Vertaaltoets|Sneltoetsen|JSON exporteren|JSON importeren|Eigen gebruikersagent|DNS via HTTPS|Starttitel|Lantern-logo|Zoekbalk|Zoekvorm|Klok en datum|Tijdnotatie|Datum naast klok|Datumnotatie|Favorieten|Vaak bezocht|Favorieten in nieuwe tabs|Pictogramgrootte|Links per sectie|Groepen op startpagina|Lege secties verbergen|Activiteit en geheugen|Gewenst aantal geladen tabs|Achtergrondgeheugen beperken|Herstellen op aanvraag|Laden op achtergrond beperken|Tabbladen voorbereiden|Inactieve tabs laten slapen|Wachttijd in minuten|Deze sites actief houden|Snelle tekst|Weblettertypen overslaan|Afbeeldingen overslaan|Altijd volledig laden|Hardwareversnelling|Over Lantern|Tabbalk|Maximale breedte|Tabpictogrammen|Sluitknoppen|Verticale breedte|Verticaal filter|Linkerbreedte (%)|Losmaken voor sluiten|Slepen om te sorteren|Naar nieuwe links schakelen|Links ernaast openen|Sluiten met middelste knop|Bij sluiten actieve tab|Startpagina in nieuwe tabs|Adresbalk activeren op startpagina|Gesloten tabs bewaren|Balkpictogrammen|Startknop|Bladwijzerknop|Privacyschild|Leesknop|Vertaalknop|Favorietenpictogrammen|Tegelvorm|Favorietennamen|Volledig adres tonen|Protocol, host en poort tonen|HTTP markeren|Internationale domeinen markeren|Zoekmachine|Eigen zoek-URL|Zoeksneltoetsen|Zoeken in nieuwe tab|Standaardzoom (%)|Minimale tekstgrootte|Leeslettertype|Regelafstand|Links onderstrepen|Overgangen beperken|CSS-animaties pauzeren|Thema|Safari-thema en startpagina|Safari-startpagina bij Safari-thema|Safari-favorieten|Safari-achtergrond|Extra Safari-widgets|Themabibliotheek|Bijpassende accenten|Accentkleur|Eigen accent gebruiken|Eigen accent|Automatisch wisselen|Dagthema|Dag begint|Nachtthema|Nacht begint|Interfacelettertype|Tekstgrootte|Tabtitelgrootte|Titeldikte|Letterafstand|Secundaire tekst versterken|Startindeling|Voorbeelden|Sectievolgorde|Startbreedte|Bovenruimte (%)|Favorieten per rij|Opgeslagen indelingen|HTTPS verplichten|Geblokkeerde sites|Lokale adressen niet vertalen|Riskante downloads blokkeren|Misleidende namen blokkeren|Archieven blokkeren|Alle downloads blokkeren|HTTP-downloads blokkeren|Camera blokkeren|Microfoon blokkeren|Locatie blokkeren|Meldingen blokkeren|Klembordlezing blokkeren|Lettertypelijst blokkeren|Sensoren blokkeren|Meervoudige downloads blokkeren|Vensterbeheer blokkeren|Widgetvoorbeelden|Widgets ordenen|Widgetindeling|Widgetafstand|Eerste widget|Focusminuten|Notitieregels|Notitie verbergen tot klik|Eerste klok|Tweede klok|Derde klok|Week begint maandag|Dagdoel|Privacyrapport|Leeslijst|Notitie|Focustimer|Onlangs gesloten|Recente bezoeken|Tabactiviteit|Takenlijst|Kalender|Wereldklokken|Aftellen|Rekenmachine|Eenheden omrekenen|Weekrapport|Vastgezette tabs|Focusdoel|Sneltoetsgids|Filtertest|Filterlijst-URL’s|Eigen filters|Sociale inhoud blokkeren|Promoties verbergen|Liquid Glass-voorbeeld|Liquid Glass|Randlicht|Veerkracht|Vloeiende letters|Transparantie verminderen|Vervaging|Dekking|Effen vlakken|Animaties|Animatiesnelheid|Tussenruimte|Hoekstraal|Bibliotheek|Bibliotheek doorzoeken|Bibliotheek sluiten|Favoriet toevoegen|Favoriet verwijderen|Geschiedenis|Later lezen|Instellingen sluiten|Websiteweergave|Vertalen met Google|Systeemstandaard|Geladen|Slapend|Beschermd|Vrijgegeven|Incognito|Nieuw tabblad|Vandaag geblokkeerd|Tabbladen zoeken|Deze sessie|Geblokkeerde hosts|Sites met blokkades|Privacyactiviteit|Lantern helpt volgen tussen sites te voorkomen.|Blokkering gepauzeerd.|Hier verschijnen gesloten tabbladen van deze sessie.|Start|Pauze|Doorgaan|Gegevens wissen…|Exporteren…|Importeren…",
  sv: "Webbläsarspråk|Startsida|Återställ session|Hämtningsmapp|Grön knapp för helskärm|Bakgrund|Bildbyte offline|Mörkare foto|Yta|Stäng av nätbilder|Blockera reklam och spårare|Spårningsskydd|Dölj annonsytor|Skydd mot fingeravtryck|Tillåtna värdar|Senaste blockeringar i skölden|Integritetsrapport|Spara besök|Besöksgräns|Uteslut från historik och stängda flikar|Ta bort frågor och fragment ur historik|Ta bort spårningsparametrar|Rensa valda data|Rensa webbdata|Tvinga mörkt läge|Styrka|Textkontrast|Bevara medier|Alltid mörkt|Aldrig mörkt|Målspråk|Föreslå översättning|Översätt i ny flik|Utelämna frågor och fragment|Översättningskommando|Kortkommandon|Exportera JSON|Importera JSON|Egen användaragent|DNS över HTTPS|Startrubrik|Lantern-logotyp|Sökfält|Sökform|Klocka och datum|Tidsformat|Datum vid klockan|Datumformat|Favoriter|Ofta besökta|Favoriter i nya flikar|Ikonstorlek|Länkar per avsnitt|Grupper på startsidan|Dölj tomma avsnitt|Aktivitet och minne|Mål för inlästa flikar|Minska bakgrundsminne|Återställ vid behov|Begränsa bakgrundsladdning|Förbered bakgrundsflikar|Pausa inaktiva flikar|Minuter till paus|Håll dessa sidor aktiva|Snabb text|Hoppa över webbtypsnitt|Hoppa över bilder|Läs alltid in hela sidan|Maskinvaruacceleration|Om Lantern|Flikrad|Maximal bredd|Flikikoner|Stängningsknappar|Lodrät bredd|Lodrätt filter|Vänster bredd (%)|Lossa före stängning|Dra för att sortera|Växla till nya länkar|Öppna länkar intill|Stäng med mittklick|När aktiv flik stängs|Startsida i nya flikar|Fokusera adressfältet vid start|Antal sparade stängda flikar|Verktygsikoner|Hemknapp|Bokmärkesknapp|Integritetssköld|Läsknapp|Översättningsknapp|Favoritikoner|Rutform|Favoritnamn|Visa hela adressen|Visa protokoll, värd och port|Markera HTTP|Markera internationella domäner|Sökmotor|Egen sökadress|Sökgenvägar|Sök i ny flik|Standardzoom (%)|Minsta textstorlek|Lästypsnitt|Radavstånd|Stryk under länkar|Minska övergångar|Pausa CSS-animationer|Tema|Safari-tema och startsida|Safari-startsida med Safari-tema|Safari-favoriter|Safari-bakgrund|Extra Safari-widgetar|Temabibliotek|Matchande accenter|Accentfärg|Använd egen accent|Egen accent|Byt automatiskt|Dagtema|Dagen börjar|Nattema|Natten börjar|Gränssnittstypsnitt|Textstorlek|Flikrubrikstorlek|Rubrikvikt|Teckenavstånd|Framhäv sekundär text|Startsidelayout|Förhandsvisningar|Avsnittsordning|Startbredd|Övre marginal (%)|Favoriter per rad|Sparade layouter|Kräv HTTPS|Blockerade sidor|Översätt inte lokala adresser|Blockera riskabla hämtningar|Blockera vilseledande namn|Blockera arkiv|Blockera alla hämtningar|Blockera HTTP-hämtningar|Blockera kamera|Blockera mikrofon|Blockera plats|Blockera notiser|Blockera läsning av urklipp|Blockera typsnittslista|Blockera sensorer|Blockera flera hämtningar|Blockera fönsterhantering|Widgetmallar|Ordna widgetar|Widgetlayout|Widgetavstånd|Första widget|Fokusminuter|Anteckningsrader|Dölj tills klick|Första klockan|Andra klockan|Tredje klockan|Veckan börjar måndag|Dagsmål|Integritetsrapport|Läslista|Snabbanteckning|Fokustimer|Nyligen stängda|Senaste besök|Flikaktivitet|Checklista|Kalender|Världsklockor|Nedräkning|Kalkylator|Enhetsomvandlare|Veckorapport|Fästa flikar|Fokusmål|Genvägar|Filtertest|Filterlistadresser|Egna filter|Blockera socialt innehåll|Dölj erbjudanden|Förhandsvisa Liquid Glass|Liquid Glass|Kantljus|Fjäderstyrka|Flytande text|Minska genomskinlighet|Oskärpa|Opacitet|Solida ytor|Animationer|Animeringshastighet|Avstånd|Hörnradie|Bibliotek|Sök i bibliotek|Stäng bibliotek|Lägg till favorit|Ta bort favorit|Historik|Spara till senare|Stäng inställningar|Webbplatsutseende|Översätt med Google|Systemstandard|Inlästa|Vilande|Skyddade|Frigjorda|Inkognito|Ny flik|Blockerade idag|Sök flikar|Denna session|Blockerade värdar|Sidor med blockeringar|Integritetsaktivitet|Lantern hjälper till att förhindra spårning mellan sidor.|Blockering pausad.|Stängda flikar från sessionen visas här.|Starta|Pausa|Fortsätt|Rensa data…|Exportera…|Importera…",
  id: "Bahasa peramban|Beranda|Pulihkan sesi|Folder unduhan|Layar penuh melalui tombol hijau|Latar belakang|Rotasi luring|Redupkan foto|Efek latar|Nonaktifkan latar daring|Blokir iklan dan pelacak|Perlindungan pelacakan|Sembunyikan ruang iklan|Perlindungan sidik digital|Situs yang diizinkan|Blokir terbaru di perisai|Laporan privasi|Catat kunjungan|Batas kunjungan|Kecualikan situs dari riwayat dan tab tertutup|Hapus kueri dan fragmen dari riwayat|Hapus parameter pelacak|Hapus data terpilih|Hapus data penjelajahan|Paksa mode gelap|Intensitas|Kontras teks|Pertahankan media|Selalu gelap|Jangan gelap|Bahasa tujuan|Sarankan terjemahan|Terjemahkan di tab baru|Abaikan kueri dan fragmen|Pintasan terjemahan|Pintasan papan ketik|Ekspor JSON|Impor JSON|Agen pengguna khusus|DNS melalui HTTPS|Judul beranda|Logo Lantern|Bilah pencarian|Bentuk pencarian|Jam dan tanggal|Format waktu|Tanggal di samping jam|Format tanggal|Favorit|Sering dikunjungi|Buka favorit di tab baru|Ukuran ikon|Tautan per bagian|Grup di beranda|Sembunyikan bagian kosong|Aktivitas dan memori|Target tab termuat|Kurangi memori latar|Pulihkan sesuai kebutuhan|Batasi pemuatan latar belakang|Siapkan tab latar belakang|Tidurkan tab tidak aktif|Menit sebelum tidur|Biarkan situs ini aktif|Teks cepat|Lewati font unduhan|Lewati gambar|Selalu muat situs lengkap|Akselerasi perangkat keras|Tentang Lantern|Bilah tab|Lebar maksimum|Ikon tab|Tombol tutup|Lebar tab vertikal|Filter tab vertikal|Lebar kiri (%)|Lepas sematan sebelum menutup|Seret untuk mengurutkan|Beralih ke tab tautan|Buka tautan di sebelah|Tutup dengan klik tengah|Saat tab aktif ditutup|Beranda di tab baru|Fokus bilah alamat saat mulai|Jumlah tab tertutup|Ikon bilah alat|Tombol beranda|Tombol markah|Perisai privasi|Tombol baca|Tombol terjemahan|Ikon favorit|Bentuk ubin|Nama favorit|Tampilkan alamat lengkap|Tampilkan protokol, host dan porta|Tandai HTTP|Tandai domain internasional|Mesin pencari|URL pencarian khusus|Pintasan pencarian|Cari di tab baru|Zoom standar (%)|Ukuran teks minimum|Font baca|Jarak baris|Garis bawah tautan|Kurangi transisi|Jeda animasi CSS|Tema|Tema dan beranda Safari|Beranda Safari untuk tema Safari|Favorit Safari|Latar Safari|Widget tambahan Safari|Koleksi tema|Aksen serasi|Warna aksen|Gunakan aksen khusus|Aksen khusus|Ganti tema otomatis|Tema siang|Awal siang|Tema malam|Awal malam|Font antarmuka|Ukuran teks|Ukuran judul tab|Ketebalan judul|Jarak huruf|Pertegas teks sekunder|Tata letak beranda|Pratinjau|Urutan bagian|Lebar beranda|Jarak atas (%)|Favorit per baris|Tata letak tersimpan|Wajibkan HTTPS|Situs diblokir|Jangan terjemahkan alamat lokal|Blokir unduhan berisiko|Blokir nama menyesatkan|Blokir arsip|Blokir semua unduhan|Blokir unduhan HTTP|Blokir kamera|Blokir mikrofon|Blokir lokasi|Blokir notifikasi|Blokir pembacaan papan klip|Blokir daftar font|Blokir sensor|Blokir unduhan ganda|Blokir pengaturan jendela|Preset widget|Atur widget|Tata letak widget|Jarak widget|Widget pertama|Durasi fokus dalam menit|Baris catatan|Sembunyikan catatan hingga diklik|Jam pertama|Jam kedua|Jam ketiga|Minggu mulai Senin|Target harian|Laporan privasi|Daftar baca|Catatan cepat|Pewaktu fokus|Baru ditutup|Kunjungan terakhir|Aktivitas tab|Daftar tugas|Kalender|Jam dunia|Hitung mundur|Kalkulator|Konversi satuan|Laporan mingguan|Tab tersemat|Target fokus|Panduan pintasan|Periksa filter|URL daftar filter|Filter pribadi|Blokir konten sosial|Sembunyikan promosi|Pratinjau Liquid Glass|Liquid Glass|Sorotan tepi|Kekuatan pegas|Huruf cair|Kurangi transparansi|Keburaman|Opasitas|Permukaan padat|Animasi|Kecepatan animasi|Jarak antarmuka|Radius sudut|Pustaka|Cari pustaka|Tutup pustaka|Tambah favorit|Hapus favorit|Riwayat|Simpan untuk nanti|Tutup setelan|Tampilan situs|Terjemahkan dengan Google|Bawaan sistem|Dimuat|Tidur|Dilindungi|Dilepas|Samaran|Tab baru|Diblokir hari ini|Cari tab|Sesi ini|Host diblokir|Situs dengan blokir|Aktivitas privasi|Lantern membantu mencegah pelacakan lintas situs.|Pemblokiran dijeda.|Tab yang ditutup dalam sesi ini muncul di sini.|Mulai|Jeda|Lanjutkan|Hapus data…|Ekspor…|Impor…",
  tr: "Tarayıcı dili|Ana sayfa|Oturumu geri yükle|İndirme klasörü|Yeşil düğmeyle tam ekran|Arka plan|Çevrimdışı dönüşüm|Fotoğraf karartma|Arka plan efekti|Çevrimiçi duvar kağıtlarını kapat|Reklamları ve izleyicileri engelle|İzleme koruması|Reklam alanlarını gizle|Parmak izi koruması|İzin verilen siteler|Son engelleri kalkanda göster|Gizlilik raporu|Ziyaretleri kaydet|Ziyaret sınırı|Geçmiş ve kapatılan sekmelerden hariç tut|Geçmişten sorgu ve parçaları kaldır|İzleme parametrelerini kaldır|Seçili verileri temizle|Tarama verilerini temizle|Koyu modu zorla|Karartma|Metin kontrastı|Medyayı koru|Her zaman koyu|Asla koyu değil|Hedef dil|Çeviri öner|Yeni sekmede çevir|Sorgu ve parçaları çıkar|Çeviri kısayolu|Klavye kısayolları|JSON dışa aktar|JSON içe aktar|Özel kullanıcı aracısı|HTTPS üzerinden DNS|Başlangıç başlığı|Lantern logosu|Arama çubuğu|Arama şekli|Saat ve tarih|Saat biçimi|Saat yanında tarih|Tarih biçimi|Favoriler|Sık ziyaret edilenler|Favorileri yeni sekmede aç|Simge boyutu|Bölüm başına bağlantı|Ana sayfa grupları|Boş bölümleri gizle|Etkinlik ve bellek|Yüklü sekme hedefi|Arka plan belleğini azalt|Gerektiğinde geri yükle|Arka planda yüklemeyi sınırla|Arka plan sekmelerini hazırla|Boş sekmeleri uyut|Uykuya kadar dakika|Siteleri etkin tut|Hızlı metin|Web yazı tiplerini atla|Resimleri atla|Tam siteyi yükle|Donanım hızlandırma|Lantern hakkında|Sekme çubuğu|En fazla genişlik|Sekme simgeleri|Kapatma düğmeleri|Dikey sekme genişliği|Dikey filtre|Sol genişlik (%)|Kapatmadan önce sabitlemeyi kaldır|Sürükleyerek sırala|Bağlantı sekmesine geç|Bağlantıyı bitişikte aç|Orta tıkla kapat|Etkin sekme kapanınca|Yeni sekmede ana sayfa|Başlangıçta adrese odaklan|Tutulan kapalı sekmeler|Araç simgeleri|Ana sayfa düğmesi|Yer imi düğmesi|Gizlilik kalkanı|Okuma düğmesi|Çeviri düğmesi|Favori simgeleri|Karo şekli|Favori adları|Tam adresi göster|Protokol, alan ve bağlantı noktası|HTTP adreslerini işaretle|Uluslararası alanları işaretle|Arama motoru|Özel arama adresi|Arama kısayolları|Yeni sekmede ara|Yakınlaştırma (%)|En küçük metin|Okuma yazı tipi|Satır aralığı|Bağlantıların altını çiz|Geçişleri azalt|CSS animasyonlarını duraklat|Tema|Safari teması ve ana sayfası|Safari temasında Safari başlangıcı|Safari favorileri|Safari arka planı|Ek Safari araçları|Tema kitaplığı|Eşleşen vurgular|Vurgu rengi|Özel vurgu kullan|Özel vurgu|Otomatik değiştir|Gündüz teması|Gündüz başlangıcı|Gece teması|Gece başlangıcı|Arayüz yazı tipi|Metin boyutu|Sekme başlık boyutu|Başlık kalınlığı|Harf aralığı|İkincil metni güçlendir|Ana sayfa düzeni|Önizlemeler|Bölüm sırası|Sayfa genişliği|Üst boşluk (%)|Satır başına favori|Kayıtlı düzenler|HTTPS zorunlu|Engellenen siteler|Yerel adresleri çevirme|Riskli indirmeleri engelle|Yanıltıcı adları engelle|Arşivleri engelle|Tüm indirmeleri engelle|HTTP indirmelerini engelle|Kamerayı engelle|Mikrofonu engelle|Konumu engelle|Bildirimleri engelle|Pano okumayı engelle|Yazı tipi listesini engelle|Sensörleri engelle|Çoklu indirmeleri engelle|Pencere yönetimini engelle|Araç şablonları|Araçları düzenle|Araç düzeni|Araç aralığı|İlk araç|Odak süresi (dk)|Not satırları|Tıklayana kadar gizle|İlk saat|İkinci saat|Üçüncü saat|Hafta pazartesi başlar|Günlük hedef|Gizlilik raporu|Okuma listesi|Hızlı not|Odak sayacı|Son kapatılanlar|Son ziyaretler|Sekme etkinliği|Görevler|Takvim|Dünya saatleri|Geri sayım|Hesap makinesi|Birim dönüştürücü|Haftalık rapor|Sabit sekmeler|Odak hedefi|Kısayol rehberi|Filtre testi|Filtre adresleri|Kişisel filtreler|Sosyal içerikleri engelle|Tanıtımları gizle|Liquid Glass önizlemesi|Liquid Glass|Kenar ışığı|Yay gücü|Akışkan yazı|Saydamlığı azalt|Bulanıklık|Opaklık|Katı yüzeyler|Animasyonlar|Animasyon hızı|Aralık|Köşe yarıçapı|Kitaplık|Kitaplıkta ara|Kitaplığı kapat|Favori ekle|Favoriyi kaldır|Geçmiş|Sonraya kaydet|Ayarları kapat|Site görünümü|Google ile çevir|Sistem varsayılanı|Yüklü|Uykuda|Korumalı|Boşaltılan|Gizli|Yeni sekme|Bugün engellenen|Sekmelerde ara|Bu oturum|Engellenen alanlar|Engel uygulanan siteler|Gizlilik etkinliği|Lantern siteler arası izlemeyi önlemeye yardımcı olur.|Engelleme duraklatıldı.|Bu oturumda kapattığınız sekmeler burada görünür.|Başlat|Duraklat|Sürdür|Verileri temizle…|Dışa aktar…|İçe aktar…",
  ru: "Язык браузера|Домашняя страница|Восстановить сеанс|Папка загрузок|Полный экран по зелёной кнопке|Фон|Смена обоев офлайн|Затемнение фото|Стиль фона|Отключить загрузку обоев|Блокировать рекламу и трекеры|Защита от слежения|Скрывать рекламные блоки|Защита от цифрового отпечатка|Разрешённые сайты|Недавние блокировки на щите|Отчёт о приватности|Сохранять посещения|Лимит посещений|Исключить из истории и закрытых вкладок|Удалять запросы и фрагменты из истории|Удалять параметры слежения|Выборочная очистка|Очистить данные браузера|Принудительный тёмный режим|Затемнение|Контраст текста|Сохранять медиа|Всегда тёмные|Никогда не затемнять|Язык перевода|Предлагать перевод|Перевод в новой вкладке|Убирать запросы и фрагменты|Клавиши перевода|Горячие клавиши|Экспорт настроек JSON|Импорт настроек JSON|Свой User-Agent|DNS через HTTPS|Заголовок страницы|Логотип Lantern|Строка поиска|Форма поиска|Часы и дата|Формат времени|Дата рядом с часами|Формат даты|Избранное|Частые сайты|Избранное в новых вкладках|Размер значков|Ссылок в разделе|Группы на главной|Скрывать пустые разделы|Активность и память|Цель по числу загруженных вкладок|Экономить память в фоне|Восстанавливать по запросу|Ограничить фоновую загрузку|Подготовить фоновые вкладки|Выгружать неактивные вкладки|Минут до выгрузки|Всегда активные сайты|Быстрый текст|Не загружать веб-шрифты|Пропускать изображения|Загружать сайт полностью|Аппаратное ускорение|О Lantern|Панель вкладок|Максимальная ширина|Значки на вкладках|Кнопки закрытия|Ширина вертикальных вкладок|Фильтр вкладок|Ширина слева (%)|Открепить перед закрытием|Сортировка перетаскиванием|Переходить к открытым ссылкам|Открывать ссылки рядом|Закрывать средней кнопкой|При закрытии текущей вкладки|Домашняя страница в новых вкладках|Курсор в адресной строке при запуске|Число закрытых вкладок|Значки панели|Кнопка «Домой»|Кнопка закладок|Щит приватности|Кнопка чтения|Кнопка перевода|Значки избранного|Форма плиток|Названия избранного|Полный адрес|Показывать протокол, хост и порт|Отмечать HTTP|Отмечать международные домены|Поисковая система|Свой адрес поиска|Команды поиска|Поиск в новой вкладке|Масштаб (%)|Минимальный размер текста|Шрифт чтения|Межстрочный интервал|Подчёркивать ссылки|Сократить переходы|Остановить анимацию CSS|Тема|Тема и стартовая Safari|Начальная страница Safari с темой Safari|Избранное Safari|Обои Safari|Виджеты Safari|Библиотека тем|Подбирать акценты|Цвет акцента|Свой цвет акцента|Личный акцент|Менять автоматически|Дневная тема|Начало дня|Ночная тема|Начало ночи|Шрифт интерфейса|Размер текста|Размер заголовков вкладок|Жирность заголовков|Межбуквенный интервал|Усилить вторичный текст|Макет главной|Предпросмотр|Порядок разделов|Ширина страницы|Отступ сверху (%)|Избранных в строке|Сохранённые макеты|Требовать HTTPS|Заблокированные сайты|Не переводить локальные адреса|Блокировать опасные загрузки|Блокировать обманные имена|Блокировать архивы|Блокировать все загрузки|Блокировать загрузки HTTP|Блокировать камеру|Блокировать микрофон|Блокировать геолокацию|Блокировать уведомления|Запретить чтение буфера обмена|Скрыть список шрифтов|Блокировать датчики|Блокировать массовые загрузки|Запретить управление окнами|Наборы виджетов|Упорядочить виджеты|Макет виджетов|Интервал виджетов|Первый виджет|Минуты концентрации|Строк в заметке|Скрывать до щелчка|Первые часы|Вторые часы|Третьи часы|Неделя с понедельника|Цель на день|Отчёт о приватности|Список чтения|Заметка|Таймер|Недавно закрытые|Недавние посещения|Активность вкладок|Задачи|Календарь|Мировое время|Обратный отсчёт|Калькулятор|Конвертер|Отчёт за неделю|Закреплённые вкладки|Цель концентрации|Справка по клавишам|Проверка фильтров|Адреса списков|Мои фильтры|Блокировать социальные вставки|Скрывать предложения подписки|Образец Liquid Glass|Liquid Glass|Блики по краям|Сила отскока|Текучий текст|Уменьшить прозрачность|Размытие|Непрозрачность|Сплошной фон|Анимация|Скорость анимации|Отступы|Скругление|Библиотека|Поиск в библиотеке|Закрыть библиотеку|В избранное|Убрать из избранного|История|Сохранить на потом|Закрыть настройки|Оформление сайтов|Перевести через Google|Язык системы|Загружено|Спят|Защищено|Выгружено|Инкогнито|Новая вкладка|Заблокировано сегодня|Поиск вкладок|Этот сеанс|Заблокированные хосты|Сайты с блокировками|Защита приватности|Lantern помогает предотвратить слежение между сайтами.|Блокировка приостановлена.|Здесь появятся вкладки, закрытые в этом сеансе.|Начать|Пауза|Продолжить|Очистить данные…|Экспорт…|Импорт…",
  uk: "Мова браузера|Домашня сторінка|Відновити сеанс|Папка завантажень|Повний екран зеленою кнопкою|Тло|Зміна шпалер офлайн|Затемнення фото|Стиль тла|Не завантажувати шпалери|Блокувати рекламу й трекери|Захист від стеження|Ховати рекламні блоки|Захист від цифрового відбитка|Дозволені сайти|Останні блокування на щиті|Звіт про приватність|Зберігати відвідування|Ліміт відвідувань|Виключити з історії та закритих вкладок|Вилучати запити й фрагменти з історії|Вилучати параметри стеження|Вибіркове очищення|Очистити дані перегляду|Примусовий темний режим|Затемнення|Контраст тексту|Зберігати медіа|Завжди темні|Не затемнювати|Мова перекладу|Пропонувати переклад|Перекладати в новій вкладці|Вилучати запити й фрагменти|Клавіші перекладу|Сполучення клавіш|Експорт налаштувань JSON|Імпорт налаштувань JSON|Власний User-Agent|DNS через HTTPS|Заголовок сторінки|Логотип Lantern|Панель пошуку|Форма пошуку|Годинник і дата|Формат часу|Дата біля годинника|Формат дати|Обране|Часті сайти|Обране в нових вкладках|Розмір піктограм|Посилань у розділі|Групи на головній|Ховати порожні розділи|Активність і пам’ять|Цільова кількість завантажених вкладок|Економити пам’ять у фоні|Відновлювати на вимогу|Обмежити фонове завантаження|Підготувати фонові вкладки|Присипляти неактивні вкладки|Хвилин до сну|Завжди активні сайти|Швидкий текст|Пропускати вебшрифти|Пропускати зображення|Завантажувати сайт повністю|Апаратне прискорення|Про Lantern|Панель вкладок|Максимальна ширина|Піктограми вкладок|Кнопки закриття|Ширина вертикальних вкладок|Фільтр вкладок|Ширина зліва (%)|Відкріпити перед закриттям|Перетягувати для сортування|Переходити до відкритих посилань|Відкривати посилання поряд|Закривати середньою кнопкою|Коли активна вкладка закривається|Домашня сторінка в нових вкладках|Фокус на адресі при запуску|Кількість закритих вкладок|Піктограми панелі|Кнопка домівки|Кнопка закладок|Щит приватності|Кнопка читання|Кнопка перекладу|Піктограми обраного|Форма плиток|Назви обраного|Повна адреса|Показувати протокол, хост і порт|Позначати HTTP|Позначати міжнародні домени|Пошуковик|Власна адреса пошуку|Команди пошуку|Пошук у новій вкладці|Масштаб (%)|Мінімальний розмір тексту|Шрифт читання|Міжрядковий інтервал|Підкреслювати посилання|Зменшити переходи|Призупинити анімацію CSS|Тема|Тема й початкова сторінка Safari|Початкова сторінка Safari з темою Safari|Обране Safari|Шпалери Safari|Віджети Safari|Бібліотека тем|Добирати акценти|Колір акценту|Власний колір акценту|Мій акцент|Змінювати автоматично|Денна тема|Початок дня|Нічна тема|Початок ночі|Шрифт інтерфейсу|Розмір тексту|Розмір заголовків вкладок|Товщина заголовків|Міжлітерний інтервал|Посилити допоміжний текст|Макет домівки|Попередній перегляд|Порядок розділів|Ширина сторінки|Відступ згори (%)|Обраних у рядку|Збережені макети|Вимагати HTTPS|Заблоковані сайти|Не перекладати локальні адреси|Блокувати небезпечні завантаження|Блокувати оманливі назви|Блокувати архіви|Блокувати всі завантаження|Блокувати завантаження HTTP|Блокувати камеру|Блокувати мікрофон|Блокувати геолокацію|Блокувати сповіщення|Заборонити читання буфера|Ховати список шрифтів|Блокувати датчики|Блокувати масові завантаження|Заборонити керування вікнами|Набори віджетів|Упорядкувати віджети|Макет віджетів|Відступи віджетів|Перший віджет|Хвилини зосередження|Рядків нотатки|Ховати до натискання|Перший годинник|Другий годинник|Третій годинник|Тиждень з понеділка|Денна ціль|Звіт про приватність|Список читання|Нотатка|Таймер|Нещодавно закриті|Останні відвідування|Активність вкладок|Завдання|Календар|Світовий час|Зворотний відлік|Калькулятор|Конвертер|Тижневий звіт|Закріплені вкладки|Ціль зосередження|Довідник клавіш|Перевірка фільтрів|Адреси списків|Власні фільтри|Блокувати соціальні вставки|Ховати пропозиції підписки|Зразок Liquid Glass|Liquid Glass|Відблиски|Сила відскоку|Плинний текст|Зменшити прозорість|Розмиття|Непрозорість|Суцільне тло|Анімація|Швидкість анімації|Відступи|Заокруглення|Бібліотека|Пошук у бібліотеці|Закрити бібліотеку|Додати до обраного|Вилучити з обраного|Історія|Зберегти на потім|Закрити налаштування|Вигляд сайтів|Перекласти через Google|Мова системи|Завантажені|Сплять|Захищені|Вивантажені|Інкогніто|Нова вкладка|Заблоковано сьогодні|Пошук вкладок|Цей сеанс|Заблоковані хости|Сайти з блокуваннями|Захист приватності|Lantern допомагає запобігти стеженню між сайтами.|Блокування призупинено.|Тут з’являться вкладки, закриті під час сеансу.|Почати|Пауза|Продовжити|Очистити дані…|Експорт…|Імпорт…",
  zh: "浏览器语言|主页|恢复上次会话|下载文件夹|绿色按钮开启原生全屏|背景|离线壁纸轮换|照片暗度|背景效果|禁用在线壁纸|拦截广告与跟踪器|跟踪防护|隐藏广告位|防指纹跟踪|允许的网站|在盾牌中显示近期拦截|隐私报告|记录访问|访问记录上限|从历史记录和最近关闭中排除网站|从历史记录移除查询和片段|移除跟踪参数|选择性清理|清除浏览数据|强制深色模式|变暗强度|文字对比度|保留原始媒体|始终深色|从不变暗|目标语言|提示翻译外语页面|在新标签页中翻译|翻译时省略查询和片段|翻译快捷键|键盘快捷键|导出设置 JSON|导入设置 JSON|自定义用户代理|通过 HTTPS 使用 DNS|起始页标题|Lantern 标志|搜索栏|搜索框形状|时钟与日期|时间格式|时钟旁显示日期|日期格式|收藏夹|经常访问|在新标签页打开收藏|收藏图标大小|每区链接数|主页显示已存分组|隐藏空白区域|标签活动与内存|目标加载标签数|降低后台内存占用|按需恢复标签|限制后台加载|准备后台标签页|卸载闲置标签|卸载等待分钟数|始终保持这些网站活跃|快速文字|跳过网页字体|跳过网页图片|始终加载完整网站|硬件加速|关于 Lantern|标签栏|最大标签宽度|显示标签图标|显示关闭按钮|垂直标签宽度|显示垂直标签筛选|左侧宽度 (%)|关闭前先取消固定|拖动排序|切换到链接打开的标签|在当前标签旁打开链接|中键关闭标签|关闭当前标签时|新标签打开主页|起始页聚焦地址栏|保留关闭标签数量|工具栏图标|主页按钮|书签按钮|隐私盾牌|阅读按钮|翻译按钮|收藏图标|磁贴形状|显示收藏名称|始终显示完整地址|显示协议、主机和端口|标记 HTTP 地址|标记国际化域名|搜索引擎|自定义搜索地址|搜索快捷方式|在新标签中搜索|默认缩放 (%)|最小字号|阅读字体|行距|链接下划线|减少页面过渡|暂停 CSS 动画|主题|Safari 主题和起始页|Safari 主题使用 Safari 主页|Safari 收藏夹|Safari 主页显示壁纸|Safari 主页显示更多组件|主题库|自动匹配强调色|强调色|使用自定义强调色|个人强调色|自动切换主题|日间主题|白天开始|夜间主题|夜晚开始|界面字体|界面字号|标签标题字号|标题字重|字间距|增强次要文字|主页布局|布局预览|区域顺序|主页宽度|顶部间距 (%)|每行收藏数|已存主页布局|强制 HTTPS|已阻止的网站|不翻译本地地址|阻止危险下载|阻止误导性文件名|阻止压缩文件|阻止所有下载|阻止 HTTP 下载|禁用摄像头|禁用麦克风|禁止定位|阻止通知|禁止读取剪贴板|禁止枚举本地字体|禁用传感器|阻止多个自动下载|禁止窗口管理|组件预设|排列组件|组件布局|组件间距|首个组件|专注分钟数|便签行数|点击前隐藏便签|第一时钟|第二时钟|第三时钟|周一开始新的一周|每日目标|隐私报告|阅读列表|快速便签|专注计时|最近关闭|最近访问|标签活动|待办事项|日历|世界时钟|倒计时|计算器|单位换算|每周报告|固定标签|专注目标|快捷键指南|检查过滤器|过滤列表网址|个人过滤器|拦截社交嵌入内容|隐藏订阅和应用提示|液态玻璃预览|液态玻璃|边缘高光|回弹强度|流动文字|减少透明效果|玻璃模糊|不透明度|纯色表面|界面动画|动画速度|界面间距|圆角半径|资料库|搜索资料库|关闭资料库|添加收藏|移除收藏|历史记录|稍后阅读|关闭设置|网站外观|用 Google 翻译|系统默认|已加载|休眠|受保护|已释放|无痕模式|新建标签页|今日已拦截|搜索标签页|本次会话|已拦截主机|有拦截记录的网站|隐私活动|Lantern 帮助防止跨站跟踪。|拦截已暂停。|本次会话中关闭的标签页将显示在这里。|开始|暂停|继续|清除数据…|导出…|导入…",
  ja: "ブラウザの言語|ホームページ|前回のセッションを復元|ダウンロード先|緑のボタンで全画面表示|背景|オフラインの壁紙切替|写真を暗くする|背景の仕上げ|オンライン壁紙を無効化|広告とトラッカーをブロック|追跡防止|広告枠を隠す|フィンガープリント対策|許可したサイト|盾に最近のブロックを表示|プライバシーレポート|履歴を記録|履歴の上限|履歴と閉じたタブから除外|履歴からクエリとフラグメントを除外|追跡パラメータを削除|選択したデータを消去|閲覧データを消去|ダークモードを強制|暗さ|文字のコントラスト|メディアを保持|常に暗くする|暗くしない|翻訳先の言語|翻訳を提案|新しいタブで翻訳|クエリとフラグメントを除外|翻訳ショートカット|キーボードショートカット|設定を JSON で書き出す|設定 JSON を読み込む|ユーザーエージェントの変更|DNS over HTTPS|スタートページの見出し|Lantern ロゴ|検索バー|検索欄の形|時計と日付|時刻形式|時計の横に日付|日付形式|お気に入り|よく閲覧するサイト|お気に入りを新しいタブで開く|アイコンサイズ|セクションのリンク数|保存したグループ|空の項目を隠す|タブとメモリ|読み込むタブ数の目安|バックグラウンドメモリを節約|必要時にタブを復元|バックグラウンド読み込みを制限|バックグラウンドタブの準備|未使用タブを休止|休止までの分数|常に有効なサイト|高速テキスト|ウェブフォントを省略|画像を省略|常に完全なサイトを読み込む|ハードウェアアクセラレーション|Lantern について|タブバー|タブの最大幅|タブアイコン|閉じるボタン|縦型タブの幅|縦型タブのフィルター|左側の幅 (%)|閉じる前に固定を解除|ドラッグで並べ替え|リンク先のタブに移動|現在のタブの隣に開く|中クリックで閉じる|現在のタブを閉じたとき|新しいタブにホームを表示|開始時にアドレス欄を選択|閉じたタブの保存数|ツールバーアイコン|ホームボタン|ブックマークボタン|プライバシーシールド|閲覧ボタン|翻訳ボタン|お気に入りアイコン|タイルの形|お気に入りの名前|アドレスを常にすべて表示|プロトコル、ホスト、ポートを表示|HTTP を警告|国際化ドメインを警告|検索エンジン|カスタム検索 URL|検索ショートカット|新しいタブで検索|標準倍率 (%)|最小文字サイズ|閲覧フォント|行間|リンクの下線|画面遷移を減らす|CSS アニメーションを一時停止|テーマ|Safari テーマと開始ページ|Safari テーマで Safari ホームを使う|Safari お気に入り|Safari ホームに壁紙|Safari ホームの追加ウィジェット|テーマ一覧|テーマに色を合わせる|アクセントカラー|独自の色を使う|独自の色|テーマの自動切替|昼のテーマ|昼の開始|夜のテーマ|夜の開始|画面フォント|文字サイズ|タブ見出しのサイズ|見出しの太さ|文字間隔|補助テキストを強調|ホームの配置|配置のプレビュー|セクションの順序|ホームの幅|上余白 (%)|行ごとのお気に入り数|保存済みの配置|HTTPS を必須にする|ブロックしたサイト|ローカルアドレスを翻訳しない|危険なダウンロードを拒否|紛らわしいファイル名を拒否|圧縮ファイルを拒否|すべてのダウンロードを拒否|HTTP ダウンロードを拒否|カメラを拒否|マイクを拒否|位置情報を拒否|通知を拒否|クリップボードの読み取りを拒否|フォント一覧の取得を拒否|センサーを拒否|複数の自動ダウンロードを拒否|ウィンドウ管理を拒否|ウィジェットのプリセット|ウィジェットを整理|ウィジェットの配置|ウィジェット間隔|最初のウィジェット|集中時間（分）|メモの行数|クリックまでメモを隠す|時計 1|時計 2|時計 3|月曜始まり|毎日の目標|プライバシーレポート|リーディングリスト|クイックメモ|集中タイマー|最近閉じたタブ|最近の閲覧|タブの動作|チェックリスト|カレンダー|世界時計|カウントダウン|電卓|単位変換|週間レポート|固定タブ|集中目標|ショートカットガイド|フィルター確認|フィルターリストの URL|個人フィルター|ソーシャル埋め込みを拒否|購読案内を隠す|Liquid Glass プレビュー|Liquid Glass|縁の光|弾みの強さ|流れる文字|透明度を下げる|ぼかし|不透明度|不透明な背景|画面アニメーション|動作速度|間隔|角の丸み|ライブラリ|ライブラリを検索|ライブラリを閉じる|お気に入りに追加|お気に入りから削除|履歴|あとで読む|設定を閉じる|サイトの外観|Google で翻訳|システム既定|読込済み|休止中|保護中|解放済み|シークレット|新しいタブ|今日のブロック|タブを検索|今回のセッション|ブロックしたホスト|ブロックがあったサイト|保護状況|Lantern はサイトをまたぐ追跡を防ぎます。|ブロックは一時停止中です。|このセッションで閉じたタブがここに表示されます。|開始|一時停止|再開|データを消去…|書き出す…|読み込む…",
  ko: "브라우저 언어|홈페이지|이전 세션 복원|다운로드 폴더|녹색 버튼으로 전체 화면|배경|오프라인 배경 전환|사진 어둡게|배경 효과|온라인 배경 비활성화|광고 및 추적기 차단|추적 방지|광고 영역 숨기기|디지털 지문 방지|허용된 사이트|보호막에 최근 차단 표시|개인정보 보호 보고서|방문 기록 저장|기록 한도|기록과 닫은 탭에서 제외|기록에서 쿼리와 조각 제외|추적 매개변수 삭제|선택한 데이터 삭제|인터넷 사용 기록 삭제|다크 모드 강제 적용|어둡기|텍스트 대비|원본 미디어 유지|항상 어둡게|어둡게 하지 않음|대상 언어|번역 제안|새 탭에서 번역|쿼리와 조각 제외|번역 단축키|키보드 단축키|설정 JSON 내보내기|설정 JSON 가져오기|사용자 에이전트 변경|HTTPS를 통한 DNS|시작 페이지 제목|Lantern 로고|검색창|검색창 모양|시계와 날짜|시간 형식|시계 옆 날짜|날짜 형식|즐겨찾기|자주 방문한 사이트|즐겨찾기를 새 탭에서 열기|아이콘 크기|영역별 링크 수|홈에 저장된 그룹 표시|빈 영역 숨기기|탭 활동 및 메모리|로드할 탭 수 목표|백그라운드 메모리 절약|필요할 때 탭 복원|백그라운드 로드 제한|백그라운드 탭 준비|유휴 탭 절전|절전까지 대기 시간(분)|항상 활성화할 사이트|빠른 텍스트|웹 글꼴 건너뛰기|이미지 건너뛰기|항상 전체 사이트 로드|하드웨어 가속|Lantern 정보|탭 표시줄|최대 탭 너비|탭 아이콘|탭 닫기 버튼|세로 탭 너비|세로 탭 필터|왼쪽 너비 (%)|닫기 전 고정 해제|끌어서 정렬|링크로 연 탭으로 전환|현재 탭 옆에서 열기|가운데 클릭으로 닫기|활성 탭을 닫을 때|새 탭에 홈페이지 표시|시작 시 주소 표시줄 선택|저장할 닫은 탭 수|도구 모음 아이콘|홈 버튼|북마크 버튼|개인정보 보호막|읽기 버튼|번역 버튼|즐겨찾기 아이콘|타일 모양|즐겨찾기 이름|전체 주소 표시|프로토콜, 호스트 및 포트 표시|HTTP 주소 경고|국제화 도메인 경고|검색 엔진|맞춤 검색 주소|검색 단축키|새 탭에서 검색|기본 확대율 (%)|최소 글자 크기|읽기 글꼴|줄 간격|링크 밑줄|페이지 전환 줄이기|CSS 애니메이션 일시 중지|테마|Safari 테마 및 시작 페이지|Safari 테마에서 Safari 홈 사용|Safari 즐겨찾기|Safari 홈 배경|Safari 홈 추가 위젯|테마 모음|테마에 맞는 강조색|강조색|맞춤 강조색 사용|맞춤 강조색|테마 자동 변경|낮 테마|낮 시작|밤 테마|밤 시작|인터페이스 글꼴|글자 크기|탭 제목 크기|제목 굵기|자간|보조 텍스트 강조|홈 레이아웃|미리 보기|영역 순서|홈 너비|위 여백 (%)|한 줄의 즐겨찾기 수|저장된 홈 레이아웃|HTTPS 필수|차단된 사이트|로컬 주소 번역 안 함|위험한 다운로드 차단|오해의 소지가 있는 파일명 차단|압축 파일 차단|모든 다운로드 차단|HTTP 다운로드 차단|카메라 차단|마이크 차단|위치 차단|알림 차단|클립보드 읽기 차단|글꼴 목록 차단|센서 차단|여러 자동 다운로드 차단|창 관리 차단|위젯 프리셋|위젯 정리|위젯 레이아웃|위젯 간격|첫 위젯|집중 시간(분)|메모 줄 수|클릭 전까지 메모 숨기기|첫 번째 시계|두 번째 시계|세 번째 시계|월요일부터 시작|일일 목표|개인정보 보호 보고서|읽기 목록|빠른 메모|집중 타이머|최근 닫은 탭|최근 방문|탭 활동|할 일|달력|세계 시계|카운트다운|계산기|단위 변환|주간 보고서|고정 탭|집중 목표|단축키 안내|필터 검사|필터 목록 주소|개인 필터|소셜 콘텐츠 차단|구독 권유 숨기기|Liquid Glass 미리 보기|Liquid Glass|가장자리 강조|탄성|유동적인 글자|투명도 줄이기|흐림|불투명도|단색 표면|애니메이션|애니메이션 속도|간격|모서리 반경|라이브러리|라이브러리 검색|라이브러리 닫기|즐겨찾기 추가|즐겨찾기 삭제|방문 기록|나중에 읽기|설정 닫기|웹사이트 모양|Google로 번역|시스템 기본값|로드됨|절전 중|보호됨|해제됨|시크릿|새 탭|오늘 차단됨|탭 검색|이번 세션|차단한 호스트|차단 기록이 있는 사이트|보호 활동|Lantern은 사이트 간 추적을 방지합니다.|차단이 일시 중지되었습니다.|이번 세션에서 닫은 탭이 여기에 표시됩니다.|시작|일시 중지|재개|데이터 삭제…|내보내기…|가져오기…",
  pl: "Biblioteka|Szukaj w bibliotece|Zamknij bibliotekę|Dodaj do ulubionych|Usuń z ulubionych|Historia|Zapisz na później|Zamknij ustawienia|Wygląd stron|Wyślij adres strony do Tłumacza Google|Język systemu|Wczytane|Uśpione|Chronione|Zwolnione|Incognito|Nowa karta|Zablokowano dzisiaj|Szukaj kart|Ta sesja|Zablokowane hosty|Witryny z zablokowanymi żądaniami|Aktywność ochrony|Lantern pomaga zapobiegać śledzeniu między witrynami.|Blokowanie reklam i śledzenia jest wstrzymane.|Tutaj pojawią się karty zamknięte podczas tej sesji.|Rozpocznij|Pauza|Wznów|Wyczyść dane…|Eksportuj…|Importuj…",
};
const messages = {
  en: "Leave blank for the Start Page. Enter a full URL.|Absolute path to an existing folder. Blank uses Downloads.|Menus, toolbar and settings. Some text stays in English.|Added to Favorites|Removed from Favorites|Saved to Reading List|No matches here.|No matching settings|Graphite toolbar, favorites and a privacy report|Dark|Light|System|Strict|Standard|Off|Balanced|Separate|Compact|Vertical|Tabs and site data stay separate from your regular window. This window won’t save browsing history, bookmarks or settings.|Files you download or export remain on your device. Websites and your network can still see your activity.",
  pl: "Wpisz pełny adres lub pozostaw puste, aby otwierać stronę startową.|Pełna ścieżka do istniejącego folderu. Domyślnie Pobrane.|Menu, pasek narzędzi i ustawienia. Niektóre teksty pozostają po angielsku.|Dodano do ulubionych|Usunięto z ulubionych|Zapisano na liście do przeczytania|Brak wyników.|Nie znaleziono ustawień|Grafitowy pasek, ulubione i raport prywatności|Ciemny|Jasny|Systemowy|Ścisła|Standardowa|Wyłączone|Zrównoważona|Osobny|Kompaktowy|Pionowy|Karty i dane witryn są oddzielone od zwykłego okna. Historia, zakładki i ustawienia nie zostaną zapisane.|Pobrane i wyeksportowane pliki pozostaną na urządzeniu. Witryny i operator sieci nadal mogą widzieć Twoją aktywność.",
  es: "Introduce una URL completa o deja en blanco para la página de inicio.|Ruta completa de una carpeta existente. Por defecto, Descargas.|Menús, barra y ajustes. Algunos textos siguen en inglés.|Añadido a favoritos|Eliminado de favoritos|Guardado para leer|Sin resultados.|No se encontraron ajustes|Barra grafito, favoritos e informe de privacidad|Oscuro|Claro|Sistema|Estricto|Estándar|Desactivado|Equilibrado|Separada|Compacta|Vertical|Las pestañas y los datos están separados. No se guardan historial, marcadores ni ajustes.|Las descargas y exportaciones permanecen. Los sitios y tu red pueden ver tu actividad.",
  de: "Vollständige URL eingeben oder für die Startseite leer lassen.|Vollständiger Pfad eines vorhandenen Ordners. Standard ist Downloads.|Menüs, Leiste und Einstellungen. Einige Texte bleiben Englisch.|Favorit hinzugefügt|Favorit entfernt|In der Leseliste gespeichert|Keine Treffer.|Keine Einstellungen gefunden|Graphitleiste, Favoriten und Datenschutzbericht|Dunkel|Hell|System|Streng|Standard|Aus|Ausgewogen|Getrennt|Kompakt|Vertikal|Die Tabs und Websitedaten sind getrennt. Verlauf, Lesezeichen und Einstellungen werden nicht gespeichert.|Downloads und Exporte bleiben erhalten. Websites und Netzwerkbetreiber können Aktivitäten sehen.",
  fr: "Adresse complète ou champ vide pour la page de démarrage.|Chemin complet d’un dossier existant. Par défaut, Téléchargements.|Menus, barre et réglages. Certains textes restent en anglais.|Ajouté aux favoris|Retiré des favoris|Ajouté à la liste de lecture|Aucun résultat.|Aucun réglage trouvé|Barre graphite, favoris et rapport de confidentialité|Sombre|Clair|Système|Strict|Standard|Désactivé|Équilibré|Séparé|Compact|Vertical|Les onglets et données sont isolés. Historique, signets et réglages ne sont pas enregistrés.|Téléchargements et exports restent sur cet appareil. Les sites et le réseau peuvent voir votre activité.",
  it: "Indirizzo completo o campo vuoto per la pagina iniziale.|Percorso completo di una cartella esistente. Predefinito Download.|Menu, barra e impostazioni. Alcuni testi restano in inglese.|Aggiunto ai preferiti|Rimosso dai preferiti|Salvato per la lettura|Nessun risultato.|Nessuna impostazione trovata|Barra grafite, preferiti e resoconto privacy|Scuro|Chiaro|Sistema|Rigido|Standard|Disattivato|Bilanciato|Separata|Compatta|Verticale|Schede e dati sono separati. Cronologia, segnalibri e impostazioni non vengono salvati.|Download ed esportazioni restano sul dispositivo. Siti e rete possono vedere la tua attività.",
  pt: "URL completo ou em branco para a página inicial.|Caminho completo da pasta existente. Padrão Downloads.|Menus, barra e configurações. Alguns textos continuam em inglês.|Adicionado aos favoritos|Removido dos favoritos|Salvo para leitura|Nenhum resultado.|Nenhuma configuração encontrada|Barra grafite, favoritos e relatório de privacidade|Escuro|Claro|Sistema|Rigoroso|Padrão|Desativado|Equilibrado|Separada|Compacta|Vertical|Abas e dados ficam separados. Histórico, favoritos e configurações não são salvos.|Downloads e exportações permanecem. Sites e rede podem ver sua atividade.",
  uk: "Повна адреса або порожнє поле для початкової сторінки.|Повний шлях до наявної папки. Типово Завантаження.|Меню, панель і налаштування. Деякі тексти англійською.|Додано до обраного|Вилучено з обраного|Додано до списку читання|Немає результатів.|Налаштувань не знайдено|Графітова панель, обране та звіт про приватність|Темна|Світла|Системна|Суворий|Стандартний|Вимкнено|Збалансований|Окрема|Компактна|Вертикальна|Вкладки й дані ізольовані. Історія, закладки та налаштування не зберігаються.|Завантажені й експортовані файли залишаються. Сайти та мережа можуть бачити вашу активність.",
  ru: "Полный адрес или пустое поле для начальной страницы.|Полный путь к существующей папке. По умолчанию Загрузки.|Меню, панель и настройки. Часть текста на английском.|Добавлено в избранное|Удалено из избранного|Добавлено в список чтения|Нет результатов.|Настройки не найдены|Графитовая панель, избранное и отчёт о приватности|Тёмная|Светлая|Системная|Строгий|Стандартный|Выкл.|Сбалансированный|Отдельная|Компактная|Вертикальная|Вкладки и данные изолированы. История, закладки и настройки не сохраняются.|Загруженные и экспортированные файлы остаются. Сайты и сеть могут видеть ваши действия.",
  ja: "完全な URL を入力。空欄でスタートページを開きます。|既存フォルダの絶対パス。空欄でダウンロードを使用します。|メニュー、ツールバー、設定。一部は英語です。|お気に入りに追加しました|お気に入りから削除しました|リーディングリストに保存しました|一致なし。|設定が見つかりません|グラファイトのバー、お気に入り、プライバシーレポート|ダーク|ライト|システム|厳格|標準|オフ|バランス|独立|コンパクト|縦型|タブとデータは通常のウィンドウと分離され、履歴、ブックマーク、設定は保存されません。|ダウンロードと書き出したファイルは残ります。サイトやネットワークからは閲覧状況が見える場合があります。",
  zh: "填写完整网址，留空则打开起始页。|现有文件夹的完整路径。留空使用下载文件夹。|菜单、工具栏与设置。部分内容仍为英文。|已添加到收藏夹|已移出收藏夹|已加入阅读列表|没有结果。|找不到相关设置|石墨色工具栏、收藏夹和隐私报告|深色|浅色|跟随系统|严格|标准|关闭|平衡|独立|紧凑|垂直|标签页和网站数据与普通窗口隔离。不会保存历史记录、书签和设置。|下载和导出的文件仍保留在设备上。网站和网络仍可查看你的活动。",
  ko: "전체 주소를 입력하세요. 비워 두면 시작 페이지가 열립니다.|기존 폴더의 전체 경로입니다. 기본값은 다운로드입니다.|메뉴, 도구 모음 및 설정. 일부 문구는 영어로 표시됩니다.|즐겨찾기에 추가됨|즐겨찾기에서 삭제됨|읽기 목록에 저장됨|결과 없음.|설정을 찾을 수 없음|흑연색 도구 모음, 즐겨찾기 및 개인정보 보호 보고서|어둡게|밝게|시스템|엄격|표준|꺼짐|균형|분리|간결|세로|탭과 사이트 데이터가 분리됩니다. 방문 기록, 북마크와 설정을 저장하지 않습니다.|다운로드와 내보낸 파일은 남습니다. 사이트와 네트워크에서 활동을 볼 수 있습니다.",
  sv: "Ange hela adressen eller lämna tomt för startsidan.|Full sökväg till befintlig mapp. Standard är Hämtningar.|Menyer, verktygsfält och inställningar. Viss text är på engelska.|Favorit tillagd|Favorit borttagen|Sparad i läslistan|Inga träffar.|Inga inställningar hittades|Grafitfält, favoriter och integritetsrapport|Mörkt|Ljust|System|Strikt|Standard|Av|Balanserad|Separat|Kompakt|Lodrät|Flikar och data är separata. Historik, bokmärken och inställningar sparas inte.|Hämtade och exporterade filer finns kvar. Webbplatser och nätverk kan se din aktivitet.",
  nl: "Volledige URL of leeg voor de startpagina.|Volledig pad naar een bestaande map. Standaard Downloads.|Menu’s, werkbalk en instellingen. Sommige tekst blijft Engels.|Favoriet toegevoegd|Favoriet verwijderd|Opgeslagen in leeslijst|Geen resultaten.|Geen instellingen gevonden|Grafieten balk, favorieten en privacyrapport|Donker|Licht|Systeem|Streng|Standaard|Uit|Gebalanceerd|Apart|Compact|Verticaal|Tabs en gegevens zijn gescheiden. Geschiedenis, bladwijzers en instellingen worden niet opgeslagen.|Downloads en exports blijven staan. Websites en het netwerk kunnen je activiteit zien.",
  tr: "Tam adres girin veya başlangıç sayfası için boş bırakın.|Mevcut klasörün tam yolu. Varsayılan İndirilenler.|Menüler, araç çubuğu ve ayarlar. Bazı metinler İngilizcedir.|Favori eklendi|Favori kaldırıldı|Okuma listesine kaydedildi|Sonuç yok.|Ayar bulunamadı|Grafit araç çubuğu, favoriler ve gizlilik raporu|Koyu|Açık|Sistem|Katı|Standart|Kapalı|Dengeli|Ayrı|Kompakt|Dikey|Sekmeler ve veriler ayrıdır. Geçmiş, yer imleri ve ayarlar kaydedilmez.|İndirilen ve dışa aktarılan dosyalar kalır. Siteler ve ağ etkinliğinizi görebilir.",
  id: "Masukkan URL lengkap atau kosongkan untuk halaman awal.|Jalur lengkap folder yang ada. Bawaan Unduhan.|Menu, bilah alat dan setelan. Sebagian teks masih berbahasa Inggris.|Favorit ditambahkan|Favorit dihapus|Disimpan ke daftar baca|Tidak ada hasil.|Setelan tidak ditemukan|Bilah grafit, favorit, dan laporan privasi|Gelap|Terang|Sistem|Ketat|Standar|Nonaktif|Seimbang|Terpisah|Ringkas|Vertikal|Tab dan data terpisah. Riwayat, markah dan setelan tidak disimpan.|Unduhan dan ekspor tetap tersimpan. Situs dan jaringan masih bisa melihat aktivitas Anda.",
};
const toolbarMessages = {
  en: "Customize toolbar|Lens depth|Follow pointer|Restore default|Done|Drag to rearrange, or select two buttons. Use ← and → to move.|Drag buttons anytime or right-click the toolbar.|Customize…|Search suggestions|Online suggestions|Show previous searches|Match open tabs and bookmarks as you type.|With suggestions on, send partial searches to DuckDuckGo. Off in private windows.|Keep up to 20 searches on this device when history is on. Turning this off clears them.|Remove|Disable website JavaScript|Check GitHub at startup|Check for updates|Download update|Show in folder|Profiles & Apps|Enhanced fingerprint protection|Install site as app…|Create profile|Rename current|Install app|Browser profiles|Site apps|Current",
  pl: "Dostosuj pasek narzędzi|Głębia soczewki|Podążaj za wskaźnikiem|Przywróć domyślne|Gotowe|Przeciągnij lub wybierz dwa przyciski. Przesuwaj za pomocą ← i →.|Przeciągaj przyciski lub kliknij pasek prawym przyciskiem myszy.|Dostosuj…|Podpowiedzi wyszukiwania|Podpowiedzi online|Pokaż poprzednie wyszukiwania|Szukaj w otwartych kartach i zakładkach podczas pisania.|Gdy podpowiedzi są włączone, wysyłaj wpisywany tekst do DuckDuckGo. Wyłączone w oknach prywatnych.|Przy włączonej historii zapisuj do 20 wyszukiwań na urządzeniu. Wyłączenie tej opcji je usuwa.|Usuń|Wyłącz JavaScript na stronach|Sprawdzaj GitHub przy uruchomieniu|Sprawdź aktualizacje|Pobierz aktualizację|Pokaż w folderze|Profile i aplikacje|Rozszerzona ochrona przed identyfikacją urządzenia|Zainstaluj stronę jako aplikację…|Utwórz profil|Zmień nazwę|Zainstaluj aplikację|Profile przeglądarki|Aplikacje internetowe|Aktywny",
  de: "Symbolleiste anpassen|Linsentiefe|Zeiger folgen|Standard wiederherstellen|Fertig|Ziehen oder zwei Tasten wählen. Mit ← und → bewegen.|Tasten ziehen oder rechts auf die Leiste klicken.|Anpassen…|Suchvorschläge|Online-Vorschläge|Frühere Suchanfragen anzeigen|Beim Tippen offene Tabs und Lesezeichen durchsuchen.|Bei aktiven Vorschlägen Eingaben an DuckDuckGo senden. In privaten Fenstern deaktiviert.|Bei aktivem Verlauf bis zu 20 Suchen lokal speichern. Ausschalten löscht sie.|Entfernen|JavaScript auf Websites deaktivieren|GitHub beim Start prüfen|Nach Updates suchen|Update laden|Im Ordner anzeigen|Profile und Apps|Erweiterter Fingerprinting-Schutz|Website als App installieren…|Profil erstellen|Umbenennen|App installieren|Browserprofile|Web-Apps|Aktiv",
  es: "Personalizar barra|Profundidad de la lente|Seguir el puntero|Restablecer|Listo|Arrastra o elige dos botones. Mueve con ← y →.|Arrastra botones o haz clic derecho en la barra.|Personalizar…|Sugerencias de búsqueda|Sugerencias en línea|Mostrar búsquedas anteriores|Buscar en pestañas abiertas y marcadores al escribir.|Con las sugerencias activas, enviar el texto a DuckDuckGo mientras escribes. Desactivado en ventanas privadas.|Guardar hasta 20 búsquedas locales con el historial activo. Desactivar esta opción las borra.|Eliminar|Desactivar JavaScript en sitios web|Consultar GitHub al iniciar|Buscar actualizaciones|Descargar actualización|Mostrar en carpeta|Perfiles y aplicaciones|Protección avanzada contra la huella digital|Instalar sitio como aplicación…|Crear perfil|Cambiar nombre|Instalar aplicación|Perfiles del navegador|Aplicaciones web|Actual",
  fr: "Personnaliser la barre|Profondeur de la lentille|Suivre le pointeur|Réinitialiser|Terminé|Faites glisser ou choisissez deux boutons. Déplacez avec ← et →.|Faites glisser ou faites un clic droit sur la barre.|Personnaliser…|Suggestions de recherche|Suggestions en ligne|Afficher les recherches précédentes|Chercher dans les onglets ouverts et les favoris pendant la saisie.|Si les suggestions sont actives, envoyer la saisie à DuckDuckGo. Désactivé en navigation privée.|Conserver 20 recherches locales si l’historique est actif. Désactiver cette option les efface.|Supprimer|Désactiver JavaScript sur les sites|Vérifier GitHub au démarrage|Rechercher les mises à jour|Télécharger la mise à jour|Afficher dans le dossier|Profils et applications|Protection renforcée contre le pistage par empreinte|Installer ce site comme application…|Créer un profil|Renommer|Installer|Profils du navigateur|Applications web|Actif",
  it: "Personalizza barra|Profondità della lente|Segui puntatore|Ripristina|Fine|Trascina o scegli due pulsanti. Sposta con ← e →.|Trascina o fai clic destro sulla barra.|Personalizza…|Suggerimenti di ricerca|Suggerimenti online|Mostra ricerche precedenti|Cerca tra le schede aperte e i preferiti mentre scrivi.|Con i suggerimenti attivi, invia il testo a DuckDuckGo. Disattivato nelle finestre private.|Con la cronologia attiva salva fino a 20 ricerche locali. Disattiva per cancellarle.|Rimuovi|Disattiva JavaScript nei siti|Controlla GitHub all’avvio|Cerca aggiornamenti|Scarica aggiornamento|Mostra nella cartella|Profili e app|Protezione avanzata dal fingerprinting|Installa sito come app…|Crea profilo|Rinomina|Installa app|Profili del browser|App web|Attivo",
  pt: "Personalizar barra|Profundidade da lente|Seguir ponteiro|Restaurar padrão|Concluído|Arraste ou escolha dois botões. Mova com ← e →.|Arraste botões ou clique com o botão direito na barra.|Personalizar…|Sugestões de pesquisa|Sugestões online|Mostrar pesquisas anteriores|Pesquisar em abas abertas e favoritos enquanto digita.|Com sugestões ativas, enviar o texto ao DuckDuckGo durante a digitação. Desativado nas janelas privadas.|Guardar até 20 pesquisas locais com histórico ativo. Desativar apaga as pesquisas.|Remover|Desativar JavaScript nos sites|Verificar GitHub ao iniciar|Verificar atualizações|Baixar atualização|Mostrar na pasta|Perfis e aplicações|Proteção avançada contra fingerprinting|Instalar site como aplicação…|Criar perfil|Renomear|Instalar aplicação|Perfis do navegador|Aplicações web|Atual",
  uk: "Панель інструментів|Глибина лінзи|Стежити за вказівником|Відновити|Готово|Перетягніть або виберіть дві кнопки. Рухайте ← та →.|Перетягніть кнопки або клацніть панель правою кнопкою.|Налаштувати…|Пошукові підказки|Онлайн-підказки|Показувати попередні запити|Шукати у відкритих вкладках і закладках під час введення.|Якщо підказки ввімкнено, надсилати текст до DuckDuckGo під час введення. Вимкнено у приватних вікнах.|Зберігати до 20 запитів на пристрої, коли історію ввімкнено. Вимкнення видаляє їх.|Видалити|Вимкнути JavaScript на сайтах|Перевіряти GitHub під час запуску|Перевірити оновлення|Завантажити оновлення|Показати в папці|Профілі та програми|Посилений захист від цифрових відбитків|Установити сайт як програму…|Створити профіль|Перейменувати|Установити|Профілі браузера|Вебпрограми|Поточний",
  ru: "Настроить панель|Глубина линзы|Следовать за указателем|Сбросить|Готово|Перетащите или выберите две кнопки. Двигайте ← и →.|Перетащите кнопки или щёлкните панель правой кнопкой.|Настроить…|Поисковые подсказки|Подсказки из сети|Показывать прошлые запросы|Искать среди открытых вкладок и закладок при вводе.|При включённых подсказках отправлять вводимый текст в DuckDuckGo. Отключено в приватных окнах.|При включённой истории хранить до 20 запросов на устройстве. Отключение удаляет их.|Удалить|Отключить JavaScript на сайтах|Проверять GitHub при запуске|Проверить обновления|Скачать обновление|Показать в папке|Профили и приложения|Усиленная защита от цифровых отпечатков|Установить сайт как приложение…|Создать профиль|Переименовать|Установить|Профили браузера|Веб-приложения|Текущий",
  ja: "ツールバーをカスタマイズ|レンズの深さ|ポインタに追従|初期設定に戻す|完了|ドラッグするか、2つのボタンを選択します。← → で移動。|ボタンをドラッグするか、ツールバーを右クリックします。|カスタマイズ…|検索候補|オンラインの候補|以前の検索を表示|入力中に開いているタブとブックマークを検索します。|候補が有効な場合に入力中の文字をDuckDuckGoへ送信します。プライベートウインドウでは無効です。|履歴が有効な場合、最大20件を端末に保存します。オフにすると削除します。|削除|ウェブサイトのJavaScriptを無効にする|起動時にGitHubを確認|更新を確認|更新をダウンロード|フォルダに表示|プロファイルとアプリ|フィンガープリント保護を強化|サイトをアプリとしてインストール…|プロファイルを作成|名前を変更|インストール|ブラウザのプロファイル|ウェブアプリ|使用中",
  zh: "自定义工具栏|镜片深度|跟随指针|恢复默认|完成|拖动或选择两个按钮。使用 ← 和 → 移动。|拖动按钮或右键单击工具栏。|自定义…|搜索建议|在线建议|显示以前的搜索|输入时搜索打开的标签页和书签。|启用建议时将输入的文字发送到 DuckDuckGo。隐私窗口中禁用。|开启历史记录时在本机保存最多 20 条搜索。关闭此选项会清除这些记录。|删除|禁用网页 JavaScript|启动时检查 GitHub|检查更新|下载更新|在文件夹中显示|个人资料与应用|增强指纹防护|将网站安装为应用…|创建个人资料|重命名|安装应用|浏览器个人资料|网站应用|当前",
  ko: "도구 막대 사용자화|렌즈 깊이|포인터 따라가기|기본값 복원|완료|드래그하거나 버튼 두 개를 선택하세요. ← → 키로 이동하세요.|버튼을 드래그하거나 도구 막대를 우클릭하세요.|사용자화…|검색 제안|온라인 제안|이전 검색 표시|입력할 때 열린 탭과 북마크를 검색합니다.|제안이 켜져 있으면 입력 중인 내용을 DuckDuckGo에 보냅니다. 비공개 창에서는 꺼집니다.|방문 기록이 켜져 있으면 기기에 검색어를 최대 20개 저장합니다. 끄면 삭제됩니다.|삭제|사이트 자바스크립트 끄기|시작 시 GitHub 확인|업데이트 확인|업데이트 다운로드|폴더에 표시|프로필 및 앱|향상된 핑거프린팅 보호|사이트를 앱으로 설치…|프로필 만들기|이름 변경|앱 설치|브라우저 프로필|웹 앱|사용 중",
  nl: "Werkbalk aanpassen|Lensdiepte|Aanwijzer volgen|Herstel standaard|Klaar|Sleep of kies twee knoppen. Verplaats met ← en →.|Sleep knoppen of klik rechts op de balk.|Aanpassen…|Zoeksuggesties|Online suggesties|Eerdere zoekopdrachten tonen|Zoek tijdens het typen in open tabbladen en bladwijzers.|Stuur tekst tijdens het typen naar DuckDuckGo als suggesties aanstaan. Uit in privévensters.|Bewaar bij actieve geschiedenis tot 20 zoekopdrachten lokaal. Uitschakelen wist ze.|Verwijderen|JavaScript op websites uitschakelen|GitHub bij opstarten controleren|Updates zoeken|Update downloaden|Tonen in map|Profielen en apps|Uitgebreide bescherming tegen fingerprinting|Website als app installeren…|Profiel maken|Naam wijzigen|App installeren|Browserprofielen|Webapps|Actief",
  tr: "Araç çubuğunu özelleştir|Mercek derinliği|İşaretçiyi izle|Varsayılana dön|Bitti|Sürükleyin veya iki düğme seçin. ← ve → ile taşıyın.|Düğmeleri sürükleyin veya çubuğa sağ tıklayın.|Özelleştir…|Arama önerileri|Çevrimiçi öneriler|Önceki aramaları göster|Yazarken açık sekmelerde ve yer imlerinde ara.|Öneriler açıkken yazılan metni DuckDuckGo’ya gönder. Gizli pencerelerde kapalıdır.|Geçmiş açıkken cihazda en fazla 20 arama tut. Kapatıldığında silinir.|Kaldır|Sitelerde JavaScript’i kapat|Başlangıçta GitHub’ı kontrol et|Güncellemeleri denetle|Güncellemeyi indir|Klasörde göster|Profiller ve uygulamalar|Gelişmiş parmak izi koruması|Siteyi uygulama olarak yükle…|Profil oluştur|Yeniden adlandır|Uygulamayı yükle|Tarayıcı profilleri|Web uygulamaları|Geçerli",
  sv: "Anpassa verktygsfält|Linsdjup|Följ pekaren|Återställ|Klar|Dra eller välj två knappar. Flytta med ← och →.|Dra knappar eller högerklicka på fältet.|Anpassa…|Sökförslag|Förslag online|Visa tidigare sökningar|Sök i öppna flikar och bokmärken när du skriver.|Skicka text till DuckDuckGo medan du skriver om förslag är på. Av i privata fönster.|Spara upp till 20 sökningar lokalt med historik på. Stäng av för att radera dem.|Ta bort|Inaktivera JavaScript på webbplatser|Kontrollera GitHub vid start|Sök efter uppdateringar|Hämta uppdatering|Visa i mapp|Profiler och appar|Utökat skydd mot digitala fingeravtryck|Installera webbplats som app…|Skapa profil|Byt namn|Installera app|Webbläsarprofiler|Webbappar|Aktiv",
  id: "Sesuaikan bilah alat|Kedalaman lensa|Ikuti penunjuk|Pulihkan bawaan|Selesai|Seret atau pilih dua tombol. Pindahkan dengan ← dan →.|Seret tombol atau klik kanan bilah alat.|Sesuaikan…|Saran pencarian|Saran daring|Tampilkan pencarian sebelumnya|Cari di tab terbuka dan markah saat mengetik.|Saat saran aktif, kirim teks yang diketik ke DuckDuckGo. Nonaktif di jendela pribadi.|Simpan hingga 20 pencarian di perangkat saat riwayat aktif. Menonaktifkan opsi ini menghapusnya.|Hapus|Matikan JavaScript di situs|Periksa GitHub saat mulai|Periksa pembaruan|Unduh pembaruan|Tampilkan di folder|Profil dan aplikasi|Perlindungan sidik jari tingkat lanjut|Instal situs sebagai aplikasi…|Buat profil|Ubah nama|Instal aplikasi|Profil peramban|Aplikasi web|Aktif",
};
function setLocale(choice) {
  const code =
    choice === "auto"
      ? (navigator.languages || [navigator.language])
          .map((s) => s.split("-")[0])
          .find((k) => Object.hasOwn(locales, k)) || "en"
      : choice;
  document.documentElement.lang = code;
  localeMap = new Map(
    localeKeys.map((key, i) => [key, localeText[code]?.[i] || key]),
  );
  if (toolbarMessages[code]) {
    const keys = toolbarMessages.en.split("|");
    toolbarMessages[code]
      .split("|")
      .forEach((value, i) => localeMap.set(keys[i], value));
  }
  if (code === "pl")
    for (const entry of Object.entries(polishLabels)) localeMap.set(...entry);
  if (Object.hasOwn(translatedLabels, code)) {
    const labels = settingLabels.split("|");
    const values = translatedLabels[code].split("|");
    const offset = labels.length - values.length;
    values.forEach((value, i) => localeMap.set(labels[offset + i], value));
  }
  if (code !== "en" && Object.hasOwn(messages, code)) {
    const tokens = messages.en.split("|");
    messages[code]
      .split("|")
      .forEach((value, i) => localeMap.set(tokens[i], value));
  }
  for (const [a, b] of Object.entries({
    "New Tab": "New tab",
    "Close Tab": "Close tab",
    "Home layouts": "Home Layout",
    "Customize Home": "Customize",
    "Search all tabs": "Search open tabs",
    "Settings…": "Settings",
    "Reading list": "Reading List",
    "Tab activity": "Tab Activity",
    "Privacy report": "Privacy Report",
  }))
    localeMap.set(a, code === "en" ? a : localeMap.get(b) || b);
}
function tr(label) {
  return localeMap.get(label) || label;
}

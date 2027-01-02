"use strict";
// Shared by the settings gallery and the start page. No page script is loaded here.
const staticArt = {
  Haven: 'url("data:image/jpeg;base64,__HAVEN__")',
  Eclipse:
    "radial-gradient(circle at 78% 32%,#0a0a13 0 15%,#fbcab1 15.2%,#cd6665 15.5%,#6e375b 16.8%,transparent 29%),linear-gradient(30deg,#080717,#27132d)",
  Tide: "radial-gradient(ellipse at 75% 124%,#052437 0 44%,#175564 44.1% 51%,#409a98 51.1% 55%,#a7d6c6 55.1% 57%,transparent 57.1%),linear-gradient(135deg,#102941,#469899)",
  Voltage:
    "repeating-linear-gradient(128deg,transparent 0 92px,#ff458944 93px,transparent 95px 112px),linear-gradient(128deg,#070911 13%,#471331 40%,#0b0b16 40.2% 63%,#b51f55 63.1%,#27112b 63.5%,#080913 90%)",
  Dunes:
    "radial-gradient(ellipse at 10% 110%,#532a28 0 39%,transparent 39.2%),radial-gradient(ellipse at 83% 130%,#9c4a35 0 47%,#c97a51 47.1% 57%,transparent 57.3%),radial-gradient(circle at 74% 30%,#fff5ce 0 7%,transparent 7.2%),linear-gradient(#af6664,#ffca87 64%)",
  Prism:
    "conic-gradient(from 220deg at 77% 48%,#151528,#4448ab,#ce85c8,#5448a1,#151528 80%)",
  Grove:
    "radial-gradient(ellipse at 6% 20%,#296150,transparent 55%),radial-gradient(ellipse at 95% 95%,#788d49,transparent 55%),linear-gradient(150deg,#071d19,#144637)",
  Bloom:
    "radial-gradient(circle at 72% 48%,#ffcdb7,transparent 27%),radial-gradient(circle at 88% 64%,#e56391,transparent 42%),linear-gradient(125deg,#140f35,#743f97)",
  Glacier:
    "repeating-linear-gradient(55deg,#d9faff0d 0 1px,transparent 1px 48px),linear-gradient(55deg,#171b42,#3383ac 45%,#adf5fa 70%,#2d689f 95%)",
  Ink: "repeating-radial-gradient(ellipse at 75% -40%,#ffffff18 0 1px,transparent 2px 22px),linear-gradient(110deg,#09090a,#252628)",
  Solar:
    "radial-gradient(circle at 75% 20%,#ffd980,transparent 25%),radial-gradient(ellipse at 60% 70%,#ee6151,transparent 42%),linear-gradient(50deg,#2b1033,#bf3458)",
  Polar:
    "radial-gradient(ellipse at 50% 140%,#08142b 0 60%,#80eddef0 61%,#1d827a 63%,transparent 72%),linear-gradient(110deg,#071329,#264978)",
  Velvet:
    "repeating-linear-gradient(110deg,#1d1239,#522c7d 25%,#8d5aba 29%,#2c174e 31%,#1d1239 41%)",
  Cosmos:
    "radial-gradient(circle at 30% 23%,#dcdbff 0 1px,transparent 1.5px) 0 0/97px 83px,radial-gradient(circle at 6% 10%,#ffffffa8 0 1px,transparent 1.5px) 0 0/143px 129px,radial-gradient(ellipse at 75% 125%,#813886,#25316b 39%,#0a132c 70%)",
  Linen:
    "repeating-linear-gradient(45deg,transparent 0 9px,#ebb89f18 10px 11px),linear-gradient(130deg,#69544f,#bd9f7e,#e7caaa)",
};
const zones = {
  London: "Europe/London",
  Warsaw: "Europe/Warsaw",
  Paris: "Europe/Paris",
  Berlin: "Europe/Berlin",
  Kyiv: "Europe/Kyiv",
  Lisbon: "Europe/Lisbon",
  "New York": "America/New_York",
  Chicago: "America/Chicago",
  "Los Angeles": "America/Los_Angeles",
  Toronto: "America/Toronto",
  "Mexico City": "America/Mexico_City",
  "São Paulo": "America/Sao_Paulo",
  Cairo: "Africa/Cairo",
  Lagos: "Africa/Lagos",
  Johannesburg: "Africa/Johannesburg",
  Dubai: "Asia/Dubai",
  Delhi: "Asia/Kolkata",
  Singapore: "Asia/Singapore",
  Seoul: "Asia/Seoul",
  Tokyo: "Asia/Tokyo",
  Sydney: "Australia/Sydney",
  Auckland: "Pacific/Auckland",
  UTC: "UTC",
};
const extraCards = {
  Tasks: ["tasks", "Checklist", "review"],
  Month: ["calendar", "Calendar", "calendar"],
  World: ["world", "World clocks", "world"],
  Counter: ["eventCounter", "Countdown", "flag"],
  Math: ["mathBox", "Calculator", "math"],
  Units: ["unitBox", "Unit converter", "swap"],
  Week: ["weekReport", "Seven-day report", "chart"],
  Pins: ["pinBoard", "Pinned tabs", "pin"],
  Goal: ["focusGoal", "Focus goal", "target"],
  Keys: ["keyHelp", "Shortcut guide", "keyboard"],
};
const toolsPaths = {
  calendar: "M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21M8 14H9M14 14H15M8 17H9",
  world: "M12 2A10 10 0 1 1 11.99 2M2 12H22M12 2Q3 12 12 22Q21 12 12 2",
  math: "M4 2H20V22H4ZM8 6H16M8 11H9M15 11H16M8 15H9M15 15H16M8 19H9M15 19H16",
  target: "M12 2A10 10 0 1 1 11.99 2M12 7A5 5 0 1 1 11.99 7M12 12H12.1",
  chart: "M4 20V14M9 20V8M14 20V12M19 20V4",
  flag: "M5 22V3M5 4Q9 1 13 4T21 4V14Q17 17 13 14T5 14",
};
const presets = {
  Balanced: ["Privacy", "Note", "Timer", "Reading", "Activity", "Closed"],
  Work: ["Tasks", "Month", "Timer", "World", "Note", "Math", "Units", "Goal"],
  Everyday: ["Tasks", "World", "Reading", "Week", "Counter", "Pins", "Privacy"],
  Quiet: ["Note", "Timer"],
};
const originalCards = {
  Privacy: "report",
  Note: "notes",
  Timer: "focusTimer",
  Reading: "reading",
  Closed: "closed",
  History: "recent",
  Activity: "tabStats",
};
const cardKeys = [...Object.keys(originalCards), ...Object.keys(extraCards)];
let havenData = "",
  artPending = false,
  havenWidth = 0,
  monthDelta = 0,
  mathText = "",
  unitText = "1",
  unitMode = "km → mi";
let ruleInfo = {},
  sourceStatus = "Starting filters",
  ruleResult = "",
  privacyFrame = 0;
function effectiveWall() {
  if (p.rotateArt === "Fixed") return p.wall;
  const names = Object.keys(staticArt),
    now = new Date();
  const seed =
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
  return names[
    (p.rotateArt === "Hourly" ? seed * 24 + now.getHours() : seed) %
      names.length
  ];
}
let hasLocal = false,
  localPending = false;
function paintWall() {
  const root = document.documentElement,
    key = effectiveWall();
  root.dataset.homeAlign = p.homeAlign;
  root.classList.toggle("quietHome", !p.homeLabels);
  for (const [k, v] of Object.entries({
    sectionGap: p.sectionGap + "px",
    homeTitleSize: p.homeTitleSize + "px",
    homeClockSize: p.homeClockSize + "px",
    homeSearchHeight: p.homeSearchHeight + "px",
    homeSearchWidth: p.homeSearchWidth + "%",
    widgetColumns: p.widgetColumns,
  }))
    root.style.setProperty("--" + k, v);
  root.dataset.art = key;
  let img = "";
  if (key === "Haven") {
    const target =
      innerWidth * (window.devicePixelRatio || 1) <= 1152 ? 1152 : 1672;
    if (!artPending && havenWidth < target) {
      artPending = true;
      send("art", target);
    }
    img = havenData ? 'url("' + havenData + '")' : staticArt.Haven;
  } else if (Object.hasOwn(staticArt, key)) img = staticArt[key];
  else if (key === "Local" && db.image) img = 'url("' + db.image + '")';
  else if (key === "Local" && hasLocal && !localPending) {
    localPending = true;
    send("localArt");
  } else if (!p.noRemoteArt && walls[key])
    img =
      'url("' +
      photoUrl(walls[key]) +
      '"),linear-gradient(125deg,#151516,#28282b)';
  const sky = $("#sky");
  if (sky.applied !== img) {
    sky.applied = img;
    sky.style.background = img;
    if (key !== "Cosmos") {
      sky.style.backgroundSize = img ? "cover" : "";
      sky.style.backgroundPosition = img ? "center" : "";
    }
  }
  document.body.classList.toggle("scenic", !!img);
}
const homeSections = {
  H: ["hero", "Heading & clock", "homeHeading"],
  S: ["search", "Search field", "homeSearch"],
  F: ["favorites", "Favorites", "favorites"],
  B: ["shelf", "Saved tab sets", "showSets"],
  W: ["cards", "Widgets", "homeWidgets"],
  T: ["freq", "Frequently Visited", "frequent"],
};
function sectionEditor() {
  return (
    '<div class="sectionEditor">' +
    [...p.homeOrder]
      .map((id, i) => {
        const [, label, key] = homeSections[id],
          name = esc(tr(label));
        return (
          '<div draggable="true" data-block="' +
          id +
          '"><input type="checkbox" data-pref="' +
          key +
          '" aria-label="' +
          name +
          '" ' +
          (p[key] ? "checked" : "") +
          "><span>" +
          name +
          '</span><button data-shift="-1" aria-label="Move ' +
          name +
          ' up" ' +
          (i === 0 ? "disabled" : "") +
          ">" +
          icon("back") +
          '</button><button data-shift="1" aria-label="Move ' +
          name +
          ' down" ' +
          (i === 5 ? "disabled" : "") +
          ">" +
          icon("forward") +
          "</button></div>"
        );
      })
      .join("") +
    "</div>"
  );
}
function moveBlock(row, to) {
  const order = [...p.homeOrder],
    id = row.dataset.block,
    from = order.indexOf(id);
  if (from < 0 || !order[to] || from === to) return;
  order.splice(from, 1);
  order.splice(to, 0, id);
  p.homeOrder = order.join("");
  save();
  panes.clear();
  const box = row.parentElement;
  box.innerHTML = sectionEditor().replace(
    /^<div class="sectionEditor">|<\/div>$/g,
    "",
  );
  if (!current.url) start();
}
let draggedSection;
document.addEventListener("dragstart", (e) => {
  draggedSection = e.target.closest("[data-block]");
  if (draggedSection) {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", draggedSection.dataset.block);
  }
});
document.addEventListener("dragover", (e) => {
  const target = e.target.closest("[data-block]");
  if (
    draggedSection &&
    target &&
    target.parentElement === draggedSection.parentElement
  ) {
    e.preventDefault();
    target.parentElement
      .querySelector(".dropHere")
      ?.classList.remove("dropHere");
    target.classList.add("dropHere");
  }
});
document.addEventListener("drop", (e) => {
  const target = e.target.closest("[data-block]");
  if (
    draggedSection &&
    target &&
    target.parentElement === draggedSection.parentElement
  ) {
    e.preventDefault();
    moveBlock(draggedSection, p.homeOrder.indexOf(target.dataset.block));
  }
});
document.addEventListener("dragend", () => {
  draggedSection = null;
  document
    .querySelector(".sectionEditor .dropHere")
    ?.classList.remove("dropHere");
});
// Only layout preferences may be stored in Home setups. Website data,
// security policy, filter sources, shortcuts and widget contents are shared.
function setupKeys() {
  return [
    ...new Set([
      ...groups[15].map((row) => row[0]),
      ...groups[18].map((row) => row[0]),
      ...Object.values(originalCards),
      "rotateArt",
      "skyStyle",
      "logoVisible",
      "dateVisible",
      "dateStyle",
      "searchShape",
      "showSets",
      "tileSize",
      "widgetPositions",
      "wall",
      "clock",
      "clockFormat",
      "homeSearch",
      "greeting",

      "favorites",
      "frequent",
      "hideEmpty",
      "maxLinks",
      "showLabels",
      "iconMode",
      "iconShape",
      "dim",
    ]),
  ].filter((k) => Object.hasOwn(defaults, k));
}
function setupEditor() {
  return (
    '<section class="setupEditor"><h3>Saved Home setups</h3><p>Save up to eight personal combinations of sections, wallpapers and widgets. Your notes, tasks and tabs stay shared. Switch with ' +
    (platform === "macos" ? "⌘ K" : "Ctrl + K") +
    " or choose a setup below.</p>" +
    db.setups
      .map(
        ({ name, values }, i) =>
          '<div class="setupLine"><button data-use-setup="' +
          i +
          '">' +
          icon("layout") +
          '<span class="clip">' +
          esc(name) +
          "</span><small>" +
          esc(values.wall) +
          '</small></button><button data-remove-setup="' +
          i +
          '" title="Remove setup" aria-label="Remove ' +
          esc(name) +
          '">' +
          icon("close") +
          "</button></div>",
      )
      .join("") +
    (db.setups.length < 8
      ? '<form id="setupForm"><input required maxlength="32" aria-label="Setup name" placeholder="Name this setup"><button>Save setup</button></form>'
      : "") +
    "</section>"
  );
}
function useSetup(i) {
  const item = db.setups[i];
  if (!item) return;
  try {
    const values = Object.fromEntries(
      setupKeys()
        .filter((k) => Object.hasOwn(item.values, k))
        .map((k) => [k, item.values[k]]),
    );
    const next = validPrefs({ ...p, ...values });
    p = db.prefs = next;

    theme();
    save();
    if (current.url) selectTab(add());
    else dismiss();
    notice("Home · " + item.name);
  } catch {
    notice("This setup could not be restored.");
  }
}

function presetPicker() {
  return (
    '<div class="presets">' +
    Object.keys(presets)
      .map((n) => '<button data-bundle="' + n + '">' + n + "</button>")
      .join("") +
    "</div>"
  );
}
function setBundle(name) {
  const keys = presets[name];
  if (!Array.isArray(keys)) return;
  for (const k of cardKeys)
    p[originalCards[k] || extraCards[k][0]] = keys.includes(k);
  p.widgetOrder = keys.join(",");
  p.cardOrder = keys[0];
  save();
  if (!current.url) start();
  if (popup) dismiss();
  else rows();
}
function cardSequence() {
  return [
    ...new Set([p.cardOrder, ...p.widgetOrder.split(","), ...cardKeys]),
  ].filter((x) => cardKeys.includes(x));
}
function placement(key) {
  return p.widgetPositions[cardKeys.indexOf(key)] || "A";
}
function positionPicker(key, compact = false) {
  const opts = Object.entries({ A: "Auto", L: "Left", C: "Center", R: "Right" })
    .map(
      ([v, label]) =>
        '<option value="' +
        v +
        '" ' +
        (placement(key) === v ? "selected" : "") +
        ">" +
        label +
        "</option>",
    )
    .join("");
  const control =
    '<select data-place-key="' +
    key +
    '" aria-label="Position of ' +
    key +
    '">' +
    opts +
    "</select>";
  return compact
    ? '<label class="placeControl" title="Move widget">' +
        icon("layout") +
        control +
        "</label>"
    : control;
}
function widgetEditor() {
  const names = {
    Privacy: "Privacy report",
    Note: "Quick note",
    Timer: "Focus timer",
    Reading: "Reading list",
    Closed: "Recently closed",
    History: "Recent visits",
    Activity: "Tab activity",
  };
  return (
    '<div class="widgetOrder">' +
    cardSequence()
      .map((k, i) => {
        const prop = originalCards[k] || extraCards[k][0];
        return (
          '<div><input type="checkbox" aria-label="Show ' +
          k +
          '" data-pref="' +
          prop +
          '" ' +
          (p[prop] ? "checked" : "") +
          "><span>" +
          (names[k] || extraCards[k][1]) +
          "</span>" +
          positionPicker(k) +
          '<button aria-label="Move ' +
          k +
          ' up" data-lift="' +
          k +
          '" ' +
          (!i ? "disabled" : "") +
          '>↑</button><button aria-label="Move ' +
          k +
          ' down" data-lower="' +
          k +
          '" ' +
          (i === cardKeys.length - 1 ? "disabled" : "") +
          ">↓</button></div>"
        );
      })
      .join("") +
    "</div>"
  );
}
function moveWidget(k, d) {
  const keys = cardSequence(),
    index = keys.indexOf(k),
    dest = index + d;
  if (index < 0 || !keys[dest]) return;
  keys.splice(index, 1);
  keys.splice(dest, 0, k);
  p.widgetOrder = keys.join(",");
  p.cardOrder = keys[0];
  save();
  rows();
  if (!current.url) start();
}
function localDate(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
function monthly() {
  const now = new Date(),
    date = new Date(now.getFullYear(), now.getMonth() + monthDelta, 1);
  const first = (date.getDay() + (p.monday ? 6 : 0)) % 7;
  const count = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    weekday.format(new Date(2024, 0, (p.monday ? 1 : 7) + i)),
  );
  return (
    '<div class="monthNav">' +
    btn("prevMonth", "Previous month", "back") +
    '<button data-act="thisMonth" title="Return to today">' +
    esc(
      date.toLocaleDateString(document.documentElement.lang, {
        month: "long",
        year: "numeric",
      }),
    ) +
    "</button>" +
    btn("nextMonth", "Next month", "forward") +
    '</div><div class="monthGrid">' +
    [...weekdays].map((s) => "<small>" + s + "</small>").join("") +
    "<span></span>".repeat(first) +
    Array.from(
      { length: count },
      (_, i) =>
        '<span class="' +
        (!monthDelta && now.getDate() === i + 1 ? "now" : "") +
        '">' +
        (i + 1) +
        "</span>",
    ).join("") +
    "</div>"
  );
}
const zoneClocks = new Map();
function zoneTimes() {
  return [p.zoneOne, p.zoneTwo, p.zoneThree]
    .map((name) => {
      const key = name + p.clockFormat;
      if (!zoneClocks.has(key) && zoneClocks.size >= 9) zoneClocks.clear();
      if (!zoneClocks.has(key))
        zoneClocks.set(
          key,
          new Intl.DateTimeFormat(document.documentElement.lang, {
            timeZone: zones[name],
            hour: "2-digit",
            minute: "2-digit",
            hour12: p.clockFormat === "12-hour",
          }),
        );
      const time = zoneClocks.get(key).format(new Date());
      return (
        '<div class="zone"><span>' +
        esc(name) +
        "</span><strong>" +
        esc(time) +
        "</strong></div>"
      );
    })
    .join("");
}
function tasksList() {
  const done = db.tasks.filter((t) => t.done).length;
  return (
    '<div class="taskList">' +
    db.tasks
      .map(
        (t, i) =>
          '<div><label><input type="checkbox" data-task="' +
          i +
          '" ' +
          (t.done ? "checked" : "") +
          "><span>" +
          esc(t.text) +
          '</span></label><button data-delete-task="' +
          i +
          '" aria-label="Delete task">×</button></div>',
      )
      .join("") +
    '</div><div class="taskStatus">' +
    done +
    " of " +
    db.tasks.length +
    " done " +
    (done ? action("clearDone", "Clear done") : "") +
    "</div>"
  );
}
function renderTasks() {
  save();
  if ($("#todos")) $("#todos").innerHTML = tasksList();
}
function counterValue() {
  if (!db.event?.date) return "<p>Choose an event date below.</p>";
  const days = Math.round(
    (Date.parse(db.event.date) - Date.parse(localDate())) / 86400000,
  );
  return (
    '<strong class="metric">' +
    (days === 0 ? "Today" : Math.abs(days)) +
    "</strong><p>" +
    (days === 0 ? "" : Math.abs(days) === 1 ? "day " : "days ") +
    (days > 0 ? "until " : days < 0 ? "since " : "") +
    esc(db.event.name) +
    "</p>"
  );
}
let weekday;
function weekChart() {
  const dates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i - 6);
    return d;
  });
  if (!p.weekReport) return "";
  const values = dates.map((d, i) =>
    i === 6 ? db.today : db.week[localDate(d)] || 0,
  );
  const max = Math.max(1, ...values);
  return (
    '<strong class="metric">' +
    values
      .reduce((a, b) => a + b, 0)
      .toLocaleString(document.documentElement.lang) +
    '</strong><p>Blocks over seven days</p><div class="weekBars">' +
    dates
      .map(
        (d, i) =>
          '<span title="' +
          localDate(d) +
          " · " +
          values[i] +
          '"><i style="height:' +
          Math.max(3, (values[i] * 46) / max) +
          'px"></i>' +
          esc(weekday.format(d)) +
          "</span>",
      )
      .join("") +
    "</div>"
  );
}
function recordDay() {
  // Store counts only. Layout changes keep the seven-day report intact.
  const date = localDate(),
    prune = !Object.hasOwn(db.week, date);
  db.week[date] = db.today;
  if (!prune) return;
  const start = Date.parse(date) - 6 * 86400000;
  for (const key of Object.keys(db.week))
    if (Date.parse(key) < start || key > date) delete db.week[key];
}
function focusProgress() {
  const n = db.focusDay === day() ? db.sessions : 0;
  return (
    '<strong class="metric">' +
    n +
    " / " +
    p.sessionsGoal +
    '</strong><p>Sessions completed today</p><progress value="' +
    Math.min(n, p.sessionsGoal) +
    '" max="' +
    p.sessionsGoal +
    '"></progress>'
  );
}
// Restricted expression grammar. No evaluator, dynamic code or network requests.
function calculate(raw) {
  try {
    const text = raw
      .trim()
      .replaceAll("×", "*")
      .replaceAll("÷", "/")
      .replaceAll("−", "-");
    if (!text || text.length > 96) return "";
    let i = 0;
    function space() {
      while (text[i] === " ") i++;
    }
    function atom() {
      space();
      const ch = text[i];
      if (ch === "+" || ch === "-") {
        i++;
        return atom() * (ch === "-" ? -1 : 1);
      }
      let n;
      if (ch === "(") {
        i++;
        n = sum();
        space();
        if (text[i++] !== ")") throw Error();
      } else {
        const m = text.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
        if (!m) throw Error();
        i += m[0].length;
        n = Number(m[0]);
      }
      if (text[i] === "%") {
        i++;
        n /= 100;
      }
      return n;
    }
    function product() {
      let x = atom();
      space();
      while (text[i] === "*" || text[i] === "/") {
        const op = text[i++],
          y = atom();
        x = op === "*" ? x * y : x / y;
        space();
      }
      return x;
    }
    function sum() {
      let x = product();
      space();
      while (text[i] === "+" || text[i] === "-") {
        const op = text[i++],
          y = product();
        x = op === "+" ? x + y : x - y;
        space();
      }
      return x;
    }
    const value = sum();
    return i === text.length && Number.isFinite(value)
      ? String(Number(value.toPrecision(12)))
      : "";
  } catch {
    return "";
  }
}
const conversions = {
  "km → mi": (v) => v / 1.609344,
  "mi → km": (v) => v * 1.609344,
  "m → ft": (v) => v / 0.3048,
  "ft → m": (v) => v * 0.3048,
  "cm → in": (v) => v / 2.54,
  "in → cm": (v) => v * 2.54,
  "kg → lb": (v) => v / 0.45359237,
  "lb → kg": (v) => v * 0.45359237,
  "°C → °F": (v) => v * 1.8 + 32,
  "°F → °C": (v) => (v - 32) / 1.8,
  "hours → minutes": (v) => v * 60,
  "minutes → hours": (v) => v / 60,
};
function unitResult() {
  const x = Number(unitText);
  const n = conversions[unitMode](x);
  return unitText.trim() && Number.isFinite(n)
    ? String(Number(n.toPrecision(9)))
    : "—";
}
function pinnedList() {
  return (
    tabs
      .filter((t) => t.pinned)
      .map(
        (t) =>
          '<button class="pinLink" data-tab="' +
          t.id +
          '">' +
          (t.url ? logo({ url: t.url }, true) : icon("home")) +
          '<span class="clip">' +
          esc(t.title || host(t.url) || "Start Page") +
          "</span></button>",
      )
      .join("") || "<p>Right-click an open tab to pin it.</p>"
  );
}
function extras(card, parts) {
  const builders = {
    Tasks: () =>
      '<form id="taskForm"><input maxlength="140" id="taskText" required placeholder="Add a task" aria-label="Task">' +
      btn("taskAdd", "Add task", "new") +
      '</form><div id="todos">' +
      tasksList() +
      "</div>",
    Month: () => '<div id="month">' + monthly() + "</div>",
    World: () => '<div id="zones">' + zoneTimes() + "</div>",
    Counter: () =>
      '<div id="eventLeft">' +
      counterValue() +
      '</div><form id="eventForm"><input maxlength="42" aria-label="Event name" required placeholder="Event name" value="' +
      esc(db.event?.name) +
      '"><input aria-label="Event date" type="date" min="1900-01-01" max="9999-12-31" required value="' +
      esc(db.event?.date) +
      '"><button>Set date</button></form>',
    Math: () =>
      '<input id="expr" maxlength="96" placeholder="(24 + 6) × 3" aria-label="Calculation" value="' +
      esc(mathText) +
      '"><output id="answer">' +
      esc(calculate(mathText) || "—") +
      "</output><p>Use +, −, ×, ÷, % and parentheses.</p>",
    Units: () =>
      '<select id="unitMode" aria-label="Conversion">' +
      Object.keys(conversions)
        .map(
          (name) =>
            "<option " +
            (unitMode === name ? "selected" : "") +
            ">" +
            name +
            "</option>",
        )
        .join("") +
      '</select><input id="quantity" type="number" step="any" aria-label="Quantity" value="' +
      esc(unitText) +
      '"><output id="converted">' +
      esc(unitResult()) +
      "</output>",
    Week: () => '<div id="week">' + weekChart() + "</div>",
    Pins: () => '<div id="pinnedLinks">' + pinnedList() + "</div>",
    Goal: () => '<div id="focusProgress">' + focusProgress() + "</div>",
    Keys: () =>
      ["new", "reopen", "overview", "commands", "sidebar", "settings"]
        .map(
          (k) =>
            '<div class="keyGuide">' +
            esc(
              {
                new: "New tab",
                reopen: "Reopen tab",
                overview: "Find tab",
                commands: "Commands",
                sidebar: "Library",
                settings: "Settings",
              }[k],
            ) +
            "<kbd>" +
            (platform === "macos" ? "⌘ " : "Ctrl + ") +
            esc(p.keys[k].toUpperCase()) +
            "</kbd></div>",
        )
        .join(""),
  };
  for (const [k, [prop, label, mark]] of Object.entries(extraCards))
    if (p[prop]) parts[k] = card(mark, label, builders[k]());
}
function homeBody(parts) {
  return [...p.homeOrder]
    .map((id) => {
      const [key, , flag] = homeSections[id];
      if (!p[flag] || !parts[key]) return "";
      return (
        '<div class="homeBlock ' +
        (id === "F" ? "favoriteSection" : "") +
        '" data-section="' +
        id +
        '">' +
        parts[key] +
        "</div>"
      );
    })
    .join("");
}
function updateWidgets(newDay) {
  if ($("#zones")) $("#zones").innerHTML = zoneTimes();
  if (!newDay) return;
  if ($("#month")) $("#month").innerHTML = monthly();
  if ($("#eventLeft")) $("#eventLeft").innerHTML = counterValue();
  if ($("#focusProgress")) $("#focusProgress").innerHTML = focusProgress();
  if ($("#week")) $("#week").innerHTML = weekChart();
}
document.addEventListener("submit", (e) => {
  if (e.target.id === "setupForm") {
    e.preventDefault();
    const name = e.target.elements[0].value.trim();
    if (!name || db.setups.length >= 8) return;
    if (db.setups.some((it) => it.name.toLowerCase() === name.toLowerCase()))
      return notice("Choose a different name.");
    db.setups.push({
      name,
      values: Object.fromEntries(setupKeys().map((k) => [k, p[k]])),
    });
    save();
    rows();
    notice("Home setup saved.");
  } else if (e.target.id === "taskForm") {
    e.preventDefault();
    const text = $("#taskText").value.trim();
    if (!text) return;
    if (db.tasks.length >= 100) return notice("Remove a task to add another.");
    db.tasks.push({ text, done: false });
    $("#taskText").value = "";
    renderTasks();
    $("#taskText").focus();
  } else if (e.target.id === "eventForm") {
    e.preventDefault();
    db.event = {
      name: e.target.elements[0].value.trim(),
      date: e.target.elements[1].value,
    };
    save();
    $("#eventLeft").innerHTML = counterValue();
  } else if (e.target.id === "probe") {
    e.preventDefault();
    const v = $("#probeUrl").value.trim();
    const url = safeUrl(/^https?:\/\//i.test(v) ? v : "https://" + v);
    if (!url) return notice("Enter a website or hostname.");
    send("inspect", url);
  }
});
document.addEventListener("input", (e) => {
  switch (e.target.id) {
    case "expr":
      mathText = e.target.value;
      $("#answer").textContent = calculate(mathText) || "—";
      break;
    case "unitMode":
      unitMode = e.target.value;
      $("#converted").textContent = unitResult();
      break;
    case "quantity":
      unitText = e.target.value;
      $("#converted").textContent = unitResult();
      break;
  }
});
document.addEventListener("change", (e) => {
  if (e.target.matches("[data-task]")) {
    db.tasks[Number(e.target.dataset.task)].done = e.target.checked;
    renderTasks();
  }
});

// Each operation is separately confirmed and changes only the named local data.
const removalLabels = {
  searches: "Previous searches",
  history: "Visit history and recently closed tabs",
  counters: "Block counts and recent blocked hosts",
  tasks: "Checklist",
  note: "Quick note",
  event: "Countdown event",
  progress: "Completed focus sessions",
};
function dataTools() {
  return (
    '<section class="dataTools"><h3>Clear selected data</h3><p>Choose an item and confirm to remove it from this device. Open tabs, favorite sites and sign-ins stay in place.</p>' +
    Object.entries(removalLabels)
      .map(
        ([key, label]) =>
          '<div class="row"><span>' +
          label +
          '</span><button data-erase="' +
          key +
          '" aria-label="Clear ' +
          label +
          '">Clear…</button></div>',
      )
      .join("") +
    "</section>"
  );
}
function clearItem(button) {
  const key = button.dataset.erase;
  if (!Object.hasOwn(removalLabels, key)) return;
  if (button.dataset.confirm !== "yes") {
    for (const old of document.querySelectorAll("[data-erase][data-confirm]")) {
      delete old.dataset.confirm;
      old.textContent = "Clear…";
    }
    button.dataset.confirm = "yes";
    button.textContent = "Confirm removal";
    return;
  }
  switch (key) {
    case "searches":
      db.searches = [];
      break;
    case "history":
      db.searches = [];
      resetReport();
      db.history = [];
      recentlyClosed = [];
      libraryQuery = "";
      if (side) library();
      break;
    case "counters":
      resetReport();
      db.total = db.today = 0;
      db.week = {};
      ruleResult = "";
      for (const t of tabs) {
        t.count = 0;
        delete t.hits;
      }
      blockedFrame();
      break;
    case "tasks":
      db.tasks = [];
      if ($("#taskText")) $("#taskText").value = "";
      break;
    case "note":
      db.note = "";
      if ($("#note")) $("#note").value = "";
      break;
    case "event":
      delete db.event;
      for (const input of document.querySelectorAll("#eventForm input"))
        input.value = "";
      break;
    case "progress":
      db.sessions = 0;
      db.focusDay = "";
      break;
  }
  save();
  if (!current.url) start();
  rows();
  notice("Cleared · " + removalLabels[key]);
}
function homeClick(hit) {
  let t;
  if ((t = hit("[data-erase]"))) clearItem(t);
  else if ((t = hit("[data-use-setup]"))) useSetup(Number(t.dataset.useSetup));
  else if ((t = hit("[data-remove-setup]"))) {
    if (t.dataset.confirm !== "yes") {
      t.dataset.confirm = "yes";
      t.textContent = "Remove?";
      return true;
    }
    db.setups.splice(Number(t.dataset.removeSetup), 1);
    save();
    rows();
  } else if ((t = hit("[data-shift]"))) {
    const row = t.closest("[data-block]"),
      dir = Number(t.dataset.shift),
      parent = row.parentElement,
      id = row.dataset.block;
    moveBlock(row, p.homeOrder.indexOf(id) + dir);
    const buttons = parent.querySelector('[data-block="' + id + '"]');
    (
      buttons.querySelector('[data-shift="' + dir + '"]:enabled') ||
      buttons.querySelector("button:enabled")
    )?.focus();
  } else if ((t = hit("[data-bundle]"))) setBundle(t.dataset.bundle);
  else if ((t = hit("[data-delete-task]"))) {
    db.tasks.splice(+t.dataset.deleteTask, 1);
    renderTasks();
  } else if ((t = hit("[data-lift]"))) moveWidget(t.dataset.lift, -1);
  else if ((t = hit("[data-lower]"))) moveWidget(t.dataset.lower, 1);
  else return false;
  return true;
}
function filterInfo() {
  const r = ruleInfo;
  return (
    '<div class="filterNumbers">' +
    [
      ["hosts", "Hosts"],
      ["paths", "Paths"],
      ["selectors", "Selectors"],
      ["exceptions", "Exceptions"],
      ["ignored", "Skipped"],
    ]
      .map(
        ([key, title]) =>
          "<div><strong>" +
          esc(r[key] ?? "—") +
          "</strong><small>" +
          title +
          "</small></div>",
      )
      .join("") +
    '</div><p id="filterState">' +
    esc(sourceStatus) +
    "</p>"
  );
}
function filterTools() {
  return (
    '<div class="filterTools"><section id="filterInfo">' +
    filterInfo() +
    "</section>" +
    action("refreshLists", "Update sources", "reload") +
    '<h3>Test a destination locally</h3><p>Checks the entered URL as a navigation. No request is made. Page-specific behavior can differ.</p><form id="probe"><input id="probeUrl" aria-label="Test address" required maxlength="2000" placeholder="ads.example.com">' +
    action("inspect", "Check", "search") +
    '</form><p id="probeResult" aria-live="polite">' +
    esc(ruleResult) +
    "</p></div>"
  );
}
function shieldSummary() {
  const paused = domains(p.allow).includes(here()),
    off = !p.block || paused;
  const state = !p.block
    ? "Blocking is off"
    : paused
      ? "Paused for this site"
      : p.strict
        ? "Strict blocking"
        : "Standard blocking";
  return (
    '<section id="shieldState" class="' +
    (off ? "paused" : "") +
    '"><strong>' +
    icon("shield") +
    state +
    "</strong><small>" +
    (ruleInfo.hosts
      ? Number(ruleInfo.hosts).toLocaleString(document.documentElement.lang) +
        " host rules · "
      : "") +
    (p.cosmetic ? "Ad hiding on" : "Ad hiding off") +
    "</small>" +
    (platform === "macos"
      ? "<small>WebKit does not report every blocked request.</small>"
      : "") +
    (off || !p.cosmetic
      ? action(
          "repairBlock",
          off ? "Enable blocking" : "Enable ad hiding",
          "shield",
        )
      : "") +
    "</section>"
  );
}
function blockedHosts() {
  return (
    '<div class="hostLog">' +
    (current.hits || [])
      .map(
        ([host, count]) =>
          '<div><span class="clip">' +
          esc(host) +
          "</span><b>" +
          count +
          "</b></div>",
      )
      .join("") +
    "</div>"
  );
}
function onShieldMessage(kind, id, value) {
  if (kind === "art") {
    artPending = false;
    havenWidth = Number(value) || 1672;
    havenData = id;
    paintWall();
  } else if (kind === "inspection") {
    ruleResult = value + " · " + id;
    if ($("#probeResult")) $("#probeResult").textContent = ruleResult;
  } else if (kind === "rules" || kind === "listStatus") {
    if (kind === "rules") ruleInfo = id;
    else sourceStatus = id;
    if ($("#filterInfo")) $("#filterInfo").innerHTML = filterInfo();
  } else return false;
  return true;
}
function blockedFrame() {
  if (privacyFrame) return;
  privacyFrame = requestAnimationFrame(() => {
    privacyFrame = 0;
    for (const [key, n] of Object.entries({
      today: db.today,
      total: db.total,
      count: current.count,
    }))
      document
        .querySelectorAll("[data-" + key + "]")
        .forEach((el) => (el.textContent = n));
    updateShield();
    updateReport();
    if ($("#hostLog")) $("#hostLog").innerHTML = blockedHosts();
    if ($("#week")) $("#week").innerHTML = weekChart();
  });
}
function localName(h) {
  h = h.toLowerCase().replace(/\.$/, "");
  if (h.startsWith("[")) return /^\[(::|f[cd]|fe[89ab]|ff)/i.test(h);
  return (
    !h.includes(".") ||
    /\.(local|localhost|internal|lan|home)$/.test(h) ||
    /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(
      h,
    )
  );
}

// Live downloads are deliberately session-only. No URLs or local paths are retained.
const transfers = new Map();
function fileSize(bytes) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (bytes >= 1000 && i < units.length - 1) {
    bytes /= 1000;
    i++;
  }
  return (
    Number(bytes.toFixed(i === 0 ? 0 : bytes >= 100 ? 1 : 2)) + " " + units[i]
  );
}
function remaining(seconds) {
  const t = Math.max(1, Math.ceil(seconds));
  if (t < 60) return t + " s left";
  if (t < 3600) return Math.floor(t / 60) + " min " + (t % 60) + " s left";
  return Math.floor(t / 3600) + " h " + (Math.floor(t / 60) % 60) + " min left";
}
function updateTransfers(batch, now = performance.now()) {
  for (const [id, name, status, received, total] of batch) {
    const prev = transfers.get(id);
    let rate = 0;
    if (prev && now > prev.time && received >= prev.received) {
      const instant = ((received - prev.received) * 1000) / (now - prev.time);
      rate = instant && prev.rate ? 0.65 * prev.rate + 0.35 * instant : instant;
    }
    transfers.set(id, {
      id,
      name: name || prev?.name || "Download",
      status,
      received,
      total,
      rate,
      time: now,
    });
  }
  const history = [...transfers.values()]
    .filter((x) => x.status !== "Downloading")
    .sort((a, b) => b.time - a.time);
  for (const old of history.slice(20)) transfers.delete(old.id);
  renderTransfers();
}
function renderTransfers() {
  const all = [...transfers.values()].reverse();
  const active = all.filter((x) => x.status === "Downloading");
  const button = $("#bar [data-act=transfers]");
  const known = active.length && active.every((x) => x.total > 0);
  const percent = known
    ? Math.min(
        99,
        Math.floor(
          (100 * active.reduce((a, x) => a + x.received, 0)) /
            active.reduce((a, x) => a + x.total, 0),
        ),
      )
    : 0;
  button.classList.toggle("running", !!active.length);
  let meter = button.querySelector(".transferMeter");
  if (active.length) {
    if (!meter) {
      meter = document.createElement("span");
      meter.className = "transferMeter";
      meter.setAttribute("aria-hidden", "true");
      meter.append(document.createElement("i"));
      button.append(meter);
    }
    meter.classList.toggle("unknown", !known);
    meter.style.setProperty(
      "--done",
      known ? Math.max(4, percent) + "%" : "44%",
    );
  } else meter?.remove();
  button.title = active.length
    ? active.length + " downloading" + (known ? " · " + percent + "%" : "")
    : "Downloads";
  button.setAttribute("aria-label", button.title);
  if (popup !== "transfers") return;
  const list = $("#transferList");
  if (!list) return;
  $("#transferEmpty").hidden = !!all.length;
  $("#clearTransfers").disabled = active.length === all.length;
  for (const node of [...list.children])
    if (!transfers.has(+node.dataset.job)) node.remove();
  let prev = null;
  for (const item of [
    ...active,
    ...all
      .filter((x) => x.status !== "Downloading")
      .sort((a, b) => b.time - a.time),
  ]) {
    const { id, name, status, total, received, rate } = item;
    const live = status === "Downloading";
    let row = list.querySelector('[data-job="' + id + '"]');
    if (!row) {
      row = document.createElement("section");
      row.dataset.job = id;
      row.innerHTML =
        '<div><strong class="clip" dir="auto"></strong><button title="Cancel download" aria-label="Cancel download">' +
        icon("close") +
        '</button></div><progress max="100" aria-label="Download progress"></progress><p></p><small></small>';
      const label = row.querySelector("strong");
      label.textContent = label.title = name.replace(
        /[\u202a-\u202e\u2066-\u2069]/g,
        "",
      );
      row.querySelector("button").onclick = () => send("cancelTransfer", id);
    }
    if (row.previousElementSibling !== prev || !row.isConnected)
      list.insertBefore(
        row,
        prev ? prev.nextElementSibling : list.firstElementChild,
      );
    prev = row;
    row.querySelector("button").hidden = !live;
    if (status === "Complete" && !row.querySelector(".fileActions")) {
      const actions = document.createElement("div");
      actions.className = "fileActions";
      const safe =
        /\.(pdf|txt|md|png|jpe?g|gif|webp|bmp|avif|heic|mp3|mp4|wav|m4a|flac|mkv|mov|webm|ogg|zip|7z|rar|docx|pptx|xlsx|odt|ods|odp|epub|rtf)$/i.test(
          name,
        );
      for (const [command, label] of [
        ["openFile", "Open"],
        ["showFolder", "Open folder"],
      ]) {
        if (!safe && command === "openFile") continue;
        const b = document.createElement("button");
        b.textContent = label;
        b.onclick = () => send(command, id);
        actions.append(b);
      }
      row.append(actions);
    }
    const bar = row.querySelector("progress");
    bar.hidden = !live;
    const pct =
      total > 0 ? Math.min(99, Math.floor((received * 100) / total)) : null;
    if (pct === null) bar.removeAttribute("value");
    else bar.value = pct;
    const size = received < 0 ? "" : fileSize(received);
    row.querySelector("p").textContent = live
      ? size +
        (total > 0
          ? " of " + fileSize(total) + " · " + pct + "%"
          : " · Size unknown")
      : status + (size ? " · " + size : "");
    row.querySelector("small").textContent = live
      ? rate
        ? fileSize(rate) +
          "/s · " +
          (total > 0
            ? received >= total
              ? "Finishing…"
              : remaining((total - received) / rate)
            : "Time unknown")
        : "Calculating speed…"
      : "";
  }
  if (!document.body.hasAttribute("data-clip-flyouts"))
    floating.position($("#pop"));
}
function transferPanel() {
  return (
    '<div class="transferHead"><h3>Downloads</h3><button data-act="dismiss" aria-label="Close downloads" title="Close downloads">×</button><button id="clearTransfers" data-act="clearTransfers" title="Remove finished entries from this list">Clear list</button></div><p id="transferEmpty">' +
    icon("transfers") +
    (platform === "windows"
      ? "No downloads this session."
      : "Download results will appear here. Live progress requires WebView2.") +
    '</p><div id="transferList"></div>' +
    action("settings", "Download folder settings", "settings")
  );
}

// Upgrade only when the screen outgrows the cached medium wallpaper.
let wallResize;
window.addEventListener(
  "resize",
  () => {
    if (havenWidth !== 1152 || document.documentElement.dataset.art !== "Haven")
      return;
    clearTimeout(wallResize);
    wallResize = setTimeout(() => {
      if (p) paintWall();
    }, 150);
  },
  { passive: true },
);

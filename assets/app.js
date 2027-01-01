/*
 * AZC werkwijzer: all logic runs in the visitor's browser.
 * Nothing is stored or sent anywhere. Answers live only in the page address (after the #),
 * so the browser's back button works and a volunteer can print the result.
 */
(function () {
  "use strict";

  var LANGS = ["en", "nl", "ar", "ti", "so"];
  var RTL = { ar: true };
  var DATA = {};
  var lang = "en";
  var answers = {};
  var usedFallback = false;

  // ---------- small helpers ----------
  function $(id) { return document.getElementById(id); }

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "text") el.textContent = v;
        else if (k === "on") Object.keys(v).forEach(function (ev) { el.addEventListener(ev, v[ev]); });
        else el.setAttribute(k, v === true ? "" : v);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return el;
  }

  // Pick the text in the chosen language, or fall back to English.
  function pick(block) {
    if (block === null || block === undefined) return { text: "", lang: "en" };
    if (typeof block === "string") return { text: block, lang: "en" };
    if (block[lang] && String(block[lang]).trim()) return { text: String(block[lang]), lang: lang };
    if (lang !== "en" && block.en) usedFallback = true;
    return { text: String(block.en || ""), lang: "en" };
  }

  // Create an element holding a translated text, with the right lang/dir for that text.
  function tx(tag, block, attrs) {
    var p = pick(block);
    var a = Object.assign({}, attrs || {}, { text: p.text });
    if (p.lang !== lang) { a.lang = p.lang; a.dir = RTL[p.lang] ? "rtl" : "ltr"; }
    return h(tag, a);
  }

  function ui(key, vars) {
    var block = DATA.ui[key] || { en: key };
    var p = pick(block);
    var t = p.text;
    Object.keys(vars || {}).forEach(function (k) { t = t.split("{" + k + "}").join(vars[k]); });
    return { text: t, lang: p.lang };
  }
  function uiEl(tag, key, attrs, vars) {
    var p = ui(key, vars);
    var a = Object.assign({}, attrs || {}, { text: p.text });
    if (p.lang !== lang) { a.lang = p.lang; a.dir = RTL[p.lang] ? "rtl" : "ltr"; }
    return h(tag, a);
  }

  function toDate(d) {
    if (!d) return null;
    if (d instanceof Date) return d;
    var parts = String(d).split("-");
    return new Date(Date.UTC(+parts[0], +parts[1] - 1, +parts[2]));
  }
  function fmtDate(d) {
    var date = toDate(d);
    if (!date || isNaN(date)) return String(d || "");
    try { return new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date); }
    catch (e) { return date.toISOString().slice(0, 10); }
  }
  function fmtEur(n) {
    try { return new Intl.NumberFormat(lang, { style: "currency", currency: "EUR" }).format(n); }
    catch (e) { return "EUR " + n; }
  }
  function host(url) {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return url; }
  }
  function isUrl(s) { return /^https?:\/\//.test(String(s || "")); }
  function extLink(url, label) {
    return h("a", { href: url, target: "_blank", rel: "noopener noreferrer", text: label || host(url) });
  }

  // ---------- state in the address bar ----------
  function readHash() {
    var q = new URLSearchParams(location.hash.replace(/^#/, ""));
    var l = q.get("lang");
    lang = LANGS.indexOf(l) >= 0 ? l : lang;
    answers = {};
    q.forEach(function (v, k) { if (k !== "lang") answers[k] = v; });
  }
  function writeHash(a, l) {
    var q = new URLSearchParams();
    q.set("lang", l || lang);
    Object.keys(a).forEach(function (k) { if (a[k]) q.set(k, a[k]); });
    location.hash = q.toString();
  }
  function answer(key, value) {
    var a = Object.assign({}, answers);
    a[key] = value;
    a.go = "1";
    writeHash(a);
  }

  // ---------- data loading ----------
  function loadYaml(path) {
    return fetch(path, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(path + " " + r.status);
      return r.text();
    }).then(function (t) { return window.jsyaml.load(t); });
  }
  function byId(list) {
    var m = {};
    (list || []).forEach(function (x) { m[x.id] = x; });
    return m;
  }
  function load() {
    return Promise.all([
      loadYaml("data/ui.yaml"), loadYaml("data/stages.yaml"), loadYaml("data/routes.yaml"),
      loadYaml("data/contacts.yaml"), loadYaml("data/interim.yaml"), loadYaml("data/professions/index.yaml"),
      loadYaml("data/notes.yaml")
    ]).then(function (r) {
      DATA.notes = r[6] || [];
      DATA.ui = r[0];
      DATA.stages = byId(r[1]);
      DATA.routes = byId(r[2]);
      DATA.contacts = byId(r[3]);
      DATA.interim = r[4];
      DATA.interimById = byId(r[4]);
      DATA.profOrder = r[5];
      return Promise.all(r[5].map(function (id) { return loadYaml("data/professions/" + id + ".yaml"); }));
    }).then(function (profs) {
      DATA.profs = byId(profs);
    });
  }

  // ---------- the questions ----------
  function profession() { return answers.p && answers.p !== "other" ? DATA.profs[answers.p] : null; }

  function nextQuestion() {
    var a = answers, prof = profession();
    if (!a.sit) return "situation";
    if (a.sit === "procedure" && !a.months) return "months";
    if (a.sit === "procedure" && !a.nw) return "no_work_group";
    if (!a.p) return "profession";
    if (!a.dip && !(prof && prof.ask_diploma === false)) return "diploma";
    if (!prof && a.dip !== "lost") {
      if (!a.reg) return "regulated";
      if (a.dip === "yes" && a.reg !== "yes" && !a.voc) return "vocational";
    }
    return null;
  }

  function stageId() {
    var a = answers;
    if (a.sit === "permit") return "statushouder";
    if (a.sit !== "procedure") return "unknown";
    if (a.nw === "yes") return "procedure_no_work";
    if (a.months === "under") return "procedure_under_6m";
    if (a.months === "plus") return "procedure_6m_plus";
    return "unknown";
  }

  function routeId() {
    var a = answers, prof = profession();
    if (prof && prof.route === "self_employed") return "self_employed";
    if (a.dip === "lost") return "no_diploma";
    if (prof) return prof.route;
    if (a.reg === "yes") return "regulated";
    if (a.voc === "yes") return "vocational";
    return "unregulated";
  }

  function questionCount() {
    return ["sit", "months", "nw", "p", "dip", "reg", "voc"].filter(function (k) { return answers[k]; }).length + 1;
  }

  function choice(labelKey, key, value) {
    return uiEl("button", labelKey, { "class": "btn", type: "button", on: { click: function () { answer(key, value); } } });
  }

  function questionScreen(main, q) {
    main.appendChild(uiEl("p", "step_of", { "class": "progress" }, { n: questionCount() }));
    var yesNo = function (key) { return [choice("yes", key, "yes"), choice("no", key, "no")]; };
    var items = [];
    if (q === "situation") {
      items = [uiEl("h1", "q_situation"), choice("a_procedure", "sit", "procedure"), choice("a_permit", "sit", "permit"), choice("a_other", "sit", "other")];
    } else if (q === "months") {
      items = [uiEl("h1", "q_months"), choice("a_under_6m", "months", "under"), choice("a_6m_plus", "months", "plus"), choice("dont_know", "months", "unknown")];
    } else if (q === "no_work_group") {
      items = [uiEl("h1", "q_no_work_group"), uiEl("p", "q_no_work_group_help", { "class": "muted" })]
        .concat(yesNo("nw"), [choice("dont_know", "nw", "unknown")]);
    } else if (q === "diploma") {
      items = [uiEl("h1", "q_diploma"), choice("yes", "dip", "yes"), choice("a_diploma_lost", "dip", "lost"), choice("a_diploma_never", "dip", "never")];
    } else if (q === "regulated") {
      var help = uiEl("p", "q_regulated_help", { "class": "muted" });
      var links = h("p", { "class": "muted" }, [
        extLink("https://wetten.overheid.nl/BWBR0023396", ui("link_nl_list").text), " · ",
        extLink("https://ec.europa.eu/growth/tools-databases/regprof/index.cfm?action=homepage", ui("link_eu_db").text)
      ]);
      items = [uiEl("h1", "q_regulated"), help, links].concat(yesNo("reg"), [choice("dont_know", "reg", "unknown")]);
    } else if (q === "vocational") {
      items = [uiEl("h1", "q_vocational")].concat(yesNo("voc"));
    } else if (q === "profession") {
      return professionScreen(main);
    }
    items.forEach(function (x) { main.appendChild(x); });
    main.appendChild(backButton());
  }

  function searchText(p) {
    var parts = [];
    LANGS.forEach(function (l) { if (p.name && p.name[l]) parts.push(p.name[l]); });
    (p.also_known_as || []).forEach(function (x) { parts.push(x); });
    return parts.join(" ").toLowerCase();
  }

  function professionScreen(main) {
    main.appendChild(uiEl("h1", "q_profession"));
    var list = h("div");
    var input = h("input", { "class": "search", type: "search", placeholder: ui("search_placeholder").text, "aria-label": ui("q_profession").text, autocomplete: "off" });
    var buttons = DATA.profOrder.map(function (id) {
      var p = DATA.profs[id];
      var b = tx("button", p.name, { "class": "btn", type: "button", on: { click: function () { answer("p", id); } } });
      b.dataset.search = searchText(p);
      return b;
    });
    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase();
      buttons.forEach(function (b) { b.hidden = q && b.dataset.search.indexOf(q) < 0; });
    });
    buttons.forEach(function (b) { list.appendChild(b); });
    main.appendChild(input);
    main.appendChild(list);
    main.appendChild(uiEl("button", "a_not_listed", { "class": "btn primary", type: "button", on: { click: function () { answer("p", "other"); } } }));
    main.appendChild(backButton());
  }

  function backButton() {
    return uiEl("button", "back", { "class": "btn link", type: "button", on: { click: function () { history.back(); } } });
  }

  // ---------- home ----------
  function homeScreen(main) {
    var alt = ui("header_image_alt");
    var img = h("img", { "class": "hero", src: "assets/img/header.jpg", width: "1000", height: "360",
      srcset: "assets/img/header-600.jpg 600w, assets/img/header.jpg 1000w", sizes: "(max-width: 42rem) 100vw, 42rem",
      alt: alt.text });
    if (alt.lang !== lang) img.lang = alt.lang;
    main.appendChild(img);
    main.appendChild(uiEl("h1", "site_title"));
    main.appendChild(uiEl("p", "about"));
    main.appendChild(uiEl("p", "privacy_short", { "class": "notice" }));
    if (DATA.ui.site_last_checked) {
      main.appendChild(uiEl("p", "last_checked_note", { "class": "notice" }, { date: fmtDate(String(DATA.ui.site_last_checked)) }));
    }
    main.appendChild(uiEl("h2", "choose_language"));
    var names = { en: "English", nl: "Nederlands", ar: "العربية", ti: "ትግርኛ", so: "Soomaali" };
    main.appendChild(h("div", { "class": "lang-buttons" }, LANGS.map(function (l) {
      return h("button", { "class": "btn", type: "button", lang: l, "aria-pressed": l === lang ? "true" : "false", text: names[l],
        on: { click: function () { writeHash({}, l); } } });
    })));
    main.appendChild(uiEl("button", "start", { "class": "btn primary", type: "button", on: { click: function () { writeHash({ go: "1" }); } } }));
  }

  // ---------- result ----------
  function stageApplies(stages, sid) {
    if (!stages || !stages.length || stages.indexOf("all") >= 0) return true;
    return sid === "unknown" || stages.indexOf(sid) >= 0;
  }

  function factMeta(f) {
    var bits = [];
    if (isUrl(f.source)) bits.push(ui("source").text + ": ", extLink(f.source));
    else if (f.source) bits.push(ui("source").text + ": " + f.source);
    if (f.last_checked) bits.push((bits.length ? " · " : "") + ui("checked").text + " " + fmtDate(f.last_checked));
    var out = [];
    if (bits.length) out.push(h("div", { "class": "meta" }, bits));
    if (f.verified === false) {
      out.push(h("div", { "class": "warn" }, [
        uiEl("p", "not_confirmed"),
        f.verify_note ? h("p", { "class": "note", lang: "en", dir: "ltr", text: f.verify_note }) : null
      ]));
    }
    return out;
  }

  function stageTags(stages) {
    if (!stages || stages.indexOf("all") >= 0) return null;
    return h("div", {}, stages.map(function (s) {
      var st = DATA.stages[s];
      return st ? tx("span", st.label, { "class": "tag" }) : null;
    }));
  }

  function linksBlock(s) {
    var links = (s.links || (s.link ? [s.link] : []));
    if (!links.length) return null;
    return h("div", { "class": "more" }, links.map(function (u) { return h("span", {}, [extLink(u, ui("more_info").text + " (" + host(u) + ")"), " "]); }));
  }

  function stepCard(s, showTags) {
    var kids = [tx("p", s.text)];
    if (showTags) kids.push(stageTags(s.stages));
    if (s.cost) {
      var amount = s.cost.amount_eur === 0 ? ui("free").text : fmtEur(s.cost.amount_eur);
      var c = h("div", { "class": "cost" }, [h("strong", { text: ui("cost").text + ": " }), amount]);
      if (s.cost.note) { c.appendChild(document.createTextNode(" · ")); c.appendChild(tx("span", s.cost.note)); }
      kids.push(c);
    }
    kids.push(linksBlock(s));
    if (s.contact && DATA.contacts[s.contact]) kids.push(h("div", { "class": "meta" }, ["→ " + DATA.contacts[s.contact].name]));
    return h("li", { "class": "card" }, kids.concat(factMeta(s)));
  }

  function rightValue(v) {
    var map = { "true": ["allowed", "yes"], "false": ["not_allowed", "no"], with_twv: ["with_twv", ""], with_declaration: ["with_declaration", ""], unknown: ["unknown", ""] };
    var m = map[String(v)] || map.unknown;
    return uiEl("dd", m[0], { "class": m[1] });
  }

  function contactCard(c) {
    var kids = [h("h3", { text: c.name })];
    if (c.note) kids.push(tx("p", c.note));
    if (c.website) kids.push(h("div", {}, [ui("website").text + ": ", extLink(c.website)]));
    if (c.phone) kids.push(h("div", {}, [ui("phone").text + ": ", h("a", { href: "tel:" + c.phone.replace(/[^+\d]/g, ""), text: c.phone, dir: "ltr" })]));
    if (c.email) kids.push(h("div", {}, [ui("email").text + ": ", h("a", { href: "mailto:" + c.email, text: c.email, dir: "ltr" })]));
    if (c.hours) kids.push(tx("div", c.hours, { "class": "muted" }));
    return h("div", { "class": "card contact" }, kids.concat(factMeta(c)));
  }

  function interimAllowed(item, stage, sid) {
    if (item.stages && !stageApplies(item.stages, sid)) return false;
    if (item.kind === "volunteer") return stage.volunteering !== false;
    if (item.kind === "paid") return stage.paid_work !== false;
    return true;
  }

  function resultScreen(main) {
    var sid = stageId(), stage = DATA.stages[sid], rid = routeId(), route = DATA.routes[rid], prof = profession();
    var showTags = sid === "unknown";
    var contactIds = [];
    function addContact(id) { if (id && DATA.contacts[id] && contactIds.indexOf(id) < 0) contactIds.push(id); }

    main.appendChild(uiEl("h1", "result_title"));
    main.appendChild(uiEl("p", "go_together", { "class": "notice" }));
    if (rid === "self_employed") main.appendChild(uiEl("p", "employment_first", { "class": "notice" }));

    // Situation
    main.appendChild(uiEl("h2", "your_situation"));
    var sit = h("div", { "class": "card" }, [
      tx("h3", stage.label), tx("p", stage.note),
      h("dl", { "class": "rights" }, [
        uiEl("dt", "paid_work"), rightValue(stage.paid_work),
        uiEl("dt", "volunteering"), rightValue(stage.volunteering),
        uiEl("dt", "self_employed"), rightValue(stage.self_employed)
      ])
    ].concat(factMeta(stage)));
    if (answers.nw === "unknown") sit.appendChild(h("div", { "class": "warn" }, [uiEl("p", "warning_no_work_group")]));
    main.appendChild(sit);

    // Good to know (BSN, exceptions to the work rules)
    ["bsn", "work_rules"].forEach(function (sec) {
      var notes = DATA.notes.filter(function (n) { return n.section === sec && stageApplies(n.stages, sid); });
      if (!notes.length) return;
      main.appendChild(uiEl("h2", "notes_" + sec));
      notes.forEach(function (n) {
        addContact(n.contact);
        main.appendChild(h("div", { "class": "card" }, [tx("p", n.text), showTags ? stageTags(n.stages) : null, linksBlock(n)].concat(factMeta(n))));
      });
    });

    // Route and profession
    if (!(prof && prof.hide_route)) {
      main.appendChild(uiEl("h2", "your_route"));
      main.appendChild(h("div", { "class": "card" }, [tx("h3", route.name), tx("p", route.summary)]));
    }
    if (prof) {
      main.appendChild(uiEl("h2", "your_profession"));
      var pk = [tx("h3", prof.name), tx("p", prof.summary)];
      (prof.notes || []).forEach(function (n) { pk.push(tx("p", n)); });
      var lg = prof.language || {};
      pk.push(h("p", {}, [h("strong", { text: ui("dutch_level").text + ": " }), lg.dutch_legal_minimum ? h("span", { dir: "ltr", text: String(lg.dutch_legal_minimum) }) : ui("no_legal_level").text]));
      if (lg.dutch_in_practice && pick(lg.dutch_in_practice).text) pk.push(tx("p", lg.dutch_in_practice));
      if (lg.english_ok) pk.push(uiEl("p", "english_ok"));
      pk = pk.concat(factMeta({ source: prof.regulation_source }));
      if (lg.verified === false || prof.regulation_note) {
        pk.push(h("div", { "class": "warn" }, [uiEl("p", "not_confirmed"),
          prof.regulation_note ? h("p", { "class": "note", lang: "en", dir: "ltr", text: prof.regulation_note }) : null]));
      }
      main.appendChild(h("div", { "class": "card" }, pk));
      addContact(prof.regulated_by);
    }

    // Steps
    // A profession step with "routes" only shows on those routes; with "diploma" only after
    // those diploma answers (yes, lost, never); with "first: true" it comes before the route's steps.
    var profSteps = (prof ? prof.steps || [] : []).filter(function (s) {
      return (!s.routes || s.routes.indexOf(rid) >= 0) && (!s.diploma || s.diploma.indexOf(answers.dip) >= 0);
    }).sort(byOrder);
    var isFirst = function (s) { return s.first === true; };
    var steps = profSteps.filter(isFirst).concat((route.steps || []).slice().sort(byOrder), profSteps.filter(function (s) { return !isFirst(s); }));
    // A known profession has already been looked up, so skip the "is it regulated?" check.
    if (prof) {
      var skip = ["check-regulated"].concat(prof.skip_route_steps || [], answers.dip === "never" ? prof.skip_route_steps_no_diploma || [] : []);
      steps = steps.filter(function (s) { return skip.indexOf(s.id) === -1; });
    }
    var now = steps.filter(function (s) { return stageApplies(s.stages, sid); });
    var later = steps.filter(function (s) { return !stageApplies(s.stages, sid); });
    steps.forEach(function (s) { addContact(s.contact); });
    main.appendChild(uiEl("h2", "steps_now"));
    main.appendChild(h("ol", { "class": "steps" }, now.map(function (s) { return stepCard(s, showTags); })));
    if (later.length) {
      var det = h("details", { "class": "later" }, [uiEl("summary", "steps_later"), uiEl("p", "steps_later_help", { "class": "muted" }),
        h("ol", { "class": "steps" }, later.map(function (s) { return stepCard(s, true); }))]);
      main.appendChild(det);
    }

    // Alternatives
    var alts = prof ? (prof.alternatives || []) : [];
    if (alts.length) {
      main.appendChild(uiEl("h2", "alternatives"));
      alts.forEach(function (id) {
        if (DATA.profs[id]) {
          var a2 = Object.assign({}, answers, { p: id });
          main.appendChild(h("div", { "class": "card" }, [tx("button", DATA.profs[id].name, { "class": "btn", type: "button", on: { click: function () { writeHash(a2); } } }), tx("p", DATA.profs[id].summary, { "class": "muted" })]));
        } else if (DATA.interimById[id]) {
          var it = DATA.interimById[id];
          main.appendChild(h("div", { "class": "card" }, [tx("p", it.text)].concat(factMeta(it))));
        }
      });
    }

    // While you wait
    var wanted = prof ? (prof.interim || []) : [];
    var interim = DATA.interim.filter(function (it) {
      return (it.general || wanted.indexOf(it.id) >= 0) && interimAllowed(it, stage, sid);
    });
    if (interim.length) {
      main.appendChild(uiEl("h2", "while_you_wait"));
      interim.forEach(function (it) {
        addContact(it.contact);
        main.appendChild(h("div", { "class": "card" }, [tx("p", it.text), showTags ? stageTags(it.stages) : null, linksBlock(it)].concat(factMeta(it))));
      });
    }

    // Contacts
    ["coa", "vluchtelingenwerk", "refugeehelp"].forEach(addContact);
    main.appendChild(uiEl("h2", "contacts"));
    contactIds.forEach(function (id) { main.appendChild(contactCard(DATA.contacts[id])); });

    main.appendChild(uiEl("p", "disclaimer", { "class": "notice" }));
    main.appendChild(h("div", { "class": "actions" }, [
      uiEl("button", "print", { "class": "btn primary", type: "button", on: { click: function () { window.print(); } } }),
      uiEl("button", "back", { "class": "btn link", type: "button", on: { click: function () { history.back(); } } }),
      uiEl("button", "restart", { "class": "btn link", type: "button", on: { click: function () { writeHash({ go: "1" }); } } })
    ]));
  }

  function byOrder(a, b) { return (a.order || 0) - (b.order || 0); }

  // ---------- render ----------
  // VISIT COUNTER (GoatCounter). Sends only a fixed name ("visit" or "plan"):
  // never the answers, the language or the page address. No cookies.
  // Each name is counted at most once per page load. Not counted on a test computer.
  var COUNTER = "https://azc-werkwijzer.goatcounter.com/count";
  var counted = {};
  function count(name) {
    if (counted[name] || !/\.github\.io$/.test(location.hostname)) return;
    counted[name] = true;
    new Image().src = COUNTER + "?p=" + encodeURIComponent(name) + "&e=true&rnd=" + Math.random().toString(36).slice(2);
  }

  function render() {
    readHash();
    usedFallback = false;
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL[lang] ? "rtl" : "ltr";
    $("lang-select").value = lang;
    var t = ui("site_title");
    document.title = t.text;
    var brand = $("brand");
    brand.textContent = t.text;
    brand.href = "#lang=" + lang;
    $("lang-label").textContent = ui("choose_language").text;

    var main = $("main");
    main.textContent = "";
    if (!answers.go) homeScreen(main);
    else {
      var q = nextQuestion();
      if (q) questionScreen(main, q); else { resultScreen(main); count("plan"); }
    }

    var foot = $("foot");
    foot.textContent = "";
    foot.appendChild(uiEl("p", "disclaimer"));
    foot.appendChild(uiEl("p", "privacy_long"));
    foot.appendChild(uiEl("p", "about_volunteer"));
    var credit = uiEl("p", "photo_credit", { "class": "no-print" });
    credit.appendChild(document.createTextNode(" "));
    credit.appendChild(h("a", { href: "https://unsplash.com/photos/yellow-hiking-signs-in-forest-0kbNh7XrJ7Q", rel: "noopener", text: "Marco Kaufmann / Unsplash" }));
    foot.appendChild(credit);

    if (usedFallback) main.insertBefore(uiEl("p", "not_translated", { "class": "notice" }), main.firstChild);
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }

  function init() {
    readHash();
    $("lang-select").addEventListener("change", function (e) { lang = e.target.value; writeHash(answers, lang); });
    window.addEventListener("hashchange", render);
    window.addEventListener("beforeprint", function () {
      Array.prototype.forEach.call(document.querySelectorAll("details"), function (d) { d.open = true; });
    });
    count("visit");
    load().then(render).catch(function (err) {
      console.error(err);
      $("main").textContent = "The information could not be loaded. Please try again later.";
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();

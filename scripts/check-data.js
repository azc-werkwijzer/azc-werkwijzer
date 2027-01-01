#!/usr/bin/env node
/*
 * Checks the data files for mistakes before they go live.
 * Runs automatically on GitHub for every change. You can also run it yourself:
 *   node scripts/check-data.js            (check for errors)
 *   node scripts/check-data.js --overdue  (also list facts whose review date has passed)
 * It exits with an error when something is wrong, so GitHub shows a red cross.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const yaml = require("../assets/vendor/js-yaml.min.js");

const ROOT = path.join(__dirname, "..");
const DATA = path.join(ROOT, "data");
const LANGS = ["en", "nl", "ar", "ti", "so"];
const ROUTES = ["regulated", "unregulated", "vocational", "self_employed", "no_diploma"];
const KINDS = ["volunteer", "paid", "learning"];
const SHOW_OVERDUE = process.argv.includes("--overdue");
const REVIEW_MONTHS = 6;

const errors = [];
const overdue = [];
const err = (file, msg) => errors.push(`${file}: ${msg}`);

function load(rel) {
  try {
    return yaml.load(fs.readFileSync(path.join(DATA, rel), "utf8"));
  } catch (e) {
    err(rel, "cannot be read: " + e.message.split("\n")[0]);
    return null;
  }
}

function isDate(d) {
  if (d instanceof Date) return !isNaN(d);
  return typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d));
}
function toDate(d) { return d instanceof Date ? d : new Date(d + "T00:00:00Z"); }

function checkText(file, where, block, required = true) {
  if (block === undefined || block === null) {
    if (required) err(file, `${where}: text is missing`);
    return;
  }
  if (typeof block !== "object") return err(file, `${where}: should have en/nl/ar/ti/so lines`);
  Object.keys(block).forEach((k) => { if (!LANGS.includes(k)) err(file, `${where}: unknown language "${k}" (use ${LANGS.join(", ")})`); });
  if (required && !String(block.en || "").trim()) err(file, `${where}: English (en) text is empty`);
}

function checkFact(file, where, f, needsSource = true) {
  if (needsSource && f.source === undefined) err(file, `${where}: "source" is missing`);
  if (f.last_checked === undefined) err(file, `${where}: "last_checked" is missing`);
  else if (!isDate(f.last_checked)) err(file, `${where}: last_checked "${f.last_checked}" should look like 2026-11-30`);
  if (typeof f.verified !== "boolean") err(file, `${where}: "verified" should be true or false`);
  if (f.verified === false && !String(f.verify_note || "").trim()) err(file, `${where}: verified is false, so write what is open in "verify_note"`);
  if (isDate(f.last_checked)) {
    const due = toDate(f.last_checked);
    due.setUTCMonth(due.getUTCMonth() + REVIEW_MONTHS);
    if (due < new Date()) overdue.push(`${file}: ${where} (last checked ${String(f.last_checked).slice(0, 10)})`);
  }
}

function checkIds(file, list) {
  const seen = new Set();
  (list || []).forEach((x, i) => {
    if (!x || !x.id) return err(file, `item ${i + 1} has no id`);
    if (seen.has(x.id)) err(file, `id "${x.id}" is used twice`);
    seen.add(x.id);
  });
  return seen;
}

// ---- load everything ----
const ui = load("ui.yaml") || {};
const stages = load("stages.yaml") || [];
const contacts = load("contacts.yaml") || [];
const routes = load("routes.yaml") || [];
const interim = load("interim.yaml") || [];
const index = load("professions/index.yaml") || [];
const notes = load("notes.yaml") || [];
const SECTIONS = ["bsn", "work_rules"];

const stageIds = checkIds("stages.yaml", stages);
const contactIds = checkIds("contacts.yaml", contacts);
const interimIds = checkIds("interim.yaml", interim);
checkIds("routes.yaml", routes);
checkIds("notes.yaml", notes);

// ---- ui ----
Object.keys(ui).forEach((k) => {
  if (k === "site_last_checked") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ui[k]))) err("ui.yaml", "site_last_checked: use a date like 2026-12-19, in quotes");
    return;
  }
  checkText("ui.yaml", k, ui[k]);
});

// ---- stages ----
const RIGHTS = [true, false, "with_twv", "with_declaration", "unknown"];
stages.forEach((s) => {
  checkText("stages.yaml", s.id + " label", s.label);
  checkText("stages.yaml", s.id + " note", s.note);
  ["paid_work", "volunteering", "self_employed"].forEach((k) => {
    if (!RIGHTS.includes(s[k])) err("stages.yaml", `${s.id}: ${k} should be one of ${RIGHTS.join(", ")}`);
  });
  checkFact("stages.yaml", s.id, s);
});
["procedure_under_6m", "procedure_6m_plus", "procedure_no_work", "statushouder", "unknown"].forEach((id) => {
  if (!stageIds.has(id)) err("stages.yaml", `stage "${id}" is missing (the website needs it)`);
});

// ---- contacts ----
contacts.forEach((c) => {
  if (!c.name) err("contacts.yaml", `${c.id}: name is missing`);
  if (c.hours) checkText("contacts.yaml", c.id + " hours", c.hours);
  if (c.note) checkText("contacts.yaml", c.id + " note", c.note);
  checkFact("contacts.yaml", c.id, c);
});

// ---- steps (shared by routes and professions) ----
function checkSteps(file, steps) {
  if (!Array.isArray(steps)) return err(file, "steps should be a list");
  checkIds(file, steps);
  steps.forEach((s) => {
    const w = "step " + s.id;
    checkText(file, w, s.text);
    if (typeof s.order !== "number") err(file, `${w}: "order" should be a number`);
    if (!Array.isArray(s.stages) || !s.stages.length) err(file, `${w}: "stages" should be [all] or a list of stage ids`);
    else s.stages.forEach((st) => { if (st !== "all" && !stageIds.has(st)) err(file, `${w}: unknown stage "${st}"`); });
    if (s.contact && !contactIds.has(s.contact)) err(file, `${w}: unknown contact "${s.contact}"`);
    if (s.routes !== undefined && (!Array.isArray(s.routes) || s.routes.some((r) => !ROUTES.includes(r)))) err(file, `${w}: "routes" should be a list of route ids (${ROUTES.join(", ")})`);
    if (s.diploma !== undefined && (!Array.isArray(s.diploma) || s.diploma.some((d) => !["yes", "lost", "never"].includes(d)))) err(file, `${w}: "diploma" should be a list of "yes", "lost" or "never", in quotes`);
    if (s.first !== undefined && typeof s.first !== "boolean") err(file, `${w}: "first" should be true or false`);
    if (s.cost) {
      if (typeof s.cost.amount_eur !== "number") err(file, `${w}: cost amount_eur should be a number, like 148.83`);
      if (s.cost.note) checkText(file, w + " cost note", s.cost.note);
    }
    checkFact(file, w, s);
  });
}

routes.forEach((r) => {
  if (!ROUTES.includes(r.id)) err("routes.yaml", `unknown route "${r.id}"`);
  checkText("routes.yaml", r.id + " name", r.name);
  checkText("routes.yaml", r.id + " summary", r.summary);
  checkSteps("routes.yaml", r.steps);
});
ROUTES.forEach((id) => { if (!routes.find((r) => r.id === id)) err("routes.yaml", `route "${id}" is missing`); });

// ---- interim ----
interim.forEach((it) => {
  if (!KINDS.includes(it.kind)) err("interim.yaml", `${it.id}: kind should be one of ${KINDS.join(", ")}`);
  checkText("interim.yaml", it.id, it.text);
  if (it.contact && !contactIds.has(it.contact)) err("interim.yaml", `${it.id}: unknown contact "${it.contact}"`);
  (it.stages || []).forEach((st) => { if (!stageIds.has(st)) err("interim.yaml", `${it.id}: unknown stage "${st}"`); });
  if (it.source !== undefined || it.verified !== undefined) checkFact("interim.yaml", it.id, it);
});

// ---- notes (good to know) ----
notes.forEach((n) => {
  if (!SECTIONS.includes(n.section)) err("notes.yaml", `${n.id}: section should be one of ${SECTIONS.join(", ")}`);
  checkText("notes.yaml", n.id, n.text);
  if (!Array.isArray(n.stages) || !n.stages.length) err("notes.yaml", `${n.id}: "stages" should be [all] or a list of stage ids`);
  else n.stages.forEach((st) => { if (st !== "all" && !stageIds.has(st)) err("notes.yaml", `${n.id}: unknown stage "${st}"`); });
  if (n.contact && !contactIds.has(n.contact)) err("notes.yaml", `${n.id}: unknown contact "${n.contact}"`);
  checkFact("notes.yaml", n.id, n);
});

// ---- professions ----
const profFiles = fs.readdirSync(path.join(DATA, "professions")).filter((f) => f.endsWith(".yaml") && f !== "index.yaml").map((f) => f.replace(/\.yaml$/, ""));
if (!Array.isArray(index)) err("professions/index.yaml", "should be a list of profession ids");
profFiles.forEach((id) => { if (!index.includes(id)) err("professions/index.yaml", `"${id}" has a file but is not in the list, so it won't show on the website`); });
index.forEach((id) => { if (!profFiles.includes(id)) err("professions/index.yaml", `"${id}" is in the list but professions/${id}.yaml doesn't exist`); });

const profIds = new Set(profFiles);
profFiles.forEach((id) => {
  const file = `professions/${id}.yaml`;
  const p = load(file);
  if (!p) return;
  if (p.id !== id) err(file, `id should be "${id}" (the same as the file name)`);
  if (!ROUTES.includes(p.route)) err(file, `route should be one of ${ROUTES.join(", ")}`);
  checkText(file, "name", p.name);
  checkText(file, "summary", p.summary);
  if (p.regulated_by && !contactIds.has(p.regulated_by)) err(file, `regulated_by: unknown contact "${p.regulated_by}"`);
  if (!p.regulation_source) err(file, "regulation_source is missing");
  if (p.language) {
    if (p.language.dutch_in_practice) checkText(file, "language dutch_in_practice", p.language.dutch_in_practice, false);
    if (typeof p.language.verified !== "boolean") err(file, "language: verified should be true or false");
  }
  checkSteps(file, p.steps || []);
  (p.alternatives || []).forEach((a) => { if (!interimIds.has(a) && !profIds.has(a)) err(file, `alternatives: "${a}" is not in interim.yaml or professions`); });
  (p.interim || []).forEach((a) => { if (!interimIds.has(a)) err(file, `interim: "${a}" is not in interim.yaml`); });
  if (!isDate(p.review_due)) err(file, `review_due should look like 2027-05-30`);
  else if (toDate(p.review_due) < new Date()) overdue.push(`${file}: review_due ${String(p.review_due).slice(0, 10)} has passed`);
});

// ---- report ----
if (SHOW_OVERDUE) {
  if (overdue.length) {
    console.log(`## Facts due for review (${overdue.length})\n`);
    console.log("Open each source page, compare, then update last_checked (and review_due).\n");
    overdue.forEach((o) => console.log("- " + o));
    console.log("");
  } else {
    console.log("No facts are due for review.");
  }
}
if (errors.length) {
  console.log(`## Mistakes in the data files (${errors.length})\n`);
  errors.forEach((e) => console.log("- " + e));
  process.exit(1);
}
console.log(`Data files OK: ${stages.length} stages, ${routes.length} routes, ${contacts.length} contacts, ${interim.length} interim options, ${profFiles.length} professions.`);
if (SHOW_OVERDUE && overdue.length) process.exit(2);

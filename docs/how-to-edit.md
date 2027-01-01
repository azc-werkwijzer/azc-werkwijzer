# How to edit the website

You can do everything below in your web browser on github.com. No coding needed.

## Change a fact (a phone number, a fee, a date)

1. Open the file on GitHub, for example `data/contacts.yaml`.
2. Click the pencil icon (Edit this file).
3. Change the text. Keep the spaces at the start of each line exactly as they are: YAML uses them to know what belongs together.
4. Set `last_checked` to today's date, written like `2026-11-30`.
5. Click **Commit changes**. The website updates within a few minutes.

After a minute, GitHub shows a green tick or a red cross next to your change. A red cross means the automatic check found a mistake. Click it to see what's wrong.

## Mark something as not yet confirmed

Every fact has three lines:

```yaml
source: "https://www.example.nl/page"   # the official page
last_checked: "2026-11-30"              # when you checked it
verified: true                          # true = confirmed
```

If you can't confirm something, write `verified: false` and add a line saying what's still open:

```yaml
verified: false
verify_note: "Fee not on the website. Ask BIG."
```

The website then shows a warning next to it.

## Add a translation

Every text looks like this:

```yaml
text:
  en: "Start learning Dutch now."
  nl: "Begin nu met Nederlands leren."
  ar: ""
  ti: ""
  so: ""
```

Write the translation between the quotes after `ar` (Arabic), `ti` (Tigrinya) or `so` (Somali). Leave it empty if it's not checked yet: the website then shows English, with a small note. Keep `{words in curly brackets}` as they are.

Start with `data/ui.yaml` (buttons and questions), then `stages.yaml` and `routes.yaml`. Those are on every page.

If a translation contains a double quote `"`, write it as `\"`.

## Add a profession

1. Copy an existing file in `data/professions/` that is similar (for example `farm_worker.yaml`).
2. Give it a new name, using only small letters and `_`, for example `tailor.yaml`.
3. Change `id:` inside the file to the same name (`tailor`).
4. Change the texts, steps and sources.
5. Add the name to `data/professions/index.yaml`. The order there is the order on the website.

The `route` must be one of: `regulated`, `unregulated`, `vocational`, `self_employed`, `no_diploma`.
Only list steps that are extra to the route: the route's general steps are shown automatically.

## The six-monthly review

Once a month, GitHub opens an issue if links are broken or facts are more than six months old. For each fact listed:

1. Open its source page and compare: fees, phone numbers, opening hours, waiting times, conditions.
2. Update the fact and set `last_checked` to today.
3. Anything you can't confirm: set `verified: false` and write why in `verify_note`.

When you have checked the whole site, change `site_last_checked` at the top of `data/ui.yaml` to today's date (for example `"2026-12-19"`, with the quotes). The start screen shows this date.

Extra dates to check: 1 January (BIG fees change on 1 January 2027), and whenever the rules on asylum seekers and work change.

## Steps that only some visitors see

A profession step can have these extra lines:

- `routes: [no_diploma]` shows the step only on that route.
- `diploma: ["never"]` shows it only to people who answered "I don't have a diploma". The other answers are `"yes"` and `"lost"`. Keep the quotes.
- `first: true` puts the step before the general steps of the route.

`nurse.yaml` uses these for people without a nursing diploma. Its line `skip_route_steps_no_diploma: [idw, translate, apply]` hides the general steps about a foreign diploma for them.

## Own business

Only people who choose "Business owner" in the list of professions get the plan for their own business. Everyone else gets a plan for paid employment.

## Good to know: BSN and exceptions

`data/notes.yaml` holds short facts shown under "Your situation". Each has a `section` (`bsn` or `work_rules`), `stages` (who sees it) and a source, like a step. The section headings are `notes_bsn` and `notes_work_rules` in `ui.yaml`.

## Groups of professions

Some files cover a group of jobs with the same advice: `food_trades.yaml` (chef, baker, butcher, fishmonger) and `technical_trades.yaml` (electrician, car mechanic, building). Where one job in a group has its own rule, such as the APK diploma for car inspections, the step says so at the start ("Car mechanics: …"). Add every job title people might type to `also_known_as`, so the search finds the group.

## Little or no schooling

`little_schooling.yaml` is not a profession but an option for people without a diploma. It has some extra lines:

- `ask_diploma: false` skips the diploma question.
- `skip_route_steps: [idw, translate]` hides the general steps about diplomas.
- `hide_route: true` hides the "Your route" box.
- `notes:` adds extra paragraphs under "Your profession", in every language.

You can use these two lines in other files too, but you rarely need to.

## How many people use the site

Sign in at https://azc-werkwijzer.goatcounter.com. It shows two counts:

- **visit**: someone opened the website.
- **plan**: someone answered all questions and saw their plan.

Each is counted at most once each time someone opens the page. Nothing else is sent: no answers, no language, no IP address stored. The counter only runs on the live site, not when testing on your own computer.

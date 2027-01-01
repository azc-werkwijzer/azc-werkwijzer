# azc-werkwijzer

Informatie voor asielzoekers om te begrijpen welke stappen ze kunnen ondernemen om hun gewenste beroep in Nederland uit te oefenen.

A free website for asylum seekers and refugees in the Netherlands. Visitors answer a few questions about their asylum stage, profession and diploma, and get the steps to work in their own profession again, or other options if that isn't possible yet. It works on a phone, needs no login and collects no personal data.

Languages: English, Dutch, Arabic, Tigrinya and Somali. Arabic, Tigrinya and Somali show English until checked translations are added.

## How it works

- **A few questions, five routes.** After the asylum-stage questions, the visitor picks a profession and answers up to three questions about their diploma and profession. These sort everyone into one of five routes: self-employed (only for "Business owner"; everyone else gets a plan for paid employment), no diploma, regulated, vocational or unregulated.
- **Everything comes from the data files** in [`data/`](data). Change a fact once and every page that uses it is updated.
- **Every fact shows its source and the date it was last checked.** Anything not yet confirmed is shown with a warning.
- **No server, no cost.** It's a plain website on GitHub Pages. Everything runs in the visitor's browser and nothing is saved or sent.

## The data files

| File | What it holds |
| --- | --- |
| `data/stages.yaml` | Asylum stages and what each one allows (paid work, volunteering, own business) |
| `data/routes.yaml` | The five routes and their general steps |
| `data/professions/` | One file per profession, plus `index.yaml`, the list shown on the site |
| `data/interim.yaml` | Volunteering, learning and alternative work while you wait |
| `data/notes.yaml` | "Good to know" facts under Your situation: the BSN and exceptions to the work rules |
| `data/contacts.yaml` | Every organisation once: website, phone, email, opening hours |
| `data/ui.yaml` | Buttons, questions and headings in all five languages |

See [docs/how-to-edit.md](docs/how-to-edit.md) for how to change a fact, add a profession or add a translation.

## Automatic checks

- **On every change**, GitHub checks the data files for mistakes (a missing date, a contact that doesn't exist). A red cross next to a change means something needs fixing.
- **Every month**, GitHub checks all links and lists facts that are more than six months old. If anything needs attention, it opens an issue.

## Disclaimer

This website gives general information, not legal advice. Rules change, especially around asylum seekers and work. Always check with COA, VluchtelingenWerk or the organisation named in the step.

## Third-party code

`assets/vendor/js-yaml.min.js` is [js-yaml](https://github.com/nodeca/js-yaml) 4.1.0, MIT licence (see `assets/vendor/js-yaml.LICENSE`). It is included in the repository so the site loads nothing from other websites.

`assets/img/header.jpg` and `header-600.jpg`: photo by Marco Kaufmann on [Unsplash](https://unsplash.com/photos/yellow-hiking-signs-in-forest-0kbNh7XrJ7Q), [Unsplash License](https://unsplash.com/license) (free to use, credit not required but given in the footer). Cropped and compressed (16 KB and 8 KB) for phone data. The alt text is `header_image_alt` in `data/ui.yaml`.

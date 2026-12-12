---
name: new-article
description: Add or update a journal article (Designing La Dolce Vita) on georgianagogolan.com in Romanian and English. Use when the owner supplies an article text, asks to publish, translate or prepare an article, or sends photos for one.
---

# New journal article

The owner is the author. The text they supply is the **original**: it appears on the site **verbatim**, and the other language is a faithful translation of it. The owner is not a developer, so talk in plain language.

Work through the steps in order. Finish each one before starting the next.

## 1. Collect

Follow `docs/branching.md` for the branch: `feature/article-<slug>`, from `preview` unless the owner wants the article in the design that is live now.

Keep the raw material **outside this public repository**, in `../articles/<slug>/`:

- `original.txt`: the text exactly as received, never edited afterwards
- `approved.txt`: starts as a copy; only corrections the owner approved go in
- `photos/`: the original photos

Both text files: UTF-8, one paragraph per line, title on the first line. If the text comes from Word, PDF or a web page, compare the extracted text with the source before continuing.

Settle these with the owner, in one message, asking only what the material leaves open:

- Category (reuse an existing label, see LANGUAGE.md), event or brand, publication date
- Which photo goes where, which one is the hero, photographer credit
- Permission to publish the photos, and the consent of people who are recognisable in them
- **Was it paid, gifted or agreed with the brand?** If yes, see "Paid articles" below
- Should it appear on the home page? That section is hand-picked, so ask which card it replaces

**Done when** `original.txt` is complete and every point above has an answer or is listed as open for the owner.

## 2. Proofread without touching

Give the owner two separate lists. They decide on every item; apply approved ones to `approved.txt` only.

1. **Errors**: typos, missing diacritics, names, dates, facts that contradict each other. Show *current → suggestion*.
2. **Sounds like AI**: read the original against the patterns of the `humanizer` skill, as a reader, and report only what stands out strongly. For each: the exact quote, why it sounds like AI in a few plain words, and one suggestion in the author's voice using only facts from the text. Strongest first, ten at most; say so if there is nothing. These are impressions, not proof, so never claim that a text was written by AI. Jokes, personal opinions and deliberate short lines are the author's voice and stay off the list.

**Done when** every item on both lists is approved or rejected by the owner, or both lists were empty.

## 3. Translate

Read [LANGUAGE.md](LANGUAGE.md) completely, then translate from `approved.txt`.

**Done when** every paragraph of the original has exactly one counterpart, and both passes in LANGUAGE.md are finished.

## 4. Photos

1. Turn photos upright first: conversion drops the camera's rotation note.
2. `cwebp -q 80 -metadata none -resize 1600 0 in.jpg -o designingladolcevita/<slug>/<slug>-1.webp`. Skip `-resize` for photos narrower than 1600 px. `-metadata none` removes GPS data.
3. Photos live only in the English folder; the Romanian page links to them there.
4. `node tools/image-variants.mjs designingladolcevita/<slug>` creates the small sizes. `srcset` is added by the build.
5. Look at every converted photo. Write the alt text in both languages from what is visible, naming brand or person only when the owner confirmed it.

`cwebp` missing: ask before installing (Windows: `winget install Google.Libwebp`).

**Done when** every photo has been viewed, is upright and has alt text in both languages.

## 5. Build both pages

Copy the newest article on the working branch, English and Romanian, and replace everything that belongs to the old one, in both files:

- `<title>`, description (up to 160 characters), canonical, `hreflang`, all `og:`, `article:` and `twitter:` tags
- JSON-LD `BlogPosting`, `BreadcrumbList` and `mentions`. `FAQPage` only if the article itself has questions and answers, using the same words as the page
- `data-lang-ro`, hero, label, date, text, photos with their real width and height
- "Also read" link, the two related cards, and the hidden newsletter `source` field (`<slug>`, Romanian `<slug>-ro`)

Titles, descriptions and alt text are the only words you write yourself. Use facts from the article, and show them to the owner in step 8. Keep the two lines `<!-- site:header -->` and `<!-- site:footer -->`: the build puts the shared menu and footer there. Newsletter and styles stay as they are; use existing classes only.

**Done when** searching both files for the copied article's slug, brand and date finds only deliberate links.

## 6. Register the article

| Where | What |
|---|---|
| `designingladolcevita/index.html` and `ro/…` | New featured card first; the previous one loses `jcard--featured` and gets `loading="lazy"` without `fetchpriority`. Use an existing `data-tags` filter. Add to the JSON-LD list |
| `js/shared.js` | Entry in the search list, with the title in both languages if it differs |
| `sitemap.xml` | Two entries (EN and RO) with `hreflang`; new `lastmod` for both journal pages |
| `llms.txt` | Line under "Blog Posts" |
| One or two fitting older articles, EN and RO | Related card pointing to the new article |
| `index.html` and `ro/index.html` | Only if the owner wanted it on the home page |

**Done when** `tools/check-article.mjs` reports no missing registration.

## 7. Check

```sh
node tools/check-article.mjs <slug> ../articles/<slug>/approved.txt
```

Add `--original=en` if the original is English. Fix every FAIL. Read every NOTE and either fix it or be able to explain it. Then run the build and all checks from `README.md`, and look at both pages at phone and desktop width.

**Done when** there is no FAIL, all README checks pass and you have seen both pages.

## 8. Owner review

Merge into `preview`, push, and confirm the new version is online through `/version.txt`. Send the owner:

- both preview links
- the translation side by side with the original, with doubtful passages marked
- titles, descriptions and alt text you wrote
- items from step 2 the owner has not decided yet
- open questions

The owner reads the translation; a script cannot judge tone. Going live follows `docs/branching.md` and `docs/romarg-release.md`, with separate approvals for `main` and for Romarg.

## Paid articles

Paid, gifted or agreed content needs a label readers see before the text, in both languages: `Colaborare plătită cu <brand>` / `Paid collaboration with <brand>` (adapt for gifts). Place it next to the date. Links to that brand get `rel="sponsored noopener"`. Confirm the wording with the owner.

## Changing a published article

Same steps, only for what changes, in both languages. Update `dateModified` and `lastmod`; keep `datePublished` and the web address.

# georgianagogolan.com

Source of Georgiana Gogolan's website: plain HTML, CSS and JavaScript in English and Romanian.

| Where | What it is |
|---|---|
| https://georgianagogolan.com | Live website, hosted at Romarg |
| https://georgianagogolan.github.io/website/ | Preview, for review only |

## Branches in one minute

| Branch | Contents | Published to |
|---|---|---|
| `main` | Exactly what is live | nowhere automatically |
| `preview` | Everything in progress: new design, shop, new article | preview address |
| `feature/<name>` | One piece of work | nowhere (tests only) |
| `release/<name>` | Exactly what goes live next | preview address, for the final check |

The preview shows whichever of `preview` or `release/*` was pushed last.
Open [`/version.txt`](https://georgianagogolan.github.io/website/version.txt) there to see which one.

More: [how we work with branches](docs/branching.md) · [releasing to Romarg](docs/romarg-release.md) · [Cloudflare settings](docs/cloudflare.md)

## Folders

| Path | Purpose |
|---|---|
| `index.html`, `ro/` | English and Romanian home pages |
| `designingladolcevita/` | Journal articles and their photos (Romanian text in `ro/designingladolcevita/`) |
| `privacy-policy/` | Privacy policy |
| `assets/`, `css/`, `js/` | Images, fonts, styles, scripts |
| `selection-data/` | Shop products and categories (`preview` only until the shop is live) |
| `tools/layout.mjs` | **Header, phone menu and footer of every page**, both languages. Change them only here |
| `tools/`, `docs/`, `.github/` | Build, tests, documentation. **Never published** |

## Header and footer

Pages contain only `<!-- site:header -->` and `<!-- site:footer -->`. The build replaces them with the parts from `tools/layout.mjs`,
with the right links and language for each page, and stops if a page is missing one. Opening a source file directly in the browser
therefore shows it without menu and footer; look at the built site in `_site/` instead.

## Build and test

Needs Node.js 22 or newer, Python 3 and Chrome. The result goes into `_site/`, the only folder that is ever published.

```sh
node tools/build.mjs            # build into _site/
node tools/test-links.mjs       # links, anchors, sitemap
python3 tools/site_audit.py     # security, accessibility, no internal files in _site/
node tools/test-site.mjs        # browser tests (new design only)
node tools/check-article.mjs <slug> [approved.txt]   # one article: original unchanged, EN/RO match, registered
```

On Windows, use `python` and set `CHROME_PATH` to `chrome.exe` first.
GitHub runs the same checks on every push.

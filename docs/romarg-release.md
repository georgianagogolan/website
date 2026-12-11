# Releasing to Romarg

**Status: in use.** First release on 11 December 2026.

## What may be uploaded

Only the contents of `_site/`, built from `main`. Never upload the repository folder itself.

| Uploaded | Never uploaded |
|---|---|
| pages, `assets/`, `css/`, `js/` | `tools/`, `docs/`, `.github/`, `.git/` |
| `sitemap.xml`, `robots.txt`, `llms.txt` | all Markdown files (`README.md`, `CLAUDE.md`, ...) |
| `favicon.ico`, `manifest.webmanifest` | shop source data (`section.json`, `products.json`) |
| `404.html`, shop pages (once released) | hidden files such as `.gitignore` (only `.htaccess` is handled, see below) |

Two safeguards enforce this: `tools/build.mjs` leaves internal files out, and `tools/site_audit.py` stops the run if one gets in.

## How it works

`.github/workflows/release.yml` is the only way to the live website. It starts only by hand, only from `main`, and waits for approval.

| Mode | What it does |
|---|---|
| `list` (default) | Compares and lists new and changed files. Changes nothing |
| `upload` | Uploads exactly those files, pages last |

`tools/release.py` does the work. It **never deletes** website files, so server folders such as `.well-known/` and `cgi-bin/` stay. It stops if the folder does not look like the website, and it only uses encrypted, verified connections.

**Undo a release:** restore the previous version on `main` with a new commit (`git revert`), then release again.

## One-time setup

1. GitHub > Settings > Environments > New environment: `production`.
2. **Required reviewers**: the owner. **Deployment branches**: only `main`.
3. Environment secrets: `ROMARG_FTP_HOST`, `ROMARG_FTP_USER`, `ROMARG_FTP_PASSWORD`. Environment variable: `ROMARG_FTP_DIR`.
   - Host: the server name from the Romarg account, not `ftp.georgianagogolan.com` (see [cloudflare.md](cloudflare.md)).
   - User: preferably an extra FTP account limited to the website folder. Then the folder is `/`, otherwise usually `/public_html`.
4. Run the workflow with `list` and check the result before the first `upload`.

Create the environment with its reviewer **before** adding the login details. Never put them in files, chats or repository-wide secrets.

## If a run fails

| Message | What to do |
|---|---|
| The server did not answer | Retried three times already. Use **Re-run failed jobs** in about 15 minutes. If it keeps happening, ask Romarg whether their firewall blocks GitHub's addresses on port 21 |
| The server refused the login | Check user and password in the `production` environment |
| Stopped by a connection or server error | Run it again: it continues with the files that are still missing |
| SKIPPED .htaccess, or the old one is back | The site runs with the previous rules. Compare the files before trying again |
| Check the live website failed | The upload is complete. Read the message and open the website |

## .htaccess

Server rules: caching, the "page not found" page and security headers. A mistake in it can take the whole site down, so the workflow takes extra care:

- It is uploaded last, after all website files.
- It is skipped if the server's file has lines that are missing here, for example added by the hosting panel. Copy those lines into this repository first.
- The site is checked right afterwards. If it stops working, the old file is put back automatically and the run fails.

## Before every release

- [ ] Full backup of `public_html` downloaded
- [ ] Owner approved the `release/*` preview
- [ ] Owner approved the upload
- [ ] File list checked: nothing internal, nothing unfinished
- [ ] Afterwards: home page, an article, the contact form and the Romanian version checked on the live site

## Open before the new content can go live

- [ ] Abau Metal Decor article: photos `abau-1.webp` to `abau-7.webp` are missing. Once added, remove `KNOWN_MISSING` from `tools/test-links.mjs`
- [ ] The Selection: replace the 21 sample products, their photos and `example.com` links

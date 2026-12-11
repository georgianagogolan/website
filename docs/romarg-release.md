# Releasing to Romarg

**Status: not set up.** Nothing in this repository can change the live website yet. These are the requirements for when it is added.

## What may be uploaded

Only the contents of `_site/`, built from `main`. Never upload the repository folder itself.

| Uploaded | Never uploaded |
|---|---|
| pages, `assets/`, `css/`, `js/` | `tools/`, `docs/`, `.github/`, `.git/` |
| `sitemap.xml`, `robots.txt`, `llms.txt` | all Markdown files (`README.md`, `CLAUDE.md`, ...) |
| `favicon.ico`, `manifest.webmanifest` | shop source data (`section.json`, `products.json`) |
| `404.html`, shop pages (once released) | hidden files such as `.htaccess` and `.gitignore` |

Two safeguards enforce this: `tools/build.mjs` leaves internal files out, and `tools/site_audit.py` stops the run if one gets in.

## Requirements for the upload

- Separate workflow, for `main` only, using a GitHub `production` environment that waits for the owner's approval.
- Login details only as GitHub secrets of that environment, never in files or chat. Use an encrypted connection (FTPS or SFTP) and an account limited to the website folder.
- Build for the domain root (no `BASE_PATH`), and run every check first.
- **Add and update only, never delete.** The server has its own files that must survive: `.htaccess`, `.well-known/`, `cgi-bin/`.
- The `.htaccess` in this repository is a reference copy. Changing the one on the server is a separate, deliberate step.
- Start with a dry run that only lists the files.

## Before every release

- [ ] Full backup of `public_html` downloaded
- [ ] Owner approved the `release/*` preview
- [ ] Owner approved the upload
- [ ] File list checked: nothing internal, nothing unfinished
- [ ] Afterwards: home page, an article, the contact form and the Romanian version checked on the live site

## Open before the new content can go live

- [ ] Abau Metal Decor article: photos `abau-1.webp` to `abau-7.webp` are missing. Once added, remove `KNOWN_MISSING` from `tools/test-links.mjs`
- [ ] The Selection: replace the 21 sample products, their photos and `example.com` links
- [ ] `404.html`: needs an `ErrorDocument 404 /404.html` line in the server's `.htaccess`

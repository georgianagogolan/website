# Working on this repository

The owner is not a developer. Use plain language and report: what changed, where, preview URL, testing, outstanding issues, publishing status. Never claim something was tested or published unless it was.

Read `docs/branching.md` before any branch work and `docs/romarg-release.md` before anything involving the live site.

- `main` = live version, `preview` = unfinished work, `feature/*` = one task, `release/*` = next release candidate.
- A request to build something is permission for a feature branch and `preview`, not for `main`.
- Merging into `main` and uploading to Romarg each need their own explicit approval. "I like it" is not approval.
- Never change DNS, hosting, FTP credentials or files on the server without explicit approval, and never delete server files.
- Keep English and Romanian pages in step, and update `sitemap.xml` and `llms.txt` with new pages.
- New or changed journal articles: use the `new-article` skill. The author's original text stays word for word.
- Run the build and all checks listed in `README.md` before pushing.
- New internal files belong in `tools/` or `docs/`, so they are never published.
- This repository is public: no passwords, private email addresses or other personal data in files or commits.

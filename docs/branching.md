# How we work with branches

`main` is always what is live. `preview` collects everything that is not live yet.
Because finished and unfinished work are kept apart, an article can go live while the shop waits.

## Everyday changes

1. Create `feature/<name>`:
   - from `preview` if the change belongs to the new design or the shop
   - from `main` if it should go live on its own, independently of unfinished work
2. Build and test it.
3. Merge it into `preview`. The preview address updates; the owner reviews it there.

## Going live with part of the work

1. Create `release/<name>` from `main`.
2. Add only what should go live. Leave out the rest (pages, menu links, sitemap and `llms.txt` entries).
3. Push it. The preview address now shows exactly what visitors would get.
4. After the owner approves, merge `release/<name>` into `main`.
5. Publish to Romarg after a second, separate approval: [romarg-release.md](romarg-release.md).
6. Merge `main` back into `preview`, then check that unfinished work is still there. Pushing `preview` shows it at the preview address again.

## Rules

- No development on `main`, and no merge into `main` without the owner's explicit approval.
- Never merge `preview` into `main` while it holds anything unfinished, because that would release all of it.
- Never force-push or rewrite `main` or `preview`.
- Urgent fix to the live site: `release/<name>` from `main`, then the same steps.

## Note on the history

`main` contained the new design until December 2026, when it was reset to the live version with a normal commit.
`preview` was then joined to that commit while keeping its own files (`git merge -s ours main`).
This matters: without it, a later merge into `main` would silently leave out the new design and the shop.
Do not undo or repeat that merge.

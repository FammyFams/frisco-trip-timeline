# To do on the PC

Things that can't be done from a phone or a cloud session. Delete each line when it's done, and this file when it's empty.

## 1. Delete the old `add-trip-site` branch

It holds an early version of the site plus `data/trip-stops.js`: raw Google Maps Timeline data with exact map coordinates and times for 21 stops, including ones around Sean's parents' house. Nothing uses it, and it's public. (The cloud session couldn't delete it: it may only push to its own branch.)

1. Open https://github.com/FammyFams/frisco-trip-timeline/pull/1 (the open pull request from that branch).
2. Click **Close pull request**, then **Delete branch**.
3. Check https://github.com/FammyFams/frisco-trip-timeline/branches: only `main` and `claude/gallant-darwin-hryow1` should be left.

Deleting the branch closes the pull request, but GitHub keeps a closed pull request's files viewable on its page. To remove them completely, ask GitHub Support to delete pull request #1 (https://support.github.com, "Remove sensitive data").

## 2. Add the project skills to the Obsidian vault

Paste the table from [`.claude/skills/README.md`](.claude/skills/README.md) ("For the Obsidian vault") into `3 - Resources/Claude Code Skills Installed.md`.

## Note for the vault Inbox

Save as `0 - Inbox/frisco-trip-timeline - Delete old add-trip-site branch.md`:

```markdown
---
date: 2026-12-02
type: fleeting
tags:
  - frisco-trip-timeline
  - git
---

# frisco-trip-timeline — Delete old add-trip-site branch

The public repo still has an old `add-trip-site` branch (open PR #1) with raw Google Timeline coordinates and times for 21 stops. Nothing uses it.

- [ ] On GitHub: close PR #1 and click **Delete branch**
- [ ] Optional: ask GitHub Support to delete PR #1 so its files aren't viewable
- [ ] Paste the project skills table into [[Claude Code Skills Installed]]
```

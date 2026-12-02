# Project skills

Claude Code loads these automatically in any session on this repo, including cloud sessions.

| Skill | What it's for | Source | License |
|--|--|--|--|
| **frontend-design** | Visual direction: picking a distinctive look, typography, color, and layout instead of template defaults. | [anthropics/skills](https://github.com/anthropics/skills/tree/e4bb5d960d87126ff3b3a8af1a104b7db67560ba/skills/frontend-design) @ `e4bb5d9` | Apache-2.0 |
| **interaction-design** | Clickable feedback, transitions, and motion timing, with reduced-motion support. | [wshobson/agents](https://github.com/wshobson/agents/tree/c96b5f6552dba32e4492307493ee613581430715/plugins/ui-design/skills/interaction-design) @ `c96b5f6` | MIT |
| **webapp-testing** | Driving the built site in a headless browser with Playwright: clicking, checking state, screenshots, console errors. | [anthropics/skills](https://github.com/anthropics/skills/tree/e4bb5d960d87126ff3b3a8af1a104b7db67560ba/skills/webapp-testing) @ `e4bb5d9` | Apache-2.0 |
| **accessibility** | WCAG 2.2 audit and fixes: contrast, tap target size, keyboard and focus, screen readers, motion. | [addyosmani/web-quality-skills](https://github.com/addyosmani/web-quality-skills/tree/afa8da9/skills/accessibility) @ `afa8da9` | MIT |
| **best-practices** | Code quality, security headers, browser compatibility, console errors, valid and semantic HTML. | [addyosmani/web-quality-skills](https://github.com/addyosmani/web-quality-skills/tree/afa8da9/skills/best-practices) @ `afa8da9` | MIT |

The first three were copied unmodified on 2026-11-29, the last two on 2026-12-02. To update one, re-copy its folder from the source link.

When frontend-design and interaction-design disagree (for example, hover lifts on every card), frontend-design wins for this project: motion should answer something the visitor did, not decorate.

---

## For the Obsidian vault

Paste this into `3 - Resources/Claude Code Skills Installed.md`, after the foodFinder section:

```markdown
### frisco-trip-timeline Project Skills (`frisco-trip-timeline/.claude/skills/`)
Installed 2026-11-29. Auto-activate when Claude Code runs inside the frisco-trip-timeline project (including cloud sessions).

| Skill | Purpose | Source |
|--|--|--|
| **frontend-design** | Distinctive visual direction: typography, color, layout; avoids templated AI-looking output | Anthropic official (anthropics/skills) |
| **interaction-design** | Microinteractions, click feedback, transitions, motion timing, reduced-motion support | wshobson/agents (community, MIT) |
| **webapp-testing** | Playwright browser testing: click through the site, screenshots, console logs | Anthropic official (anthropics/skills) |
| **accessibility** | WCAG 2.2 audit: contrast, tap targets, keyboard/focus, screen readers (added 2026-12-02) | addyosmani/web-quality-skills (community, MIT) |
| **best-practices** | Code quality, security, compatibility, valid/semantic HTML (added 2026-12-02) | addyosmani/web-quality-skills (community, MIT) |

**Also found but not installed** (claude.ai plugins, Anthropic Directory):
- **frontend-design** (Anthropic): same skill as a plugin, works in every project
- **playwright** (Microsoft): browser automation MCP server
- **Design** (Anthropic): accessibility review, design critique, design system, UX copy
- **Website Design** (UXKIN, community): landing pages, web design systems, page review
```

Note: frontend-design is already in the global skills on the PC, but cloud sessions can't see that folder, so this repo carries its own copy.

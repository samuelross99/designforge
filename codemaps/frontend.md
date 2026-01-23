# Frontend Codemap

**Generated**: (Run `npm run codemaps:generate` to populate)

## App Structure

Run codemap generation to populate app structure.

## Page Routes

| Route | File | Description |
|-------|------|-------------|
| `/` | `app/page.tsx` | Home/landing page |
| `/projects` | `app/projects/page.tsx` | Project list |
| `/projects/[name]` | `app/projects/[name]/page.tsx` | Project details |
| `/runs` | `app/runs/page.tsx` | Run list |
| `/runs/[id]` | `app/runs/[id]/page.tsx` | Run details |
| `/settings` | `app/settings/page.tsx` | Settings |

## Key Components

| Component | Location | Purpose |
|-----------|----------|---------|
| SitemapTree | `app/components/SitemapTree.tsx` | Visualize sitemap structure |

## Styling

- Tailwind CSS for utility-first styling
- Custom CSS in component files when needed
- Dark mode via Tailwind dark: prefix

---

*Run `npm run codemaps:generate` to update this file*

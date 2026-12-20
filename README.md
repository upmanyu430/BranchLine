# Branchline

GitHub repository progress dashboard for tracking build health, deployments, pull request merges, active branch and PR worktrees, and commit velocity across multiple repositories.

## Features

- **Multi-repo overview**: Track build status, recent merges, open PRs, active worktrees, commit counts, and 12-week commit sparklines in one sortable, filterable table.
- **Repository drill-down**: Inspect overview insights, GitHub Actions runs/deployments/releases, branch divergence (`ahead`/`behind`), PR merge velocity, and branch-filterable commit history.
- **Watchlist management**: Add repos by `owner/repo` or URL, bulk-import from a GitHub username/org, pin favorites, and persist state in `localStorage`.
- **Rate-limit–aware Express proxy**: In-memory TTL caching with bounded eviction, in-flight request deduplication, stale-cache fallback on 403/429/network errors, and optional `GITHUB_TOKEN` support.

## Getting Started

**Prerequisites:** Node.js 18+

1. Install dependencies:
   ```bash
   npm install
   ```
2. *(Optional)* Copy `.env.example` to `.env` and set `GITHUB_TOKEN` to raise the GitHub API rate limit from 60 to 5,000 requests/hour.
3. Run the development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Production Build

```bash
npm run build
NODE_ENV=production npm start
```

On Windows PowerShell:

```powershell
npm run build
$env:NODE_ENV="production"; npm start
```

## Scripts

- `npm run dev` — Start Express + Vite middleware dev server via `tsx`
- `npm run build` — Build frontend (`dist/`) and bundle server (`server.js`)
- `npm start` — Run the bundled production server (`node server.js`)
- `npm run lint` — Type-check with `tsc --noEmit`
- `npm run clean` — Remove `dist/` and `server.js`

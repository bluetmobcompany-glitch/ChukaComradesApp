# Chuka Comrades

The active application is a React + Vite project. The original landing page and assets are preserved under `reference/legacy-landing/` for design reference.

## Development
```bash
npm install
npm run dev
```

## Production build
```bash
npm run build
```

The site is deployed to GitHub Pages by `.github/workflows/deploy.yml` whenever changes are pushed to `main`.

The public landing page is a static front-end at this stage. Student authentication, Supabase integration, and application modules will be connected in subsequent build stages.


## Python API
The frontend connects to the Chuka Comrades Python API through `src/lib/pythonApi.js`.
The production API defaults to `https://chuka-comrades-python-api.vercel.app`.
To override it for local or staging development, set `VITE_CHUKA_PYTHON_API_URL` in the Vite environment.

The app checks `GET /api/v1/health` on startup and displays the connection state in the navigation sidebar. The client also exposes `root()`, `health()`, and `info()` for the currently documented API endpoints. Add feature-specific methods only when their backend routes are implemented.

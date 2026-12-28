# Chuka Comrades Python API

This directory is deployed as a separate Vercel project, using the same GitHub repository as the React frontend.

## Local development

```bash
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
python -m pip install uvicorn
uvicorn main:app --reload
```

The API is available at `http://localhost:8000`:

- `GET /` — service information
- `GET /health` — health check
- `GET /api/v1/health` — versioned health check
- `GET /api/v1/info` — runtime information
- `GET /api/v1/academic/programmes` — searchable university-wide programme catalogue (query parameters: `q`, `level`, `faculty`, `campus`, `limit`, `offset`)
- `GET /api/v1/academic/programmes/{programme_name}` — retrieve a programme by its exact name or alias
- `GET /docs` — interactive API documentation

Configure `CHUKA_FRONTEND_ORIGINS` in Vercel as a comma-separated list of allowed browser origins when the frontend domain changes.

Do not put secrets in this repository. Add private credentials through Vercel Environment Variables.


## Public web discovery

- `POST /api/v1/discovery/web-search` — search the public web using the `ddgs` Python package.
  - JSON body: `{"query":"solar panels in Kenya","max_results":5}`
  - `query` must contain 2–240 characters.
  - `max_results` defaults to 8 and is limited to 10.
  - Results contain title, URL and snippet and are explicitly marked `verified: false`.
  - These are discovery references only. Do not automatically download, republish or treat results as trusted academic resources. Verify relevance, source quality, copyright and reuse permissions first.

The public web-search endpoint is a discovery utility, not a proxy for unrestricted crawling. Keep provider limits conservative and monitor usage before exposing it broadly.

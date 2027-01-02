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
- `GET /health` and `GET /api/v1/health` — health checks
- `GET /api/v1/info` — runtime information
- `GET /api/v1/academic/programmes` — searchable university-wide programme catalogue (`q`, `level`, `faculty`, `campus`, `limit`, `offset`)
- `GET /api/v1/academic/programmes/{programme_name}` — retrieve a programme by exact name or alias
- `GET /docs` — interactive API documentation

## Discovery

- `POST /api/v1/discovery/web-search` — public-web discovery through DDGS; results are unverified.\n- `POST /api/v1/discovery/google-search` — Google Programmable Search when `GOOGLE_CSE_API_KEY` and `GOOGLE_CSE_CX` are configured; otherwise a clearly labelled general web-search fallback.\n- `POST /api/v1/study/ask` — authenticated Gemini-powered study explanations, worked solutions, practice questions, quizzes and revision summaries. Requires a valid Firebase ID token.
- `POST /api/v1/study/generate-unit` — automatically generates and saves a complete structured study pack for a course unit (topic-by-topic notes, key terms, formulas, worked examples, CAT/exam questions, flashcards and revision checklists). Requires a valid Firebase ID token from a student enrolled in the course.
- `POST /api/v1/discovery/chuka-library/pages` — public Chuka Library WordPress pages.
- `POST /api/v1/discovery/chuka-repository/papers` — DSpace past-paper metadata.
- `POST /api/v1/discovery/chuka-repository/research` — DSpace research/thesis metadata.
- `POST /api/v1/discovery/chuka-repository/units` — candidate unit codes inferred from repository titles.

Discovery endpoints only retrieve metadata. They do not download repository bitstreams or publish academic resources.

## Persist discovery results for review

`POST /api/v1/library/ingest-discovery` accepts a provider (`chuka_library_wordpress`, `chuka_university_dspace`, or `ddgs_public_web`), a search query, and up to 50 result objects. It requires the `X-Library-Ingestion-Key` header.

Configure these variables in the **Python API Vercel project**, for Preview and Production as appropriate:\n\n- `GEMINI_API_KEY` — Gemini API key for the AI Study Assistant (server-side secret only).\n- `GEMINI_MODEL` — optional model override; defaults to `gemini-2.5-flash`.\n- `GOOGLE_CSE_API_KEY` and `GOOGLE_CSE_CX` — optional Google Programmable Search credentials. Without these, the Google Search tab uses the general web-search fallback and labels it accordingly.

- `SUPABASE_URL` — project URL.
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service-role key. Secret; backend only.
- `LIBRARY_INGESTION_API_KEY` — a separate, high-entropy secret used to authorize ingestion requests.
- `CHUKA_FRONTEND_ORIGINS` — optional comma-separated browser origins.

The endpoint calls a narrowly scoped Postgres RPC using the service-role key. The RPC runs as `SECURITY INVOKER`, and its execute privilege is granted only to `service_role`. The private ingestion tables remain unexposed to browser roles.

Persisted results are marked discovered/unverified as applicable and receive separate metadata and copyright review tasks. The endpoint never downloads files, extracts content, or publishes resources. Keep the ingestion key out of the frontend bundle, source control, logs, and browser requests.

Example request (run from a trusted admin machine or server):

```bash
curl -X POST "https://YOUR-PYTHON-API/api/v1/library/ingest-discovery" \\
  -H "Content-Type: application/json" \\
  -H "X-Library-Ingestion-Key: YOUR_INGESTION_KEY" \\
  -d '{"provider":"chuka_university_dspace","query":"electrical machines","items":[{"title":"EENG 342 Example Paper","url":"https://repository.chuka.ac.ke/items/00000000-0000-0000-0000-000000000000","uuid":"00000000-0000-0000-0000-000000000000","snippet":"Example metadata"}]}'
```

The example is illustrative; use real discovery results. Never put either secret in React/Vite variables such as `VITE_*`.

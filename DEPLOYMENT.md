# Deployment guide

MafiaMind uses a separately hosted static frontend and Flask API.

## Services

| Service | Provider | Configuration |
|---|---|---|
| Frontend | Vercel | Root directory: `frontend`; static site; no build command required |
| Backend | Render | Python web service; repository root; Gunicorn start command |

Production URLs:

- Frontend: https://mafia-mind-six.vercel.app
- Backend: https://mafia-mind-api.onrender.com
- Health check: https://mafia-mind-api.onrender.com/health

## Vercel frontend

1. Connect the GitHub repository `jonathanraposo20/MafiaMind`.
2. Set the project root directory to `frontend`.
3. Use the static/no-framework configuration. No Node build step is required.
4. Confirm `frontend/config.js` contains the exact backend origin:

   ```js
   window.MAFIAMIND_API_BASE_URL = "https://mafia-mind-api.onrender.com";
   ```

5. Deploy the `main` branch.

The frontend loads Phaser 3.90.0 from jsDelivr and uses vanilla JavaScript to call the API.

## Render backend

Configure a Python web service from the repository root.

- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --threads 4`
- Python version: `3.12.10`

Set this environment variable:

| Name | Value |
|---|---|
| `FRONTEND_ORIGINS` | `https://mafia-mind-six.vercel.app` |

If additional frontend origins are needed, add them as comma-separated origins. Include only the scheme and host, with no path.

The Flask app reads `FRONTEND_ORIGINS` and adds CORS response headers for matching origins. The `GET /health` endpoint returns a small JSON health response.

## CORS and API URL troubleshooting

If the browser reports a CORS error:

1. Open `frontend/config.js` and confirm the API hostname is exactly `mafia-mind-api.onrender.com` (with the hyphen between `mafia` and `mind`).
2. In Render, confirm `FRONTEND_ORIGINS` includes the exact browser origin `https://mafia-mind-six.vercel.app`.
3. Confirm the Render service is live by opening https://mafia-mind-api.onrender.com/health.
4. After changing frontend configuration, deploy the Vercel project again.
5. Hard-refresh the game page with `Ctrl + Shift + R`.

A CORS allowlist entry for a different hostname does not authorize the deployed frontend. The API base URL and allowed frontend origin are separate settings and both must be correct.

## Operational notes

- Render free services may spin down after inactivity, so the first API request after a quiet period can take longer while the service wakes.
- Game sessions live in process memory. Keep the backend at one instance; a restart clears active games and multiple instances would not share sessions.
- Do not put private credentials or secrets in frontend files. Anything shipped to the browser is public.

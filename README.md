# MafiaMind — The Last Heist

A single-player, turn-based stealth strategy game built with Flask and Phaser 3. The player controls a cartoon thief who must collect three valuables and reach the exit while avoiding a flashlight-equipped security guard.

## Gameplay

- Explore a 7 × 7 facility with walls, valuables, a thief spawn, a security guard, and an exit.
- Move one tile per turn with WASD, arrow keys, or by clicking an adjacent tile.
- Collect all three valuables and reach the exit.
- The guard sweeps the facility using a dynamic patrol routine.
- Its directional flashlight has a widening beam and respects wall occlusion.
- A fresh flashlight sighting triggers an alert; escaping the beam and being spotted again triggers a new alert.
- Once alerted, the guard remains in CHASE mode and uses Minimax with Alpha-Beta pruning to choose interception moves.

## AI implementation

- **Patrol:** breadth-first search explores reachable tiles and selects under-visited destinations.
- **Detection:** directional flashlight cone, bounded range, and wall occlusion.
- **CHASE:** adversarial Minimax search with Alpha-Beta pruning (depth 3).
- **Heuristic:** evaluates loot progress, distance to remaining loot, exit distance, and distance from the guard.
- **Metrics:** evaluated nodes, pruning cutoffs, and skipped-node estimates are shown in the HUD.

## Stack

- Python 3.12+
- Flask + Gunicorn
- Phaser 3.90 (2D renderer)
- HTML5, CSS3, JavaScript
- pytest

## Run locally

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

Open http://127.0.0.1:5000.

## Tests

```powershell
python -m pytest -q
```

## Deployment architecture

- **Vercel:** serves the static Phaser frontend from `frontend/`.
- **Render:** runs the Flask API using Gunicorn.
- Set `MAFIAMIND_API_BASE_URL` in `frontend/config.js` to the Render service URL.
- Set `FRONTEND_ORIGINS` on Render to the exact Vercel site origin (for example, `https://mafia-mind-six.vercel.app`).
- Render start command: `gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --threads 4`.
- Health check: `/health`.

## Project structure

```text
app.py
frontend/
  index.html
  app.js
  style.css
  config.js
templates/index.html
static/
  css/style.css
  js/app.js
tests/test_game.py
requirements.txt
```

## Known limitations

Game sessions are held in server memory. This is suitable for a single-instance classroom demonstration, but active games are lost when the service restarts and sessions are not shared across multiple instances. Keep the Render service at one instance unless session persistence is added. The map and loot spawn pool are currently predefined.

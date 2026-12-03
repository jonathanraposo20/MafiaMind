# MafiaMind — The Last Heist

**MafiaMind** is a single-player, turn-based 2D stealth strategy game. Play as a cartoon burglar, collect three valuables, and escape the vault while avoiding a security guard whose patrol, flashlight detection, and pursuit are controlled by game AI.

**Play:** [mafia-mind-six.vercel.app](https://mafia-mind-six.vercel.app)  
**Backend health:** [mafia-mind-api.onrender.com/health](https://mafia-mind-api.onrender.com/health)  
**Repository:** [github.com/jonathanraposo20/MafiaMind](https://github.com/jonathanraposo20/MafiaMind)

## Gameplay

- Navigate a 7 × 7 facility containing walls, valuables, a player spawn, a security guard, and an exit.
- Move one tile per turn using **WASD** or the **arrow keys**.
- Collect all three valuables and reach the exit to complete the heist.
- Avoid the guard's directional flashlight. Its beam widens with distance and is blocked by walls.
- The guard starts in **PATROL** mode. A flashlight sighting triggers an alert and switches it to **CHASE** mode.
- In chase mode, the guard uses adversarial search to choose an interception move.
- The HUD displays guard state and AI search metrics.

## Artificial intelligence

The project demonstrates two complementary AI techniques:

### Dynamic patrol — Breadth-First Search (BFS)

The guard explores reachable walkable tiles using BFS, tracks patrol visits, and selects distant, under-visited destinations. This creates a patrol route that adapts to the map instead of following a fixed sequence.

### Pursuit — Minimax with Alpha-Beta Pruning

When the thief is detected, the guard switches to CHASE mode and runs a depth-3 Minimax search with Alpha-Beta pruning. The search models alternating thief and guard moves and selects a guard move intended to minimize the thief's evaluated position.

The heuristic considers:
- Loot collected and remaining loot distance.
- Distance to the exit.
- Distance between the thief and guard.

The HUD reports evaluated nodes, pruning cutoffs, and estimated skipped nodes.

### Detection and line of sight

The guard has a directional, widening flashlight cone. Walls occlude the beam. Detection changes the guard from PATROL to CHASE, linking the game's perception mechanic to its decision-making behavior.

## Technology stack

| Layer | Technology | Purpose |
|---|---|---|
| Game engine / rendering | **Phaser 3.90.0** | 2D game scene, sprites, tile rendering, keyboard input and animations |
| Frontend | **HTML5, CSS3, vanilla JavaScript** | Game interface, HUD, controls and API communication |
| Backend | **Python 3.12, Flask** | Game rules, state management, AI logic and JSON API |
| AI algorithms | **BFS, Minimax, Alpha-Beta pruning** | Dynamic guard patrol and adversarial pursuit |
| Production server | **Gunicorn** | Runs the Flask application on Render |
| Testing | **pytest** | Backend/game logic regression tests |
| Frontend hosting | **Vercel** | Serves the static Phaser frontend |
| Backend hosting | **Render** | Hosts the Flask API |

Phaser is loaded in the browser from the Phaser 3.90.0 CDN; the frontend does not require a Node.js build step.

## Live deployment architecture

The frontend and backend are deployed separately:

- **Vercel frontend:** [https://mafia-mind-six.vercel.app](https://mafia-mind-six.vercel.app)
- **Render API:** [https://mafia-mind-api.onrender.com](https://mafia-mind-api.onrender.com)
- **Health endpoint:** [https://mafia-mind-api.onrender.com/health](https://mafia-mind-api.onrender.com/health)

The browser loads the static frontend from Vercel. JavaScript sends JSON requests to the Flask API on Render. The backend returns the updated game state, which Phaser uses to render the next turn.

### Deployment configuration

- `frontend/config.js` defines `window.MAFIAMIND_API_BASE_URL`. It must point to the exact Render service hostname: `https://mafia-mind-api.onrender.com`.
- Render's `FRONTEND_ORIGINS` environment variable must contain the exact Vercel origin: `https://mafia-mind-six.vercel.app`. Separate multiple allowed origins with commas.
- The Flask API provides `GET /health` for service health checks.
- Render start command:

```bash
gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --threads 4
```

See [DEPLOYMENT.md](DEPLOYMENT.md) for deployment and troubleshooting notes.

## Run locally

### 1. Start the Flask backend

Requirements: Python 3.12 or newer.

**Windows PowerShell:**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

The Flask app runs at [http://127.0.0.1:5000](http://127.0.0.1:5000).

### 2. Open the game

For the simplest local setup, open [http://127.0.0.1:5000](http://127.0.0.1:5000), which serves the Flask template and its local static assets.

The separately hosted static frontend in `frontend/` is configured for the deployed Render API. To run that frontend against a local backend, temporarily set `frontend/config.js` to:

```js
window.MAFIAMIND_API_BASE_URL = "http://127.0.0.1:5000";
```

Restore the deployed URL before committing or deploying.

## Tests

Run the backend test suite from the repository root:

```powershell
python -m pytest -q
```

## API overview

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Backend health check |
| `POST` | `/api/new-game` | Creates a game and returns its initial public state |
| `POST` | `/api/move` | Validates a player move, advances the guard, and returns the updated state and event |

## Repository structure

```text
MafiaMind/
├── app.py                  # Flask API, game state, patrol and pursuit AI
├── requirements.txt        # Python dependencies
├── README.md
├── DEPLOYMENT.md
├── frontend/
│   ├── index.html          # Static game entry point
│   ├── app.js              # Phaser scene, controls, HUD and API client
│   ├── style.css           # Frontend styling
│   └── config.js            # Deployed API base URL
├── templates/
│   └── index.html          # Flask-served local game page
├── static/
│   ├── css/style.css
│   └── js/app.js
└── tests/
    └── test_game.py        # Backend/game logic tests
```

## Current limitations

- Game sessions are stored in the Flask process's in-memory `GAMES` dictionary. A backend restart clears active games, and multiple backend instances would not share game state. The current Render deployment is intended to run as a single instance.
- The map layout and loot spawn pool are predefined.
- The game is turn-based and single-player; it does not currently include persistent accounts, a database, or multiplayer.

## Project

Built as a computer engineering AI mini-project to demonstrate search algorithms and game AI in an interactive stealth game.

# MafiaMind — The Last Heist

MafiaMind is a single-player, turn-based stealth strategy game built with Python Flask, HTML, CSS, and vanilla JavaScript. The player controls a thief who must collect three valuables and reach the exit while avoiding an AI-controlled security guard.

## Gameplay

- The facility is a 7 × 7 grid with walls, three loot locations, a thief spawn, a guard spawn, and an exit.
- Move one tile per turn using WASD, arrow keys, the on-screen direction pad, or by clicking an adjacent tile.
- Collect all three valuables before reaching the exit.
- The hybrid security guard follows a patrol route while the thief is undetected. When the guard has a clear horizontal or vertical line of sight within three tiles, it switches to CHASE mode.
- In CHASE mode, the guard uses Minimax with Alpha-Beta Pruning to choose an interception move.
- Getting caught ends the heist. Escaping with all three valuables wins.

## AI implementation

The guard uses an adversarial search model:

- **MIN — Security guard:** selects a move that minimizes the thief's estimated chance of success.
- **MAX — Thief model:** predicts the thief's strongest possible next move, so the guard does not simply chase the current position.
- **Heuristic evaluation:** considers loot progress, distance to the nearest remaining loot, distance to the exit after collecting all loot, and distance from the guard.
- **Alpha-Beta Pruning:** stops exploring branches that cannot improve the current Minimax decision.
- **Decision metrics:** the interface displays evaluated nodes, pruning cutoffs, and skipped-node estimates from the search.

The guard uses a simple deterministic patrol while no detection has occurred. Minimax is used once the game enters chase mode. This keeps the game understandable while giving the AI a clear adversarial decision-making role.

## Tech stack

- Python 3.9+
- Flask
- HTML5, CSS3, vanilla JavaScript
- pytest

No external AI API or paid service is required.

## Run locally

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

Open http://127.0.0.1:5000.

If PowerShell blocks activation, use `.venv\Scripts\python.exe app.py` after installing requirements.

## Run tests

```powershell
python -m pytest tests/ -v
```

## Project structure

```text
mafiamind/
├── app.py
├── templates/
│   └── index.html
├── static/
│   ├── css/style.css
│   └── js/app.js
├── tests/test_game.py
├── requirements.txt
└── README.md
```

## Current scope and limitations

- The map layout is fixed; the three loot positions are selected from predefined safe locations.
- Detection currently uses a simple line-of-sight rule: same row or column, unobstructed by a wall, and within three tiles.
- Patrol movement is deterministic.
- Game sessions are stored in server memory. This is suitable for a local classroom demo, but not reliable across serverless instances or restarts. A persistent session store would be needed for robust public deployment.
- The heuristic and search depth are intentionally small for a fast, explainable classroom demonstration.

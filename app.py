from __future__ import annotations

import random
import os
from collections import deque
import uuid
from typing import Any

from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# Allow the separately hosted Vercel frontend to call this Render API.
ALLOWED_ORIGINS = {
    origin.strip().rstrip("/")
    for origin in os.environ.get(
        "FRONTEND_ORIGINS",
        "https://mafia-mind-six.vercel.app",
    ).split(",")
    if origin.strip()
}


@app.after_request
def add_cors_headers(response):
    origin = request.headers.get("Origin", "").rstrip("/")
    if origin in ALLOWED_ORIGINS:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Vary"] = "Origin"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response

SIZE = 7
WALLS = {(1, 1), (1, 2), (1, 4), (2, 4), (3, 1), (3, 2), (4, 2), (5, 4), (5, 5)}
START = (0, 0)
GUARD_START = (6, 6)
EXIT = (6, 0)
LOOT_SPAWNS = [(0, 5), (3, 4), (5, 1), (2, 6), (4, 5)]
MOVES = [(0, 1), (1, 0), (0, -1), (-1, 0)]
GAMES: dict[str, dict[str, Any]] = {}


def inside(p):
    return 0 <= p[0] < SIZE and 0 <= p[1] < SIZE


def neighbors(p, blocked=()):
    blocked = set(blocked)
    out = []
    for dr, dc in MOVES:
        q = (p[0] + dr, p[1] + dc)
        if inside(q) and q not in WALLS and q not in blocked:
            out.append(q)
    return out


def distance(a, b):
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


def line_of_sight(a, b):
    if distance(a, b) > 3:
        return False
    if a[0] == b[0]:
        step = 1 if b[1] > a[1] else -1
        return all((a[0], c) not in WALLS for c in range(a[1] + step, b[1], step))
    if a[1] == b[1]:
        step = 1 if b[0] > a[0] else -1
        return all((r, a[1]) not in WALLS for r in range(a[0] + step, b[0], step))
    return False


def flashlight_cells(guard, facing, walls=WALLS):
    """Return visible tiles in a short, widening forward flashlight beam."""
    dr, dc = facing
    side = (-dc, dr)
    cells = []
    for forward in range(1, 4):
        half_width = forward // 2
        for lateral in range(-half_width, half_width + 1):
            target = (guard[0] + dr * forward + side[0] * lateral,
                      guard[1] + dc * forward + side[1] * lateral)
            if not inside(target) or target in walls:
                continue
            # A wall anywhere along the direct grid ray blocks this tile.
            steps = max(abs(target[0] - guard[0]), abs(target[1] - guard[1]))
            blocked = False
            for step in range(1, steps):
                rr = round(guard[0] + (target[0] - guard[0]) * step / steps)
                cc = round(guard[1] + (target[1] - guard[1]) * step / steps)
                if (rr, cc) in walls:
                    blocked = True
                    break
            if not blocked:
                cells.append(target)
    return cells


def flashlight_detects(thief, guard, facing):
    return thief in flashlight_cells(guard, facing)


def new_game():
    loot = random.sample(LOOT_SPAWNS, 3)
    return {
        "id": str(uuid.uuid4()), "thief": START, "guard": GUARD_START,
        "loot": loot, "collected": [], "exit": EXIT, "turn": 0,
        "alert": False, "spotted": False, "flashlight_seen": False, "guard_mode": "PATROL", "guard_facing": (-1, 0),
        "patrol_visits": {GUARD_START: 1}, "patrol_target": None,
        "ended": False, "won": False, "last_ai": None,
        "metrics": {"evaluated_nodes": 0, "pruned_branches": 0, "pruned_nodes": 0},
    }


def public_state(g):
    return {
        "game_id": g["id"], "size": SIZE, "thief": list(g["thief"]),
        "guard": list(g["guard"]), "loot": [list(p) for p in g["loot"]],
        "collected": len(g["collected"]), "loot_total": 3,
        "exit": list(g["exit"]), "walls": [list(p) for p in sorted(WALLS)],
        "turn": g["turn"], "alert": g["alert"], "spotted": g.get("spotted", False), "guard_mode": g["guard_mode"],
        "guard_facing": list(g.get("guard_facing", (-1, 0))),
        "flashlight_cells": [list(p) for p in flashlight_cells(g["guard"], g.get("guard_facing", (-1, 0)))],
        "ended": g["ended"], "won": g["won"], "last_ai": g["last_ai"],
        "metrics": g["metrics"],
    }


def thief_score(thief, guard, loot, exit_pos):
    remaining = list(loot)
    nearest_loot = min((distance(thief, p) for p in remaining), default=0)
    loot_value = (3 - len(remaining)) * 45
    exit_distance = distance(thief, exit_pos)
    guard_distance = distance(thief, guard)
    return loot_value - nearest_loot * 4 - (exit_distance * 2 if not remaining else 0) + min(guard_distance, 6) * 3


def minimax_guard(thief, guard, loot, exit_pos, depth=3, alpha=float("-inf"), beta=float("inf"), maximizing=True, metrics=None):
    if metrics is None:
        metrics = {"evaluated_nodes": 0, "pruned_branches": 0, "pruned_nodes": 0}
    metrics["evaluated_nodes"] += 1
    if thief == guard:
        return -1000, None, metrics
    if depth == 0:
        return thief_score(thief, guard, loot, exit_pos), None, metrics
    if maximizing:
        best, choice = float("-inf"), None
        for move in neighbors(thief, (guard,)):
            value, _, _ = minimax_guard(move, guard, loot, exit_pos, depth - 1, alpha, beta, False, metrics)
            if value > best:
                best, choice = value, move
            alpha = max(alpha, best)
            if beta <= alpha:
                metrics["pruned_branches"] += 1
                metrics["pruned_nodes"] += max(0, len(neighbors(thief, (guard,))) - neighbors(thief, (guard,)).index(move) - 1)
                break
        return best, choice, metrics
    best, choice = float("inf"), None
    # The guard must be allowed to step onto the thief's tile: that is the capture move.
    # Only the thief's simulated moves exclude the guard's current tile.
    options = neighbors(guard)
    for move in options:
        value, _, _ = minimax_guard(thief, move, loot, exit_pos, depth - 1, alpha, beta, True, metrics)
        if value < best:
            best, choice = value, move
        beta = min(beta, best)
        if beta <= alpha:
            metrics["pruned_branches"] += 1
            metrics["pruned_nodes"] += max(0, len(options) - options.index(move) - 1)
            break
    return best, choice, metrics



def patrol_guard(g):
    """Run broad patrol sweeps between distant, under-visited areas."""
    start = g["guard"]
    visits = g.setdefault("patrol_visits", {start: 1})

    # Build shortest paths from the guard, keeping the thief's tile out of
    # patrol routes. A patrol should not capture unless the guard is alerted.
    queue = deque([(start, None, 0)])
    seen = {start}
    reachable = {}
    while queue:
        position, first_step, steps = queue.popleft()
        if position != start:
            reachable[position] = (first_step, steps)
        for nxt in neighbors(position, (g["thief"],)):
            if nxt not in seen:
                seen.add(nxt)
                queue.append((nxt, nxt if first_step is None else first_step, steps + 1))

    if not reachable:
        return start

    target = g.get("patrol_target")
    if target not in reachable:
        # Choose among distant, least-visited destinations across the whole
        # connected map, rather than repeatedly following one corridor.
        distant = [p for p, (_, steps) in reachable.items() if steps >= 3]
        pool = distant or list(reachable)
        least_seen = min(visits.get(p, 0) for p in pool)
        candidates = [p for p in pool if visits.get(p, 0) == least_seen]
        target = random.choice(candidates)
        g["patrol_target"] = target

    next_step, _ = reachable[target]
    visits[next_step] = visits.get(next_step, 0) + 1
    if next_step == target:
        visits[target] = visits.get(target, 0) + 1
        g["patrol_target"] = None
    return next_step


def update_flashlight_detection(g):
    """Register only a new sighting edge; re-arm after the thief leaves the beam."""
    detected = flashlight_detects(
        g["thief"], g["guard"], g.get("guard_facing", (-1, 0))
    )
    if detected and not g.get("flashlight_seen", False):
        g["spotted"] = True
    g["flashlight_seen"] = detected
    if detected:
        g["alert"] = True
        g["guard_mode"] = "CHASE"
    return detected


def guard_turn(g):
    update_flashlight_detection(g)
    if g["alert"]:
        g["guard_mode"] = "CHASE"
        _, move, metrics = minimax_guard(
            g["thief"], g["guard"], g["loot"], g["exit"], depth=3,
            maximizing=False,
        )
        if move is None:
            options = neighbors(g["guard"])
            move = min(options, key=lambda p: distance(p, g["thief"])) if options else g["guard"]
        g["metrics"] = metrics
        g["last_ai"] = {"mode": "CHASE", "decision": "Minimax interception", **metrics}
        old_guard = g["guard"]
        g["guard"] = move
        delta = (move[0] - old_guard[0], move[1] - old_guard[1])
        if delta != (0, 0):
            g["guard_facing"] = delta
        update_flashlight_detection(g)
    else:
        g["guard_mode"] = "PATROL"
        old_guard = g["guard"]
        g["guard"] = patrol_guard(g)
        delta = (g["guard"][0] - old_guard[0], g["guard"][1] - old_guard[1])
        if delta != (0, 0):
            g["guard_facing"] = delta
        update_flashlight_detection(g)
        g["last_ai"] = {"mode": "PATROL", "decision": "Dynamic facility sweep", "evaluated_nodes": 0, "pruned_branches": 0, "pruned_nodes": 0}


@app.get("/health")
def health():
    return jsonify({"status": "ok", "service": "mafiamind-api"})


@app.get("/")
def index():
    return render_template("index.html")


@app.post("/api/new-game")
def api_new_game():
    g = new_game()
    GAMES[g["id"]] = g
    return jsonify(public_state(g))


@app.post("/api/move")
def api_move():
    data = request.get_json(silent=True) or {}
    g = GAMES.get(data.get("game_id"))
    if not g:
        return jsonify({"error": "Game not found. Start a new heist."}), 404
    if g["ended"]:
        return jsonify({"error": "This heist is already over."}), 400
    try:
        target = (int(data["row"]), int(data["col"]))
    except (KeyError, TypeError, ValueError):
        return jsonify({"error": "Invalid move."}), 400
    if target not in neighbors(g["thief"]):
        return jsonify({"error": "You can only move one open tile at a time."}), 400

    g["thief"] = target
    g["spotted"] = False  # One-turn event for the client's detection animation.
    g["turn"] += 1
    event = "You moved through the facility."
    if target in g["loot"]:
        g["loot"].remove(target)
        g["collected"].append(target)
        event = f"Loot secured! {len(g['collected'])}/3 collected."
    if target == g["guard"]:
        g["ended"] = True
        g["won"] = False
        event = "Caught! The guard intercepted you."
    elif len(g["collected"]) == 3 and target == g["exit"]:
        g["ended"] = True
        g["won"] = True
        event = "Clean getaway! The heist is complete."
    else:
        guard_turn(g)
        if g["guard"] == g["thief"]:
            g["ended"] = True
            g["won"] = False
            event = "Caught! The guard intercepted you."
        elif g["spotted"]:
            event = "Security spotted you! The guard is now hunting you."
        elif len(g["collected"]) == 3 and g["thief"] == g["exit"]:
            g["ended"] = True
            g["won"] = True
            event = "Clean getaway! The heist is complete."
    return jsonify({"state": public_state(g), "event": event})


if __name__ == "__main__":
    app.run(debug=os.environ.get("FLASK_DEBUG", "false").lower() == "true", port=int(os.environ.get("PORT", "5000")))

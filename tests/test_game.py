import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

from app import (
    EXIT, GUARD_START, SIZE, WALLS, app, flashlight_cells, flashlight_detects, line_of_sight, minimax_guard,
    neighbors, new_game, patrol_guard, public_state,
)


def test_new_game_has_expected_board_and_three_loot_items():
    game = new_game()
    view = public_state(game)
    assert view["size"] == SIZE == 7
    assert len(view["loot"]) == 3
    assert view["thief"] == [0, 0]
    assert view["guard"] == list(GUARD_START)
    assert view["exit"] == list(EXIT)
    assert not view["ended"]


def test_player_can_only_move_to_adjacent_open_tile():
    client = app.test_client()
    game = client.post("/api/new-game").get_json()
    invalid = client.post("/api/move", json={"game_id": game["game_id"], "row": 1, "col": 1})
    assert invalid.status_code == 400
    valid = client.post("/api/move", json={"game_id": game["game_id"], "row": 0, "col": 1})
    assert valid.status_code == 200


def test_walls_are_not_walkable():
    assert (1, 1) in WALLS
    assert (1, 1) not in neighbors((0, 1))


def test_line_of_sight_requires_same_row_or_column_and_clear_path():
    assert line_of_sight((0, 0), (0, 2))
    assert not line_of_sight((0, 0), (2, 2))
    assert not line_of_sight((0, 0), (0, 4))


def test_hybrid_guard_starts_in_patrol_mode():
    client = app.test_client()
    game = client.post("/api/new-game").get_json()
    assert game["guard_mode"] == "PATROL"
    assert game["alert"] is False


def test_minimax_returns_valid_guard_move_and_metrics():
    game = new_game()
    metrics = {"evaluated_nodes": 0, "pruned_branches": 0, "pruned_nodes": 0}
    value, move, result = minimax_guard(
        game["thief"], game["guard"], game["loot"], game["exit"],
        depth=3, maximizing=False, metrics=metrics,
    )
    assert isinstance(value, (int, float))
    assert move in neighbors(game["guard"]) or move == game["thief"]
    assert result["evaluated_nodes"] > 0
    assert result["pruned_branches"] >= 0


def test_move_increments_turn_and_returns_ai_status():
    client = app.test_client()
    game = client.post("/api/new-game").get_json()
    result = client.post("/api/move", json={"game_id": game["game_id"], "row": 0, "col": 1})
    assert result.status_code == 200
    body = result.get_json()
    assert body["state"]["turn"] == 1
    assert body["state"]["last_ai"]["mode"] in {"PATROL", "CHASE"}


def test_unknown_game_is_rejected():
    client = app.test_client()
    result = client.post("/api/move", json={"game_id": "missing", "row": 0, "col": 1})
    assert result.status_code == 404


def test_game_cannot_be_moved_after_it_ends():
    client = app.test_client()
    game = client.post("/api/new-game").get_json()
    from app import GAMES
    GAMES[game["game_id"]]["ended"] = True
    result = client.post("/api/move", json={"game_id": game["game_id"], "row": 0, "col": 1})
    assert result.status_code == 400


def test_minimax_guard_can_capture_an_adjacent_thief():
    thief = (3, 3)
    guard = (3, 4)
    value, move, metrics = minimax_guard(
        thief, guard, [], EXIT, depth=1, maximizing=False,
    )
    assert move == thief
    assert value == -1000
    assert metrics["evaluated_nodes"] > 1



def test_dynamic_patrol_explores_beyond_the_old_fixed_route():
    game = new_game()
    visited = {game["guard"]}
    for _ in range(30):
        game["guard"] = patrol_guard(game)
        visited.add(game["guard"])
    old_route = {(6, 6), (6, 5), (6, 4), (5, 4), (4, 4), (4, 5), (4, 6), (5, 6)}
    assert visited - old_route
    assert not (visited & WALLS)
    assert all(0 <= r < SIZE and 0 <= c < SIZE for r, c in visited)



def test_patrol_selects_distant_targets_and_roams_beyond_starting_corridor():
    from app import patrol_guard

    game = new_game()
    visited = {game["guard"]}
    for _ in range(70):
        game["guard"] = patrol_guard(game)
        visited.add(game["guard"])

    # The guard should cover multiple map regions, not just its starting corner.
    assert any(r <= 2 for r, _ in visited)
    assert any(c <= 2 for _, c in visited)
    assert len(visited) >= 12
    assert not (visited & WALLS)


def test_flashlight_beam_faces_forward_and_widens():
    cells = flashlight_cells((3, 3), (0, 1), walls=())
    assert (3, 4) in cells
    assert (2, 5) in cells and (4, 5) in cells
    assert (3, 2) not in cells
    assert flashlight_detects((3, 4), (3, 3), (0, 1))
    assert not flashlight_detects((3, 2), (3, 3), (0, 1))


def test_flashlight_is_blocked_by_walls():
    assert (1, 4) not in flashlight_cells((1, 3), (0, 1))


def test_flashlight_detection_emits_one_turn_spotted_event():
    from app import GAMES, guard_turn

    client = app.test_client()
    game = client.post("/api/new-game").get_json()
    internal = GAMES[game["game_id"]]
    internal["thief"] = (5, 6)
    internal["guard"] = (6, 6)
    internal["guard_facing"] = (-1, 0)
    internal["alert"] = False
    internal["spotted"] = False

    guard_turn(internal)
    assert internal["spotted"] is True
    assert internal["alert"] is True
    assert public_state(internal)["spotted"] is True

    internal["spotted"] = False
    assert public_state(internal)["spotted"] is False



def test_flashlight_alert_retriggers_only_after_losing_and_regaining_sight():
    from app import update_flashlight_detection

    game = new_game()
    game["guard"] = (3, 3)
    game["guard_facing"] = (0, 1)
    game["thief"] = (3, 4)
    game["alert"] = False
    game["spotted"] = False
    game["flashlight_seen"] = False

    # Initial sighting fires the alert.
    assert update_flashlight_detection(game) is True
    assert game["spotted"] is True
    assert game["alert"] is True

    # Still in the beam: no second alert.
    game["spotted"] = False
    assert update_flashlight_detection(game) is True
    assert game["spotted"] is False

    # Escape the beam: re-arm the sighting trigger, but keep chase active.
    game["thief"] = (3, 2)
    assert update_flashlight_detection(game) is False
    assert game["flashlight_seen"] is False
    assert game["alert"] is True
    assert game["guard_mode"] == "CHASE"

    # Re-enter the beam: trigger a fresh alert.
    game["thief"] = (3, 4)
    assert update_flashlight_detection(game) is True
    assert game["spotted"] is True


def test_health_endpoint_is_available_for_render():
    response = app.test_client().get("/health")
    assert response.status_code == 200
    assert response.get_json()["status"] == "ok"


def test_api_allows_configured_vercel_origin():
    response = app.test_client().options(
        "/api/new-game",
        headers={"Origin": "https://mafia-mind-six.vercel.app"},
    )
    assert response.headers["Access-Control-Allow-Origin"] == "https://mafia-mind-six.vercel.app"
    assert "POST" in response.headers["Access-Control-Allow-Methods"]

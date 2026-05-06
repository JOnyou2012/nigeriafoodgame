from pathlib import Path

from app.config import load_catalog
from app.scoring import find_state_for_point, score_guess


PROJECT_ROOT = Path(__file__).resolve().parent.parent


def load_demo_catalog():
    return load_catalog(PROJECT_ROOT / "data", PROJECT_ROOT / "app" / "static")


def test_inside_state_is_marked_correct() -> None:
    catalog = load_demo_catalog()
    score = score_guess(catalog, ["ogun"], latitude=6.9, longitude=3.6)

    assert score.is_correct is True
    assert score.guessed_state_id == "ogun"
    assert score.points_earned >= 500


def test_outside_accepted_state_is_marked_incorrect() -> None:
    catalog = load_demo_catalog()
    score = score_guess(catalog, ["ogun"], latitude=11.4, longitude=8.6)

    assert score.is_correct is False
    assert score.guessed_state_id == "kano"
    assert score.correctness_bonus == 0


def test_state_lookup_returns_none_outside_demo_regions() -> None:
    catalog = load_demo_catalog()
    state_id, state_name = find_state_for_point(catalog, latitude=8.0, longitude=6.0)

    assert state_id is None
    assert state_name is None

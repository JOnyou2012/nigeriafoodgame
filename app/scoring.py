from __future__ import annotations

from dataclasses import dataclass
from math import atan2, cos, radians, sin, sqrt

from shapely.geometry import Point

from .config import QuizCatalog


@dataclass(frozen=True)
class GuessScore:
    guessed_state_id: str | None
    guessed_state_name: str | None
    accepted_state_ids: list[str]
    accepted_state_names: list[str]
    is_correct: bool
    distance_km: float
    correctness_bonus: int
    proximity_points: int
    points_earned: int


def score_guess(catalog: QuizCatalog, accepted_state_ids: list[str], latitude: float, longitude: float) -> GuessScore:
    guessed_state_id, guessed_state_name = find_state_for_point(catalog, latitude, longitude)
    is_correct = any(_state_contains(catalog, state_id, latitude, longitude) for state_id in accepted_state_ids)

    accepted_states = [catalog.states[state_id] for state_id in accepted_state_ids]
    distance_km = min(
        haversine_km(latitude, longitude, state.centroid_lat, state.centroid_lng)
        for state in accepted_states
    )

    correctness_bonus = 500 if is_correct else 0
    proximity_points = max(0, 500 - round(distance_km * 2))
    points_earned = max(1, correctness_bonus + proximity_points)

    return GuessScore(
        guessed_state_id=guessed_state_id,
        guessed_state_name=guessed_state_name,
        accepted_state_ids=accepted_state_ids,
        accepted_state_names=[state.name for state in accepted_states],
        is_correct=is_correct,
        distance_km=round(distance_km, 1),
        correctness_bonus=correctness_bonus,
        proximity_points=proximity_points,
        points_earned=points_earned,
    )


def find_state_for_point(catalog: QuizCatalog, latitude: float, longitude: float) -> tuple[str | None, str | None]:
    for state in catalog.states.values():
        if state.shape_obj.covers(Point(longitude, latitude)):
            return state.id, state.name
    return None, None


def _state_contains(catalog: QuizCatalog, state_id: str, latitude: float, longitude: float) -> bool:
    state = catalog.states[state_id]
    return state.shape_obj.covers(Point(longitude, latitude))


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    earth_radius_km = 6371.0

    lat1_rad = radians(lat1)
    lon1_rad = radians(lon1)
    lat2_rad = radians(lat2)
    lon2_rad = radians(lon2)

    delta_lat = lat2_rad - lat1_rad
    delta_lon = lon2_rad - lon1_rad

    a = sin(delta_lat / 2) ** 2 + cos(lat1_rad) * cos(lat2_rad) * sin(delta_lon / 2) ** 2
    c = 2 * atan2(sqrt(a), sqrt(1 - a))

    return earth_radius_km * c

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class FoodConfig(BaseModel):
    id: str
    title: str
    prompt: str
    image_path: str
    accepted_states: list[str]


class RoundView(BaseModel):
    round_id: str
    round_number: int
    total_rounds: int
    food_title: str
    prompt: str
    image_url: str


class SummaryRound(BaseModel):
    round_id: str
    food_title: str
    guessed_state: str | None
    accepted_states: list[str]
    is_correct: bool
    distance_km: float
    points_earned: int


class QuizSummary(BaseModel):
    total_rounds: int
    correct_rounds: int
    accuracy: float
    total_points: int
    rounds: list[SummaryRound]


class GuessRequest(BaseModel):
    round_id: str
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)


class ScoreResponse(BaseModel):
    round_id: str
    food_title: str
    guessed_state_id: str | None
    guessed_state: str | None
    accepted_state_ids: list[str]
    accepted_states: list[str]
    is_correct: bool
    distance_km: float
    correctness_bonus: int
    proximity_points: int
    points_earned: int
    total_points: int
    quiz_complete: bool


class ActiveRoundResponse(BaseModel):
    status: Literal["active"]
    round: RoundView


class FinishedRoundResponse(BaseModel):
    status: Literal["finished"]
    summary: QuizSummary


class GeoJsonFeatureCollection(BaseModel):
    type: Literal["FeatureCollection"]
    features: list[dict[str, Any]]

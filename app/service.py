from __future__ import annotations

from dataclasses import dataclass, field
from uuid import uuid4

from .config import QuizCatalog
from .models import GuessRequest, QuizSummary, RoundView, ScoreResponse, SummaryRound
from .scoring import score_guess


class SessionNotFoundError(ValueError):
    pass


class RoundMismatchError(ValueError):
    pass


class QuizFinishedError(ValueError):
    pass


@dataclass
class QuizSession:
    session_id: str
    current_index: int = 0
    total_points: int = 0
    results: list[SummaryRound] = field(default_factory=list)


class QuizService:
    def __init__(self, catalog: QuizCatalog) -> None:
        self.catalog = catalog
        self.sessions: dict[str, QuizSession] = {}

    def start_session(self) -> QuizSession:
        session = QuizSession(session_id=str(uuid4()))
        self.sessions[session.session_id] = session
        return session

    def get_round(self, session_id: str) -> RoundView | None:
        session = self._require_session(session_id)
        if session.current_index >= len(self.catalog.foods):
            return None

        food = self.catalog.foods[session.current_index]
        return RoundView(
            round_id=food.id,
            round_number=session.current_index + 1,
            total_rounds=len(self.catalog.foods),
            food_title=food.title,
            prompt=food.prompt,
            image_url=f"/static/{food.image_path}",
        )

    def submit_guess(self, session_id: str, guess: GuessRequest) -> ScoreResponse:
        session = self._require_session(session_id)
        round_view = self.get_round(session_id)
        if round_view is None:
            raise QuizFinishedError("Quiz is already complete")
        if guess.round_id != round_view.round_id:
            raise RoundMismatchError("Submitted round does not match the active round")

        food = self.catalog.foods[session.current_index]
        score = score_guess(self.catalog, food.accepted_states, guess.latitude, guess.longitude)

        summary_round = SummaryRound(
            round_id=food.id,
            food_title=food.title,
            guessed_state=score.guessed_state_name,
            accepted_states=score.accepted_state_names,
            is_correct=score.is_correct,
            distance_km=score.distance_km,
            points_earned=score.points_earned,
        )
        session.results.append(summary_round)
        session.total_points += score.points_earned
        session.current_index += 1

        return ScoreResponse(
            round_id=food.id,
            food_title=food.title,
            guessed_state_id=score.guessed_state_id,
            guessed_state=score.guessed_state_name,
            accepted_state_ids=score.accepted_state_ids,
            accepted_states=score.accepted_state_names,
            is_correct=score.is_correct,
            distance_km=score.distance_km,
            correctness_bonus=score.correctness_bonus,
            proximity_points=score.proximity_points,
            points_earned=score.points_earned,
            total_points=session.total_points,
            quiz_complete=session.current_index >= len(self.catalog.foods),
        )

    def summary(self, session_id: str) -> QuizSummary:
        session = self._require_session(session_id)
        correct_rounds = sum(1 for result in session.results if result.is_correct)
        total_rounds = len(self.catalog.foods)
        accuracy = round((correct_rounds / total_rounds) * 100, 1) if total_rounds else 0.0
        return QuizSummary(
            total_rounds=total_rounds,
            correct_rounds=correct_rounds,
            accuracy=accuracy,
            total_points=session.total_points,
            rounds=session.results,
        )

    def _require_session(self, session_id: str) -> QuizSession:
        session = self.sessions.get(session_id)
        if session is None:
            raise SessionNotFoundError(f"Unknown session: {session_id}")
        return session

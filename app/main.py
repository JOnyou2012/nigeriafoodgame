from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import load_catalog
from .models import ActiveRoundResponse, FinishedRoundResponse, GeoJsonFeatureCollection, GuessRequest, ScoreResponse
from .service import QuizFinishedError, QuizService, RoundMismatchError, SessionNotFoundError


PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"
STATIC_DIR = PROJECT_ROOT / "app" / "static"


@asynccontextmanager
async def lifespan(app: FastAPI):
    catalog = load_catalog(DATA_DIR, STATIC_DIR)
    app.state.catalog = catalog
    app.state.quiz_service = QuizService(catalog)
    yield


app = FastAPI(
    title="Nigerian Food GeoPin Quiz",
    description="Guess the origin state of Nigerian foods by dropping a map pin.",
    lifespan=lifespan,
)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/", include_in_schema=False)
async def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/states", response_model=GeoJsonFeatureCollection)
async def get_states() -> dict:
    return app.state.catalog.geojson


@app.post("/api/session/start")
async def start_session() -> dict[str, int | str]:
    session = app.state.quiz_service.start_session()
    return {"session_id": session.session_id, "total_rounds": len(app.state.catalog.foods)}


@app.get("/api/session/{session_id}/round", response_model=ActiveRoundResponse | FinishedRoundResponse)
async def get_round(session_id: str) -> dict:
    service: QuizService = app.state.quiz_service
    try:
        round_view = service.get_round(session_id)
    except SessionNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    if round_view is None:
        return {"status": "finished", "summary": service.summary(session_id).model_dump()}

    return {"status": "active", "round": round_view.model_dump()}


@app.post("/api/session/{session_id}/guess", response_model=ScoreResponse)
async def submit_guess(session_id: str, guess: GuessRequest) -> dict:
    service: QuizService = app.state.quiz_service
    try:
        result = service.submit_guess(session_id, guess)
    except SessionNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RoundMismatchError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except QuizFinishedError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    return result.model_dump()

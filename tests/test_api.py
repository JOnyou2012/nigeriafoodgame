from fastapi.testclient import TestClient

from app.main import app


def test_full_quiz_flow() -> None:
    guesses = {
        "suya": {"latitude": 11.4, "longitude": 8.6},
        "akara": {"latitude": 6.5, "longitude": 3.5},
        "puff-puff": {"latitude": 6.55, "longitude": 3.55},
        "kilishi": {"latitude": 11.8, "longitude": 13.1},
        "masa": {"latitude": 10.4, "longitude": 9.2},
        "roasted-corn": {"latitude": 6.45, "longitude": 3.3},
        "moin-moin": {"latitude": 8.1, "longitude": 3.9},
        "boli-and-fish": {"latitude": 4.8, "longitude": 7.1},
    }
    expected_rounds = list(guesses.keys())

    with TestClient(app) as client:
        start_payload = client.post("/api/session/start").json()
        session_id = start_payload["session_id"]
        assert start_payload["total_rounds"] == len(expected_rounds)

        for round_id in expected_rounds:
            current_round = client.get(f"/api/session/{session_id}/round").json()
            assert current_round["status"] == "active"
            assert current_round["round"]["round_id"] == round_id

            guess_payload = {"round_id": round_id, **guesses[round_id]}
            round_result = client.post(
                f"/api/session/{session_id}/guess",
                json=guess_payload,
            ).json()
            assert round_result["is_correct"] is True

        summary = client.get(f"/api/session/{session_id}/round").json()
        assert summary["status"] == "finished"
        assert summary["summary"]["correct_rounds"] == len(expected_rounds)
        assert summary["summary"]["total_rounds"] == len(expected_rounds)
        assert len(summary["summary"]["rounds"]) == len(expected_rounds)
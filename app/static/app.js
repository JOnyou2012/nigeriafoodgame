const appState = {
  sessionId: null,
  currentRound: null,
  score: 0,
  map: null,
  marker: null,
  selectedLatLng: null,
  stateFeatures: null,
  stateLayer: null,
};

const roundLabel = document.getElementById("roundLabel");
const scoreLabel = document.getElementById("scoreLabel");
const foodTitle = document.getElementById("foodTitle");
const foodPrompt = document.getElementById("foodPrompt");
const foodImage = document.getElementById("foodImage");
const selectionLabel = document.getElementById("selectionLabel");
const submitButton = document.getElementById("submitButton");
const nextButton = document.getElementById("nextButton");
const resultBody = document.getElementById("resultBody");

document.addEventListener("DOMContentLoaded", async () => {
  setupMap();
  wireActions();

  try {
    await loadStates();
    await startQuiz();
  } catch (error) {
    renderError(error.message);
  }
});

function wireActions() {
  submitButton.addEventListener("click", submitGuess);
  nextButton.addEventListener("click", () => loadRound().catch(error => renderError(error.message)));
  document.getElementById("restartButton").addEventListener("click", () => startQuiz().catch(error => renderError(error.message)));
}

function setupMap() {
  appState.map = L.map("map", {
    zoomControl: true,
    minZoom: 5,
    maxZoom: 10,
    maxBounds: [
      [3.0, 1.5],
      [14.6, 15.0],
    ],
  }).setView([9.05, 8.68], 6);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(appState.map);

  appState.map.on("click", (event) => {
    if (!appState.currentRound) {
      return;
    }

    placeMarker(event.latlng);
    selectionLabel.textContent = `Pinned at ${event.latlng.lat.toFixed(3)}, ${event.latlng.lng.toFixed(3)}`;
    submitButton.disabled = false;
  });
}

async function loadStates() {
  const response = await fetchJson("/api/states");
  appState.stateFeatures = response;
}

async function startQuiz() {
  const payload = await fetchJson("/api/session/start", { method: "POST" });
  appState.sessionId = payload.session_id;
  appState.score = 0;
  scoreLabel.textContent = "0";
  await loadRound();
}

async function loadRound() {
  clearMarker();
  resetRoundUi();

  const payload = await fetchJson(`/api/session/${appState.sessionId}/round`);
  if (payload.status === "finished") {
    appState.currentRound = null;
    renderSummary(payload.summary);
    return;
  }

  appState.currentRound = payload.round;
  roundLabel.textContent = `${payload.round.round_number} / ${payload.round.total_rounds}`;
  foodTitle.textContent = payload.round.food_title;
  foodPrompt.textContent = payload.round.prompt;
  foodImage.src = payload.round.image_url;
  foodImage.alt = payload.round.food_title;
  selectionLabel.textContent = "Click the map to place your pin, or submit directly to use the map center.";
  submitButton.disabled = false;
  resultBody.innerHTML = '<p class="muted">Your result will appear here after you submit a guess.</p>';
}

async function submitGuess() {
  if (!appState.currentRound) {
    return;
  }

  if (!appState.selectedLatLng) {
    const center = appState.map.getCenter();
    placeMarker(center);
  }

  submitButton.disabled = true;

  try {
    const payload = await fetchJson(`/api/session/${appState.sessionId}/guess`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        round_id: appState.currentRound.round_id,
        latitude: appState.selectedLatLng.lat,
        longitude: appState.selectedLatLng.lng,
      }),
    });

    appState.score = payload.total_points;
    scoreLabel.textContent = String(payload.total_points);
    renderResult(payload);
    paintAcceptedStates(payload.accepted_state_ids);
    appState.currentRound = null;
    nextButton.hidden = false;
    nextButton.textContent = payload.quiz_complete ? "See your results →" : "Next dish →";
  } catch (error) {
    submitButton.disabled = false;
    renderError(error.message);
  }
}

function placeMarker(latlng) {
  appState.selectedLatLng = latlng;
  if (!appState.marker) {
    appState.marker = L.marker(latlng).addTo(appState.map);
    return;
  }
  appState.marker.setLatLng(latlng);
}

function clearMarker() {
  appState.selectedLatLng = null;
  if (appState.marker) {
    appState.map.removeLayer(appState.marker);
    appState.marker = null;
  }
}

function resetRoundUi() {
  submitButton.disabled = true;
  nextButton.hidden = true;
  nextButton.textContent = "Next dish →";
  clearStateOverlay();
}

function clearStateOverlay() {
  if (appState.stateLayer) {
    appState.map.removeLayer(appState.stateLayer);
    appState.stateLayer = null;
  }
}

function paintAcceptedStates(acceptedStateIds) {
  if (!appState.stateFeatures) {
    return;
  }

  clearStateOverlay();

  appState.stateLayer = L.geoJSON(appState.stateFeatures, {
    style: (feature) => {
      const stateId = feature.properties.id;
      if (acceptedStateIds.includes(stateId)) {
        return { color: "#17483d", weight: 2, fillColor: "#53a37f", fillOpacity: 0.3 };
      }

      return { color: "#214f44", weight: 0, fillOpacity: 0 };
    },
    filter: (feature) => acceptedStateIds.includes(feature.properties.id),
  }).addTo(appState.map);
}

function renderResult(payload) {
  resultBody.innerHTML = `
    <div class="result-grid">
      <div class="result-pill">
        <span class="label">Verdict</span>
        <strong>${payload.is_correct ? "Correct" : "Not inside the accepted region"}</strong>
      </div>
      <div class="result-pill">
        <span class="label">Accepted State</span>
        <strong>${payload.accepted_states.join(", ")}</strong>
      </div>
      <div class="result-pill">
        <span class="label">Your State</span>
        <strong>${payload.guessed_state ?? "Outside demo regions"}</strong>
      </div>
      <div class="result-pill">
        <span class="label">Distance</span>
        <strong>${payload.distance_km} km</strong>
      </div>
      <div class="result-pill">
        <span class="label">Round Points</span>
        <strong>${payload.points_earned}</strong>
      </div>
      <div class="result-pill">
        <span class="label">Running Total</span>
        <strong>${payload.total_points}</strong>
      </div>
    </div>
  `;

  selectionLabel.textContent = payload.quiz_complete
    ? "Quiz finished. Review your score or restart."
    : "Round scored. Move to the next round when ready.";
}

function renderSummary(summary) {
  roundLabel.textContent = `${summary.total_rounds} / ${summary.total_rounds}`;
  foodTitle.textContent = "Quiz complete";
  foodPrompt.textContent = "Review your journey, then start a fresh game.";
  submitButton.disabled = true;
  nextButton.hidden = true;

  resultBody.innerHTML = `
    <div class="summary-grid">
      <div class="result-pill">
        <span class="label">Total Score</span>
        <strong>${summary.total_points}</strong>
      </div>
      <div class="result-pill">
        <span class="label">Correct Rounds</span>
        <strong>${summary.correct_rounds} / ${summary.total_rounds}</strong>
      </div>
      <div class="result-pill">
        <span class="label">Accuracy</span>
        <strong>${summary.accuracy}%</strong>
      </div>
    </div>
    <ol class="summary-list">
      ${summary.rounds
        .map(
          (round) => `<li><strong>${round.food_title}</strong>: ${round.is_correct ? "correct" : "miss"}, ${round.points_earned} pts, accepted ${round.accepted_states.join(", ")}, guessed ${round.guessed_state ?? "outside demo regions"}</li>`
        )
        .join("")}
    </ol>
  `;
  selectionLabel.textContent = "Quiz complete. Use “Start a fresh game” to explore again.";
  clearStateOverlay();
}

function renderError(message) {
  resultBody.replaceChildren();
  const error = document.createElement("p");
  error.textContent = `Unable to continue. ${message}`;
  resultBody.append(error);
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const payload = await response.json().catch(() => ({ detail: response.statusText }));
    throw new Error(payload.detail || "Request failed");
  }
  return response.json();
}


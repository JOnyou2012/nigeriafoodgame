from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from shapely.geometry import shape
from shapely.geometry.base import BaseGeometry

from .models import FoodConfig


@dataclass(frozen=True)
class StateRegionRecord:
    id: str
    name: str
    geometry: dict[str, Any]
    shape_obj: BaseGeometry
    centroid_lat: float
    centroid_lng: float


@dataclass(frozen=True)
class QuizCatalog:
    foods: list[FoodConfig]
    states: dict[str, StateRegionRecord]
    geojson: dict[str, Any]
    static_dir: Path


def load_catalog(data_dir: Path, static_dir: Path) -> QuizCatalog:
    foods = _load_foods(data_dir / "foods.json")
    states, geojson = _load_states(data_dir / "states.geojson")
    _validate_foods(foods, states, static_dir)
    return QuizCatalog(foods=foods, states=states, geojson=geojson, static_dir=static_dir)


def _load_foods(foods_path: Path) -> list[FoodConfig]:
    payload = json.loads(foods_path.read_text())
    if not isinstance(payload, list):
        raise ValueError("foods.json must contain a list of food definitions")
    return [FoodConfig.model_validate(item) for item in payload]


def _load_states(states_path: Path) -> tuple[dict[str, StateRegionRecord], dict[str, Any]]:
    payload = json.loads(states_path.read_text())
    if payload.get("type") != "FeatureCollection":
        raise ValueError("states.geojson must be a GeoJSON FeatureCollection")

    states: dict[str, StateRegionRecord] = {}
    normalized_features: list[dict[str, Any]] = []

    for feature in payload.get("features", []):
        properties = feature.get("properties", {})
        state_id = properties.get("id")
        state_name = properties.get("name")
        geometry = feature.get("geometry")

        if not state_id or not state_name or not geometry:
            raise ValueError("Each state feature must include properties.id, properties.name, and geometry")

        shape_obj = shape(geometry)
        if shape_obj.geom_type not in {"Polygon", "MultiPolygon"}:
            raise ValueError(f"State {state_id} must be a Polygon or MultiPolygon")

        centroid = shape_obj.centroid
        states[state_id] = StateRegionRecord(
            id=state_id,
            name=state_name,
            geometry=geometry,
            shape_obj=shape_obj,
            centroid_lat=centroid.y,
            centroid_lng=centroid.x,
        )
        normalized_features.append(
            {
                "type": "Feature",
                "properties": {"id": state_id, "name": state_name},
                "geometry": geometry,
            }
        )

    if not states:
        raise ValueError("states.geojson must define at least one state feature")

    return states, {"type": "FeatureCollection", "features": normalized_features}


def _validate_foods(foods: list[FoodConfig], states: dict[str, StateRegionRecord], static_dir: Path) -> None:
    if not foods:
        raise ValueError("foods.json must define at least one quiz round")

    seen_ids: set[str] = set()
    for food in foods:
        if food.id in seen_ids:
            raise ValueError(f"Duplicate food id found: {food.id}")
        seen_ids.add(food.id)

        image_path = static_dir / food.image_path
        if not image_path.exists():
            raise ValueError(f"Image not found for food {food.id}: {image_path}")

        if not food.accepted_states:
            raise ValueError(f"Food {food.id} must define at least one accepted state")

        for state_id in food.accepted_states:
            if state_id not in states:
                raise ValueError(f"Food {food.id} references unknown state: {state_id}")

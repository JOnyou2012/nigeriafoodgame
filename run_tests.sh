#!/bin/sh
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
CONDA_PREFIX_PATH=${CONDA_PREFIX_PATH:-/opt/anaconda3}

cd "$ROOT_DIR"

has_test_deps() {
  "$1" -c "import fastapi, pytest, shapely" >/dev/null 2>&1
}

if [ -n "${VIRTUAL_ENV:-}" ] && [ -x "$VIRTUAL_ENV/bin/python" ] && has_test_deps "$VIRTUAL_ENV/bin/python"; then
  exec "$VIRTUAL_ENV/bin/python" -m pytest tests/test_api.py tests/test_scoring.py
fi

if [ -x "$ROOT_DIR/.venv/bin/python" ] && has_test_deps "$ROOT_DIR/.venv/bin/python"; then
  exec "$ROOT_DIR/.venv/bin/python" -m pytest tests/test_api.py tests/test_scoring.py
fi

if [ -x /opt/anaconda3/bin/conda ] && [ -d "$CONDA_PREFIX_PATH" ] && /opt/anaconda3/bin/conda run -p "$CONDA_PREFIX_PATH" python -c "import fastapi, pytest, shapely" >/dev/null 2>&1; then
  exec /opt/anaconda3/bin/conda run -p "$CONDA_PREFIX_PATH" python -m pytest tests/test_api.py tests/test_scoring.py
fi

echo "No Python environment with the test dependencies was found."
if [ -x "$ROOT_DIR/.venv/bin/python" ]; then
  echo "Install them with:"
  echo "  $ROOT_DIR/.venv/bin/python -m pip install -r requirements.txt"
fi
exit 1

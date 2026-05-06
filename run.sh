#!/bin/sh
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
CONDA_PREFIX_PATH=${CONDA_PREFIX_PATH:-/opt/anaconda3}
HOST=127.0.0.1
PORT=9000
RELOAD=${RELOAD:-0}

cd "$ROOT_DIR"

has_app_deps() {
  "$1" -c "import fastapi, shapely, uvicorn" >/dev/null 2>&1
}

find_python_env() {
  if [ -n "${VIRTUAL_ENV:-}" ] && [ -x "$VIRTUAL_ENV/bin/python" ] && has_app_deps "$VIRTUAL_ENV/bin/python"; then
    PYTHON_MODE=direct
    PYTHON_BIN="$VIRTUAL_ENV/bin/python"
    PYTHON_LABEL="$VIRTUAL_ENV"
    return 0
  fi

  if [ -x "$ROOT_DIR/.venv/bin/python" ] && has_app_deps "$ROOT_DIR/.venv/bin/python"; then
    PYTHON_MODE=direct
    PYTHON_BIN="$ROOT_DIR/.venv/bin/python"
    PYTHON_LABEL="$ROOT_DIR/.venv"
    return 0
  fi

  if [ -x /opt/anaconda3/bin/conda ] && [ -d "$CONDA_PREFIX_PATH" ] && /opt/anaconda3/bin/conda run -p "$CONDA_PREFIX_PATH" python -c "import fastapi, shapely, uvicorn" >/dev/null 2>&1; then
    PYTHON_MODE=conda
    PYTHON_BIN=python
    PYTHON_LABEL="$CONDA_PREFIX_PATH"
    return 0
  fi

  if command -v python3 >/dev/null 2>&1; then
    PYTHON3_BIN=$(command -v python3)
    if has_app_deps "$PYTHON3_BIN"; then
      PYTHON_MODE=direct
      PYTHON_BIN="$PYTHON3_BIN"
      PYTHON_LABEL="$PYTHON3_BIN"
      return 0
    fi
  fi

  if command -v python >/dev/null 2>&1; then
    PYTHON_BIN_FALLBACK=$(command -v python)
    if has_app_deps "$PYTHON_BIN_FALLBACK"; then
      PYTHON_MODE=direct
      PYTHON_BIN="$PYTHON_BIN_FALLBACK"
      PYTHON_LABEL="$PYTHON_BIN_FALLBACK"
      return 0
    fi
  fi

  return 1
}

if ! find_python_env; then
  echo "No Python environment with fastapi, uvicorn, and shapely was found."
  if [ -x "$ROOT_DIR/.venv/bin/python" ]; then
    echo "Install dependencies into the local virtualenv with:"
    echo "  $ROOT_DIR/.venv/bin/python -m pip install -r requirements.txt"
  fi
  if [ -x /opt/anaconda3/bin/conda ] && [ -d "$CONDA_PREFIX_PATH" ]; then
    echo "Or install into the conda environment with:"
    echo "  /opt/anaconda3/bin/conda run -p $CONDA_PREFIX_PATH python -m pip install -r requirements.txt"
  fi
  exit 1
fi

echo "Using Python environment: $PYTHON_LABEL"
echo "Starting app at http://localhost:9000"

if [ "$PYTHON_MODE" = "conda" ]; then
  if [ "$RELOAD" = "1" ]; then
    exec /opt/anaconda3/bin/conda run -p "$CONDA_PREFIX_PATH" python -m uvicorn app.main:app --host "$HOST" --port "$PORT" --reload
  fi
  exec /opt/anaconda3/bin/conda run -p "$CONDA_PREFIX_PATH" python -m uvicorn app.main:app --host "$HOST" --port "$PORT"
fi

if [ "$RELOAD" = "1" ]; then
  exec "$PYTHON_BIN" -m uvicorn app.main:app --host "$HOST" --port "$PORT" --reload
fi

exec "$PYTHON_BIN" -m uvicorn app.main:app --host "$HOST" --port "$PORT"

import os
import sys
from pathlib import Path

if getattr(sys, "frozen", False):
    RESOURCE_DIR = Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent)).resolve()
    BASE_DIR = Path(sys.executable).resolve().parent
else:
    RESOURCE_DIR = Path(__file__).resolve().parent.parent
    BASE_DIR = RESOURCE_DIR

APP_DIR = RESOURCE_DIR / "app"
STATIC_DIR = APP_DIR / "static"
DATA_DIR = Path(os.environ.get("RECETARIO_DATA_DIR", str(BASE_DIR / "data"))).resolve()
BRANDING_DIR = DATA_DIR / "branding"
MEDIA_DIR = DATA_DIR / "media"
DB_PATH = DATA_DIR / "recetario.db"

for _d in (DATA_DIR, BRANDING_DIR, MEDIA_DIR):
    _d.mkdir(parents=True, exist_ok=True)

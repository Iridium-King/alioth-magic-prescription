import ctypes
import os
import re
from ctypes import wintypes
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field

from app.services.extractor_receta import parse_tratamiento_a_receta
from app.services.pdf_export import render_html_to_pdf

router = APIRouter(prefix="/api/documentos")


def _get_desktop_dir() -> Path:
    """Obtiene la ruta real del Escritorio en Windows (incluye redirección a OneDrive)."""
    if os.name == "nt":
        buf = ctypes.create_unicode_buffer(wintypes.MAX_PATH)
        rc = ctypes.windll.shell32.SHGetFolderPathW(None, 0x0010, None, 0, buf)
        if rc == 0 and buf.value and Path(buf.value).is_dir():
            return Path(buf.value)
    fallback = Path.home() / "Desktop"
    fallback.mkdir(parents=True, exist_ok=True)
    return fallback


def _safe_pdf_filename(raw_name: str) -> str:
    name = (raw_name or "Receta.pdf").strip()
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', " ", name)
    name = re.sub(r"\s+", " ", name).strip(" .")
    if not name:
        name = "Receta"
    if not name.lower().endswith(".pdf"):
        name += ".pdf"
    return name[:160]


def _unique_path(folder: Path, filename: str) -> Path:
    target = folder / filename
    if not target.exists():
        return target
    stem = target.stem
    suffix = target.suffix
    for i in range(2, 500):
        cand = folder / f"{stem} ({i}){suffix}"
        if not cand.exists():
            return cand
    return target


class ExtraerRecetaRequest(BaseModel):
    texto_nota: str = ""
    max_medicamentos: int = Field(default=20, ge=1, le=100)


class RenderPdfRequest(BaseModel):
    html: str
    paper: str = "carta"
    orientation: str = "portrait"
    filename: str = "receta.pdf"


@router.post("/extraer-receta")
def extraer_receta(payload: ExtraerRecetaRequest):
    return {"medicamentos": parse_tratamiento_a_receta(payload.texto_nota, max_items=payload.max_medicamentos)}


@router.post("/render-pdf")
def generar_pdf(payload: RenderPdfRequest):
    pdf_bytes = render_html_to_pdf(payload.html, paper=payload.paper, orientation=payload.orientation)
    safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", payload.filename or "receta.pdf")
    if not safe_name.lower().endswith(".pdf"):
        safe_name += ".pdf"
    disp = f'attachment; filename="{safe_name}"; filename*=UTF-8\'\'{quote(payload.filename or safe_name, safe="")}'
    return Response(content=pdf_bytes, media_type="application/pdf", headers={"Content-Disposition": disp})


@router.post("/guardar-escritorio-pdf")
def guardar_escritorio_pdf(payload: RenderPdfRequest):
    pdf_bytes = render_html_to_pdf(payload.html, paper=payload.paper, orientation=payload.orientation)
    desktop = _get_desktop_dir()
    filename = _safe_pdf_filename(payload.filename)
    target = _unique_path(desktop, filename)
    try:
        target.write_bytes(pdf_bytes)
    except OSError as exc:
        raise HTTPException(500, f"No se pudo guardar el PDF en el Escritorio: {exc}") from exc
    return {
        "ok": True,
        "nombre": target.name,
        "ruta": str(target),
        "bytes": len(pdf_bytes),
    }

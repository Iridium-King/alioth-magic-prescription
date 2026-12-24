import ctypes
import json
import os
from ctypes import wintypes
from datetime import datetime
from threading import Lock
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.db import get_conn, perfil_actual
from app.services import excel_fuentes

router = APIRouter(prefix="/api/excel")


class _OPENFILENAMEW(ctypes.Structure):
    _fields_ = [
        ("lStructSize", wintypes.DWORD),
        ("hwndOwner", wintypes.HWND),
        ("hInstance", wintypes.HINSTANCE),
        ("lpstrFilter", wintypes.LPCWSTR),
        ("lpstrCustomFilter", wintypes.LPWSTR),
        ("nMaxCustFilter", wintypes.DWORD),
        ("nFilterIndex", wintypes.DWORD),
        ("lpstrFile", wintypes.LPWSTR),
        ("nMaxFile", wintypes.DWORD),
        ("lpstrFileTitle", wintypes.LPWSTR),
        ("nMaxFileTitle", wintypes.DWORD),
        ("lpstrInitialDir", wintypes.LPCWSTR),
        ("lpstrTitle", wintypes.LPCWSTR),
        ("Flags", wintypes.DWORD),
        ("nFileOffset", wintypes.WORD),
        ("nFileExtension", wintypes.WORD),
        ("lpstrDefExt", wintypes.LPCWSTR),
        ("lCustData", wintypes.LPARAM),
        ("lpfnHook", ctypes.c_void_p),
        ("lpTemplateName", wintypes.LPCWSTR),
        ("pvReserved", ctypes.c_void_p),
        ("dwReserved", wintypes.DWORD),
        ("FlagsEx", wintypes.DWORD),
    ]


def _pick_excel_file_windows() -> str:
    """Abre el explorador nativo de Windows (comdlg32) para elegir un .xlsx/.xlsm."""
    buf = ctypes.create_unicode_buffer(1024)
    ofn = _OPENFILENAMEW()
    ofn.lStructSize = ctypes.sizeof(_OPENFILENAMEW)
    ofn.hwndOwner = ctypes.windll.user32.GetForegroundWindow()
    ofn.lpstrFilter = "Archivos Excel (*.xlsx;*.xlsm)\0*.xlsx;*.xlsm\0Todos los archivos (*.*)\0*.*\0\0"
    ofn.nFilterIndex = 1
    ofn.lpstrFile = ctypes.cast(buf, wintypes.LPWSTR)
    ofn.nMaxFile = 1024
    ofn.lpstrTitle = "Seleccionar archivo de Excel para autorellenado"
    # OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR
    ofn.Flags = 0x00001000 | 0x00000800 | 0x00000008
    if ctypes.windll.comdlg32.GetOpenFileNameW(ctypes.byref(ofn)):
        return buf.value
    return ""


@router.post("/elegir-archivo")
def elegir_archivo():
    if os.name != "nt":
        raise HTTPException(400, "El selector nativo está disponible solo en Windows.")
    ruta = _pick_excel_file_windows()
    return {"ruta": ruta, "cancelado": not bool(ruta)}


class ExcelFuentePayload(BaseModel):
    alias: str = Field(default="", max_length=120)
    ruta: str = Field(min_length=3, max_length=600)
    hojas: List[str] = Field(default_factory=list)
    fila_encabezado: int = Field(default=1, ge=1, le=50)
    mapeo: Dict[str, Any] = Field(default_factory=dict)
    activa: bool = True


class InspeccionarRequest(BaseModel):
    ruta: str


class InspeccionarHojaRequest(BaseModel):
    ruta: str
    hoja: str
    fila_encabezado: Optional[int] = None


def _row_to_dict(row) -> dict:
    item = dict(row)
    item["hojas"] = json.loads(item.pop("hojas_json") or "[]")
    item["mapeo"] = json.loads(item.pop("mapeo_json") or "{}")
    item["activa"] = bool(item["activa"])
    return item


_fuentes_lock = Lock()
_fuentes_activas = {}


def _cargar_fuentes():
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM excel_fuentes ORDER BY id DESC").fetchall()
    fuentes = [_row_to_dict(r) for r in rows]
    _fuentes_activas[perfil_actual.get()] = [f for f in fuentes if f["activa"]]
    return fuentes


def _invalidar_fuentes():
    with _fuentes_lock:
        _fuentes_activas.pop(perfil_actual.get(), None)
    excel_fuentes.limpiar_cache()


@router.get("/fuentes")
def listar_fuentes():
    with _fuentes_lock:
        return {"fuentes": _cargar_fuentes()}


@router.post("/fuentes")
def crear_fuente(payload: ExcelFuentePayload):
    now = datetime.now().isoformat(timespec="seconds")
    ruta = payload.ruta.strip().strip('"')
    try:
        excel_fuentes.inspeccionar_archivo(ruta)
    except Exception as exc:
        raise HTTPException(400, str(exc)) from exc
    alias = payload.alias.strip() or ruta.rsplit("\\", 1)[-1].rsplit("/", 1)[-1]
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO excel_fuentes (alias, ruta, hojas_json, fila_encabezado, mapeo_json, activa, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                alias,
                ruta,
                json.dumps(payload.hojas, ensure_ascii=False),
                payload.fila_encabezado,
                json.dumps(payload.mapeo, ensure_ascii=False),
                int(payload.activa),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM excel_fuentes WHERE id=?", (cur.lastrowid,)).fetchone()
    _invalidar_fuentes()
    return {"fuente": _row_to_dict(row)}


@router.put("/fuentes/{fuente_id}")
def actualizar_fuente(fuente_id: int, payload: ExcelFuentePayload):
    now = datetime.now().isoformat(timespec="seconds")
    ruta = payload.ruta.strip().strip('"')
    try:
        excel_fuentes.inspeccionar_archivo(ruta)
    except Exception as exc:
        raise HTTPException(400, str(exc)) from exc
    alias = payload.alias.strip() or ruta.rsplit("\\", 1)[-1].rsplit("/", 1)[-1]
    with get_conn() as conn:
        cur = conn.execute(
            """
            UPDATE excel_fuentes
            SET alias=?, ruta=?, hojas_json=?, fila_encabezado=?, mapeo_json=?, activa=?, updated_at=?
            WHERE id=?
            """,
            (
                alias,
                ruta,
                json.dumps(payload.hojas, ensure_ascii=False),
                payload.fila_encabezado,
                json.dumps(payload.mapeo, ensure_ascii=False),
                int(payload.activa),
                now,
                fuente_id,
            ),
        )
        if cur.rowcount == 0:
            raise HTTPException(404, "Vínculo de Excel no encontrado.")
        row = conn.execute("SELECT * FROM excel_fuentes WHERE id=?", (fuente_id,)).fetchone()
    _invalidar_fuentes()
    return {"fuente": _row_to_dict(row)}


@router.delete("/fuentes/{fuente_id}")
def eliminar_fuente(fuente_id: int):
    with get_conn() as conn:
        conn.execute("DELETE FROM excel_fuentes WHERE id=?", (fuente_id,))
    _invalidar_fuentes()
    return {"ok": True}


@router.post("/inspeccionar")
def inspeccionar(payload: InspeccionarRequest):
    try:
        return excel_fuentes.inspeccionar_archivo(payload.ruta)
    except Exception as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/hoja")
def inspeccionar_hoja(payload: InspeccionarHojaRequest):
    try:
        return excel_fuentes.inspeccionar_hoja(payload.ruta, payload.hoja, payload.fila_encabezado)
    except Exception as exc:
        raise HTTPException(400, str(exc)) from exc


def _activas():
    with _fuentes_lock:
        perfil = perfil_actual.get()
        if perfil not in _fuentes_activas:
            _cargar_fuentes()
        return _fuentes_activas[perfil]


@router.post("/preparar")
def preparar():
    return excel_fuentes.preparar_fuentes(_activas())


@router.post("/recargar")
def recargar_cache():
    _invalidar_fuentes()
    return {"ok": True, **preparar()}


@router.get("/buscar")
def buscar(q: str = "", limite: int = 20):
    return excel_fuentes.buscar_en_fuentes(_activas(), q, limite=max(1, min(50, limite)))

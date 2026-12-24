import json
from datetime import datetime
from typing import Any, Dict, List

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.db import get_conn

router = APIRouter(prefix="/api/recetas")


class RecetaSavePayload(BaseModel):
    folio: str = ""
    paciente_nombre: str = Field(default="", max_length=200)
    paciente_edad: str = Field(default="", max_length=60)
    paciente_alergias: str = Field(default="", max_length=300)
    paciente_peso: str = Field(default="", max_length=30)
    diagnostico_principal: str = Field(default="", max_length=400)
    diagnosticos_adicionales: List[str] = Field(default_factory=list)
    medicamentos: List[Dict[str, Any]] = Field(default_factory=list)
    cuidados: Dict[str, Any] = Field(default_factory=dict)


@router.get("")
def listar_recetas():
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM recetas_historial ORDER BY id DESC LIMIT 100"
        ).fetchall()
    result = []
    for r in rows:
        item = dict(r)
        item["diagnosticos_adicionales"] = json.loads(item.pop("diagnosticos_adicionales") or "[]")
        item["medicamentos"] = json.loads(item.pop("medicamentos_json") or "[]")
        item["cuidados"] = json.loads(item.pop("cuidados_json") or "{}")
        result.append(item)
    return {"recetas": result}


@router.post("")
def guardar_receta(payload: RecetaSavePayload):
    now = datetime.now().isoformat(timespec="seconds")
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO recetas_historial
            (folio, paciente_nombre, paciente_edad, paciente_alergias, paciente_peso,
             diagnostico_principal, diagnosticos_adicionales, medicamentos_json, cuidados_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.folio.strip(),
                payload.paciente_nombre.strip(),
                payload.paciente_edad.strip(),
                payload.paciente_alergias.strip(),
                payload.paciente_peso.strip(),
                payload.diagnostico_principal.strip(),
                json.dumps(payload.diagnosticos_adicionales, ensure_ascii=False),
                json.dumps(payload.medicamentos, ensure_ascii=False),
                json.dumps(payload.cuidados, ensure_ascii=False),
                now,
            ),
        )
    return {"id": cur.lastrowid, "ok": True}


@router.delete("/{receta_id}")
def eliminar_receta(receta_id: int):
    with get_conn() as conn:
        conn.execute("DELETE FROM recetas_historial WHERE id=?", (receta_id,))
    return {"ok": True}

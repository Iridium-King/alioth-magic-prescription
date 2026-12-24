from datetime import datetime
from typing import List, Optional, Union

from fastapi import APIRouter, Body, HTTPException, Response
from pydantic import BaseModel, Field

from app.db import get_conn, perfil_actual
from app.services import proveedores_ia as proveedores
from app.services.privacidad_ia import filtrar
from app.services.cotejo import cotejar_medicamentos
from app.services.medicamentos_ia import get_medication_tech_sheet, suggest_medication_regimen
from app.services.recetario_cuidados import sugerir_cuidados
from app.services.dictado_receta import estructurar_dictado

router = APIRouter(prefix="/api/ai")


class AjustesClave(BaseModel):
    modelo: str = ""
    alternos: str = ""
    prioridad: int = Field(default=1, ge=1)
    activa: bool = False
    respaldo: bool = False
    compartir: Optional[bool] = None


class AiKeyPayload(AjustesClave):
    provider: str
    api_key: str


def _ajustes(payload):
    modelo = payload.modelo.strip()
    alternos = list(dict.fromkeys(s.strip() for s in payload.alternos.split(",") if s.strip() and s.strip() != modelo))
    if payload.activa and not modelo:
        raise HTTPException(400, "Selecciona un modelo antes de activar la clave.")
    if any(not proveedores.modelo_valido(m) for m in [modelo, *alternos] if m):
        raise HTTPException(400, "Revisa los identificadores de los modelos.")
    return modelo, ",".join(alternos), payload.prioridad, int(payload.activa), int(payload.respaldo)


class ConsultaIA(BaseModel):
    autorizados: List[str] = Field(default_factory=list)


class AiSuggestMedRequest(ConsultaIA):
    medicamento: str = ""
    medicamentos: List[str] = Field(default_factory=list)
    paciente_id: Optional[int] = 1
    diagnostico_principal: Optional[str] = ""
    desde_receta: bool = False
    sexo: str = ""
    diagnosticos_adicionales: List[str] = Field(default_factory=list)
    diagnosticos: str = ""
    peso: str = ""
    edad_texto: str = ""
    alergias: str = ""


class AiCuidadosRequest(ConsultaIA):
    sexo: str = ""
    paciente_id: int = 1
    diagnosticos: str = ""
    diagnostico_principal: Optional[str] = None
    diagnosticos_adicionales: List[str] = Field(default_factory=list, max_length=50)
    medicamentos: List[str] = Field(default_factory=list, max_length=100)
    alergias: str = ""
    edad_texto: str = ""
    peso: str = ""


class AiDictadoRequest(ConsultaIA):
    dictado: str
    formato: str = "receta"
    sexo: str = ""
    edad_texto: str = ""
    peso: str = ""
    alergias: str = ""
    diagnostico_principal: str = ""


class AiTechSheetRequest(ConsultaIA):
    medicamento: str
    paciente_id: Optional[int] = 1


def _compartir(conn, clave_id, compartir):
    if compartir is True:
        conn.execute("""INSERT INTO ai_claves_compartidas(clave_id, modelo, alternos, prioridad)
                        SELECT id, modelo, alternos, prioridad FROM ai_api_keys WHERE id=?
                        ON CONFLICT(clave_id) DO NOTHING""", (clave_id,))
    elif compartir is False:
        conn.execute("DELETE FROM ai_claves_compartidas WHERE clave_id=?", (clave_id,))


@router.get("/keys")
def listar_claves(response: Response = None):
    if response is not None:
        response.headers["Cache-Control"] = "no-store"
    keys = proveedores.claves_disponibles()
    for k in keys:
        k["modelo"] = k["modelo"] or proveedores.PREVIOS.get(k["provider"], "")
    return {"keys": keys, "compartir_entre_perfiles": True, "proveedores": {k: v[0] for k, v in proveedores.PROVEEDORES.items()}}


@router.post("/keys")
def agregar_clave(payload: AiKeyPayload):
    clave = payload.api_key.strip()
    if payload.provider not in proveedores.PROVEEDORES or len(clave) < 8 or not clave.isascii() or not clave.isprintable() or " " in clave:
        raise HTTPException(400, "Verifica el proveedor y la clave.")
    with get_conn() as conn:
        if conn.execute("SELECT 1 FROM ai_api_keys WHERE provider=? AND api_key=?", (payload.provider, clave)).fetchone():
            raise HTTPException(409, "Esta clave ya está guardada. Puedes agregarle otros modelos.")
        cur = conn.execute(
            """INSERT INTO ai_api_keys(provider, api_key, modelo, alternos, prioridad, activa, respaldo, created_at)
               VALUES (?,?,?,?,?,?,?,?)""",
            (payload.provider, clave, *_ajustes(payload), datetime.now().isoformat(timespec="seconds")),
        )
        _compartir(conn, cur.lastrowid, payload.compartir)
    return {"id": cur.lastrowid, "ok": True}


@router.put("/keys/{key_id}")
def configurar_clave(key_id: int, payload: AjustesClave):
    recibida = key_id < 0
    if recibida and payload.compartir:
        raise HTTPException(403, "Solo el perfil de origen puede compartir la clave.")
    perfil = proveedores.otro_perfil() if recibida else perfil_actual.get()
    tabla = "ai_claves_compartidas" if recibida else "ai_api_keys"
    with get_conn(perfil=perfil) as conn:
        if not conn.execute(f"""UPDATE {tabla} SET modelo=?, alternos=?, prioridad=?, activa=?, respaldo=?
                             WHERE id=?""", (*_ajustes(payload), abs(key_id))).rowcount:
            raise HTTPException(404, "Clave no disponible. Actualiza la configuración de IA.")
        if not recibida:
            _compartir(conn, key_id, payload.compartir)
    return {"ok": True}


@router.post("/keys/{key_id}/modelos")
def consultar_modelos(key_id: int):
    try:
        return proveedores.catalogo(_clave(key_id))
    except proveedores.ErrorIA as exc:
        raise HTTPException(400, str(exc)) from None


def _clave(key_id):
    filas = proveedores.claves_disponibles(clave_id=key_id)
    if not filas:
        raise HTTPException(404, "Clave no disponible. Actualiza la configuración de IA.")
    return filas[0]


@router.post("/keys/{key_id}/probar")
def probar_clave(key_id: int, modelo: str = Body(embed=True)):
    try:
        return {"estado": proveedores.comprobar(_clave(key_id), modelo.strip())}
    except proveedores.ErrorIA as exc:
        raise HTTPException(400, str(exc)) from None


@router.post("/preparar")
def preparar(datos: dict = Body(...)):
    try:
        return {"datos": filtrar(datos),
                "destinos": list(dict.fromkeys(proveedores.PROVEEDORES[r["provider"]][0]
                                                for r in proveedores._get_active_keys()))}
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from None


@router.delete("/keys/{key_id}")
def eliminar_clave(key_id: int):
    if key_id < 0:
        raise HTTPException(403, "Solo el perfil de origen puede eliminar esta clave. Puedes desactivarla aquí.")
    with get_conn() as conn:
        conn.execute("DELETE FROM ai_api_keys WHERE id=?", (key_id,))
    return {"ok": True}


class ListaRevision(BaseModel):
    medicamentos: List[str]
    alergias: str = ""


@router.post("/calculos/{paciente_id}/cotejo")
def cotejo(paciente_id: int, medicamentos: Union[ListaRevision, List[str]] = Body(...)):
    datos = medicamentos if isinstance(medicamentos, ListaRevision) else ListaRevision(medicamentos=medicamentos)
    return cotejar_medicamentos(datos.medicamentos, alergias=datos.alergias, paciente_id=paciente_id, usuario_id=1)


@router.get("/diagnosticos-receta/{paciente_id}")
def diagnosticos_receta(paciente_id: int):
    return {"paciente_id": paciente_id, "activos": [], "registrados": []}


@router.post("/sugerir-medicamento")
def sugerir_medicamento(payload: AiSuggestMedRequest):
    try:
        return suggest_medication_regimen(
            medicamento=payload.medicamento,
            medicamentos=payload.medicamentos,
            autorizados=payload.autorizados,
            diagnosticos=payload.diagnosticos,
            diagnosticos_adicionales=payload.diagnosticos_adicionales,
            sexo=payload.sexo,
            diagnostico_principal=payload.diagnostico_principal or "",
            peso=payload.peso,
            edad_texto=payload.edad_texto,
            alergias=payload.alergias,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/ficha-medicamento")
def ficha_medicamento(payload: AiTechSheetRequest):
    try:
        return get_medication_tech_sheet(payload.medicamento, autorizados=payload.autorizados)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/cuidados-receta")
def cuidados_receta(payload: AiCuidadosRequest):
    if any(not m.strip() or len(m) > 4000 for m in payload.medicamentos):
        raise HTTPException(400, "Revisa la lista de medicamentos.")
    try:
        principal = payload.diagnostico_principal if payload.diagnostico_principal is not None else payload.diagnosticos
        ctx = {"sexo": payload.sexo, "edad": payload.edad_texto, "peso": payload.peso, "alergias": payload.alergias}
        return sugerir_cuidados(principal, payload.medicamentos, payload.diagnosticos_adicionales,
                                contexto=ctx, autorizados=payload.autorizados)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/dictado-receta")
def dictado_receta(payload: AiDictadoRequest):
    try:
        ctx = {
            "sexo": payload.sexo,
            "edad_texto": payload.edad_texto,
            "peso": payload.peso,
            "alergias": payload.alergias,
            "diagnostico_principal": payload.diagnostico_principal,
        }
        return estructurar_dictado(
            dictado=payload.dictado,
            formato=payload.formato,
            contexto=ctx,
            autorizados=payload.autorizados,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc

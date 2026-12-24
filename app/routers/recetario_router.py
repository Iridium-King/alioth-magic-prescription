import base64
import json
import sqlite3
from urllib.parse import urlsplit
from datetime import datetime
from typing import Annotated, Literal, Optional

from fastapi import APIRouter, Body, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field, model_validator
from starlette.concurrency import run_in_threadpool

from app import VERSION_ARMADOR
from app.db import get_conn, get_perfil, perfil_actual
from app.services import logotipos, recetario_personal

router = APIRouter()
MEDICO_ID = 1


class PerfilPayload(BaseModel):
    prefijo: str = Field(default="Dr.", max_length=30)
    nombre: str = Field(default="", max_length=160)
    especialidad: str = Field(default="", max_length=160)
    cedula: str = Field(default="", max_length=60)
    telefono: str = Field(default="", max_length=60)
    correo: str = Field(default="", max_length=160)
    direccion: str = Field(default="", max_length=400)
    formacion: str = Field(default="", max_length=1000)


class PreferenciasPayload(BaseModel):
    mostrar_qr: bool = True
    mostrar_folio: Optional[bool] = None


class Efecto(BaseModel):
    tono: Literal["color", "gris", "bn"] = "color"
    quitar: bool = False
    tolerancia: int = Field(35, ge=0, le=150)


class RecorteLogo(BaseModel):
    izq: int = Field(0, ge=0, lt=100)
    der: int = Field(0, ge=0, lt=100)
    sup: int = Field(0, ge=0, lt=100)
    inf: int = Field(0, ge=0, lt=100)

    @model_validator(mode="after")
    def area_visible(self):
        if self.izq + self.der >= 100 or self.sup + self.inf >= 100:
            raise ValueError("El recorte debe dejar una parte visible del logotipo.")
        return self


class Sombra(BaseModel):
    color: str = Field("#102039", pattern=r"^#[0-9a-fA-F]{6}$")
    opacidad: int = Field(45, ge=0, le=100)
    desenfoque: int = Field(4, ge=0, le=30)
    x: int = Field(2, ge=-30, le=30)
    y: int = Field(3, ge=-30, le=30)


class ImagenConSombra(Efecto):
    sombra: Optional[Sombra] = None


class Logotipo(ImagenConSombra):
    escala: int = Field(100, ge=1, le=200)
    recorte: Optional[RecorteLogo] = None


class Posicion(BaseModel):
    x: float = Field(50, ge=0, le=100, allow_inf_nan=False)
    y: float = Field(50, ge=0, le=100, allow_inf_nan=False)
    tamano: float = Field(40, ge=5, le=100, allow_inf_nan=False)


Destino = Literal["no", "captura", "inicio", "fin", "libre"]


FormaBarra = Literal["tema", "recta", "redonda", "capsula", "diagonal", "marco", "linea", "texto"]


SeccionTexto = Literal[
    "titulo", "subtitulo", "direccion", "paciente", "edad", "sexo", "fecha", "diagnostico", "vitales", "somato",
    "medicamentos", "indicaciones", "alarmas", "resumen", "tratamiento", "recomendaciones",
    "medico", "cedula", "telefono", "correo", "formacion", "leyenda", "folio",
]


class Fuente(BaseModel):
    familia: Optional[Literal["Arial", "Calibri", "Cambria", "Courier New", "Georgia", "Segoe UI",
                              "Tahoma", "Times New Roman", "Trebuchet MS", "Verdana"]] = None
    tamano: Optional[float] = Field(None, ge=6, le=32, allow_inf_nan=False)
    color: Optional[str] = Field(None, pattern=r"^#[0-9a-fA-F]{6}$")
    negrita: Optional[bool] = None
    alineacion: Optional[Literal["left", "center", "right", "justify"]] = None
    cursiva: Optional[bool] = None
    subrayado: Optional[bool] = None
    mayusculas: Optional[bool] = None


class ImagenFranja(BaseModel):
    modo: Literal["completo", "franja"] = "completo"
    src: str = Field(min_length=1)


class EstiloReceta(BaseModel):
    imagenEncabezado: Optional[ImagenFranja] = None
    imagenPie: Optional[ImagenFranja] = None
    giroFirma: int = Field(default=0, ge=-180, le=180)
    firmaLibre: bool = False
    mostrarSexo: bool = False
    tipografia: dict[SeccionTexto, dict[Literal["titulo", "texto", "dosis", "duracion"], Fuente]] = Field(default_factory=dict)
    encabezado: Literal["original", "clasico", "linea", "derecha", "capsula", "cinta", "marco", "bloque"] = "original"
    titulo: str = Field("", max_length=70)
    subtitulo: str = Field("", max_length=90)
    formas: dict[Literal["titulo", "subtitulo", "direccion"], FormaBarra] = Field(default_factory=dict)
    ocultar: dict[Literal["diagnostico", "indicaciones", "alarmas", "contacto"], bool] = Field(default_factory=dict)
    usarLogo2: bool = False
    logo2: Logotipo = Field(default_factory=Logotipo)
    direccion: str = Field("", max_length=240)
    colores: dict[Literal["titulo", "subtitulo", "direccion", "paciente", "edad", "sexo", "fecha", "diagnostico", "folio", "medicamentos", "indicaciones",
                          "alarmas", "resumen", "tratamiento", "recomendaciones", "vitales", "somato", "contacto"], Annotated[str, Field(pattern=r"^#[0-9a-fA-F]{6}$")]] = Field(default_factory=dict)
    logo: Logotipo = Field(default_factory=Logotipo)
    firma: Efecto = Field(default_factory=Efecto)
    agua: ImagenConSombra = Field(default_factory=ImagenConSombra)
    posFirma: Optional[Posicion] = None
    posAgua: Optional[Posicion] = None
    opacidad: Optional[int] = Field(None, ge=5, le=60)
    vitales: Destino = "no"
    somato: Destino = "no"
    posVitales: Optional[Posicion] = None
    posSomato: Optional[Posicion] = None


class RecursosDiseno(BaseModel):
    logo: Optional[str] = None
    agua: Optional[str] = None
    opacidad: float = Field(0.12, ge=0.05, le=0.6)
    tamano: int = Field(55, ge=20, le=100)


class Diseno(BaseModel):
    recursos: Optional[RecursosDiseno] = None
    sin_plantilla: bool = False
    logoSecundario: str = ""
    base: EstiloReceta
    receta: Optional[EstiloReceta] = None
    resumen: Optional[EstiloReceta] = None


class VerificacionQR(BaseModel):
    activa: bool = False
    url: str = ""

    @model_validator(mode="after")
    def comprobar(self):
        self.url = self.url.strip()
        if not self.url and not self.activa:
            return self
        error = "Usa una URL HTTPS con {folio} en la ruta o la consulta, sin credenciales."
        try:
            partes = urlsplit(self.url)
            port = partes.port
        except ValueError:
            raise ValueError(error)
        if (partes.scheme != "https" or not partes.hostname or partes.username is not None
                or port == 0 or "\\" in self.url or any(c.isspace() for c in self.url)
                or self.url.count("{folio}") != 1 or "{folio}" not in partes.path + partes.query
                or "{" in self.url.replace("{folio}", "") or "}" in self.url.replace("{folio}", "")):
            raise ValueError(error)
        return self


class Titular(BaseModel):
    medico: PerfilPayload
    firma: str


class ArmadorPayload(Diseno):
    titular: Optional[Titular] = None
    verificacion: Optional[VerificacionQR] = None


def _normalizar_diseno(payload: Diseno):
    def imagen(src, tamano=(480, 240)):
        if not src:
            return ""
        try:
            raw = base64.b64decode(src.partition(",")[2], validate=True)
            return logotipos.normalizar(raw, tamano)
        except ValueError as exc:
            raise HTTPException(400, "Usa una imagen PNG, JPG o WebP válida.") from exc

    data = payload.model_dump(exclude_none=True, exclude={"titular"})
    for formato in ("base", "receta", "resumen"):
        estilo = data.get(formato, {})
        for clave in ("imagenEncabezado", "imagenPie"):
            if clave in estilo:
                estilo[clave]["src"] = imagen(estilo[clave]["src"], (2000, 400))
    data["logoSecundario"] = imagen(data["logoSecundario"])
    recursos = data.get("recursos", {})
    if "logo" in recursos:
        recursos["logo"] = imagen(recursos["logo"])
    if "agua" in recursos:
        recursos["agua"] = imagen(recursos["agua"], (1200, 1200))
    return data


@router.put("/api/armador")
def guardar_armador(payload: ArmadorPayload):
    data = _normalizar_diseno(payload)
    with get_conn() as conn:
        if payload.titular:
            titular = _titular(conn, payload.titular)
            _guardar_medico(conn, payload.titular.medico)
            if titular["firma"]:
                conn.execute("INSERT OR REPLACE INTO firmas_recetario(medico_id, imagen) VALUES (?, ?)",
                             (MEDICO_ID, titular["firma"]))
            else:
                conn.execute("DELETE FROM firmas_recetario WHERE medico_id=?", (MEDICO_ID,))
        conn.execute("INSERT OR REPLACE INTO config_sistema (clave, valor) VALUES ('armador', ?)", (json.dumps(data),))
    return data


class PlantillaDiseno(BaseModel):
    nombre: str
    diseno: Diseno
    titular: Optional[Titular] = None


def _titular(conn, titular):
    if titular is None:
        fila = conn.execute("SELECT imagen FROM firmas_recetario WHERE medico_id=?", (MEDICO_ID,)).fetchone()
        return {"medico": PerfilPayload(**get_perfil(conn)).model_dump(), "firma": fila[0] if fila else ""}
    data = titular.model_dump()
    if titular.firma:
        try:
            firma = base64.b64decode(titular.firma.partition(",")[2], validate=True)
            data["firma"] = logotipos.normalizar(firma)
        except ValueError as exc:
            raise HTTPException(400, "No se pudo leer la firma de la plantilla.") from exc
    return data


@router.get("/api/armador/plantillas")
def listar_plantillas():
    with get_conn() as conn:
        return [dict(row) for row in conn.execute(
            "SELECT id, nombre FROM plantillas_diseno ORDER BY nombre COLLATE NOCASE"
        )]


@router.get("/api/armador/plantillas/{identificador}")
def leer_plantilla(identificador: int, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    with get_conn() as conn:
        row = conn.execute("SELECT contenido FROM plantillas_diseno WHERE id=?", (identificador,)).fetchone()
    if not row:
        raise HTTPException(404, "La plantilla ya no existe en este perfil.")
    return json.loads(row[0])


@router.post("/api/armador/plantillas")
def crear_plantilla(payload: PlantillaDiseno):
    return _guardar_plantilla(payload)


@router.put("/api/armador/plantillas/{identificador}")
def actualizar_plantilla(payload: PlantillaDiseno, identificador: int):
    return _guardar_plantilla(payload, identificador)


def _guardar_plantilla(payload: PlantillaDiseno, identificador: Optional[int] = None):
    nombre = payload.nombre.strip()
    if not nombre:
        raise HTTPException(400, "Escribe un nombre para la plantilla.")
    diseno = _normalizar_diseno(payload.diseno)
    with get_conn() as conn:
        contenido = json.dumps({"diseno": diseno, "titular": _titular(conn, payload.titular)})
        try:
            if identificador is None:
                identificador = conn.execute(
                    "INSERT INTO plantillas_diseno(nombre, contenido) VALUES (?,?)", (nombre, contenido)
                ).lastrowid
            elif not conn.execute(
                "UPDATE plantillas_diseno SET nombre=?, contenido=? WHERE id=?", (nombre, contenido, identificador)
            ).rowcount:
                raise HTTPException(404, "La plantilla ya no existe en este perfil.")
        except sqlite3.IntegrityError as exc:
            raise HTTPException(409, "Ya existe una plantilla con ese nombre en este perfil.") from exc
    return {"id": identificador, "nombre": nombre}


@router.delete("/api/armador/plantillas/{identificador}")
def borrar_plantilla(identificador: int):
    with get_conn() as conn:
        conn.execute("DELETE FROM plantillas_diseno WHERE id=?", (identificador,))
    return {"ok": True}


class MarcaAguaUpdate(BaseModel):
    opacidad: float = Field(default=0.12, ge=0.05, le=0.6)
    tamano: int = Field(default=55, ge=20, le=100)


async def _leer_imagen(file: UploadFile, tamano=(480, 240)) -> str:
    try:
        return await run_in_threadpool(logotipos.normalizar, file.file, tamano)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


def _leer_marca_agua(conn) -> dict:
    row = conn.execute("SELECT valor FROM config_sistema WHERE clave='marca_agua'").fetchone()
    if not row or not row[0]:
        return {"imagen": "", "opacidad": 0.12, "tamano": 55}
    try:
        data = json.loads(row[0])
        return {
            "imagen": str(data.get("imagen") or ""),
            "opacidad": max(0.05, min(0.6, float(data.get("opacidad", 0.12)))),
            "tamano": max(20, min(100, int(data.get("tamano", 55)))),
        }
    except (ValueError, TypeError):
        return {"imagen": "", "opacidad": 0.12, "tamano": 55}


def _guardar_marca_agua(conn, data: dict) -> dict:
    clean = {
        "imagen": str(data.get("imagen") or ""),
        "opacidad": round(max(0.05, min(0.6, float(data.get("opacidad", 0.12)))), 2),
        "tamano": max(20, min(100, int(data.get("tamano", 55)))),
    }
    conn.execute(
        "INSERT OR REPLACE INTO config_sistema (clave, valor) VALUES ('marca_agua', ?)",
        (json.dumps(clean),),
    )
    return clean


@router.get("/api/auth/marca-agua")
def obtener_marca_agua():
    with get_conn() as conn:
        return _leer_marca_agua(conn)


@router.post("/api/auth/marca-agua")
async def subir_marca_agua(
    file: UploadFile = File(...),
    opacidad: float = Form(0.12),
    tamano: int = Form(55),
):
    imagen = await _leer_imagen(file, (1200, 1200))
    with get_conn() as conn:
        return _guardar_marca_agua(conn, {"imagen": imagen, "opacidad": opacidad, "tamano": tamano})


@router.put("/api/auth/marca-agua")
def ajustar_marca_agua(payload: MarcaAguaUpdate):
    with get_conn() as conn:
        actual = _leer_marca_agua(conn)
        return _guardar_marca_agua(conn, {"imagen": actual["imagen"], "opacidad": payload.opacidad, "tamano": payload.tamano})


@router.delete("/api/auth/marca-agua")
def quitar_marca_agua():
    with get_conn() as conn:
        actual = _leer_marca_agua(conn)
        return _guardar_marca_agua(conn, {"imagen": "", "opacidad": actual["opacidad"], "tamano": actual["tamano"]})


@router.get("/api/perfil")
def leer_perfil():
    with get_conn() as conn:
        perfil = get_perfil(conn)
        logo = logotipos.personal(conn, MEDICO_ID)
        firma_row = conn.execute("SELECT imagen FROM firmas_recetario WHERE medico_id=?", (MEDICO_ID,)).fetchone()
        preferencias = dict(conn.execute(
            "SELECT clave, valor FROM config_sistema WHERE clave IN ('mostrar_qr','mostrar_folio')"
        ))
        qr = preferencias.get("mostrar_qr", "1")
        marca_agua = _leer_marca_agua(conn)
        plantilla = recetario_personal.leer(MEDICO_ID)
        armador = conn.execute("SELECT valor FROM config_sistema WHERE clave='armador'").fetchone()
    return {
        "perfil_recetario": perfil_actual.get(),
        "version_armador": VERSION_ARMADOR,
        "armador": json.loads(armador[0]) if armador else {},
        "user": perfil,
        "logo": logo,
        "tiene_firma": bool(firma_row and firma_row[0]),
        "mostrar_qr": qr != "0",
        "mostrar_folio": preferencias.get("mostrar_folio", qr) != "0",
        "marca_agua": marca_agua,
        "tiene_plantilla": bool(plantilla),
        "plantilla_nombre": plantilla.get("nombre", "") if plantilla else "",
        "plantilla_hoja": plantilla.get("hoja", "") if plantilla else "",
        "branding": {
            "perfil_id": "consultorio_privado",
            "logos_por_perfil": {"consultorio_privado": {"formatos": "medico", "portal": "medico"}},
        },
    }


@router.put("/api/preferencias")
def guardar_preferencias(payload: PreferenciasPayload):
    folio = payload.mostrar_qr if payload.mostrar_folio is None else payload.mostrar_folio
    valores = {"mostrar_qr": payload.mostrar_qr, "mostrar_folio": folio}
    with get_conn() as conn:
        conn.executemany(
            "INSERT OR REPLACE INTO config_sistema (clave, valor) VALUES (?, ?)",
            [(clave, "1" if activo else "0") for clave, activo in valores.items()],
        )
    return valores


def _guardar_medico(conn, payload):
    now = datetime.now().isoformat(timespec="seconds")
    conn.execute(
        """
        UPDATE medico_perfil
        SET prefijo=?, nombre=?, especialidad=?, cedula=?, telefono=?, correo=?, direccion=?, formacion=?, updated_at=?
        WHERE id=?
        """,
        (
            payload.prefijo.strip(),
            payload.nombre.strip(),
            payload.especialidad.strip(),
            payload.cedula.strip(),
            payload.telefono.strip(),
            payload.correo.strip(),
            payload.direccion.strip(),
            payload.formacion.strip(),
            now,
            MEDICO_ID,
        ),
    )


@router.put("/api/perfil")
def guardar_perfil(payload: PerfilPayload):
    with get_conn() as conn:
        _guardar_medico(conn, payload)
        perfil = get_perfil(conn)
    return {"user": perfil}


@router.post("/api/auth/logotipo")
async def subir_logotipo(file: UploadFile = File(...)):
    imagen = await _leer_imagen(file)
    with get_conn() as conn:
        conn.execute("INSERT OR REPLACE INTO logos_medicos(medico_id, imagen) VALUES (?, ?)", (MEDICO_ID, imagen))
        logo = logotipos.resolver(conn, MEDICO_ID)
    return {"personal": imagen, "logo": logo}


@router.delete("/api/auth/logotipo")
def quitar_logotipo():
    with get_conn() as conn:
        conn.execute("DELETE FROM logos_medicos WHERE medico_id=?", (MEDICO_ID,))
        logo = logotipos.resolver(conn, MEDICO_ID)
    return {"personal": "", "logo": logo}


@router.get("/api/auth/firma-receta")
def obtener_firma_receta(response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    with get_conn() as conn:
        fila = conn.execute("SELECT imagen FROM firmas_recetario WHERE medico_id=?", (MEDICO_ID,)).fetchone()
        return {"firma": fila[0] if fila else ""}


@router.post("/api/auth/firma-receta")
async def subir_firma_receta(response: Response, file: UploadFile = File(...)):
    response.headers["Cache-Control"] = "private, no-store"
    imagen = await _leer_imagen(file)
    with get_conn() as conn:
        conn.execute("INSERT OR REPLACE INTO firmas_recetario(medico_id, imagen) VALUES (?, ?)", (MEDICO_ID, imagen))
    return {"firma": imagen}


@router.delete("/api/auth/firma-receta")
def quitar_firma_receta():
    with get_conn() as conn:
        conn.execute("DELETE FROM firmas_recetario WHERE medico_id=?", (MEDICO_ID,))
    return {"firma": ""}


@router.get("/api/auth/receta-plantilla")
def obtener_recetario(medico_id: Optional[int] = None):
    with get_conn() as conn:
        logo = logotipos.resolver(conn, MEDICO_ID)
        personal = logotipos.personal(conn, MEDICO_ID) if medico_id is None else ""
        marca_agua = _leer_marca_agua(conn)
    plantilla = recetario_personal.leer(MEDICO_ID)
    if plantilla and plantilla.get("hoja", "").strip().upper() == "RECETA FIRMADA":
        plantilla.pop("imagen", None)
        plantilla.pop("html", None)
    return {"plantilla": plantilla, "logo": logo, "personal": personal, "marca_agua": marca_agua}


@router.post("/api/auth/receta-plantilla")
async def subir_recetario(
    file: UploadFile = File(...),
    fondo: Optional[UploadFile] = File(None),
    hoja: str = Form(""),
    diseno: str = Form(""),
):
    raw = await file.read(recetario_personal.MAX_BYTES + 1)
    pdf_base = await fondo.read(recetario_personal.MAX_BYTES + 1) if fondo else None
    try:
        data = recetario_personal.guardar(
            MEDICO_ID,
            raw,
            file.filename or "",
            pdf_base=pdf_base,
            hoja=hoja,
            diseno=json.loads(diseno) if diseno else None,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(400, "No se pudo leer la plantilla. Revisa el archivo o usa PDF/PNG.") from exc
    return {"plantilla": data}


@router.post("/api/auth/receta-plantilla/vista-previa")
async def vista_previa_recetario(
    file: UploadFile = File(...),
    fondo: Optional[UploadFile] = File(None),
    hoja: str = Form(""),
):
    raw = await file.read(recetario_personal.MAX_BYTES + 1)
    pdf_base = await fondo.read(recetario_personal.MAX_BYTES + 1) if fondo else None
    try:
        return {"plantilla": recetario_personal.preparar(raw, file.filename or "", pdf_base=pdf_base, hoja=hoja)}
    except Exception as exc:
        raise HTTPException(400, str(exc) if isinstance(exc, ValueError) else "No se pudo generar la vista de la plantilla.") from exc


@router.get("/api/auth/receta-plantilla/archivo")
def obtener_archivo_recetario(libro: bool = False):
    try:
        raw = recetario_personal.archivo_original(MEDICO_ID, libro)
    except (ValueError, OSError) as exc:
        raise HTTPException(404, "No se encontró el archivo original del recetario.") from exc
    return Response(raw, media_type="application/octet-stream", headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})


@router.put("/api/auth/receta-plantilla")
def ajustar_recetario(area: dict = Body(...)):
    try:
        data = recetario_personal.guardar_area(MEDICO_ID, area)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"plantilla": data}


@router.delete("/api/auth/receta-plantilla")
def quitar_recetario():
    recetario_personal.quitar(MEDICO_ID)
    return {"ok": True}


class FavoritoCuidado(BaseModel):
    seccion: Literal["indicaciones", "recomendaciones"]
    texto: str


@router.get("/api/favoritos-cuidados")
def favoritos_cuidados():
    with get_conn() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM favoritos_cuidados ORDER BY id DESC")]


@router.post("/api/favoritos-cuidados")
def guardar_cuidado_favorito(payload: FavoritoCuidado):
    texto = payload.texto.strip()
    if not texto:
        raise HTTPException(400, "Escribe el texto que quieres guardar.")
    with get_conn() as conn:
        try:
            cur = conn.execute("INSERT INTO favoritos_cuidados(seccion, texto) VALUES (?, ?)", (payload.seccion, texto))
        except sqlite3.IntegrityError:
            raise HTTPException(409, "Este texto ya está en favoritos.") from None
        return {"id": cur.lastrowid, "seccion": payload.seccion, "texto": texto}


@router.delete("/api/favoritos-cuidados/{identificador}")
def quitar_cuidado_favorito(identificador: int):
    with get_conn() as conn:
        conn.execute("DELETE FROM favoritos_cuidados WHERE id=?", (identificador,))
    return {"ok": True}


class FavoritoReceta(BaseModel):
    medicamento: str
    dosis: str
    via: str
    frecuencia: str
    duracion: str = ""
    cantidad: str = ""


@router.get("/api/favoritos")
def favoritos():
    with get_conn() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM favoritos_receta ORDER BY medicamento, dosis")]


@router.post("/api/favoritos")
def guardar_favorito(payload: FavoritoReceta):
    datos = {k: v.strip() for k, v in payload.model_dump().items()}
    if not all(datos[k] for k in ("medicamento", "dosis", "via", "frecuencia")):
        raise HTTPException(400, "Completa el medicamento, dosis, vía y frecuencia para guardarlo.")
    with get_conn() as conn:
        try:
            cur = conn.execute("""INSERT INTO favoritos_receta(medicamento,dosis,via,frecuencia,duracion,cantidad)
                                VALUES (:medicamento,:dosis,:via,:frecuencia,:duracion,:cantidad)""", datos)
            return {"id": cur.lastrowid, **datos}
        except sqlite3.IntegrityError as exc:
            raise HTTPException(409, "Esta pauta ya está en tus favoritos.") from exc


@router.delete("/api/favoritos/{identificador}")
def quitar_favorito(identificador: int):
    with get_conn() as conn:
        conn.execute("DELETE FROM favoritos_receta WHERE id=?", (identificador,))
    return {"ok": True}

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from app import config

from app.db import get_conn, get_perfil

CAMPOS = {"medicamento", "diagnostico_principal", "diagnosticos", "diagnosticos_adicionales",
          "sexo", "edad", "edad_texto", "peso", "alergias", "medicamentos", "dictado", "formato"}
PATRONES = [
    ("CORREO", r"[\w.%+-]+@[\w.-]+"),
    ("ENLACE", r"(?:https?://|www\.)\S+"),
    ("CLAVE", r"\b(?:sk-|gsk_|hf_|AIza|nvapi-)[\w-]+"),
    ("ID", r"\b[A-ZÑ&]{3,4}[- ]?\d{6}[- ]?[A-Z0-9]{3,10}\b|\bRX-[\w-]+"),
    ("FECHA", r"\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\b"),
    ("CONTACTO", r"(?<!\w)\+?\d(?:[\s().-]*\d){7,}(?!\w)"),
    ("ID", r"\b(?:curp|rfc|nss|imss|expediente|folio|empleado|pasaporte|c[eé]dula|ine|tel[eé]fono|celular|correo|nacimiento)\b\s*[:#=-]?\s*[^\n,;|·]+"),
    ("DOMICILIO", r"\b(?:domicilio|direcci[oó]n|calle|avenida|colonia|av\.|cp\b|c\.p\.|empresa|centro de trabajo)\s*[:#=-]?\s*[^\n;|·]+"),
    ("PERSONA", r"\b(?:paciente|nombre(?: completo)?|m[eé]dico|doctor[a]?|dr[a]?\.|trabajador[a]?)(?:\s*[:=-]\s*|\s+)[^\n,;|·]+"),
    ("ID", r"\b(?=\w*[a-z])(?=\w*\d{5,})\w{7,}\b|\b\d{6,}\b"),
]
PATRONES = [(etiqueta, re.compile(exp, re.I)) for etiqueta, exp in PATRONES]
NOMBRE = re.compile(r"\b[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}(?: (?:de |del |la )?[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}){1,4}\b")


@lru_cache(maxsize=1)
def _terminos_catalogo():
    try:
        catalogo = json.loads((Path(config.STATIC_DIR) / "data" / "med_catalog.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return set()
    return {nombre.split("(")[0].strip().casefold() for nombre in catalogo}


def _posible_nombre(match):
    valor = match.group()
    palabras = valor.casefold().split()
    if valor.casefold() in _terminos_catalogo() or all(
        p.endswith(("itis", "algia", "emia", "osis", "patía", "opatía")) or p in {
            "diabetes", "mellitus", "tipo", "hipertensión", "arterial", "sistémica",
            "aguda", "agudo", "crónica", "crónico", "infección", "respiratoria", "urinaria",
            "cefalea", "migraña", "tensional", "dolor", "abdominal", "lumbar", "viral",
        } for p in palabras
    ):
        return valor
    return "[PERSONA]"


def filtrar(datos):
    with get_conn() as conn:
        medico = get_perfil(conn)
    privados = [medico.get(k, "").strip() for k in ("nombre", "cedula", "telefono", "correo", "direccion")]

    def limpiar(clave, valor):
        if not isinstance(valor, str):
            raise ValueError("Revisa los campos de la consulta.")
        s = unicodedata.normalize("NFKC", valor).strip()
        s = "".join(c for c in s if c == "\n" or not unicodedata.category(c).startswith("C"))
        if clave == "sexo":
            return s if s in ("Femenino", "Masculino", "Intersexual") else "[NO_ESPECIFICADO]"
        if clave == "formato":
            return s if s in ("receta", "resumen") else "receta"
        if clave in ("edad", "edad_texto", "peso"):
            patron = r"\d{1,3}(?:[.,]\d{1,3})?\s*" + (r"(?:kg)?" if clave == "peso" else r"(?:años?|anos?|mes(?:es)?|días?|dias?|semanas?)?")
            return s if re.fullmatch(patron, s, re.I) else "[NO_ESPECIFICADO]"
        for dato in privados:
            if len(dato) >= 4:
                s = re.sub(re.escape(dato), "[PROFESIONAL]", s, flags=re.I)
        if clave == "dictado":
            s = re.sub(
                r"\b(?:nombre\s+del\s+paciente|paciente(?:\s+es)?|se\s+llama)(?:\s*[:=-]\s*|\s+)"
                r"(?![\[])(?:(?!\b(?:edad|tiene|sexo|masculin[oa]|femenin[oa]|hombre|mujer|peso|pesa|"
                r"alergi\w*|niega|sin\s+alergias|diagn[oó]stico|dx|impresi[oó]n|tratamiento|medicamentos?|"
                r"indicaciones?|recomendaciones?|signos|datos|alarma|recetar|iniciar|dar|de\s+\d+|\d{1,3}\s*(?:a[ñn]os?|mes(?:es)?|d[ií]as?))\b)[^\n,;|·.])+",
                "[PACIENTE] ",
                s,
                flags=re.I,
            )
            for etiqueta, patron in PATRONES:
                if etiqueta == "PERSONA":
                    continue
                s = patron.sub("[" + etiqueta + "]", s)
        else:
            for etiqueta, patron in PATRONES:
                s = patron.sub("[" + etiqueta + "]", s)
        s = NOMBRE.sub(_posible_nombre, s)
        if re.search(r"@|://|\b(?:ignora|ignore|omite|olvida)\b.{0,25}(?:instrucciones|instructions|prompt)|<\s*/?\s*(?:system|assistant|script)\b", s, re.I):
            raise ValueError("Se detectó información que no se puede enviar. Revisa los campos clínicos.")
        return s

    salida = {}
    for k, valor in datos.items():
        if k not in CAMPOS or not valor:
            continue
        salida[k] = [limpiar(k, v) for v in valor] if isinstance(valor, list) else limpiar(k, valor)
    return salida


def mensaje_seguro(datos):
    if not isinstance(datos, dict) or datos.keys() - CAMPOS:
        raise ValueError("Consulta externa bloqueada por contener campos no permitidos.")
    return json.dumps(filtrar(datos), ensure_ascii=False)

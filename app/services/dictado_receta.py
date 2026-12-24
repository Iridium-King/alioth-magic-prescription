import json
import re

from app.services.cotejo import cotejar_medicamentos
from app.services.medicamentos_ia import _REGLAS_JSON, _get_active_keys, run_first_available_key
from app.services.recetario_cuidados import REGLAS_CUIDADOS_GENERALES, asegurar_medios_fisicos


_SEXOS_VALIDOS = {"Masculino", "Femenino", "Intersexual"}


def _limpiar_texto(valor, max_len=500):
    if not isinstance(valor, str):
        return ""
    return re.sub(r"\s+", " ", valor).strip()[:max_len]


def _limpiar_multilinea(valor, max_len=4000):
    if not isinstance(valor, str):
        return ""
    lineas = [re.sub(r"[ \t]+", " ", ln).strip() for ln in valor.splitlines()]
    return "\n".join(ln for ln in lineas if ln).strip()[:max_len]


def _limpiar_lista(valor, limite=7, max_len=400):
    if isinstance(valor, str):
        valor = [re.sub(r"^[-•*\d.)\s]+", "", s).strip() for s in valor.splitlines() if s.strip()]
    if not isinstance(valor, list):
        return []
    salida = []
    vistos = set()
    for item in valor:
        if not isinstance(item, str):
            continue
        limpio = re.sub(r"^[-•*]\s*", "", _limpiar_texto(item, max_len))
        if not limpio:
            continue
        clave = limpio.casefold()
        if clave in vistos:
            continue
        vistos.add(clave)
        salida.append(limpio)
        if len(salida) >= limite:
            break
    return salida


_DURACION_RE = re.compile(
    r"(?:[\s—·,;.-]+)(?:(?:por|durante)\s+\d+(?:\s*(?:a|-)\s*\d+)?\s*(?:d[ií]as?|semanas?|mes(?:es)?)|dosis\s+[uú]nica)\b",
    re.I,
)


def _limpiar_medicamentos(valor, limite=10):
    if not isinstance(valor, list):
        return []
    salida = []
    vistos = set()
    for item in valor:
        if not isinstance(item, dict):
            continue
        nombre = _limpiar_texto(item.get("medicamento") or item.get("nombre") or "", 180).upper()
        if not nombre:
            continue
        clave = nombre.casefold()
        if clave in vistos:
            continue
        vistos.add(clave)
        dosis = _limpiar_texto(item.get("dosis") or "", 120).upper()
        via = re.sub(r"^(?:POR\s+)?V[IÍ]A\s+", "", _limpiar_texto(item.get("via") or "", 80).upper()).strip()
        if via in ("VO", "V.O.", "ORAL"):
            via = "ORAL"
        elif via in ("IM", "I.M."):
            via = "INTRAMUSCULAR"
        elif via in ("IV", "I.V."):
            via = "INTRAVENOSA"
        elif via in ("SL", "S.L."):
            via = "SUBLINGUAL"
        elif via in ("SC", "S.C."):
            via = "SUBCUTÁNEA"
        frecuencia = _limpiar_texto(item.get("frecuencia") or "", 120).upper()
        duracion = _limpiar_texto(item.get("duracion") or "", 120).rstrip(".,; ").upper()
        # Evita duplicar la duración dentro de dosis o posología (ya tiene su propio apartado).
        if not duracion:
            for src in (item.get("posologia") or "", item.get("dosis") or ""):
                m_dur = _DURACION_RE.search(str(src))
                if m_dur:
                    duracion = m_dur.group(0).lstrip(" —·,;.-").strip().upper()
                    break
        dosis = _DURACION_RE.sub("", dosis).rstrip(".,; —·").strip()
        cantidad = _limpiar_texto(item.get("cantidad") or "", 120)
        indicacion = _limpiar_texto(item.get("indicacion") or "", 240)
        if dosis and via and not re.match(r"^(?:TOMAR|APLICAR)\b", dosis):
            verbo = "TOMAR" if via.startswith("ORAL") else "APLICAR"
            dosis = f"{verbo} {dosis}"
        posologia = _limpiar_texto(item.get("posologia") or "", 300)
        posologia = _DURACION_RE.sub("", posologia).rstrip(".,; —·").strip().upper()
        if not posologia:
            partes = [p for p in (dosis, f"VÍA {via}" if via else "", frecuencia) if p]
            posologia = " ".join(partes)
        elif via and not re.match(r"^(?:TOMAR|APLICAR)\b", posologia):
            verbo = "TOMAR" if via.startswith("ORAL") else "APLICAR"
            posologia = f"{verbo} {posologia}"
        salida.append({
            "medicamento": nombre,
            "dosis": dosis,
            "via": via,
            "frecuencia": frecuencia,
            "duracion": duracion,
            "cantidad": cantidad,
            "posologia": posologia,
            "indicacion": indicacion,
        })
        if len(salida) >= limite:
            break
    return salida


def _normalizar_sexo(valor):
    s = _limpiar_texto(valor, 30).casefold()
    if s in ("masculino", "hombre", "m", "varon", "varón"):
        return "Masculino"
    if s in ("femenino", "mujer", "f"):
        return "Femenino"
    if s == "intersexual":
        return "Intersexual"
    return ""


def _normalizar_edad(valor):
    s = _limpiar_texto(valor, 40)
    if re.fullmatch(r"\d{1,3}(?:[.,]\d{1,2})?\s*(?:años?|anos?|mes(?:es)?|días?|dias?|semanas?)?", s, re.I):
        return s
    return ""


def _normalizar_peso(valor):
    s = _limpiar_texto(valor, 20).lower().replace("kg", "").replace(",", ".").strip()
    if re.fullmatch(r"\d{1,3}(?:\.\d{1,2})?", s):
        try:
            num = float(s)
            if 0.1 <= num <= 500:
                return f"{num:g}"
        except ValueError:
            return ""
    return ""


def leer_dictado(texto, formato="receta"):
    texto = str(texto or "").strip()
    try:
        raw = json.loads(texto[texto.index("{") : texto.rindex("}") + 1])
    except ValueError:
        return None
    if not isinstance(raw, dict):
        return None

    comun = {
        "edad": _normalizar_edad(raw.get("edad") or raw.get("edad_texto") or ""),
        "sexo": _normalizar_sexo(raw.get("sexo") or ""),
        "peso": _normalizar_peso(raw.get("peso") or ""),
        "alergias": _limpiar_texto(raw.get("alergias") or "", 300),
        "diagnostico_principal": _limpiar_texto(raw.get("diagnostico_principal") or raw.get("diagnostico") or "", 300),
        "diagnosticos_adicionales": _limpiar_lista(raw.get("diagnosticos_adicionales") or [], limite=6, max_len=240),
    }

    if formato == "resumen":
        salida = {
            **comun,
            "resumen_clinico": _limpiar_multilinea(raw.get("resumen_clinico") or raw.get("resumen") or "", 4000),
            "tratamiento_resumen": _limpiar_multilinea(raw.get("tratamiento_resumen") or raw.get("tratamiento") or "", 1800),
            "recomendaciones_resumen": _limpiar_multilinea(raw.get("recomendaciones_resumen") or raw.get("recomendaciones") or "", 1800),
        }
        return salida if any(salida.values()) else None

    salida = {
        **comun,
        "medicamentos": _limpiar_medicamentos(raw.get("medicamentos") or [], limite=10),
        "quitar_medicamentos": _limpiar_lista(raw.get("quitar_medicamentos") or [], limite=10, max_len=120),
        "indicaciones": _limpiar_lista(raw.get("indicaciones") or [], limite=7, max_len=400),
        "recomendaciones": _limpiar_lista(raw.get("recomendaciones") or [], limite=7, max_len=400),
        "alarmas": _limpiar_lista(raw.get("alarmas") or raw.get("signos_de_alarma") or [], limite=6, max_len=400),
    }
    return salida if any(salida.values()) else None


def estructurar_dictado(dictado: str, formato: str = "receta", contexto: dict | None = None, autorizados=()):
    dictado = (dictado or "").strip()
    if not dictado:
        raise ValueError("No hay texto dictado para estructurar.")
    if len(dictado) > 6000:
        raise ValueError("El dictado excede el tamaño máximo permitido (6000 caracteres).")
    formato = "resumen" if formato == "resumen" else "receta"
    if not _get_active_keys():
        raise ValueError("No hay claves de IA activas. El dictado local sigue funcionando.")

    datos = {"dictado": dictado, "formato": formato}
    if contexto:
        for k in ("sexo", "edad_texto", "peso", "alergias", "diagnostico_principal"):
            if contexto.get(k):
                datos[k] = contexto[k]

    if formato == "resumen":
        instrucciones = (
            "Eres un asistente de estructuración de dictado clínico en español de México. "
            "Extrae SOLO lo que el médico dijo en 'dictado' sin inventar datos, hallazgos ni medicamentos. "
            "Conserva '[PACIENTE]' si aparece. No incluyas nombres propios. "
            'Devuelve solo JSON: {"edad":"","sexo":"","peso":"","alergias":"","diagnostico_principal":"",'
            '"diagnosticos_adicionales":[],"resumen_clinico":"","tratamiento_resumen":"","recomendaciones_resumen":""}. '
            "En 'sexo' usa solo 'Masculino', 'Femenino', 'Intersexual' o ''. "
            "En 'peso' usa solo el número en kg (ej. '70')."
            + _REGLAS_JSON
        )
    else:
        instrucciones = (
            "Eres un asistente médico experto en español de México. "
            "Estructura lo que el médico dictó en 'dictado' para llenar una receta médica. "
            "NUNCA inventes datos del paciente (edad, sexo, peso, alergias) ni agregues fármacos que no hayan sido dictados. "
            "Si el dictado dice 'niega alergias' o 'sin alergias', pon 'Negadas' en 'alergias'. "
            "Para cada MEDICAMENTO dictado usa EXACTAMENTE el formato del asistente de medicamentos: "
            "'medicamento': NOMBRE + CONCENTRACIÓN + FORMA FARMACÉUTICA en MAYÚSCULAS "
            "(ej. 'IBUPROFENO 400 MG TABLETAS', 'DOXICICLINA 100 MG TABLETAS', 'PARACETAMOL 500 MG TABLETAS', "
            "'AMOXICILINA 500 MG CÁPSULAS', 'CEFTRIAXONA 1 G SOLUCIÓN INYECTABLE'). "
            "'dosis': verbo según la vía ('TOMAR' para oral, 'APLICAR' para inyectable/tópica/inhalada/oftálmica/ótica) + unidad "
            "(ej. 'TOMAR 1 TABLETA', 'APLICAR 1 AMPOLLETA'). "
            "'via': nombre completo en MAYÚSCULAS (ej. 'ORAL', 'INTRAMUSCULAR', 'INTRAVENOSA', 'TÓPICA'). "
            "'frecuencia': ej. 'CADA 8 HORAS', 'CADA 12 HORAS', 'CADA 24 HORAS'. "
            "'duracion': ej. 'POR 5 DÍAS', 'POR 10 DÍAS' (NO repitas la duración dentro de 'dosis' ni de 'posologia'). "
            "'posologia': SOLO '<dosis> VÍA <via> <frecuencia>' sin duración ni punto final "
            "(ej. 'TOMAR 1 TABLETA VÍA ORAL CADA 8 HORAS'). "
            "'cantidad': ej. '15 tabletas', '20 tabletas', '1 caja'. "
            "Si el médico pide QUITAR/ELIMINAR/BORRAR/RETIRAR/SUSPENDER algún medicamento, pon su nombre en 'quitar_medicamentos' "
            "y NO lo incluyas en 'medicamentos' ni en 'indicaciones'. "
            "Si el médico omitió concentración, forma, dosis, vía, frecuencia o duración de un medicamento dictado, "
            "complétalos con el esquema clínico habitual y seguro en español de México acorde a la edad, peso y diagnóstico. "
            "OBLIGATORIO para 'indicaciones' y 'alarmas' (signos de alarma): SIEMPRE devuelve AMBAS listas no vacías "
            "(si el médico los dictó, respétalos y complétalos si falta alguno; "
            "si dijo frases como 'agrega/genera/pon indicaciones o signos de alarma', ignora la orden literal y genera ambos). "
            + REGLAS_CUIDADOS_GENERALES + " "
            "En 'alarmas' incluye 3 a 4 signos de alarma concretos y relevantes al cuadro. "
            "En 'recomendaciones' añade 2 a 3 medidas generales breves acordes al caso (sin duplicar lo ya puesto en 'indicaciones'). "
            "En 'sexo' usa solo 'Masculino', 'Femenino', 'Intersexual' o ''. "
            "En 'peso' usa solo el número en kg (ej. '70'). "
            "En 'diagnostico_principal' deja el diagnóstico principal limpio (sin preposiciones iniciales como 'de' ni comas). "
            'Devuelve solo JSON: {"edad":"","sexo":"","peso":"","alergias":"","diagnostico_principal":"",'
            '"diagnosticos_adicionales":[],"medicamentos":[{"medicamento":"","dosis":"","via":"",'
            '"frecuencia":"","duracion":"","cantidad":"","posologia":"","indicacion":""}],"quitar_medicamentos":[],'
            '"indicaciones":[],"recomendaciones":[],"alarmas":[]}.'
            + _REGLAS_JSON
        )

    errores: list[str] = []
    validador = lambda resp: leer_dictado(resp, formato=formato)
    resultado = run_first_available_key(
        instrucciones,
        datos,
        timeout=40.0,
        validar_respuesta=validador,
        errores=errores,
        autorizados=autorizados,
    )
    if not resultado:
        raise ValueError(" ".join(dict.fromkeys(errores)) or "No se pudo estructurar el dictado con IA.")
    datos_extraidos = leer_dictado(resultado[0], formato=formato)
    if not datos_extraidos:
        raise ValueError("La IA no devolvió un JSON válido del dictado.")
    alertas_interaccion = []
    if formato == "receta":
        dx_ref = datos_extraidos.get("diagnostico_principal") or (contexto or {}).get("diagnostico_principal") or ""
        datos_extraidos["indicaciones"] = asegurar_medios_fisicos(dx_ref, datos_extraidos.get("indicaciones", []))
        nombres_meds = [m.get("medicamento", "") for m in datos_extraidos.get("medicamentos", []) if m.get("medicamento")]
        alergias = datos_extraidos.get("alergias") or (contexto or {}).get("alergias") or ""
        if nombres_meds:
            rev = cotejar_medicamentos(nombres_meds, alergias=alergias)
            alertas_interaccion = rev.get("avisos", [])
    return {
        "ok": True,
        "formato": formato,
        "provider": resultado[1],
        "model": resultado[2],
        "datos": datos_extraidos,
        "alertas_interaccion": alertas_interaccion,
    }

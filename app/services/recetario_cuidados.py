import json
import re

from app.services.medicamentos_ia import _REGLAS_JSON, _get_active_keys, run_first_available_key

_INFECCION_FIEBRE_RE = re.compile(
    r"\b(?:infecci[oó]n|faring\w*|amigdal\w*|otitis|sinusitis|bronquitis|neumon\w*|influenza|gripe|"
    r"covid|gastroenteritis|ivu|urinari\w*|pielonefritis|celulitis|fiebre|febril|dengue|zika|"
    r"chikungunya|absceso|prostatitis|epididimitis|orquitis|respiratori\w*\s+agud\w*)\b",
    re.I,
)
_TIENE_BANIO_RE = re.compile(r"\b(?:ba[ñn]\w*|agua\s+templada|medios\s+f[ií]sicos)\b", re.I)
_TEXTO_BANIO = "En caso de fiebre, realizar medios físicos: bañarse con agua templada (no fría, no caliente) hasta que disminuya la temperatura."


def asegurar_medios_fisicos(diagnostico: str, indicaciones: list[str]) -> list[str]:
    """Garantiza la indicación de baño con agua templada en infecciones o cuadros febriles."""
    lista = list(indicaciones or [])
    if not diagnostico or not _INFECCION_FIEBRE_RE.search(diagnostico):
        return lista
    if any(_TIENE_BANIO_RE.search(linea) for linea in lista):
        return lista
    lista.append(_TEXTO_BANIO)
    return lista[:7]


REGLAS_CUIDADOS_GENERALES = (
    "Reglas obligatorias para 'indicaciones' (no saturar; incluir SOLO las más importantes, máximo 4 a 5 puntos breves en español de México): "
    "1) Siempre incluye medidas generales salvo contraindicación clínica: tomar abundantes líquidos (agua natural); "
    "y cuando aplique (cuadros gastrointestinales, infecciosos, dolor abdominal o uso de antiinflamatorios), dieta ligera evitando "
    "comidas con grasa, irritantes, chile y alimentos que produzcan gases intestinales (como frijol o lentejas). "
    "2) Por diagnóstico: en infecciones o cuadros febriles, medios físicos — bañarse con agua templada (no fría, no caliente) en caso de fiebre "
    "hasta que disminuya la temperatura; en cuadros respiratorios, reposo relativo y evitar humo/cambios bruscos de temperatura; "
    "en cuadros gastrointestinales, hidratación oral en sorbos frecuentes (vida suero oral si hay diarrea/vómito) y evitar lácteos temporalmente; "
    "en infecciones urinarias, aumentar ingesta de agua y no retener la orina; "
    "en dolor musculoesquelético, reposo relativo de la zona afectada y evitar cargar peso. "
    "3) Por grupo de medicamentos (solo si están recetados): antibióticos → completar todos los días indicados aunque ya haya mejoría "
    "(y advertir evitar alcohol si es metronidazol o evitar sol/lácteos si aplica a doxiciclina/fluoroquinolonas); "
    "AINEs → tomar después de alimentos; IBP (omeprazol/pantoprazol) → en ayuno 30 min antes del desayuno; "
    "antihistamínicos sedantes (ej. clorfenamina) → advertir que puede causar sueño y evitar conducir/operar maquinaria; "
    "corticoides orales → con alimentos por la mañana sin suspender bruscamente; inhaladores → agitar y técnica adecuada; "
    "crónicos (antihipertensivos/hipoglucemiantes) → horario fijo diario sin suspender. "
    "No repitas información ni satures la lista; sé breve, práctico y directo."
)


def validar_cuidados(valor):
    if not isinstance(valor, dict):
        raise ValueError("Respuesta de cuidados no válida.")
    cuidados = {}
    for campo, limite in (("indicaciones", 7), ("recomendaciones", 7), ("alarmas", 6)):
        lineas = valor.get(campo)
        if not isinstance(lineas, list) or len(lineas) > limite or any(
            not isinstance(linea, str) or not linea.strip() or len(linea) > 500 for linea in lineas
        ):
            raise ValueError("La propuesta de cuidados está incompleta o excede el tamaño permitido.")
        cuidados[campo] = list(dict.fromkeys(linea.strip() for linea in lineas))
    return cuidados


def leer_cuidados(texto):
    texto = str(texto or "").strip()
    try:
        valor = json.loads(texto[texto.index("{") : texto.rindex("}") + 1])
        if not isinstance(valor, dict):
            return None
        campos = {"indicaciones": [], "recomendaciones": [], "alarmas": []}
        for key, lineas in valor.items():
            key = re.sub(r"[\s-]+", "_", key.strip().lower())
            if key in ("signos_de_alarma", "signos_alarma", "datos_de_alarma", "signosdealarma", "alarms"):
                key = "alarmas"
            if key in ("indicaciones_generales", "recomendaciones_generales"):
                key = key.split("_")[0]
            if isinstance(lineas, str):
                lineas = [re.sub(r"^[-•*]\s*", "", s.strip()) for s in lineas.splitlines() if s.strip()]
            campos[key] = lineas
        cuidados = validar_cuidados(campos)
        return cuidados if any(cuidados.values()) else None
    except ValueError:
        return None


def sugerir_cuidados(diagnostico: str, medicamentos: list[str], secundarios=(), contexto: dict | None = None, autorizados=()):
    diagnostico = diagnostico.strip()
    if not diagnostico and secundarios:
        raise ValueError("Escribe el diagnóstico principal antes de agregar otros diagnósticos.")
    if not diagnostico and not medicamentos:
        raise ValueError("Registra el diagnóstico o los medicamentos antes de solicitar cuidados.")
    if not _get_active_keys():
        raise ValueError("No hay claves de IA activas. Configúralas en «Configurar IA» o usa las listas editables.")
    datos = {
        "diagnostico_principal": diagnostico,
        "diagnosticos_adicionales": list(dict.fromkeys(s.strip() for s in secundarios if s.strip() and s.strip().casefold() != diagnostico.casefold())),
        "medicamentos": medicamentos,
    }
    if contexto:
        datos.update({k: contexto[k] for k in ("sexo", "edad", "peso", "alergias") if contexto.get(k)})
    instrucciones = (
        "Redacta una propuesta de cuidados en español claro para que el médico la revise antes de entregarla al paciente. "
        "No cambies medicamentos, dosis, vías ni diagnósticos. "
        + REGLAS_CUIDADOS_GENERALES + " "
        'Devuelve solo JSON: {"indicaciones":[],"recomendaciones":[],"alarmas":[]}. '
        "Usa 3 a 5 indicaciones, 2 a 3 recomendaciones y 3 a 4 alarmas breves." + _REGLAS_JSON
    )
    errores: list[str] = []
    resultado = run_first_available_key(instrucciones, datos, timeout=25.0, validar_respuesta=leer_cuidados,
                                        errores=errores, autorizados=autorizados)
    if not resultado:
        raise ValueError(" ".join(dict.fromkeys(errores)) or "No se obtuvo una propuesta de IA.")
    propuesta = leer_cuidados(resultado[0])
    if not propuesta:
        raise ValueError("La IA no devolvió cuidados válidos.")
    propuesta["indicaciones"] = asegurar_medios_fisicos(diagnostico, propuesta.get("indicaciones", []))
    return {"ok": True, "modo": "online", "provider": resultado[1], "model": resultado[2], **propuesta}

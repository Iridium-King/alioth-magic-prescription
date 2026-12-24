"""Catálogo farmacológico local y llamadas opcionales a proveedores habilitados para el recetario."""
import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from app import config
from app.db import normalize_text
from app.services.cotejo import cotejar_medicamentos
from app.services.privacidad_ia import _terminos_catalogo, filtrar
from app.services.proveedores_ia import _get_active_keys, run_first_available_key

_MED_REGIMEN_CATALOG: Tuple[Tuple[Tuple[str, ...], Dict[str, str]], ...] = (
    (("paracetamol", "acetaminofen"), {"dosis": "500 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 8 HORAS", "duracion": "DURANTE 5 DIAS", "indicaciones": "TOMAR CON UN VASO DE AGUA. NO EXCEDER 4 TABLETAS AL DIA NI COMBINAR CON ALCOHOL."}),
    (("ibuprofeno",), {"dosis": "400 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 8 HORAS", "duracion": "DURANTE 5 DIAS", "indicaciones": "TOMAR CON UN VASO DE AGUA DESPUES DE COMER PARA PROTEGER EL ESTOMAGO."}),
    (("naproxeno",), {"dosis": "500 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 12 HORAS", "duracion": "DURANTE 5 DIAS", "indicaciones": "TOMAR DESPUES DE ALIMENTOS CON SUFICIENTE AGUA. NO TOMAR EN AYUNO."}),
    (("diclofenaco",), {"dosis": "100 mg (1 gragea)", "via": "ORAL", "frecuencia": "CADA 12 HORAS", "duracion": "DURANTE 5 DIAS", "indicaciones": "TOMAR ENTERA DESPUES DE LOS ALIMENTOS CON UN VASO DE AGUA."}),
    (("ketorolaco",), {"dosis": "10 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 8 HORAS", "duracion": "DURANTE 3 DIAS", "indicaciones": "TOMAR DESPUES DE ALIMENTOS. NO TOMAR POR MAS DE 5 DIAS SEGUIDOS."}),
    (("metamizol", "dipirona"), {"dosis": "500 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 8 HORAS", "duracion": "DURANTE 3 DIAS", "indicaciones": "TOMAR CON UN VASO DE AGUA DESPUES DE COMER. SUSPENDER Y ACUDIR A URGENCIAS SI HAY MAREO INTENSO O RONCHAS."}),
    (("amoxicilina", "clavul"), {"dosis": "875/125 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 12 HORAS", "duracion": "DURANTE 7 DIAS", "indicaciones": "TOMAR AL INICIO DE LOS ALIMENTOS CON UN VASO DE AGUA. COMPLETAR TODOS LOS DIAS SIN SUSPENDER ANTES."}),
    (("amoxicilina",), {"dosis": "500 mg (1 capsula)", "via": "ORAL", "frecuencia": "CADA 8 HORAS", "duracion": "DURANTE 7 DIAS", "indicaciones": "TOMAR CON UN VASO DE AGUA RESPETANDO EL HORARIO. NO SUSPENDER AUNQUE SE SIENTA MEJOR."}),
    (("ceftriaxona",), {"dosis": "1 g", "via": "INTRAVENOSA", "frecuencia": "CADA 12 HORAS", "duracion": "DURANTE 5 DIAS", "indicaciones": "APLICACION POR PERSONAL DE SALUD EN HORARIO INDICADO. AVISAR DE INMEDIATO SI PRESENTA COMEZON O FALTA DE AIRE."}),
    (("cefalexina",), {"dosis": "500 mg (1 capsula)", "via": "ORAL", "frecuencia": "CADA 6 HORAS", "duracion": "DURANTE 7 DIAS", "indicaciones": "TOMAR CON AGUA EN HORARIOS FIJOS Y COMPLETAR TODO EL TRATAMIENTO."}),
    (("azitromicina",), {"dosis": "500 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 24 HORAS", "duracion": "DURANTE 3 DIAS", "indicaciones": "TOMAR UNA VEZ AL DIA A LA MISMA HORA CON UN VASO DE AGUA."}),
    (("ciprofloxacino",), {"dosis": "500 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 12 HORAS", "duracion": "DURANTE 7 DIAS", "indicaciones": "TOMAR CON ABUNDANTE AGUA. NO TOMAR JUNTO CON LECHE, YOGURT NI ANTIACIDOS (ESPERAR 2 HORAS)."}),
    (("levofloxacino",), {"dosis": "500 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 24 HORAS", "duracion": "DURANTE 7 DIAS", "indicaciones": "TOMAR CON ABUNDANTE AGUA A LA MISMA HORA. EVITAR EXPOSICION PROLONGADA AL SOL."}),
    (("metronidazol",), {"dosis": "500 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 8 HORAS", "duracion": "DURANTE 7 DIAS", "indicaciones": "TOMAR JUNTO CON ALIMENTOS. PROHIBIDO CONSUMIR BEBIDAS ALCOHOLICAS DURANTE Y 48 HORAS DESPUES DEL TRATAMIENTO."}),
    (("trimetoprima", "sulfametoxazol"), {"dosis": "160/800 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 12 HORAS", "duracion": "DURANTE 7 DIAS", "indicaciones": "TOMAR CON UN VASO GRANDE DE AGUA Y BEBER ABUNDANTES LIQUIDOS AL DIA."}),
    (("omeprazol",), {"dosis": "20 mg (1 capsula)", "via": "ORAL", "frecuencia": "CADA 24 HORAS", "duracion": "DURANTE 14 DIAS", "indicaciones": "TOMAR EN AYUNO 30 MINUTOS ANTES DEL DESAYUNO CON UN VASO DE AGUA, SIN MASTICAR NI ABRIR LA CAPSULA."}),
    (("pantoprazol",), {"dosis": "40 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 24 HORAS", "duracion": "DURANTE 14 DIAS", "indicaciones": "TOMAR ENTERA EN AYUNO 30 MINUTOS ANTES DEL DESAYUNO."}),
    (("ondansetron",), {"dosis": "8 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 8 HORAS", "duracion": "DURANTE 3 DIAS", "indicaciones": "TOMAR CON UN SORBO DE AGUA CUANDO TENGA NAUSEA O VOMITO; MANTENER HIDRATACION CON SUERO ORAL EN PEQUENOS SORBOS."}),
    (("metoclopramida",), {"dosis": "10 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 8 HORAS", "duracion": "DURANTE 5 DIAS", "indicaciones": "TOMAR 15 A 20 MINUTOS ANTES DE CADA COMIDA."}),
    (("butilhioscina", "hioscina"), {"dosis": "10 mg (1 gragea)", "via": "ORAL", "frecuencia": "CADA 8 HORAS", "duracion": "DURANTE 5 DIAS", "indicaciones": "TOMAR SIN MASTICAR CON UN VASO DE AGUA EN CASO DE DOLOR O COLICO ABDOMINAL."}),
    (("losartan",), {"dosis": "50 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 24 HORAS", "duracion": "USO CONTINUO / CONTROL", "indicaciones": "TOMAR TODOS LOS DIAS A LA MISMA HORA SIN SUSPENDER AUNQUE SU PRESION ESTE NORMAL."}),
    (("telmisartan",), {"dosis": "40 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 24 HORAS", "duracion": "USO CONTINUO / CONTROL", "indicaciones": "TOMAR DIARIAMENTE A LA MISMA HORA; ACUDIR A REVISION DE PRESION ARTERIAL."}),
    (("enalapril",), {"dosis": "10 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 12 HORAS", "duracion": "USO CONTINUO / CONTROL", "indicaciones": "TOMAR CADA 12 HORAS TODOS LOS DIAS SIN SUSPENDER. AVISAR SI PRESENTA TOS SECA PERSISTENTE."}),
    (("amlodipino",), {"dosis": "5 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 24 HORAS", "duracion": "USO CONTINUO / CONTROL", "indicaciones": "TOMAR UNA TABLETA DIARIA A LA MISMA HORA CON O SIN ALIMENTOS."}),
    (("metformina",), {"dosis": "850 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 12 HORAS", "duracion": "USO CONTINUO / CONTROL", "indicaciones": "TOMAR JUNTO CON DESAYUNO Y CENA PARA EVITAR MOLESTIA ESTOMACAL."}),
    (("salbutamol",), {"dosis": "2 DISPAROS (200 mcg)", "via": "INHALATORIA", "frecuencia": "CADA 6 HORAS", "duracion": "DURANTE 7 DIAS", "indicaciones": "AGITAR EL INHALADOR ANTES DE CADA APLICACION, INHALAR DESPACIO Y RETENER EL AIRE 10 SEGUNDOS."}),
    (("ambroxol",), {"dosis": "30 mg (1 tableta / 10 mL)", "via": "ORAL", "frecuencia": "CADA 8 HORAS", "duracion": "DURANTE 5 DIAS", "indicaciones": "TOMAR DESPUES DE COMER Y BEBER ABUNDANTE AGUA DURANTE EL DIA PARA AYUDAR A FLUIDIFICAR FLEMAS."}),
    (("loratadina",), {"dosis": "10 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 24 HORAS", "duracion": "DURANTE 7 DIAS", "indicaciones": "TOMAR UNA TABLETA AL DIA CON UN VASO DE AGUA."}),
    (("dexametasona",), {"dosis": "8 mg", "via": "INTRAMUSCULAR", "frecuencia": "CADA 24 HORAS", "duracion": "DOSIS UNICA", "indicaciones": "APLICACION POR PERSONAL DE SALUD SEGUN INDICACION MEDICA. NO AUTOMEDICARSE."}),
    (("prednisona",), {"dosis": "20 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 24 HORAS", "duracion": "DURANTE 5 DIAS", "indicaciones": "TOMAR POR LA MANANA JUNTO CON EL DESAYUNO. NO SUSPENDER DE FORMA BRUSCA."}),
    (("atorvastatina",), {"dosis": "20 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 24 HORAS", "duracion": "USO CONTINUO / CONTROL", "indicaciones": "TOMAR UNA TABLETA EN LA NOCHE TODOS LOS DIAS; EVITAR CONSUMO DE TORONJA."}),
    (("acetilsalicilico", "aspirina"), {"dosis": "100 mg (1 tableta)", "via": "ORAL", "frecuencia": "CADA 24 HORAS", "duracion": "USO CONTINUO / CONTROL", "indicaciones": "TOMAR DESPUES DE LOS ALIMENTOS. AVISAR AL MEDICO SI NOTA MORETONES O SANGRADOS."}),
    (("enoxaparina",), {"dosis": "40 mg", "via": "SUBCUTÁNEA", "frecuencia": "CADA 24 HORAS", "duracion": "DURANTE ESTANCIA", "indicaciones": "APLICAR POR VIA SUBCUTANEA EN ABDOMEN ROTANDO EL LADO SIN FROTAR DESPUES DEL PINCHAZO."}),
)

_TECH_SHEET_DB: Tuple[Tuple[Tuple[str, ...], Dict[str, str]], ...] = (
    (
        ("paracetamol", "acetaminofen"),
        {
            "principio_activo": "Paracetamol (Acetaminofén)",
            "grupo_terapeutico": "Analgésico y antipirético no opioide",
            "presentaciones_mexico": "Tabletas 500 mg / 650 mg / 1 g; Jarabe 160 mg/5 mL; Gotas 100 mg/mL; Supositorios 100/300 mg; IV 1 g/100 mL.",
            "indicaciones_medicas": "Dolor leve a moderado y fiebre.",
            "farmacologia_mecanismo": "Inhibición central de ciclooxigenasa disminuyendo prostaglandinas en SNC.",
            "farmacocinetica": "Tmax 30–60 min; metabolismo hepático (glucuronidación/sulfatación/CYP2E1); vida media 2–3 h; eliminación renal.",
            "biodisponibilidad": "Oral 70%–90%. IV 100%.",
            "posologia_dosis": "Adultos: 500–1000 mg c/6–8 h (máx. 4 g/día). Pediátrica: 10–15 mg/kg/dosis c/6–8 h (máx. 60–75 mg/kg/día).",
            "contraindicaciones_interacciones": "Hepatopatía grave, hipersensibilidad. Precaución con warfarina y alcohol.",
            "efectos_secundarios": "Ocasionalmente náusea leve o malestar epigástrico.",
            "efectos_adversos": "Hepatotoxicidad dosis-dependiente (>10–15 g adultos), erupciones graves raras.",
            "embarazo_lactancia": "Embarazo: primera elección analgésica/antipirética (dosis mínima efectiva). Lactancia: compatible.",
        },
    ),
    (
        ("amoxicilina", "clavul"),
        {
            "principio_activo": "Amoxicilina + Ácido Clavulánico",
            "grupo_terapeutico": "Antibiótico betalactámico con inhibidor de betalactamasas",
            "presentaciones_mexico": "Tabletas 500/125 mg y 875/125 mg; Suspensión 200/28.5, 400/57 y 600/42.9 mg/5 mL; Vial IV.",
            "indicaciones_medicas": "Infecciones bacterianas productoras de betalactamasas.",
            "farmacologia_mecanismo": "Inhibe síntesis de pared bacteriana; clavulanato bloquea betalactamasas.",
            "farmacocinetica": "Tmax 1–1.5 h; vida media ~1–1.3 h; excreción predominantemente renal.",
            "biodisponibilidad": "Amoxicilina ~75%–90%; clavulánico ~60%–75%.",
            "posologia_dosis": "Adultos: 875/125 mg VO c/12 h o 500/125 mg VO c/8 h por 7–10 días. Ajustar si TFG <30 mL/min.",
            "contraindicaciones_interacciones": "Alergia a penicilinas/betalactámicos; antecedente de hepatitis colestásica por este fármaco.",
            "efectos_secundarios": "Diarrea, náusea, candidiasis.",
            "efectos_adversos": "Anafilaxia, hepatitis colestásica, colitis por C. difficile.",
            "embarazo_lactancia": "Embarazo: uso aceptado cuando está indicado. Lactancia: compatible.",
        },
    ),
    (
        ("ceftriaxona",),
        {
            "principio_activo": "Ceftriaxona sódica",
            "grupo_terapeutico": "Cefalosporina de tercera generación",
            "presentaciones_mexico": "Solución inyectable 500 mg y 1 g (IM/IV).",
            "indicaciones_medicas": "Infecciones respiratorias bajas, IVU complicada, meningitis, sepsis, piel y tejidos blandos.",
            "farmacologia_mecanismo": "Bactericida; inhibe síntesis de pared celular.",
            "farmacocinetica": "Unión a albúmina 85%–95%; vida media 6–9 h; eliminación renal y biliar.",
            "biodisponibilidad": "IM/IV 100%.",
            "posologia_dosis": "Adultos: 1–2 g IV/IM c/24 h.",
            "contraindicaciones_interacciones": "Alergia a cefalosporinas; NO mezclar IV con soluciones con calcio.",
            "efectos_secundarios": "Dolor local IM, flebitis, diarrea leve.",
            "efectos_adversos": "Anafilaxia, lodo biliar reversible, colitis por C. difficile.",
            "embarazo_lactancia": "Embarazo: uso aceptado si está indicado. Lactancia: compatible.",
        },
    ),
    (
        ("omeprazol",),
        {
            "principio_activo": "Omeprazol",
            "grupo_terapeutico": "Inhibidor de la bomba de protones (IBP)",
            "presentaciones_mexico": "Cápsulas 10, 20 y 40 mg; Vial IV 40 mg.",
            "indicaciones_medicas": "ERGE, úlcera péptica, gastroprotección.",
            "farmacologia_mecanismo": "Inhibe irreversiblemente la H+/K+ ATPasa gástrica.",
            "farmacocinetica": "Metabolismo CYP2C19/CYP3A4; efecto >24 h; excreción renal/fecal.",
            "biodisponibilidad": "Oral 35%–60%.",
            "posologia_dosis": "Adultos: 20–40 mg VO c/24 h en ayuno 30 min antes del desayuno.",
            "contraindicaciones_interacciones": "Precaución con clopidogrel (CYP2C19), atazanavir/rilpivirina.",
            "efectos_secundarios": "Cefalea, dolor abdominal leve, flatulencia.",
            "efectos_adversos": "Uso crónico: hipomagnesemia, déficit de B12, C. difficile.",
            "embarazo_lactancia": "Embarazo/lactancia: generalmente compatible cuando el beneficio supera el riesgo.",
        },
    ),
    (
        ("losartan",),
        {
            "principio_activo": "Losartán potásico",
            "grupo_terapeutico": "Antagonista de receptores de angiotensina II (ARA-II)",
            "presentaciones_mexico": "Tabletas 50 mg y 100 mg.",
            "indicaciones_medicas": "Hipertensión arterial, nefropatía diabética tipo 2, insuficiencia cardiaca.",
            "farmacologia_mecanismo": "Bloqueo selectivo del receptor AT1.",
            "farmacocinetica": "Metabolismo CYP2C9/3A4 a metabolito activo E-3174; vida media 6–9 h.",
            "biodisponibilidad": "Oral ~33%.",
            "posologia_dosis": "Adultos: 50 mg VO c/24 h (25–100 mg/día).",
            "contraindicaciones_interacciones": "EMBARAZO contraindicado; hiperkalemia; estenosis renal bilateral. AINEs reducen su efecto.",
            "efectos_secundarios": "Mareo ortostático, astenia.",
            "efectos_adversos": "Hipotensión, hiperkalemia, lesión renal aguda.",
            "embarazo_lactancia": "Embarazo: CONTRAINDICADO. Lactancia: no recomendado.",
        },
    ),
    (
        ("metformina",),
        {
            "principio_activo": "Clorhidrato de Metformina",
            "grupo_terapeutico": "Biguanida (normoglucemiante)",
            "presentaciones_mexico": "Tabletas LI 500/850/1000 mg; XR 500/750/1000 mg.",
            "indicaciones_medicas": "Diabetes mellitus tipo 2, prediabetes de alto riesgo, SOP.",
            "farmacologia_mecanismo": "Reduce gluconeogénesis hepática y mejora sensibilidad a insulina.",
            "farmacocinetica": "No se metaboliza en hígado; vida media ~6.2 h; excreción renal sin cambios.",
            "biodisponibilidad": "Oral 50%–60%.",
            "posologia_dosis": "Adultos: iniciar 500–850 mg VO con alimentos; titular hasta 1700–2000 mg/día. Contraindicada si TFG <30.",
            "contraindicaciones_interacciones": "ERC TFG <30, cetoacidosis, hipoxemia severa.",
            "efectos_secundarios": "Diarrea, náusea, sabor metálico.",
            "efectos_adversos": "Acidosis láctica (rara), déficit de vitamina B12.",
            "embarazo_lactancia": "Evaluar riesgo-beneficio en embarazo; compatible en lactancia.",
        },
    ),
)

_REGLAS_JSON = (
    ' Responde únicamente con un objeto JSON válido, sin markdown ni texto adicional. '
    'No inventes dosis, indicaciones ni fuentes.'
)


@lru_cache(maxsize=1)
def _presentaciones_mexico() -> list[dict]:
    try:
        return json.loads((Path(config.STATIC_DIR) / "data" / "med_presentaciones_mx.json").read_text(encoding="utf-8"))["presentaciones"]
    except (OSError, ValueError, KeyError):
        return []


def _referencia_presentacion(ficha: dict) -> dict:
    pauta = ficha.get("pauta") or {}
    posologia = ficha.get("posologia") or " · ".join(
        filter(None, (ficha.get("uso"), pauta.get("dosis"), ficha.get("via") if pauta else "", pauta.get("frecuencia"), pauta.get("duracion")))
    )
    if not posologia:
        return {}
    return {"referencia": posologia, "fuente": ficha.get("fuente", "")}


def _fallback_medication_regimen(med_norm: str) -> Dict[str, str]:
    ficha = next((p for p in _presentaciones_mexico() if normalize_text(p["nombre"]).lower() == med_norm), None)
    if ficha:
        return {"dosis": "", "via": ficha["via"], "frecuencia": "", "duracion": "", "indicaciones": "", **ficha.get("pauta", {}), "fuente": ficha.get("fuente", ""), "uso": ficha.get("uso", "")}
    via = "ORAL"
    if re.search(r"\b(?:intravenosa|solucion iv|ampolleta|vial|liofilizado)\b", med_norm):
        via = "INTRAVENOSA"
    elif re.search(r"\b(?:intramuscular)\b", med_norm):
        via = "INTRAMUSCULAR"
    elif re.search(r"\b(?:oftalmic)\b", med_norm):
        via = "OFTÁLMICA"
    elif re.search(r"\b(?:otic)\b", med_norm):
        via = "ÓTICA"
    elif re.search(r"\b(?:crema|gel|pomada|unguento|topica)\b", med_norm):
        via = "TÓPICA"
    elif re.search(r"\b(?:inhalador|aerosol)\b", med_norm):
        via = "INHALATORIA"
    elif re.search(r"\b(?:nebuliz)\b", med_norm):
        via = "NEBULIZACIÓN"
    elif re.search(r"\b(?:ovulos|vaginal)\b", med_norm):
        via = "VAGINAL"
    elif re.search(r"\b(?:supositorio|rectal)\b", med_norm):
        via = "RECTAL"
    if via == "TÓPICA" or re.search(r"liberaci[oó]n|retard|prolongada|\bsr\b|\bxr\b", med_norm):
        return {"dosis": "", "via": via, "frecuencia": "", "duracion": "", "indicaciones": ""}
    nombre, _, detalle = med_norm.partition("(")
    activos = tuple(x.strip() for x in nombre.split("/"))
    for claves, tpl in _MED_REGIMEN_CATALOG:
        if claves in (("amoxicilina", "clavul"), ("trimetoprima", "sulfametoxazol")):
            if tuple(a.replace("acido clavulanico", "clavul").replace("clavulanato", "clavul") for a in activos) != claves:
                continue
        elif len(activos) != 1 or activos[0] not in claves:
            continue
        toma = re.fullmatch(r"(\d+(?:/\d+)? mg) \(1 (tableta|capsula|gragea)\)", tpl["dosis"])
        if not toma or tpl["via"] != "ORAL":
            continue
        cantidad, forma = toma.groups()
        fuerza = cantidad.replace("/", " mg/").replace(" ", "")
        if detalle.replace(" ", "") in (f"{fuerza},{forma}s)", f"{fuerza},{fuerza}/{forma},{forma}s)"):
            return dict(tpl)
    return {"dosis": "", "via": via, "frecuencia": "", "duracion": "", "indicaciones": ""}


def _leer_pauta_ia(texto: str) -> Optional[dict]:
    bruto = str(texto or "").strip()
    inicio = bruto.find("{")
    if inicio < 0:
        return None
    try:
        obj = json.loads(bruto[inicio : bruto.rindex("}") + 1])
    except ValueError:
        return None
    if not isinstance(obj, dict):
        return None
    if "esquemas" in obj or "estado" in obj:
        return _esquemas_ia(obj)
    return _toma_ia(obj)


def _toma_ia(obj: dict) -> Optional[dict]:
    alias = {"dosis_por_toma": "dosis", "via_de_administracion": "via", "duracion_del_tratamiento": "duracion", "intervalo": "frecuencia"}
    valores = {alias.get(normalize_text(k).lower().replace(" ", "_"), normalize_text(k).lower().replace(" ", "_")): v.strip() for k, v in obj.items() if isinstance(v, str)}
    if valores.get("motivo"):
        return {"motivo": valores["motivo"][:350]}
    pauta = {k: valores.get(k, "") for k in ("dosis", "via", "frecuencia", "duracion", "indicaciones")}
    for k in ("dosis", "via", "frecuencia"):
        if normalize_text(pauta[k]) in ("", "-", "...", "N/A", "NULL", "PENDIENTE"):
            return None
    return pauta


def _esquemas_ia(obj: dict) -> Optional[dict]:
    estado = normalize_text(str(obj.get("estado") or "")).lower().replace(" ", "_")
    if estado not in {"indicado", "no_indicado", "contraindicado"}:
        estado = "incierto"
    opciones = []
    for item in (obj.get("esquemas") if isinstance(obj.get("esquemas"), list) else [])[:8]:
        if isinstance(item, dict) and isinstance(item.get("indicacion"), str):
            toma = _toma_ia(item)
            if toma and "dosis" in toma:
                opciones.append({**toma, "indicacion": item["indicacion"].strip()[:180], "coincide": item.get("coincide") is True})
    motivo = str(obj.get("motivo") or obj.get("consideraciones") or "").strip()[:500]
    if not opciones and not motivo and estado not in {"no_indicado", "contraindicado"}:
        return None
    alternativas = []
    if estado in {"no_indicado", "contraindicado"} and isinstance(obj.get("alternativas"), list):
        alternativas = [a.strip() for a in obj["alternativas"][:6] if isinstance(a, str) and a.strip()]
    return {"estado": estado, "esquemas": opciones, "consideraciones": motivo, "alternativa": str(obj.get("alternativa") or "").strip()[:400], "alternativas": alternativas}


def _leer_ficha_ia(texto: str) -> Optional[dict]:
    try:
        raw = str(texto or "")
        obj = json.loads(raw[raw.index("{") : raw.rindex("}") + 1])
    except ValueError:
        return None
    if not isinstance(obj, dict):
        return None
    pos = obj.get("posologia_dosis") or obj.get("posologia")
    if isinstance(pos, dict):
        pos = " · ".join(f"{k}: {v}" for k, v in pos.items() if isinstance(v, str) and v.strip())
    if not isinstance(pos, str) or len(pos.strip()) < 8:
        return None
    return {**obj, "posologia_dosis": pos.strip()}


def _leer_opciones_ia(texto: str) -> Optional[dict]:
    try:
        obj = json.loads(texto[texto.index("{"):texto.rindex("}") + 1])
    except (TypeError, ValueError):
        return None
    if not isinstance(obj, dict) or not isinstance(obj.get("opciones"), list):
        return None

    def campo(dato, clave):
        valor = dato.get(clave)
        return valor.strip() if isinstance(valor, str) else ""

    motivo = campo(obj, "consideraciones")
    opciones = []
    vistos = set()
    for item in obj["opciones"]:
        if not isinstance(item, dict):
            continue
        nombre = campo(item, "principio_activo")
        razon = campo(item, "motivo")
        clave = normalize_text(nombre)
        if not nombre or not razon or clave in vistos:
            continue
        vistos.add(clave)
        opciones.append({"principio_activo": nombre, "motivo": razon, "precauciones": campo(item, "precauciones")})
    if not opciones and (obj["opciones"] or not motivo):
        return None
    return {"opciones": opciones, "consideraciones": motivo}


def _sugerir_por_diagnostico(datos, autorizados):
    datos = filtrar(datos)
    dx = datos.get("diagnostico_principal", "")
    if not re.search(r"\w", re.sub(r"\[[^]]+\]", "", dx)):
        raise ValueError("Escribe o selecciona un diagnóstico sin datos identificativos.")
    if not autorizados:
        raise ValueError("Para sugerir por diagnóstico, activa una clave y un modelo en Configuración → IA.")
    instrucciones = (
        "Apoya al médico en la selección de medicamentos en México. Considera el diagnóstico principal y "
        "los adicionales, la edad y su unidad, peso en kg, sexo, alergias y medicamentos ya registrados. "
        "No infieras datos ausentes ni des por descartadas contraindicaciones, embarazo o ajustes necesarios. "
        "Excluye alergias, duplicidades e interacciones. Si faltan datos indispensables, hay señales de alarma "
        "o no procede un fármaco, devuelve opciones vacías y explica qué revisar. "
        "Propón alternativas individuales, no un esquema combinado. Identifica el diagnóstico al que responde "
        "cada opción y sus precauciones. Usa solo el nombre genérico en español, sin marcas, dosis, concentración, "
        "pauta ni presentación. Responde con este formato: "
        '{"consideraciones":"","opciones":[{"principio_activo":"","motivo":"","precauciones":""}]}.'
        + _REGLAS_JSON
    )
    errores = []
    hit = run_first_available_key(instrucciones, datos, validar_respuesta=_leer_opciones_ia,
                                  errores=errores, autorizados=autorizados)
    if not hit:
        raise ValueError(" ".join(dict.fromkeys(errores)) or "No se obtuvo una propuesta de IA. Revisa tus claves activas.")
    resultado = _leer_opciones_ia(hit[0])
    catalogo = {normalize_text(n) for n in _terminos_catalogo()}
    catalogo.update(normalize_text(p["nombre"].split("(")[0]) for p in _presentaciones_mexico())
    actuales = [normalize_text(parte) for nombre in datos.get("medicamentos", [])
                for parte in nombre.split("(")[0].split("/") if parte.strip()]
    alergias = datos.get("alergias", "")
    previos = set(cotejar_medicamentos(actuales, alergias)["avisos"])
    avisos = []
    opciones = []
    for opcion in resultado["opciones"]:
        clave = normalize_text(opcion["principio_activo"])
        if clave not in catalogo:
            avisos.append("Se omitieron opciones sin coincidencia exacta en el catálogo local.")
            continue
        partes = [p.strip() for p in clave.split("/")]
        revision = cotejar_medicamentos([*actuales, *partes], alergias)
        conflictos = [a for a in revision["avisos"] if a not in previos]
        if conflictos or set(partes).intersection(actuales):
            avisos.extend(conflictos or ["Se omitió un principio activo que ya figura en la lista."])
            continue
        opciones.append(opcion)
    return {"modo": "online", "provider": hit[1], "model": hit[2], "opciones": opciones,
            "consideraciones": resultado["consideraciones"], "avisos": list(dict.fromkeys(avisos))}


def suggest_medication_regimen(
    medicamento: str,
    diagnosticos: str = "",
    diagnostico_principal: str = "",
    peso: str = "",
    edad_texto: str = "",
    alergias: str = "",
    sexo: str = "",
    diagnosticos_adicionales: Optional[list[str]] = None,
    autorizados=(),
    medicamentos: Optional[list[str]] = None,
) -> Dict[str, Any]:
    med_raw = (medicamento or "").strip()
    principal = (diagnostico_principal or diagnosticos.split(" · ")[0]).strip()
    user_msg = {"edad_texto": edad_texto, "peso": peso, "sexo": sexo, "alergias": alergias,
                "diagnostico_principal": principal, "diagnosticos_adicionales": diagnosticos_adicionales or [],
                "medicamentos": medicamentos or []}
    if not med_raw:
        return _sugerir_por_diagnostico(user_msg, autorizados)
    med_norm = normalize_text(med_raw).lower()
    ficha = next((p for p in _presentaciones_mexico() if normalize_text(p["nombre"]).lower() == med_norm), {})
    referencia = _referencia_presentacion(ficha)
    fallback = _fallback_medication_regimen(med_norm)
    al_norm = normalize_text(alergias)
    conflicto = bool(al_norm and al_norm not in ("NEGADAS", "NO", "NINGUNA", "NINGUNO") and any(a.strip() in al_norm for a in med_norm.upper().split("(")[0].split("/") if len(a.strip()) >= 4))

    def consulta(motivo: str, modo: str = "offline_local", **datos):
        return {"ok": False, "modo": modo, "medicamento": med_raw, "motivo": motivo, **referencia, **datos}

    if conflicto:
        return consulta("Posible alergia registrada. Verifica el principio activo antes de prescribir.", estado="contraindicado")

    errores: list[str] = []
    if _get_active_keys():
        sys_prompt = (
            "Asiste al médico en México. Usa la presentación exacta, edad, sexo, peso en kg, diagnósticos y alergias. "
            "Revisa también interacciones y duplicidades con los medicamentos ya registrados. "
            "No supongas datos faltantes. Si falta información para dosificar, devuelve estado incierto sin pauta y explica qué verificar. "
            "Distingue concentración de cantidad por toma. Devuelve JSON con: "
            '{"estado":"indicado|no_indicado|incierto|contraindicado","consideraciones":"","alternativa":"","alternativas":[],'
            '"esquemas":[{"indicacion":"","coincide":false,"dosis":"","via":"","frecuencia":"","duracion":"","indicaciones":""}]}.'
            + _REGLAS_JSON
        )
        user_msg.update(medicamento=med_raw, diagnosticos=diagnosticos)
        hit = run_first_available_key(sys_prompt, user_msg, timeout=22.0, validar_respuesta=_leer_pauta_ia,
                                      errores=errores, autorizados=autorizados)
        if hit:
            propuesta = _leer_pauta_ia(hit[0])
            if propuesta and "esquemas" in propuesta:
                opciones = propuesta["esquemas"]
                candidatas = [op for op in opciones if op.pop("coincide", False)]
                propuesta.update(provider=hit[1], model=hit[2])
                if len(candidatas) == 1 and propuesta["estado"] == "indicado" and principal:
                    elegida = candidatas[0]
                    propuesta["preferido"] = opciones.index(elegida)
                    return {"ok": True, "modo": "online", "medicamento": med_raw, **referencia, **propuesta, **elegida}
                return consulta(propuesta["consideraciones"] or "Confirma la indicación y el esquema aplicable.", "online", **propuesta)
            if propuesta and "motivo" in propuesta:
                return consulta(propuesta["motivo"], "online")
            if propuesta:
                return {"ok": True, "modo": "online", "provider": hit[1], "model": hit[2], "medicamento": med_raw, **propuesta}

    motivo = " ".join(dict.fromkeys(errores)) or "Sin clave de IA configurada."
    if all(fallback.get(k) for k in ("dosis", "via", "frecuencia")):
        return {"ok": True, "modo": "offline_local", "provider": "local", "aviso": motivo, "model": "Catálogo local", "medicamento": med_raw, **fallback}
    return consulta(motivo + " Sin pauta local para esta presentación; completa manualmente o configura una clave de IA.")


def get_medication_tech_sheet(medicamento: str, autorizados=()) -> Dict[str, Any]:
    med_raw = (medicamento or "").strip()
    if not med_raw:
        raise ValueError("Indique el nombre del medicamento.")
    med_norm = normalize_text(med_raw).lower()
    presentacion = next((p for p in _presentaciones_mexico() if normalize_text(p["nombre"]).lower() == med_norm), {})
    referencia = _referencia_presentacion(presentacion)
    posologia = referencia.get("referencia")
    fuente = referencia.get("fuente")
    matched = next((tpl for keys_t, tpl in _TECH_SHEET_DB if all(k in med_norm for k in keys_t)), None)

    errores: list[str] = []
    if _get_active_keys():
        sys_prompt = (
            "Eres farmacólogo clínico en México. Genera una ficha de referencia en español para la presentación exacta. "
            'Devuelve JSON: {"principio_activo":"","grupo_terapeutico":"","presentaciones_mexico":"","indicaciones_medicas":"",'
            '"farmacologia_mecanismo":"","farmacocinetica":"","biodisponibilidad":"","posologia_dosis":"",'
            '"contraindicaciones_interacciones":"","efectos_secundarios":"","efectos_adversos":"","embarazo_lactancia":""}'
            + _REGLAS_JSON
        )
        hit = run_first_available_key(sys_prompt, {"medicamento": med_raw}, timeout=22.0, validar_respuesta=_leer_ficha_ia,
                                      errores=errores, autorizados=autorizados)
        obj = _leer_ficha_ia(hit[0]) if hit else None
        if obj:
            if posologia:
                obj["posologia_dosis"] = posologia
            return {"ok": True, "modo": "online", "provider": hit[1], "model": hit[2], "medicamento": med_raw, "ficha": obj, "fuente_posologia": fuente}

    aviso = " ".join(dict.fromkeys(errores))
    if matched:
        return {
            "ok": True, "modo": "offline_local", "provider": "local",
            "model": "Vademécum Clínico Local (México)", "medicamento": med_raw,
            "ficha": {**matched, "posologia_dosis": posologia or matched["posologia_dosis"]},
            "fuente_posologia": fuente, "aviso": aviso,
        }
    fb = _fallback_medication_regimen(med_norm)
    return {
        "ok": True, "modo": "offline_local", "provider": "local",
        "model": "Referencia Farmacológica Local", "medicamento": med_raw,
        "fuente_posologia": fuente, "aviso": aviso,
        "ficha": {
            "principio_activo": med_raw.title(),
            "grupo_terapeutico": f"Vía habitual: {fb['via']} (configura una clave de IA para monografía completa).",
            "presentaciones_mexico": med_raw,
            "indicaciones_medicas": "Verificar indicación acorde a guías clínicas vigentes.",
            "farmacologia_mecanismo": "Consultar ficha técnica del fabricante.",
            "farmacocinetica": f"Vía {fb['via']}. Revisar ajuste renal/hepático si aplica.",
            "biodisponibilidad": "Variable según vía y forma farmacéutica.",
            "posologia_dosis": posologia or (" · ".join(v for v in (fb["dosis"], fb["via"], fb["frecuencia"], fb["duracion"]) if v) if fb["dosis"] else "Sin pauta local verificada."),
            "contraindicaciones_interacciones": "Verificar alergias e interacciones del paciente.",
            "efectos_secundarios": "Vigilar tolerancia clínica habitual.",
            "efectos_adversos": "Reacciones de hipersensibilidad o toxicidad dosis-dependiente.",
            "embarazo_lactancia": "Evaluar riesgo/beneficio según la edad gestacional o lactancia.",
        },
    }

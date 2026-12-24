import re
import unicodedata
from typing import Dict, List


def _strip_accents_upper(txt: str) -> str:
    txt = (txt or "").strip().upper()
    return "".join(c for c in unicodedata.normalize("NFKD", txt) if not unicodedata.combining(c))


_NON_MED_CLINICAL_NOISE_RE = re.compile(
    r"(?:"
    r"\bEXPLORACION\s+FISICA\b|\bEXAMEN\s+FISICO\b|\bGLASGOW\b|\bNORMOCEFAL\w*|\bPUPILAS\b|"
    r"\bISOCORIC\w*|\bNORMOREFLECTIV\w*|\bCABELLO\s+BIEN\s+IMPLANTADO\b|\bCAMPOS\s+PULMONARES\b|"
    r"\bRUIDOS\s+CARDIACOS\b|\bMURMULLO\s+VESICULAR\b|\bAMPLEXION\b|\bAMPLEXACION\b|\bPERISTALSIS\b|"
    r"\bIRRITACION\s+PERITONEAL\b|\bLLENADO\s+CAPILAR\b|\bTEGUMENTOS\b|\bADENOPATIAS\b|"
    r"\bADENOMEGALIAS\b|\bTUMORACIONES\b|\bVISCEROMEGALIAS\b|\bFONTANELA\b|\bBARLOW\b|"
    r"\bORTOL?R?LANI\b|\bMARCHA\s+(?:NO\s+EXPLORADA|NORMAL)\b|\bREFLEJOS\s+DE\s+ESTIRAMIENTO\b|"
    r"\bFUERZA\s+CONSERVADA\b|\bSENSIBILIDAD\s+CONSERVADA\b|\bABDOMEN\s+(?:BLANDO|GLOBOSO|PLANO|SEMIGLOBOSO)\b|"
    r"\bEXTREMIDADES\s+(?:INTEGRAS|SARCOPENICAS)\b|\bCONSCIENTE\s*,?\s*ORIENTAD\w*|\bCUELLO\s+CILINDRICO\b|"
    r"\bCAVIDAD\s+ORAL\s+NORMAL\b|\bSEPTUM\s+NASAL\b|\bNARINAS\s+PERMEABLES\b|\bCONDUCTOS\s+AUDITIVOS\b|"
    r"\bHEPATOMEGALIA\b|\bESPLENOMEGALIA\b|\bSILVERMAN\b|\bCAPURRO\b|\bAPGAR\b|\bPULSOS\s+PERIFERICOS\b|"
    r"\bROTS\s+NORMALES\b|\bTONO\s+MUSCULAR\b|\bUTERO\s+(?:EN\s+INVOLUCION|GRAVIDO)\b|\bLOQUIOS\b|"
    r"\bHERIDA\s+QUIRURGICA\b|\bDEHISCENCIA\b|"
    r"\bDIAGNOSTICO\s+AL\s+(?:INGRESO|EGRESO)\b|\bFECHA\s+DE\s+(?:INGRESO|EGRESO)\b|"
    r"\bSUBJETIVO\s*:|\bPADECIMIENTO\s+ACTUAL\b|\bANTECEDENTES\b|\bNIEGA\s+ALERGIAS\b|"
    r"\bNIEGA\s+TRANSFUSIONES\b|\bHOSPITALIZACION\s+PREVIA\b|\bRESUMEN\s+CLINICO\b|"
    r"\bENTERADO\s+DE\s+PACIENTE\b|\bESTANCIA\s+INTRAHOSPITALARIA\b|\bCRONICO\s*DEGENERATIV\w*|"
    r"\bREFIEREN?\s+NO\s+LLEVA\w*\s+CONTROL\b|\bSIN\s+CONTROL\s+MEDICAMENTOSO\b|"
    r"\bAL\s+PASE\s+DE\s+VISITA\b|\bPLANIFICACION\s+FAMILIAR\b|\bCONTROL\s+PRENATAL\b|"
    r"\b(?:MG|MGS|G|GR)\s*/\s*DL\b|\b(?:MEQ|MMOL)\s*/\s*L\b|\bML\s*/\s*MIN\b|"
    r"\b(?:LEUCOCITOS|PLAQUETAS|CREATININA|UREA|COLESTEROL|TRIGLICERIDOS|BILIRRUBINA|HTCO|HEMATOCRITO|HEMOGLOBINA|VGM|CHCM|GRANULOCITOS|ERITROCITOS|LINFOCITOS|TFGE)\b|"
    r"\b(?:TA|FC|FR|FCC|TEMP|SPO2|IMC|PESO|TALLA|GLUCOSA)\s*:|"
    r"\b(?:PECHUGA|TORTILLAS?|QUESADILLAS?|HUEVO\s+(?:REVUELTO|COCIDO)|ENSALADA|FRIJOLES|LENTEJAS|NOPALES|MANZANA|AVENA|YOGUR|ATUN|REQUESON|OMELETTE|GUISADO|ALBONDIGAS|PESCADO\s+BLANCO)\b"
    r")",
    flags=re.IGNORECASE,
)

_NON_MED_PREFIX_RE = re.compile(
    r"^(?:"
    r"DIETA\b|AYUNO\b|POSICION\b|CABECERA\b|SOLUCIONES?\b|CGE\b|CUIDADOS?\b|BANOS?\b|ASEO\b|"
    r"CURA\s+LOCAL\b|LAVADO\s+DE\s+MANOS\b|PREVENIR\b|NO\s+DORMIR\b|NO\s+SE\s+RECOMIENDA\b|"
    r"LACTANCIA\b|FORMULA\s+(?:NAN|ENFAMIL|OPTIMAL|LACTEA|INFANTIL)\b|CONSULTA\b|CITA\b|"
    r"ACUDIR\b|ANTE\s+CUALQUIER\b|EXPLICO\b|VIGILAR\b|DATOS\s+DE\s+ALARMA\b|SIGNOS\s+DE\s+ALARMA\b|"
    r"SE\s+DA\s+AVISO\b|SE\s+ENVIA\b|SE\s+REALIZA\b|REALIZA\s+REFERENCIA\b|REFERENCIA\b|"
    r"INTERCONSULTA\b|VALORACION\b|SEGUIMIENTO\b|PENDIENTE\b|ALTA\b|"
    r"SE\s+INDICA\s+(?:ULTRASONIDO|RX|TAC|ESTUDIO|LABORATORIO|BIOMETRIA)\b|"
    r"SEGUIR\s+INDICACIONES\b|CONTINUA\s+(?:CON\s+EL\s+MISMO|MANEJO|VIGILANCIA|CON\s+ANTIBIOTICOTERAPIA|CON\s+SOLUCIONES|CON\s+TERAPIA)\b|"
    r"DAR\s+MUCHO\s+LIQUIDO\b|BRINDAR\s+LACTANCIA\b|TOMAR\s+GLUCOSA\b|VALORES\s+NORMALES\b|"
    r"NINGUN[OA]?\b|MONITOR\b|FAMILIAR\s+PERMANENTE\b|REPOSO\b|ESTUDIOS?\b|LABORATORIOS?\b|"
    r"PRONOSTICO\b|ESTADO\s*:|PLAN\s+DE\s+ALTA\b|CONDUCTA\s+AL\s+EGRESO\b|TRATAMIENTO\s+CON\b|"
    r"IN[ID]+CACIONES\s+MEDICAS|REVALORACION\b|EN\s+HOJA\s+ANEXA\b|"
    r"DR\.?\s|DRA\.?\s|LIC\.?\s|CED\.?\s*PROF\b|CP\s*:|"
    r"PACIENTE\b|REFIERE\b|PRESENTA\b|INGRESA\b|ACUDE\b|ACTUALMENTE\b"
    r")",
    flags=re.IGNORECASE,
)

_TREATMENT_HEADER_RE = re.compile(
    r"^\s*(?:[1-9]\.\s*)?(?:"
    r"CONDUCTA\s+AL\s+EGRESO\s*:?|"
    r"PLAN\s+DE\s+ALTA\s*:?|"
    r"PLAN\s*(?:TERAPEUTICO|Y\s*TRATAMIENTO|DE\s*TRATAMIENTO|DE\s*MANEJO|DE\s*EGRESO|DOMICILIARIO|AMBULATORIO)?\s*(?::|$)|"
    r"TRATAMIENTO(?:\s*\(AMBULATORIO\)|\s+AMBULATORIO|\s+DOMICILIARIO|\s+AL\s+EGRESO|\s+FARMACOLOGICO|\s+MEDICO|\s+CON)?\s*(?:[:;]|$)|"
    r"TX(?:\s*\(AMBULATORIO\)|\s+AMBULATORIO|\s+DOMICILIARIO|\s+FARMACOLOGICO(?:\s+PRE?ESCRIPCION)?)?\s*(?:[:;]|$)|"
    r"MEDICAMENTOS\s*(?::|$)|"
    r"RECETA(?:\s+MEDICA)?\s*(?::|$)|"
    r"MANEJO\s+(?:AMBULATORIO|DOMICILIARIO|AL\s+EGRESO|FARMACOLOGICO)\s*(?::|$)|"
    r"INDICACIONES\s+(?:AL\s+EGRESO|DE\s+ALTA|DOMICILIARIAS|AMBULATORIAS)\s*(?::|$)|"
    r"ANALISIS\s+Y\s+PLAN\s*(?::|$)"
    r")(.*)$",
    flags=re.IGNORECASE,
)

_SECTION_STOP_RE = re.compile(
    r"^\s*(?:"
    r"(?:DR\.?|DRA\.?|LIC\.?)\s*[:.]?\s+[A-Z]|"
    r"CED\.?\s*PROF\b|CP\s*:|"
    r"[A-Z][A-Z\s]{5,45}\s*-\s*\d{6,10}\s*$|"
    r"EXPLORACION\s+FISICA\b|EXAMEN\s+FISICO\b|EF\s*[:–\-]|"
    r"SUBJETIVO\s*:|PADECIMIENTO\s+ACTUAL\s*:|ANTECEDENTES\b|APP\s*[:.]|RESUMEN\s+CLINICO\b|"
    r"DIAGNOSTICOS?\s*(?:AL\s+(?:INGRESO|EGRESO)|:)|DXS?\s*:|"
    r"LABORATORIOS?\s*:|ESTUDIOS\s+REALIZADOS\b|SIGNOS\s+VITALES\b|SOMATOMETRIA\b|"
    r"ESTADO\s*:|PRONOSTICO\s*:|"
    r"(?:5\.\s*)?CGE\b|CUIDADOS\s+GENERALES\s+DE\s+ENFERMER|"
    r"IN[ID]+CACIONES\s+MEDICAS|"
    r"\d{1,2}:\d{2}\s*(?:AM|PM)\b|"
    r"(?:TA|FC|FR|FCC|TEMP|SPO2|PESO|TALLA|IMC|GLUCOSA)\s*:"
    r")",
    flags=re.IGNORECASE,
)

_MED_DOSE_OR_FORM_RE = re.compile(
    r"(?:"
    r"\b\d+(?:[.,/]\d+)?\s*(?:MG|MGS|MCG|UG|GR|GRS|GRAMOS?|G|ML|CC|UI|%|GOTAS?|GTS|DISPAROS?|PUFFS?|SOBRES?|AMPOLLETAS?|AMPULAS?|OVULOS?|SUPOSITORIOS?|TABS?|TABLETAS?|CAPS?|CAPSULAS?|COMPRIMIDOS?|CUCHARADAS?|CUCHARADITAS?|APLICACIONES?)\b|"
    r"\b(?:TAB\.?|TABLETAS?|CAPS?\.?|CAPSULAS?|SUSP\.?|SUSPENSION|JARABE|SOLC\.?|SOLUCION|COLIRIO|CREMA|UNGUENTO|POMADA|GEL|OVULOS?|AEROSOL|MDI|INHALADOR|AMPOLLETAS?|SOL\.?\s*INY\.?|NEBULIZ\w*)\b"
    r")",
    flags=re.IGNORECASE,
)

_MED_REGIMEN_RE = re.compile(
    r"(?:"
    r"\bCADA\s+\d+\s*(?:H|HR|HRS|HRAS|HORAS?|MIN|DIAS?)\b|"
    r"\bC/\s*\d+\s*H\w*\b|"
    r"\b(?:VO|IV|IM|SC|SL|PRN|DU|VIA\s+ORAL|INTRAVENOS[OA]|INTRAMUSCULAR|SUBCUTANE[OA]|TOPICA|OFTALMIC[OA]|NASAL|INHALAD[OA]|RECTAL|VAGINAL)\b|"
    r"\b(?:POR|DURANTE|X)\s+\d+\s*(?:DIAS?|SEMANAS?|MES(?:ES)?|DOSIS)\b|"
    r"\b(?:AL\s+DIA|CADA\s+NOCHE|EN\s+AYUNAS|ANTES\s+DE\s+DORMIR|CON\s+LOS\s+ALIMENTOS|DOSIS\s+UNICA|EN\s+CASO\s+DE|APLICAR|TOMAR|DAR|ADMINISTRA\w*|A\s+TOLERANCIA)\b|"
    r"\b\d{1,2}:\d{2}\s*(?:AM|PM|HRS?)?\b"
    r")",
    flags=re.IGNORECASE,
)

_FULL_NOTE_MARKER_RE = re.compile(
    r"(?:^\s*(?:EXPLORACION\s+FISICA|EXAMEN\s+FISICO|EF\s*[:–\-]|SUBJETIVO\s*:|PADECIMIENTO\s+ACTUAL\s*:|DIAGNOSTICO\s+AL\s+INGRESO|ENTERADO\s+DE\s+PACIENTE)\b)",
    flags=re.IGNORECASE | re.MULTILINE,
)

_POSOLOGY_SPLIT_RE = re.compile(
    r"(?:"
    r"\b\d+(?:[.,/]\d+)?\s*(?:TABS?\.?|TABLETAS?|CAPS?\.?|CAPSULAS?|COMPRIMIDOS?|ML|GOTAS?|GTS|DISPAROS?|PUFFS?|SOBRES?|AMPOLLETAS?|AMPULAS?|OVULOS?|SUPOSITORIOS?|CUCHARADAS?|CUCHARADITAS?)\b|"
    r"\b(?:UNA|UNO|UN|DOS|TRES|MEDIA|MEDIO)\s+(?:TAB\.?|TABLETA|CAPSULA|GOTA|AMPOLLETA|SOBRE|CADA\s+\d+\w*)\b|"
    r"\b\d+(?:/\d+)?\s+(?=CADA\s+\d+|POR\s+\d+|DURANTE\s+\d+|X\s+\d+)|"
    r"\b(?:TOMAR|APLICAR|DAR|ADMINISTRA\w*|INHALAR|COLOCAR|MEZCLAR|OFRECER|VIA\s+ORAL|VO|IV|IM|SC|SL|INTRAVENOS[OA]|INTRAMUSCULAR|SUBCUTANE[OA]|CADA\s+\d+\w*|C/\s*\d+\w*|PRN|DOSIS\s+UNICA|DU)\b"
    r")",
    flags=re.IGNORECASE,
)


def is_non_medication_text(text: str) -> bool:
    raw = (text or "").strip()
    if not raw:
        return True
    norm = _strip_accents_upper(raw)
    norm_clean = re.sub(r"^[\s\-•*–—]+", "", norm).strip()
    if not norm_clean or len(norm_clean) < 3 or len(norm_clean) > 280:
        return True
    if _NON_MED_CLINICAL_NOISE_RE.search(norm_clean):
        return True
    if _NON_MED_PREFIX_RE.match(norm_clean):
        return True
    return False


def _extract_treatment_sections(texto_nota: str) -> List[str]:
    if not texto_nota:
        return []
    lines = texto_nota.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    sections: List[str] = []
    current_lines: List[str] = []
    in_section = False

    for raw_ln in lines:
        ln = raw_ln.strip()
        if not ln:
            continue
        norm_ln = _strip_accents_upper(ln)
        m_head = _TREATMENT_HEADER_RE.match(norm_ln)
        if m_head:
            if current_lines:
                sections.append("\n".join(current_lines))
                current_lines = []
            in_section = True
            rest_len = len(m_head.group(1))
            orig_rest = ln[len(ln) - rest_len :].strip(" :;-") if rest_len else ""
            if orig_rest:
                current_lines.append(orig_rest)
            continue
        if in_section:
            if _SECTION_STOP_RE.match(norm_ln):
                if current_lines:
                    sections.append("\n".join(current_lines))
                    current_lines = []
                in_section = False
                continue
            current_lines.append(ln)

    if current_lines:
        sections.append("\n".join(current_lines))
    return sections


def _split_section_into_candidates(section_text: str) -> List[str]:
    candidates: List[str] = []
    for raw_ln in section_text.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        ln = raw_ln.strip()
        if not ln:
            continue
        ln = re.sub(
            r"\s*(?:DR\.?|DRA\.?|LIC\.?)\s+[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ\s.]+(?:C[EÉ]D\.?\s*PROF\.?|CP\s*:).*$",
            "",
            ln,
            flags=re.IGNORECASE,
        ).strip()
        if not ln:
            continue
        if "--" in ln and re.search(r"(?<!-)-[A-ZÁÉÍÓÚÑ]{3,}", ln):
            chunks = re.split(r"(?<!-)-(?=[A-ZÁÉÍÓÚÑ]{3,})", ln)
        else:
            chunks = [ln]
        for ch in chunks:
            sub_parts = re.split(r"[•]+|(?<!\d)(?<!\.)(?<!\/)\s+(?=[1-9]\.\s+[A-ZÁÉÍÓÚÑ]{3,})", ch)
            for sp in sub_parts:
                cleaned = re.sub(
                    r"^\s*(?:[-•*–—]+|\d{1,2}\s*[.)]|[A-H]\s*[.)])\s*",
                    "",
                    sp,
                    flags=re.IGNORECASE,
                ).strip(" ;")
                if cleaned:
                    candidates.append(cleaned)
    return candidates


def _split_med_and_posologia(line: str) -> tuple[str, str]:
    s = re.sub(r"\s+", " ", (line or "").strip()).rstrip(".")
    if not s:
        return "", ""
    if "--" in s:
        left, right = s.split("--", 1)
        med, pos = left.strip(" .,;:-–—"), right.strip(" .,;:-–—")
        if len(med) >= 3:
            return med, pos
    m_mnb = re.match(r"^(MNB\s+[^:]{4,60}):\s*(.+)$", s, flags=re.IGNORECASE)
    if m_mnb:
        return m_mnb.group(2).strip(" ."), m_mnb.group(1).strip(" .")
    m_sep = re.match(r"^([^:–—]{3,85}?)(?:\s+[-–—]\s+|:\s+)(.+)$", s)
    if m_sep:
        left, right = m_sep.group(1).strip(" .,;:-–—"), m_sep.group(2).strip(" .,;:-–—")
        if len(left) >= 3 and right:
            return left, right
    m_par = re.match(r"^([^(]{3,65}\([^)]{2,45}\))\s+(.+)$", s)
    if m_par:
        return m_par.group(1).strip(" .,;:-–—"), m_par.group(2).strip(" .,;:-–—")
    norm_s = _strip_accents_upper(s)
    search_from = 3
    m_strength = re.search(
        r"\b\d+(?:[.,/]\d+)?\s*(?:MG|MGS|MCG|UG|GR|GRS|GRAMOS?|G|ML|CC|UI|%)(?:\s*/\s*\d+(?:[.,]\d+)?\s*(?:ML|MG|G))?\b",
        norm_s,
    )
    if m_strength and m_strength.start() >= 3:
        search_from = m_strength.end()
    m_pos = _POSOLOGY_SPLIT_RE.search(norm_s, pos=search_from)
    if not m_pos and search_from > 3:
        m_pos = _POSOLOGY_SPLIT_RE.search(norm_s, pos=3)
    if m_pos and m_pos.start() >= 3:
        med, pos = s[: m_pos.start()].strip(" .,;:-–—"), s[m_pos.start() :].strip(" .,;:-–—")
        if len(med) >= 3:
            return med, pos
    return s, ""


def extract_medications_from_text(
    texto_nota: str,
    max_items: int = 12,
    allow_headerless: bool = False,
) -> List[Dict[str, str]]:
    if not (texto_nota or "").strip():
        return []
    sections = _extract_treatment_sections(texto_nota)
    if not sections:
        if not allow_headerless:
            return []
        if _FULL_NOTE_MARKER_RE.search(_strip_accents_upper(texto_nota)):
            return []
        sections = [texto_nota]

    meds: List[Dict[str, str]] = []
    seen: set[str] = set()
    for sec in sections:
        for cand in _split_section_into_candidates(sec):
            if is_non_medication_text(cand):
                continue
            norm_cand = _strip_accents_upper(cand)
            if not _MED_DOSE_OR_FORM_RE.search(norm_cand):
                continue
            if not _MED_REGIMEN_RE.search(norm_cand):
                continue
            med_name, pos_txt = _split_med_and_posologia(cand)
            if not med_name or is_non_medication_text(med_name):
                continue
            norm_key = re.sub(r"[^A-Z0-9]+", " ", _strip_accents_upper(med_name)).strip()
            if not norm_key or norm_key in seen:
                continue
            seen.add(norm_key)
            norm_full = _strip_accents_upper(cand)
            gramaje_m = re.search(r"(\d+(?:[.,/]\d+)?\s*(?:MG|MGS|GR|GRS|G|MCG|ML|UI|%))", norm_full)
            cant_m = re.search(r"\b(\d+)\s*(?=TABLETA|CAPSULA|TABS?|CAPS?|AMPOLLETA|AMPULA|PIEZA|SOBRE|OVULO)", norm_full)
            dm = re.search(r"(?:POR|DURANTE|X)\s*(\d+)\s*(DIAS?|SEMANAS?|MES(?:ES)?)\b", norm_full)
            du = re.search(r"(\bDU\b|DOSIS\s+UNICA)", norm_full)
            dx = re.search(r"X\s*(\d+)\s*DOSIS\b", norm_full)
            dc = re.search(r"\b(INDEFINID[OA]|USO\s+CONTINUO|CONTINU[OA]|PERMANENTE|CRONIC[OA])\b", norm_full)
            dur = (
                f"DURANTE {dm.group(1)} {dm.group(2)}"
                if dm
                else "DOSIS UNICA"
                if du
                else f"X {dx.group(1)} DOSIS"
                if dx
                else "INDEFINIDO"
                if dc
                else ""
            )
            cant = cant_m.group(1) if cant_m else "1"
            meds.append(
                {
                    "medicamento": med_name,
                    "gramaje": gramaje_m.group(1) if gramaje_m else "",
                    "cantidad": f"{cant} CAJA",
                    "posologia": pos_txt,
                    "duracion": dur,
                }
            )
            if len(meds) >= max_items:
                return meds
    return meds


def parse_tratamiento_a_receta(texto_nota: str, max_items: int = 12) -> List[Dict[str, str]]:
    return extract_medications_from_text(texto_nota, max_items=max_items, allow_headerless=True)

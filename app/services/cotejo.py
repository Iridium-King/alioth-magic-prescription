"""Cotejo local básico de alergias, duplicidades e interacciones frecuentes."""
from app.db import normalize_text

# Reglas locales básicas de referencia clínica (siempre requieren revisión médica).
_REGLAS_INTERACCION = (
    (("AINE", "IBUPROF", "NAPROX", "DICLOFEN", "KETOROL", "MELOXIC", "CELECOXIB", "ASPIRIN", "ACETILSALIC"),
     "Duplicidad terapéutica de AINEs: mayor riesgo de sangrado gastrointestinal y daño renal."),
    (("PARACETAMOL", "ACETAMINOF"),
     "Posible duplicidad de paracetamol: vigilar dosis máxima diaria (≤4 g/día adultos)."),
    (("WARFARIN", "ACENOCUMAROL"),
     "Posible interacción con anticoagulante oral: vigilar INR y riesgo de sangrado."),
)

_PARES_RIESGO = (
    (("METRONIDAZOL",), ("ALCOHOL",), "Evitar alcohol durante y 48 h después de metronidazol."),
    (("LOSARTAN", "TELMISARTAN", "ENALAPRIL", "CAPTOPRIL", "LISINOPRIL", "VALSARTAN"),
     ("IBUPROF", "NAPROX", "DICLOFEN", "KETOROL", "MELOXIC"),
     "AINE + IECA/ARA-II: puede reducir efecto antihipertensivo y deteriorar función renal."),
    (("CIPROFLOX", "LEVOFLOX", "MOXIFLOX"),
     ("OMEPRAZOL", "PANTOPRAZOL", "ESOMEPRAZOL"),
     "Revisar horarios si se coadministran antiácidos o suplementos divalentes con fluoroquinolonas."),
    (("CLOPIDOGREL",), ("OMEPRAZOL", "ESOMEPRAZOL"),
     "Omeprazol/esomeprazol pueden reducir la activación de clopidogrel (preferir pantoprazol)."),
    (("CEFTRIAXONA",), ("CALCIO", "GLUCONATO DE CALCIO"),
     "Evitar administración IV simultánea de ceftriaxona con soluciones que contengan calcio."),
    (("WARFARIN", "ACENOCUMAROL"),
     ("IBUPROF", "NAPROX", "DICLOFEN", "KETOROL", "ASPIRIN", "ACETILSALIC", "AMOXIC", "METRONIDAZOL", "TRIMETOP", "CIPROFLOX"),
     "Anticoagulante oral + fármaco que puede potenciar INR o sangrado; vigilar estrechamente."),
)


def cotejar_medicamentos(medicamentos: list[str], alergias: str = "", paciente_id: int = 1, usuario_id: int = 1) -> dict:
    limpios = [str(m or "").strip() for m in medicamentos if str(m or "").strip()]
    norm_list = [normalize_text(m) for m in limpios]
    al_norm = normalize_text(alergias)
    avisos: list[str] = []

    for nombre in dict.fromkeys(norm_list):
        if norm_list.count(nombre) > 1:
            avisos.append(f"Medicamento repetido: {nombre}.")
        ingrediente = nombre.split("(")[0].strip()
        if len(ingrediente) >= 4 and (ingrediente in al_norm or
                any(len(a.strip()) >= 4 and a.strip() in ingrediente for a in al_norm.split(","))):
            avisos.append(f"Coincidencia con las alergias registradas: {nombre}.")

    # Duplicidades de AINE o paracetamol
    for grupo, msg in _REGLAS_INTERACCION:
        hits = [limpios[i] for i, n in enumerate(norm_list) if any(k in n for k in grupo)]
        if len(hits) >= 2 and (len({normalize_text(h).split()[0] for h in hits}) >= 1):
            if "WARFARIN" in grupo[0]:
                continue
            avisos.append(f"{msg} ({', '.join(hits)})")

    # Pares de riesgo
    for g1, g2, msg in _PARES_RIESGO:
        h1 = [limpios[i] for i, n in enumerate(norm_list) if any(k in n for k in g1)]
        h2 = [limpios[i] for i, n in enumerate(norm_list) if any(k in n for k in g2)]
        if h1 and h2:
            avisos.append(f"{msg} ({h1[0]} + {h2[0]})")

    # Alergias
    if al_norm and al_norm not in ("NEGADAS", "NO", "NINGUNA", "NINGUNO"):
        grupos_al = [
            (("PENICIL", "AMOXIC", "AMPICIL", "BETALACTAM"), ("PENICIL", "AMOXIC", "AMPICIL", "DICLOXAC", "CEFTRIA", "CEFALEX", "CEFUROX")),
            (("AINE", "IBUPROF", "NAPROX", "DICLOFEN", "KETOROL", "ASPIRIN"), ("IBUPROF", "NAPROX", "DICLOFEN", "KETOROL", "MELOXIC", "CELECOXIB", "METAMIZOL", "ASPIRIN")),
            (("SULFA", "TRIMETOP"), ("SULFA", "TRIMETOP")),
            (("PARACETAMOL", "ACETAMINOF"), ("PARACETAMOL", "ACETAMINOF")),
        ]
        for ga, gm in grupos_al:
            if any(k in al_norm for k in ga):
                for orig, n in zip(limpios, norm_list):
                    if any(k in n for k in gm):
                        avisos.append(f"Posible alergia cruzada con «{alergias}»: {orig}.")

    claves = {k for grupo, _ in _REGLAS_INTERACCION for k in grupo}
    claves.update(k for a, b, _ in _PARES_RIESGO for k in (*a, *b))
    fuera = [m for m, n in zip(limpios, norm_list) if not any(k in n for k in claves)]
    return {
        "paciente_id": paciente_id,
        "usuario_id": usuario_id,
        "avisos": list(dict.fromkeys(avisos)),
        "cobertura": "Revisión local básica de duplicidades, alergias registradas e interacciones frecuentes.",
        "catalogo": {"id": "local-v1", "vigente": True},
        "no_cubiertos": fuera,
    }

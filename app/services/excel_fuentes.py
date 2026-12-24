"""Vinculación y lectura compartida de archivos Excel (.xlsx/.xlsm) para autorellenado."""
import ctypes
import io
import json
import os
import re
from contextlib import ExitStack
from ctypes import wintypes
from datetime import date, datetime
from pathlib import Path
from threading import RLock
from typing import Any
from zipfile import ZipFile

import openpyxl
from openpyxl.utils import column_index_from_string, get_column_letter

from app.db import normalize_text, perfil_actual

_CACHE_LOCK = RLock()
_CACHE = {}
_VALID_EXTS = {".xlsx", ".xlsm"}

_GENERIC_READ = 0x80000000
_FILE_SHARE_ALL = 0x01 | 0x02 | 0x04
_OPEN_EXISTING = 3
_FILE_ATTRIBUTE_NORMAL = 0x80
_INVALID_HANDLE_VALUE = ctypes.c_void_p(-1).value


def _read_shared_bytes(path: Path) -> bytes:
    """Lee un archivo incluso si Microsoft Excel lo mantiene abierto (modo lectura compartida)."""
    try:
        return path.read_bytes()
    except PermissionError:
        if os.name != "nt":
            raise
    k32 = ctypes.windll.kernel32
    k32.CreateFileW.restype = wintypes.HANDLE
    handle = k32.CreateFileW(
        str(path),
        _GENERIC_READ,
        _FILE_SHARE_ALL,
        None,
        _OPEN_EXISTING,
        _FILE_ATTRIBUTE_NORMAL,
        None,
    )
    if handle == _INVALID_HANDLE_VALUE or handle is None:
        err = ctypes.GetLastError()
        raise PermissionError(f"No se pudo leer el archivo abierto (código Windows {err}).")
    try:
        chunks: list[bytes] = []
        buf = ctypes.create_string_buffer(65536)
        read = wintypes.DWORD(0)
        while True:
            ok = k32.ReadFile(handle, buf, 65536, ctypes.byref(read), None)
            if not ok:
                raise OSError(f"Error de lectura Windows ({ctypes.GetLastError()}).")
            if read.value == 0:
                break
            chunks.append(buf.raw[: read.value])
        return b"".join(chunks)
    finally:
        k32.CloseHandle(handle)


def _validar_ruta(ruta: str, *, comprobar: bool = True) -> Path:
    raw = str(ruta or "").strip().strip('"')
    if not raw:
        raise ValueError("Indica la ruta del archivo Excel.")
    path = Path(raw)
    if path.suffix.lower() not in _VALID_EXTS:
        raise ValueError("Solo se admiten archivos Excel .xlsx o .xlsm.")
    if comprobar and not path.is_file():
        raise ValueError(f"No se encontró el archivo: {raw}")
    return path


def _file_signature(path: Path) -> tuple[int, int]:
    st = path.stat()
    return (st.st_mtime_ns, st.st_size)


def limpiar_cache() -> None:
    with _CACHE_LOCK:
        for clave in list(_CACHE):
            if clave[0] == perfil_actual.get():
                del _CACHE[clave]


def _limpiar_celda(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, datetime):
        if val.year < 1901:
            return ""
        return val.strftime("%Y-%m-%d")
    if isinstance(val, date):
        if val.year < 1901:
            return ""
        return val.strftime("%Y-%m-%d")
    txt = str(val).strip()
    if txt in ("#N/A", "#REF!", "#VALUE!", "#DIV/0!", "None"):
        return ""
    return txt


def _normalizar_fecha(val: Any) -> str:
    if isinstance(val, (datetime, date)):
        return val.strftime("%Y-%m-%d") if val.year >= 1901 else ""
    s = _limpiar_celda(val)
    if not s:
        return ""
    m = re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})", s)
    if m:
        return f"{int(m.group(1)):04d}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    m = re.match(r"^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$", s)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if 1 <= mo <= 12 and 1 <= d <= 31 and 1900 <= y <= 2100:
            return f"{y:04d}-{mo:02d}-{d:02d}"
    return ""


def _calcular_edad_texto(fecha_iso: str) -> str:
    if not fecha_iso or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", fecha_iso):
        return ""
    try:
        fn = datetime.strptime(fecha_iso, "%Y-%m-%d").date()
    except ValueError:
        return ""
    hoy = date.today()
    meses = (hoy.year - fn.year) * 12 + (hoy.month - fn.month)
    if hoy.day < fn.day:
        meses -= 1
    if meses < 0:
        return ""
    anos = meses // 12
    if anos >= 1:
        return f"{anos} {'año' if anos == 1 else 'años'}"
    return f"{meses} {'mes' if meses == 1 else 'meses'}"


def _normalizar_edad(val: Any, fecha_iso: str) -> str:
    s = _limpiar_celda(val)
    if s:
        if re.fullmatch(r"\d+(?:\.0+)?", s):
            n = int(float(s))
            if 0 < n <= 125:
                return f"{n} {'año' if n == 1 else 'años'}"
        elif re.search(r"(?:año|ano|mes|dia|día)", s, re.I):
            return s
    return _calcular_edad_texto(fecha_iso)


def inspeccionar_archivo(ruta: str) -> dict[str, Any]:
    path = _validar_ruta(ruta)
    raw = _read_shared_bytes(path)
    wb = openpyxl.load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
    try:
        hojas = list(wb.sheetnames)
    finally:
        wb.close()
    return {
        "ruta": str(path),
        "nombre": path.name,
        "tamano_bytes": len(raw),
        "hojas": hojas,
    }


_DIAGNOSTICOS = ("diagnostico", "diagnostico_2", "diagnostico_3")


def _columnas_dx(columnas):
    mapeo = {}
    for c in columnas:
        h = normalize_text(c["header"])
        m = re.fullmatch(r"(?:I?DX|DIAG\.?|DIAGNOSTICOS?(?:\s+MEDICO)?)\s*[-_.:#º° ]*\s*(?:N[O°º]\.?\s*)?(1|2|3|PRINCIPAL|SECUNDARIO|TERCIARIO)?\s*:?", h)
        if not m:
            continue
        orden = m.group(1)
        if orden:
            idx = {"PRINCIPAL": "1", "SECUNDARIO": "2", "TERCIARIO": "3"}.get(orden, orden)
            mapeo.setdefault(_DIAGNOSTICOS[int(idx) - 1], c["col"])
        else:
            libre = next((k for k in _DIAGNOSTICOS if k not in mapeo), None)
            if libre:
                mapeo[libre] = c["col"]
    return mapeo


def _sugerir_mapeo(columnas: list[dict[str, Any]]) -> dict[str, str]:
    mapeo: dict[str, str] = _columnas_dx(columnas)
    # Primera pasada: priorizar "NOMBRE COMPLETO" sobre columnas separadas
    for c in columnas:
        h = normalize_text(c["header"])
        if h and re.search(r"NOMBRE\s*COMPLETO", h):
            mapeo["nombre"] = c["col"]
            break
    tiene_completo = "nombre" in mapeo
    for c in columnas:
        col = c["col"]
        h = normalize_text(c["header"])
        if not h:
            continue
        if not tiene_completo and "apellido_paterno" not in mapeo and re.search(r"APELLIDO\s*PATERNO|\bPATERNO\b", h):
            mapeo["apellido_paterno"] = col
        elif not tiene_completo and "apellido_materno" not in mapeo and re.search(r"APELLIDO\s*MATERNO|\bMATERNO\b", h):
            mapeo["apellido_materno"] = col
        elif "nombre" not in mapeo and re.search(r"\bNOMBRE\b|\bPACIENTE\b|\bEMPLEAD", h):
            mapeo["nombre"] = col
        elif "fecha_nacimiento" not in mapeo and re.search(r"NACIMIENTO|\bF\.?\s*NAC", h):
            mapeo["fecha_nacimiento"] = col
        elif "edad" not in mapeo and re.search(r"\bEDAD\b", h):
            mapeo["edad"] = col
        elif "sexo" not in mapeo and re.search(r"\bSEXO\b", h):
            mapeo["sexo"] = col
        elif "peso" not in mapeo and re.search(r"\bPESO\b", h):
            mapeo["peso"] = col
        elif "alergias" not in mapeo and re.search(r"\bALERG", h):
            mapeo["alergias"] = col
        elif not any(k in mapeo for k in _DIAGNOSTICOS) and re.search(r"DIAGN|\bIDX\b|\bDX\b", h):
            mapeo["diagnostico"] = col
        elif "extra" not in mapeo and re.search(r"\bPUESTO\b|\bUNIDAD\b|\bAREA\b|\bDEPARTAMENTO\b|\bNOMINA\b", h):
            mapeo["extra"] = col
    return mapeo


def inspeccionar_hoja(ruta: str, hoja: str, fila_encabezado: int | None = None) -> dict[str, Any]:
    path = _validar_ruta(ruta)
    raw = _read_shared_bytes(path)
    wb = openpyxl.load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
    try:
        if hoja not in wb.sheetnames:
            raise ValueError(f"La hoja «{hoja}» no existe en el archivo.")
        ws = wb[hoja]
        top_rows = list(ws.iter_rows(min_row=1, max_row=12, max_col=60, values_only=True))
        if fila_encabezado is None or fila_encabezado < 1:
            mejor_fila, mejor_score = 1, -1
            for idx, r in enumerate(top_rows, start=1):
                no_vacios = [v for v in r if _limpiar_celda(v)]
                textos = [v for v in no_vacios if isinstance(v, str)]
                score = len(no_vacios) + len(textos)
                if score > mejor_score:
                    mejor_score = score
                    mejor_fila = idx
            fila_encabezado = mejor_fila

        hdr_row = top_rows[fila_encabezado - 1] if 0 < fila_encabezado <= len(top_rows) else ()
        sample_row = top_rows[fila_encabezado] if fila_encabezado < len(top_rows) else ()
        columnas = []
        for idx, val in enumerate(hdr_row, start=1):
            header = _limpiar_celda(val)
            muestra = _limpiar_celda(sample_row[idx - 1]) if idx - 1 < len(sample_row) else ""
            if header or muestra:
                columnas.append({
                    "col": get_column_letter(idx),
                    "index": idx,
                    "header": header or f"Columna {get_column_letter(idx)}",
                    "muestra": muestra[:45],
                })
        return {
            "hoja": hoja,
            "fila_encabezado": fila_encabezado,
            "max_row": ws.max_row or 0,
            "columnas": columnas,
            "mapeo_sugerido": _sugerir_mapeo(columnas),
        }
    finally:
        wb.close()


def _col_idx(col: Any) -> int | None:
    s = str(col or "").strip().upper()
    if not s or not re.fullmatch(r"[A-Z]{1,3}", s):
        return None
    try:
        return column_index_from_string(s) - 1
    except ValueError:
        return None


def _leer_filas_hoja(ws, fila_encabezado: int, mapeo: dict[str, Any]) -> list[dict[str, Any]]:
    registros: list[dict[str, Any]] = []
    buscar_dx = not any(k in mapeo for k in _DIAGNOSTICOS[1:])
    if buscar_dx or "sexo" not in mapeo:
        encabezados = next(ws.iter_rows(min_row=fila_encabezado, max_row=fila_encabezado, max_col=60, values_only=True), ())
        columnas = [{"header": v, "col": get_column_letter(i)} for i, v in enumerate(encabezados, 1)]
        sugeridas = _columnas_dx(columnas) if buscar_dx else {}
        sugeridas["sexo"] = next((c["col"] for c in columnas if re.search(r"\bSEXO\b", normalize_text(c["header"]))), "")
        mapeo = {**sugeridas, **mapeo}
    idxs = {k: _col_idx(v) for k, v in mapeo.items() if k != "fila_encabezado"}
    needed = [i for i in idxs.values() if i is not None]
    if not needed:
        return []
    max_col = max(needed) + 1

    def get(row: tuple, key: str) -> Any:
        i = idxs.get(key)
        if i is None or i >= len(row):
            return None
        return row[i]

    for row_num, row in enumerate(
        ws.iter_rows(min_row=fila_encabezado + 1, max_col=max_col, values_only=True),
        start=fila_encabezado + 1,
    ):
        nombre_base = _limpiar_celda(get(row, "nombre"))
        ap = _limpiar_celda(get(row, "apellido_paterno"))
        am = _limpiar_celda(get(row, "apellido_materno"))
        if nombre_base and (ap or am) and normalize_text(ap) not in normalize_text(nombre_base):
            nombre = " ".join(part for part in (nombre_base, ap, am) if part)
        else:
            nombre = nombre_base or " ".join(part for part in (ap, am) if part)
        if not nombre or len(nombre) < 2:
            continue
        fn_iso = _normalizar_fecha(get(row, "fecha_nacimiento"))
        edad_txt = _normalizar_edad(get(row, "edad"), fn_iso)
        peso_raw = _limpiar_celda(get(row, "peso"))
        peso = re.sub(r"[^0-9.,]", "", peso_raw).replace(",", ".") if peso_raw else ""
        nombre_norm = normalize_text(nombre)
        extra = _limpiar_celda(get(row, "extra"))
        diagnosticos = list(dict.fromkeys(v for k in _DIAGNOSTICOS if (v := _limpiar_celda(get(row, k)))))
        registros.append({
            "fila": row_num,
            "hoja": ws.title,
            "nombre": nombre,
            "nombre_norm": nombre_norm,
            "buscable": nombre_norm + " " + normalize_text(extra) if extra else nombre_norm,
            "fecha_nacimiento": fn_iso,
            "edad_texto": edad_txt,
            "peso": peso,
            "sexo": normalize_text(_limpiar_celda(get(row, "sexo"))).strip(),
            "alergias": _limpiar_celda(get(row, "alergias")),
            "diagnostico": diagnosticos[0] if diagnosticos else "",
            "diagnosticos": diagnosticos,
            "extra": extra,
        })
    codigos = {r["sexo"] for r in registros}
    equivalencias = {"F": "Femenino", "FEMENINO": "Femenino", "MUJER": "Femenino",
                     "H": "Masculino", "HOMBRE": "Masculino", "MASCULINO": "Masculino",
                     "INTERSEXUAL": "Intersexual"}
    if ("F" in codigos) != ("H" in codigos):
        equivalencias["M"] = "Masculino" if "F" in codigos else "Femenino"
    for registro in registros:
        codigo = registro["sexo"]
        registro["sexo"] = equivalencias.get(codigo, "")
        registro["sexo_por_confirmar"] = bool(codigo and not registro["sexo"])
    return registros


def _abrir_para_busqueda(raw: bytes, hojas: list[str], stack: ExitStack):
    # Solo hacen falta los formatos numéricos para reconocer fechas y duraciones.
    try:
        from openpyxl.reader.excel import ExcelReader
        from openpyxl.styles.numbers import builtin_format_code, is_date_format, is_timedelta_format
        from openpyxl.worksheet._read_only import ReadOnlyWorksheet
        from openpyxl.xml.constants import ARC_STYLE
        from openpyxl.xml.functions import fromstring

        reader = ExcelReader(io.BytesIO(raw), read_only=True, data_only=True, keep_links=False)
        stack.callback(reader.archive.close)
        reader.read_manifest()
        reader.read_strings()
        reader.read_workbook()
        wb = reader.wb
        if ARC_STYLE in reader.valid_files:
            root = fromstring(reader.archive.read(ARC_STYLE))
            custom = {
                int(n.attrib["numFmtId"]): n.attrib["formatCode"]
                for n in root.findall("{*}numFmts/{*}numFmt")
            }
            ids = [int(x.get("numFmtId", 0)) for x in root.findall("{*}cellXfs/{*}xf")]
            codes = [custom.get(i, builtin_format_code(i)) for i in ids]
            wb._date_formats = {i for i, code in enumerate(codes) if is_date_format(code)}
            wb._timedelta_formats = {i for i, code in enumerate(codes) if is_timedelta_format(code)}
        return {
            sheet.name: ReadOnlyWorksheet(wb, sheet.name, rel.target, reader.shared_strings)
            for sheet, rel in reader.parser.find_sheets()
            if sheet.name in hojas and rel.Type.endswith("/worksheet")
        }
    except (ImportError, AttributeError, TypeError, KeyError, ValueError):
        # Si cambia la API interna de openpyxl, usar el lector estándar.
        wb = openpyxl.load_workbook(io.BytesIO(raw), read_only=True, data_only=True, keep_links=False)
        stack.callback(wb.close)
        return wb


def _partes_excel(raw: bytes):
    # Un guardado en otra pestaña no obliga a volver a convertir todas las filas.
    with ZipFile(io.BytesIO(raw)) as libro:
        return {p.filename: (p.CRC, p.file_size) for p in libro.infolist()}


def _firma_hoja(partes, ruta):
    if not ruta or ruta not in partes:
        return None
    return {k: v for k, v in partes.items()
            if k == ruta or (not k.startswith(("xl/worksheets/", "docProps/")) and k != "xl/calcChain.xml")}


def _leer_fuente(path: Path, fuente: dict[str, Any], errores: list[str]) -> list[dict[str, Any]]:
    mapeo = fuente.get("mapeo") or {}
    registros = []
    # Cada libro se carga una vez. Una lectura lenta no bloquea los demás.
    with _CACHE_LOCK:
        clave = (perfil_actual.get(), str(path).lower())
        if clave not in _CACHE:
            _CACHE[clave] = (RLock(), {})
        lock, hojas = _CACHE[clave]
    with lock, ExitStack() as stack:
        sig = _file_signature(path)
        raw = partes = wb = None
        for hoja in fuente.get("hojas") or []:
            cfg = mapeo[hoja] if isinstance(mapeo.get(hoja), dict) else mapeo
            if not any(_col_idx(cfg.get(k)) is not None for k in ("nombre", "apellido_paterno", "apellido_materno")):
                continue
            fila = int(cfg.get("fila_encabezado") or fuente.get("fila_encabezado") or 1)
            key = json.dumps([hoja, fila, cfg], sort_keys=True)
            cached = hojas.get(key)
            if cached and cached[0] == sig:
                registros.extend(cached[1])
                continue
            if raw is None:
                raw = _read_shared_bytes(path)
                partes = _partes_excel(raw)
            if cached and cached[3] and cached[3] == _firma_hoja(partes, cached[2]):
                hojas[key] = (sig, *cached[1:])
                registros.extend(cached[1])
                continue
            if wb is None:
                wb = _abrir_para_busqueda(raw, fuente["hojas"], stack)
            try:
                ws = wb[hoja]
                filas = _leer_filas_hoja(ws, fila, cfg)
            except Exception as exc:
                errores.append(f"{fuente.get('alias') or path.name} / {hoja}: {str(exc)[:120]}")
                continue
            ruta = getattr(ws, "_worksheet_path", None)
            hojas[key] = (sig, filas, ruta, _firma_hoja(partes, ruta))
            registros.extend(filas)
    return registros


def _registros(fuentes, errores):
    configurada = False
    for f in fuentes:
        if not f.get("activa") or not f.get("mapeo"):
            continue
        configurada = True
        alias = f.get("alias") or Path(f.get("ruta", "")).name
        try:
            # _file_signature ya consulta el archivo y detecta cambios.
            path = _validar_ruta(f.get("ruta", ""), comprobar=False)
            filas = _leer_fuente(path, f, errores)
        except FileNotFoundError:
            errores.append(f"{alias}: No se encontró el archivo Excel.")
            continue
        except Exception as exc:
            errores.append(f"{alias}: {str(exc)[:120]}")
            continue
        yield alias, filas
    if not configurada and any(f.get("activa") for f in fuentes):
        errores.append("En Excel, edita el vínculo y selecciona la columna de nombre.")


def preparar_fuentes(fuentes):
    errores = []
    total = sum(len(filas) for _, filas in _registros(fuentes, errores))
    return {"registros": total, "errores": errores}


def buscar_en_fuentes(fuentes: list[dict[str, Any]], query: str, limite: int = 20) -> dict[str, Any]:
    q_norm = normalize_text(query).strip()
    if len(q_norm) < 2:
        return {"resultados": [], "errores": []}
    primero, *resto = q_norm.split()
    resultados: list[dict[str, Any]] = []
    errores: list[str] = []
    vistos = set()

    for alias, filas in _registros(fuentes, errores):
        for item in filas:
            buscable = item["buscable"]
            if primero in buscable and (not resto or all(tok in buscable for tok in resto)):
                key = (item["nombre_norm"], item["fecha_nacimiento"], tuple(item["diagnosticos"]))
                if key in vistos:
                    continue
                vistos.add(key)
                resultados.append({
                    "fuente_alias": alias,
                    "hoja": item["hoja"],
                    "fila": item["fila"],
                    "nombre": item["nombre"],
                    "fecha_nacimiento": item["fecha_nacimiento"],
                    "edad_texto": item["edad_texto"],
                    "peso": item["peso"],
                    "sexo": item.get("sexo", ""),
                    "sexo_por_confirmar": item.get("sexo_por_confirmar", False),
                    "alergias": item["alergias"],
                    "diagnostico": item["diagnostico"],
                    "diagnosticos": item["diagnosticos"],
                    "extra": item["extra"],
                })
                if len(resultados) >= limite:
                    return {"resultados": resultados, "errores": errores}
    return {"resultados": resultados, "errores": errores}

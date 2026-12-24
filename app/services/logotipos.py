import base64
import io
import json
import re
from pathlib import Path

from PIL import Image, ImageOps

from app import config


def normalizar(raw, tamano=(480, 240)):
    archivo = io.BytesIO(raw) if isinstance(raw, bytes) else raw
    try:
        with Image.open(archivo, formats=("PNG", "JPEG", "WEBP")) as origen:
            gira = origen.getexif().get(274) in (5, 6, 7, 8)
            origen.thumbnail(tamano[::-1] if gira else tamano, Image.Resampling.LANCZOS)
            imagen = ImageOps.exif_transpose(origen).convert("RGBA")
            imagen.info.clear()
            salida = io.BytesIO()
            imagen.save(salida, "PNG")
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise ValueError("Elige una imagen PNG, JPG o WebP válida.") from exc
    return "data:image/png;base64," + base64.b64encode(salida.getvalue()).decode("ascii")


def reglas(guardadas, perfil):
    if perfil in ("hospital_publico", "hospital_privado"):
        perfil = "hospital_privado" if "hospital_privado" in guardadas else "hospital_publico"
    return guardadas.get(perfil, {
        "formatos": "medico",
        "portal": "medico" if perfil == "consultorio_privado" else "institucion",
    })


def personal(conn, medico_id):
    fila = conn.execute("SELECT imagen FROM logos_medicos WHERE medico_id=?", (medico_id,)).fetchone()
    return fila[0] if fila else ""


def resolver(conn, medico_id, destino="formatos"):
    cfg = dict(conn.execute("""SELECT clave, valor FROM config_sistema
        WHERE clave IN ('institucion_perfil','logos_por_perfil','hospital_logo_1')"""))
    perfil = cfg.get("institucion_perfil", "hospital_privado")
    eleccion = reglas(json.loads(cfg.get("logos_por_perfil") or "{}"), perfil)[destino]
    if eleccion == "medico":
        return personal(conn, medico_id)
    if eleccion == "institucion":
        url = cfg.get("hospital_logo_1", "")
        if re.fullmatch(r"/(?:media|api/config/branding/logo)/[\w.-]+\.(?:png|jpe?g|webp)", url, re.I):
            raiz = config.MEDIA_DIR if url.startswith("/media/") else config.BRANDING_DIR
            if (Path(raiz) / url.rsplit("/", 1)[1]).is_file():
                return url
    return ""

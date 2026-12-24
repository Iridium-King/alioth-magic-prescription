import base64
import io
import json
import math
import os
import re
import uuid
import zipfile
from html import escape
from pathlib import Path
from threading import RLock
from xml.etree import ElementTree as ET

from PIL import Image, ImageOps

from app import config
from app.db import perfil_actual


MAX_BYTES = 10 * 1024 * 1024
lock = RLock()
AREA = {"x": 8, "y": 26, "w": 84, "h": 56, "letra": 12}
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"


def _png(raw):
    with Image.open(io.BytesIO(raw)) as source:
        if source.width * source.height > 30_000_000:
            raise ValueError("La imagen supera 30 megapíxeles.")
        image = ImageOps.exif_transpose(source).convert("RGBA")
        image.thumbnail((3200, 4400))
        output = io.BytesIO()
        image.save(output, "PNG")
        return "data:image/png;base64," + base64.b64encode(output.getvalue()).decode("ascii")


def _xml(raw):
    if len(raw) > 4 * 1024 * 1024 or b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper():
        raise ValueError("El documento contiene XML no admitido.")
    return ET.fromstring(raw)


def _color(value, default="000000"):
    if re.fullmatch(r"[0-9A-Fa-f]{8}", str(value or "")):
        value = value[-6:]
    return "#" + (value if re.fullmatch(r"[0-9A-Fa-f]{6}", str(value or "")) else default)


def _word(z):
    document = _xml(z.read("word/document.xml"))
    section = document.find(".//" + W + "sectPr")
    size = section.find(W + "pgSz") if section is not None else None
    width, height = ((float(size.get(W + key, default)) / 1440 * 2.54) for key, default in (("w", "12240"), ("h", "15840"))) if size is not None else (21.59, 27.94)
    relations = {}
    rel_path = "word/_rels/document.xml.rels"
    if rel_path in z.namelist():
        relations = {r.get("Id"): r.get("Target", "") for r in _xml(z.read(rel_path)) if r.get("TargetMode") != "External"}

    def image(node):
        result = []
        extent=next((e for e in node.iter() if e.tag.endswith("}extent") and e.get("cx")),None)
        dimensions=f'width:{float(extent.get("cx"))/9525}px;height:{float(extent.get("cy"))/9525}px' if extent is not None else "height:auto"
        for element in node.iter():
            target = relations.get(element.get(R + "embed"), "")
            if not target.startswith("media/") or ".." in target.split("/"):
                continue
            raw = z.read("word/" + target)
            result.append(f'<img src="{_png(raw)}" style="max-width:100%;{dimensions}">')
        return "".join(result)

    def paragraph(node):
        style = node.find(W + "pPr")
        align = style.find(W + "jc") if style is not None else None
        alignment = align.get(W + "val") if align is not None else "left"
        if alignment not in ("left", "right", "center", "justify"):
            alignment = "left"
        parts = []
        for run in node.findall(".//" + W + "r"):
            props = run.find(W + "rPr")
            css = []
            if props is not None:
                for tag, declaration in (("b", "font-weight:700"), ("i", "font-style:italic"), ("u", "text-decoration:underline")):
                    item = props.find(W + tag)
                    if item is not None and item.get(W + "val") not in ("0", "false", "none"):
                        css.append(declaration)
                font = props.find(W + "sz")
                if font is not None:
                    css.append(f'font-size:{max(6, min(72, float(font.get(W + "val", "22")) / 2))}pt')
                color = props.find(W + "color")
                if color is not None:
                    css.append("color:" + _color(color.get(W + "val")))
                family = props.find(W + "rFonts")
                if family is not None:
                    name = re.sub(r"[^\w -]", "", family.get(W + "ascii", "Arial"))
                    css.append("font-family:" + name)
            text = "".join(escape(child.text or "") if child.tag == W + "t" else "<br>" if child.tag == W + "br" else "&emsp;" if child.tag == W + "tab" else "" for child in run)
            parts.append(f'<span style="{";".join(css)}">{text}</span>' + image(run))
        return f'<p style="margin:0 0 6pt;text-align:{alignment};min-height:1em">{"".join(parts)}</p>'

    def content(node):
        parts = []
        for child in node:
            if child.tag == W + "p":
                if child.find('.//' + W + 'br[@' + W + 'type="page"]') is not None:
                    break
                parts.append(paragraph(child))
            elif child.tag == W + "tbl":
                rows = []
                table_borders=child.find(W+"tblPr/"+W+"tblBorders")
                for row in child.findall(W + "tr"):
                    cells = []
                    for cell in row.findall(W + "tc"):
                        span = cell.find(W + "tcPr/" + W + "gridSpan")
                        colspan = int(span.get(W + "val", "1")) if span is not None else 1
                        css=["vertical-align:top","padding:3px"]
                        cell_borders=cell.find(W+"tcPr/"+W+"tcBorders")
                        for side in ("top","right","bottom","left"):
                            edge=cell_borders.find(W+side) if cell_borders is not None else None
                            if edge is None and table_borders is not None:
                                edge=table_borders.find(W+side)
                            if edge is not None and edge.get(W+"val") not in ("nil","none"):
                                css.append(f'border-{side}:1px solid {_color(edge.get(W+"color"))}')
                        shading=cell.find(W+"tcPr/"+W+"shd")
                        if shading is not None:
                            css.append("background:"+_color(shading.get(W+"fill"),"ffffff"))
                        cells.append(f'<td colspan="{max(1,min(50,colspan))}" style="{";".join(css)}">{content(cell)}</td>')
                    rows.append("<tr>" + "".join(cells) + "</tr>")
                parts.append('<table style="width:100%;border-collapse:collapse;table-layout:fixed">' + "".join(rows) + "</table>")
        return "".join(parts)

    header, footer = "", ""
    document_relations = relations
    if section is not None:
        for tag in ("header", "footer"):
            ref = section.find(W + tag + "Reference")
            target = relations.get(ref.get(R + "id"), "") if ref is not None else ""
            if re.fullmatch(r"(?:header|footer)\d+\.xml", target):
                part_rel="word/_rels/"+target+".rels"
                relations={r.get("Id"):r.get("Target", "") for r in _xml(z.read(part_rel)) if r.get("TargetMode")!="External"} if part_rel in z.namelist() else {}
                rendered = content(_xml(z.read("word/" + target)))
                relations=document_relations
                if tag == "header":
                    header = rendered
                else:
                    footer = rendered
    margin=section.find(W+"pgMar") if section is not None else None
    margins=[max(0,min(10,float(margin.get(W+side,"850"))/1440*2.54)) if margin is not None else 1.5 for side in ("top","right","bottom","left")]
    padding=" ".join(f"{n}cm" for n in margins)
    html = f'<div style="position:relative;height:100%;box-sizing:border-box;padding:{padding};font:11pt Arial;color:#000">{header}{content(document.find(W + "body"))}<div style="position:absolute;bottom:1cm;left:{margins[3]}cm;right:{margins[1]}cm">{footer}</div></div>'
    return {"html": html, "ancho_cm": width, "alto_cm": height}



def convertir(raw, filename):
    if not raw or len(raw) > MAX_BYTES:
        raise ValueError("La plantilla debe pesar entre 1 byte y 10 MB.")
    ext = Path(filename).suffix.lower()
    if ext == ".pdf":
        import pypdfium2 as pdfium
        with pdfium.PdfDocument(raw) as pdf:
            if not len(pdf):
                raise ValueError("El PDF está vacío.")
            page = pdf[0]
            try:
                width,height=page.get_size()
                bitmap=page.render(scale=min(3,3200/max(width,height)))
                try:
                    from app.services.recetario_mapeo import sugerir_diseno, ajustar_pagina
                    imagen=bitmap.to_pil()
                    result={"ancho_cm":width/72*2.54,"alto_cm":height/72*2.54}
                    propuesta=sugerir_diseno(page)
                    if propuesta:
                        if "medico" in propuesta["campos"]:
                            imagen=ajustar_pagina(imagen,propuesta)
                            result["ajuste_pdf"]=True
                        result["diseno_sugerido"]=propuesta
                    output=io.BytesIO()
                    imagen.save(output,"PNG")
                    result["imagen"]=_png(output.getvalue())
                finally:
                    bitmap.close()
            finally:
                page.close()
    elif ext in (".png", ".jpg", ".jpeg"):
        result={"imagen":_png(raw),"ancho_cm":21.59,"alto_cm":27.94}
    elif ext == ".docx":
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            if len(z.infolist()) > 2500 or sum(f.file_size for f in z.infolist()) > 50*1024*1024:
                raise ValueError("El archivo editable es demasiado grande.")
            if ext != ".xlsm" and any("vbaproject" in f.filename.lower() for f in z.infolist()):
                raise ValueError("Para libros con macros usa la extensión .xlsm.")
            result = _word(z)
    else:
        raise ValueError("Usa PDF, PNG/JPG, Word (.docx) o Excel (.xlsx/.xlsm).")
    if not all(math.isfinite(result[k]) and 3<=result[k]<=60 for k in ("ancho_cm","alto_cm")):
        raise ValueError("Revisa el tamaño de página de la plantilla.")
    return {**result,"nombre":Path(filename).name,"formato":ext[1:],"area":dict(AREA)}


def carpeta(medico_id):
    if type(medico_id) is not int or medico_id <= 0:
        raise ValueError("Médico no válido.")
    root=Path(config.BRANDING_DIR).resolve()
    carpeta_base = root / "recetarios"
    if perfil_actual.get() == "trabajo":
        carpeta_base /= "trabajo"
    folder = carpeta_base / str(medico_id)
    if not folder.resolve().is_relative_to(root):
        raise ValueError("Ruta de recetario no válida.")
    return folder


def leer(medico_id):
    with lock:
        file=carpeta(medico_id)/"actual.json"
        return json.loads(file.read_text(encoding="utf-8")) if file.is_file() else None


def _publicar(folder, data):
    tmp=folder/(uuid.uuid4().hex+".json")
    try:
        tmp.write_text(json.dumps(data,ensure_ascii=False),encoding="utf-8")
        os.replace(tmp,folder/"actual.json")
    finally:
        tmp.unlink(missing_ok=True)


def preparar(raw, filename, pdf_base=None, hoja=""):
    ext = Path(filename).suffix.lower()
    if ext in (".xlsx", ".xlsm"):
        if not raw or len(raw) > MAX_BYTES:
            raise ValueError("La plantilla debe pesar entre 1 byte y 10 MB.")
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            if len(z.infolist()) > 2500 or sum(f.file_size for f in z.infolist()) > 50*1024*1024:
                raise ValueError("El libro es demasiado grande.")
            if ext == ".xlsx" and any("vbaproject" in f.filename.lower() for f in z.infolist()):
                raise ValueError("Para libros con macros usa la extensión .xlsm.")
        if not pdf_base:
            raise ValueError("Selecciona la hoja y conviértela a PDF en el importador del recetario.")
        data=convertir(pdf_base,"plantilla.pdf")
        data.update(nombre=Path(filename).name, formato=ext[1:], hoja=hoja[:150], importador="recetario-personal")
    else:
        data=convertir(raw,filename)
    return data


def guardar(medico_id, raw, filename, pdf_base=None, hoja="", diseno=None):
    data=preparar(raw,filename,pdf_base=pdf_base,hoja=hoja)
    if diseno is not None:
        aplicar_diseno(data,diseno)
    with lock:
        folder=carpeta(medico_id)
        folder.mkdir(parents=True,exist_ok=True)
        original=folder/(uuid.uuid4().hex+Path(filename).suffix.lower())
        original.write_bytes(raw)
        data["original"]=original.name
        if data["formato"]=="pdf":
            anterior=leer(medico_id) or {}
            libro=anterior.get("original") if anterior.get("formato") in ("xlsx","xlsm") else anterior.get("libro_asociado")
            if libro:
                data["libro_asociado"]=libro
        _publicar(folder,data)
    return data


def archivo_original(medico_id, libro=False):
    data=leer(medico_id)
    if not data:
        raise ValueError("No hay plantilla.")
    original=str(data.get("libro_asociado" if libro else "original") or "")
    if not re.fullmatch(r"[a-f0-9]{32}\.(?:pdf|png|jpe?g|docx|xlsx|xlsm)",original):
        raise ValueError("Archivo no válido.")
    root=carpeta(medico_id).resolve()
    file=(root/original).resolve()
    if not file.is_relative_to(root):
        raise ValueError("Ruta no válida.")
    return file.read_bytes()


def aplicar_diseno(data, area):
    if not isinstance(area,dict):
        raise ValueError("Diseño de plantilla no válido.")
    diseno = None
    if "area" in area:
        diseno = area
        if not {"area", "campos", "limpiar", "firma"} <= set(diseno) <= {"area", "campos", "limpiar", "firma", "estilos", "contacto", "renglones"}:
            raise ValueError("Configuración de plantilla no válida.")
        area = diseno["area"]
    if not isinstance(area, dict):
        raise ValueError("Área de escritura no válida.")
    if set(area)!=set(AREA) or any(type(v) not in (float,int) or not math.isfinite(v) for v in area.values()) or not (0<=area["x"] and 0<=area["y"] and 5<=area["w"] and 5<=area["h"] and area["x"]+area["w"]<=100 and area["y"]+area["h"]<=100 and 8<=area["letra"]<=20):
        raise ValueError("El área de escritura debe caber en la hoja; la letra debe medir entre 8 y 20 puntos.")
    if diseno is not None:
        campos, limpiar = diseno["campos"], diseno["limpiar"]
        extras = {"direccion","telefono","correo","formacion"}
        permitidos = extras | {"paciente","edad","fecha","diagnostico","indicaciones","recomendaciones","alarmas","medico","cedula","tratamientoJustificante","logo"}
        if not isinstance(campos, dict) or not {"paciente", "edad", "fecha"} <= set(campos) <= permitidos or not isinstance(limpiar, list) or len(limpiar) > 20 or type(diseno["firma"]) is not bool:
            raise ValueError("Campos de plantilla no válidos.")
        contacto=diseno.get("contacto",{})
        if not isinstance(contacto,dict) or not contacto.keys() <= extras or any(not isinstance(v,str) or len(v)>1000 for v in contacto.values()):
            raise ValueError("Datos del consultorio no válidos.")
        filas=diseno.get("renglones",[])
        if not isinstance(filas,list) or len(filas)>10 or any(not isinstance(f,list) or len(f)!=3 for f in filas):
            raise ValueError("Renglones de medicamentos no válidos.")
        celdas=[r for f in filas for r in f]
        for rect in [*campos.values(), *limpiar, *celdas]:
            if not isinstance(rect, dict) or set(rect) != {"x", "y", "w", "h"} or any(type(v) not in (float, int) or not math.isfinite(v) for v in rect.values()) or not (0<=rect["x"] and 0<=rect["y"] and 1<=rect["w"] and 1<=rect["h"] and rect["x"]+rect["w"]<=100 and rect["y"]+rect["h"]<=100):
                raise ValueError("Las zonas deben caber dentro de la hoja.")
        estilos=diseno.get("estilos",{})
        if not isinstance(estilos,dict) or not set(estilos) <= set(campos):
            raise ValueError("Estilos de plantilla no válidos.")
        for estilo in estilos.values():
            if not isinstance(estilo,dict) or set(estilo)!={"letra","color","negrita","cursiva"} or type(estilo["letra"]) not in (int,float) or not math.isfinite(estilo["letra"]) or not 8<=estilo["letra"]<=20 or not re.fullmatch(r"#[a-fA-F0-9]{6}",str(estilo["color"])) or type(estilo["negrita"]) is not bool or type(estilo["cursiva"]) is not bool:
                raise ValueError("Estilo de campo no válido.")
        for r in celdas:
            if any(r[k]<area[k]-.001 or r[k]+r[m]>area[k]+area[m]+.001 for k,m in (("x","w"),("y","h"))):
                raise ValueError("Los renglones deben quedar dentro del tratamiento.")
        for zonas in ([area, *campos.values()], celdas):
            for i, rect in enumerate(zonas):
                if any(rect["x"] < otra["x"]+otra["w"]-0.01 and otra["x"] < rect["x"]+rect["w"]-0.01 and rect["y"] < otra["y"]+otra["h"]-0.01 and otra["y"] < rect["y"]+rect["h"]-0.01 for otra in zonas[i+1:]):
                    raise ValueError("Separa los campos y renglones de la receta.")
    data["area"]=area
    if diseno is not None:
        data.update(campos=campos, limpiar=limpiar, firma=diseno["firma"], estilos=estilos, contacto=contacto, renglones=filas)
    return data


def guardar_area(medico_id, area):
    with lock:
        data=leer(medico_id)
        if data is None:
            raise ValueError("Primero carga una plantilla.")
        aplicar_diseno(data,area)
        _publicar(carpeta(medico_id),data)
        return data


def quitar(medico_id):
    with lock:
        (carpeta(medico_id)/"actual.json").unlink(missing_ok=True)

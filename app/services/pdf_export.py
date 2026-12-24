import base64
import os
import re
import shutil
import subprocess
import tempfile
import time
from contextlib import contextmanager
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import HTTPException
from app import config

EDGE_CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]
if os.getenv("LOCALAPPDATA"):
    EDGE_CANDIDATES.extend([
        os.path.join(os.environ["LOCALAPPDATA"], r"Google\Chrome\Application\chrome.exe"),
        os.path.join(os.environ["LOCALAPPDATA"], r"Microsoft\Edge\Application\msedge.exe"),
    ])


def _browsers() -> list[str]:
    browsers = [p for p in EDGE_CANDIDATES if os.path.isfile(p)]
    if not browsers:
        browsers = [p for name in ("chrome", "msedge") if (p := shutil.which(name))]
    if not browsers:
        raise HTTPException(status_code=500, detail="No se encontró Microsoft Edge ni Chrome para exportar a PDF.")
    return browsers


@contextmanager
def _print_directory():
    tmp = tempfile.TemporaryDirectory()
    try:
        yield Path(tmp.name)
    finally:
        # Windows puede tardar en liberar los archivos del perfil tras la impresión.
        for delay in (0.1, 0.2, 0.4, 0.8, 1.6, 3.2):
            try:
                tmp.cleanup()
                break
            except OSError:
                time.sleep(delay)
        else:
            tmp.cleanup()


def _read_pdf(target: Path, wait: float) -> bytes | None:
    # Edge puede devolver código 0 mientras otro proceso sigue escribiendo el PDF.
    deadline = time.monotonic() + wait
    while True:
        try:
            pdf = target.read_bytes()
            if pdf.startswith(b"%PDF-") and pdf.rstrip().endswith(b"%%EOF"):
                return pdf
        except (FileNotFoundError, PermissionError):
            pass
        if time.monotonic() >= deadline:
            return None
        time.sleep(0.1)


_PRINT_TAGS = frozenset("""
    a abbr article aside b blockquote br button caption code col colgroup dd div dl dt em
    fieldset figure figcaption footer form h1 h2 h3 h4 h5 h6 header hr i img input
    label legend li main ol option p pre section select small span strong sub sup table
    tbody td textarea tfoot th thead tr u ul svg g path rect line circle polygon polyline text
""".split())
_VOID_TAGS = {"br", "col", "hr", "img", "input"}
_PRINT_ATTRS = frozenset("""
    alt align checked class colspan color dir disabled d fill height id lang points
    readonly rowspan selected stroke stroke-width title value width x x1 x2 y y1 y2
    cx cy r rx ry
""".split())
_PRINT_STYLESHEETS = {"css/app.css", "css/print_sheet.css"}
_IMAGE_TYPES = {
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".webp": "image/webp", ".gif": "image/gif",
}
_DATA_IMAGE = re.compile(r"data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+", re.IGNORECASE)
_BLOCKED_CONTENT = {"script", "iframe", "object", "embed", "template", "noscript", "title"}


def _local_image_data(src: str, cache: dict[str, str]) -> str:
    if _DATA_IMAGE.fullmatch(src):
        return src
    try:
        url = urlsplit(src)
    except ValueError:
        return ""
    if url.scheme or url.netloc:
        return ""
    path = url.path.lstrip("/")
    directory = None
    if path.startswith("media/"):
        directory = config.MEDIA_DIR
    elif path.startswith("api/config/branding/logo/"):
        directory = config.BRANDING_DIR
    if directory is None:
        return ""
    if path in cache:
        return cache[path]
    filename = path.split("/", 1)[1] if directory == config.MEDIA_DIR else path.removeprefix("api/config/branding/logo/")
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", filename):
        return ""
    root = Path(directory).resolve()
    image = (root / filename).resolve()
    mime = _IMAGE_TYPES.get(image.suffix.lower())
    if not mime or image.parent != root or not image.is_file():
        return ""
    encoded = base64.b64encode(image.read_bytes()).decode("ascii")
    cache[path] = f"data:{mime};base64,{encoded}"
    return cache[path]


class _PrintableFragment(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.styles: list[str] = []
        self.images: dict[str, str] = {}
        self.blocked: list[str] = []
        self.in_style = False

    def handle_starttag(self, tag, attrs):
        if tag in _BLOCKED_CONTENT:
            if tag != "embed":
                self.blocked.append(tag)
            return
        if self.blocked:
            return
        attributes = dict(attrs)
        if tag == "link" and attributes.get("rel") == "stylesheet":
            name = (attributes.get("href") or "").split("?", 1)[0].lstrip("/")
            if name in _PRINT_STYLESHEETS:
                self.styles.append((Path(config.STATIC_DIR) / name).read_text(encoding="utf-8"))
            return
        if tag == "style":
            self.in_style = True
            return
        if tag not in _PRINT_TAGS:
            return

        rendered = []
        for name, value in attrs:
            value = value or ""
            if name in _PRINT_ATTRS or name == "style":
                rendered.append(f' {name}="{escape(value, quote=True)}"')
            elif name == "viewbox" and tag == "svg":
                rendered.append(f' viewBox="{escape(value, quote=True)}"')
            elif name == "type" and tag == "input" and value in {"text", "checkbox", "radio", "date", "number", "hidden"}:
                rendered.append(f' type="{value}"')
            elif tag == "img" and name == "src":
                image = _local_image_data(value, self.images)
                if image:
                    rendered.append(f' src="{image}"')
        self.parts.append(f"<{tag}{''.join(rendered)}>")

    def handle_endtag(self, tag):
        if self.blocked:
            if tag == self.blocked[-1]:
                self.blocked.pop()
            return
        if tag == "style":
            self.in_style = False
        elif tag in _PRINT_TAGS and tag not in _VOID_TAGS:
            self.parts.append(f"</{tag}>")

    def handle_data(self, data):
        if self.blocked:
            return
        if self.in_style:
            self.styles.append(data)
        else:
            self.parts.append(escape(data, quote=False))


def _build_print_html(html_content: str, w_mm: float, h_mm: float) -> str:
    fragment = _PrintableFragment()
    fragment.feed(html_content)
    fragment.close()
    policy = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"
    styles = "\n".join(fragment.styles).replace("<", r"\3c ")
    page_css = (
        f"@page {{ size: {w_mm}mm {h_mm}mm; margin: 0; }}"
        "html, body { margin: 0; padding: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }"
    )
    return (
        '<!doctype html><html data-theme="light"><head><meta charset="utf-8">'
        f'<meta http-equiv="Content-Security-Policy" content="{policy}">'
        f'<style>{styles}\n{page_css}</style></head><body>{"".join(fragment.parts)}</body></html>'
    )


def render_html_to_pdf(html_content: str, paper: str = "carta", orientation: str = "portrait") -> bytes:
    if len(html_content) > 12_000_000:
        raise HTTPException(status_code=413, detail="El contenido de impresión excede el tamaño permitido.")
    browsers = _browsers()
    paper = (paper or "carta").lower()
    orientation = (orientation or "portrait").lower()

    if paper == "media_carta":
        w_mm, h_mm = (215.9, 139.7) if orientation == "landscape" else (139.7, 215.9)
    elif paper == "cuarto_carta":
        w_mm, h_mm = (139.7, 107.95)
    else:
        w_mm, h_mm = (215.9, 279.4) if orientation == "portrait" else (279.4, 215.9)

    full_html = _build_print_html(html_content, w_mm, h_mm)

    with _print_directory() as tmp:
        source = tmp / "doc.html"
        source.write_text(full_html, encoding="utf-8")
        for i, browser in enumerate(browsers):
            target = tmp / f"doc-{i}.pdf"
            profile = tmp / f"profile-{i}"
            cmd = [
                browser,
                "--headless=new",
                "--disable-gpu",
                "--disable-background-networking",
                "--disable-extensions",
                f"--user-data-dir={profile}",
                "--no-first-run",
                "--no-pdf-header-footer",
                f"--print-to-pdf={target}",
                source.as_uri(),
            ]
            try:
                res = subprocess.run(cmd, capture_output=True, timeout=45)
                pdf = _read_pdf(target, wait=10 if res.returncode == 0 else 0)
                if pdf:
                    return pdf
            except subprocess.TimeoutExpired as exc:
                if i == len(browsers) - 1:
                    raise HTTPException(status_code=504, detail="Se agotó el tiempo para generar el PDF.") from exc
            except OSError:
                continue
    raise HTTPException(status_code=500, detail="Los navegadores disponibles no generaron un PDF válido. Reintenta la operación.")

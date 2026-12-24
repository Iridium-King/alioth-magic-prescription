"""Lanzador portable silencioso para Alioth Magic Prescription (compatible con PyInstaller)."""
import http.client
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from app import APP_NAME, VERSION_ARMADOR

FROZEN = getattr(sys, "frozen", False)
BASE_DIR = Path(sys.executable).resolve().parent if FROZEN else Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("RECETARIO_DATA_DIR", str(BASE_DIR / "data"))).resolve()
LOG_FILE = DATA_DIR / "servidor.log"
PID_FILE = DATA_DIR / "server.pid"

HOST = "127.0.0.1"
PORT = 8010
URL = f"http://{HOST}:{PORT}"

BROWSER_CANDIDATES = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
]
if os.getenv("LOCALAPPDATA"):
    BROWSER_CANDIDATES.extend([
        os.path.join(os.environ["LOCALAPPDATA"], r"Microsoft\Edge\Application\msedge.exe"),
        os.path.join(os.environ["LOCALAPPDATA"], r"Google\Chrome\Application\chrome.exe"),
    ])


def servidor_activo():
    conn = http.client.HTTPConnection(HOST, PORT, timeout=3)
    try:
        conn.request("GET", "/api/health", headers={"Cache-Control": "no-cache"})
        respuesta = conn.getresponse()
        if respuesta.status == 200:
            estado = json.loads(respuesta.read(4096))
            if isinstance(estado, dict):
                return estado
    except ConnectionRefusedError:
        return None
    except (OSError, ValueError, http.client.HTTPException):
        pass
    finally:
        conn.close()
    return {}


def mismo_servidor(estado):
    try:
        pid = int(PID_FILE.read_text(encoding="utf-8").strip())
    except (OSError, ValueError):
        return False
    return (estado.get("app") == "generador-recetas" and estado.get("ok") is True
            and estado.get("pid") == pid and estado.get("version_armador") == VERSION_ARMADOR)


def open_app_window() -> None:
    browser = next((p for p in BROWSER_CANDIDATES if os.path.isfile(p)), None)
    if not browser:
        browser = shutil.which("msedge") or shutil.which("chrome")
    if browser:
        subprocess.Popen(
            [browser, f"--app={URL}", "--start-maximized", "--no-first-run", "--disable-extensions"],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    else:
        os.startfile(URL)


def main() -> None:
    os.chdir(BASE_DIR)
    reinicio = "--reinicio" in sys.argv
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    log_fp = open(LOG_FILE, "a", encoding="utf-8", buffering=1)
    sys.stdout = log_fp
    sys.stderr = log_fp

    reiniciar = False
    try:
        activo = servidor_activo()
        if activo is not None:
            if not mismo_servidor(activo):
                raise RuntimeError("El puerto 8010 ya está ocupado por otra versión o aplicación. "
                                   "Cierra la instancia anterior y vuelve a intentar.")
            if not reinicio:
                open_app_window()
            return

        import uvicorn
        from app.main import app

        class ServidorRecetario(uvicorn.Server):
            async def startup(self, sockets=None):
                await super().startup(sockets=sockets)
                if self.started:
                    PID_FILE.write_text(str(os.getpid()), encoding="utf-8")
                    if not reinicio:
                        open_app_window()

        servidor = ServidorRecetario(uvicorn.Config(
            app, host=HOST, port=PORT, log_level="warning", access_log=False, log_config=None,
        ))
        app.state.servidor = servidor
        servidor.run()
        reiniciar = app.state.ventanas.reiniciar
    except (Exception, SystemExit) as exc:
        import ctypes
        import traceback

        traceback.print_exc(file=log_fp)
        log_fp.flush()
        if os.name == "nt":
            ctypes.windll.user32.MessageBoxW(
                None,
                f"No se pudo iniciar {APP_NAME}:\n\n{exc}\n\nRevisa: {LOG_FILE}",
                f"Error al iniciar {APP_NAME}",
                0x10,
            )
    finally:
        try:
            if PID_FILE.is_file() and PID_FILE.read_text(encoding="utf-8").strip() == str(os.getpid()):
                PID_FILE.unlink(missing_ok=True)
        except OSError:
            pass
        log_fp.close()

    if reiniciar:
        if FROZEN:
            subprocess.Popen([sys.executable, "--reinicio"], close_fds=True)
        else:
            os.execl(sys.executable, f'"{sys.executable}"', f'"{Path(__file__).resolve()}"', "--reinicio")


if __name__ == "__main__":
    main()

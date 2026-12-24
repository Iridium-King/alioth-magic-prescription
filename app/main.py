import asyncio
import os
from contextlib import asynccontextmanager

from typing import Literal

from fastapi import Depends, FastAPI, Header, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app import APP_NAME, VERSION_APP, VERSION_ARMADOR, config
from app.db import init_db, perfil_actual
from app.routers import ai_router, documentos_router, excel_router, historial_router, recetario_router


class Ventanas:
    def __init__(self, servidor):
        self.servidor = servidor
        self.abiertas = 0
        self.reiniciar = False
        self.cierre = None
        self.esperar(60)

    def esperar(self, segundos=5):
        if self.cierre:
            self.cierre.cancel()
        if not self.abiertas:
            self.cierre = asyncio.get_running_loop().call_later(segundos, self.detener)

    def detener(self):
        self.servidor.should_exit = True

    async def conectar(self, ws):
        if self.servidor.should_exit:
            await ws.close()
            return
        self.abiertas += 1
        self.cierre.cancel()
        try:
            await ws.accept()
            await ws.send_text("lista")
            while True:
                if await ws.receive_text() == "reiniciar":
                    self.reiniciar = True
                    self.detener()
                    await ws.send_text("reiniciando")
                    await ws.close(code=1012)
                    return
        except WebSocketDisconnect:
            pass
        finally:
            self.abiertas -= 1
            if not self.abiertas and not self.servidor.should_exit:
                self.esperar()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    for perfil in ("personal", "trabajo"):
        token = perfil_actual.set(perfil)
        try:
            init_db()
        finally:
            perfil_actual.reset(token)
    if hasattr(_app.state, "servidor"):
        _app.state.ventanas = Ventanas(_app.state.servidor)
    yield


async def seleccionar_perfil(x_recetario: Literal["personal", "trabajo"] = Header("personal")):
    token = perfil_actual.set(x_recetario)
    try:
        yield
    finally:
        perfil_actual.reset(token)


app = FastAPI(title=APP_NAME, version=VERSION_APP, lifespan=lifespan,
              dependencies=[Depends(seleccionar_perfil)])

app.include_router(recetario_router.router)
app.include_router(documentos_router.router)
app.include_router(excel_router.router)
app.include_router(ai_router.router)
app.include_router(historial_router.router)


@app.get("/api/health")
def health(response: Response):
    response.headers["Cache-Control"] = "no-store"
    return {"ok": True, "app": "generador-recetas", "version": app.version,
            "version_armador": VERSION_ARMADOR, "pid": os.getpid()}


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return FileResponse(config.STATIC_DIR / "favicon.ico")


@app.websocket("/api/ventana")
async def ventana(ws: WebSocket):
    host = ws.headers.get("host")
    if (host not in ("127.0.0.1:8010", "localhost:8010")
            or ws.headers.get("origin") != f"http://{host}" or not hasattr(app.state, "ventanas")):
        await ws.close()
        return
    await app.state.ventanas.conectar(ws)


@app.get("/")
async def root(request: Request):
    headers = {"Cache-Control": "no-store"}
    if hasattr(app.state, "ventanas"):
        app.state.ventanas.esperar(30)
        if "no-cache" in request.headers.get("cache-control", "").lower():
            headers["Server-Timing"] = "recarga-completa"
    return FileResponse(config.STATIC_DIR / "index.html", headers=headers)


app.mount("/", StaticFiles(directory=str(config.STATIC_DIR), html=True), name="static")

import json
import sqlite3
import unicodedata
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import datetime
from typing import Iterator

from app import config

perfil_actual = ContextVar("perfil_actual", default="personal")


def normalize_text(text: str) -> str:
    txt = str(text or "").strip().upper()
    return "".join(c for c in unicodedata.normalize("NFKD", txt) if not unicodedata.combining(c))


def ruta_db(perfil=None):
    archivo = config.DB_PATH
    if (perfil or perfil_actual.get()) == "trabajo":
        return archivo.with_name(archivo.stem + "-trabajo" + archivo.suffix)
    return archivo


@contextmanager
def get_conn(*, perfil=None) -> Iterator[sqlite3.Connection]:
    config.DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(ruta_db(perfil)), timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS medico_perfil (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                prefijo TEXT NOT NULL DEFAULT 'Dr.',
                nombre TEXT NOT NULL DEFAULT '',
                especialidad TEXT NOT NULL DEFAULT '',
                cedula TEXT NOT NULL DEFAULT '',
                telefono TEXT NOT NULL DEFAULT '',
                correo TEXT NOT NULL DEFAULT '',
                direccion TEXT NOT NULL DEFAULT '',
                formacion TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS logos_medicos (
                medico_id INTEGER PRIMARY KEY,
                imagen TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS firmas_recetario (
                medico_id INTEGER PRIMARY KEY,
                imagen TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS config_sistema (
                clave TEXT PRIMARY KEY,
                valor TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS plantillas_diseno (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                nombre TEXT NOT NULL UNIQUE COLLATE NOCASE,
                contenido TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS favoritos_receta (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                medicamento TEXT NOT NULL,
                dosis TEXT NOT NULL,
                via TEXT NOT NULL,
                frecuencia TEXT NOT NULL,
                duracion TEXT NOT NULL,
                cantidad TEXT NOT NULL,
                UNIQUE(medicamento, dosis, via, frecuencia, duracion, cantidad)
            );

            CREATE TABLE IF NOT EXISTS favoritos_cuidados (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                seccion TEXT NOT NULL,
                texto TEXT NOT NULL,
                UNIQUE(seccion, texto)
            );

            CREATE TABLE IF NOT EXISTS ai_api_keys (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                provider TEXT NOT NULL,
                api_key TEXT NOT NULL,
                modelo TEXT NOT NULL DEFAULT '',
                prioridad INTEGER NOT NULL DEFAULT 1,
                activa INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS ai_claves_compartidas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                clave_id INTEGER NOT NULL UNIQUE REFERENCES ai_api_keys(id) ON DELETE CASCADE,
                modelo TEXT NOT NULL DEFAULT '',
                alternos TEXT NOT NULL DEFAULT '',
                prioridad INTEGER NOT NULL DEFAULT 1,
                activa INTEGER NOT NULL DEFAULT 0,
                respaldo INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS recetas_historial (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                folio TEXT NOT NULL DEFAULT '',
                paciente_nombre TEXT NOT NULL DEFAULT '',
                paciente_edad TEXT NOT NULL DEFAULT '',
                paciente_alergias TEXT NOT NULL DEFAULT '',
                paciente_peso TEXT NOT NULL DEFAULT '',
                diagnostico_principal TEXT NOT NULL DEFAULT '',
                diagnosticos_adicionales TEXT NOT NULL DEFAULT '[]',
                medicamentos_json TEXT NOT NULL DEFAULT '[]',
                cuidados_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS excel_fuentes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                alias TEXT NOT NULL DEFAULT '',
                ruta TEXT NOT NULL,
                hojas_json TEXT NOT NULL DEFAULT '[]',
                fila_encabezado INTEGER NOT NULL DEFAULT 1,
                mapeo_json TEXT NOT NULL DEFAULT '{}',
                activa INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL DEFAULT ''
            );
            """
        )
        columnas = {row[1] for row in conn.execute("PRAGMA table_info(ai_api_keys)")}
        if "alternos" not in columnas:
            conn.execute("ALTER TABLE ai_api_keys ADD COLUMN alternos TEXT NOT NULL DEFAULT ''")
        if "respaldo" not in columnas:
            conn.execute("ALTER TABLE ai_api_keys ADD COLUMN respaldo INTEGER NOT NULL DEFAULT 0")
        now = datetime.now().isoformat(timespec="seconds")
        conn.execute(
            """
            INSERT OR IGNORE INTO medico_perfil (id, prefijo, nombre, especialidad, cedula, updated_at)
            VALUES (1, 'Dr.', '', 'Médico General', '', ?)
            """,
            (now,),
        )
        conn.execute(
            "INSERT OR IGNORE INTO config_sistema (clave, valor) VALUES ('institucion_perfil', 'consultorio_privado')"
        )
        conn.execute(
            "INSERT OR IGNORE INTO config_sistema (clave, valor) VALUES ('logos_por_perfil', ?)",
            (json.dumps({"consultorio_privado": {"formatos": "medico", "portal": "medico"}}),),
        )
        conn.execute(
            "INSERT OR IGNORE INTO config_sistema (clave, valor) VALUES ('mostrar_qr', '1')"
        )


def get_perfil(conn: sqlite3.Connection) -> dict:
    row = conn.execute("SELECT * FROM medico_perfil WHERE id = 1").fetchone()
    if not row:
        return {
            "id": 1,
            "prefijo": "Dr.",
            "nombre": "",
            "especialidad": "",
            "cedula": "",
            "telefono": "",
            "correo": "",
            "direccion": "",
            "formacion": "",
            "rol": "medico",
        }
    data = dict(row)
    data["rol"] = "medico"
    return data

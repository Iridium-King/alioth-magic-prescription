# Alioth Magic Prescription (`A! MP`)

**ALIOTH ADHD LABS** · Versión `1.0.0` · Licencia MIT

Generador local e independiente de recetas médicas y resúmenes clínicos, pensado para consultorios y médicos que buscan rapidez, privacidad local y control total de su formato.

> **Aviso médico / legal:** Esta aplicación es una herramienta de apoyo administrativo. No sustituye el criterio clínico, diagnóstico ni responsabilidad profesional del médico. Verifica siempre dosis, vías, alergias e interacciones antes de firmar o imprimir cualquier receta.

## Características principales
- **Perfiles independientes (`Personal` / `Trabajo`)** con diseño, datos del médico, firma autógrafa y plantillas separadas.
- **Dictado por voz en tiempo real** (`es-MX`) con:
  - Formato estructurado compatible con el Asistente de Medicamentos (`NOMBRE CONCENTRACIÓN FORMA`, `TOMAR/APLICAR`, duración en apartado propio).
  - Comandos por voz para quitar medicamentos (`quitar ibuprofeno`, etc.) y botón manual `×` en la vista previa.
  - Generación automática de indicaciones generales y signos de alarma al detener el micrófono o mediante comandos (`agrega / genera / pon indicaciones o signos de alarma`).
  - Detección automática de duplicidades, alergias registradas/cruzadas e interacciones medicamentosas frecuentes.
  - Recuperación guiada del permiso de micrófono si se denegó en modo ventana.
- **Autodescubrimiento y respaldo de modelos IA**: consulta el catálogo `/models` disponible para cada clave configurada, prioriza modelos recientes y rápidos, y admite respaldo entre proveedores (opcional y explícito por privacidad).
- **Plantillas personalizables y Excel**: editor visual de ficha, tipografía, alineación, marca de agua, QR/folio e importación de pacientes desde archivos Excel locales.
- **Multi-idioma integrado**: Español, Inglés (`en`), Chino simplificado (`zh-CN`), Francés (`fr`), Coreano (`ko`) e Italiano (`it`) para la interfaz y los encabezados impresos de la receta.
- **100 % local y privado**: los datos se guardan exclusivamente en la carpeta `data/` local del usuario. El servidor escucha únicamente en `127.0.0.1:8010`.

## Uso desde código fuente (Windows)
```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\pythonw.exe run_server.py
```

## Generar paquete portable (Windows)
```powershell
powershell -ExecutionPolicy Bypass -File build_portable.ps1
```
El script compila en modo `--onedir` dentro de `dist/AliothMagicPrescription/`, verifica que no se incluya `data/` (claves, bases de datos, firma ni plantillas privadas) y empaqueta el resultado en `dist/AliothMagicPrescription-v1.0.0-portable.zip`.

> **Nota sobre la firma del ejecutable:** el script puede firmar localmente con un certificado de firma de código instalado en `Cert:\CurrentUser\My`. En equipos distintos al equipo emisor, Windows SmartScreen puede mostrar aviso si se utiliza un certificado autofirmado.

## Licencia
Distribuido bajo la licencia [MIT](LICENSE).

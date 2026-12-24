// Vinculación de archivos Excel (.xlsx/.xlsm) y autocompletado de pacientes
window.ExcelVinculos = (() => {
  const CAMPOS = [
    ["nombre", "Nombre completo"],
    ["apellido_paterno", "Apellido paterno (opcional)"],
    ["apellido_materno", "Apellido materno (opcional)"],
    ["fecha_nacimiento", "Fecha de nacimiento"],
    ["edad", "Edad"],
    ["sexo", "Sexo"],
    ["peso", "Peso (kg)"],
    ["alergias", "Alergias"],
    ["diagnostico", "Diagnóstico 1"],
    ["diagnostico_2", "Diagnóstico 2"],
    ["diagnostico_3", "Diagnóstico 3"],
    ["extra", "Dato extra (puesto / área / unidad)"],
  ];

  const ESPERA_BUSQUEDA_MS = 18;
  let fuentesCount = 0;

  let fuentesActuales = null;
  let peticionFuentes = null;
  let preparacion, ultimoInicio = -Infinity;

  function preparar() {
    if (!fuentesCount || preparacion || performance.now()-ultimoInicio < 1200) return;
    ultimoInicio = performance.now();
    const tarea = API.post("/api/excel/preparar", {}).catch(() => {
      if (preparacion===tarea) ultimoInicio = -Infinity;
    }).finally(() => { if(preparacion===tarea) preparacion = null; });
    preparacion=tarea;
  }
  window.addEventListener("focus", preparar);

  function contador(fuentes) {
    const activas = fuentes.filter((f) => f.activa);
    fuentesCount = new Set(activas.map((f) => f.ruta.trim().toLowerCase())).size;
    const badge = document.getElementById("excelCountBadge");
    if (badge) {
      badge.textContent = String(fuentesCount);
      badge.hidden = fuentesCount === 0;
    }
  }

  async function refrescarContador(recargar = false) {
    if (fuentesActuales) contador(fuentesActuales);
    if (!recargar && peticionFuentes) return peticionFuentes;
    if (!recargar && fuentesActuales) return fuentesActuales;
    const consulta = API.get("/api/excel/fuentes").then(({fuentes}) => {
      if (peticionFuentes === consulta) {
        const cambio = JSON.stringify(fuentesActuales)!==JSON.stringify(fuentes);
        fuentesActuales = fuentes;
        contador(fuentes);
        if (cambio) {
          ultimoInicio = -Infinity;
          if (preparacion) preparacion.then(preparar);
          else preparar();
        }
      }
      return fuentesActuales || [];
    }).catch(() => fuentesActuales || []).finally(() => {
      if (peticionFuentes === consulta) peticionFuentes = null;
    });
    peticionFuentes = consulta;
    return consulta;
  }

  const normalizar = texto => texto.trim().toUpperCase().normalize("NFKD").replace(/\p{M}/gu, "");

  function attachAutocomplete(inputEl, onSelect) {
    if (!inputEl || inputEl.dataset.excelAcBound) return;
    inputEl.dataset.excelAcBound = "1";

    const wrap = inputEl.closest(".ac-wrap") || inputEl.parentElement;
    wrap.style.position = "relative";
    const menu = document.createElement("div");
    menu.className = "excel-ac-menu hidden";
    menu.setAttribute("role", "listbox");
    wrap.append(menu);

    let timer, aviso, peticion;
    const recientes = new Map();
    const cancelar = () => {
      clearTimeout(timer);
      clearTimeout(aviso);
      peticion?.abort();
      peticion = null;
    };
    const cerrar = () => {
      cancelar();
      recientes.clear();
      menu.classList.add("hidden");
      menu.replaceChildren();
    };

    const mostrar = items => {
      menu.classList.remove("hidden");
      menu.innerHTML = items
        .map(
          (it, idx) => `
        <button type="button" class="excel-ac-item" data-idx="${idx}">
          <strong>${escHtml(it.nombre)}</strong>
          <small>${[
            it.edad_texto,
            it.fecha_nacimiento ? "Nac: " + fmtDateMX(it.fecha_nacimiento) : "",
            it.peso ? it.peso + " kg" : "",
            it.extra,
            it.diagnosticos?.length ? `${it.diagnosticos.length} dx · fila ${it.fila}` : "",
          ]
            .filter(Boolean)
            .map(escHtml)
            .join(" · ")} <em>(${escHtml(it.fuente_alias)} · ${escHtml(it.hoja)})</em></small>
        </button>`
        )
        .join("");
      menu.querySelectorAll("[data-idx]").forEach((btn) => {
        btn.onmousedown = (e) => {
          e.preventDefault();
          const chosen = items[Number(btn.dataset.idx)];
          cerrar();
          onSelect?.(chosen);
        };
      });
    };
    const mensaje = texto => {
      menu.innerHTML = `<div class="excel-ac-empty" role="status">${escHtml(texto)}</div>`;
      menu.classList.remove("hidden");
    };
    const buscar = async (q, parcial) => {
      const controller = peticion = new AbortController();
      const vigente = () => peticion === controller && document.activeElement === inputEl;
      if (!parcial) aviso = setTimeout(() => {
        if (vigente()) mensaje("Buscando en Excel…");
      }, 100);
      try {
        const res = await API.req(`/api/excel/buscar?q=${encodeURIComponent(q)}&limite=15`, {
          signal: AbortSignal.any([API.controller.signal, controller.signal])
        });
        if (!vigente()) return;
        const anteriores = res.resultados || [];
        if (recientes.size >= 8) recientes.delete(recientes.keys().next().value);
        recientes.set(normalizar(q), {items: anteriores, hora: performance.now()});
        if (anteriores.length) mostrar(anteriores);
        else mensaje(res.errores?.[0] || "Sin coincidencias en los archivos Excel vinculados.");
      } catch (e) {
        if (vigente() && e.name !== "AbortError") {
          recientes.clear();
          mensaje(e.message);
        }
      } finally {
        if (peticion === controller) {
          clearTimeout(aviso);
          peticion = null;
        }
      }
    };

    inputEl.addEventListener("input", () => {
      cancelar();
      const q = inputEl.value.trim();
      if (q.length < 2 || !fuentesCount) return cerrar();
      // La lista visible puede estar limitada a 15 filas. Completar siempre con la búsqueda del libro.
      const texto = normalizar(q);
      const tokens = texto.split(/\s+/);
      const base = [...recientes.keys()].filter(k=>texto.startsWith(k) &&
        performance.now()-recientes.get(k).hora < 5000).sort((a,b)=>b.length-a.length)[0];
      const coincidencias = (recientes.get(base)?.items || []).filter(it => {
        const clave = normalizar(it.nombre+" "+(it.extra || ""));
        return tokens.every(t => clave.includes(t));
      });
      if (coincidencias.length) mostrar(coincidencias);
      else {
        menu.classList.add("hidden");
        menu.replaceChildren();
      }
      if (texto.length===2 && !coincidencias.length) buscar(q, false);
      else timer = setTimeout(() => buscar(q, coincidencias.length), ESPERA_BUSQUEDA_MS);
    });
    inputEl.addEventListener("focus", () => {
      preparar();
      const q = inputEl.value.trim();
      if (q.length >= 2 && fuentesCount) buscar(q, false);
    });
    inputEl.addEventListener("blur", cerrar);
    inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Escape") cerrar();
    });
  }

  async function abrirModal(alCambiar, panel = openModal) {
    let fuentes = fuentesActuales || [];
    let editId = null;
    let hojasDisponibles = [];
    let hojasElegidas = new Set();
    let mapeoPorHoja = {};
    let infoHojaCache = {};

    const bd = panel(
      "Vincular archivos de Excel (Autorellenado)",
      `<div class="excel-modal-layout">
        <section class="excel-saved">
          <div class="row-between" style="margin-bottom:8px;">
            <strong>Archivos vinculados</strong>
            <button type="button" class="btn btn-ghost btn-xs" id="exRecargar">${uiIcon("refresh")} Actualizar lectura</button>
          </div>
          <div id="exLista" class="hist-list"></div>
          <div class="excel-test-box">
            <label for="exTestQ">Probar búsqueda en todos los archivos activos</label>
            <input id="exTestQ" type="search" placeholder="Escribe un nombre o apellido para comprobar...">
            <div id="exTestRes" class="excel-test-res"></div>
          </div>
        </section>

        <section class="excel-form">
          <div class="row-between" style="margin-bottom:6px;">
            <strong id="exFormTitle">Nuevo vínculo de Excel</strong>
            <button type="button" class="btn btn-ghost btn-xs hidden" id="exCancelEdit">Cancelar edición</button>
          </div>
          <div class="form-grid">
            <div class="span-2">
              <label for="exAlias">Nombre descriptivo (alias)</label>
              <input id="exAlias" type="text" placeholder="Ej. Filtros Sanitarios Diciembre">
            </div>
            <div class="span-2">
              <label for="exRuta">Ruta completa del archivo (.xlsx / .xlsm)</label>
              <div class="flex-gap" style="flex-wrap:nowrap;">
                <input id="exRuta" type="text" placeholder="Ej. C:\\Users\\...\\12. DICIEMBRE 26.XLSM" style="flex:1;">
                <button type="button" class="btn btn-soft btn-sm" id="exExaminar" style="white-space:nowrap;">Examinar…</button>
                <button type="button" class="btn btn-soft btn-sm" id="exLeerHojas" style="white-space:nowrap;">Leer hojas</button>
              </div>
              <small class="text-muted">Funciona incluso si el archivo está abierto en Excel (lectura compartida segura).</small>
            </div>
          </div>
          <p id="exEstado" role="status" class="text-muted" style="font-size:12.5px;margin:8px 0;"></p>
          <div id="exHojasWrap" hidden>
            <label>1. Selecciona la hoja o las hojas con datos</label>
            <div id="exHojasChecks" class="excel-sheets-grid"></div>
            <label style="margin-top:12px;">2. Elige en qué columna está cada dato por hoja</label>
            <div id="exMapeos"></div>
          </div>
          <div class="row-between" style="margin-top:12px;">
            <label class="rx-inline-check"><input id="exActiva" type="checkbox" checked> Vínculo activo para autorellenado</label>
            <button type="button" class="btn btn-primary btn-sm" id="exGuardar" disabled>${uiIcon("save")} Guardar vínculo</button>
          </div>
        </section>
      </div>`,
      `<button type="button" class="btn" onclick="closeModal()">Cerrar</button>`,
      true
    );
    bd.classList.add("excel-config-modal");

    const $ = (s) => bd.querySelector(s);
    const setEstado = (msg, err = false) => {
      const el = $("#exEstado");
      el.textContent = msg;
      el.style.color = err ? "var(--danger)" : "var(--muted)";
    };

    const actualizarBotonGuardar = () => {
      $("#exGuardar").disabled = !$("#exRuta").value.trim() || hojasElegidas.size === 0;
    };

    const renderMapeoHoja = (hoja) => {
      const info = infoHojaCache[hoja];
      if (!info) return `<div class="excel-map-card"><strong>${escHtml(hoja)}</strong><small> Cargando columnas...</small></div>`;
      const cfg = (mapeoPorHoja[hoja] ||= { fila_encabezado: info.fila_encabezado, ...info.mapeo_sugerido });
      const opts = (selected) =>
        `<option value="">— No usar —</option>` +
        info.columnas
          .map(
            (c) =>
              `<option value="${escHtml(c.col)}" ${c.col === selected ? "selected" : ""}>${escHtml(c.col)} — ${escHtml(c.header)}${
                c.muestra ? ` (ej: ${escHtml(c.muestra)})` : ""
              }</option>`
          )
          .join("");
      return `
        <div class="excel-map-card" data-map-sheet="${escHtml(hoja)}">
          <div class="row-between" style="margin-bottom:8px;">
            <div><strong>Hoja: ${escHtml(hoja)}</strong> <small class="text-muted">(${info.max_row} filas aprox.)</small></div>
            <label class="excel-hdr-row">Fila encabezado
              <input type="number" min="1" max="30" value="${Number(cfg.fila_encabezado || 1)}" data-hdr-input="${escHtml(hoja)}">
              <button type="button" class="btn btn-soft btn-xs" data-hdr-reload="${escHtml(hoja)}">Aplicar</button>
            </label>
          </div>
          <div class="excel-map-grid">
            ${CAMPOS.map(
              ([k, label]) => `
              <div>
                <label>${escHtml(label)}</label>
                <select data-map-field="${k}" data-map-hoja="${escHtml(hoja)}">${opts(cfg[k] || "")}</select>
              </div>`
            ).join("")}
          </div>
        </div>`;
    };

    const renderMapeos = () => {
      const cont = $("#exMapeos");
      const sel = [...hojasElegidas];
      if (!sel.length) {
        cont.innerHTML = `<p class="text-muted" style="font-size:12.5px;margin:4px 0;">Marca al menos una hoja para mapear sus columnas.</p>`;
        actualizarBotonGuardar();
        return;
      }
      cont.innerHTML = sel.map(renderMapeoHoja).join("");
      cont.querySelectorAll("[data-map-field]").forEach((select) => {
        select.onchange = () => {
          const h = select.dataset.mapHoja;
          mapeoPorHoja[h] = mapeoPorHoja[h] || {};
          if (select.value) mapeoPorHoja[h][select.dataset.mapField] = select.value;
          else delete mapeoPorHoja[h][select.dataset.mapField];
        };
      });
      cont.querySelectorAll("[data-hdr-reload]").forEach((btn) => {
        btn.onclick = async () => {
          const h = btn.dataset.hdrReload;
          const inp = cont.querySelector(`[data-hdr-input="${CSS.escape(h)}"]`);
          const fila = Math.max(1, Number(inp?.value || 1));
          await cargarHoja(h, fila, true);
        };
      });
      actualizarBotonGuardar();
    };

    const cargarHoja = async (hoja, fila = null, reemplazarMapeo = false) => {
      const ruta = $("#exRuta").value.trim().replace(/^"|"$/g, "");
      try {
        const res = await API.post("/api/excel/hoja", { ruta, hoja, fila_encabezado: fila });
        infoHojaCache[hoja] = res;
        if (reemplazarMapeo || !mapeoPorHoja[hoja]) {
          mapeoPorHoja[hoja] = { fila_encabezado: res.fila_encabezado, ...res.mapeo_sugerido };
        }
        const cfg = mapeoPorHoja[hoja];
        cfg.sexo ??= res.mapeo_sugerido.sexo || "";
        if (!("diagnostico_2" in cfg) && !("diagnostico_3" in cfg)) {
          for (const k of ["diagnostico","diagnostico_2","diagnostico_3"]) cfg[k] ??= res.mapeo_sugerido[k] || "";
        }
        renderMapeos();
      } catch (e) {
        setEstado(`Error leyendo hoja «${hoja}»: ${e.message}`, true);
      }
    };

    const renderHojas = () => {
      const wrap = $("#exHojasWrap");
      wrap.hidden = !hojasDisponibles.length;
      const box = $("#exHojasChecks");
      box.innerHTML = hojasDisponibles
        .map(
          (h) => `
        <label class="excel-sheet-chip">
          <input type="checkbox" value="${escHtml(h)}" ${hojasElegidas.has(h) ? "checked" : ""}>
          <span>${escHtml(h)}</span>
        </label>`
        )
        .join("");
      box.querySelectorAll("input[type=checkbox]").forEach((cb) => {
        cb.onchange = async () => {
          const h = cb.value;
          if (cb.checked) {
            hojasElegidas.add(h);
            renderMapeos();
            if (!infoHojaCache[h]) await cargarHoja(h);
          } else {
            hojasElegidas.delete(h);
            renderMapeos();
          }
        };
      });
      renderMapeos();
    };

    const leerHojas = async (conservar = false) => {
      const ruta = $("#exRuta").value.trim().replace(/^"|"$/g, "");
      if (!ruta) return setEstado("Escribe o pega la ruta completa del archivo Excel.", true);
      setEstado("Leyendo hojas del archivo Excel...");
      $("#exLeerHojas").disabled = true;
      try {
        const info = await API.post("/api/excel/inspeccionar", { ruta });
        $("#exRuta").value = info.ruta;
        if (!$("#exAlias").value.trim()) $("#exAlias").value = info.nombre.replace(/\.(xlsx|xlsm)$/i, "");
        hojasDisponibles = info.hojas || [];
        if (!conservar) {
          hojasElegidas = new Set();
          mapeoPorHoja = {};
          infoHojaCache = {};
        }
        renderHojas();
        setEstado(`${hojasDisponibles.length} hoja(s) detectadas en ${info.nombre}. Selecciona las que contienen tus pacientes.`);
        if (conservar) {
          for (const h of hojasElegidas) {
            if (hojasDisponibles.includes(h)) {
              const fila = mapeoPorHoja[h]?.fila_encabezado || null;
              await cargarHoja(h, fila, false);
            }
          }
        }
      } catch (e) {
        setEstado(e.message, true);
      } finally {
        $("#exLeerHojas").disabled = false;
      }
    };

    const limpiarForm = () => {
      editId = null;
      hojasDisponibles = [];
      hojasElegidas = new Set();
      mapeoPorHoja = {};
      infoHojaCache = {};
      $("#exFormTitle").textContent = "Nuevo vínculo de Excel";
      $("#exCancelEdit").classList.add("hidden");
      $("#exAlias").value = "";
      $("#exRuta").value = "";
      $("#exActiva").checked = true;
      $("#exHojasWrap").hidden = true;
      setEstado("");
      actualizarBotonGuardar();
    };

    const renderLista = () => {
      const box = $("#exLista");
      if (!fuentes.length) {
        box.innerHTML = `<p class="text-muted" style="font-size:13px;margin:0;">Aún no hay archivos de Excel vinculados.</p>`;
        return;
      }
      box.innerHTML = fuentes
        .map(
          (f) => `
        <div class="hist-item">
          <div style="min-width:0;flex:1;">
            <strong>${escHtml(f.alias)} ${f.activa ? `<span class="badge badge-ok">Activo</span>` : `<span class="badge badge-muted">Pausado</span>`}</strong>
            <small style="word-break:break-all;">${escHtml(f.ruta)}</small>
            <small>Hojas: ${escHtml((f.hojas || []).join(", ") || "Ninguna")}</small>
          </div>
          <div class="flex-gap">
            <button type="button" class="btn btn-soft btn-xs" data-ex-edit="${f.id}">${uiIcon("edit")} Editar</button>
            <button type="button" class="btn btn-danger btn-xs" data-ex-del="${f.id}" title="Eliminar">${uiIcon("trash")}</button>
          </div>
        </div>`
        )
        .join("");

      box.querySelectorAll("[data-ex-edit]").forEach((btn) => {
        btn.onclick = async () => {
          const f = fuentes.find((x) => x.id === Number(btn.dataset.exEdit));
          if (!f) return;
          editId = f.id;
          $("#exFormTitle").textContent = "Editando: " + f.alias;
          $("#exCancelEdit").classList.remove("hidden");
          $("#exAlias").value = f.alias || "";
          $("#exRuta").value = f.ruta || "";
          $("#exActiva").checked = Boolean(f.activa);
          hojasElegidas = new Set(f.hojas || []);
          mapeoPorHoja = structuredClone(f.mapeo || {});
          infoHojaCache = {};
          await leerHojas(true);
        };
      });

      box.querySelectorAll("[data-ex-del]").forEach((btn) => {
        btn.onclick = async () => {
          await API.del(`/api/excel/fuentes/${btn.dataset.exDel}`);
          fuentes = await refrescarContador(true);
          renderLista();
          toast("Vínculo eliminado");
          alCambiar?.();
        };
      });
    };

    $("#exExaminar").onclick = async () => {
      $("#exExaminar").disabled = true;
      setEstado("Abriendo explorador de archivos...");
      try {
        const res = await API.post("/api/excel/elegir-archivo", {});
        if (res.cancelado || !res.ruta) {
          setEstado("");
          return;
        }
        $("#exRuta").value = res.ruta;
        await leerHojas(false);
      } catch (e) {
        setEstado(e.message, true);
      } finally {
        $("#exExaminar").disabled = false;
      }
    };
    $("#exLeerHojas").onclick = () => leerHojas(false);
    $("#exCancelEdit").onclick = limpiarForm;
    $("#exRecargar").onclick = async () => {
      $("#exRecargar").disabled = true;
      try {
        const res = await API.post("/api/excel/recargar", {});
        fuentes = await refrescarContador(true);
        renderLista();
        if (res.errores?.length) setEstado(res.errores[0], true);
        else toast("Lectura de Excel actualizada");
      } catch (e) {
        setEstado(e.message, true);
      } finally {
        $("#exRecargar").disabled = false;
      }
    };
    $("#exGuardar").onclick = async () => {
      const ruta = $("#exRuta").value.trim().replace(/^"|"$/g, "");
      const hojas = [...hojasElegidas];
      if (!ruta || !hojas.length) return setEstado("Selecciona el archivo y al menos una hoja.", true);
      const mapeo = {};
      for (const h of hojas) {
        if (mapeoPorHoja[h]) mapeo[h] = {sexo:"",diagnostico:"",diagnostico_2:"",diagnostico_3:"",...mapeoPorHoja[h]};
      }
      const payload = {
        alias: $("#exAlias").value.trim(),
        ruta,
        hojas,
        fila_encabezado: Number(Object.values(mapeo)[0]?.fila_encabezado || 1),
        mapeo,
        activa: $("#exActiva").checked,
      };
      try {
        if (editId) await API.put(`/api/excel/fuentes/${editId}`, payload);
        else await API.post("/api/excel/fuentes", payload);
        toast("Vínculo de Excel guardado");
        fuentes = await refrescarContador(true);
        renderLista();
        limpiarForm();
        alCambiar?.();
      } catch (e) {
        setEstado(e.message, true);
      }
    };

    let tTest = null;
    let testSeq = 0;
    $("#exTestQ").oninput = () => {
      const id = ++testSeq;
      clearTimeout(tTest);
      tTest = setTimeout(async () => {
        const q = $("#exTestQ").value.trim();
        const out = $("#exTestRes");
        if (q.length < 2) {
          out.innerHTML = "";
          return;
        }
        try {
          const res = await API.get(`/api/excel/buscar?q=${encodeURIComponent(q)}&limite=8`);
          if (id !== testSeq) return;
          const items = res.resultados || [];
          out.innerHTML =
            (res.errores || []).map((e) => `<div class="excel-ac-empty" style="color:var(--danger)">${escHtml(e)}</div>`).join("") +
            (items.length
              ? items
                  .map(
                    (it) =>
                      `<div class="excel-test-row"><strong>${escHtml(it.nombre)}</strong> <small>${escHtml(
                        [it.edad_texto, it.fecha_nacimiento ? fmtDateMX(it.fecha_nacimiento) : "", it.extra, it.hoja]
                          .filter(Boolean)
                          .join(" · ")
                      )}</small></div>`
                  )
                  .join("")
              : `<div class="excel-ac-empty">Sin coincidencias.</div>`);
        } catch (e) {
          if (id === testSeq) out.innerHTML = `<div class="excel-ac-empty">${escHtml(e.message)}</div>`;
        }
      }, ESPERA_BUSQUEDA_MS);
    };

    if (fuentesActuales) renderLista();
    else $("#exLista").textContent = "Cargando vínculos…";
    await refrescarContador();
    if (bd.isConnected && fuentes !== fuentesActuales) {
      if (!fuentesActuales) $("#exLista").textContent = "No se pudieron cargar los vínculos. Pulsa Actualizar lectura.";
      else { fuentes = fuentesActuales; renderLista(); }
    }
  }

  function cambiarPerfil() {
    fuentesCount=0;
    fuentesActuales=peticionFuentes=preparacion=null;
    ultimoInicio=-Infinity;
  }
  return { refrescarContador, attachAutocomplete, abrirModal, cambiarPerfil };
})();

// Orquestador principal: la vista de inicio es directamente el generador de recetas
window.AppState = {
  user: { id: 1, prefijo: "Dr.", nombre: "", especialidad: "Médico General", cedula: "", rol: "medico" },
  branding: {
    perfil_id: "consultorio_privado",
    logos_por_perfil: { consultorio_privado: { formatos: "medico", portal: "medico" } },
  },
  mostrarQR: true,
  mostrarFolio: true,
  marcaAgua: { imagen: "", opacidad: 0.12, tamano: 55 },
  pacienteId: 1,
  pacienteActual: null,
  status: {},
};

let inlineCtrl = null;
let inlineOrientation = "portrait";

// Compatibilidad para recetario_helper.js y pediatria.js
window.Calculadoras = {
  async cargar() {
    const p = window.AppState.pacienteActual || leerPacienteFormulario();
    let edad = null;
    let meses = null;
    let grupo = "Sin edad registrada";
    let edad_texto = p.edad_texto || "";

    if (p.fecha_nacimiento && /^\d{4}-\d{2}-\d{2}$/.test(p.fecha_nacimiento)) {
      const fn = new Date(p.fecha_nacimiento + "T00:00:00");
      const hoy = new Date();
      meses = (hoy.getFullYear() - fn.getFullYear()) * 12 + (hoy.getMonth() - fn.getMonth());
      if (hoy.getDate() < fn.getDate()) meses -= 1;
      meses = Math.max(0, meses);
      edad = Math.floor(meses / 12);
      if (!edad_texto) {
        edad_texto = edad >= 1 ? `${edad} ${edad === 1 ? "año" : "años"}` : `${meses} ${meses === 1 ? "mes" : "meses"}`;
      }
      grupo = edad >= 18 ? "Adulto" : edad >= 12 ? "Adolescente" : edad >= 1 ? "Pediátrico" : "Lactante";
    } else if (edad_texto) {
      const m = edad_texto.match(/(\d+(?:[.,]\d+)?)\s*(mes|meses|año|años|anos|a)?/i);
      if (m) {
        const n = Number(m[1].replace(",", "."));
        const unit = (m[2] || "años").toLowerCase();
        if (unit.startsWith("mes")) {
          meses = Math.round(n);
          edad = Math.floor(meses / 12);
        } else {
          edad = Math.floor(n);
          meses = Math.round(n * 12);
        }
        grupo = edad >= 18 ? "Adulto" : edad >= 12 ? "Adolescente" : edad >= 1 ? "Pediátrico" : "Lactante";
      }
    }

    return {
      edad,
      meses,
      grupo,
      edad_texto,
      sexo: p.sexo || "",
      peso: p.peso || "",
      alergias: p.alergias || "",
      diagnosticos: p.diagnosticos || "",
      problemas: [],
      activos: [],
      previos: [],
      origen: { peso: p.peso ? "Formulario actual" : "" },
    };
  },
};

window.AiPanel = {
  async solicitarIA(url, datos, sigueActiva = () => true) {
    const p = window.AppState.pacienteActual || leerPacienteFormulario();
    const perfil=API.perfil;
    const datosClinicos=url.endsWith("/ficha-medicamento")?{medicamento:datos.medicamento}:
      {...datos,sexo:p.sexo||"",alergias:datos.alergias??p.alergias??"",edad_texto:datos.edad_texto||p.edad_texto||"",peso:String(datos.peso??p.peso??"")};
    delete datosClinicos.paciente_id;
    const limpiar=v=>{
      if(Array.isArray(v))return v.map(limpiar);
      if(typeof v!=="string")return v;
      for(const [nombre,etiqueta] of [[p.nombre,"PACIENTE"],[AppState.user?.nombre,"PROFESIONAL"]]){
        for(const parte of [nombre,...String(nombre||"").split(/\s+/)].filter(n=>n?.length>=3 && !/^(del|los|las)$/i.test(n))){
          const termino=parte.replace(/[.*+?^$(){}|[\]\\]/g,"\\$&");
          v=v.replace(new RegExp("(?<!\\p{L})"+termino+"(?!\\p{L})","giu"),"["+etiqueta+"]");
        }
      }
      return v.replace(/[\w.%+-]+@[\w.-]+/g,"[CORREO]").replace(/\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3,10}\b/gi,"[ID]");
    };
    const inicial=Object.fromEntries(Object.entries(datosClinicos).map(([k,v])=>[k,limpiar(v)]));
    const {datos:payload,destinos}=await API.post("/api/ai/preparar",inicial);
    const cancelar=()=>{throw new DOMException("Consulta cancelada", "AbortError");};
    if(!sigueActiva() || API.perfil!==perfil)cancelar();
    if(destinos.length){
      const resumen=Object.entries(payload).map(([k,v])=>k.replaceAll("_"," ")+" · "+(Array.isArray(v)?v.join(" / "):v)).join("\n");
      if(!confirm("Revisa que no haya identificadores ni información que no debas compartir. Si falta un dato clínico, cancela y corrige.\n\n"+resumen+"\n\n¿Enviar a "+destinos.join(" y, si falla, ")+"?"))cancelar();
    }
    const res = await API.post(url, {...payload, autorizados:destinos});
    if (sigueActiva && !sigueActiva()) throw new DOMException("Consulta cancelada", "AbortError");
    return res;
  },
};

window.RevisionIA = { fuentes() {} };

function calcularEdadDesdeFn(fnIso) {
  if (!fnIso || !/^\d{4}-\d{2}-\d{2}$/.test(fnIso)) return "";
  const fn = new Date(fnIso + "T00:00:00");
  const hoy = new Date();
  let meses = (hoy.getFullYear() - fn.getFullYear()) * 12 + (hoy.getMonth() - fn.getMonth());
  if (hoy.getDate() < fn.getDate()) meses -= 1;
  if (meses < 0) return "";
  const anos = Math.floor(meses / 12);
  return anos >= 1 ? `${anos} ${anos === 1 ? "año" : "años"}` : `${meses} ${meses === 1 ? "mes" : "meses"}`;
}

function leerPacienteFormulario() {
  const nombre = (document.getElementById("pacNombre")?.value || "").trim();
  const fecha_nacimiento = (document.getElementById("pacFn")?.value || "").trim();
  let edad_texto = (document.getElementById("pacEdad")?.value || "").trim();
  const peso = (document.getElementById("pacPeso")?.value || "").trim();
  const alergias = (document.getElementById("pacAlergias")?.value || "").trim();
  const fechaIso = (document.getElementById("pacFecha")?.value || "").trim() || localDateISO();
  const diagnosticos = inlineCtrl?.leerDiagnosticos().texto || (document.getElementById("rxDiagnostico")?.value || "").trim();

  if (!edad_texto && fecha_nacimiento) {
    edad_texto = calcularEdadDesdeFn(fecha_nacimiento);
  }
  return {
    id: 1,
    nombre,
    fecha_nacimiento,
    edad_texto,
    sexo:document.getElementById("pacSexo")?.value || "",
    peso,
    alergias,
    fecha_receta_iso: fechaIso,
    fecha_receta: fmtDateMX(fechaIso),
    mediciones: Armador.leer(),
    diagnosticos,
  };
}

function setTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("recetario_theme", next);
  const btn = document.getElementById("btnTheme");
  if (btn) btn.innerHTML = uiIcon(next === "dark" ? "sun" : "moon");
}

function updateFullscreenIcon() {
  const btn = document.getElementById("btnFullscreen");
  if (!btn) return;
  const active = Boolean(document.fullscreenElement);
  btn.innerHTML = active
    ? `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`
    : `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;
  btn.title = active ? "Salir de pantalla completa" : "Pantalla completa";
}

function renderHeaderStatus(info) {
  window.AppState.status = info;
  const u = info.user || {};
  const medicoTxt = [u.prefijo, u.nombre].filter(Boolean).join(" ").trim();
  const sub = document.getElementById("topMedicoSub");
  if (sub) {
    sub.textContent = medicoTxt
      ? `${medicoTxt}${u.cedula ? " · Céd. " + u.cedula : ""}`
      : "Configura tu nombre y cédula en «Perfil»";
  }
}

async function cargarPerfil(datos) {
  const perfil=API.perfil;
  const info = datos || await API.req("/api/perfil",{cache:"no-store"});
  if(perfil!==API.perfil)return;
  document.querySelectorAll("[data-perfil-rx]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.perfilRx===perfil)));
  window.AppState.user = info.user;
  window.AppState.armador = info.armador || {};
  if(perfil==="trabajo" && !info.tiene_plantilla && !AppState.armador.base)
    AppState.armador.base={encabezado:"clasico",colores:{}};
  window.AppState.branding = info.branding;
  window.AppState.mostrarQR = info.mostrar_qr !== false;
  window.AppState.mostrarFolio = info.mostrar_folio ?? window.AppState.mostrarQR;
  window.AppState.marcaAgua = info.marca_agua || { imagen: "", opacidad: 0.12, tamano: 55 };
  renderHeaderStatus(info);
  return info;
}

function construirPacienteCard(initialPac = {}) {
  const tpl = document.getElementById("tplPacienteCard");
  const node = tpl.content.firstElementChild.cloneNode(true);
  const setVal = (sel, v) => {
    const el = node.querySelector(sel);
    if (el) el.value = v || "";
  };
  setVal("#pacNombre", initialPac.nombre);
  setVal("#pacEdad", initialPac.edad_texto);
  setVal("#pacFn", initialPac.fecha_nacimiento);
  const sexo = node.querySelector("#pacSexo");
  const opcionesSexo = node.querySelectorAll("[data-pac-sexo]");
  const mostrarSexo = valor => {
    sexo.value = valor || "";
    opcionesSexo.forEach(b => {
      const activo = sexo.value === b.dataset.pacSexo;
      b.setAttribute("aria-pressed", String(activo));
      b.hidden = b.dataset.pacSexo === "Intersexual" && !activo;
      b.title = activo ? "Volver a pulsar para dejar sin especificar" : b.textContent;
    });
  };
  mostrarSexo(initialPac.sexo);
  setVal("#pacPeso", initialPac.peso);
  setVal("#pacAlergias", initialPac.alergias);
  setVal("#pacFecha", initialPac.fecha_receta_iso || localDateISO());

  Armador.captura(node,initialPac.mediciones);
  const sync = (escribiendo = false) => {
    const pac = leerPacienteFormulario();
    window.AppState.pacienteActual = pac;
    inlineCtrl?.setPaciente(pac, escribiendo);
    window.DictadoReceta?.refresh();
  };
  opcionesSexo.forEach(b => {
    b.onclick = () => {
      mostrarSexo(sexo.value === b.dataset.pacSexo ? "" : b.dataset.pacSexo);
      sync();
    };
  });
  node.querySelectorAll("input,select").forEach((inp) => {
    inp.addEventListener("input", () => {
      if (inp.id === "pacFn" && inp.value) {
        const calc = calcularEdadDesdeFn(inp.value);
        if (calc) node.querySelector("#pacEdad").value = calc;
      }
      sync(inp.id === "pacNombre");
    });
  });

  ExcelVinculos.attachAutocomplete(node.querySelector("#pacNombre"), (chosen) => {
    setVal("#pacNombre", chosen.nombre);
    setVal("#pacFn", chosen.fecha_nacimiento);
    mostrarSexo(chosen.sexo);
    setVal("#pacEdad", chosen.edad_texto || calcularEdadDesdeFn(chosen.fecha_nacimiento));
    setVal("#pacPeso", chosen.peso);
    setVal("#pacAlergias", chosen.alergias);
    node.querySelectorAll("[data-medida]").forEach(el=>el.value="");
    inlineCtrl?.diagnosticosExcel(chosen.diagnosticos || [chosen.diagnostico].filter(Boolean));
    sync();
    if(chosen.sexo_por_confirmar)toast("Confirma el sexo. La abreviatura del Excel es ambigua.","warn");
    toast(`Datos cargados desde ${chosen.fuente_alias} (${chosen.hoja})`);
  });

  return node;
}

async function montarRecetaInicio({ texto = "", paciente = {}, medicamentos, revision } = {}) {
  const bodyEl = document.getElementById("inlineRecetaBody");
  inlineCtrl = null;
  const pacCard = construirPacienteCard(paciente);
  window.AppState.pacienteActual = { id: 1, ...paciente };

  const inlineApi = {
    getPaper: () => "carta",
    getOrientation: () => inlineOrientation,
    setDocument: (name) => {
      const titleEl = document.getElementById("inlineDocTitle");
      if (titleEl) titleEl.textContent = name || "Receta médica";
    },
  };

  await RecetarioPersonal.desdeNota({
    texto,
    medicamentos,
    revision,
    contexto: {
      paciente: { id: 1, ...paciente },
      medico: window.AppState.user,
      diagnosticos: revision?.diagnostico_principal || paciente.diagnosticos || "",
      peso: paciente.peso || "",
    },
    inlineMount: {
      body: bodyEl,
      topSlot: pacCard,
      api: inlineApi,
      onReady(ctrl) {
        inlineCtrl = ctrl;
        ctrl.setPaciente(leerPacienteFormulario());
        ExcelVinculos.refrescarContador();
        window.DictadoReceta?.attach(ctrl);
      },
      onSignState(firmada, tieneFirma) {
        const btn = document.getElementById("inBtnFirmar");
        if (!btn) return;
        btn.innerHTML = `${uiIcon(firmada ? "check" : "edit")} ${firmada ? (window.I18N?.t("btn_signed") || "Firmada") : (window.I18N?.t("btn_sign") || "Firmar")}`;
        btn.className = `btn btn-sm rx-btn-firmar${firmada ? " is-signed" : ""}`;
        btn.title = tieneFirma
          ? (firmada ? "Clic para quitar la firma del documento" : "Clic para aplicar tu firma personal")
          : "Sube tu firma personal para firmar el documento";
      },
      onFormats(opciones, activo, alElegir) {
        const bar = document.getElementById("inlineFormatoTabs");
        const titleEl = document.getElementById("inlineDocTitle");
        if (titleEl) titleEl.hidden = Boolean(opciones && opciones.length >= 2);
        if (!bar) return;
        if (!opciones || opciones.length < 2) {
          bar.replaceChildren();
          return;
        }
        bar.innerHTML = opciones
          .map(
            (o) =>
              `<button type="button" role="tab" aria-selected="${o.value === activo}" class="rx-format-tab${
                o.value === activo ? " active" : ""
              }" data-fmt="${escHtml(o.value)}">${escHtml(o.label)}</button>`
          )
          .join("");
        bar.querySelectorAll("[data-fmt]").forEach((btn) => {
          btn.onclick = () => alElegir(btn.dataset.fmt);
        });
      },
    },
  });
}

async function guardarRecetaActual() {
  if (!inlineCtrl) return toast("Espera a que cargue el recetario.", "warn");
  const snap = inlineCtrl.getSnapshot();
  const pac = leerPacienteFormulario();
  try {
    await API.post("/api/recetas", {
      folio: snap.folio || "",
      paciente_nombre: pac.nombre || "Paciente",
      paciente_edad: pac.edad_texto || "",
      paciente_alergias: pac.alergias || "",
      paciente_peso: pac.peso || "",
      diagnostico_principal: snap.diagnostico_principal || "",
      diagnosticos_adicionales: snap.diagnosticos_adicionales || [],
      medicamentos: snap.medicamentos || [],
      cuidados: {...snap.cuidados,mediciones:pac.mediciones,sexo:pac.sexo},
    });
    toast("Receta guardada en el historial");
  } catch (e) {
    toast(e.message, "err");
  }
}

async function generarPdfEnEscritorio() {
  if (!inlineCtrl) return;
  const btn = document.getElementById("inBtnPdf");
  btn.disabled = true;
  btn.textContent = "Generando PDF…";
  try {
    await Armador.esperar(document.getElementById("rxPaginas"));
    const wrap = inlineCtrl.preparePrint("carta", inlineOrientation);
    const html = PrintDialog.clonePrintableHtml(wrap);
    inlineCtrl.restorePreview();
    const filename = inlineCtrl.getFilename() || "Receta.pdf";
    const res = await API.post("/api/documentos/guardar-escritorio-pdf", {
      html,
      paper: "carta",
      orientation: inlineOrientation,
      filename,
    });
    toast(`PDF guardado en tu Escritorio: ${res.nombre}`);
  } catch (e) {
    inlineCtrl.restorePreview();
    toast(e.message, "err");
  } finally {
    btn.disabled = false;
    btn.innerHTML = `${uiIcon("file")} ${window.I18N?.t("btn_pdf") || "Generar PDF"}`;
  }
}

async function imprimirActual() {
  if (!inlineCtrl) return;
  let timer;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    window.removeEventListener("afterprint", finish);
    document.body.classList.remove("printing-inline");
    inlineCtrl?.restorePreview();
  };
  try {
    await Armador.esperar(document.getElementById("rxPaginas"));
    document.body.classList.add("printing-inline");
    inlineCtrl.preparePrint("carta", inlineOrientation);
    PrintDialog.injectPageRule("carta", inlineOrientation);
    window.addEventListener("afterprint", finish);
    timer = setTimeout(() => {
      try {
        window.print();
        setTimeout(finish, 300);
      } catch (e) {
        finish();
        toast(e.message, "err");
      }
    }, 90);
  } catch (e) {
    finish();
    toast(e.message, "err");
  }
}

function abrirModalPegarNota() {
  const bd = openModal(
    "Extraer medicamentos desde texto libre",
    `<p class="card-sub" style="margin-top:0;">Pega un tratamiento o nota clínica y extraeremos automáticamente los medicamentos hacia la receta.</p>
     <textarea id="pnTexto" rows="7" placeholder="Ej.&#10;1. Paracetamol 500 mg tableta, tomar 1 cada 8 horas por 5 días.&#10;2. Ibuprofeno 400 mg tableta, 1 cada 8 horas por 3 días después de comer."></textarea>`,
    `<button type="button" class="btn" onclick="closeModal()">Cancelar</button>
     <button type="button" class="btn btn-primary" id="pnAplicar">Extraer y cargar</button>`
  );
  bd.querySelector("#pnAplicar").onclick = async () => {
    const txt = bd.querySelector("#pnTexto").value.trim();
    if (!txt) return toast("Pega primero el texto del tratamiento.", "warn");
    const pac = leerPacienteFormulario();
    closeModal();
    await montarRecetaInicio({ texto: txt, paciente: pac });
    toast("Medicamentos extraídos");
  };
}

async function abrirModalHistorial() {
  const perfil=API.perfil;
  const { recetas } = await API.get("/api/recetas");
  if(perfil!==API.perfil || document.body.inert)return;
  const bd = openModal(
    "Historial de recetas · "+nombrePerfil(),
    recetas.length
      ? `<div class="hist-list">${recetas
          .map(
            (r) => `<div class="hist-item">
              <div>
                <strong>${escHtml(r.paciente_nombre || "Paciente")}</strong>
                <small>${escHtml(r.diagnostico_principal || "Sin diagnóstico")} · ${r.medicamentos.length} medicamento(s) · ${escHtml(fmtDateMX(r.created_at))}</small>
              </div>
              <div class="flex-gap">
                <button type="button" class="btn btn-soft btn-xs" data-hist-open="${r.id}">${uiIcon("printer")} Cargar</button>
                <button type="button" class="btn btn-danger btn-xs" data-hist-del="${r.id}" title="Eliminar">${uiIcon("trash")}</button>
              </div>
            </div>`
          )
          .join("")}</div>`
      : `<p class="text-muted" style="margin:0;">Aún no hay recetas guardadas.</p>`,
    `<button type="button" class="btn" onclick="closeModal()">Cerrar</button>`,
    true
  );
  bd.querySelectorAll("[data-hist-open]").forEach((btn) => {
    btn.onclick = async () => {
      const rec = recetas.find((x) => x.id === Number(btn.dataset.histOpen));
      if (!rec) return;
      closeModal();
      await montarRecetaInicio({
        paciente: {
          nombre: rec.paciente_nombre || "",
          edad_texto: rec.paciente_edad || "",
          alergias: rec.paciente_alergias || "",
          peso: rec.paciente_peso || "",
          sexo: rec.cuidados?.sexo || "",
          mediciones: rec.cuidados?.mediciones || {},
          diagnosticos: rec.diagnostico_principal || "",
        },
        medicamentos: rec.medicamentos || [],
        revision: {
          diagnostico_principal: rec.diagnostico_principal || "",
          diagnosticos_adicionales: rec.diagnosticos_adicionales || [],
          indicaciones: (rec.cuidados?.indicaciones || []).join("\n"),
          recomendaciones: (rec.cuidados?.recomendaciones || []).join("\n"),
          alarmas: (rec.cuidados?.alarmas || []).join("\n"),
        },
      });
    };
  });
  bd.querySelectorAll("[data-hist-del]").forEach((btn) => {
    btn.onclick = async () => {
      await API.del(`/api/recetas/${btn.dataset.histDel}`);
      toast("Registro eliminado");
      abrirModalHistorial();
    };
  });
}

function capturaActual() {
  const snap=inlineCtrl?.getSnapshot();
  const paciente=leerPacienteFormulario();
  return {
    paciente, medicamentos:snap?.medicamentos || [],
    revision:snap ? {
      diagnostico_principal:snap.diagnostico_principal, diagnosticos_adicionales:snap.diagnosticos_adicionales,
      indicaciones:snap.cuidados.indicaciones, recomendaciones:snap.cuidados.recomendaciones,
      alarmas:snap.cuidados.alarmas, textoJustificante:snap.resumen,
      tratamientoResumen:snap.tratamientoResumen, recomendacionesResumen:snap.recomendacionesResumen,
      formatoInicial:snap.formato, filasDx:snap.filasDx, folio:snap.folio
    } : undefined
  };
}

async function recargarDiseno() {
  const captura=capturaActual();
  if(!await cargarPerfil())return;
  await montarRecetaInicio(captura);
}

const nombrePerfil=()=>API.perfil==="trabajo"?"Trabajo":"Personal";
async function cambiarPerfil(destino) {
  if(!inlineCtrl || destino===API.perfil || document.body.inert || document.getElementById("inBtnPdf").disabled)return;
  const anterior=API.perfil, captura=capturaActual();
  const estado={...AppState.status,armador:AppState.armador,marca_agua:AppState.marcaAgua,
    mostrar_qr:AppState.mostrarQR,mostrar_folio:AppState.mostrarFolio};
  const firmada=inlineCtrl.isFirmada();
  const aplicar=async (perfil,info)=>{
    API.perfil=perfil;
    ExcelVinculos.cambiarPerfil();
    await cargarPerfil(info);
    await Promise.all([ExcelVinculos.refrescarContador(),montarRecetaInicio(captura)]);
    if(!inlineCtrl)throw Error("No se pudo abrir el diseño del perfil.");
  };
  document.body.inert=true;
  try {
    const info=await API.req("/api/perfil",{headers:{"X-Recetario":destino},cache:"no-store"});
    if(info.perfil_recetario!==destino)throw Error("Reinicia el servidor para activar los perfiles independientes.");
    await aplicar(destino,info);
    if(firmada)toast("Perfil cambiado. Revisa la receta antes de volver a firmar.","warn");
    if(!info.user.nombre)toast("Completa los datos de "+nombrePerfil()+" en Configuración → Perfil.");
  } catch(e) {
    if(API.perfil!==anterior)await aplicar(anterior,estado);
    toast(e.message,"err");
  } finally {
    document.body.inert=false;
  }
}

function configuracion() {
  const t = (k, fallback) => window.I18N?.t(k) || fallback;
  const tabs={
    recetario:["sliders",t("tab_recetario","Mi recetario")],
    perfil:["user",t("tab_profile","Perfil")],
    ia:["sparkles",t("tab_ai","IA")],
    excel:["file",t("tab_excel","Excel")],
    idioma:["globe",t("tab_language","Idioma")],
    acerca:["info",t("tab_about","Acerca de")],
  };
  const bd=openModal(`${t("cfg_title","Configuración")} · ${nombrePerfil()}`,`
    <nav class="arm-tabs" aria-label="Secciones de configuración">
      ${Object.entries(tabs).map(([k,[icono,label]])=>`<button class="btn" type="button" data-tab="${k}">${uiIcon(icono)}${label}${k==="excel"?'<span class="top-badge" id="excelCountBadge" hidden></span>':""}</button>`).join("")}
    </nav>
    <nav class="arm-subtabs" aria-label="Mi recetario">
      <button type="button" class="btn btn-sm" data-sub="diseno">${escHtml(t("sub_design","Diseño y ficha"))}</button>
      <button type="button" class="btn btn-sm" data-sub="archivos">${escHtml(t("sub_files","Archivos y campos"))}</button>
    </nav><div id="armPaneles"></div>`,"",true);
  bd.classList.add("arm-config");
  const cont=bd.querySelector("#armPaneles"), sub=bd.querySelector(".arm-subtabs");
  const paneles={};
  const ajustes=()=>inlineCtrl?.ajustesActuales();
  let ultimo="diseno";
  async function abrir(k) {
    const rec=k==="diseno" || k==="archivos";
    if(rec)ultimo=k;
    sub.hidden=!rec;
    bd.querySelectorAll("[data-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.tab===(rec?"recetario":k))));
    bd.querySelectorAll("[data-sub]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.sub===k)));
    for(const p of Object.values(paneles)) p.hidden=true;
    if(paneles[k]) {
      const p=paneles[k];
      p.hidden=false;
      if(rec && p.actualizarImagenes) await p.actualizarImagenes().catch(e=>toast(e.message,"err"));
      if(k==="archivos")p.refrescar?.();
      return;
    }
    const p=paneles[k]=document.createElement("div");
    p.className="arm-panel arm-panel-"+k;
    p.innerHTML='<p class="arm-cargando" role="status">Preparando configuración…</p>';
    cont.append(p);
    const panel=(titulo,html,pie)=>{
      p.innerHTML=`<div class="modal-body" aria-label="${escHtml(titulo)}">${html}</div><div class="modal-footer">${pie}</div>`;
      return p;
    };
    try {
      if(k==="diseno")await Armador.editor(p,async(cambiaBase,cambiaTitular)=>{
        if(cambiaTitular && paneles.perfil){
          paneles.perfil.remove();
          delete paneles.perfil;
        }
        if(cambiaBase || !inlineCtrl?.actualizarDiseno()) await recargarDiseno();
        paneles.archivos?.refrescar?.();
      },ajustes);
      if(k==="archivos")await RecetarioPersonal.configurar({panelModal:panel,ajustes:ajustes(),alGuardar:recargarDiseno,alImagen:val=>inlineCtrl?.actualizarImagen(val)});
      if(k==="perfil")abrirModalPerfil(panel);
      if(k==="ia")await abrirModalIA(panel);
      if(k==="excel")await ExcelVinculos.abrirModal(null,panel);
      if(k==="idioma")abrirPanelIdioma(panel);
      if(k==="acerca")abrirPanelAcerca(panel);
    } catch(e) {
      p.innerHTML=`<p class="arm-cargando">${escHtml(e.message)}</p>`;
      delete paneles[k];p.remove();toast(e.message,"err");
    }
  }
  bd.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>abrir(b.dataset.tab==="recetario"?ultimo:b.dataset.tab));
  bd.querySelectorAll("[data-sub]").forEach(b=>b.onclick=()=>abrir(b.dataset.sub));
  bd.addEventListener("keydown",e=>{if(e.key==="Escape")closeModal();});
  ExcelVinculos.refrescarContador(true);
  abrir(ultimo);
}

function abrirPanelIdioma(panel) {
  const t = (k) => window.I18N.t(k);
  const actual = window.I18N.getLang();
  const opciones = Object.entries(window.I18N.IDIOMAS).map(
    ([code, info]) => `
      <button type="button" class="amp-lang-card${code === actual ? " active" : ""}" data-lang-pick="${escHtml(code)}" aria-pressed="${code === actual}">
        <span class="amp-lang-flag" aria-hidden="true">${info.flag}</span>
        <span class="amp-lang-names">
          <strong>${escHtml(info.nativo)}</strong>
          <small>${escHtml(info.nombre)}</small>
        </span>
      </button>`
  ).join("");
  const bd = panel(
    t("tab_language"),
    `<div class="amp-lang-panel">
      <h4 style="margin:0 0 6px;">${escHtml(t("lang_heading"))}</h4>
      <p class="text-muted" style="margin:0 0 14px;font-size:13px;">${escHtml(t("lang_desc"))}</p>
      <div class="amp-lang-grid">${opciones}</div>
    </div>`,
    `<button type="button" class="btn btn-primary" onclick="closeModal()">${escHtml(t("about_close"))}</button>`
  );
  bd.querySelectorAll("[data-lang-pick]").forEach((btn) => {
    btn.onclick = () => {
      window.I18N.setLang(btn.dataset.langPick);
      bd.querySelectorAll("[data-lang-pick]").forEach((b) => {
        const act = b.dataset.langPick === btn.dataset.langPick;
        b.classList.toggle("active", act);
        b.setAttribute("aria-pressed", String(act));
      });
      toast(window.I18N.t("lang_saved"));
      // Refresca el modal para mostrar también las pestañas en el nuevo idioma.
      closeModal();
      configuracion();
      document.querySelector('.arm-tabs [data-tab="idioma"]')?.click();
    };
  });
}

function abrirPanelAcerca(panel) {
  const t = (k) => window.I18N.t(k);
  const ver = window.AppState.status?.version || "1.0.0";
  panel(
    t("tab_about"),
    `<div class="amp-about-card">
      <div class="amp-about-logos">
        <img src="/icons/alioth-adhd-labs.png" alt="ALIOTH ADHD LABS" class="amp-about-org-logo">
        <img src="/icons/icon-192.png?v=2" alt="Alioth Magic Prescription" class="amp-about-app-icon">
      </div>
      <h2 style="margin:6px 0 2px;font-size:21px;color:var(--title-color);">Alioth Magic Prescription</h2>
      <p class="text-muted" style="margin:0 0 14px;font-size:13px;">ALIOTH ADHD LABS</p>
      <div class="amp-about-meta">
        <div><span>${escHtml(t("about_version"))}</span><strong>v${escHtml(ver)}</strong></div>
        <div><span>${escHtml(t("about_org"))}</span><strong>ALIOTH ADHD LABS</strong></div>
        <div><span>${escHtml(t("about_license"))}</span><strong>MIT License</strong></div>
      </div>
      <p class="amp-about-disclaimer">${escHtml(t("about_disclaimer"))}</p>
    </div>`,
    `<button type="button" class="btn btn-primary" onclick="closeModal()">${escHtml(t("about_close"))}</button>`
  );
}

function abrirModalPerfil(panel = openModal) {
  const u = window.AppState.user || {}, perfil=API.perfil;
  const bd = panel(
    "Perfil del médico",
    `<div class="form-grid">
      <div><label for="pfPrefijo">Prefijo</label><input id="pfPrefijo" type="text" value="${escHtml(u.prefijo || "Dr.")}" placeholder="Dr. / Dra."></div>
      <div><label for="pfCedula">Cédula profesional</label><input id="pfCedula" type="text" value="${escHtml(u.cedula || "")}" placeholder="Ej. 12345678"></div>
      <div class="span-2"><label for="pfNombre">Nombre completo</label><input id="pfNombre" type="text" value="${escHtml(u.nombre || "")}" placeholder="Nombre y apellidos"></div>
      <div class="span-2"><label for="pfEsp">Especialidad</label><input id="pfEsp" type="text" value="${escHtml(u.especialidad || "")}" placeholder="Ej. Medicina General"></div>
      <div><label for="pfTel">Teléfono</label><input id="pfTel" type="text" value="${escHtml(u.telefono || "")}"></div>
      <div><label for="pfCorreo">Correo</label><input id="pfCorreo" type="email" value="${escHtml(u.correo || "")}"></div>
      <div class="span-2"><label for="pfDir">Dirección del consultorio</label><textarea id="pfDir" rows="2">${escHtml(u.direccion || "")}</textarea></div>
      <div class="span-2"><label for="pfForm">Formación / Texto pie (opcional)</label><textarea id="pfForm" rows="2">${escHtml(u.formacion || "")}</textarea></div>
      <div class="span-2 rx-private-sign" id="pfFirmaBox" style="margin-top:6px;"></div>
    </div>`,
    `<button type="button" class="btn" onclick="closeModal()">Cancelar</button>
     <button type="button" class="btn btn-primary" id="pfGuardar">${uiIcon("save")} Guardar perfil</button>`
  );
  const firmaBox = bd.querySelector("#pfFirmaBox");
  if (firmaBox && window.RecetarioPersonal?.firmaPrivada) {
    RecetarioPersonal.firmaPrivada(firmaBox, () => firmaBox.isConnected, firma => inlineCtrl?.actualizarImagen({firma}));
  }
  bd.querySelector("#pfGuardar").onclick = async () => {
    try {
      const res = await API.put("/api/perfil", {
        prefijo: bd.querySelector("#pfPrefijo").value,
        nombre: bd.querySelector("#pfNombre").value,
        especialidad: bd.querySelector("#pfEsp").value,
        cedula: bd.querySelector("#pfCedula").value,
        telefono: bd.querySelector("#pfTel").value,
        correo: bd.querySelector("#pfCorreo").value,
        direccion: bd.querySelector("#pfDir").value,
        formacion: bd.querySelector("#pfForm").value,
      });
      if(perfil!==API.perfil)return;
      window.AppState.user = res.user;
      toast("Perfil actualizado");
      if(panel===openModal)closeModal();
      if(await cargarPerfil())inlineCtrl?.setMedico(res.user);
    } catch (e) {
      toast(e.message, "err");
    }
  };
}

document.addEventListener("DOMContentLoaded", async () => {
  if(VentanaRecetario.forzada)return;
  setTheme(localStorage.getItem("recetario_theme") || "light");
  updateFullscreenIcon();
  document.addEventListener("fullscreenchange", updateFullscreenIcon);

  document.getElementById("btnTheme").onclick = () =>
    setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  document.getElementById("btnFullscreen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {}
  };

  document.querySelectorAll("[data-perfil-rx]").forEach(btn=>{
    btn.onclick=()=>cambiarPerfil(btn.dataset.perfilRx);
  });
  document.getElementById("btnNuevaReceta").onclick = () => montarRecetaInicio();
  document.getElementById("btnConfiguracion").onclick = configuracion;
  document.getElementById("btnHistorial").onclick = abrirModalHistorial;

  // Controles de la barra de acción inline
  const zoomSteps = [0.5, 0.75, 1, 1.25, 1.5];
  const zoomSel = document.getElementById("inZoomSel");
  zoomSel.onchange = () => inlineCtrl?.ajustar();
  document.getElementById("inZoomOut").onclick = () => {
    const cur = zoomSel.value === "fit" ? 1 : Number(zoomSel.value) || 1;
    const next = [...zoomSteps].reverse().find((v) => v < cur - 0.01) || zoomSteps[0];
    zoomSel.value = String(next);
    inlineCtrl?.ajustar();
  };
  document.getElementById("inZoomIn").onclick = () => {
    const cur = zoomSel.value === "fit" ? 0.75 : Number(zoomSel.value) || 1;
    const next = zoomSteps.find((v) => v > cur + 0.01) || zoomSteps[zoomSteps.length - 1];
    zoomSel.value = String(next);
    inlineCtrl?.ajustar();
  };
  document.getElementById("inOrientSel").onchange = (e) => {
    inlineOrientation = e.target.value;
    inlineCtrl?.ajustar();
  };
  document.getElementById("inBtnDictar").onclick = () => window.DictadoReceta?.toggle();
  document.getElementById("inBtnFirmar").onclick = () => inlineCtrl?.toggleFirma?.();
  document.getElementById("inBtnSave").onclick = guardarRecetaActual;
  document.getElementById("inBtnPdf").onclick = generarPdfEnEscritorio;
  document.getElementById("inBtnPrint").onclick = imprimirActual;
  window.addEventListener("resize", () => inlineCtrl?.ajustar());

  try {
    await Promise.all([cargarPerfil(), ExcelVinculos.refrescarContador()]);
    await montarRecetaInicio();
  } catch (e) {
    toast("No se pudo iniciar el recetario: " + e.message, "err");
  }
});

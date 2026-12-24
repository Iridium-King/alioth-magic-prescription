// Asistente de Medicamentos, Listas Clinicas y Estudios (integrado desde alioth-recetario)
window.RecetarioHelper = (() => {
  const ROUTES = [
    "ORAL", "INTRAVENOSA", "INTRAMUSCULAR", "SUBCUTÁNEA", "SUBLINGUAL",
    "TÓPICA", "CUTÁNEA", "RECTAL", "VAGINAL", "OFTÁLMICA", "ÓTICA", "NASAL", "INHALATORIA", "NEBULIZACIÓN",
  ];
  function conVerbo(dosis, via) {
    if (!dosis || !via) return dosis;
    const oral = /^(?:oral|v\s*o|p\s*o|per\s*os)\b/.test(plain(via).replace(/\./g, "").replace(/^(?:por\s+)?via\s+/, ""));
    const cantidad = dosis.replace(/^(?:(?:tomar|aplicar)\b[\s/:]*)+/i, "");
    return ((oral ? "TOMAR " : "APLICAR ") + cantidad).trim();
  }
  const STUDIES = {
    laboratory: [
      "Biometría hemática completa (BHC)",
      "Química sanguínea de 6 elementos",
      "Química sanguínea de 12 elementos",
      "Química sanguínea de 24 elementos",
      "Glucosa en ayuno",
      "Hemoglobina glucosilada (HbA1c)",
      "Perfil de lípidos",
      "Pruebas de función hepática (PFH)",
      "Pruebas de función renal",
      "Electrolitos séricos (Na, K, Cl)",
      "Examen general de orina (EGO)",
      "Urocultivo con antibiograma",
      "Coprológico",
      "Coproparasitoscópico seriado de 3 muestras",
      "Perfil tiroideo (TSH y T4 libre)",
      "Prueba de embarazo (beta-hCG)",
      "Tiempo de protrombina (TP / INR) y TTP",
      "Proteína C reactiva (PCR)",
      "Velocidad de sedimentación globular (VSG)",
      "Gasometría arterial / venosa",
    ],
    imaging: [
      "Radiografía de tórax (PA y lateral)",
      "Radiografía de abdomen simple (AP y de pie)",
      "Radiografía de columna lumbar (AP y lateral)",
      "Radiografía de columna cervical (AP y lateral)",
      "Ultrasonido abdominal completo",
      "Ultrasonido hepatobiliar",
      "Ultrasonido renal y de vías urinarias",
      "Ultrasonido pélvico / obstétrico",
      "Ultrasonido Doppler venoso de miembros inferiores",
      "Tomografía de cráneo simple",
      "Tomografía de tórax",
      "Tomografía abdominal",
      "Electrocardiograma de 12 derivaciones (EKG)",
      "Ecocardiograma transtorácico",
    ],
  };

  let catalogCache = null;
  let optionsCache = null;
  let presentacionesCache = [];

  const plain = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  function depurarCatalogo(catalogo) {
    const unicos=new Map();
    for (const nombre of catalogo.filter(v=>typeof v==="string" && v.trim())) {
      const partes=plain(nombre).match(/^(.+?)\s*\((.*)\)$/);
      const clave=partes ? partes[1].trim()+"|"+[...new Set(partes[2].split(/,\s+/).map(v=>v.replace(/\s/g,"").replace(/\/(?:tabletas?|capsulas?|comprimidos?|ampolletas?)$/,"")))].join("|") : plain(nombre).replace(/\s+/g," ").trim();
      if (!unicos.has(clave) || nombre.length<unicos.get(clave).length) unicos.set(clave,nombre);
    }
    return [...unicos.values()].sort((a,b)=>a.localeCompare(b,"es"));
  }

  async function ensureCatalogs() {
    if (!catalogCache || !optionsCache) {
      const [cat, opt, mx] = await Promise.all([
        catalogCache ? Promise.resolve(catalogCache) : fetch("/data/med_catalog.json").then((r) => (r.ok ? r.json() : [])).catch(() => []),
        optionsCache ? Promise.resolve(optionsCache) : fetch("/data/clinical_options.json", {cache:"no-cache"}).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
        fetch("/data/med_presentaciones_mx.json",{cache:"no-store"}).then(r=>r.ok ? r.json() : {}).catch(()=>({})),
      ]);
      presentacionesCache=Array.isArray(mx.presentaciones) ? mx.presentaciones : [];
      catalogCache = depurarCatalogo([...(Array.isArray(cat) ? cat : []),...presentacionesCache.map(p=>p.nombre)]);
      optionsCache = opt && typeof opt === "object" ? opt : {};
    }
    return { catalog: catalogCache, options: optionsCache };
  }

  function detectAllergyConflict(medText, alergiasStr) {
    const al = plain(alergiasStr);
    const med = plain(medText);
    if (!al || !med || al === "negadas" || al === "no" || /^ningun[ao]?$/.test(al.trim())) return "";
    const groups = [
      { label: "AINES / Analgésicos", al: ["aine", "ibuprof", "naprox", "diclofen", "ketorol", "metamizol", "dipirona", "aspirin", "acetilsalic"], med: ["ibuprof", "naprox", "diclofen", "ketorol", "metamizol", "dipirona", "meloxic", "celecoxib", "indomet", "etoricoxib", "dexketoprof", "aspirin"] },
      { label: "Betalactámicos / Penicilinas", al: ["penicil", "amoxic", "ampicil", "betalactam"], med: ["penicil", "amoxic", "ampicil", "dicloxac", "ceftria", "cefalex", "cefurox", "cefix", "cefepim", "ertapenem", "meropenem"] },
      { label: "Cefalosporinas", al: ["cefalospor", "ceftria", "cefalex"], med: ["ceftria", "cefalex", "cefurox", "cefix", "cefdinir", "ceftarol", "cefaz", "cefepim"] },
      { label: "Sulfas / Trimetoprima", al: ["sulfa", "trimetop", "sulfamet"], med: ["sulfamet", "trimetop", "sulfasal", "bactrim"] },
      { label: "Fluoroquinolonas", al: ["ciproflox", "levoflox", "quinolon"], med: ["ciproflox", "levoflox", "moxiflox", "norflox"] },
      { label: "Macrólidos", al: ["eritrom", "azitrom", "claritrom", "macrolid"], med: ["eritrom", "azitrom", "claritrom"] },
      { label: "Paracetamol / Acetaminofén", al: ["paracetamol", "acetaminof"], med: ["paracetamol", "acetaminof"] },
    ];
    for (const g of groups) {
      if (g.al.some((k) => al.includes(k)) && g.med.some((k) => med.includes(k))) {
        return `ALERTA DE ALERGIA (${g.label}): Paciente con antecedente "${alergiasStr}".`;
      }
    }
    const tokens = al.split(/[\s,;\/]+/).filter((w) => w.length >= 4);
    for (const tk of tokens) {
      if (med.includes(tk)) return `COINCIDENCIA CON ALERGIA REGISTRADA: "${alergiasStr}".`;
    }
    return "";
  }

  function inferRouteAndDose(medLabel) {
    const raw = String(medLabel || "");
    const p = plain(raw);
    const mDose = raw.match(/(\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ui|ml)(?:\s*\/\s*\d*(?:[.,]\d+)?\s*m[lL])?)/i);
    let route = "";
    if (/\b(?:tabs?|tabletas?|comprimidos?|capsulas?|jarabe|suspension oral|sobres?)\b/.test(p)) route = "ORAL";
    else if (/\b(?:solucion intravenosa)\b/.test(p)) route = "INTRAVENOSA";
    else if (/\b(?:intramuscular)\b/.test(p)) route = "INTRAMUSCULAR";
    else if (/\b(?:oftalmic[oa]s?)\b/.test(p)) route = "OFTÁLMICA";
    else if (/\b(?:otic[oa]s?)\b/.test(p)) route = "ÓTICA";
    else if (/\b(?:crema|gel|pomada|topica)\b/.test(p)) route = "TÓPICA";
    else if (/\b(?:inhalador)\b/.test(p)) route = "INHALATORIA";
    else if (/\b(?:nebuliz)\b/.test(p)) route = "NEBULIZACIÓN";
    else if (/\b(?:ovulos|vaginal)\b/.test(p)) route = "VAGINAL";
    else if (/\b(?:supositorio|rectal)\b/.test(p)) route = "RECTAL";
    return { dose: mDose ? mDose[1] : "", route };
  }

  function presentacionesConciliacion() {
    const productos = new Map();
    for (const etiqueta of catalogCache || []) {
      const partes = etiqueta.match(/^(.+?)\s+\((.+)\)$/);
      if (!partes) continue;
      const [, nombre, presentacion] = partes;
      const clave = plain(nombre.trim());
      if (!productos.has(clave)) productos.set(clave, {nombre, opciones: []});
      const ficha = presentacionesCache.find(p => plain(p.nombre) === plain(etiqueta));
      const {dose, route} = inferRouteAndDose(presentacion);
      // Una concentración líquida o combinada no identifica la dosis por toma.
      const unidad = /^(\d+(?:[.,]\d+)?\s*(?:mg|mcg|g)),\s*(?:\1\s*\/(?:tableta|capsula|comprimido),\s*)?(?:tabletas|capsulas|comprimidos)$/.test(plain(presentacion));
      const via = ficha?.via || (/\b(?:sublingual|vaginal|bucal|inhalacion)\b/.test(plain(presentacion)) ? "" : route);
      productos.get(clave).opciones.push({presentacion, via, dosis: unidad ? dose : ""});
    }
    return productos;
  }

  async function openMedBuilderModal({ patientCtx = {}, onInsert, items = [], favoritos }) {
    const pid = patientCtx.paciente_id;
    const usuario = AppState.user?.id;
    const perfil=API.perfil;
    const vigente = () => API.perfil===perfil && usuario && AppState.user?.id === usuario && pid && Number(AppState.pacienteId) === Number(pid)
      && (!patientCtx.origen || patientCtx.origen.isConnected);
    if (!vigente()) return toast("Comprueba el expediente activo.", "warn");
    const [ctx, {catalog,options}] = await Promise.all([
      Calculadoras.cargar(pid).catch(()=>null), ensureCatalogs()
    ]);
    if (!vigente()) return;
    if (!ctx) return toast("No fue posible verificar el expediente. Vuelve a intentarlo.", "warn");
    const adulto = ctx.edad==null || ctx.edad >= 18;
    patientCtx = {...patientCtx, edad_texto:ctx.edad_texto, diagnosticos:patientCtx.diagnosticos || (patientCtx.desde_receta ? "" : ctx.diagnosticos),
      alergias:[...new Set([ctx.alergias,patientCtx.alergias].filter(Boolean))].join(", "),
      origenPeso:patientCtx.peso ? "Formulario abierto" : ctx.origen?.peso, peso:patientCtx.peso || ctx.peso};
    const {origenPeso} = patientCtx;
    const principal=(patientCtx.diagnostico_principal || patientCtx.diagnosticos?.split(" · ")[0] || "").trim();
    const secundarios=patientCtx.diagnosticos_adicionales || [];
    const diagnosticos=[principal,...secundarios].filter(Boolean);
    const ayudaIA=principal?"Pulsa Sugerir IA sin elegir medicamento para ver opciones por diagnóstico.":"Selecciona un medicamento o registra un diagnóstico en la receta.";
    const addedList = items.map(it=>({...it,linea:it.linea || [it.medicamento,it.posologia,it.cantidad && "Cantidad: "+it.cantidad].filter(Boolean).join(" — ")}));
    const dlId = (k) => `rhDl_${k}`;
    const presentacion=nombre=>presentacionesCache.find(p=>plain(p.nombre)===plain(nombre));
    const mkDl = (k, arr) => `<datalist id="${dlId(k)}">${(arr || []).map((v) => `<option value="${escHtml(v)}" ${k==="meds" ? `data-via="${escHtml(presentacion(v)?.via || inferRouteAndDose(v).route)}"` : ""}>`).join("")}</datalist>`;

    const body = `
      ${mkDl("meds", adulto ? catalog : [...new Set([...Pediatria.reglas.filter(r=>ctx.meses>=r.min && ctx.meses<=r.max).map(r=>r.nombre),...catalog])])}
      ${mkDl("dose", options.dose || ["500 mg", "1 g", "100 mg", "40 mg", "20 mg", "5 mL"])}
      ${mkDl("freq", options.frequency || ["CADA 8 HORAS", "CADA 12 HORAS", "CADA 24 HORAS", "CADA 6 HORAS"])}
      ${mkDl("dur", options.duration || ["DURANTE 7 DIAS", "DURANTE 5 DIAS", "DURANTE 3 DIAS", "DOSIS UNICA", "HASTA SENTIR MEJORIA"])}
      ${mkDl("route", ROUTES)}

      <section class="rh-card rh-captura" aria-labelledby="rhTituloCaptura">
        <header class="rh-head">
          <h4 id="rhTituloCaptura">${uiIcon("pill")} Medicamento</h4>
          <span id="rhCountBadge" class="badge badge-info">0 medicamentos</span>
        </header>
        <div class="rh-scroll">
      ${adulto?`<div class="rh-contexto" aria-label="Datos para la sugerencia">
        <strong>${escHtml(diagnosticos.join(" · ") || "Sin diagnóstico seleccionado")}</strong>
        <span>${escHtml([ctx.edad_texto || "Edad sin registrar",ctx.sexo || "Sexo sin registrar",
          patientCtx.peso ? patientCtx.peso+" kg" : "Peso sin registrar",patientCtx.alergias?"":"Alergias sin registrar"].filter(Boolean).join(" · "))}</span>
      </div>`:""}
      ${adulto && patientCtx?.alergias ? `
        <div style="margin-bottom:10px;padding:7px 10px;border-radius:8px;background:var(--warn-bg);color:var(--warn);border:1px solid var(--warn-border);font-size:12px;">
          <strong>Alergias registradas del paciente:</strong> ${escHtml(patientCtx.alergias)}
        </div>
      ` : ""}

      <div id="rhAllergyAlert" class="hidden" style="margin-bottom:10px;padding:8px 10px;border-radius:8px;background:var(--danger-bg);color:var(--danger);border:1px solid var(--danger-border);font-size:12.5px;font-weight:700;"></div>

      <section class="form-row rh-search">
        <label for="rhMedSearch">Buscar medicamento</label>
        <div class="flex-gap rh-actions">
          <input type="text" id="rhMedSearch" list="${dlId("meds")}" data-busqueda="medicamento" placeholder="Medicamento, concentración, presentación o vía…">
          ${!adulto?`<button type="button" class="btn btn-soft btn-sm" id="rhAiDxBtn">${uiIcon("sparkles")} Sugerir IA</button>`:""}
          <button type="button" class="btn btn-soft btn-sm" id="rhAiBtn" title="Sugerir opciones por diagnóstico o revisar la pauta del medicamento">${uiIcon("sparkles")} Sugerir IA</button>
          <button type="button" class="btn btn-sm rh-salto" id="rhVerFicha">${uiIcon("file")} Ver ficha</button>
        </div>
        <span id="rhAiStatus" role="status" class="text-muted">${ayudaIA}</span>
        <div id="rhOpciones" aria-live="polite" hidden style="margin-top:8px;overflow-wrap:anywhere"></div>
        <div id="rhContextoPauta" hidden style="margin-top:8px">
          <label for="rhUso">Motivo de uso para la IA · Opcional</label>
          <input id="rhUso" type="text" maxlength="300" autocomplete="off" placeholder="Especifica la indicación sin datos personales y pulsa Sugerir IA">
        </div>
      </section>

      <section class="rh-regimen">
      <div class="form-grid">
        <div>
          <label for="rhDose">Dosis por toma</label>
          <input type="text" id="rhDose" list="${dlId("dose")}" placeholder="Ej. 1 tableta / 500 mg">
        </div>
        <div>
          <label for="rhRoute">Vía</label>
          <input type="text" id="rhRoute" list="${dlId("route")}" placeholder="ORAL / IV / IM">
        </div>
        <div>
          <label for="rhFreq">Frecuencia</label>
          <input type="text" id="rhFreq" list="${dlId("freq")}" placeholder="CADA 8 HORAS">
        </div>
        <div>
          <label for="rhDur">Duración</label>
          <input type="text" id="rhDur" list="${dlId("dur")}" placeholder="DURANTE 7 DIAS">
        </div>
      </div>

      <div class="rh-instruction">
        <label for="rhExtraInst">Añadir a la sección Indicaciones · Opcional</label>
        <div class="rh-fav-nota"><input type="text" id="rhExtraInst" list="rxOpciones_instructions" placeholder="Añade instrucciones para el paciente…"></div>
        <div id="rhNotaPauta" hidden style="margin-top:6px;padding:8px 10px;border-radius:10px;background:var(--warn-bg);color:var(--warn);border:1px solid var(--warn-border);font-size:.88em">
          <strong>Referencia para el médico</strong> · <span></span>
          <button type="button" class="btn btn-soft btn-xs" id="rhUsarIndicacion">Añadir a la indicación</button>
        </div>
      </div>

      <div class="flex-gap">
        <button type="button" class="btn btn-soft btn-sm" id="rhAddMed">+ Agregar a la lista</button>
        <button type="button" class="btn btn-sm" id="rhFavorito" title="Guarda medicamento, dosis, vía, frecuencia y duración sin notas específicas">★ Guardar pauta</button>
      </div>

      </section>
      <div id="rhPreviewList"></div>
      <section id="rhInteracciones" class="rx-subcard" role="status"><strong>Revisión automática de interacciones</strong><div id="rhInteraccionesDetalle"></div><label id="rhCotejoRevision" hidden><input type="checkbox" id="rhCotejoConfirm"> Revisé las alertas y las interacciones que no cubre el catálogo.</label></section>
        </div>
      </section>
      <section class="rh-card rh-ficha" aria-labelledby="rhTituloFicha" tabindex="-1">
        <header class="rh-head">
          <h4 id="rhTituloFicha">${uiIcon("file")} Ficha técnica</h4>
          <button type="button" class="btn btn-sm" id="rhTechBtn" disabled>Consultar ficha</button>
          <button type="button" class="btn btn-xs rh-salto" id="rhVolver">Volver</button>
        </header>
        <div id="rhTechNombre" hidden>
          <span aria-live="polite"></span>
          <button type="button" class="btn btn-xs" id="rhTechActual" hidden>Ver el medicamento en edición</button>
        </div>
        <div id="rhTechContenido" class="rh-scroll" role="region" aria-label="Información del medicamento" tabindex="0"></div>
      </section>
    `;

    const bd = openModal(
      "Asistente de medicamentos",
      body,
      `<button type="button" class="btn" onclick="closeModal()">Cancelar</button>
       <button type="button" class="btn btn-primary" id="rhInsertBtn">Insertar y generar receta</button>`,
      true
    );
    bd.classList.add("rx-compact","rh-asistente");
    if (document.getElementById("printModalBackdrop")) {
      bd.style.zIndex="110";
      bd.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();closeModal();}});
    }

    const medInp = bd.querySelector("#rhMedSearch");
    const doseInp = bd.querySelector("#rhDose");
    const routeInp = bd.querySelector("#rhRoute");
    const freqInp = bd.querySelector("#rhFreq");
    const durInp = bd.querySelector("#rhDur");
    const instInp = bd.querySelector("#rhExtraInst");
    const alEl = bd.querySelector("#rhAllergyAlert");
    const aiStatusEl = bd.querySelector("#rhAiStatus");
    let actualizarFavoritos=()=>{};
    const sugerirIA=bd.querySelector(adulto?"#rhAiBtn":"#rhAiDxBtn");
    const cargando = activo => {
      aiStatusEl.setAttribute("aria-busy",String(activo));
      sugerirIA.disabled=activo;
    };
    const contextoPauta=bd.querySelector("#rhContextoPauta"), uso=bd.querySelector("#rhUso");
    const nota=bd.querySelector("#rhNotaPauta"), referencia=nota.querySelector("span"), usar=bd.querySelector("#rhUsarIndicacion");
    const mostrarReferencia=texto=>{
      referencia.textContent=String(texto || "").trim();
      nota.hidden=!referencia.textContent;
      usar.disabled=!!instInp.value.trim();
    };
    instInp.addEventListener("input",()=>{usar.disabled=!!instInp.value.trim();});
    usar.onclick=()=>{
      if(instInp.value.trim() || nota.hidden)return;
      instInp.value=referencia.textContent;
      instInp.dispatchEvent(new Event("input",{bubbles:true}));
      instInp.focus();
    };
    const opciones=bd.querySelector("#rhOpciones");
    const quitarOpciones=()=>{opciones.replaceChildren();opciones.hidden=true;};
    const limpiarUso=()=>{cargando(false);contextoPauta.hidden=true;uso.value="";mostrarReferencia("");quitarOpciones();};
    const touched = new Set();
    if (patientCtx.max || patientCtx.origen?.id === "riBtnRecMed" || patientCtx.origen?.id === "hcBtnRecMed")
      bd.querySelector("#rhInsertBtn").textContent = "Insertar medicamentos";
    function admisible() {
      if (!vigente()) { toast("Cambió el expediente. Cierra el asistente.", "warn"); return false; }
      if (patientCtx.max && addedList.length >= patientCtx.max) { toast("No quedan renglones vacíos.", "warn"); return false; }
      if (!adulto && (!doseInp.value.trim() || !routeInp.value.trim() || !freqInp.value.trim())) {
        toast("Completa dosis, vía y frecuencia.", "warn"); return false;
      }
      return !ped?.validar || ped.validar();
    }

    const checkConflict = () => {
      const warn = detectAllergyConflict(medInp.value, patientCtx?.alergias || "");
      alEl.innerHTML = warn ? `${uiIcon("alert")} ${escHtml(warn)}` : "";
      alEl.classList.toggle("hidden", !warn);
    };
    let versionPauta=0, autoNombre="", versionCotejo=0, timerCotejo, huellaCotejo="", requiereRevision=false;
    const pautaCampos=[[doseInp,"dose","dosis"],[routeInp,"route","via"],[freqInp,"freq","frecuencia"],[durInp,"dur","duracion"]];
    const desmarcar=()=>opciones.querySelectorAll('[aria-pressed="true"]').forEach(b=>b.setAttribute("aria-pressed","false"));
    pautaCampos.forEach(([el,clave])=>el.addEventListener("input",()=>{touched.add(clave);desmarcar();}));
    const aplicarPauta=res=>{
      autoNombre=medInp.value.trim();
      pautaCampos.forEach(([el,clave,campo])=>{if(!touched.has(clave) || !el.value.trim())el.value=res[campo] || "";});
      mostrarReferencia(res.indicaciones);
    };
    const nombresCatalogo=new Set(catalog.map(plain));
    const seleccionExacta=()=>nombresCatalogo.has(plain(medInp.value.trim()));
    function mostrarOpciones(res,actual) {
      quitarOpciones();
      if (res.bibliografia?.length || res.aviso_evidencia) {
        window.RevisionIA?.fuentes?.(opciones,res);
        opciones.hidden=false;
      }
      const esquemas=res.esquemas || [];
      const contraindicado=res.estado==="contraindicado" || !!detectAllergyConflict(medInp.value,patientCtx.alergias);
      const riesgo=contraindicado || res.estado==="no_indicado";
      const tarjeta=(titulo,texto,color="primary")=>{
        const caja=document.createElement("div");
        caja.style.cssText=`margin-top:6px;padding:9px 12px;border-radius:10px;border-left:4px solid var(--${color});font-size:.9em`;
        caja.style.background=color==="primary"?"color-mix(in srgb,var(--primary) 5%,var(--surface))":"var(--"+color+"-bg)";
        const nombre=document.createElement("strong");
        nombre.style.color="var(--"+color+")";
        nombre.textContent=titulo;
        caja.append(nombre);
        if(texto){const detalle=document.createElement("div");detalle.textContent=texto;caja.append(detalle);}
        opciones.append(caja);
        opciones.hidden=false;
        return caja;
      };
      const accion=(caja,nombre,fn)=>{
        const b=document.createElement("button");
        b.type="button";b.className="btn btn-soft btn-xs";b.style.marginTop="5px";
        b.textContent=nombre;
        b.onclick=()=>{if(actual())fn();};
        caja.append(b);
        return b;
      };
      const avisos=[...new Set([res.motivo,res.consideraciones,res.motivo_duracion].filter(Boolean))];
      if(avisos.length)tarjeta("Consideraciones para el médico",avisos.join(" "),riesgo?"danger":"warn");
      const elegirMedicamento=(nombre,confirmado)=>{
        touched.clear();
        pautaCampos.forEach(([el])=>el.value="");
        instInp.value="";
        autoNombre="";
        medInp.value=nombre;
        if(!confirmado)medInp.focus();
        medInp.dispatchEvent(new Event("input",{bubbles:true}));
        if(confirmado)medInp.dispatchEvent(new Event("change",{bubbles:true}));
        else aiStatusEl.textContent="Elige o escribe la presentación de la alternativa y verifica su pauta.";
      };
      const alternativas=(res.alternativas || []).filter(n=>plain(n)!==plain(medInp.value.split("(")[0].trim()));
      if(res.alternativa || alternativas.length){
        const caja=tarjeta("Alternativas sugeridas por IA · Verificar antes de prescribir",res.alternativa);
        const lista=document.createElement("div");
        lista.className="rh-alternativas";
        caja.append(lista);
        for(const nombre of alternativas)accion(lista,nombre,()=>elegirMedicamento(nombre,false));
      }
      const elegirPauta=(caja,op,etiqueta)=>{
        if(!adulto || contraindicado || res.confirmar_presentacion || !op.dosis || !op.via || !op.frecuencia)return;
        const boton=accion(caja,etiqueta,()=>{
          touched.clear();
          aplicarPauta(op);
          pautaCampos.forEach(([,clave])=>touched.add(clave));
          desmarcar();
          boton.setAttribute("aria-pressed","true");
          aiStatusEl.textContent=riesgo ? "Referencia en el borrador · Revisa la indicación antes de insertar." : "Esquema en el borrador · Revisa antes de insertar.";
          boton.focus({preventScroll:true});
        });
        boton.setAttribute("aria-pressed","false");
        caja.classList.add("rh-elegible");
        caja.onclick=e=>{if(!e.target.closest("button,a") && !window.getSelection()?.toString())boton.click();};
      };
      const habitual=op=>[op.dosis,op.via,op.frecuencia,op.duracion || "Duración por definir"].join(" · ");
      const ficha=presentacion(medInp.value.trim());
      const pautas=res.pautas_habituales?.length ? res.pautas_habituales :
        ficha?.pauta && !res.referencia_ia ? [{...ficha.pauta,via:ficha.via}] : [];
      if(res.referencia){
        const caja=tarjeta(res.referencia_ia?"Dosis habitual en adultos · IA, verificar en la ficha":"Dosis habitual en adultos · Referencia",res.referencia);
        if(res.fuente?.startsWith("https://")){
          const a=document.createElement("a");a.href=res.fuente;a.target="_blank";a.rel="noopener noreferrer";a.textContent="Ver fuente";
          caja.append(a," ");
        }
        if(res.confirmar_presentacion)accion(caja,"Confirmar "+res.confirmar_presentacion,()=>elegirMedicamento(res.confirmar_presentacion,true));
        else if(pautas.length===1){
          if(res.referencia_ia){
            const detalle=document.createElement("div");
            detalle.textContent=pautas[0].indicacion+" · "+habitual(pautas[0]);
            caja.append(detalle);
          }
          elegirPauta(caja,pautas[0],"Usar dosis habitual");
        }else for(const op of pautas){
          elegirPauta(tarjeta(op.indicacion,habitual(op)),op,"Usar dosis habitual");
        }
      }
      esquemas.forEach((op,i)=>{
        const titulo=(i===res.preferido?"Sugerido para el diagnóstico · ":"Dosis habitual en adultos · ")+op.indicacion;
        const caja=tarjeta(titulo,habitual(op));
        if(op.indicaciones || op.motivo_duracion){
          const extra=document.createElement("small");extra.textContent=[op.indicaciones,op.motivo_duracion].filter(Boolean).join(" ");caja.append(extra," ");
        }
        elegirPauta(caja,op,riesgo?"Usar dosis habitual":"Usar esquema");
      });
    }
    const revisarInteracciones=async()=>{
      const version=++versionCotejo, zona=bd.querySelector("#rhInteraccionesDetalle");
      const nombres=[...(patientCtx.previos || []),...addedList.map(m=>m.medicamento),medInp.value.trim()]
        .flatMap(nombre=>String(nombre).replace(/\s*\([^)]*\)\s*$/,"").split("/").map(n=>n.trim()).filter(Boolean));
      if(!nombres.length){bd.querySelector("#rhCotejoConfirm").checked=false;requiereRevision=false;huellaCotejo="";bd.querySelector("#rhCotejoRevision").hidden=true;zona.textContent="Selecciona o agrega medicamentos para iniciar el cotejo.";return;}
      zona.textContent="Cotejando la lista y la medicación activa…";
      try {
        const res=await API.post(`/api/ai/calculos/${Number(pid)}/cotejo`,{medicamentos:nombres,alergias:patientCtx.alergias || ""});
        if(!vigente() || !bd.isConnected || version!==versionCotejo)return;
        if(res.paciente_id!==Number(pid) || res.usuario_id!==usuario)throw Error("No se pudo verificar el expediente del cotejo.");
        const huella=JSON.stringify([nombres.map(plain),res.avisos,res.cobertura,res.catalogo?.id,res.no_cubiertos]);
        if(huella!==huellaCotejo)bd.querySelector("#rhCotejoConfirm").checked=false;
        huellaCotejo=huella;
        requiereRevision=!!res.avisos?.length || !res.catalogo?.vigente || !!res.no_cubiertos?.length;
        bd.querySelector("#rhCotejoRevision").hidden=!requiereRevision;
        zona.innerHTML=`${(res.avisos || []).map(aviso=>`<p style="color:var(--danger);font-weight:700">${escHtml(aviso)}</p>`).join("")}<p>${escHtml(res.cobertura || "Revisión no disponible.")}</p>${res.no_cubiertos?.length ? `<p>Fuera del catálogo: ${escHtml(res.no_cubiertos.join(" · "))}</p>` : ""}<small>${res.avisos?.length ? "Revisa las coincidencias antes de continuar." : "No se encontraron coincidencias en las reglas disponibles; esto no descarta otras interacciones."}</small>`;
      } catch(err){if(vigente() && bd.isConnected && version===versionCotejo){if(huellaCotejo!=="error")bd.querySelector("#rhCotejoConfirm").checked=false;huellaCotejo="error";requiereRevision=true;bd.querySelector("#rhCotejoRevision").hidden=false;zona.textContent="No se completó el cotejo automático: "+err.message;}}
    };
    const programarCotejo=()=>{clearTimeout(timerCotejo);versionCotejo++;bd.querySelector("#rhCotejoConfirm").checked=false;timerCotejo=setTimeout(revisarInteracciones,250);};

    function mostrarMedicamentosIA(res,actual){
      const avisos=[...(res.avisos || [])];
      const tarjetas=[];
      for(const op of res.opciones || []){
        const principio=plain(op.principio_activo).trim();
        const presentaciones=adulto
          ? catalog.filter(n=>plain(n.split("(")[0].trim())===principio)
          : Pediatria.reglas.filter(r=>plain(r.principio)===principio && ctx.meses>=r.min && ctx.meses<=r.max).map(r=>r.nombre);
        if(!presentaciones.length){
          avisos.push("Se omitieron opciones sin presentación local para esta edad.");
          continue;
        }
        const conflicto=detectAllergyConflict(op.principio_activo,patientCtx.alergias);
        if(conflicto){avisos.push(conflicto);continue;}
        const tarjeta=document.createElement("section");
        tarjeta.className="rh-opcion";
        tarjeta.innerHTML=`<strong>${escHtml(op.principio_activo)}</strong><div>${escHtml(op.motivo)}</div>
          ${op.precauciones?`<div class="rh-precaucion">${escHtml(op.precauciones)}</div>`:""}
          <select aria-label="Elegir presentación de ${escHtml(op.principio_activo)}">
            <option value="">Elegir presentación…</option>
          </select>`;
        const selector=tarjeta.querySelector("select");
        for(const nombre of presentaciones)selector.add(new Option(nombre,nombre));
        selector.onchange=()=>{
          if(!selector.value || !actual())return;
          const campos=[...pautaCampos.map(([el])=>el),instInp,bd.querySelector("#pedCantidad")].filter(Boolean);
          if(campos.some(el=>el.value.trim()) && !confirm("¿Limpiar la pauta anterior para elegir esta presentación?")){
            selector.value="";
            return;
          }
          campos.forEach(el=>el.value="");
          touched.clear();
          medInp.value=selector.value;
          medInp.dispatchEvent(new Event("input",{bubbles:true}));
          autoNombre=medInp.value.trim();
          aiStatusEl.textContent=adulto?"Presentación seleccionada. Pulsa Sugerir IA para revisar la pauta o escríbela.":"Verifica la presentación y usa el cálculo pediátrico local.";
          medInp.focus();
        };
        tarjetas.push(tarjeta);
      }
      const aviso=document.createElement("div");
      aviso.className="rh-aviso";
      aviso.textContent=[res.consideraciones,...new Set(avisos)].filter(Boolean).join(" ");
      opciones.replaceChildren(...(aviso.textContent?[aviso]:[]),...tarjetas);
      opciones.hidden=!opciones.childElementCount;
      aiStatusEl.textContent=(res.provider||"IA")+" · "+(tarjetas.length
        ?"Alternativas para revisión médica. Verifica alergias e interacciones y elige una presentación."
        :"Sin opciones para seleccionar. Revisa los datos clínicos.");
    }

    async function requestAiRegimen(recalcular=false) {
      const medVal = medInp.value.trim();
      if (!medVal && !principal) {
        aiStatusEl.textContent="Escribe o selecciona un diagnóstico en la receta para recibir opciones.";
        return;
      }
      if (medVal && medVal.length < 3) {aiStatusEl.textContent="Completa el nombre del medicamento.";return;}
      const version=++versionPauta;
      const motivo=medVal ? uso.value.trim() : "";
      const medicamentos=[...new Set([...(ctx.activos||[]),...(patientCtx.previos||[]),...addedList.map(m=>m.medicamento)].filter(Boolean))];
      const actual=()=>vigente() && bd.isConnected && version===versionPauta && medInp.value.trim()===medVal && (!medVal || uso.value.trim()===motivo);
      const anteriores=pautaCampos.map(([el])=>el.value);
      quitarOpciones();
      cargando(true);
      aiStatusEl.textContent=medVal?"Consultando pauta para la presentación seleccionada…":"Consultando opciones para los diagnósticos seleccionados…";
      try {
        const res = await AiPanel.solicitarIA("/api/ai/sugerir-medicamento", {
          medicamento:medVal,medicamentos,
          diagnostico_principal:principal,diagnosticos_adicionales:secundarios,
          diagnosticos:medVal?[diagnosticos.join(" · "),motivo && "Motivo de uso: "+motivo].filter(Boolean).join("\n"):"",
          peso:bd.querySelector("#pedKg")?.value ?? String(patientCtx.peso || ""),
          edad_texto:ctx.edad_texto || "",alergias:patientCtx.alergias,
        },actual);
        if (!actual()) return;
        if(!medVal){mostrarMedicamentosIA(res,actual);return;}
        mostrarOpciones(res,actual);
        if(res.estado==="no_indicado" || res.estado==="contraindicado" || detectAllergyConflict(medVal,patientCtx.alergias)){
          pautaCampos.forEach(([el,clave])=>{if(!touched.has(clave))el.value="";});
          mostrarReferencia("");
          contextoPauta.hidden=false;
          aiStatusEl.textContent="Consulta las consideraciones.";
          return;
        }
        if(!res?.dosis || !res.via || !res.frecuencia || res.ok===false){
          if(res?.modo==="online")contextoPauta.hidden=false;
          aiStatusEl.textContent=res.confirmar_presentacion ? "Verifica la presentación." : res.esquemas?.length ? "Esquemas de referencia · IA" : "Consulta las consideraciones.";
          return;
        }
        if(res.esquemas?.length && (recalcular || touched.size)){
          aiStatusEl.textContent="Revisa los esquemas de IA antes de elegir.";
          return;
        }
        if(pautaCampos.some(([el],i)=>el.value!==anteriores[i])){
          aiStatusEl.textContent="Se conservaron tus cambios. Pulsa Sugerir IA para recalcular.";
          return;
        }
        if(recalcular)touched.clear();
        aplicarPauta(res);
        contextoPauta.hidden=!!res.duracion;
        aiStatusEl.textContent=res.modo==="online" ? "Propuesta de IA · Revisa antes de insertar." : ["Referencia local sin ajuste individual.",res.uso,res.aviso].filter(Boolean).join(" ");
        if(res.modo==="online" && res.provider)aiStatusEl.append(" ("+res.provider+")");
        if(!res.duracion)aiStatusEl.append(" Duración por definir.");
        const fuente=presentacion(medVal)?.fuente;
        if(res.modo==="offline_local" && fuente){
          const link=document.createElement("a");link.href=fuente;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Consultar referencia";
          aiStatusEl.append(" ",link);
        }
      } catch (err) {
        if (vigente() && bd.isConnected && version===versionPauta && aiStatusEl) aiStatusEl.textContent = err.name==="AbortError" ? "Consulta cancelada. Se conservaron los campos." : (err.message || "No se pudo completar la consulta. Vuelve a intentarlo.");
      } finally {
        if(version===versionPauta){cargando(false);actualizarFavoritos();}
      }
    }

    uso.addEventListener("input",()=>{
      versionPauta++;quitarOpciones();
      cargando(false);
      aiStatusEl.textContent="Pulsa Sugerir IA para actualizar los esquemas.";
    });
    medInp.addEventListener("input", () => {
      if(!medInp.value.trim() || plain(medInp.value)!==plain(autoNombre)) {
        if(adulto && autoNombre){touched.clear();instInp.value="";}
        limpiarUso();
        versionPauta++;autoNombre="";
        if (!adulto)sugerirIA.hidden=!!medInp.value.trim();
        aiStatusEl.textContent=!medInp.value.trim()?ayudaIA:adulto?"Pulsa Sugerir IA para revisar la pauta.":"Verifica la presentación pediátrica.";
        pautaCampos.forEach(([el,clave])=>{if(!touched.has(clave))el.value="";});
      }
      checkConflict();
      programarCotejo();
    });
    medInp.addEventListener("change",()=>{
      if(!adulto || autoNombre===medInp.value.trim())return;
      if(!seleccionExacta())return;
      autoNombre=medInp.value.trim();
      const ficha=presentacion(autoNombre), ajuste=/renal|hepat|cirrosis|nefropat|embaraz|lactan/.test(plain([patientCtx.diagnosticos,...(ctx.problemas || [])].join(" ")));
      if(ctx.edad!=null && ficha?.pauta && !ficha.uso && !ajuste && !detectAllergyConflict(autoNombre,patientCtx.alergias || "")) {
        aplicarPauta({...ficha.pauta,via:ficha.via});
        aiStatusEl.innerHTML=`Propuesta por presentación · Revisa antes de insertar. <a href="${escHtml(ficha.fuente)}" target="_blank" rel="noopener noreferrer">Ficha consultada</a>`;
      } else aiStatusEl.textContent="Completa la pauta o pulsa Sugerir IA para revisar una propuesta.";
      programarCotejo();
    });
    sugerirIA.onclick=()=>requestAiRegimen(true);

    const ped = adulto ? null : Pediatria.montar(bd,{...ctx, ...patientCtx, origenId:patientCtx.origen?.id, origen:{peso:origenPeso}},detectAllergyConflict,addedList);
    bd.querySelector("#pedKg")?.addEventListener("input",()=>{
      versionPauta++;quitarOpciones();cargando(false);
      if(!medInp.value.trim())aiStatusEl.textContent=ayudaIA;
    });
    if (patientCtx.nombre) {
      medInp.value = patientCtx.nombre;
      medInp.dispatchEvent(new Event("input",{bubbles:true}));
      medInp.dispatchEvent(new Event("change",{bubbles:true}));
    }
    const fichaPanel=bd.querySelector(".rh-ficha"), contenido=bd.querySelector("#rhTechContenido");
    const nombreFicha=bd.querySelector("#rhTechNombre"), consultar=bd.querySelector("#rhTechBtn");
    const urlFicha="/api/ai/ficha-medicamento";
    let versionFicha=0, elegido="";
    const verFicha=()=>{
      if(bd.querySelector("#rhVerFicha").getClientRects().length){
        fichaPanel.focus({preventScroll:true});
        fichaPanel.scrollIntoView({block:"start"});
      }
    };
    bd.querySelector("#rhVerFicha").onclick=verFicha;
    bd.querySelector("#rhVolver").onclick=()=>medInp.focus();
    const avisoFicha=(titulo,texto="")=>`<div class="rh-vacia">${uiIcon("file")}<strong>${escHtml(titulo)}</strong><span>${escHtml(texto)}</span></div>`;
    const detalle=(label,value,enlace="")=>`<div><dt>${escHtml(label)}</dt><dd>${escHtml(value)}${enlace}</dd></div>`;
    function mostrarFicha(res,nombre){
      const f=res.ficha || {};
      const rows = [
        ["Principio activo", f.principio_activo],
        ["Posología / Dosis habitual", f.posologia_dosis],
        ["Grupo terapéutico", f.grupo_terapeutico],
        ["Presentaciones disponibles en México", f.presentaciones_mexico],
        ["Indicaciones médicas", f.indicaciones_medicas],
        ["Farmacología y mecanismo de acción", f.farmacologia_mecanismo],
        ["Farmacocinética", f.farmacocinetica],
        ["Biodisponibilidad", f.biodisponibilidad],
        ["Contraindicaciones e interacciones", f.contraindicaciones_interacciones],
        ["Efectos secundarios", f.efectos_secundarios],
        ["Efectos adversos graves", f.efectos_adversos],
        ["Seguridad en el embarazo y lactancia", f.embarazo_lactancia],
      ];
      const fuente=res.fuente_posologia && res.fuente_posologia===presentacion(nombre)?.fuente
        ? ` <a href="${escHtml(res.fuente_posologia)}" target="_blank" rel="noopener noreferrer">Consultar fuente</a>` : "";
      contenido.innerHTML=`<div class="rh-fuente">${escHtml(res.model || "Vademécum clínico")}</div>
        ${res.aviso?`<p class="rh-aviso">${escHtml(res.aviso)}</p>`:""}
        <dl>${rows.filter(([,v])=>v && v!=="-").map(([lb,val])=>detalle(lb,val,lb.startsWith("Posología")?fuente:"")).join("")}</dl>`;
      window.RevisionIA?.fuentes?.(contenido,res);
      contenido.scrollTop=0;
    }
    async function cargarFicha(local){
      if(!adulto || !elegido || !vigente())return;
      const nombre=elegido, version=++versionFicha;
      const actual=()=>bd.isConnected && vigente() && version===versionFicha;
      const datos={medicamento:nombre};
      const anterior=contenido.querySelector("dl")?Array.from(contenido.children).filter(el=>!el.classList.contains("rh-aviso")):null;
      consultar.disabled=!local;
      contenido.setAttribute("aria-busy","true");
      contenido.innerHTML=avisoFicha("Consultando ficha técnica…");
      try{
        const res=local ? await API.post(urlFicha,{...datos,autorizados:[]}) : await AiPanel.solicitarIA(urlFicha,datos,actual);
        if(!actual())return;
        mostrarFicha(res,nombre);
      }catch(err){
        if(!actual())return;
        const msj=err.name==="AbortError"?"Consulta cancelada.":err.message||"No se pudo consultar la ficha.";
        contenido.innerHTML=anterior?`<p class="rh-aviso">${escHtml(msj)}</p>`:avisoFicha(msj,"Pulsa Consultar ficha para volver a intentarlo.");
        if(anterior)contenido.append(...anterior);
      }finally{
        if(actual()){consultar.disabled=false;contenido.removeAttribute("aria-busy");}
      }
    }
    function seleccionarFicha(nombre,desdeLista=false){
      elegido=String(nombre || "").trim();
      versionFicha++;
      nombreFicha.querySelector("span").textContent=elegido;
      bd.querySelector("#rhTechActual").hidden=!desdeLista || !medInp.value.trim() || plain(elegido)===plain(medInp.value.trim());
      nombreFicha.hidden=!elegido;
      consultar.disabled=!elegido;
      contenido.removeAttribute("aria-busy");
      contenido.scrollTop=0;
      if(!elegido){
        contenido.innerHTML=avisoFicha("Selecciona un medicamento","Elige una presentación del catálogo para ver aquí su información.");
        return;
      }
      if(!adulto){
        const r=Pediatria.reglas.find(r=>plain(r.nombre)===plain(elegido) && ctx.meses>=r.min && ctx.meses<=r.max);
        contenido.innerHTML=r ? `<div class="rh-fuente">Referencia pediátrica local</div>
          <dl>${detalle("Principio activo",r.principio)}${detalle("Concentración",r.mgml+" mg/mL")}${detalle("Vía",r.via)}</dl>
          <a href="${escHtml(r.url)}" target="_blank" rel="noopener noreferrer">${escHtml(r.ref)}</a>`
          : avisoFicha("Sin ficha pediátrica local","Elige una de las presentaciones disponibles para esta edad.");
        return;
      }
      if(AppState.status?.version_armador>=19 && nombresCatalogo.has(plain(elegido)))cargarFicha(true);
      else if(desdeLista)cargarFicha(false);
      else contenido.innerHTML=avisoFicha("Consulta por nombre","Termina de escribir el medicamento y pulsa Consultar ficha.");
    }
    consultar.onclick=()=>cargarFicha(false);
    const fichaActual=()=>seleccionarFicha(medInp.value.trim() || addedList.at(-1)?.medicamento);
    bd.querySelector("#rhTechActual").onclick=fichaActual;
    medInp.addEventListener("input",fichaActual);
    fichaActual();

    const buildLineObj = () => {
      const m = medInp.value.trim();
      if (!m) return null;
      const parts = [m.toUpperCase()];
      const d = doseInp.value.trim().toUpperCase();
      const r = routeInp.value.trim().toUpperCase().replace(/^(?:POR\s+)?V[IÍ]A\s+/, "");
      const dosis = conVerbo(d, r);
      const f = freqInp.value.trim().toUpperCase();
      const du = durInp.value.trim().toUpperCase();
      const ex = instInp.value.trim();
      if (dosis) parts.push(dosis);
      if (r) parts.push(`VÍA ${r}`);
      if (f) parts.push(f);
      if (du) parts.push(du);
      const posologia = parts.slice(1).join(" ");
      return {
        medicamento: m.toUpperCase(),
        cantidad: adulto ? "1 CAJA" : bd.querySelector("#pedCantidad")?.value.trim() || "",
        posologia,
        dosis: d,
        via: r,
        frecuencia: f,
        duracion: du,
        indicacion: ex,
        indicacionSeparada: true,
        linea: parts.join(" — "),
      };
    };

    if(favoritos){
      const marcarPauta=favoritos.vincular(bd.querySelector("#rhFavorito"),buildLineObj);
      const marcarNota=favoritos.vincularTexto(instInp,"indicaciones");
      actualizarFavoritos=()=>{marcarPauta();marcarNota();};
      for(const evento of ["input","change","click"])bd.addEventListener(evento,actualizarFavoritos);
    }else bd.querySelector("#rhFavorito").hidden=true;
    const repaintList = () => {
      bd.querySelector("#rhCountBadge").textContent = `${addedList.length} medicamento${addedList.length===1?"":"s"}`;
      const box = bd.querySelector("#rhPreviewList");
      if (!addedList.length) {
        box.innerHTML = `<span class="text-muted">Agrega varios medicamentos a la lista o inserta la pauta actual directamente.</span>`;
        programarCotejo();return;
      }
      box.innerHTML = addedList.map((it, idx) => `
        <div class="row-between" style="padding:5px 0;border-bottom:1px solid var(--border-soft);gap:8px;">
          <span style="font-size:12.5px;font-weight:600;flex:1;">${idx + 1}. ${escHtml(it.linea)}</span>
          <div class="flex-gap" style="gap:4px;">
            <button type="button" ${adulto?"":"hidden"} class="btn btn-soft btn-xs" data-rh-tech="${escHtml(it.medicamento)}" title="Ver ficha técnica del medicamento">${uiIcon("file")} Ficha</button>
            <button type="button" class="btn btn-ghost btn-xs" data-rh-edit="${idx}" title="Cargar arriba para editar">${uiIcon("edit")}</button>
            <button type="button" class="btn btn-ghost btn-xs" data-rh-del="${idx}" style="color:var(--danger);" title="Quitar">${uiIcon("trash")}</button>
          </div>
        </div>
      `).join("");
      box.querySelectorAll("[data-rh-tech]").forEach((b) => {
        b.onclick = () => {seleccionarFicha(b.dataset.rhTech,true);verFicha();};
      });
      box.querySelectorAll("[data-rh-edit]").forEach((b) => {
        b.onclick = () => {
          const it = addedList.splice(Number(b.dataset.rhEdit), 1)[0];
          if (!it) return;
          versionPauta++;autoNombre=it.medicamento;limpiarUso();
          if(adulto)aiStatusEl.textContent="Edita la pauta o pulsa Sugerir IA.";
          medInp.value = it.medicamento;
          if(!adulto)sugerirIA.hidden=true;
          fichaActual();
          ped?.limpiar();
          if (ped) bd.querySelector("#pedCantidad").value = it.cantidad || "";
          doseInp.value = it.dosis || (!it.via && !it.frecuencia && !it.duracion ? it.posologia || "" : "");
          routeInp.value = it.via || "";
          freqInp.value = it.frecuencia || "";
          durInp.value = it.duracion || "";
          instInp.value = it.indicacion || "";
          pautaCampos.forEach(([,clave])=>touched.add(clave));
          checkConflict();
          repaintList();
          doseInp.focus();
        };
      });
      box.querySelectorAll("[data-rh-del]").forEach((b) => {
        b.onclick = () => {
          addedList.splice(Number(b.dataset.rhDel),1);
          versionPauta++;quitarOpciones();cargando(false);
          aiStatusEl.textContent="Cambió la lista. Revisa nuevamente las sugerencias.";
          fichaActual();repaintList();
        };
      });
      programarCotejo();
    };

    bd.querySelector("#rhAddMed").onclick = async () => {
      const obj = buildLineObj();
      if (!obj) { toast("Escribe o selecciona un medicamento primero.", "warn"); medInp.focus(); return; }
      if (!admisible()) return;
      addedList.push(obj);
      versionPauta++;autoNombre="";limpiarUso();
      medInp.value = "";
      if(plain(elegido)!==plain(obj.medicamento))fichaActual();
      ped?.limpiar();
      doseInp.value = "";
      routeInp.value = "";
      freqInp.value = "";
      durInp.value = "";
      instInp.value = "";
      touched.clear();
      if (!adulto)sugerirIA.hidden=false;
      aiStatusEl.textContent=ayudaIA;
      alEl.classList.add("hidden");
      repaintList();
      medInp.focus();
    };

    const insertar=bd.querySelector("#rhInsertBtn");
    insertar.onclick = async () => {
      if (insertar.disabled || !vigente()) return;
      const actual=buildLineObj();
      if (actual && !admisible()) return;
      const lista=actual ? [...addedList,actual] : [...addedList];
      if (!lista.length) return toast("Agrega al menos un medicamento.", "warn");
      const anterior=JSON.stringify(actual);
      clearTimeout(timerCotejo);
      insertar.disabled=true;
      const revision=revisarInteracciones();
      const version=versionCotejo;
      try {await revision;} finally {insertar.disabled=false;}
      if(!vigente() || !bd.isConnected)return;
      if(version!==versionCotejo || anterior!==JSON.stringify(buildLineObj()))
        return toast("Cambió la pauta. Revisa e intenta insertar de nuevo.","warn");
      if(requiereRevision && !bd.querySelector("#rhCotejoConfirm").checked){
        bd.querySelector("#rhInteracciones").scrollIntoView({block:"nearest"});
        return toast("Revisa las alertas y la cobertura del cotejo antes de insertar.","warn");
      }
      if (!adulto && !confirm("¿Confirmas que revisaste dosis, vía, frecuencia, duración, interacciones y duplicidades de toda la lista?"))return;
      const text = lista.map((x, i) => `${i + 1}. ${x.linea}`).join("\n");
      closeModal();
      if (onInsert) onInsert({ items: lista, text });
    };
    repaintList();
    if(Number.isInteger(patientCtx.editarIndice))bd.querySelector('[data-rh-edit="'+patientCtx.editarIndice+'"]')?.click();
    return bd;
  }

  function openStudiesPickerModal({ onInsert }) {
    let tab = "laboratory";
    const selected = new Set();
    const customLab = new Set();
    const customImg = new Set();
    const labSet = new Set(STUDIES.laboratory);

    const body = `
      <div class="flex-gap" style="margin-bottom:8px;justify-content:space-between;flex-wrap:wrap;">
        <div class="flex-gap">
          <button type="button" class="btn btn-primary btn-sm" id="stTabLab">${uiIcon("flask")} Laboratorio (${STUDIES.laboratory.length})</button>
          <button type="button" class="btn btn-sm" id="stTabImg">${uiIcon("scan")} Gabinete / Imagen (${STUDIES.imaging.length})</button>
        </div>
        <div class="flex-gap" style="gap:4px;">
          <input type="text" id="stCustomInp" placeholder="Otro estudio en la pestaña actual..." style="width:220px;padding:4px 8px;font-size:12px;">
          <button type="button" class="btn btn-soft btn-xs" id="stCustomAdd">+ Agregar</button>
        </div>
      </div>
      <input type="search" id="stFilter" placeholder="Filtrar estudio..." style="margin-bottom:8px;">
      <div id="stGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:6px;max-height:40vh;overflow-y:auto;padding:4px;"></div>
      <div id="stPreview" style="margin-top:10px;padding:8px 10px;border-radius:8px;background:var(--surface-2);font-size:12px;">
        Selecciona uno o varios estudios para integrarlos al documento y generar la solicitud.
      </div>
    `;
    const bd = openModal(
      "Selector Rápido de Estudios (Lab / Gabinete)",
      body,
      `<button type="button" class="btn" onclick="closeModal()">Cancelar</button><button type="button" class="btn btn-primary" id="stInsertBtn">Insertar y generar solicitudes</button>`,
      true
    );

    const renderGrid = () => {
      const q = plain(bd.querySelector("#stFilter").value.trim());
      const baseList = tab === "laboratory"
        ? [...STUDIES.laboratory, ...Array.from(customLab)]
        : [...STUDIES.imaging, ...Array.from(customImg)];
      const items = baseList.filter((s) => !q || plain(s).includes(q));
      bd.querySelector("#stTabLab").className = `btn btn-sm ${tab === "laboratory" ? "btn-primary" : ""}`;
      bd.querySelector("#stTabImg").className = `btn btn-sm ${tab === "imaging" ? "btn-primary" : ""}`;
      const grid = bd.querySelector("#stGrid");
      grid.innerHTML = items.map((s) => `
        <label style="display:flex;align-items:center;gap:7px;padding:6px 8px;border:1px solid ${selected.has(s) ? "var(--primary)" : "var(--border)"};background:${selected.has(s) ? "var(--primary-soft)" : "var(--surface)"};border-radius:7px;cursor:pointer;margin:0;font-size:12px;">
          <input type="checkbox" style="width:auto;" data-st-item="${escHtml(s)}" ${selected.has(s) ? "checked" : ""}>
          <span>${escHtml(s)}</span>
        </label>
      `).join("");
      grid.querySelectorAll("[data-st-item]").forEach((cb) => {
        cb.onchange = () => {
          const val = cb.dataset.stItem;
          if (cb.checked) selected.add(val);
          else selected.delete(val);
          renderGrid();
        };
      });
      const selArr = Array.from(selected);
      bd.querySelector("#stPreview").textContent = selArr.length
        ? `SOLICITAR: ${selArr.join(", ").toUpperCase()}.`
        : "Selecciona uno o varios estudios para integrarlos al documento.";
    };

    bd.querySelector("#stCustomAdd").onclick = () => {
      const inp = bd.querySelector("#stCustomInp");
      const val = inp.value.trim();
      if (!val) return;
      if (tab === "laboratory") customLab.add(val);
      else customImg.add(val);
      selected.add(val);
      inp.value = "";
      renderGrid();
    };
    bd.querySelector("#stTabLab").onclick = () => { tab = "laboratory"; renderGrid(); };
    bd.querySelector("#stTabImg").onclick = () => { tab = "imaging"; renderGrid(); };
    bd.querySelector("#stFilter").oninput = renderGrid;
    bd.querySelector("#stInsertBtn").onclick = () => {
      if (!selected.size) { toast("Selecciona al menos un estudio.", "warn"); return; }
      const arr = Array.from(selected);
      const laboratory = arr.filter((s) => labSet.has(s) || customLab.has(s));
      const imaging = arr.filter((s) => !laboratory.includes(s));
      const text = `ESTUDIOS SOLICITADOS:\n- ${arr.join("\n- ")}`;
      closeModal();
      if (onInsert) onInsert({ items: arr, laboratory, imaging, text });
    };
    renderGrid();
  }

  function estudiosDelPlan(plan) {
    const catalogo=new Set(STUDIES.laboratory.map(plain));
    const lab=/^(?:bhc?|biometria|qs|quimica sanguinea|electrolitos|es|ego|examen general de orina|orina|hemograma|glucosa|hemoglobina|hba1c|perfil|pruebas de|creatinina|urea|acido urico|colesterol|trigliceridos|urocultivo|cultivo|copro\w*|tsh|t[34]|pfh|pcr|vsg|gasometria|tp|ttpa?|inr|d[ -]dimero|d[íi]mero d|prueba de|proteina c|velocidad de|tiempo de|beta[ -]hcg|ferritina|troponina|plaquetas)\b/;
    const imagen=/^(?:rx|rayos x|radiografias?|placa|usg|ultrasonidos?|ecografias?|tomografias?|tac|tc|resonancia|rmn?|electrocardiograma|ecg|ekg|electroencefalograma|eeg|ecocardiograma|doppler|mastografia|mamografia|densitometria|espirometria|endoscopia|colonoscopia|holter)\b/;
    const pedidos=new Map();
    let pendiente=false, lista=false;
    for (const linea of String(plan||"").split(/\n|[.;](?=\s|$)/)) {
      const frase=linea.trim();
      const viñeta=lista && /^[-•]\s*/.test(frase);
      const entrada=viñeta ? frase.replace(/^[-•]\s*/,"") : frase.replace(/^plan(?: de estudios(?: y seguimiento)?)?\s*:\s*/i,"");
      const orden=/^(?:(?:se\s+)?(?:solicita(?:n|r|r[aá]n?)?|ordenan?|indican?)|estudios solicitados|solicitud de)(?:\s*:\s*|\s+)/i;
      lista=/^estudios solicitados\s*:\s*$/i.test(entrada) || viñeta;
      if (!viñeta && !orden.test(entrada)) continue;
      if (/\b(si|no|salvo|considerar|valorar|posible|condicionad[oa]s?|pendientes?|segun|en caso de|de persistir|o|solo en|dependiendo|de ser necesario|en funcion de)\b/.test(plain(entrada))) {pendiente=true;continue;}
      const texto=entrada.replace(orden,"").replace(/^(?:estudios? de )?(?:laboratorio|gabinete|imagen)\s*:\s*/i,"");
      let nivel=0, inicio=0;
      for(const m of texto.matchAll(/\(|\)|,|\s+(?:y|e)\s+|$/gi)){
        if(m[0]==="("){nivel++;continue;}
        if(m[0]===")"){nivel--;continue;}
        if(nivel)continue;
        if(m[0] && /^(?:axial|lateral|oblicua|ap|pa|sin contraste|con contraste|t4 libre|ttp)\b/.test(plain(texto.slice(m.index+m[0].length).trim())))continue;
        const item=texto.slice(inicio,m.index).trim().replace(/^(?:un[ao]?|el|la|los|las)\s+/i,"");
        inicio=m.index+m[0].length;
        const k=plain(item);
        if(!item)continue;
        const tipo=catalogo.has(k)||lab.test(k)?"nota__labs":imagen.test(k)?"nota__otros_estudios":"";
        if(!tipo){pendiente=true;continue;}
        pedidos.set(k,{estudio:item,plantilla_slug:tipo});
      }
      if(nivel)pendiente=true;
    }
    return {pedidos:[...pedidos.values()],pendiente};
  }

  return { conVerbo, ensureCatalogs, presentacionesConciliacion, detectAllergyConflict, openMedBuilderModal, openStudiesPickerModal, estudiosDelPlan };
})();

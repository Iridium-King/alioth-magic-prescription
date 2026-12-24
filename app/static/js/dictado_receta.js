// Dictado médico por voz en tiempo real (Web Speech API es-MX + parser local + enriquecimiento IA opcional)
// Sin comandos de voz para botones: todo lo dictado se trata exclusivamente como contenido clínico.
window.DictadoReceta = (() => {
  const MAX_UNDO = 16;
  const MAX_TRANSCRIPT = 4000;

  // Catálogo local de fármacos y marcas frecuentes en México (formato del Asistente de Medicamentos:
  // NOMBRE CONCENTRACIÓN FORMA en MAYÚSCULAS; dosis con TOMAR/APLICAR sin repetir la duración).
  const CATALOGO_MEDS = [
    { re: /\b(?:aspirina|[aá]cido\s+acetilsalic[ií]lico|asa\s+protect|cafiaspirina)\b/i, nombre: "ÁCIDO ACETILSALICÍLICO 500 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 3 DÍAS" },
    { re: /\b(?:paracetamol|p?acetamol|acetaminof[eé]n|tempra|tylenol)\b/i, nombre: "PARACETAMOL 500 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 3 A 5 DÍAS" },
    { re: /\b(?:ibuprofeno|advil|motrin|actron)\b/i, nombre: "IBUPROFENO 400 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 3 A 5 DÍAS" },
    { re: /\b(?:tramadol)\b/i, nombre: "TRAMADOL 50 MG CÁPSULAS", dosis: "1 cápsula", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 3 DÍAS" },
    { re: /\b(?:subsalicilato\s+de\s+bismuto|pepto[\s\-]?bismol)\b/i, nombre: "SUBSALICILATO DE BISMUTO 262 MG TABLETAS", dosis: "2 tabletas", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 3 DÍAS" },
    { re: /\b(?:montelukast|singulair)\b/i, nombre: "MONTELUKAST 10 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 30 DÍAS" },
    { re: /\b(?:naproxeno|flanax|aleve)\b/i, nombre: "NAPROXENO 500 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 12 HORAS", dur: "POR 5 DÍAS" },
    { re: /\b(?:ketorolaco|dolac)\b/i, nombre: "KETOROLACO 10 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 3 DÍAS" },
    { re: /\b(?:diclofenaco|voltaren|cataflam)\b/i, nombre: "DICLOFENACO 100 MG GRAGEAS", dosis: "1 gragea", via: "ORAL", frec: "CADA 12 HORAS", dur: "POR 5 DÍAS" },
    { re: /\b(?:metamizol|dipirona|neomelubrina|neo-melubrina)\b/i, nombre: "METAMIZOL SÓDICO 500 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 3 DÍAS" },
    { re: /\b(?:celecoxib|celebrex)\b/i, nombre: "CELECOXIB 200 MG CÁPSULAS", dosis: "1 cápsula", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 5 DÍAS" },
    { re: /\b(?:meloxicam|mobic)\b/i, nombre: "MELOXICAM 15 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:amoxicilina(?:\s+con\s+[aá]cido\s+clavul[aá]nico|\s*\/\s*clavul[aá]nico)?|amoxiclav|augmentin|clavulin)\b/i, nombre: "AMOXICILINA / ÁCIDO CLAVULÁNICO 875/125 MG TABLETAS", soloBase: "AMOXICILINA 500 MG CÁPSULAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 12 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:azitromicina|zithromax)\b/i, nombre: "AZITROMICINA 500 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 3 DÍAS" },
    { re: /\b(?:claritromicina|klaricid)\b/i, nombre: "CLARITROMICINA 500 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 12 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:cefalexina|keflex)\b/i, nombre: "CEFALEXINA 500 MG CÁPSULAS", dosis: "1 cápsula", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:cefuroxima|zinnat)\b/i, nombre: "CEFUROXIMA 500 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 12 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:ceftriaxona|rocephin)\b/i, nombre: "CEFTRIAXONA 1 G SOLUCIÓN INYECTABLE", dosis: "1 ampolleta (1 g)", via: "INTRAMUSCULAR", frec: "CADA 24 HORAS", dur: "POR 3 DÍAS" },
    { re: /\b(?:ciprofloxacino|ciproxina)\b/i, nombre: "CIPROFLOXACINO 500 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 12 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:levofloxacino|tavanic|elequine)\b/i, nombre: "LEVOFLOXACINO 500 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:nitrofuranto[ií]na|macrodantina)\b/i, nombre: "NITROFURANTOÍNA 100 MG CÁPSULAS", dosis: "1 cápsula", via: "ORAL", frec: "CADA 6 HORAS", dur: "POR 5 DÍAS" },
    { re: /\b(?:trimetoprima(?:\s+con\s+sulfametoxazol)?|bactrim)\b/i, nombre: "TRIMETOPRIMA / SULFAMETOXAZOL 160/800 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 12 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:metronidazol|flagyl)\b/i, nombre: "METRONIDAZOL 500 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:clindamicina|dalacin)\b/i, nombre: "CLINDAMICINA 300 MG CÁPSULAS", dosis: "1 cápsula", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:doxiciclina|vibramicina)\b/i, nombre: "DOXICICLINA 100 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 12 HORAS", dur: "POR 10 DÍAS" },
    { re: /\b(?:fluconazol|diflucan)\b/i, nombre: "FLUCONAZOL 150 MG CÁPSULAS", dosis: "1 cápsula", via: "ORAL", frec: "DOSIS ÚNICA", dur: "DOSIS ÚNICA" },
    { re: /\b(?:aciclovir|zovirax)\b/i, nombre: "ACICLOVIR 400 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:omeprazol|losec)\b/i, nombre: "OMEPRAZOL 20 MG CÁPSULAS", dosis: "1 cápsula", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 14 DÍAS" },
    { re: /\b(?:pantoprazol|pantozol)\b/i, nombre: "PANTOPRAZOL 40 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 14 DÍAS" },
    { re: /\b(?:esomeprazol|nexium)\b/i, nombre: "ESOMEPRAZOL 40 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 14 DÍAS" },
    { re: /\b(?:butilhioscina|hioscina|buscapina)\b/i, nombre: "BUTILHIOSCINA 10 MG GRAGEAS", dosis: "1 gragea", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 3 DÍAS" },
    { re: /\b(?:ondansetr[oó]n|zofran)\b/i, nombre: "ONDANSETRÓN 4 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 8 HORAS", dur: "EN CASO DE NÁUSEA" },
    { re: /\b(?:metoclopramida|carnotprim|plasil)\b/i, nombre: "METOCLOPRAMIDA 10 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 3 DÍAS" },
    { re: /\b(?:loperamida|imodium)\b/i, nombre: "LOPERAMIDA 2 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "DESPUÉS DE CADA EVACUACIÓN LÍQUIDA", dur: "MÁXIMO 2 DÍAS" },
    { re: /\b(?:loratadina|clarityne)\b/i, nombre: "LORATADINA 10 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:cetirizina|zyrtec)\b/i, nombre: "CETIRIZINA 10 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:desloratadina|azomyr)\b/i, nombre: "DESLORATADINA 5 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:fexofenadina|allegra)\b/i, nombre: "FEXOFENADINA 120 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 7 DÍAS" },
    { re: /\b(?:ambroxol|mucosolvan)\b/i, nombre: "AMBROXOL 30 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 5 DÍAS" },
    { re: /\b(?:benzonatato|tessalon)\b/i, nombre: "BENZONATATO 100 MG PERLAS", dosis: "1 perla", via: "ORAL", frec: "CADA 8 HORAS", dur: "POR 5 DÍAS" },
    { re: /\b(?:dextrometorfano)\b/i, nombre: "DEXTROMETORFANO 15 MG JARABE", dosis: "10 mL", via: "ORAL", frec: "CADA 6 HORAS", dur: "POR 5 DÍAS" },
    { re: /\b(?:salbutamol|ventolin)\b/i, nombre: "SALBUTAMOL 100 MCG AEROSOL INHALADOR", dosis: "2 disparos", via: "INHALATORIA", frec: "CADA 6 HORAS", dur: "POR 5 DÍAS" },
    { re: /\b(?:budesonida)\b/i, nombre: "BUDESONIDA 200 MCG AEROSOL INHALADOR", dosis: "1 disparo", via: "INHALATORIA", frec: "CADA 12 HORAS", dur: "POR 14 DÍAS" },
    { re: /\b(?:prednisona|meticorten)\b/i, nombre: "PREDNISONA 20 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "POR 5 DÍAS" },
    { re: /\b(?:dexametasona|decadron)\b/i, nombre: "DEXAMETASONA 4 MG SOLUCIÓN INYECTABLE", dosis: "1 ampolleta (4 mg)", via: "INTRAMUSCULAR", frec: "DOSIS ÚNICA", dur: "DOSIS ÚNICA" },
    { re: /\b(?:losart[aá]n|cozaar)\b/i, nombre: "LOSARTÁN 50 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "USO CONTINUO" },
    { re: /\b(?:telmisart[aá]n|micardis)\b/i, nombre: "TELMISARTÁN 40 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "USO CONTINUO" },
    { re: /\b(?:amlodipino|norvasc)\b/i, nombre: "AMLODIPINO 5 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "USO CONTINUO" },
    { re: /\b(?:enalapril)\b/i, nombre: "ENALAPRIL 10 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 12 HORAS", dur: "USO CONTINUO" },
    { re: /\b(?:metformina|glucophage)\b/i, nombre: "METFORMINA 850 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 12 HORAS", dur: "USO CONTINUO" },
    { re: /\b(?:atorvastatina|lipitor)\b/i, nombre: "ATORVASTATINA 20 MG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS", dur: "USO CONTINUO" },
    { re: /\b(?:levotiroxina|eutirox)\b/i, nombre: "LEVOTIROXINA 50 MCG TABLETAS", dosis: "1 tableta", via: "ORAL", frec: "CADA 24 HORAS EN AYUNO", dur: "USO CONTINUO" },
    { re: /\b(?:suero\s+oral|vida\s+suero\s+oral|electrolit|pedialyte)\b/i, nombre: "VIDA SUERO ORAL SOBRES", dosis: "1 sobre en 1 L de agua", via: "ORAL", frec: "A LIBRE DEMANDA", dur: "POR 3 DÍAS" },
  ];

  // Tonos cortos con Web Audio API (sin archivos externos)
  let audioCtx = null;
  function beep(tipo) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      if (tipo === "start") {
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
      } else {
        osc.frequency.setValueAtTime(659.25, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.09);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    } catch {}
  }

  let abierto = false;
  let escuchando = false;
  let ocupadoIA = false;
  let pendienteIA = false;
  let iaAuto = true;
  let ultimoConteoComandoCuidados = 0;

  const COMANDO_CUIDADOS_RE = /\b(?:agreg(?:a|ar|ue)|gener(?:a|ar|e)|pon(?:er|le|me)?|a[ñn]ad(?:e|ir|a)|incluy(?:e|a)|incluir|complet(?:a|ar|e))\s+(?:las\s+|los\s+|sus\s+|unas?\s+)?(?:indicaciones?|recomendaciones?|cuidados|signos?\s+de\s+alarma|datos?\s+de\s+alarma|alarmas?)\b/gi;

  function contarComandosCuidados(txt) {
    return (String(txt || "").match(COMANDO_CUIDADOS_RE) || []).length;
  }

  function faltanCuidados() {
    const snap = ctrlRef?.snapshotVoz?.();
    if (!snap) return false;
    if (ctrlRef?.esJustificante?.()) {
      return !(snap.recomendacionesResumen || "").trim();
    }
    const hasInd = (snap.cuidados?.indicaciones || []).some((v) => String(v || "").trim());
    const hasAla = (snap.cuidados?.alarmas || []).some((v) => String(v || "").trim());
    return !hasInd || !hasAla;
  }

  function tieneContextoClinico() {
    const snap = ctrlRef?.snapshotVoz?.();
    if (!snap) return false;
    return Boolean(
      (snap.diagnostico_principal || "").trim() ||
      (snap.medicamentos || []).length > 0 ||
      textoActual().length >= 12
    );
  }
  let recognition = null;
  let textoConfirmado = "";
  let textoProvisional = "";
  let ultimoTextoIA = "";
  let ultimoTextoLocal = "";
  let debounceTimer = null;
  let restartTimer = null;
  let undoStack = [];
  let ctrlRef = null;
  let barEl = null;
  let permisoDenegado = false;
  let permStatusRef = null;
  let ultimaHuellaCotejo = "";
  let alertasCotejo = [];

  function mostrarAlertasInteraccion(avisos = [], notificar = false) {
    alertasCotejo = Array.isArray(avisos) ? [...new Set(avisos.filter(Boolean))] : [];
    const box = barEl?.querySelector("#rxVoiceInteracciones");
    if (!box) return;
    if (!alertasCotejo.length) {
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    box.hidden = false;
    box.innerHTML =
      `<strong>${uiIcon("alert")} Alerta de seguridad (${alertasCotejo.length})</strong>` +
      `<ul>${alertasCotejo.map((a) => `<li>${escHtml(a)}</li>`).join("")}</ul>`;
    if (notificar) {
      toast(`Alerta de interacción / seguridad: ${alertasCotejo[0]}`, "err");
    }
  }

  async function revisarInteraccionesVoz(forzar = false) {
    const snap = ctrlRef?.snapshotVoz?.();
    if (!snap || ctrlRef?.esJustificante?.()) {
      mostrarAlertasInteraccion([]);
      return;
    }
    const meds = (snap.medicamentos || []).map((m) => String(m?.medicamento || "").trim()).filter(Boolean);
    const alergias = String(snap.paciente?.alergias || "").trim();
    const huella = JSON.stringify([meds, alergias]);
    if (!forzar && huella === ultimaHuellaCotejo) return;
    ultimaHuellaCotejo = huella;
    if (!meds.length) {
      mostrarAlertasInteraccion([]);
      return;
    }
    try {
      const res = await API.post("/api/ai/calculos/1/cotejo", { medicamentos: meds, alergias });
      const prevLen = alertasCotejo.length;
      const nuevos = res?.avisos || [];
      mostrarAlertasInteraccion(nuevos, nuevos.length > prevLen);
    } catch {}
  }

  function actualizarAvisoPermiso() {
    const alertEl = barEl?.querySelector("#rxVoicePermAlert");
    if (alertEl) alertEl.hidden = !permisoDenegado;
  }

  async function verificarPermisoMic() {
    try {
      if (!navigator.permissions?.query) return null;
      const st = await navigator.permissions.query({ name: "microphone" });
      if (!permStatusRef) {
        permStatusRef = st;
        st.onchange = () => {
          permisoDenegado = st.state === "denied";
          actualizarAvisoPermiso();
          if (st.state === "granted") {
            setStatus("Permiso de micrófono restablecido. Listo para dictar.", "ok");
          }
        };
      }
      permisoDenegado = st.state === "denied";
      actualizarAvisoPermiso();
      return st.state;
    } catch {
      return null;
    }
  }

  async function copiarTexto(txt, btn) {
    try {
      await navigator.clipboard.writeText(txt);
      if (btn) {
        const prev = btn.textContent;
        btn.textContent = "Copiado ✓";
        setTimeout(() => { btn.textContent = prev; }, 1800);
      }
      toast("Enlace copiado. Pégalo en la barra de direcciones del navegador.");
    } catch {
      toast("No se pudo copiar automáticamente. Selecciona y copia el enlace manualmente.", "warn");
    }
  }

  function abrirAyudaMicrofono() {
    const origin = encodeURIComponent(window.location.origin);
    const esEdge = /\bEdg\//i.test(navigator.userAgent);
    const edgeUrl = `edge://settings/content/siteDetails?site=${origin}`;
    const chromeUrl = `chrome://settings/content/siteDetails?site=${origin}`;
    const urlPrincipal = esEdge ? edgeUrl : chromeUrl;
    const navNombre = esEdge ? "Microsoft Edge" : "Google Chrome";
    const urlSec = esEdge ? chromeUrl : edgeUrl;
    const navSec = esEdge ? "Google Chrome" : "Microsoft Edge";

    const bd = openModal(
      "Restablecer permiso del micrófono",
      `<div class="rx-mic-steps">
        <p style="margin:0;">El navegador bloqueó el acceso al micrófono para <strong>${escHtml(window.location.origin)}</strong>. Como seguridad, el navegador no permite que una página web se desbloquee sola, pero puedes restablecerlo en segundos:</p>
        <div>
          <strong>Opción rápida (${navNombre}):</strong>
          <ol>
            <li>Copia este enlace de permisos del sitio:</li>
          </ol>
          <div class="rx-mic-link-box" style="margin-top:6px;">
            <code title="${escHtml(urlPrincipal)}">${escHtml(urlPrincipal)}</code>
            <button type="button" class="btn btn-xs btn-primary" id="micCopyMain">Copiar enlace</button>
          </div>
          <ol start="2" style="margin-top:6px;">
            <li>Abre una pestaña nueva en ${navNombre}, pega el enlace y presiona <strong>Enter</strong>.</li>
            <li>En <strong>Micrófono</strong>, cambia de <em>Bloquear</em> a <strong>Permitir</strong> (o <em>Preguntar</em>).</li>
            <li>Regresa aquí y pulsa <strong>«Reintentar micrófono»</strong>.</li>
          </ol>
        </div>
        <details style="font-size:12.5px;color:var(--text-2);">
          <summary style="cursor:pointer;font-weight:600;">¿Usas ${navSec} o Windows bloquea el micro?</summary>
          <div class="rx-mic-link-box" style="margin-top:6px;">
            <code title="${escHtml(urlSec)}">${escHtml(urlSec)}</code>
            <button type="button" class="btn btn-xs" id="micCopySec">Copiar</button>
          </div>
          <p style="margin:8px 0 0;">También revisa en Windows: <strong>Configuración → Privacidad y seguridad → Micrófono</strong> y verifica que el acceso para aplicaciones de escritorio esté activado.</p>
        </details>
      </div>`,
      `<button type="button" class="btn" onclick="closeModal()">Cerrar</button>
       <button type="button" class="btn btn-primary" id="micRetryBtn">${uiIcon("refresh")} Reintentar micrófono</button>`
    );

    bd.querySelector("#micCopyMain").onclick = (e) => copiarTexto(urlPrincipal, e.currentTarget);
    bd.querySelector("#micCopySec").onclick = (e) => copiarTexto(urlSec, e.currentTarget);
    bd.querySelector("#micRetryBtn").onclick = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("El navegador no expone acceso al micrófono en esta ventana.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        permisoDenegado = false;
        actualizarAvisoPermiso();
        closeModal();
        toast("Micrófono habilitado correctamente.");
        setStatus("Permiso restablecido. Listo para dictar.", "ok");
        iniciarEscucha();
      } catch (err) {
        const estado = await verificarPermisoMic();
        if (estado === "denied" || err?.name === "NotAllowedError") {
          toast("El micrófono sigue bloqueado. Cámbialo a «Permitir» en la configuración del navegador y vuelve a intentar.", "warn");
        } else {
          toast(err?.message || "No se pudo acceder al micrófono.", "warn");
        }
      }
    };
  }

  const norm = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

  function unirSegmentos(prev, next) {
    const a = String(prev || "").trim();
    const b = String(next || "").trim();
    if (!a) return b;
    if (!b) return a;
    const al = norm(a);
    const bl = norm(b);
    if (al.endsWith(bl)) return a;
    if (bl.startsWith(al)) return b;
    return `${a} ${b}`.trim();
  }

  function textoActual() {
    const ta = barEl?.querySelector("#rxVoiceTranscript");
    return (ta ? ta.value : `${textoConfirmado} ${textoProvisional}`).trim();
  }

  function actualizarTextarea(valor) {
    const ta = barEl?.querySelector("#rxVoiceTranscript");
    if (!ta) return;
    if (document.activeElement !== ta) {
      ta.value = valor.slice(0, MAX_TRANSCRIPT);
      ta.scrollTop = ta.scrollHeight;
    }
  }

  function setStatus(msg, tono = "") {
    const el = barEl?.querySelector("#rxVoiceStatus");
    if (!el) return;
    el.textContent = msg;
    el.title = msg;
    el.dataset.tone = tono;
  }

  function normalizarUnidades(txt) {
    return txt
      .replace(/\bmiligramos?\b/gi, "mg")
      .replace(/\bmicrogramos?\b/gi, "mcg")
      .replace(/\bgramos?\b/gi, "g")
      .replace(/\bmililitros?\b/gi, "mL")
      .replace(/\bunidades?\b/gi, "UI")
      .replace(/\bcada\s+ocho\s+horas?\b/gi, "cada 8 horas")
      .replace(/\bcada\s+doce\s+horas?\b/gi, "cada 12 horas")
      .replace(/\bcada\s+seis\s+horas?\b/gi, "cada 6 horas")
      .replace(/\bcada\s+veinticuatro\s+horas?\b/gi, "cada 24 horas")
      .replace(/\buna\s+vez\s+al\s+d[ií]a\b/gi, "cada 24 horas")
      .replace(/\bdos\s+veces\s+al\s+d[ií]a\b/gi, "cada 12 horas")
      .replace(/\btres\s+veces\s+al\s+d[ií]a\b/gi, "cada 8 horas");
  }

  function capitalizar(s) {
    const t = String(s || "").trim();
    return t ? t[0].toUpperCase() + t.slice(1) : "";
  }

  function recortarHastaMarcador(texto) {
    return texto
      .split(/\s*(?:,|;|\.|(?:\b(?:edad|tiene|sexo|masculino|femenino|hombre|mujer|peso|pesa|alergias?|niega\s+alergias|sin\s+alergias|diagn[oó]stico|dx|impresi[oó]n\s+diagn[oó]stica|indicaciones?|recomendaciones?|signos\s+de\s+alarma|datos\s+de\s+alarma|alarma\s+si|recetar|indicar|prescribir|iniciar|dar|agregar|tratamiento)\b))/i)[0]
      .trim();
  }

  function esMencionDeAlergia(texto, index) {
    const previo = texto.slice(Math.max(0, index - 38), index);
    return /(?:alergi(?:a|as|co|ca)\s+a|al[eé]rgic[oa]\s+a|intolerante\s+a|reacci[oó]n\s+a|sensible\s+a)\s+(?:la\s+|el\s+|los\s+|las\s+|al\s+)?$/i.test(previo);
  }

  const ES_BASURA_COMANDO_RE = /^(?:(?:y|o|e|de|la|el|los|las)\s+)*(?:agreg\w*|gener\w*|pon\w*|a[ñn]ad\w*|incluy\w*|incluir|complet\w*|ind\w*|rec\w*|sig\w*|dat\w*|alar\w*)(?:\s+(?:y|o|e|de|las?|los?|ind\w*|rec\w*|sig\w*|dat\w*|alar\w*)){0,3}$/i;

  function extraerListaFrases(texto, regexInicio) {
    const limpio = String(texto || "").replace(COMANDO_CUIDADOS_RE, " ");
    const m = limpio.match(regexInicio);
    if (!m) return [];
    const resto = limpio.slice(m.index + m[0].length);
    const bloque = resto.split(/\b(?:indicaciones?|recomendaciones?|signos?\s+de\s+alarma|datos?\s+de\s+alarma|alarma\s+si|recetar|tratamiento|medicamentos?|diagn[oó]stico|dx)\s*[:.,]?/i)[0];
    return bloque
      .split(/[;\n•]+|,\s*(?:y\s+)?|\s+e\s+|\.\s+/i)
      .map((s) => s.replace(/^[:\-–\s]+|[:\-–.\s]+$/g, "").trim())
      .filter((s) => s.length >= 6 && !ES_BASURA_COMANDO_RE.test(s))
      .slice(0, 6)
      .map(capitalizar);
  }

  function parsearLocal(raw) {
    const texto = normalizarUnidades(String(raw || "").trim());
    const out = {
      nombre: "",
      edad: "",
      sexo: "",
      peso: "",
      alergias: "",
      diagnostico_principal: "",
      medicamentos: [],
      indicaciones: [],
      recomendaciones: [],
      alarmas: [],
    };
    if (!texto) return out;

    // Nombre del paciente (solo para llenar el campo local; se anonimiza antes de IA)
    // Acepta puntuación de dictado ("Paciente. Nombre Apellido" / "Paciente, ...")
    // y prefiere la última mención válida por si el médico se corrige al hablar.
    const esInicioInvalido = /^(?:no|eh|em|ah|mm|sí|si|masculin[oa]|femenin[oa]|hombre|mujer|var[oó]n|niega|sin|con|alergias?|edad|tiene|de|peso|pesa|diagn[oó]stico|dx)$/i;
    const candidatosNombre = [];
    for (const m of texto.matchAll(/\b(?:nombre\s+del\s+paciente|paciente(?:\s+es)?|se\s+llama)\s*[:\-.,]?\s*([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ\s]{2,60})/gi)) {
      const cand = recortarHastaMarcador(m[1])
        .replace(/\b(?:de|con)\s*$/i, "")
        .replace(/^[,:\-–.\s]+|[,:\-–.\s]+$/g, "")
        .trim();
      const palabras = cand.split(/\s+/).filter(Boolean);
      if (palabras.length >= 1 && palabras.length <= 5 && cand.length >= 3 && !esInicioInvalido.test(palabras[0])) {
        candidatosNombre.push({
          nombre: cand.toLowerCase().replace(/(^|\s)\p{L}/gu, (ch) => ch.toUpperCase()),
          palabras: palabras.length,
        });
      }
    }
    if (candidatosNombre.length) {
      const conVarias = candidatosNombre.filter((c) => c.palabras >= 2);
      out.nombre = (conVarias.at(-1) || candidatosNombre.at(-1)).nombre;
    }

    // Sexo
    if (/\b(?:femenin[oa]|mujer|paciente\s+de\s+sexo\s+femenino)\b/i.test(texto)) out.sexo = "Femenino";
    else if (/\b(?:masculin[oa]|hombre|var[oó]n|paciente\s+de\s+sexo\s+masculino)\b/i.test(texto)) out.sexo = "Masculino";

    // Edad
    const mEdad = texto.match(/\b(?:edad\s*[:\-]?\s*|tiene\s+|de\s+)?(\d{1,3})\s*(a[ñn]os?|mes(?:es)?|d[ií]as?)\b/i);
    if (mEdad) {
      const n = Number(mEdad[1]);
      if (n >= 0 && n <= 130) {
        const uRaw = mEdad[2].toLowerCase();
        const u = uRaw.startsWith("mes")
          ? n === 1 ? "mes" : "meses"
          : uRaw.startsWith("d")
            ? n === 1 ? "día" : "días"
            : n === 1 ? "año" : "años";
        out.edad = `${n} ${u}`;
      }
    }

    // Peso
    const mPeso = texto.match(/\b(?:peso|pesa|de\s+peso)\s*[:\-]?\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:kilos?|kilogramos?|kg)?\b/i)
      || texto.match(/\b(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:kilos?|kilogramos?|kg)\b/i);
    if (mPeso) {
      const p = Number(mPeso[1].replace(",", "."));
      if (p > 0.5 && p <= 500) out.peso = String(Number(p.toFixed(2)));
    }

    // Alergias
    if (/\b(?:alergias?\s+negad[ao]s?|niega\s+alergias?|sin\s+alergias?|no\s+refiere\s+alergias?|ninguna\s+alergia)\b/i.test(texto)) {
      out.alergias = "Negadas";
    } else {
      const mAlerg = texto.match(/\b(?:alergi(?:a|as)\s+a|al[eé]rgic[oa]\s+a)\s*[:\-.,]?\s*([^.;\n]{2,120})/i);
      if (mAlerg) {
        const limpio = mAlerg[1]
          .split(/\s*(?:,?\s*\b(?:diagn[oó]stico|dx|peso|edad|tratamiento|indicaciones?|recomendaciones?|signos\s+de\s+alarma|recetar|indicar|iniciar)\b)/i)[0]
          .replace(/^[,:\-–.\s]+|[,:\-–.\s]+$/g, "")
          .trim();
        if (limpio) out.alergias = capitalizar(limpio);
      }
    }

    // Diagnóstico principal
    const mDx = texto.match(/\b(?:diagn[oó]stico(?:\s+principal)?|impresi[oó]n\s+diagn[oó]stica|dx)\s*[:\-.,]?\s*([^.;\n]{3,160})/i);
    if (mDx) {
      let dx = mDx[1]
        .split(/\s*(?:,?\s*\b(?:tratamiento|medicamentos?|meds|recetar|indicar|prescribir|iniciar|dar|agregar|indicaciones?|recomendaciones?|signos\s+de\s+alarma|datos\s+de\s+alarma|alarma\s+si)\b)/i)[0]
        .replace(/^[,:\-–.\s]+|[,:\-–.\s]+$/g, "")
        .replace(/^(?:de|del|es|por|como|con|una?|el|la)\s+/i, "")
        .trim();
      for (const entry of CATALOGO_MEDS) {
        const hit = dx.match(entry.re);
        if (hit && hit.index > 0) {
          dx = dx.slice(0, hit.index).replace(/[,:\-–.\s]+$/, "").trim();
        }
      }
      if (dx.length >= 3) out.diagnostico_principal = capitalizar(dx);
    }

    // Comandos de voz para quitar medicamentos ("quitar ibuprofeno", "eliminar paracetamol", "suspender ...", etc.)
    const quitarSet = new Set();
    const QUITAR_RE = /\b(?:quit(?:a|ar|e)|elimin(?:a|ar|e)|borr(?:a|ar|e)|retir(?:a|ar|e)|suspend(?:e|er|a)|sac(?:a|ar))\s+(?:el\s+|la\s+|los\s+|las\s+|al\s+|medicamento\s+)?([a-záéíóúñ][a-záéíóúñ\s]{2,40})/gi;
    for (const qm of texto.matchAll(QUITAR_RE)) {
      const frag = qm[1].split(/[.,;:\n]/)[0].trim();
      if (!frag) continue;
      let encontroCat = false;
      for (const entry of CATALOGO_MEDS) {
        const hit = entry.re.exec(frag);
        if (hit) {
          quitarSet.add(norm(hit[0]));
          encontroCat = true;
        }
      }
      if (!encontroCat && frag.split(/\s+/).length <= 3) {
        quitarSet.add(norm(frag));
      }
    }
    const quitarLista = [...quitarSet];
    out.quitar_medicamentos = quitarLista;

    const estaEnComandoQuitar = (txt, idx) => {
      const prev = txt.slice(Math.max(0, idx - 36), idx);
      return /\b(?:quit(?:a|ar|e)|elimin(?:a|ar|e)|borr(?:a|ar|e)|retir(?:a|ar|e)|suspend(?:e|er|a)|sac(?:a|ar))\s+(?:el\s+|la\s+|los\s+|las\s+|al\s+|medicamento\s+)?$/i.test(prev);
    };

    const formatearPautaLocal = (dosisBase, via, frec) => {
      const v = String(via || "ORAL").toUpperCase();
      const d = String(dosisBase || "").toUpperCase();
      const dosisVerbo = window.RecetarioHelper?.conVerbo
        ? RecetarioHelper.conVerbo(d, v)
        : ((v.startsWith("ORAL") ? "TOMAR " : "APLICAR ") + d).trim();
      return {
        dosis: dosisVerbo,
        via: v,
        posologia: [dosisVerbo, `VÍA ${v}`, String(frec || "").toUpperCase()].filter(Boolean).join(" "),
      };
    };

    // Medicamentos contra catálogo local (ignorando alergias y comandos de quitar)
    const vistos = new Set();
    for (const entry of CATALOGO_MEDS) {
      const match = entry.re.exec(texto);
      if (!match) continue;
      if (esMencionDeAlergia(texto, match.index)) continue;
      if (estaEnComandoQuitar(texto, match.index)) continue;
      const nombreBase = entry.soloBase && !/clavul|augmentin|amoxiclav/i.test(match[0]) ? entry.soloBase : entry.nombre;
      const key = norm(nombreBase);
      if (quitarLista.some((q) => key.includes(q) || q.includes(norm(match[0])))) continue;
      if (vistos.has(key)) continue;
      vistos.add(key);

      const ventana = texto.slice(match.index, match.index + 120);
      const mConc = ventana.match(/\b(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:mg|mcg|g|mL|UI))\b/i);
      const mFrec = ventana.match(/\b(cada\s+\d+\s*(?:horas?|hrs?|d[ií]as?)|dosis\s+[uú]nica|en\s+ayuno|a\s+libre\s+demanda)\b/i);
      const mDur = ventana.match(/\b((?:por|durante)\s+\d+\s*(?:a\s+\d+\s*)?(?:d[ií]as?|semanas?|mes(?:es)?))\b/i);
      let via = entry.via;
      if (/\b(?:v[ií]a\s+oral|\bVO\b|tomad[ao])\b/i.test(ventana)) via = "ORAL";
      else if (/\b(?:intramuscular|\bIM\b|inyectad[ao])\b/i.test(ventana)) via = "INTRAMUSCULAR";
      else if (/\b(?:intravenos[ao]|\bIV\b)\b/i.test(ventana)) via = "INTRAVENOSA";
      else if (/\b(?:sublingual|\bSL\b)\b/i.test(ventana)) via = "SUBLINGUAL";
      else if (/\b(?:inhalad[ao])\b/i.test(ventana)) via = "INHALATORIA";
      else if (/\b(?:t[oó]pic[ao])\b/i.test(ventana)) via = "TÓPICA";

      // Si el médico dictó una concentración explícita distinta, actualiza la del nombre.
      const nombre = mConc
        ? nombreBase.replace(/\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:MG|MCG|G|ML|UI)\b/i, mConc[1].replace(/\s+/g, " ").toUpperCase())
        : nombreBase;
      const frecuencia = mFrec ? mFrec[1].toUpperCase() : entry.frec;
      const duracion = mDur ? mDur[1].toUpperCase() : entry.dur;
      const p = formatearPautaLocal(entry.dosis, via, frecuencia);
      out.medicamentos.push({
        medicamento: nombre,
        dosis: p.dosis,
        via: p.via,
        frecuencia,
        duracion,
        cantidad: "",
        indicacion: "",
        posologia: p.posologia,
      });
      if (out.medicamentos.length >= 10) break;
    }

    // Extractor genérico tras "meds / medicamentos / recetar / prescribir / tratamiento"
    // para capturar fármacos que no estén en el catálogo local cuando incluyan dosis.
    const rxGenerico = /\b(?:medicamentos?|meds|recetar|prescribir|indicar|tratamiento)\s*[:\-.,]?\s*([a-záéíóúñ][a-záéíóúñ\s]{2,38}?)\s*(?:,|\s+de|\s+)?\s*(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:mg|mcg|g|mL|UI|tabletas?|c[aá]psulas?|comprimidos?|disparos?|gotas?|sobres?))\b/gi;
    for (const gm of texto.matchAll(rxGenerico)) {
      if (out.medicamentos.length >= 10) break;
      if (esMencionDeAlergia(texto, gm.index)) continue;
      if (estaEnComandoQuitar(texto, gm.index)) continue;
      const nombreCrudo = gm[1].replace(/^(?:de|con|el|la|un|una|dar|iniciar)\s+/i, "").replace(/[,:\-–.\s]+$/g, "").trim();
      if (nombreCrudo.length < 3) continue;
      if (/^(?:alergias?|paciente|edad|peso|sexo|diagn[oó]stico|dx|indicaciones?|recomendaciones?|quitar|eliminar|borrar|retirar|suspender)\b/i.test(nombreCrudo)) continue;
      const key = norm(nombreCrudo);
      if (quitarLista.some((q) => key.includes(q) || q.includes(key))) continue;
      if (vistos.has(key) || [...vistos].some((v) => v.includes(key) || key.includes(v))) continue;
      vistos.add(key);

      const ventana = texto.slice(gm.index, gm.index + 120);
      const mFrec = ventana.match(/\b(cada\s+\d+\s*(?:horas?|hrs?|d[ií]as?)|dosis\s+[uú]nica|en\s+ayuno|a\s+libre\s+demanda)\b/i);
      const mDur = ventana.match(/\b((?:por|durante)\s+\d+\s*(?:a\s+\d+\s*)?(?:d[ií]as?|semanas?|mes(?:es)?))\b/i);
      let via = "ORAL";
      if (/\b(?:intramuscular|\bIM\b|inyectad[ao])\b/i.test(ventana)) via = "INTRAMUSCULAR";
      else if (/\b(?:intravenos[ao]|\bIV\b)\b/i.test(ventana)) via = "INTRAVENOSA";
      else if (/\b(?:sublingual|\bSL\b)\b/i.test(ventana)) via = "SUBLINGUAL";
      else if (/\b(?:inhalad[ao])\b/i.test(ventana)) via = "INHALATORIA";
      else if (/\b(?:t[oó]pic[ao])\b/i.test(ventana)) via = "TÓPICA";

      const conc = gm[2].replace(/\s+/g, " ").toUpperCase();
      const esUnidad = /TABLETA|C[AÁ]PSULA|COMPRIMIDO|DISPARO|GOTA|SOBRE/i.test(conc);
      const nombreFmt = (esUnidad ? nombreCrudo : `${nombreCrudo} ${conc}`).toUpperCase();
      const frecuencia = mFrec ? mFrec[1].toUpperCase() : "";
      const duracion = mDur ? mDur[1].toUpperCase() : "";
      const p = formatearPautaLocal(esUnidad ? conc : (via === "ORAL" ? "1 TABLETA" : "1 APLICACIÓN"), via, frecuencia);
      out.medicamentos.push({
        medicamento: nombreFmt,
        dosis: p.dosis,
        via: p.via,
        frecuencia,
        duracion,
        cantidad: "",
        indicacion: "",
        posologia: p.posologia,
      });
    }

    // Indicaciones, recomendaciones y signos de alarma explícitos
    out.indicaciones = extraerListaFrases(texto, /\b(?:indicaciones?(?:\s+generales)?)\s*[:.,]?\s*/i);
    out.recomendaciones = extraerListaFrases(texto, /\b(?:recomendaciones?(?:\s+generales)?)\s*[:.,]?\s*/i);
    out.alarmas = extraerListaFrases(texto, /\b(?:signos\s+de\s+alarma|datos\s+de\s+alarma|alarma\s+si)\s*[:.,]?\s*/i);
    return out;
  }

  function anonimizar(raw, nombreDetectado) {
    let s = String(raw || "");
    const p = window.AppState?.pacienteActual || {};
    for (const n of [nombreDetectado, p.nombre]) {
      for (const parte of [n, ...String(n || "").split(/\s+/)].filter((x) => x && x.length >= 3 && !/^(del|los|las|san)$/i.test(x))) {
        const esc = parte.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
        s = s.replace(new RegExp(`(?<!\\p{L})${esc}(?!\\p{L})`, "giu"), "[PACIENTE]");
      }
    }
    return s;
  }

  function flash(selectorOrEl) {
    const el = typeof selectorOrEl === "string" ? document.querySelector(selectorOrEl) : selectorOrEl;
    if (!el) return;
    el.classList.remove("voice-highlight");
    void el.offsetWidth;
    el.classList.add("voice-highlight");
    setTimeout(() => el.classList.remove("voice-highlight"), 1700);
  }

  function guardarSnapshot() {
    if (!ctrlRef?.snapshotVoz) return;
    const snap = ctrlRef.snapshotVoz();
    const prev = undoStack.at(-1);
    const sig = JSON.stringify(snap);
    if (prev && JSON.stringify(prev) === sig) return;
    undoStack.push(snap);
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    actualizarBotones();
  }

  function deshacer() {
    if (!undoStack.length || !ctrlRef?.restaurarVoz) return;
    const snap = undoStack.pop();
    ctrlRef.restaurarVoz(snap);
    actualizarBotones();
    renderChecklist();
    setStatus("Se deshizo el último cambio por voz.");
  }

  function actualizarBotones() {
    if (!barEl) return;
    const btnToggle = barEl.querySelector("#rxVoiceToggle");
    const lbl = barEl.querySelector("#rxVoiceToggleLabel");
    if (btnToggle) {
      btnToggle.classList.toggle("voice-active", escuchando);
      btnToggle.setAttribute("aria-pressed", String(escuchando));
    }
    if (lbl) lbl.textContent = escuchando ? "Detener" : "Dictar";
    const ico = btnToggle?.querySelector(".ui-ico");
    if (ico) ico.outerHTML = uiIcon(escuchando ? "micOff" : "mic");
    const topBtn = document.getElementById("inBtnDictar");
    if (topBtn) {
      topBtn.classList.toggle("voice-active", escuchando);
      topBtn.setAttribute("aria-pressed", String(abierto));
    }
    const btnUndo = barEl.querySelector("#rxVoiceUndo");
    if (btnUndo) btnUndo.disabled = !undoStack.length;
  }

  function aplicarDatos(datos, esIA = false) {
    if (!ctrlRef?.aplicarVoz || !datos) return;
    const tocados = ctrlRef.aplicarVoz(datos, { esIA });
    if (tocados?.length) {
      tocados.forEach((sel) => flash(sel));
    }
    renderChecklist();
  }

  function procesarLocal(forzar = false, { esInterim = false } = {}) {
    const t = textoActual();
    if (!t || (!forzar && t === ultimoTextoLocal)) return;
    ultimoTextoLocal = t;
    const parsed = parsearLocal(t);
    if (esInterim) {
      parsed.indicaciones = [];
      parsed.recomendaciones = [];
      parsed.alarmas = [];
    }
    const tieneAlgo = Boolean(
      parsed.nombre || parsed.edad || parsed.sexo || parsed.peso || parsed.alergias ||
      parsed.diagnostico_principal || parsed.medicamentos.length ||
      (parsed.quitar_medicamentos || []).length ||
      parsed.indicaciones.length || parsed.recomendaciones.length || parsed.alarmas.length
    );
    if (tieneAlgo) {
      guardarSnapshot();
      aplicarDatos(parsed, false);
      revisarInteraccionesVoz(false);
    }
    renderChecklist();
    actualizarBotones();
  }

  async function procesarConIA(manual = false, { forzarCuidados = false } = {}) {
    const raw = textoActual();
    if (!raw) return;
    if (ocupadoIA) {
      if (forzarCuidados || manual) pendienteIA = true;
      return;
    }
    const debeForzar = forzarCuidados || (manual && faltanCuidados());
    if (!manual && !debeForzar && raw === ultimoTextoIA) return;
    if (debeForzar && !manual && raw === ultimoTextoIA && !faltanCuidados()) return;

    ocupadoIA = true;
    pendienteIA = false;
    actualizarBotones();
    setStatus(
      debeForzar ? "Generando indicaciones y signos de alarma con IA…" : "Estructurando dictado con IA…",
      "busy"
    );
    try {
      const local = parsearLocal(raw);
      const limpio = anonimizar(raw, local.nombre).slice(0, 6000);
      const formato = ctrlRef?.esJustificante?.() ? "resumen" : "receta";
      const p = window.AppState?.pacienteActual || {};
      const dx = ctrlRef?.leerDiagnosticos?.() || {};
      const prep = await API.post("/api/ai/preparar", {
        dictado: limpio,
        formato,
        sexo: p.sexo || "",
        edad_texto: p.edad_texto || "",
        peso: String(p.peso || ""),
        alergias: p.alergias || "",
        diagnostico_principal: dx.diagnostico_principal || "",
      });
      if (!prep.destinos?.length) {
        setStatus("Sin clave IA activa · captura local lista.", "warn");
        if (manual) toast("Configura una clave en «Configuración → IA» para activar el completado automático con IA. Los datos locales ya se capturaron.", "warn");
        return;
      }
      const res = await API.post("/api/ai/dictado-receta", {
        ...prep.datos,
        autorizados: prep.destinos,
      });
      ultimoTextoIA = raw;
      if (res?.datos) {
        if (local.quitar_medicamentos?.length) {
          res.datos.quitar_medicamentos = [
            ...new Set([...(res.datos.quitar_medicamentos || []), ...local.quitar_medicamentos]),
          ];
        }
        guardarSnapshot();
        aplicarDatos(res.datos, true);
        if (Array.isArray(res.alertas_interaccion) && res.alertas_interaccion.length) {
          mostrarAlertasInteraccion(res.alertas_interaccion, true);
        }
        revisarInteraccionesVoz(true);
        setStatus(`Completado con ${res.provider || "IA"} · revisa dosis, indicaciones y alarmas.`, "ok");
      }
    } catch (err) {
      const msg = err?.message || "Error al consultar IA.";
      setStatus(`${msg} (se mantiene captura local)`, "warn");
      if (manual) toast(`${msg} Si tienes otro proveedor activo, habilita «Permitir como respaldo de otro proveedor» en Configuración → IA.`, "warn");
    } finally {
      ocupadoIA = false;
      actualizarBotones();
      if (pendienteIA) {
        pendienteIA = false;
        procesarConIA(false, { forzarCuidados: true });
      }
    }
  }

  function programarProcesamiento(inmediato = false, { alDetener = false } = {}) {
    clearTimeout(debounceTimer);
    const raw = textoActual();
    const conteoCmd = contarComandosCuidados(raw);
    const nuevoComandoCuidados = conteoCmd > ultimoConteoComandoCuidados;
    if (nuevoComandoCuidados) ultimoConteoComandoCuidados = conteoCmd;

    if (inmediato || nuevoComandoCuidados) {
      procesarLocal(true);
      if (iaAuto && tieneContextoClinico()) {
        const forzarCuidados = nuevoComandoCuidados || (alDetener && faltanCuidados());
        if (forzarCuidados || raw !== ultimoTextoIA) {
          procesarConIA(false, { forzarCuidados });
        }
      }
      return;
    }
    debounceTimer = setTimeout(() => {
      procesarLocal(false);
      const actual = textoActual();
      if (iaAuto && actual !== ultimoTextoIA && actual.length >= 24) {
        procesarConIA(false, { forzarCuidados: false });
      }
    }, 500);
  }

  function iniciarEscucha() {
    const SpeechLib = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechLib) {
      setStatus("Tu navegador no soporta dictado directo. Usa el micro del teclado o escribe aquí.", "warn");
      barEl?.querySelector("#rxVoiceTranscript")?.focus();
      return;
    }
    if (!recognition) {
      recognition = new SpeechLib();
      recognition.lang = "es-MX";
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        escuchando = true;
        beep("start");
        setStatus("Escuchando en tiempo real (es-MX)…", "live");
        actualizarBotones();
      };

      recognition.onresult = (event) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const seg = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) finalChunk = unirSegmentos(finalChunk, seg);
          else interimChunk = unirSegmentos(interimChunk, seg);
        }
        if (finalChunk) {
          textoConfirmado = unirSegmentos(textoConfirmado, finalChunk).slice(-MAX_TRANSCRIPT);
          textoProvisional = "";
          actualizarTextarea(textoConfirmado);
          procesarLocal(true);
          programarProcesamiento(false);
        } else {
          textoProvisional = interimChunk;
          actualizarTextarea(unirSegmentos(textoConfirmado, textoProvisional));
          procesarLocal(false, { esInterim: true });
        }
      };

      recognition.onerror = (event) => {
        const code = event.error || "";
        if (code === "no-speech" || (code === "aborted" && !escuchando)) return;
        if (code === "not-allowed" || code === "service-not-allowed") {
          escuchando = false;
          permisoDenegado = true;
          actualizarAvisoPermiso();
          setStatus("Permiso de micrófono denegado.", "warn");
          actualizarBotones();
          return;
        }
        setStatus(`Aviso de micrófono (${code}). Reintentando…`, "warn");
      };

      recognition.onend = () => {
        if (textoProvisional) {
          textoConfirmado = unirSegmentos(textoConfirmado, textoProvisional).slice(-MAX_TRANSCRIPT);
          textoProvisional = "";
          actualizarTextarea(textoConfirmado);
        }
        if (escuchando) {
          clearTimeout(restartTimer);
          restartTimer = setTimeout(() => {
            if (!escuchando) return;
            try { recognition.start(); } catch {}
          }, 150);
        } else {
          actualizarBotones();
        }
      };
    }

    textoConfirmado = textoActual();
    textoProvisional = "";
    try {
      escuchando = true;
      recognition.start();
      actualizarBotones();
    } catch {
      setStatus("No se pudo iniciar el micrófono.", "warn");
    }
  }

  function detenerEscucha() {
    escuchando = false;
    clearTimeout(restartTimer);
    if (textoProvisional) {
      textoConfirmado = unirSegmentos(textoConfirmado, textoProvisional).slice(-MAX_TRANSCRIPT);
      textoProvisional = "";
      actualizarTextarea(textoConfirmado);
    }
    try { recognition?.stop(); } catch {}
    beep("stop");
    setStatus(iaAuto ? "Dictado detenido. Generando indicaciones y alarmas…" : "Dictado detenido.");
    actualizarBotones();
    programarProcesamiento(true, { alDetener: true });
  }

  function renderChecklist() {
    if (!barEl || !abierto) return;
    const snap = ctrlRef?.snapshotVoz?.();
    if (!snap) return;
    const resumen = Boolean(ctrlRef?.esJustificante?.());
    const p = snap.paciente || {};
    const meds = (snap.medicamentos || []).length;
    const edadOk = Boolean((p.edad_texto || "").trim());
    const sexoOk = Boolean((p.sexo || "").trim());

    const items = resumen
      ? [
          { key: "paciente", label: "Paciente", ok: Boolean((p.nombre || "").trim()) },
          { key: "edad", label: "Edad", ok: edadOk },
          { key: "sexo", label: "Sexo", ok: sexoOk },
          { key: "dx", label: "Dx", ok: Boolean((snap.diagnostico_principal || "").trim()) },
          { key: "resumen", label: "Resumen", ok: Boolean((snap.resumen || "").trim()) },
          { key: "tratamientoResumen", label: "Tratamiento", ok: Boolean((snap.tratamientoResumen || "").trim()) },
          { key: "recomendacionesResumen", label: "Recomend.", ok: Boolean((snap.recomendacionesResumen || "").trim()) },
        ]
      : [
          { key: "paciente", label: "Paciente", ok: Boolean((p.nombre || "").trim()) },
          { key: "edad", label: "Edad", ok: edadOk },
          { key: "sexo", label: "Sexo", ok: sexoOk },
          { key: "alergias", label: "Alergias", ok: Boolean((p.alergias || "").trim()) },
          { key: "dx", label: "Dx", ok: Boolean((snap.diagnostico_principal || "").trim()) },
          { key: "peso", label: "Peso", ok: Boolean(String(p.peso || "").trim()) },
          { key: "meds", label: `Meds (${meds})`, ok: meds > 0 },
          { key: "indicaciones", label: "Indicaciones", ok: (snap.cuidados?.indicaciones || []).some((v) => v.trim()) },
          { key: "alarmas", label: "Alarmas", ok: (snap.cuidados?.alarmas || []).some((v) => v.trim()) },
        ];

    const chipsEl = barEl.querySelector("#rxVoiceChips");
    chipsEl.innerHTML = items
      .map(
        (it) =>
          `<button type="button" class="rx-vchip${it.ok ? " ok" : it.partial ? " partial" : ""}" data-vchip="${it.key}" title="Ir a ${escHtml(it.label)}">` +
          `<span class="rx-vchip-dot" aria-hidden="true">${it.ok ? "✓" : "○"}</span>${escHtml(it.label)}</button>`
      )
      .join("");
    chipsEl.querySelectorAll("[data-vchip]").forEach((btn) => {
      btn.onclick = () => ctrlRef?.enfocarCampo?.(btn.dataset.vchip);
    });

    const missingEl = barEl.querySelector("#rxVoiceMissing");
    const faltan = items
      .filter((it) => !it.ok && !["peso", "alarmas", "tratamientoResumen", "recomendacionesResumen"].includes(it.key))
      .map((it) => it.label.replace(/\s*\(\d+\)$/, "").toLowerCase());
    if (!faltan.length) {
      missingEl.textContent = "Campos principales listos para revisar.";
      missingEl.classList.add("ready");
    } else {
      missingEl.textContent = `Falta: ${faltan.join(", ")}`;
      missingEl.classList.remove("ready");
    }
  }

  function construirBarra() {
    const el = document.createElement("section");
    el.id = "rxVoiceBar";
    el.className = "rx-voice-bar no-print";
    el.setAttribute("role", "region");
    el.setAttribute("aria-label", "Dictado por voz");
    el.innerHTML = `
      <div class="rx-voice-head">
        <button type="button" class="btn btn-sm btn-primary rx-voice-toggle" id="rxVoiceToggle" aria-pressed="false">
          ${uiIcon("mic")}<span id="rxVoiceToggleLabel">Dictar</span>
        </button>
        <span id="rxVoiceStatus" class="rx-voice-status" role="status" aria-live="polite">Listo para dictar en español.</span>
        <div class="rx-voice-tools">
          <button type="button" class="btn btn-xs btn-ghost" id="rxVoiceUndo" title="Deshacer último cambio por voz" aria-label="Deshacer" disabled>${uiIcon("undo")}</button>
          <button type="button" class="btn btn-xs btn-ghost" id="rxVoiceClear" title="Limpiar solo el texto dictado" aria-label="Limpiar texto">${uiIcon("trash")}</button>
          <button type="button" class="btn btn-xs btn-ghost" id="rxVoiceClose" title="Ocultar panel de voz" aria-label="Cerrar">${uiIcon("x")}</button>
        </div>
      </div>
      <div id="rxVoicePermAlert" class="rx-voice-perm-alert" hidden>
        <span>Micrófono bloqueado por el navegador.</span>
        <button type="button" class="btn btn-xs btn-primary" id="rxVoicePermHelp">Restablecer permiso</button>
      </div>
      <div id="rxVoiceInteracciones" class="rx-voice-interaccion" role="alert" hidden></div>
      <textarea id="rxVoiceTranscript" class="rx-voice-transcript" rows="2" maxlength="${MAX_TRANSCRIPT}" placeholder="Dicta paciente, edad, sexo, alergias, diagnóstico, medicamentos y cuidados…"></textarea>
      <div class="rx-voice-meta">
        <label class="rx-voice-ia-toggle" title="Completa automáticamente dosis, duración, indicaciones y signos de alarma con IA si tienes una clave activa">
          <input type="checkbox" id="rxVoiceAutoIA"> IA automática
        </label>
        <small id="rxVoiceMissing" class="rx-voice-missing"></small>
      </div>
      <div id="rxVoiceChips" class="rx-voice-chips" aria-label="Avance del dictado"></div>
    `;

    el.querySelector("#rxVoiceToggle").onclick = () => (escuchando ? detenerEscucha() : iniciarEscucha());
    el.querySelector("#rxVoiceUndo").onclick = deshacer;
    el.querySelector("#rxVoiceClear").onclick = () => {
      textoConfirmado = "";
      textoProvisional = "";
      ultimoTextoLocal = "";
      ultimoTextoIA = "";
      ultimoConteoComandoCuidados = 0;
      const ta = el.querySelector("#rxVoiceTranscript");
      if (ta) ta.value = "";
      actualizarBotones();
      setStatus("Texto dictado limpio. Los campos ya llenos se conservan.");
    };
    el.querySelector("#rxVoiceClose").onclick = () => cerrar();
    el.querySelector("#rxVoicePermHelp").onclick = () => abrirAyudaMicrofono();

    const chkIA = el.querySelector("#rxVoiceAutoIA");
    chkIA.checked = iaAuto;
    chkIA.onchange = () => {
      iaAuto = chkIA.checked;
      if (iaAuto && textoActual() && textoActual() !== ultimoTextoIA) {
        procesarConIA(false);
      }
    };

    const ta = el.querySelector("#rxVoiceTranscript");
    ta.oninput = () => {
      textoConfirmado = ta.value;
      textoProvisional = "";
      programarProcesamiento(false);
      actualizarBotones();
    };
    return el;
  }

  function montarEnEditor() {
    const editor = document.querySelector(".rx-editor");
    if (!editor) return false;
    if (!barEl) barEl = construirBarra();
    if (barEl.parentElement !== editor) {
      editor.prepend(barEl);
    }
    editor.scrollTop = 0;
    return true;
  }

  function abrir(iniciar = true) {
    if (!ctrlRef) return toast("Espera a que cargue el recetario.", "warn");
    abierto = true;
    if (!montarEnEditor()) return;
    barEl.hidden = false;
    renderChecklist();
    actualizarBotones();
    verificarPermisoMic().then((estado) => {
      if (iniciar && !escuchando && estado !== "denied") iniciarEscucha();
      else if (estado === "denied") setStatus("Permiso de micrófono denegado.", "warn");
    });
  }

  function cerrar() {
    if (escuchando) detenerEscucha();
    abierto = false;
    if (barEl) barEl.hidden = true;
    actualizarBotones();
  }

  function toggle() {
    if (!abierto) abrir(true);
    else cerrar();
  }

  function attach(ctrl) {
    ctrlRef = ctrl;
    undoStack = [];
    if (abierto && barEl) {
      montarEnEditor();
      renderChecklist();
      actualizarBotones();
    }
  }

  function refresh() {
    if (abierto) {
      renderChecklist();
      revisarInteraccionesVoz(false);
    }
  }

  return { attach, toggle, abrir, cerrar, refresh, abrirAyudaMicrofono, isOpen: () => abierto };
})();

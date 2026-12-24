// Solo presentaciones coincidentes. Revisión de fuentes 2026-12-15.
// Los límites de esta herramienta pueden ser más restrictivos que los de la ficha.
window.Pediatria = (() => {
  const reglas = [
    {nombre:"Paracetamol 100 mg/mL solución oral", principio:"paracetamol",
      min:6,max:131,kg:[5,32],mgml:100,via:"ORAL",horas:6,
      ref:"AEMPS · 49302 §4.2",url:"https://cima.aemps.es/cima/dochtml/ft/49302/FichaTecnica_49302.html"},
    {nombre:"Ibuprofeno 20 mg/mL suspensión oral", principio:"ibuprofeno",
      min:6,max:155,kg:[7.7,40],mgml:20,via:"ORAL",horas:8,
      ref:"AEMPS · 78530 §4.2",url:"https://cima.aemps.es/cima/dochtml/ft/78530/FichaTecnica_78530.html"},
    {nombre:"Paracetamol 10 mg/mL solución intravenosa", principio:"paracetamol",
      min:24,max:155,kg:[5,50],mgml:10,via:"INTRAVENOSA",horas:6,
      ref:"DailyMed · acetaminophen injection §2",url:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=7243bf2c-2c44-4dff-8a9e-d788d31dca86"}
  ];
  function adulto(fn){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(fn)) return false;
    const d=new Date(fn+"T00:00:00Z"), hoy=new Date();
    if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==fn) return false;
    const edad=hoy.getFullYear()-d.getUTCFullYear()-
      (hoy.getMonth()*100+hoy.getDate()<d.getUTCMonth()*100+d.getUTCDate());
    return edad>=18&&edad<=125;
  }
  function calcular(regla,meses,peso){
    if(!reglas.includes(regla)||!Number.isInteger(meses)||meses<regla.min||meses>regla.max)
      throw Error("Edad fuera de la regla disponible. Revisa la ficha y prescribe manualmente.");
    if(!Number.isFinite(peso)||peso<regla.kg[0]||peso>regla.kg[1])
      throw Error("Peso fuera de la regla disponible. Verifica el peso en kg.");
    const ibu=regla.principio==="ibuprofeno";
    let mg=peso*15, limite=peso*60;
    if(ibu){
      // Tabla de la ficha. No interpolar entre bandas ni superar 30 mg/kg/día.
      const tramo=[[7.7,9,50],[10,15,100],[16,20,150],[21,29,200],[30,40,300]]
        .find(([min,max])=>peso>=min&&peso<=max);
      if(!tramo) throw Error("Peso entre bandas de la ficha. Se requiere revisión manual.");
      mg=tramo[2];
      limite=Math.min(30*peso,mg*4);
    }else if(regla.via==="INTRAVENOSA"){
      limite=Math.min(peso*75,3750);
    }
    const total=mg*24/regla.horas;
    if(total>limite+1e-8||(!ibu&&mg>750)) throw Error("Se supera el límite del esquema.");
    const n=v=>Number(v.toFixed(5));
    return {mg:n(mg),ml:n(mg/regla.mgml),total:n(total),limite:n(limite)};
  }
  function montar(bd,ctx,conflicto,lista){
    const get=id=>bd.querySelector("#"+id);
    const med=get("rhMedSearch"), aviso=get("rhAiStatus");
    const boton=get("rhAiBtn");
    const campos=["rhDose","rhRoute","rhFreq","rhDur","rhExtraInst"].map(get);
    const [dosis,via,frec,,extra]=campos;
    const zona=document.createElement("section");
    zona.className="ped-context";
    med.closest(".form-row").before(zona);
    campos[3].parentElement.insertAdjacentHTML("afterend", '<div><label for="pedCantidad">Cantidad a surtir</label><input type="text" id="pedCantidad" placeholder="Según presentación"></div>');
    campos.forEach(el=>{el.removeAttribute("list");el.placeholder="Registro manual";});
    get("rhTechBtn").hidden=true;
    aviso.textContent="Elige una presentación pediátrica exacta o registra manualmente.";
    boton.textContent="Calcular dosis";
    boton.title="Revisar cálculo local";
    const opciones=reglas.filter(r=>ctx.meses>=r.min&&ctx.meses<=r.max);
    zona.innerHTML=`<div class="cc-info"><strong>${escHtml(ctx.grupo||"Edad sin verificar")} · ${escHtml(ctx.edad_texto||"Revisa la fecha de nacimiento")}</strong>
      <div>${escHtml(ctx.diagnosticos||"Sin diagnóstico registrado")}</div>
      ${ctx.activos?.length?`<div>Medicación confirmada · ${escHtml(ctx.activos.join(", "))}</div>`:""}
      <div>Alergias · ${escHtml(ctx.alergias||"Verificar con el paciente")}</div></div>
      ${!opciones.length?`<p>Sin pauta automática para esta edad. En neonatos verifica edad gestacional y posnatal. Registro manual disponible.</p>`:
      `<div class="ped-grid">
        <label>Peso actual (kg)<input id="pedKg" type="number" min="0.1" step="0.001" value="${escHtml(String(ctx.peso??"").replace(",","."))}"><small>${escHtml(ctx.origen?.peso||"Confirmar medición")}</small></label>
        <label>Indicación<select id="pedMotivo"><option value="">Selecciona…</option><option>Fiebre</option><option>Dolor leve a moderado</option></select></label>
      </div>
      <div class="flex-gap">${opciones.map(r=>`<button class="btn btn-soft btn-xs" type="button" data-ped="${reglas.indexOf(r)}">${r.nombre}</button>`).join("")}</div>
      <label class="cc-check"><input type="checkbox" id="pedConf">Verifiqué peso actual, indicación, presentación y vía.</label>
      <label class="cc-check"><input type="checkbox" id="pedRev">Revisé alergias, hidratación, función renal y hepática, interacciones y dosis previas por todas las vías. Sin contraindicaciones ni ajustes pendientes.</label>`}
      <div id="pedVista" role="status"></div>`;
    const vista=get("pedVista"), kg=get("pedKg");
    const cantidad=get("pedCantidad");
    if(ctx.origenId==="riBtnRecMed" || ctx.origenId==="hcBtnRecMed") cantidad.parentElement.hidden=true;
    else campos[3].parentElement.parentElement.classList.add("ped-linea");
    med.placeholder="Busca por principio activo o elige una presentación de arriba";
    const buscar=()=>reglas.find(r=>r.nombre.toLowerCase()===med.value.trim().toLowerCase());
    let aplicada=false, version=0;
    function limpiar(){
      version++;
      vista.replaceChildren();
      if(aplicada) campos.forEach(e=>e.value="");
      cantidad.value="";
      const r=buscar();
      zona.querySelectorAll("[data-ped]").forEach(b=>b.setAttribute("aria-pressed",String(reglas[Number(b.dataset.ped)]===r)));
      aplicada=false;
      if(kg){get("pedConf").checked=false;get("pedRev").checked=false;}
    }
    zona.querySelectorAll("[data-ped]").forEach(b=>b.onclick=()=>{
      if(campos.some(e=>e.value)&&!confirm("¿Sustituir la pauta en edición?"))return;
      campos.forEach(e=>e.value="");
      med.value=reglas[Number(b.dataset.ped)].nombre;
      med.dispatchEvent(new Event("input",{bubbles:true}));
    });
    med.addEventListener("input",limpiar);
    campos.forEach(e=>e.addEventListener("input",()=>{
      version++;
      if(aplicada && [dosis,via,frec].includes(e)){
        aplicada=false;
        aviso.textContent="Pauta modificada manualmente. Revisa de nuevo el cálculo.";
      }
      vista.replaceChildren();
    }));
    if(!kg){boton.disabled=true;return {limpiar};}
    kg.oninput=limpiar;
    get("pedMotivo").onchange=limpiar;
    for(const id of ["pedConf","pedRev"])get(id).onchange=()=>{if(!get(id).checked) limpiar();};
    function revisar(){
      const r=buscar();
      if(!r) throw Error("Selecciona una de las presentaciones exactas de arriba. Para otras, utiliza la captura manual.");
      if(conflicto(r.nombre,ctx.alergias||"")) throw Error("Posible alergia. Cálculo suspendido.");
      const texto=(s)=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
      const dx=texto([ctx.diagnosticos,...(ctx.problemas||[])].join(" "));
      if(/renal|hepat|cirrosis|nefropat|deshidrat|\berc\b/.test(dx))
        throw Error("Posible condición que requiere ajuste. Revisa la función renal y hepática, e hidratación antes de prescribir manualmente.");
      const activos=texto([...(ctx.activos||[]),...(ctx.previos||[]),...lista.map(i=>i.medicamento)].join(" "));
      const riesgo=r.principio==="ibuprofeno" ? /ibuprof|naprox|diclofen|ketorol|acetilsalic|aspirina|metotrexato|warfarina|acenocumarol/ :
        /paracetamol|acetaminof|flucloxacilina|warfarina|acenocumarol/;
      if(riesgo.test(activos)) throw Error("Posible duplicidad o interacción con la medicación registrada. Requiere revisión manual.");
      if(!get("pedMotivo").value||!get("pedConf").checked||!get("pedRev").checked) throw Error("Selecciona la indicación y confirma ambas verificaciones.");
      if(!kg.validity.valid||!kg.value) throw Error("Revisa el peso en kg.");
      return [r,calcular(r,ctx.meses,kg.valueAsNumber)];
    }
    boton.onclick=async ()=>{
      const v=++version;
      try {
        const [r,res]=revisar();
        vista.textContent="Cotejando con el catálogo institucional…";
        const revision=await API.post("/api/ai/calculos/"+ctx.paciente_id+"/cotejo",
          [...(ctx.previos||[]),...lista.map(i=>i.medicamento),r.nombre]);
        if(v!==version||!bd.isConnected||Number(ctx.paciente_id)!==Number(AppState.pacienteId)) return;
        if(revision.avisos.length) throw Error(revision.avisos.join(" · ")+" Requiere revisión manual.");
        const cobertura=revision.cobertura+(revision.no_cubiertos.length?" Hay medicamentos sin cobertura.":"");
        const iv=r.via==="INTRAVENOSA";
        vista.innerHTML=`<div class="cc-info"><strong>${res.mg} mg por toma · ${res.ml} mL · cada ${r.horas} h</strong>
          <div>${r.principio==="ibuprofeno"?"Tabla por peso":kg.value+" kg × 15 mg/kg por dosis"} · ${r.mgml} mg/mL · ${r.via}${iv?" · infusión de 15 min":""}</div>
          <div>${res.total} mg/24 h · límite de la regla ${res.limite} mg/24 h. Verifica la precisión del dispositivo y la duración.</div>
          <div>${escHtml(cobertura)}</div>
          <div><a href="${r.url}" rel="noopener noreferrer" target="_blank">${r.ref}</a> · revisión 2026-12-15</div>
          <button type="button" class="btn btn-primary btn-xs" id="pedUsar">Validar y usar pauta</button></div>`;
        get("pedUsar").onclick=()=>{
          if(v!==version || !bd.isConnected || Number(ctx.paciente_id)!==Number(AppState.pacienteId)) return;
          try {revisar();}catch(e){vista.textContent=e.message;return;}
          if(!aplicada&&campos.some(e=>e.value)&&!confirm("¿Reemplazar los datos de esta pauta?"))return;
          dosis.value=res.mg+" mg ("+res.ml+" mL)";
          via.value=r.via;
          frec.value="CADA "+r.horas+" HORAS";
          extra.value=iv?"INFUSIÓN EN 15 MINUTOS":"";
          get("rhDur").value="";
          aplicada=true;
          get("pedUsar").disabled=true;
          aviso.textContent="Pauta revisada. Completa la duración.";
          get("rhDur").focus();
        };
      }catch(e){if(v===version) vista.textContent=e.message||"No se pudo verificar la pauta."; }
    };
    return {limpiar,validar(){
      if(!aplicada)return true;
      try {revisar();} catch(e){vista.textContent=e.message;return false;}
      if(!get("rhDur").value.trim()){toast("Completa la duración de la pauta.","warn");return false;}
      return true;
    }};
  }
  return {montar,reglas,calcular,adulto};
})();

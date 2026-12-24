window.TipografiaReceta = (() => {
  const familias=["Arial","Calibri","Cambria","Courier New","Georgia","Segoe UI","Tahoma","Times New Roman","Trebuchet MS","Verdana"];
  const dobles=["paciente","edad","sexo","fecha","diagnostico","vitales","somato","medicamentos","indicaciones","alarmas","resumen","tratamiento","recomendaciones"];
  const botones={negrita:["N","Negrita"],cursiva:["Cursiva","Cursiva"],subrayado:["S","Subrayado"],mayusculas:["AA","Mayúsculas"]};
  const alineaciones={
    left:["Izquierda","M1 6h12M1 14h12"],center:["Centro","M4 6h12M4 14h12"],
    right:["Derecha","M7 6h12M7 14h12"],justify:["Justificar","M1 6h18M1 14h18"]
  };
  function alinear(el,valor){
    if(!Object.hasOwn(alineaciones,valor))return;
    el.style.setProperty("text-align",valor,"important");
    el.classList.add("rx-alineado");
    if(el.matches(".rx-banda,.rx-leyenda-resumen"))
      el.style.justifyContent=valor==="right"?"flex-end":valor==="center"?"center":"flex-start";
  }
  function aplicar(el,cfg,k,parte="texto",pt){
    if(!el)return pt;
    if(k==="medicamento")k="medicamentos";
    if(k==="dosis" || k==="duracion"){parte=k;k="medicamentos";}
    if(k==="tratamientoJustificante")k="tratamiento";
    el.dataset.seccionTexto=k;
    el.dataset.parteTexto=parte;
    const seccion=cfg?.tipografia?.[k];
    if(!seccion)return pt;
    const f=parte==="dosis" || parte==="duracion" ? {...seccion.texto,...seccion[parte]} : seccion[parte];
    if(!f)return pt;
    const s=el.style;
    alinear(el,f.alineacion);
    if(familias.includes(f.familia))s.fontFamily=f.familia;
    if(f.color)s.setProperty("color",f.color,"important");
    if(f.tamano)s.fontSize=f.tamano+"pt";
    if(f.negrita!=null)s.fontWeight=f.negrita?"700":"400";
    if(f.cursiva!=null)s.fontStyle=f.cursiva?"italic":"normal";
    if(f.subrayado!=null)s.textDecoration=f.subrayado?"underline":"none";
    if(f.mayusculas!=null)s.textTransform=f.mayusculas?"uppercase":"none";
    return f.tamano ?? pt;
  }

  function ajustar(el,alto=el.clientHeight,ancho=el.clientWidth){
    if(!el.style.fontSize || !el.clientWidth)return;
    let pt=parseFloat(el.style.fontSize);
    while(pt>6 && (el.scrollHeight>alto+1 || el.scrollWidth>ancho+1)){
      pt=Math.max(6,pt-.5);
      el.style.fontSize=pt+"pt";
    }
  }

  function editor(panel,papel,config,esResumen,cambiar){
    let clave="titulo",parte="texto";
    const $=sel=>panel.querySelector(sel);
    const cont=()=>$("#armTipografia");
    const actual=()=>config().tipografia?.[clave]?.[parte] || {};
    const objetivo=()=>papel.querySelector(`[data-seccion-texto="${clave}"][data-parte-texto="${parte}"]`);
    const opciones=(pares,valor)=>Object.entries(pares).map(([k,v])=>`<option value="${k}" ${valor===k?"selected":""}>${v}</option>`).join("");
    function grupos(){
      return {
        "Encabezado":{titulo:"Título",subtitulo:"Subtítulo",direccion:"Dirección"},
        "Ficha de identificación":{paciente:"Paciente",edad:"Edad",sexo:"Sexo",fecha:"Fecha",diagnostico:"Diagnóstico",vitales:"Signos vitales",somato:"Somatometría"},
        "Contenido":esResumen()?{resumen:"Resumen clínico",tratamiento:"Tratamiento",recomendaciones:"Recomendaciones"}:
          {medicamentos:"Medicamentos",indicaciones:"Indicaciones",recomendaciones:"Recomendaciones",alarmas:"Signos de alarma"},
        "Pie de página":{medico:"Nombre del médico",cedula:"Cédula",telefono:"Teléfono",correo:"Correo",formacion:"Formación",...(esResumen()?{leyenda:"Leyenda"}:{folio:"Folio"})}
      };
    }
    function sincronizar(){
      const box=cont();
      if(!box || box.closest("[hidden]"))return;
      const el=objetivo(),f=actual(),css=el && getComputedStyle(el);
      const rgb=css?.color.match(/\d+/g);
      const color=rgb?"#"+rgb.slice(0,3).map(n=>Number(n).toString(16).padStart(2,"0")).join(""):"#182c49";
      const estados={negrita:Number(css?.fontWeight)>=600,cursiva:css?.fontStyle==="italic",
        subrayado:css?.textDecorationLine.includes("underline"),mayusculas:css?.textTransform==="uppercase"};
      for(const b of box.querySelectorAll("[data-estilo]")){
        b.setAttribute("aria-pressed",String(f[b.dataset.estilo] ?? estados[b.dataset.estilo] ?? false));
      }
      for(const btn of box.querySelectorAll("[data-alinear]")){
        btn.setAttribute("aria-pressed",String(btn.dataset.alinear===(f.alineacion || "")));
      }
      const pt=css?Math.round(parseFloat(css.fontSize)*7.5)/10:0;
      $("#armTamTexto").placeholder=pt?String(pt):"Auto";
      if(document.activeElement!==$("#armColorTexto"))$("#armColorTexto").value=f.color || color;
      $("#armColorAuto").disabled=!f.color;
      $("#armTipoAyuda").textContent=!el?"La sección aparecerá cuando esté activa y tenga contenido.":
        f.tamano && pt<f.tamano-.1?`Se ajustó a ${pt} pt para que quepa en el espacio disponible.`:
        f.alineacion==="justify"?"El justificado distribuye las palabras entre ambos márgenes, salvo en la última línea de cada párrafo.":
        "Pulsa un texto en la vista de ejemplo para editar su formato.";
      papel.querySelectorAll(".arm-seleccion-texto").forEach(n=>n.classList.remove("arm-seleccion-texto"));
      el?.classList.add("arm-seleccion-texto");
    }
    function enfocar(){
      sincronizar();
      const el=objetivo();
      if(!el)return;
      const stage=papel.closest(".rx-map-stage"),r=el.getBoundingClientRect(),c=stage.getBoundingClientRect();
      if(r.top<c.top+5 || r.bottom>c.bottom-5)stage.scrollTop+=r.top-c.top+(r.height-c.height)/2;
    }
    function modificar(k,v){
      const cfg=config();
      const seccion=((cfg.tipografia ||= {})[clave] ||= {});
      if(!k)delete seccion[parte];
      else {
        const f=(seccion[parte] ||= {});
        if(v==null || v==="")delete f[k];else f[k]=v;
        if(!Object.keys(f).length)delete seccion[parte];
      }
      if(!Object.keys(seccion).length)delete cfg.tipografia[clave];
      cambiar(clave,!!k && v!=null && v!=="");
    }
    function montar(k=clave,p){
      const box=cont();
      if(!box)return;
      parte=p || (k===clave?parte:"texto");
      clave=k;
      const partes=clave==="medicamentos"?{titulo:"Título",texto:"Contenido",dosis:"Pauta",duracion:"Duración"}:
        dobles.includes(clave)?{titulo:"Título",texto:"Contenido"}:{texto:"Texto"};
      if(!partes[parte])parte="texto";
      const f=actual();
      box.innerHTML=`${Object.keys(partes).length===1?"":`<div class="arm-partes" role="group" aria-label="Parte de la sección">${Object.entries(partes).map(([k,v])=>`<button class="btn btn-xs" type="button" data-parte="${k}" aria-pressed="${k===parte}">${v}</button>`).join("")}</div>`}
        <div class="arm-letras">
          <label>Fuente<select id="armFamiliaTexto"><option value="">Del diseño</option>${opciones(Object.fromEntries(familias.map(n=>[n,n])),f.familia)}</select></label>
          <label>Tamaño (pt)<input type="number" id="armTamTexto" min="6" max="32" step="0.5" placeholder="Auto" value="${f.tamano??""}"></label>
        </div>
        <div class="arm-formatos" role="group" aria-label="Formato de fuente">
          ${Object.entries(botones).map(([k,[txt,nombre]])=>`<button class="btn" data-estilo="${k}" title="${nombre}" aria-label="${nombre}" type="button">${txt}</button>`).join("")}
          <input id="armColorTexto" type="color" title="Color del texto" aria-label="Color del texto">
          <button type="button" class="btn btn-xs" id="armColorAuto" title="Usar el color del diseño">Auto</button>
        </div>
        <div class="arm-alineacion" role="group" aria-label="Alineación del texto">
          <div><span>Alineación</span><button class="btn btn-xs" type="button" data-alinear="" title="Usar la alineación del diseño">Del diseño</button></div>
          ${Object.entries(alineaciones).map(([k,[nombre,trazo]])=>`<button type="button" class="btn" data-alinear="${k}" aria-label="${nombre}" title="${nombre}">
            <svg width="20" height="16" viewBox="0 0 20 16" aria-hidden="true"><path d="M1 2h18M1 10h18${trazo}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
            ${nombre}</button>`).join("")}
        </div>
        <small id="armTipoAyuda" role="status"></small>
        <button type="button" id="armReiniciarTexto" class="btn btn-sm">Restablecer este texto</button>`;
      box.onclick=e=>{
        e.stopPropagation();
        const btn=e.target.closest("button");
        if(!btn)return;
        if(btn.dataset.parte){parte=btn.dataset.parte;montar();enfocar();}
        if(btn.hasAttribute("data-alinear"))modificar("alineacion",btn.dataset.alinear);
        if(btn.dataset.estilo)modificar(btn.dataset.estilo,btn.getAttribute("aria-pressed")!=="true");
        if(btn.id==="armColorAuto")modificar("color",null);
        if(btn.id==="armReiniciarTexto"){modificar();montar();}
      };
      box.oninput=e=>{
        e.stopPropagation();
        const el=e.target;
        if(el.id==="armFamiliaTexto")modificar("familia",el.value);
        if(el.id==="armColorTexto")modificar("color",el.value);
        if(el.id==="armTamTexto" && el.validity.valid)modificar("tamano",el.value?el.valueAsNumber:null);
      };
      $("#armTamTexto").onchange=e=>{if(!e.target.validity.valid)e.target.value=actual().tamano??"";};
      sincronizar();
    }
    return {montar,sincronizar,enfocar,grupos};
  }
  return {aplicar,ajustar,editor};
})();

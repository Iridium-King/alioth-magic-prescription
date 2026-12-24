window.RecetarioDiseno = (() => {
  const obligatorios=["paciente","edad","fecha","tratamiento"];
  const posicion=r=>`left:${r.x}%;top:${r.y}%;width:${r.w}%;height:${r.h}%;`;
  const cruza=(a,b)=>a.x<b.x+b.w-.01 && b.x<a.x+a.w-.01 && a.y<b.y+b.h-.01 && b.y<a.y+a.h-.01;
  async function abrir({panelModal=openModal,alImagen,ajustes,endpoint,disenoDe,fondoOriginal,abrirVista,alGuardar,limpiarFondo,imprimirCampos,imprimirRenglon,datosContacto,titulos}) {
    const usuario=AppState.user?.id, perfil=API.perfil;
    let {plantilla,personal,logo,marca_agua}=ajustes || await API.get(endpoint);
    if(!marca_agua)marca_agua={imagen:"",opacidad:0.12,tamano:55};
    if(perfil!==API.perfil || usuario!==AppState.user?.id)return;
    let diseno,asignadas,activa="",ocupado=false,guardando=false,archivoPendiente,archivoLibro,pdfPendiente,hojaPendiente="",libro,revision=0,errorVista="";
    const modal=panelModal("Mi recetario",`
      <div class="rx-mapper" id="rxAjustes">
        <section class="rx-map-workspace" aria-label="Vista de la plantilla">
          <div class="rx-map-toolbar"><strong>Vista de la plantilla</strong><label>Zoom<select id="rxZoom"><option value="ancho">Ajustar al ancho</option><option value="fit">Página completa</option><option value="1">100 %</option><option value="1.5">150 %</option></select></label></div>
          <div class="rx-map-stage"><div class="rx-map-sheet"><div class="rx-map-paper"><div id="rxFondo"></div><div id="rxEjemplo"></div><div id="rxZonas"></div></div></div><div id="rxVistaEstado" class="rx-stage-message" role="status"></div></div>
          <p id="rxEstadoImportacion" role="status"></p>
        </section>
        <aside class="rx-map-tools">
          <section class="rx-source-card">
            <h4>Mi logotipo</h4>
            <div class="branding-slot-preview"><img id="rxLogo" hidden alt="Mi logotipo"><span id="rxSinLogo">Sin logotipo personal</span></div>
            <div class="rx-upload-bar">
              <input id="rxLogoArchivo" type="file" accept="image/png,image/jpeg,image/webp" hidden>
              <button type="button" class="btn btn-soft" id="rxLogoElegir">Subir logo</button>
              <button type="button" class="btn" id="rxLogoQuitar" hidden>Quitar logo</button>
            </div>
            <small>PNG, JPG o WebP. Se guarda una copia optimizada al elegir el archivo.</small>
            <small id="rxLogoUso"></small>
          </section>
          <section class="rx-source-card"><h4>Plantilla</h4><p id="rxArchivoActual"></p>
            <div class="rx-upload-bar"><button type="button" class="btn btn-soft" id="rxElegir">Cambiar archivo</button><button type="button" class="btn" id="rxElegirPDF" hidden>PDF de referencia</button></div>
            <input type="file" id="rxArchivo" accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx,.xlsm" hidden><input type="file" id="rxPDFReferencia" accept=".pdf" hidden>
            <div id="rxHojas" class="rx-sheet-choice" hidden><label>Hoja del libro<select id="rxHoja"></select></label><small>La vista se actualiza al elegir la hoja.</small></div>
            <details class="rx-format-help"><summary>Formatos admitidos</summary><small>PDF, PNG/JPG, Word, XLSX y XLSM · máximo 10 MB. Las macros no se ejecutan.</small></details>
          </section>
          <section class="rx-private-sign" hidden></section>
          <section class="rx-source-card" id="rxMarcaAguaCard">
            <h4>Marca de agua</h4>
            <div class="branding-slot-preview"><img id="rxMaImg" hidden alt="Marca de agua"><span id="rxMaVacio">Sin marca de agua</span></div>
            <div class="rx-upload-bar">
              <input id="rxMaArchivo" type="file" accept="image/png,image/jpeg,image/webp" hidden>
              <button type="button" class="btn btn-soft" id="rxMaElegir">Subir imagen</button>
              <button type="button" class="btn" id="rxMaQuitar" hidden>Quitar</button>
            </div>
            <label class="rx-design-font" for="rxMaOpacidad">Opacidad <output id="rxMaOpVal"></output><input id="rxMaOpacidad" type="range" min="5" max="60" step="1"></label>
            <label class="rx-design-font" for="rxMaTamano">Tamaño <output id="rxMaTamVal"></output><input id="rxMaTamano" type="range" min="20" max="100" step="1"></label>
            <small>Ajusta la posición y los efectos en Diseño y ficha.</small>
          </section>
          <fieldset class="rx-field-tools" id="rxHerramientas"><legend id="rxTituloCampos">Campos</legend>
            <div id="rxPerfil"></div>
            <details id="rxManual"><summary>Ajustar campos manualmente</summary>
            <label>Colocar en la plantilla<select id="rxCampo">${Object.entries(titulos).map(([key,nombre])=>`<option value="${key}">${nombre}</option>`).join("")}<option value="limpiar">Borrar texto de ejemplo</option></select></label>
            <small>Elige un campo y dibuja su recuadro sobre la vista.</small><div class="rx-map-list" id="rxListaZonas"></div><button type="button" class="btn btn-ghost btn-sm" id="rxQuitarZona" disabled>Quitar campo seleccionado</button>
            </details>
            <details id="rxAvanzado" class="rx-advanced"><summary>Ajustes de impresión</summary><div class="rx-advanced-body">
              <label class="rx-design-font" for="rxLetra">Letra <output id="rxLetraValor"></output><input id="rxLetra" type="range" min="8" max="20" step="0.5"></label>
              <label class="rx-design-check"><input type="checkbox" id="rxFirma">Añadir datos del médico y firma</label><small>Actívalo si no están impresos en tu plantilla.</small><button type="button" class="btn btn-sm" id="rxReiniciar">Volver a marcar los campos</button>
            </div></details>
          </fieldset>
          <p id="rxEstadoDiseno" role="status"></p>
        </aside>
      </div>`,
      '<button type="button" class="btn btn-ghost" id="rxQuitar">Usar recetario estándar</button><span class="rx-footer-space"></span><button type="button" class="btn btn-soft" id="rxProbar">Vista de receta</button><button type="button" class="btn btn-primary" id="rxGuardar">Guardar diseño</button>',true);
    modal.classList.add("rx-config-modal");
    const $=s=>modal.querySelector(s),stage=$(".rx-map-stage"),sheet=$(".rx-map-sheet"),paper=$(".rx-map-paper"),zonas=$("#rxZonas");
    const vigente=()=>modal.isConnected && perfil===API.perfil && usuario===AppState.user?.id;
    const esExcel=p=>["xlsx","xlsm"].includes(p?.formato);
    const tieneVista=()=>Boolean(plantilla && (plantilla.imagen || plantilla.html) && !(esExcel(plantilla) && plantilla.importador!=="recetario-personal"));
    const rect=key=>key==="tratamiento" ? diseno.area : key.startsWith("limpiar:") ? diseno.limpiar[Number(key.split(":")[1])] : diseno.campos[key];
    const error=()=>{
      if(!tieneVista())return "Genera la vista de la plantilla para continuar.";
      const faltan=obligatorios.filter(key=>!asignadas.has(key));
      if(faltan.length)return "Falta colocar: "+faltan.map(key=>titulos[key]).join(", ")+".";
      const rs=[diseno.area,...Object.values(diseno.campos)];
      if(rs.some((r,i)=>rs.slice(i+1).some(z=>cruza(r,z))))return "Separa los campos para evitar superposiciones.";
      if((plantilla.alto_cm || 27.94)*96/2.54*diseno.area.h/100<diseno.area.letra*1.8*3+90 || (plantilla.ancho_cm || 21.59)*96/2.54*diseno.area.w/100<120)return "Amplía el área de medicamentos.";
      return "";
    };
    const escalar=()=>{
      const w=(plantilla?.ancho_cm || 21.59)*96/2.54,h=(plantilla?.alto_cm || 27.94)*96/2.54;
      if(stage.clientWidth<25 || stage.clientHeight<25)return;
      const zoom=$("#rxZoom").value, ancho=(stage.clientWidth-26)/w;
      const escala=zoom==="ancho"?ancho:zoom==="fit"?Math.min(ancho,(stage.clientHeight-26)/h):Number(zoom);
      sheet.style.width=w*escala+"px";sheet.style.height=h*escala+"px";paper.style.width=w+"px";paper.style.height=h+"px";paper.style.transform=`scale(${escala})`;paper.style.setProperty("--rx-inverse",String(1/escala));
    };
    const pintar=()=>{
      zonas.querySelectorAll("[data-rx-zona]").forEach(el=>{el.style.cssText=posicion(rect(el.dataset.rxZona));el.classList.toggle("activa",el.dataset.rxZona===activa);});
      const letra=diseno.estilos[activa]?.letra || diseno.area.letra;$("#rxLetra").value=letra;$("#rxLetraValor").textContent=letra+" pt";
      $("#rxQuitarZona").disabled=!activa || ocupado;$("#rxHerramientas").disabled=ocupado || !tieneVista();
      const mensaje=plantilla ? error() : "Adjunta una plantilla para comenzar.";$("#rxEstadoDiseno").textContent=ocupado ? "Preparando vista…" : mensaje || "Diseño listo para guardar.";
      $("#rxGuardar").disabled=$("#rxProbar").disabled=!plantilla || ocupado || Boolean(mensaje) || Boolean(errorVista);
      for(const id of ["#rxElegir","#rxElegirPDF","#rxHoja","#rxArchivo","#rxPDFReferencia"])$(id).disabled=guardando;
      $("#rxElegirPDF").disabled=ocupado;
      stage.classList.toggle("cargando",ocupado);stage.classList.toggle("sin-vista",!tieneVista());stage.setAttribute("aria-busy",String(ocupado));
      const aviso=$("#rxVistaEstado");aviso.hidden=tieneVista() && !ocupado && !errorVista;aviso.classList.toggle("procesando",ocupado);aviso.textContent=ocupado ? "Generando vista de la plantilla…" : errorVista || "Adjunta una plantilla para verla aquí.";
      $("#rxListaZonas").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.rxElegir===activa)));
    };
    const elegir=key=>{activa=key;if(key)$("#rxCampo").value=key.startsWith("limpiar:") ? "limpiar" : key;pintar();};
    const renderZonas=()=>{
      const keys=[...Object.keys(titulos).filter(key=>asignadas.has(key)),...diseno.limpiar.map((_,i)=>"limpiar:"+i)];
      zonas.innerHTML=keys.map(key=>`<div tabindex="0" role="group" class="rx-map-zone${key.startsWith("limpiar:") ? " rx-map-erase" : ""}" data-rx-zona="${key}" aria-label="${titulos[key] || "Borrar texto de ejemplo"}"><span class="rx-zone-name">${titulos[key] || "Borrar"}</span><span class="rx-zone-handle" aria-hidden="true"></span></div>`).join("");
      $("#rxListaZonas").innerHTML=keys.map(key=>`<button type="button" class="btn btn-sm" data-rx-elegir="${key}">${titulos[key] || "Borrar texto de ejemplo"}</button>`).join("");
      $("#rxListaZonas").querySelectorAll("button").forEach(b=>b.onclick=()=>{elegir(b.dataset.rxElegir);zonas.querySelector(`[data-rx-zona="${activa}"]`).focus({preventScroll:true});});pintar();
    };
    let imagenFirma="";
    const ejemplo=()=>{
      const root=$("#rxEjemplo");root.replaceChildren();
      zonas.hidden=!$("#rxManual").open;
      if(!zonas.hidden || !tieneVista() || error() || !root.clientWidth)return;
      try{
        const receta=plantilla.hoja?.trim().toUpperCase()==="RECETA" && diseno.renglones.length===5;
        imprimirCampos(root,diseno,AppState.user,{paciente:"PACIENTE DE EJEMPLO",edad:"42 AÑOS",indicaciones:"• Indicaciones y recomendaciones",alarmas:"• Signos de alarma, si corresponde"},logo,imagenFirma,receta?"RX-EJEMPLO":"");
        if(diseno.campos.tratamientoJustificante)root.insertAdjacentHTML("beforeend",`<div style="position:absolute;${posicion(diseno.area)}font:${diseno.area.letra}pt Arial">Texto libre del justificante médico.</div>`);
        else if(diseno.renglones.length)imprimirRenglon(root,diseno.renglones[0],{medicamento:"MEDICAMENTO DE EJEMPLO",posologia:"Dosis, vía y frecuencia",duracion:"Duración"},0,diseno.area.letra);
        else root.insertAdjacentHTML("beforeend",`<div style="position:absolute;${posicion(diseno.area)}font:${diseno.area.letra}pt Arial"><b>1. MEDICAMENTO DE EJEMPLO</b><br>Dosis, vía, frecuencia y duración</div>`);
      }catch(e){$("#rxEstadoDiseno").textContent=e.message;$("#rxGuardar").disabled=$("#rxProbar").disabled=true;}
    };
    const mostrarLogo=()=>{
      $("#rxLogo").hidden=$("#rxLogoQuitar").hidden=!personal;
      $("#rxSinLogo").hidden=Boolean(personal);
      if(personal)$("#rxLogo").src=personal;else $("#rxLogo").removeAttribute("src");
      $("#rxLogoElegir").textContent=personal?"Cambiar logo":"Subir logo";
      const b=AppState.branding,regla=b?.logos_por_perfil?.[b.perfil_id];
      const usos=[regla?.formatos==="medico" && "recetas y formatos",regla?.portal==="medico" && "el portal del paciente"].filter(Boolean);
      $("#rxLogoUso").textContent=usos.length?"Se usa en "+usos.join(" y en ")+".":"El perfil actual no utiliza el logo personal.";
    };
    const guardarLogo=async archivo=>{
      if(!vigente())return;
      const url="/api/auth/logotipo";
      $("#rxLogoElegir").disabled=$("#rxLogoQuitar").disabled=true;
      try{
        const form=new FormData();
        if(archivo)form.append("file",archivo);
        const res=archivo ? await API.post(url,form) : await API.del(url);
        if(!vigente())return;
        ({personal,logo}=res);
        mostrarLogo();ejemplo();alImagen?.({logo,personal});toast(archivo?"Logotipo actualizado":"Logotipo eliminado");
      }catch(e){if(vigente())toast(e.message,"err");}
      finally{$("#rxLogoElegir").disabled=$("#rxLogoQuitar").disabled=false;}
    };
    $("#rxLogoElegir").onclick=()=>$("#rxLogoArchivo").click();
    $("#rxLogoArchivo").onchange=e=>{const file=e.target.files[0];if(file)guardarLogo(file);e.target.value="";};
    $("#rxLogoQuitar").onclick=()=>guardarLogo(null);
    mostrarLogo();
    const mostrarMarcaAgua=()=>{
      const tiene=Boolean(marca_agua?.imagen);
      $("#rxMaImg").hidden=$("#rxMaQuitar").hidden=!tiene;
      $("#rxMaVacio").hidden=tiene;
      if(tiene)$("#rxMaImg").src=marca_agua.imagen;else $("#rxMaImg").removeAttribute("src");
      $("#rxMaElegir").textContent=tiene?"Cambiar imagen":"Subir imagen";
      const opPct=Math.round((marca_agua?.opacidad ?? 0.12)*100);
      const szPct=Math.round(marca_agua?.tamano ?? 55);
      $("#rxMaOpacidad").value=opPct;
      $("#rxMaOpVal").textContent=opPct+"%";
      $("#rxMaTamano").value=szPct;
      $("#rxMaTamVal").textContent=szPct+"%";
      if(window.AppState)window.AppState.marcaAgua={...marca_agua};
    };
    const guardarMarcaAguaArchivo=async archivo=>{
      const url="/api/auth/marca-agua";
      $("#rxMaElegir").disabled=$("#rxMaQuitar").disabled=true;
      try{
        let res;
        if(archivo){
          const form=new FormData();
          form.append("file",archivo);
          form.append("opacidad",String(marca_agua.opacidad ?? 0.12));
          form.append("tamano",String(marca_agua.tamano ?? 55));
          res=await API.post(url,form);
        }else{
          res=await API.del(url);
        }
        if(perfil!==API.perfil)return;
        marca_agua=res;
        mostrarMarcaAgua();ejemplo();
        toast(archivo?"Marca de agua actualizada":"Marca de agua eliminada");
        if(alImagen)alImagen({});else if(alGuardar)await alGuardar(plantilla,logo);
      }catch(e){toast(e.message,"err");}
      finally{$("#rxMaElegir").disabled=$("#rxMaQuitar").disabled=false;}
    };
    let maTimer;
    const guardarMarcaAguaAjustes=()=>{
      marca_agua.opacidad=Number($("#rxMaOpacidad").value)/100;
      marca_agua.tamano=Number($("#rxMaTamano").value);
      mostrarMarcaAgua();ejemplo();alImagen?.({});
      clearTimeout(maTimer);
      maTimer=setTimeout(async()=>{
        try{
          marca_agua=await API.put("/api/auth/marca-agua",{opacidad:marca_agua.opacidad,tamano:marca_agua.tamano},perfil);
          if(window.AppState && API.perfil===perfil)window.AppState.marcaAgua={...marca_agua};
        }catch{}
      },250);
    };
    $("#rxMaElegir").onclick=()=>$("#rxMaArchivo").click();
    $("#rxMaArchivo").onchange=e=>{const f=e.target.files[0];if(f)guardarMarcaAguaArchivo(f);e.target.value="";};
    $("#rxMaQuitar").onclick=()=>guardarMarcaAguaArchivo(null);
    $("#rxMaOpacidad").oninput=guardarMarcaAguaAjustes;
    $("#rxMaTamano").oninput=guardarMarcaAguaAjustes;
    mostrarMarcaAgua();
    $("#rxManual").ontoggle=()=>{pintar();ejemplo();};
    const actualizar=()=>{
      diseno=disenoDe(plantilla);const campos=plantilla?.campos || plantilla?.diseno_sugerido?.campos;asignadas=new Set(campos ? ["tratamiento",...Object.keys(campos)] : []);activa="";
      $("#rxArchivoActual").textContent=plantilla ? plantilla.nombre+(plantilla.hoja ? " · "+plantilla.hoja : "") : "Sin plantilla personal";
      $("#rxElegirPDF").hidden=!plantilla || ["RECETA FIRMADA","JUSTIFICANTE"].includes(plantilla.hoja?.trim().toUpperCase()) || !["xlsx","xlsm"].includes(plantilla.formato);
      $("#rxFondo").innerHTML=tieneVista() ? fondoOriginal(plantilla) : "";
      const panel=$(".rx-private-sign");
      panel.hidden=false;
      if(!panel.dataset.bound){
        panel.dataset.bound="1";
        RecetarioPersonal.firmaPrivada(panel,vigente,valor=>{imagenFirma=valor;ejemplo();alImagen?.({firma:valor});});
      }
      const auto=Boolean(diseno.campos.medico || plantilla?.diseno_sugerido);
      $("#rxProbar").textContent=diseno.campos.tratamientoJustificante?"Vista de resumen clínico":"Vista de receta";
      $("#rxTituloCampos").textContent=diseno.campos.medico?"Datos del médico":"Campos";
      $("#rxManual").open=!auto;
      $("#rxPerfil").innerHTML=diseno.campos.medico?`<strong>${escHtml([AppState.user.prefijo,AppState.user.nombre].filter(Boolean).join(" "))}</strong><small>${escHtml(AppState.user.cedula?"Cédula "+AppState.user.cedula:"Sin cédula en el perfil")}</small>`+
        Object.entries(datosContacto).filter(([k])=>diseno.campos[k]).map(([k,label])=>`<label>${label}<textarea rows="${k==="formacion"?3:k==="direccion"?2:1}" data-contacto="${k}" ${k==="formacion"?'placeholder="Escribe tu texto o deja la franja en blanco"':""} maxlength="1000">${escHtml(diseno.contacto[k] || "")}</textarea></label>`).join(""):"";
      $("#rxPerfil").oninput=e=>{if(e.target.dataset.contacto){diseno.contacto[e.target.dataset.contacto]=e.target.value;pintar();ejemplo();}};
      $("#rxLetra").value=diseno.area.letra;$("#rxFirma").checked=diseno.firma;$("#rxFirma").parentElement.hidden=$("#rxFirma").parentElement.nextElementSibling.hidden=Boolean(diseno.campos.medico);renderZonas();escalar();ejemplo();
      if(auto && tieneVista() && (plantilla.ajuste_pdf || !diseno.renglones.length)){
        const actual=plantilla;
        limpiarFondo(actual,diseno).then(html=>{if(vigente() && actual===plantilla)$("#rxFondo").innerHTML=html;}).catch(e=>fallo(e,revision));
      }
    };
    const limitar=r=>{const rnd=v=>Math.round(v*100)/100,min=activa==="tratamiento" ? 5 : 1;r.w=rnd(Math.max(min,Math.min(100,r.w)));r.h=rnd(Math.max(min,Math.min(100,r.h)));r.x=rnd(Math.max(0,Math.min(100-r.w,r.x)));r.y=rnd(Math.max(0,Math.min(100-r.h,r.y)));};
    zonas.onpointerdown=e=>{
      if(e.button!==0 || !tieneVista() || ocupado || zonas.hidden)return;
      e.preventDefault();const el=e.target.closest("[data-rx-zona]"),bounds=paper.getBoundingClientRect(),x=e.clientX,y=e.clientY;
      let key=el?.dataset.rxZona,nuevo=!el,resize=e.target.classList.contains("rx-zone-handle");
      const punto=ev=>({x:Math.max(0,Math.min(100,(ev.clientX-bounds.x)/bounds.width*100)),y:Math.max(0,Math.min(100,(ev.clientY-bounds.y)/bounds.height*100))});
      const inicio=punto(e);
      if(nuevo){key=$("#rxCampo").value;if(key==="limpiar"){key="limpiar:"+diseno.limpiar.length;if(diseno.limpiar.length>=20)return;diseno.limpiar.push({...inicio,w:1,h:1});}else {asignadas.add(key);if(key==="tratamiento")Object.assign(diseno.area,{...inicio,w:5,h:5});else diseno.campos[key]={...inicio,w:1,h:1};}renderZonas();}
      elegir(key);const r=rect(key),previo={...r};zonas.setPointerCapture(e.pointerId);
      zonas.onpointermove=ev=>{
        if(!zonas.hasPointerCapture(ev.pointerId))return;
        if(nuevo){const p=punto(ev);Object.assign(r,{x:Math.min(inicio.x,p.x),y:Math.min(inicio.y,p.y),w:Math.abs(p.x-inicio.x),h:Math.abs(p.y-inicio.y)});}
        else {const dx=(ev.clientX-x)/bounds.width*100,dy=(ev.clientY-y)/bounds.height*100;if(resize){r.w=Math.min(100-r.x,previo.w+dx);r.h=Math.min(100-r.y,previo.h+dy);}else {r.x=previo.x+dx;r.y=previo.y+dy;}}
        if(key==="tratamiento")diseno.renglones=[];
        limitar(r);pintar();
      };
      zonas.onpointerup=zonas.onpointercancel=ev=>{if(zonas.hasPointerCapture(ev.pointerId))zonas.releasePointerCapture(ev.pointerId);zonas.onpointermove=null;zonas.querySelector(`[data-rx-zona="${key}"]`)?.focus({preventScroll:true});};
    };
    zonas.onkeydown=e=>{if(ocupado)return;const el=e.target.closest("[data-rx-zona]");if(!el || !e.key.startsWith("Arrow"))return;e.preventDefault();elegir(el.dataset.rxZona);if(activa==="tratamiento")diseno.renglones=[];const r=rect(activa),h=["ArrowLeft","ArrowRight"].includes(e.key),d=["ArrowLeft","ArrowUp"].includes(e.key) ? -.5 : .5;r[e.shiftKey ? h ? "w" : "h" : h ? "x" : "y"]+=d;limitar(r);pintar();};
    $("#rxQuitarZona").onclick=()=>{if(activa==="tratamiento")diseno.renglones=[];if(activa.startsWith("limpiar:"))diseno.limpiar.splice(Number(activa.split(":")[1]),1);else {asignadas.delete(activa);if(!obligatorios.includes(activa)){delete diseno.campos[activa];delete diseno.estilos[activa];}}activa="";renderZonas();};
    $("#rxReiniciar").onclick=()=>{$("#rxManual").open=true;asignadas.clear();diseno.limpiar=[];diseno.renglones=[];for(const key of Object.keys(diseno.campos))if(!obligatorios.includes(key)){delete diseno.campos[key];delete diseno.estilos[key];}activa="";renderZonas();};
    $("#rxCampo").onchange=()=>elegir("");$("#rxZoom").onchange=escalar;
    $("#rxLetra").oninput=e=>{const letra=Number(e.target.value);if(activa && activa!=="tratamiento" && !activa.startsWith("limpiar:"))diseno.estilos[activa]={letra,color:"#000000",negrita:activa==="paciente",cursiva:false,...diseno.estilos[activa],letra};else diseno.area.letra=letra;pintar();ejemplo();};$("#rxFirma").onchange=e=>{diseno.firma=e.target.checked;};
    const observer=new ResizeObserver(()=>{escalar();if(!$("#rxEjemplo").childElementCount)ejemplo();});observer.observe(stage);const cierre=new MutationObserver(()=>{if(!modal.isConnected){observer.disconnect();cierre.disconnect();}});cierre.observe(document.body,{childList:true});
    const formulario=(file,pdf,hoja="")=>{const form=new FormData();form.append("file",file);if(pdf){form.append("fondo",new Blob([pdf],{type:"application/pdf"}),"plantilla.pdf");form.append("hoja",hoja);}return form;};
    const previsualizar=async(file,pdf,hoja,id,mapa)=>{
      const res=await API.post(endpoint+"/vista-previa",formulario(file,pdf,hoja));
      if(!vigente() || id!==revision)return;
      plantilla=res.plantilla;if(mapa)plantilla.diseno_sugerido=mapa;
      archivoPendiente=file;pdfPendiente=pdf;hojaPendiente=hoja;errorVista="";actualizar();
      $("#rxEstadoImportacion").textContent=plantilla.diseno_sugerido ? "Campos detectados automáticamente · Vista de ejemplo" : "Vista lista · coloca los campos y guarda el diseño.";
    };
    const fallo=(e,id)=>{if(vigente() && id===revision){errorVista=e.message || "No se pudo generar la vista.";$("#rxEstadoImportacion").textContent=errorVista;}};
    const terminar=id=>{if(vigente() && id===revision){ocupado=false;pintar();escalar();ejemplo();}};
    let franja;
    const verHoja=async(id=++revision,anterior=null)=>{
      if(!libro || !archivoLibro)return;ocupado=true;errorVista="";pintar();
      try{
        const hoja=libro.sheets[Number($("#rxHoja").value)];
        const {pdf,diseno}=await RecetarioImport.excelPDF(libro.workbook,hoja);
        if(franja!==undefined && diseno?.campos.formacion)diseno.contacto.formacion=franja;
        if(hoja.name.trim().toUpperCase()==="RECETA FIRMADA" && !diseno)throw Error("No se identificó el espacio de firma en la hoja.");
        if(anterior && diseno){
          anterior.campos.alarmas=diseno.campos.alarmas;
          anterior.campos.logo ??= diseno.campos.logo;
          Object.assign(diseno,anterior);
        }
        if(vigente() && id===revision)await previsualizar(archivoLibro,pdf,hoja.name,id,diseno);
      }
      catch(e){fallo(e,id);}finally{terminar(id);}
    };
    const cargar=async(file,conservar=false)=>{
      franja=conservar?plantilla?.contacto?.formacion:undefined;
      const id=++revision;ocupado=true;errorVista="";pintar();
      try{
        if(file.size>10*1024*1024)throw Error("La plantilla debe pesar hasta 10 MB.");
        if(/\.(xlsx|xlsm)$/i.test(file.name)){
          const cargado=conservar && file===ajustes?.archivoLibro && ajustes.libro
            ? ajustes.libro : await RecetarioImport.loadExcel(file);
          if(!vigente() || id!==revision)return;
          libro=cargado;archivoLibro=file;$("#rxHojas").hidden=false;
          $("#rxHoja").innerHTML=libro.sheets.map((s,i)=>`<option value="${i}">${escHtml(s.name)}</option>`).join("");
          const anterior=conservar ? libro.sheets.findIndex(s=>s.name===plantilla?.hoja) : -1,preferida=libro.sheets.findIndex(s=>s.name.trim().toUpperCase()==="RECETA");
          $("#rxHoja").value=String(anterior>=0 ? anterior : preferida>=0 ? preferida : 0);
          if(anterior>=0 && plantilla.campos && plantilla.hoja.trim().toUpperCase()==="RECETA FIRMADA")await verHoja(id,disenoDe(plantilla));
          else if(!(conservar && anterior>=0 && tieneVista() && plantilla.campos))await verHoja(id);
        }else {libro=archivoLibro=null;$("#rxHojas").hidden=true;await previsualizar(file,null,"",id);}
      }catch(e){fallo(e,id);}finally{terminar(id);}
    };
    $("#rxHoja").onchange=()=>{franja=diseno.contacto.formacion??franja;return verHoja();};
    $("#rxElegir").onclick=()=>$("#rxArchivo").click();$("#rxElegirPDF").onclick=()=>$("#rxPDFReferencia").click();
    $("#rxArchivo").onchange=async e=>{const file=e.target.files[0];if(file)await cargar(file);e.target.value="";};
    $("#rxPDFReferencia").onchange=async e=>{
      const file=e.target.files[0];if(!file)return;const id=++revision;ocupado=true;errorVista="";pintar();
      try{
        if(file.size>10*1024*1024)throw Error("El PDF debe pesar hasta 10 MB.");
        let original=archivoLibro || archivoPendiente;
        if(!original){const res=await API.req(endpoint+"/archivo",{cache:"no-store"});if(!res.ok)throw Error("Vuelve a adjuntar el XLSM original.");original=new File([await res.blob()],plantilla.nombre);}
        const hoja=libro ? libro.sheets[Number($("#rxHoja").value)].name : plantilla.hoja || "";
        if(vigente() && id===revision)await previsualizar(original,await file.arrayBuffer(),hoja,id);
      }catch(e){fallo(e,id);}finally{e.target.value="";terminar(id);}
    };
    $("#rxGuardar").onclick=async()=>{
      const id=++revision;ocupado=guardando=true;pintar();
      try{
        const {area,campos,limpiar,firma,estilos,contacto,renglones}=diseno;
        const datos={area,campos,limpiar,firma,estilos,contacto,renglones};
        let res;
        if(archivoPendiente){
          const form=formulario(archivoPendiente,pdfPendiente,hojaPendiente);
          form.append("diseno",JSON.stringify(datos));
          res=await API.post(endpoint,form);
        }else res=await API.put(endpoint,datos);
        if(!vigente() || id!==revision)return;
        plantilla=res.plantilla;archivoPendiente=pdfPendiente=null;errorVista="";actualizar();$("#rxEstadoImportacion").textContent="Diseño guardado.";toast("Diseño de receta guardado");if(alGuardar)await alGuardar(plantilla,logo);
      }catch(e){if(vigente())toast(e.message,"err");}finally{guardando=false;terminar(id);}
    };
    $("#rxProbar").onclick=async()=>{try{await abrirVista({libro,logo,textoJustificante:"Texto libre del justificante médico.",plantilla:{...plantilla,...diseno},contexto:{paciente:{nombre:"Paciente de ejemplo",edad_texto:"42 años"},medico:AppState.user},medicamentos:[{medicamento:"MEDICAMENTO DE EJEMPLO",posologia:"Dosis, vía y frecuencia",duracion:"Duración"}],indicaciones:"Indicaciones y recomendaciones",alarmas:"Signos de alarma, si corresponde"});}catch(e){toast(e.message,"warn");}};
    $("#rxQuitar").onclick=async()=>{++revision;try{await API.del(endpoint);if(perfil!==API.perfil)return;plantilla=null;archivoPendiente=archivoLibro=pdfPendiente=libro=null;ocupado=false;errorVista="";$("#rxHojas").hidden=true;actualizar();if(alGuardar)await alGuardar(null,logo);}catch(e){toast(e.message,"err");}};
    modal.refrescar=()=>{escalar();pintar();ejemplo();};
    actualizar();
    if(esExcel(plantilla) && ajustes?.archivoLibro && ajustes.libro){
      await cargar(ajustes.archivoLibro,true);
    }else if(esExcel(plantilla) || plantilla?.formato==="pdf" && !plantilla.campos && !plantilla.ajuste_pdf){
      const id=revision;ocupado=true;pintar();
      try{const response=await API.req(endpoint+"/archivo",{cache:"no-store"});if(!response.ok)throw Error("Adjunta de nuevo el archivo original para mostrarlo.");const file=new File([await response.blob()],plantilla.nombre);if(vigente() && id===revision)await cargar(file,true);}
      catch(e){fallo(e,id);terminar(id);}
    }
    return modal;
  }
  return {abrir};
})();

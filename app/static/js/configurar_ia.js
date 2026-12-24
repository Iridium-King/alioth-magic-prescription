async function abrirModalIA(panel=openModal){
  const perfil=API.perfil,base="/api/ai/keys";
  const otro=perfil==="personal"?"Trabajo":"Personal";
  const bd=panel("IA",`<section class="ia-config">
    <div class="ia-aviso"><strong>Privacidad y respaldo</strong>
      <p>Revisa el texto filtrado antes de enviarlo. Los filtros pueden omitir identificadores. Usa únicamente servicios autorizados.</p>
      <p>La prioridad 1 va primero. Si falla, se prueban sus modelos alternativos y las otras claves activas del mismo proveedor. Para pasar a otro proveedor debes habilitarlo como respaldo.</p>
    </div>
    <section class="arm-card"><h4>Agregar clave</h4>
      <div class="ia-fila"><label>Proveedor<select id="iaProv"></select></label>
        <label>API key<input id="iaKey" type="password" autocomplete="new-password" placeholder="Clave privada"></label></div>
      <div class="ia-fila"><label>Modelo<input type="text" id="iaMod" placeholder="Opcional al guardar" autocomplete="off"></label>
      <label>Prioridad<input id="iaPrioridad" type="number" min="1" required value="1"></label></div>
      <label class="arm-check ia-compartir" hidden><input type="checkbox" id="iaCompartir"> Compartir con ${otro}</label>
      <small>Puedes guardar varias claves por proveedor. Se guardan inactivas en la base local de este perfil. Consultar modelos y probar requieren conexión. La prueba usa texto ficticio y puede consumir saldo.</small>
      <small id="iaNotaCompartir" hidden>Las claves compartidas llegan inactivas. Cada perfil elige sus modelos, prioridad y respaldo.</small>
      <button class="btn btn-primary btn-sm" id="iaAdd" type="button">Guardar clave</button>
    </section>
    <h3>Claves del perfil</h3><div id="iaClaves">Cargando…</div></section>`,
    '<button type="button" class="btn" onclick="closeModal()">Cerrar</button>');
  const $=s=>bd.querySelector(s),lista=$("#iaClaves"),vigente=()=>bd.isConnected && API.perfil===perfil;
  async function mostrar(abrir){
    const {proveedores,keys,compartir_entre_perfiles:puedeCompartir}=await API.get(base);
    if(!vigente())return;
    if(!proveedores)throw Error("Reinicia el recetario para actualizar los proveedores.");
    $("#iaCompartir").parentElement.hidden=!puedeCompartir;
    $("#iaNotaCompartir").hidden=!puedeCompartir;
    if(!puedeCompartir){
      $("#iaNotaCompartir").hidden=false;
      $("#iaNotaCompartir").textContent="Reinicia el recetario para habilitar las claves compartidas.";
    }
    const previo=$("#iaProv").value;
    $("#iaProv").replaceChildren(...Object.entries(proveedores).map(([k,n])=>new Option(n,k)));
    if(previo)$("#iaProv").value=previo;
    $("#iaPrioridad").value=1+Math.max(0,...keys.map(k=>k.prioridad));
    lista.innerHTML=keys.map(k=>`<details class="arm-card" data-clave="${k.id}" data-compartida="${Number(k.compartida||0)}" ${k.id===abrir?"open":""}>
      <summary><strong>${escHtml(proveedores[k.provider])} · ${escHtml(k.preview)}</strong> <span>${k.activa?"Activa":"Inactiva"} · Prioridad ${k.prioridad}</span>
        <small>${escHtml(k.modelo||"Sin modelo seleccionado")}</small>
        ${k.compartida?`<b class="ia-origen">Compartida ${k.recibida?"desde":"con"} ${otro}</b>`:""}</summary>
      <div class="ia-datos">
        <div class="ia-fila"><label>Modelo principal<input type="text" data-modelo autocomplete="off" list="modelos-${k.id}" value="${escHtml(k.modelo)}"><datalist id="modelos-${k.id}"></datalist></label>
          <label>Prioridad<input type="number" data-prioridad min="1" required value="${k.prioridad}"></label></div>
        <label>Modelos alternativos, separados por coma<input type="text" data-alternos autocomplete="off" value="${escHtml(k.alternos)}"></label>
        <div class="ia-botones"><button class="btn btn-sm" data-op="listar">Consultar modelos</button>
          <button class="btn btn-sm" data-op="probar">Probar clave y modelo</button></div>
        <select hidden data-catalogo aria-label="Elegir modelo principal del catálogo"></select>
        <small role="status" data-estado></small>
        <label class="arm-check"><input type="checkbox" data-activa ${k.activa?"checked":""}> Activar clave</label>
        <label class="arm-check"><input type="checkbox" data-respaldo ${k.respaldo?"checked":""}> Permitir como respaldo de otro proveedor</label>
        ${k.recibida?`<small class="ia-compartir">La clave pertenece a ${otro}. Tus ajustes solo se aplican a este perfil. Para dejar de usarla, desmarca «Activar clave» y guarda.</small>`:
          puedeCompartir?`<label class="arm-check ia-compartir"><input type="checkbox" data-compartir ${k.compartida?"checked":""}> Compartir con ${otro}</label>`:""}
        <div class="ia-botones"><button class="btn btn-primary btn-sm" data-op="guardar">Guardar ajustes</button>
          ${k.recibida?"":'<button class="btn btn-sm" data-op="borrar">Eliminar clave</button>'}</div>
      </div></details>`).join("") || "<small>No hay claves guardadas. El catálogo local está disponible.</small>";
  }
  $("#iaAdd").onclick=async e=>{
    const b=e.currentTarget;
    if(!$("#iaKey").value.trim() || !$("#iaPrioridad").reportValidity())return toast("Revisa la clave y la prioridad.","warn");
    b.disabled=true;
    try{
      const r=await API.post(base,{provider:$("#iaProv").value,modelo:$("#iaMod").value.trim(),prioridad:Number($("#iaPrioridad").value),api_key:$("#iaKey").value.trim(),activa:false,compartir:$("#iaCompartir").checked});
      $("#iaKey").value=$("#iaMod").value="";
      $("#iaCompartir").checked=false;
      if(!vigente())return;
      await mostrar(r.id);
      lista.querySelector("details[open]")?.scrollIntoView({block:"nearest"});
      toast("Clave guardada. Selecciona el modelo, pruébalo y activa la clave.");
    }catch(e){toast(e.message,"err");}finally{b.disabled=false;}
  };
  lista.onclick=async e=>{
    const boton=e.target.closest("[data-op]");
    if(!boton || !vigente())return;
    const fila=boton.closest("details"),q=k=>fila.querySelector("[data-"+k+"]"),estado=q("estado"),url=base+"/"+fila.dataset.clave;
    const modelo=q("modelo").value.trim(),op=boton.dataset.op;
    const compartida=fila.dataset.compartida==="1",compartir=q("compartir")?.checked;
    if(op==="borrar" && !confirm(compartida?"¿Eliminar la clave? "+otro+" también perderá el acceso.":"¿Eliminar esta clave del perfil?"))return;
    if(op==="guardar" && !q("prioridad").reportValidity())return;
    if(op==="guardar" && compartida && compartir===false && !confirm("¿Dejar de compartir con "+otro+"? Se retirará el acceso y se borrarán sus ajustes para esta clave."))return;
    estado.textContent="Procesando…";
    fila.inert=true;
    try{
      if(op==="borrar"){await API.del(url);fila.remove();toast("Clave eliminada");return;}
      if(op==="listar"){
        const {modelos,retirados}=await API.post(url+"/modelos",{});
        fila.querySelector("datalist").replaceChildren(...modelos.map(n=>new Option(n,n)));
        const catalogo=q("catalogo");
        catalogo.replaceChildren(new Option("Elegir modelo principal…",""),...modelos.map(n=>new Option(n,n)));
        catalogo.hidden=!modelos.length;
        catalogo.onchange=()=>{
          if(!catalogo.value)return;
          q("modelo").value=catalogo.value;
          estado.textContent="Prueba el modelo y guarda los ajustes para usarlo.";
        };
        estado.textContent=modelos.length+" modelos en la lista. También puedes escribir un ID nuevo."+
          (modelo&&!modelos.includes(modelo)?" El modelo actual "+(retirados.includes(modelo)?"figura como retirado.":"no figura en el catálogo. Comprueba su disponibilidad."):"");
        return;
      }
      if(op==="probar"){
        if(!modelo)throw Error("Escribe o selecciona un modelo.");
        const res=await API.post(url+"/probar",{modelo});
        estado.textContent=modelo+" · "+res.estado;
        return;
      }
      await API.put(url,{modelo,compartir,alternos:q("alternos").value,prioridad:Number(q("prioridad").value),activa:q("activa").checked,respaldo:q("respaldo").checked},perfil);
      if(vigente()){await mostrar(Number(fila.dataset.clave));toast(compartir&&!compartida?"Clave compartida. Actívala en "+otro+" cuando quieras usarla.":"Ajustes de IA guardados");}
    }catch(e){estado.textContent=e.message;}finally{fila.inert=false;}
  };
  try{await mostrar();}catch(e){lista.textContent=e.message;$("#iaAdd").disabled=true;}
}

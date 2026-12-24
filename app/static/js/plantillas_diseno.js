window.PlantillasDiseno = (() => {
  function montar(panel,{perfil,capturar,cargar,validar}){
    const url="/api/armador/plantillas";
    const vigente=()=>panel.isConnected && API.perfil===perfil;
    const $=k=>panel.querySelector(k);
    panel.innerHTML=`<section class="arm-card">
      <h4>Guardar una plantilla</h4>
      <label>Nombre<input type="text" id="armNombre" autocomplete="off" placeholder="Ej. Consulta general"></label>
      <button class="btn btn-primary btn-sm" id="armNueva" type="button">${uiIcon("save")} Guardar como nueva</button>
      <small>Incluye los diseños de receta y resumen, los logos y la marca de agua. Guarda también la firma y los datos del médico. El archivo importado y el destino del QR se mantienen por separado.</small>
    </section>
    <section class="arm-card"><h4>Mis plantillas · ${perfil==="trabajo"?"Trabajo":"Personal"}</h4>
      <div id="armLista"></div>
      <button class="btn btn-sm" id="armDeshacer" type="button" hidden>Volver al diseño anterior</button>
      <small role="status" id="armEstado"></small>
    </section>`;
    const nombre=$("#armNombre"),estado=$("#armEstado"),lista=$("#armLista"),volver=$("#armDeshacer");
    let items=[],anterior,seleccion,ocupado=false;
    function mostrar(){
      lista.innerHTML=items.length?items.map(item=>`<div class="arm-ficha-plantilla" data-id="${item.id}">
        <strong>${escHtml(item.nombre)}</strong>
        <div><button type="button" class="btn btn-xs" data-accion="usar" aria-pressed="${seleccion===item.id}">Cargar</button>
        <button type="button" class="btn btn-xs" data-accion="actualizar">Actualizar</button>
        <button type="button" class="btn btn-xs" data-accion="borrar" aria-label="Eliminar plantilla" title="Eliminar plantilla">${uiIcon("trash")}</button></div>
      </div>`).join(""):"<small>Todavía no has guardado plantillas en este perfil.</small>";
      volver.hidden=!anterior;
    }
    async function operar(fn){
      if(ocupado || !vigente())return;
      ocupado=true;
      panel.inert=true;
      estado.textContent="Procesando…";
      try{await fn();}
      catch(e){estado.textContent=e.message;toast(e.message,"err");}
      finally{ocupado=false;panel.inert=false;}
    }
    async function guardar(item){
      const texto=item?.nombre || nombre.value.trim();
      if(!texto){nombre.focus();return toast("Escribe el nombre de la plantilla.","warn");}
      if(item && !confirm("¿Reemplazar «"+texto+"» con el diseño de la vista previa?"))return;
      const copia=capturar(true);
      await operar(async()=>{
        await validar();
        if(!vigente())return;
        const body={nombre:texto,...copia};
        const r=item?await API.put(url+"/"+item.id,body,perfil):await API.post(url,body);
        if(!vigente())return;
        items=items.filter(row=>row.id!==r.id);
        items.unshift(r);
        nombre.value="";
        mostrar();
        estado.textContent="Plantilla guardada. Pulsa Guardar diseño para usar la vista previa en tus recetas.";
        toast("Plantilla guardada");
      });
    }
    $("#armNueva").onclick=()=>guardar();
    nombre.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();guardar();}};
    volver.onclick=()=>{
      cargar(anterior);
      anterior=null;seleccion=null;
      estado.textContent="Diseño anterior recuperado.";
      mostrar();
    };
    lista.onclick=e=>{
      const btn=e.target.closest("[data-accion]");
      if(!btn)return;
      const item=items.find(r=>r.id===Number(btn.closest("[data-id]").dataset.id));
      const accion=btn.dataset.accion, ruta=url+"/"+item.id;
      if(accion==="actualizar")return guardar(item);
      if(accion==="borrar" && !confirm("¿Eliminar la plantilla «"+item.nombre+"»? El diseño activo se conservará."))return;
      operar(async()=>{
        if(accion==="borrar"){
          await API.del(ruta);
          items=items.filter(r=>r.id!==item.id);
          estado.textContent="Plantilla eliminada.";
        }else{
          const diseno=await API.req(ruta,{cache:"no-store"});
          if(!vigente())return;
          anterior=capturar(false);
          cargar(diseno);
          seleccion=item.id;
          estado.textContent="Vista previa de «"+item.nombre+"». Pulsa Guardar diseño para aplicarla.";
        }
        mostrar();
      });
    };
    return {
      listar:()=>operar(async()=>{
        const r=await API.get(url);
        if(!Array.isArray(r))throw Error("Reinicia el recetario para activar las plantillas.");
        items=r;mostrar();
        if(!anterior)estado.textContent="";
      }),
      aplicado(){anterior=null;seleccion=null;estado.textContent="";mostrar();}
    };
  }
  return {montar};
})();

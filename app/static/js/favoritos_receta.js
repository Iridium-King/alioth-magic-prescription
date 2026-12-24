window.FavoritosReceta=(()=>{
  const url="/api/favoritos";
  const normal=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
  const campos=["medicamento","dosis","via","frecuencia","duracion","cantidad"];
  const mismaPauta=(a,b)=>campos.every(k=>normal(a[k])===normal(b[k]));
  const mismaFrase=(a,b)=>a.seccion===b.seccion && a.texto.trim()===b.texto.trim();

  function montar(body,{vigente,paciente,items,agregar}){
    const box=body.querySelector("#rxFavoritos");
    box.innerHTML=`<div class="rx-fav-pautas"></div>
      <section class="rx-fav-alerta" hidden><div role="status"></div>
        <label class="arm-check"><input type="checkbox"> Revisé la pauta, las alergias y las interacciones para este paciente.</label></section>`;
    const alerta=box.querySelector("section"),estado=alerta.querySelector("div"),confirmado=alerta.querySelector("input");
    let version=0,pendiente=false,huella="";
    const pautas={url,datos:[],version:0},frases={url:"/api/favoritos-cuidados",datos:[],version:0};
    const menus=[],estrellas=new WeakMap();

    function refrescar(){
      for(const pintar of menus)pintar();
      document.querySelectorAll(".rx-estrella").forEach(b=>estrellas.get(b)?.());
    }
    async function cargar(grupo){
      const turno=++grupo.version;
      try{
        const datos=await API.get(grupo.url);
        if(!Array.isArray(datos))throw Error("No se pudieron consultar los favoritos.");
        if(!vigente() || turno!==grupo.version)return;
        grupo.datos=datos;grupo.error="";
      }catch(e){
        if(!vigente() || turno!==grupo.version)return;
        grupo.error=e.message;
      }
      refrescar();
    }
    async function quitar(grupo,m){
      if(!vigente() || !confirm("¿Quitar de favoritos "+(m.medicamento || "este texto")+"? Se conservará en la receta."))return;
      try{
        await API.del(grupo.url+"/"+m.id);
        if(!vigente())return;
        grupo.version++;
        grupo.datos=grupo.datos.filter(f=>f.id!==m.id);
        refrescar();
      }catch(e){if(vigente())toast(e.message,"err");}
    }
    function vincular(b,leer,seccion=""){
      const grupo=seccion?frases:pautas;
      const coincide=seccion?mismaFrase:mismaPauta;
      const datos=()=>{
        if(seccion)return {seccion,texto:leer().trim()};
        const m=leer();
        return m && Object.fromEntries(campos.map(k=>[k,m[k]||""]));
      };
      const etiqueta=seccion==="indicaciones"?"indicación":seccion?"recomendación":"pauta";
      b.classList.add("rx-estrella");
      let guardando=false;
      const actualizar=()=>{
        const m=datos();
        const activa=!!m && grupo.datos.some(f=>coincide(f,m));
        b.setAttribute("aria-pressed",String(activa));
        b.disabled=guardando || activa || !!(seccion && !m.texto);
        b.title=activa?"Guardada en favoritos":"Guardar "+etiqueta+" en favoritos";
        b.setAttribute("aria-label",b.title);
        b.textContent=(activa?"★":"☆")+(b.id==="rhFavorito"?(activa?" Guardada":" Guardar pauta"):"");
      };
      estrellas.set(b,actualizar);
      b.onclick=async()=>{
        const m=datos();
        if(!vigente() || guardando || b.disabled)return;
        if(!m)return toast("Selecciona primero un medicamento.","warn");
        guardando=true;actualizar();
        try{
          const nuevo=await API.post(grupo.url,m);
          if(!vigente())return;
          grupo.datos=[nuevo,...grupo.datos.filter(f=>f.id!==nuevo.id)];
          grupo.error="";
          refrescar();
          toast(seccion?"Texto guardado en favoritos.":"Medicamento y pauta guardados sin notas del paciente.");
          cargar(grupo);
        }catch(e){
          if(vigente()){toast(e.message,"err");cargar(grupo);}
        }finally{
          guardando=false;
          if(b.isConnected && vigente())actualizar();
        }
      };
      actualizar();
      return actualizar;
    }

    function menu(nodo,seccion,insertar){
      const grupo=seccion?frases:pautas;
      nodo.innerHTML=`<details><summary>★ Favoritos <span></span></summary>
        <input type="search" placeholder="Buscar ${seccion || "medicamento o dosis"}" aria-label="Buscar favoritos" autocomplete="off">
        <div class="rx-fav-lista"></div></details>`;
      const panel=nodo.querySelector("details"),lista=nodo.querySelector(".rx-fav-lista");
      const buscar=nodo.querySelector("input"),contador=nodo.querySelector("summary span");
      const pintar=()=>{
        const datos=grupo.datos.filter(f=>!seccion || f.seccion===seccion);
        contador.textContent=datos.length?"("+datos.length+")":"";
        if(!panel.open)return;
        const texto=normal(buscar.value);
        lista.innerHTML=datos.map(m=>{
          const pauta=seccion?"":[m.dosis,m.via,m.frecuencia,m.duracion,m.cantidad].filter(Boolean).join(" · ");
          const titulo=seccion?m.texto:m.medicamento;
          if(!normal(titulo+" "+pauta).includes(texto))return "";
          return `<div><button type="button" data-fav-agregar="${m.id}"><strong>+ ${escHtml(titulo)}</strong>${pauta?`<small>${escHtml(pauta)}</small>`:""}</button>
            <button type="button" class="btn btn-xs" data-fav-borrar="${m.id}" aria-label="Quitar de favoritos">${uiIcon("trash")}</button></div>`;
        }).join("") || `<small>${escHtml(grupo.error || (datos.length?"Sin coincidencias.":"Pulsa ☆ junto a la línea que quieras guardar."))}</small>`;
      };
      menus.push(pintar);
      panel.ontoggle=()=>{if(panel.open){pintar();cargar(grupo);buscar.focus({preventScroll:true});}};
      buscar.oninput=pintar;
      lista.onclick=e=>{
        const btn=e.target.closest("button");
        if(!btn || !vigente())return;
        const {favAgregar,favBorrar}=btn.dataset;
        const m=grupo.datos.find(f=>f.id===Number(favAgregar||favBorrar));
        if(!m)return;
        if(favBorrar)return quitar(grupo,m);
        if(insertar(m)===false)return;
        buscar.value="";panel.open=false;
      };
    }
    menu(box.querySelector(".rx-fav-pautas"),"",m=>{
      if(items().some(a=>mismaPauta(a,m))){
        toast("Esta pauta ya está en la receta.","warn");return false;
      }
      const {id,...copia}=m;
      copia.posologia=[RecetarioHelper.conVerbo(m.dosis,m.via),"VÍA "+m.via,m.frecuencia,m.duracion].filter(Boolean).join(" ");
      agregar({...copia,desdeFavorito:true});
    });
    function vincularTexto(campo,seccion,leer=()=>campo.value){
      const b=document.createElement("button");
      b.type="button";b.className="btn btn-xs";
      campo.after(b);
      const actualizar=vincular(b,leer,seccion);
      campo.addEventListener("input",actualizar);
      return actualizar;
    }
    function sugerencias(lista,seccion){
      const originales=[...lista.options].map(o=>o.value);
      menus.push(()=>{
        const elegidas=frases.datos.filter(f=>f.seccion===seccion).map(f=>f.texto);
        lista.replaceChildren(...Array.from(new Set([...elegidas,...originales]),v=>new Option(elegidas.includes(v)?"★ Favorito":v,v)));
      });
    }
    cargar(pautas);cargar(frases);
    async function revisar(){
      const meds=items(),p=paciente();
      const clave=JSON.stringify([meds,p.nombre,p.fecha_nacimiento,p.edad_texto,p.sexo,p.peso,p.alergias]);
      if(clave===huella)return;
      huella=clave;
      const actual=++version;
      confirmado.checked=false;
      alerta.hidden=!meds.some(m=>m.desdeFavorito);
      if(alerta.hidden){pendiente=false;return;}
      pendiente=true;confirmado.disabled=true;
      estado.textContent="Revisando los medicamentos del borrador…";
      const avisos=[];
      for(const m of meds){
        const conflicto=RecetarioHelper.detectAllergyConflict(m.medicamento,p.alergias);
        if(conflicto)avisos.push(conflicto);
        if(m.desdeFavorito && !m.duracion)avisos.push("Revisa la duración de "+m.medicamento+".");
      }
      try{
        const r=await API.post("/api/ai/calculos/"+Number(p.id||1)+"/cotejo",
          {medicamentos:meds.map(m=>m.medicamento),alergias:p.alergias||""});
        if(actual!==version || !vigente())return;
        if(!Array.isArray(r.avisos) || !r.catalogo?.vigente)throw Error();
        avisos.push(...r.avisos);
        if(r.no_cubiertos?.length)avisos.push("Sin cobertura local para "+r.no_cubiertos.join(", ")+".");
      }catch{avisos.push("No se completó el cotejo local. Revisa manualmente la lista.");}
      if(actual!==version || !vigente())return;
      estado.innerHTML=`<strong>Revisa la pauta favorita</strong>
        <p>Edad · ${escHtml(p.edad_texto||"Sin registrar")} · Peso · ${escHtml(p.peso||"Sin registrar")}</p>
        <p>La dosis guardada no se recalcula. El cotejo local es parcial.</p>
        ${[...new Set(avisos)].map(s=>`<p role="alert">${escHtml(s)}</p>`).join("")}`;
      pendiente=false;confirmado.disabled=false;
    }
    function validar(){
      if(alerta.hidden || (!pendiente && confirmado.checked))return;
      alerta.scrollIntoView({block:"nearest"});
      throw Error(pendiente?"Espera a que termine el cotejo.":"Confirma que revisaste las pautas favoritas.");
    }
    return {revisar,validar,vincular,vincularTexto,menu,sugerencias};
  }
  return {montar};
})();

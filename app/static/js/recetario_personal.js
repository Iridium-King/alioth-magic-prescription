window.RecetarioPersonal = (() => {
  const endpoint = "/api/auth/receta-plantilla";
  const pxCm = 96 / 2.54;
  const areaBase = {x:8,y:26,w:84,h:56,letra:12};
  const nombresZonas={paciente:"Paciente",edad:"Edad",fecha:"Fecha",tratamiento:"Medicamentos",indicaciones:"Indicaciones",recomendaciones:"Recomendaciones",alarmas:"Signos de alarma"};
  const camposCuidados={indicaciones:"Indicaciones",recomendaciones:"Recomendaciones",alarmas:"Signos de alarma"};
  const datosContacto={direccion:"Dirección",telefono:"Teléfono",correo:"Correo",formacion:"Texto de la franja gris (opcional)"};
  Object.assign(nombresZonas,{logo:"Logotipo",diagnostico:"Diagnóstico",medico:"Médico",cedula:"Cédula",tratamientoJustificante:"Tratamiento del justificante",...datosContacto});
  const separarLineas=texto=>String(texto || "").split(/\r?\n/).map(v=>v.replace(/^\s*(?:[-•*]\s+|\d+[.)]\s+)/,"").trim()).filter(Boolean);
  const posicion=r=>`left:${r.x}%;top:${r.y}%;width:${r.w}%;height:${r.h}%;`;
  const seCruzan=(a,b)=>a.x<b.x+b.w-.01 && b.x<a.x+a.w-.01 && a.y<b.y+b.h-.01 && b.y<a.y+a.h-.01;
  const fondoOriginal=p=>p.imagen ? `<img alt="Plantilla" src="${p.imagen}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:fill">` : p.html || "";
  function disenoDe(p) {
    const base=p?.campos ? p : p?.diseno_sugerido || p,area={...(base?.area || areaBase)};
    return {nativa:Boolean(p?.nativa),area,campos:structuredClone(base?.campos || {paciente:{x:8,y:Math.max(0,area.y-9),w:65,h:4},edad:{x:75,y:Math.max(0,area.y-9),w:17,h:4},fecha:{x:70,y:Math.max(0,area.y-4),w:22,h:4}}),limpiar:structuredClone(base?.limpiar || []),firma:base?.firma===true,estilos:structuredClone(base?.estilos || {}),contacto:{...base?.contacto},renglones:structuredClone(base?.renglones || [])};
  }

  const fondosOriginales=new WeakMap();
  async function limpiarFondo(p,diseno) {
    if(p.imagen)fondosOriginales.set(diseno,p.imagen);
    const excelLimpio=["xlsx","xlsm"].includes(p.formato) && (diseno.renglones.length || diseno.campos.tratamientoJustificante) && !p.ajuste_pdf;
    const {logo,...texto}=diseno.campos;
    const zonas=excelLimpio ? diseno.limpiar : [diseno.area,...Object.values(texto),...diseno.limpiar];
    if(!zonas.length)return fondoOriginal(p);
    const imagenLimpia=async(src,rects)=>{
      const img=new Image();img.src=src;await img.decode();
      const canvas=document.createElement("canvas");canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
      const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(img,0,0);ctx.fillStyle="#fff";
      rects.forEach(r=>{
        const x=Math.max(0,Math.floor(r.x*canvas.width/100)),y=Math.max(0,Math.floor(r.y*canvas.height/100)),w=Math.min(canvas.width-x,Math.ceil(r.w*canvas.width/100)+1),h=Math.min(canvas.height-y,Math.ceil(r.h*canvas.height/100)+1);
        const pixels=ctx.getImageData(x,y,w,h).data,colores=new Map(),paso=Math.max(1,Math.floor(w*h/6000));let elegido=0xffffff,max=0;
        for(let i=0;i<pixels.length;i+=paso*4){const key=pixels[i+3]<230 ? 0xffffff : pixels[i]*65536+pixels[i+1]*256+pixels[i+2],n=(colores.get(key)||0)+1;colores.set(key,n);if(n>max){max=n;elegido=key;}}
        ctx.fillStyle="#"+elegido.toString(16).padStart(6,"0");ctx.fillRect(x,y,w,h);
      });
      return canvas.toDataURL("image/png");
    };
    if (p.imagen) return fondoOriginal({imagen:await imagenLimpia(p.imagen,zonas)});
    const root=document.createElement("div"),ancho=(p.ancho_cm || 21.59)*pxCm,alto=(p.alto_cm || 27.94)*pxCm;
    root.style.cssText=`position:fixed;left:-10000px;top:0;width:${ancho}px;height:${alto}px;font:12pt Arial;opacity:0;pointer-events:none`;
    root.innerHTML=p.html || "";document.body.append(root);
    try {
      await Promise.all([...root.querySelectorAll("img")].map(img=>img.decode()));
      const base=root.getBoundingClientRect();
      const rects=zonas.map(r=>({x:base.x+r.x*ancho/100,y:base.y+r.y*alto/100,w:r.w*ancho/100,h:r.h*alto/100}));
      const toca=r=>rects.some(z=>seCruzan(z,{x:r.x,y:r.y,w:r.width,h:r.height}));
      const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodos=[];
      while(walker.nextNode())nodos.push(walker.currentNode);
      for (const nodo of nodos) {
        if (!nodo.textContent.trim())continue;
        const range=document.createRange();range.selectNodeContents(nodo);
        if (![...range.getClientRects()].some(toca))continue;
        const texto=nodo.textContent;let limpio="";
        for(let i=0;i<texto.length;i++){range.setStart(nodo,i);range.setEnd(nodo,i+1);limpio+=toca(range.getBoundingClientRect()) ? " " : texto[i];}
        nodo.textContent=limpio;
      }
      for (const img of root.querySelectorAll("img")) {
        const r=img.getBoundingClientRect();
        if (!r.width || !r.height || !toca(r))continue;
        const recortes=rects.filter(z=>seCruzan(z,{x:r.x,y:r.y,w:r.width,h:r.height})).map(z=>({x:Math.max(0,z.x-r.x)/r.width*100,y:Math.max(0,z.y-r.y)/r.height*100,w:(Math.min(r.right,z.x+z.w)-Math.max(r.x,z.x))/r.width*100,h:(Math.min(r.bottom,z.y+z.h)-Math.max(r.y,z.y))/r.height*100}));
        img.src=await imagenLimpia(img.src,recortes);
      }
      return root.innerHTML+zonas.map(r=>`<div style="position:absolute;${posicion(r)}background:white"></div>`).join("");
    } finally {root.remove();}
  }

  function cuidadosDeNota(texto) {
    const cuidados={indicaciones:[],recomendaciones:[],alarmas:[]};
    let campo="";
    for (const linea of String(texto || "").split(/\r?\n/)) {
      const titulo=linea.match(/^\s*(INDICACIONES(?: GENERALES)?|RECOMENDACIONES(?: GENERALES)?|(?:SIGNOS|DATOS) DE ALARMA)\s*:\s*(.*)$/i);
      if (titulo) {
        campo=/^INDICACIONES/i.test(titulo[1]) ? "indicaciones" : /^RECOMENDACIONES/i.test(titulo[1]) ? "recomendaciones" : "alarmas";
        if (titulo[2].trim()) cuidados[campo].push(titulo[2].trim());
      } else if (/^\s*[A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ\s/]{2,}:/.test(linea)) campo="";
      else if (campo && linea.trim()) cuidados[campo].push(linea.trim());
    }
    return Object.fromEntries(Object.entries(cuidados).map(([key,lineas])=>[key,lineas.join("\n")]));
  }

  function dividirCuidados(el,cabe){
    const texto=el.textContent;
    // Conservar las viñetas completas salvo que una sola exceda toda la sección.
    for(const sep of ["\n"," ",""]){
      const partes=sep?texto.split(sep):Array.from(texto);
      let inicio=0,fin=partes.length;
      while(fin-inicio>1){
        const mitad=Math.floor((inicio+fin)/2);
        el.textContent=partes.slice(0,mitad).join(sep);
        if(cabe())inicio=mitad;else fin=mitad;
      }
      if(inicio){
        el.textContent=partes.slice(0,inicio).join(sep);
        return partes.slice(inicio).join(sep);
      }
    }
    el.textContent=texto;
  }
  function ajustarTexto(el,clave,pt,resto){
    const cabe=()=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1;
    const cuidado=resto && camposCuidados[clave];
    if(cuidado && !cabe())el.style.setProperty("--rx-interlineado","1.2");
    const min=datosContacto[clave]?6:8;
    while(pt>min && !cabe()){pt-=.5;el.style.fontSize=pt+"pt";}
    if(cuidado && !cabe())resto[clave]=dividirCuidados(el,cabe);
    if(!cabe())throw Object.assign(Error("El texto de "+(nombresZonas[clave] || "medicamentos")+" no cabe en la plantilla."),{renglon:["medicamento","dosis","duracion"].includes(clave)});
  }
  function escribir(root,rect,texto,estilo,alineacion,clave,resto,cfg,recomendaciones){
    const el=document.createElement("div");
    el.dataset.rxImpreso=clave;
    const pt=estilo.letra;
    el.className="rx-dato-"+clave;
    el.style.cssText=`position:absolute;${posicion(rect)}box-sizing:border-box;padding:0 2pt;overflow:hidden;overflow-wrap:anywhere;white-space:pre-wrap;text-align:${alineacion};font:${estilo.cursiva?"italic ":""}${estilo.negrita?"700 ":""}${pt}pt/1.1 Arial;color:${estilo.color || "#111"}`;
    root.append(el);
    if(recomendaciones){
      const cabe=()=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1;
      const bloques=[];
      for(const [k,valor] of [["indicaciones",texto],["recomendaciones",recomendaciones]]){
        if(!valor)continue;
        if(resto?.indicaciones){resto.recomendaciones=valor;break;}
        const linea=document.createElement("div");
        linea.textContent=valor;
        el.append(linea);
        const tamBase=TipografiaReceta.aplicar(linea,cfg,k,"texto",pt);
        bloques.push({k,valor,linea,tamBase});
      }
      if(!bloques.length)return;
      // Ajusta el tamaño de fuente de TODAS las indicaciones/recomendaciones juntas de forma uniforme.
      let tam=Math.min(...bloques.map(b=>b.tamBase));
      const aplicarTam=t=>bloques.forEach(b=>{b.linea.style.fontSize=t+"pt";});
      aplicarTam(tam);
      if(!cabe())el.style.setProperty("--rx-interlineado","1.2");
      while(tam>8 && !cabe()){tam-=.5;aplicarTam(tam);}
      if(!cabe() && resto){
        for(let i=bloques.length-1;i>=0 && !cabe();i--){
          const {k,valor,linea}=bloques[i];
          const pendiente=dividirCuidados(linea,cabe);
          if(pendiente)resto[k]=pendiente;
          else if(linea.previousElementSibling){linea.remove();resto[k]=valor;}
        }
      }
      if(!cabe())throw Error("El texto de "+nombresZonas[bloques[0].k]+" no cabe en la plantilla.");
      return;
    }
    el.textContent=texto || "";
    ajustarTexto(el,clave,TipografiaReceta.aplicar(el,cfg,clave,"texto",pt),resto);
    if(!camposCuidados[clave] && clave!=="tratamientoJustificante")el.style.alignContent="center";
  }
  function firmaPrivada(panel,vigente,cambio){
    const url="/api/auth/firma-receta";
    panel.innerHTML=`<strong>Firma personal</strong>
      <div class="branding-slot-preview"><img data-firma-img hidden alt="Firma personal"><span data-firma-vacio>Sin firma guardada</span></div>
      <small role="status">Consultando firma…</small>
      <div class="rx-upload-bar">
        <input type="file" accept="image/png,image/jpeg,image/webp" hidden>
        <button type="button" class="btn btn-soft" disabled>Subir firma</button>
        <button type="button" class="btn" hidden>Quitar firma</button>
      </div><small>PNG, JPG o WebP. Disponible para Receta, Receta firmada y Justificante.</small>`;
    const input=panel.querySelector("input"),estado=panel.querySelector("[role=status]");
    const img=panel.querySelector("[data-firma-img]"),vacio=panel.querySelector("[data-firma-vacio]");
    const [subir,quitar]=panel.querySelectorAll("button");
    const activo=()=>vigente() && panel.contains(input);
    const actualizar=async (metodo,archivo)=>{
      if(!activo())return;
      subir.disabled=quitar.disabled=true;
      try{
        let form;
        if(archivo){
          form=new FormData();form.append("file",archivo);
        }
        const {firma=""}=await API[metodo](url,form);
        if(!activo())return;
        img.hidden=quitar.hidden=!firma;
        vacio.hidden=Boolean(firma);
        if(firma)img.src=firma;else img.removeAttribute("src");
        estado.textContent=firma?"Firma guardada y lista para usar.":"Sube una imagen de tu firma para usarla en tus recetas.";
        subir.textContent=firma?"Cambiar firma":"Subir firma";
        cambio(firma);
      }catch(e){if(activo())estado.textContent=e.message;}
      finally{if(activo())subir.disabled=quitar.disabled=false;}
    };
    subir.onclick=()=>input.click();
    input.onchange=()=>{if(input.files[0])actualizar("post",input.files[0]);input.value="";};
    quitar.onclick=()=>actualizar("del");
    actualizar("get");
  }

  function marcoReceta(root,d,valores,{resumen=false,cfg}={}){
    const campos=[["paciente","user",18],["edad","hourglass",13],["diagnostico","stethoscope",11],["fecha","calendar",13.5]].filter(([k])=>!cfg.ocultar?.[k]);
    const bandas=resumen
      ? [["resumen","Resumen clínico","file",d.area.y],
          ["tratamiento","Tratamiento","pill",d.campos.tratamientoJustificante?.y],
          ["recomendaciones","Recomendaciones","clipboard",d.campos.recomendaciones?.y]]
      : [["medicamentos","Medicamentos","pill",d.area.y],
          [valores.soloRecomendaciones?"recomendaciones":"indicaciones",valores.soloRecomendaciones?"Recomendaciones":"Indicaciones","clipboard",d.campos.indicaciones.y],
          ["alarmas","Signos de alarma","alert",d.campos.alarmas.y]];
    const visibles=bandas.filter(([k,,,y])=>y!=null && !cfg.ocultar?.[k]);
    const marco=document.createElement("div");
    marco.className="rx-b3"+(resumen?" rx-b3-resumen":"");
    marco.innerHTML='<div class="rx-ficha">'+campos.map(([k,icono,pt])=>
      '<div class="rx-id-'+k+'">'+uiIcon(icono)+'<span>'+nombresZonas[k]+'</span><b data-rx-impreso="'+k+'" style="font-size:'+pt+'pt">'+escHtml(String(valores[k]??""))+'</b></div>').join("")+'</div>'+
      visibles.map(([,titulo,icono,y])=>'<div class="rx-banda rx-banda-'+icono+'" style="top:'+(y-3.08)+'%">'+uiIcon(icono)+titulo+'</div>').join("")+
      '<div class="rx-raya-firma"></div>';
    root.append(marco);
    marco.querySelectorAll(".rx-banda").forEach((el,i)=>{
      const k=visibles[i][0];
      Armador.pintar(el,cfg,k);
      TipografiaReceta.aplicar(el,cfg,k,"titulo");
      TipografiaReceta.ajustar(el);
    });
    const ficha=marco.querySelector(".rx-ficha");
    if(cfg.mostrarSexo && valores.sexo){
      const edad=ficha.querySelector(".rx-id-edad");
      const grupo=document.createElement("div");
      grupo.className="rx-id-edad rx-edad-sexo";
      edad.replaceWith(grupo);
      edad.className="rx-dato-edad-ficha";
      grupo.append(edad);
      grupo.insertAdjacentHTML("beforeend",'<div class="rx-id-sexo"><span>Sexo</span><b data-rx-impreso="sexo">'+escHtml(valores.sexo)+'</b></div>');
      campos.push(["sexo",null,11]);
    }
    const celdaFicha=k=>ficha.querySelector('[data-rx-impreso="'+k+'"]').parentElement;
    if(cfg.ocultar?.diagnostico)ficha.classList.add("arm-sin-dx");
    for(const [k] of campos){
      if(!cfg.colores?.[k])continue;
      const celda=celdaFicha(k);
      Armador.pintar(celda,cfg,k);
      for(const texto of celda.querySelectorAll("span,b"))texto.style.color="inherit";
    }
    Armador.ficha(root,cfg,valores.mediciones,ficha);
    const {telefono,correo,formacion}=d.campos;
    const pieCompleto=cfg.imagenPie?.modo==="completo";
    if(telefono && correo && !pieCompleto && !cfg.ocultar?.contacto && !cfg.colores?.contacto){
      const contacto=document.createElement("div");
      contacto.className="rx-contacto"+(d.nativa?" arm-contacto":"");
      contacto.style.top=telefono.y+"%";
      contacto.style.height=(correo.y+correo.h-telefono.y)+"%";
      if(resumen)contacto.style.right="2.45%";
      marco.append(contacto);
    }
    if(resumen && correo && formacion && !pieCompleto){
      const ley=document.createElement("div");
      ley.className="rx-leyenda-resumen";
      const top=correo.y+correo.h;
      const h=Math.max(1.4,formacion.y-top);
      ley.style.top=top+"%";
      ley.style.height=h+"%";
      ley.textContent="Se expide el siguiente documento a petición del consultante para fines que al interesado convengan";
      marco.append(ley);
      TipografiaReceta.aplicar(ley,cfg,"leyenda");
      TipografiaReceta.ajustar(ley);
    }
    for(const [k,,pt] of campos){
      const el=celdaFicha(k).querySelector("b");
      const tam=ficha.classList.contains("arm-compacta") ? (k==="paciente"?14:11) : pt;
      const rotulo=el.previousElementSibling;
      TipografiaReceta.aplicar(rotulo,cfg,k,"titulo");
      TipografiaReceta.ajustar(rotulo,el.parentElement.clientHeight,el.parentElement.clientWidth*.42);
      el.style.fontSize=tam+"pt";
      ajustarTexto(el,k,TipografiaReceta.aplicar(el,cfg,k,"texto",tam));
    }
  }
  let qrActual,qrEjemplo,guardarVisibilidad=Promise.resolve();
  function qrDeFolio(folio,verificacion){
    const ejemplo=folio==="RX-EJEMPLO";
    const previo=ejemplo?qrEjemplo:qrActual;
    const destino=FormatosClinicos.destinoQR(folio,verificacion);
    if(previo?.destino===destino)return previo.html;
    const html=FormatosClinicos.qrFolio(destino);
    if(html){
      if(ejemplo)qrEjemplo={destino,html};
      else qrActual={destino,html};
    }
    return html;
  }
  function identificador(root,folio,cfg,mostrarQR,mostrarFolio,verificacion=AppState.armador?.verificacion){
    if(!folio || !(mostrarQR || mostrarFolio))return;
    const img=mostrarQR?qrDeFolio(folio,verificacion):"";
    if(!img && !mostrarFolio)return;
    const caja=document.createElement("div");
    caja.className="fc-qr"+(!img?" fc-folio-solo":!mostrarFolio?" fc-qr-solo":"");
    if(img)caja.innerHTML=img;
    if(mostrarFolio){
      const texto=document.createElement("b");
      texto.textContent=folio;
      caja.append(texto);
      if(cfg.colores?.folio){
        Armador.pintar(texto,cfg,"folio");
        caja.style.borderColor=cfg.colores.folio;
      }
      TipografiaReceta.aplicar(texto,cfg,"folio");
    }
    root.append(caja);
    const etiqueta=caja.querySelector("b");
    if(etiqueta){
      if(!etiqueta.style.fontSize)etiqueta.style.fontSize="9pt";
      TipografiaReceta.ajustar(etiqueta,img?28:32);
    }
    return caja;
  }
  function pieDePagina(root,d,cfg,b3){
    const {telefono,correo,formacion}=d.campos;
    const completo=cfg.imagenPie?.modo==="completo";
    const sinContacto=completo || cfg.ocultar?.contacto;
    const fondo=cfg.colores?.contacto;
    const campos=[telefono,correo].filter(Boolean);
    const inicio=Math.min(...campos.map(r=>r.y),100);
    const fin=Math.max(...campos.map(r=>r.y+r.h),0);
    if(!completo && (sinContacto || fondo) && campos.length){
      const rects=b3?[{x:0,y:inicio,w:100,h:fin-inicio}]:campos;
      for(const r of rects){
        const franja=document.createElement("div");
        franja.className="arm-base-contacto";
        franja.style.cssText=posicion(r);
        if(!sinContacto){
          const barra=document.createElement("div");
          barra.className="rx-contacto arm-contacto";
          barra.style.backgroundColor=fondo;
          franja.append(barra);
        }
        root.append(franja);
      }
    }
    if(b3 && !d.nativa && telefono && correo){
      const base=root.id==="rxEjemplo"?root.previousElementSibling:root.firstElementChild;
      const imagen=fondosOriginales.get(d) || base?.querySelector('img[alt="Plantilla"]')?.src;
      if(imagen)Armador.distintivo(root,imagen,sinContacto,(inicio+fin)/2);
    }
    if(cfg.imagenPie){
      const reservado=Math.max(d.area.y+d.area.h,...Object.entries(d.campos)
        .filter(([k])=>k!=="formacion" && !(completo && ["telefono","correo"].includes(k)))
        .map(([,r])=>r.y+r.h));
      const desde=completo?Math.min(inicio,formacion?.y ?? 100,90):formacion?.y ?? 95.5;
      const top=Math.max(reservado,desde);
      if(top>99)throw Error("Deja espacio al final de la plantilla para el pie de página.");
      Armador.franja(root,cfg.imagenPie,"Pie de página",top,100-top);
    }
  }
  function imprimirCampos(root,d,medico,datos,logo,firma,folio="",{reservarFirma,resto,mostrarQR=AppState.mostrarQR,mostrarFolio=AppState.mostrarFolio,marcaAgua,config,logo2,verificacion}={}){
    const recursos=!config && AppState.armador?.recursos;
    if(recursos?.logo!=null)logo=recursos.logo;
    if(recursos?.agua!=null)marcaAgua={...recursos,imagen:recursos.agua};
    const {direccion,paciente}=d.campos;
    const alarma=d.campos.alarmas;
    const fechaTxt=datos.fecha || new Date().toLocaleDateString("es-MX");
    const valores={...d.contacto,...datos,medico:[medico.prefijo,medico.nombre].filter(Boolean).join(" "),cedula:medico.cedula?"CÉD. PROF. "+medico.cedula:"",fecha:fechaTxt};
    const b3Receta=d.renglones.length===5 && d.campos.diagnostico && d.campos.indicaciones && alarma &&
      Math.abs(d.area.y-22.4)<.5 && Math.abs(alarma.y-71.1)<.5 && Math.abs(d.campos.medico?.y-83.67)<.5;
    const b3Resumen=Boolean(d.campos.tratamientoJustificante && d.campos.medico && d.campos.cedula && d.campos.diagnostico);
    const b3=b3Receta || b3Resumen;
    const cfg=config || Armador.estilo(Boolean(d.campos.tratamientoJustificante));
    valores.soloRecomendaciones=Boolean(cfg.ocultar?.indicaciones && !d.campos.recomendaciones && valores.recomendaciones);
    if(valores.soloRecomendaciones)valores.indicaciones=valores.recomendaciones;
    const nuevo=d.nativa || cfg.encabezado!=="original" || cfg.imagenEncabezado?.modo==="completo";
    const altoCab=b3?9.8:Math.min(10,...[d.area,...Object.entries(d.campos).filter(([k])=>!["logo","direccion"].includes(k)).map(([,r])=>r)].map(r=>r.y));
    if(nuevo){
      if(altoCab<4)throw Error("Reserva al menos 4 % de espacio arriba para el encabezado.");
      Armador.encabezado(root,cfg,medico,d.contacto,logo,Boolean(d.campos.tratamientoJustificante),altoCab,logo2);
    }else if(logo){
      const zona=d.campos.logo || (direccion && paciente ? {x:0,y:0,w:direccion.x,h:paciente.y*.9} : null);
      if(zona){
        const caja={...zona};
        const borde=b3 && direccion?Math.max(0,direccion.x-11.75):0;
        const limiteY=9.75;
        if(b3 && direccion){
          caja.w=Math.min(caja.w,borde-caja.x);
          caja.h=Math.min(caja.h,limiteY-caja.y);
        }else if(direccion && seCruzan(caja,direccion))caja.w=Math.min(caja.w,direccion.x-caja.x-.6);
        if(caja.w>0 && caja.h>0){
          const img=document.createElement("img");
          img.alt="Logotipo";
          const escala=(cfg.logo?.escala??100)/100;
          const area=document.createElement("div");
          let ajustado=escala>1;
          if(escala>1 && b3 && direccion){
            const ancho=caja.w*escala,alto=caja.h*escala;
            const w=Math.min(ancho,borde),h=Math.min(alto,limiteY);
            caja.x=Math.min(borde-w,Math.max(0,caja.x-(w-caja.w)/2));
            caja.y=Math.min(limiteY-h,Math.max(0,caja.y-(h-caja.h)/2));
            Object.assign(caja,{w,h});
            ajustado=w<ancho || h<alto;
          }
          area.style.cssText=`position:absolute;${posicion(caja)}background:white;display:flex;justify-content:center;align-items:center`;
          const tam=Math.min(1,escala)*100+"%";
          img.style.cssText=`width:${tam};height:${tam};object-fit:contain;padding:2px;box-sizing:border-box;min-width:0;min-height:0`;
          if(ajustado)img.dataset.ajuste="Tamaño ajustado al espacio disponible. Para ampliarlo más, elige otro tema de encabezado.";
          Armador.imagen(img,"logo",logo,cfg);
          area.append(img);
          root.append(area);
        }
      }
    }
    if(!nuevo && cfg.imagenEncabezado){
      const zona=d.campos.logo;
      const x=Math.max(zona?zona.x+zona.w:0,direccion?.x || 0);
      const h=Math.min(altoCab,direccion?.y ?? altoCab);
      if(h<1 || x>95)throw Error("Deja espacio para la imagen del título en la plantilla.");
      Armador.franja(root,cfg.imagenEncabezado,"Título",0,h,x,100-x);
    }
    const admiteFolio=folio && b3Receta && d.campos.medico && d.campos.cedula &&
      [d.campos.medico,d.campos.cedula].every(r=>r.x+r.w<=84) && alarma.y<=76;
    const margenFirma=reservarFirma ? 28 : 16.5;
    if(b3){
      marcoReceta(root,d,valores,{resumen:b3Resumen,cfg});
      const raya=root.querySelector(".rx-raya-firma");
      raya.style.insetInline=margenFirma+"%";
      if(b3Resumen){
        raya.style.top=(d.campos.cedula.y - 0.12)+"%";
      }
    }
    if(!b3)Armador.ficha(root,cfg,datos.mediciones);
    pieDePagina(root,d,cfg,b3);
    Armador.marca(root,cfg,marcaAgua ?? AppState.marcaAgua);
    if(firma && d.campos.medico){
      const rectFirma = b3Resumen
        ? {x:30, y:Math.max(0, d.campos.medico.y - 7.5), w:40, h:8.5}
        : b3Receta
          ? {x:30, y:Math.max(0, d.campos.medico.y - 6.8), w:40, h:9.2}
          : alarma
            ? {x:65, y:alarma.y, w:32, h:d.campos.medico.y - alarma.y}
            : {x:30, y:Math.max(0, d.campos.medico.y - 8), w:40, h:7.5};
      if(b3)rectFirma.h=Math.min(rectFirma.h,d.campos.medico.y-rectFirma.y);
      Armador.firma(root,cfg,firma,rectFirma);
    }else if(firma && cfg.posFirma)Armador.firma(root,cfg,firma);
    const sello=admiteFolio && identificador(root,folio,cfg,mostrarQR,mostrarFolio,verificacion);
    const limiteAlarmas=sello && mostrarQR ? 84 : b3Receta ? 97 : 100;
    for(const [k,r] of Object.entries(d.campos)){
      const contacto=k==="telefono" || k==="correo";
      if(contacto && (cfg.ocultar?.contacto || cfg.imagenPie?.modo==="completo"))continue;
      if(k==="formacion" && cfg.imagenPie)continue;
      if(cfg.ocultar?.[k] && !(k==="indicaciones" && valores.soloRecomendaciones))continue;
      if(k==="logo" || (nuevo && k==="direccion") || (b3 && ["paciente","edad","diagnostico","fecha"].includes(k)))continue;
      if(b3 && (k==="medico" || k==="cedula")){
        const zonaFirma=b3Resumen
          ? (k==="medico" ? {y:d.campos.medico.y,h:d.campos.medico.h} : {y:d.campos.cedula.y,h:d.campos.cedula.h})
          : (k==="medico" ? {y:83.67,h:3.45} : {y:87.5,h:2});
        escribir(root,{...zonaFirma,x:margenFirma,w:100-2*margenFirma},valores[k],{letra:k==="medico"?21:12,negrita:true,color:"#000"},"center",k,null,cfg);
        continue;
      }
      const align=camposCuidados[k] || k==="diagnostico" || k==="tratamientoJustificante" ? "left" : ["medico","cedula","telefono","correo","formacion"].includes(k)?"center":"right";
      const caja=k!=="alarmas" ? r : b3Receta
        ? {...r,w:limiteAlarmas-r.x,h:reservarFirma ? 77.3-r.y : r.h}
        : {...r,w:Math.min(r.w,limiteAlarmas-r.x)};
      const estilo=d.estilos[k]?{...d.estilos[k]}:{letra:d.area.letra,negrita:k==="paciente"};
      if(contacto && b3Resumen)estilo.color="#fff";
      if(contacto && cfg.colores?.contacto)estilo.color=Armador.tinta(cfg.colores.contacto);
      const adicional=k==="indicaciones" && !d.campos.recomendaciones && !valores.soloRecomendaciones && valores.recomendaciones;
      escribir(root,caja,valores[k],b3 ? {...estilo,cursiva:false,letra:({indicaciones:11.5,alarmas:11.5,formacion:9,tratamientoJustificante:11,recomendaciones:10.5})[k] || estilo.letra} : estilo,align,k==="indicaciones" && valores.soloRecomendaciones?"recomendaciones":k,resto,cfg,adicional);
    }
  }
  function cerrarEspacios(canvas) {
    const area=canvas.querySelector("[data-rx-lineas]");
    const ocupados=canvas.querySelectorAll(".rx-dato-medicamento,.rx-dato-dosis,.rx-dato-duracion,.rx-numero");
    for (const zona of [area,...canvas.querySelectorAll(".rx-dato-indicaciones,.rx-dato-recomendaciones")]) {
      const caja=zona.getBoundingClientRect();
      if (!caja.height) continue;
      const rango=document.createRange();
      rango.selectNodeContents(zona);
      const limite=Math.max(caja.top, ...Array.from(rango.getClientRects(),r=>r.bottom),
        ...(zona===area ? Array.from(ocupados,el=>el.getBoundingClientRect().bottom) : []));
      if (caja.bottom-limite<9) continue;
      const cierre=document.createElement("div");
      cierre.className="rx-cierre";
      cierre.style.top=((limite-caja.top+4)/caja.height*100)+"%";
      if (caja.bottom-limite>28) cierre.textContent="ESPACIO CANCELADO";
      cierre.setAttribute("aria-hidden","true");
      if (zona===area) zona.style.position="relative";
      zona.append(cierre);
    }
  }
  const normalizarPeriodo=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
  function prepararMedicamento(m){
    let pauta=(m.posologia || "").trim();
    const indicacion=(m.indicacion || "").trim();
    if(!m.indicacionSeparada && indicacion){
      if(!m.dosis && !m.via && !m.frecuencia && !m.duracion && pauta===indicacion)pauta="";
      for(const fin of [`(${indicacion})`,indicacion]){
        if(normalizarPeriodo(pauta).endsWith(" "+normalizarPeriodo(fin))){
          pauta=pauta.slice(0,-fin.length).trimEnd().replace(/\s+[—·]$/,"");
          break;
        }
      }
    }
    if(m.via && /^TOMAR\s*\/\s*APLICAR\b/i.test(pauta))pauta=RecetarioHelper.conVerbo(pauta,m.via);
    return {...m,posologia:pauta,indicacion,indicacionSeparada:true,linea:pauta===m.posologia && !indicacion?m.linea:""};
  }
  function separarPeriodo(m,periodos){
    const pautaRaw=String(m.posologia || [m.dosis,m.via,m.frecuencia].filter(Boolean).join(" · ")).trim();
    const pauta=pautaRaw.replace(/[.]+$/,"").trim();
    let tiempo=String(m.duracion || "").replace(/[.]+$/,"").trim();
    const partes=pauta.split(" — ");
    if(partes.length>1){
      const i=partes.length-(partes.at(-1).startsWith("(")?2:1);
      const periodo=normalizarPeriodo(partes[i]);
      if(periodos.has(periodo) && (!tiempo || periodo===normalizarPeriodo(tiempo))){
        const [duracion]=partes.splice(i,1);
        return [partes.join(" — "),duracion];
      }
    }
    const regexDur=/\s+(?:(?:por|durante)\s+\d+(?:\s*(?:a|-)\s*\d+)?\s*(?:d[ií]as?|semanas?|mes(?:es)?)|dosis\s+[uú]nica)\b/i;
    const matchEmbebida=pauta.match(regexDur);
    if(matchEmbebida){
      const encontrada=matchEmbebida[0].trim();
      const sinDur=pauta.replace(regexDur,"").replace(/\s+[—·,;]+$/,"").replace(/\s{2,}/g," ").trim();
      return [sinDur,tiempo || encontrada];
    }
    if(!tiempo || !m.posologia)return [pauta,tiempo];
    const texto=normalizarPeriodo(pauta), final=normalizarPeriodo(tiempo);
    if(texto===final || texto.endsWith(" "+final)){
      const inicio=pauta.slice(0,-tiempo.length).trimEnd().replace(/\s+[—·,;]+$/,"");
      return [inicio,tiempo];
    }
    return [pauta,texto.includes(final)?"":tiempo];
  }
  function imprimirRenglon(root,fila,m,i,letra,periodos=new Set(),cfg=Armador.estilo(false),onQuitar=null){
    const [nombre,dosis,duracion]=fila;
    const [sinTiempo,periodo]=separarPeriodo(m,periodos);
    const tiempo=periodos.has(normalizarPeriodo(periodo)) ? periodo[0].toUpperCase()+periodo.slice(1).toLowerCase()
      .replace(/\bdia(s?)\b/g,"día$1").replace(/\bunica\b/,"única").replace(/\bmejoria\b/,"mejoría") : periodo;
    const marco=root.querySelector(".rx-b3");
    if(marco)marco.insertAdjacentHTML("beforeend",'<div class="rx-numero" style="top:'+nombre.y+'%"><b>'+String(i+1).padStart(2,"0")+'</b></div>');
    escribir(root,nombre,`${marco?"":(i+1)+". "}${m.medicamento || ""}${m.cantidad?" · "+m.cantidad:""}`,{negrita:true,letra},"left","medicamento",null,cfg);
    escribir(root,dosis,sinTiempo,{cursiva:!marco,letra:Math.max(8,letra-1)},"left","dosis",null,cfg);
    escribir(root,duracion,tiempo,{negrita:true,letra:Math.max(8,letra-2)},"right","duracion",null,cfg);
    if(typeof onQuitar==="function"){
      const del=document.createElement("button");
      del.type="button";
      del.className="rx-med-del no-print";
      del.style.top=(nombre.y+0.25)+"%";
      del.title=`Quitar ${m.medicamento || "medicamento"}`;
      del.setAttribute("aria-label",`Quitar ${m.medicamento || "medicamento"}`);
      del.textContent="×";
      del.onclick=e=>{e.stopPropagation();onQuitar(i);};
      root.append(del);
    }
  }
  async function configurar(opciones={}) {
    try {return await RecetarioDiseno.abrir({endpoint,disenoDe,fondoOriginal,abrirVista,limpiarFondo,imprimirCampos,imprimirRenglon,datosContacto,titulos:nombresZonas,...opciones});}
    catch(err){toast(err.message,"err");}
  }

  function cuidadosGuardados(datos){
    const cuidados=datos?.__cuidados_receta;
    if (!cuidados) return;
    const campos=Object.keys(camposCuidados);
    if(campos.every(k=>Array.isArray(cuidados[k]) && cuidados[k].every(s=>typeof s==="string")))
      return Object.fromEntries(campos.map(k=>[k,cuidados[k]]));
  }

  async function desdeNota({texto="",contexto={},medicamentos,incluirEntrega,revision,volverEntrega,soloEntrega=false,guardarCuidados,inlineMount=null}) {
    try {
      const medicoId=contexto.medico?.id || AppState.user?.id;
      const [res,config,opciones] = await Promise.all([
        Array.isArray(medicamentos) ? {medicamentos} : texto.trim()
          ? API.post("/api/documentos/extraer-receta",{texto_nota:texto,max_medicamentos:100}) : {medicamentos:[]},
        API.get(endpoint+(medicoId ? "?medico_id="+encodeURIComponent(medicoId) : "")),
        fetch("/data/clinical_options.json").then(r=>r.ok ? r.json() : {}).catch(()=>({})),
      ]);
      const receta={plantillaGuardada:config.plantilla,contexto,incluirEntrega,volverEntrega,soloEntrega,guardarCuidados,inlineMount,logo:config.logo,medicamentos:res.medicamentos || [],opciones,...cuidadosDeNota(texto),...revision};
      const p=(!AppState.armador?.sin_plantilla && config.plantilla) || (AppState.armador?.base ? Armador.nativa(revision?.formatoInicial==="JUSTIFICANTE",AppState.user) : null);
      if(p && (!p.campos || ["xlsx","xlsm"].includes(p.formato) && p.importador!=="recetario-personal")){
        if (soloEntrega) throw Error("Usa «Revisar receta» para configurar la plantilla.");
        if (!inlineMount) {
          return configurar({alGuardar:async (plantilla,logo)=>{
            closeModal();
            if(medicoId===AppState.user?.id)receta.logo=logo;
            await abrirVista({plantilla,...receta});
          }});
        }
      }
      return await abrirVista({plantilla:p,...receta});
    } catch(err){if(soloEntrega)throw err;toast(err.message,"err");}
  }

  function diagnosticosReceta(body,contexto,vigente,actualizar,principalPrevio,adicionales,filasDx){
    const principal=body.querySelector("#rxDiagnostico"), lista=body.querySelector("#rxDxLista");
    const consulta=contexto.diagnosticosConsulta ?? separarLineas(contexto.diagnosticos || contexto.diagnostico_censo).flatMap(d=>d.split(/\s+\/\s+/));
    principal.value=filasDx?.principal ?? principalPrevio ?? consulta.find(d=>d.trim())?.trim() ?? "";
    const normal=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toUpperCase();
    const todos=body.querySelector("#rxDxTodos");
    const filas=()=>[...lista.children].map(row=>({texto:row.querySelector('[type="text"]').value.trim(),activo:row.firstElementChild.checked,excel:row.dataset.origen==="Excel"}));
    const refrescar=()=>{
      todos.hidden=!lista.children.length;
      body.querySelector("#rxDxOrigen").textContent=filas().some(f=>f.excel)?"Diagnósticos de Excel y adicionales":"Diagnósticos adicionales";
    };
    function agregar(texto="",activo=false,excel=false){
      const row=document.createElement("div");
      row.className="arm-dx-row";
      row.dataset.origen=excel?"Excel":"Manual";
      row.innerHTML=`<input type="checkbox" aria-label="Incluir diagnóstico" ${activo?"checked":""}>
        <input type="text" aria-label="Editar diagnóstico" maxlength="400" value="${escHtml(texto)}" placeholder="Otro diagnóstico">
        ${excel?"<small>Excel</small>":""}<button type="button" class="btn btn-xs" aria-label="Quitar diagnóstico">×</button>`;
      row.lastElementChild.onclick=()=>{row.remove();refrescar();actualizar();};
      row.oninput=actualizar;
      lista.append(row);
      return row.children[1];
    }
    if(filasDx)filasDx.items.forEach(f=>agregar(f.texto,f.activo,f.excel));
    else adicionales.forEach(v=>agregar(v,true));
    const sugerencias=new Set([normal(principal.value),...filas().map(f=>normal(f.texto))]);
    let cambioPaciente=false;
    function sugerir(valores){
      for(const v of valores.flatMap(separarLineas)){
        if(sugerencias.has(normal(v)))continue;
        sugerencias.add(normal(v));
        body.querySelector("#rxDxOpciones").append(new Option(v,v));
        if(!filasDx)agregar(v);
      }
      refrescar();
    }
    sugerir(consulta);
    if(contexto.paciente?.id)API.get("/api/ai/diagnosticos-receta/"+Number(contexto.paciente.id)).then(res=>{
      if(!cambioPaciente && vigente() && res.paciente_id===Number(contexto.paciente.id))sugerir([...(res.activos||[]),...(res.registrados||[])]);
    }).catch(()=>{if(vigente())body.querySelector("#rxDxError").textContent="No se pudieron consultar los diagnósticos del expediente.";});
    principal.oninput=actualizar;
    todos.onclick=()=>{for(const row of lista.children)row.firstElementChild.checked=true;actualizar();};
    body.querySelector("#rxDxAgregar").onclick=()=>{agregar("",true).focus();refrescar();};
    function leer(){
      const unicos=new Map();
      for(const v of [principal.value.trim(),...filas().filter(f=>f.activo).map(f=>f.texto)])
        if(v && !unicos.has(normal(v)))unicos.set(normal(v),v);
      const [primero="",...otros]=unicos.values();
      return {diagnostico_principal:primero,diagnosticos_adicionales:otros,texto:[...unicos.values()].join(" · ")};
    }
    leer.snapshot=()=>({principal:principal.value,items:filas()});
    leer.restaurar=snap=>{
      principal.value=snap?.principal || "";
      lista.replaceChildren();
      (snap?.items || []).forEach(f=>agregar(f.texto,f.activo,f.excel));
      refrescar();
    };
    leer.setPrincipal=val=>{principal.value=val || "";};
    leer.mergeAdicionales=valores=>{
      const existentes=new Set([normal(principal.value),...filas().map(f=>normal(f.texto))]);
      for(const raw of valores || []){
        const v=String(raw || "").trim();
        if(!v || existentes.has(normal(v)))continue;
        existentes.add(normal(v));
        agregar(v,true,false);
      }
      refrescar();
    };
    leer.excel=valores=>{
      cambioPaciente=true;
      principal.value="";
      lista.replaceChildren();
      body.querySelector("#rxDxOpciones").replaceChildren();
      valores.slice(0,3).forEach(v=>agregar(v,false,true));
      refrescar();
    };
    return leer;
  }

  async function abrirVista({plantilla,plantillaGuardada,contexto={},incluirEntrega,volverEntrega,soloEntrega=false,guardarCuidados,inlineMount=null,logo="",tratamiento="",medicamentos=[],opciones={},indicaciones="",recomendaciones="",alarmas="",diagnostico_principal,diagnosticos_adicionales=[],textoJustificante="",tratamientoResumen="",recomendacionesResumen="",formatoInicial="",filasDx,folio="",libro=null}) {
    let medico=contexto.medico || AppState.user || {}, paciente=contexto.paciente || {};
    let ancho=(plantilla?.ancho_cm || 21.59)*pxCm, alto=(plantilla?.alto_cm || 27.94)*pxCm;
    let diseno=plantilla ? disenoDe(plantilla) : null,area=diseno?.area || {x:8,y:16,w:84,h:75,letra:12};
    let justificante=Boolean(diseno?.campos.tratamientoJustificante),cambiando=false;
    if (![area.x,area.y,area.w,area.h,area.letra].every(Number.isFinite) || area.x<0 || area.y<0 || area.w<5 || area.h<5 || area.x+area.w>100 || area.y+area.h>100) return toast("Revisa el área de escritura del recetario.","warn");
    if (alto*area.h/100<area.letra*1.8*3+90 || ancho*area.w/100<120) return toast("Amplía el área de escritura en Mi recetario para incluir paciente, tratamiento y firma.","warn");
    if (diseno && [area,...Object.values(diseno.campos)].some((r,i,rs)=>rs.slice(i+1).some(z=>seCruzan(r,z)))) return toast("Separa las zonas de tu plantilla en Mi recetario.","warn");
    const usuarioInicial=AppState.user?.id;
    const folioVista=folio || "RX-"+crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,"0").toUpperCase();
    const mismoMedico=()=>!medico.id || Number(medico.id)===Number(usuarioInicial);
    let archivoLibro;
    const leerLibro=async p=>{
      const res=await API.req(endpoint+"/archivo"+(p.libro_asociado?"?libro=true":""),{cache:"no-store"});
      if(!res.ok)throw Error("No se pudo cargar el libro asociado.");
      const blob=await res.blob();
      const cargado=await RecetarioImport.loadExcel(blob);
      if(!p.libro_asociado && ["xlsx","xlsm"].includes(p.formato))archivoLibro=new File([blob],p.nombre);
      return cargado;
    };
    const generarHoja=async(hoja,vigente)=>{
      if(!hoja)throw Error("No se encontró la hoja del recetario.");
      const {pdf,diseno:mapa}=await RecetarioImport.excelPDF(libro.workbook,hoja);
      if(!vigente())return;
      if(!mapa)throw Error("No se reconocieron las zonas de esta hoja.");
      const form=new FormData();
      form.append("file",new Blob([pdf],{type:"application/pdf"}),"formato.pdf");
      const res=await API.post(endpoint+"/vista-previa",form);
      return {...res.plantilla,...mapa,formato:"xlsm",hoja:hoja.name};
    };
    let fondo="";
    try {
      if(plantilla?.hoja?.trim().toUpperCase()==="RECETA FIRMADA"){
        if(!mismoMedico())throw Error("La receta firmada requiere el perfil del titular.");
        libro=libro || await leerLibro(plantilla);
        const hoja=libro.sheets.find(s=>s.name===plantilla.hoja);
        const actual=await generarHoja(hoja,()=>usuarioInicial===AppState.user?.id);
        if(!actual || usuarioInicial!==AppState.user?.id)return;
        diseno.campos.alarmas=actual.campos.alarmas;
        diseno.campos.logo ??= actual.campos.logo;
        plantilla={...plantilla,imagen:actual.imagen,campos:diseno.campos};
      }
      if(plantilla && !plantilla.nativa)fondo=await limpiarFondo(plantilla,diseno);
    }
    catch(err){return toast("No se pudo preparar el fondo de la plantilla: "+err.message,"err");}
    if(usuarioInicial!==AppState.user?.id || paciente.id && Number(AppState.pacienteId)!==Number(paciente.id))return;
    const nombreArchivo=()=>{
      const nombre=PrintDialog.nombrePDF("receta",paciente.nombre,{created_at:paciente.fecha_receta_iso});
      return justificante ? (nombre || "Resumen_Clinico.pdf").replace(/^RECETA/i,"RESUMEN CLÍNICO") : nombre || "Receta.pdf";
    };
    const vista={title:"Receta · Vista previa / Imprimir",filename:nombreArchivo(),
      subtitle:"Revisa el tratamiento. Los ajustes de esta vista afectan únicamente esta impresión.",
      defaultOrientation:ancho>alto ? "landscape" : "portrait",
      mountBody(body,api){
        body.classList.add("rx-body");
        const metaCuidados={indicaciones:["clipboard","sky"],recomendaciones:["lightbulb","amber"],alarmas:["alert","red"]};
        body.innerHTML=`<section class="card rx-editor no-print">
          <label id="rxSelector" hidden>Formato<select id="rxFormato"></select></label><small id="rxFormatoEstado" role="status"></small>
          <div class="rx-identificadores" role="group" aria-label="Mostrar en la receta">
            <span class="rx-sec-title"><span class="rx-sec-ico rx-ico-indigo">${uiIcon("eye")}</span>Mostrar</span>
            <label class="rx-qr-toggle"><input type="checkbox" id="rxMostrarFolio"> Folio</label>
            <label class="rx-qr-toggle"><input type="checkbox" id="rxMostrarQR"> Código QR</label>
          </div>
          <section class="rx-private-sign" hidden></section>
          <label><span class="rx-sec-title"><span class="rx-sec-ico rx-ico-teal">${uiIcon("stethoscope")}</span>Diagnóstico principal</span><input id="rxDiagnostico" list="rxDxOpciones" type="text" placeholder="Escribe o selecciona el diagnóstico" autocomplete="off"></label>
          <datalist id="rxDxOpciones"></datalist><small id="rxDxError"></small>
          <section class="arm-dx">
            <div class="row-between"><span class="rx-sec-title"><span class="rx-sec-ico rx-ico-violet">${uiIcon("list")}</span><strong id="rxDxOrigen"></strong></span><button class="btn btn-xs" type="button" id="rxDxTodos">Seleccionar todos</button></div>
            <div id="rxDxLista"></div><small class="text-muted">Si dejas el principal vacío, se usará el primero marcado.</small>
            <button class="btn btn-soft btn-xs" type="button" id="rxDxAgregar">+ Agregar diagnóstico</button>
          </section>
          <div id="rxJustificante" hidden>
            <label><span class="rx-sec-title"><span class="rx-sec-ico rx-ico-blue">${uiIcon("file")}</span>Resumen clínico</span><textarea id="rxTextoJustificante" rows="10" placeholder="Escribe el resumen clínico"></textarea></label>
            <label><span class="rx-sec-title"><span class="rx-sec-ico rx-ico-emerald">${uiIcon("pill")}</span>Tratamiento · Opcional</span><textarea id="rxTratamientoJustificante" rows="4"></textarea></label>
            <label for="rxRecomendacionesJustificante" class="rx-sec-title"><span class="rx-sec-ico rx-ico-amber">${uiIcon("lightbulb")}</span>Recomendaciones · Opcional</label>
            <div class="rx-fav-textos" id="rxFavoritosResumen"></div>
            <div class="rx-fav-resumen"><textarea id="rxRecomendacionesJustificante" rows="3"></textarea></div>
          </div>
          <div id="rxReceta">
          <h3 class="rx-sec-title"><span class="rx-sec-ico rx-ico-emerald">${uiIcon("pill")}</span>Medicamentos</h3><button type="button" class="btn btn-accent" id="rxAsistente">${uiIcon("pill")} Asistente de medicamentos</button>
          <div id="rxFavoritos"></div>
          <div id="rxMedicamentos"></div>
          <button type="button" class="btn btn-soft rx-sugerir" id="rxSugerirCuidados">${uiIcon("sparkles")} Sugerir cuidados con IA</button><p id="rxEstadoCuidados" class="text-muted" role="status"></p>
          ${Object.entries(camposCuidados).map(([key,titulo])=>`<fieldset class="rx-care rx-care-${key}"><legend><span class="rx-sec-title"><span class="rx-sec-ico rx-ico-${metaCuidados[key][1]}">${uiIcon(metaCuidados[key][0])}</span>${titulo}${key==="alarmas" ? " · Opcional" : ""}</span></legend>${key!=="alarmas"?`<div class="rx-fav-textos" data-fav-textos="${key}"></div>`:""}${key==="indicaciones"?'<div class="rx-por-medicamento"></div>':""}<div data-rx-cuidados="${key}"></div><button type="button" class="btn btn-soft btn-xs" data-rx-agregar="${key}">+ Agregar</button></fieldset>`).join("")}
          <datalist id="rxOpciones_recomendaciones"></datalist>
          ${["instructions","alarms"].map(key=>`<datalist id="rxOpciones_${key}">${(opciones[key] || []).map(v=>`<option value="${escHtml(v)}"></option>`).join("")}</datalist>`).join("")}
          </div></section><div id="rxPaginas" class="rx-preview"></div>`;
        const paginas=body.querySelector("#rxPaginas"), lista=body.querySelector("#rxMedicamentos"), boton=body.querySelector("#rxAsistente"), sugerir=body.querySelector("#rxSugerirCuidados"), estado=body.querySelector("#rxEstadoCuidados");
        const usuario=AppState.user?.id, perfilVista=API.perfil;
        const vigente=()=>paginas.isConnected && perfilVista===API.perfil && usuario===AppState.user?.id && (!paciente.id || Number(AppState.pacienteId)===Number(paciente.id));
        const qrCheck=body.querySelector("#rxMostrarQR"), folioCheck=body.querySelector("#rxMostrarFolio");
        qrCheck.checked=AppState.mostrarQR;
        folioCheck.checked=AppState.mostrarFolio;
        qrCheck.onchange=folioCheck.onchange=()=>{
          AppState.mostrarQR=qrCheck.checked;
          AppState.mostrarFolio=folioCheck.checked;
          const perfil=API.perfil;
          const prefs={mostrar_qr:qrCheck.checked,mostrar_folio:folioCheck.checked};
          guardarVisibilidad=guardarVisibilidad.then(()=>API.put("/api/preferencias",prefs,perfil))
            .catch(()=>toast("No se pudo guardar la preferencia de folio y QR.","warn"));
          actualizar();
        };
        const textoLibre=body.querySelector("#rxTextoJustificante");
        const panelFirma=body.querySelector(".rx-private-sign");
        let imagenFirma="";
        let firmaActiva=false;
        let firmaGuardada="";
        const cargarFirmaGuardada=async()=>{
          try{
            const res=await API.get("/api/auth/firma-receta");
            firmaGuardada=res.firma || "";
            return firmaGuardada;
          }catch{return "";}
        };
        const aplicarFirma=()=>{
          imagenFirma=firmaActiva ? firmaGuardada : "";
          actualizar();
          inlineMount?.onSignState?.(firmaActiva, Boolean(firmaGuardada));
        };
        const alternarFirma=async()=>{
          if(!firmaActiva && !justificante){
            try{favoritos.validar();}catch(e){return toast(e.message,"warn");}
          }
          if(!firmaGuardada) await cargarFirmaGuardada();
          if(!firmaGuardada){
            panelFirma.hidden=false;
            firmaPrivada(panelFirma,vigente,valor=>{
              firmaGuardada=valor;
              if(valor){firmaActiva=true;}
              else {firmaActiva=false;}
              aplicarFirma();
            });
            panelFirma.scrollIntoView({block:"nearest",behavior:"smooth"});
            toast("Sube tu firma en «Firma personal» para firmar el documento.","warn");
            return;
          }
          firmaActiva=!firmaActiva;
          aplicarFirma();
          toast(firmaActiva?"Firma aplicada al documento":"Firma quitada del documento");
        };
        textoLibre.value=textoJustificante;
        body.querySelector("#rxTratamientoJustificante").value=tratamientoResumen;
        body.querySelector("#rxRecomendacionesJustificante").value=recomendacionesResumen;
        let items=medicamentos.map(prepararMedicamento), asistente;
        if (!items.length && tratamiento.trim()) items=[{medicamento:"Tratamiento",posologia:tratamiento}];
        const lineas=v=>Array.isArray(v)?[...v]:separarLineas(v);
        const cuidados={indicaciones:lineas(indicaciones),recomendaciones:lineas(recomendaciones),alarmas:lineas(alarmas)};
        const lineasCuidados=k=>{
          const generales=cuidados[k].filter(v=>v.trim());
          if(k!=="indicaciones")return generales;
          const propias=items.filter(m=>m.indicacion?.trim()).map(m=>`${m.medicamento} — ${m.indicacion.trim()}`);
          return [...propias,...generales];
        };
        const leerCuidados=()=>Object.fromEntries(Object.entries(cuidados).map(([k,v])=>[k,v.filter(s=>s.trim())]));
        let ultimaVersion=JSON.stringify(leerCuidados()), guardando=Promise.resolve();
        function conservarCuidados(){
          if (!guardarCuidados || justificante || !vigente() || !mismoMedico()) return;
          const datos=leerCuidados(), version=JSON.stringify(datos);
          if (version===ultimaVersion) return;
          ultimaVersion=version;
          estado.textContent="Guardando cuidados en el borrador…";
          guardando=guardando.then(()=>guardarCuidados(datos)).catch(()=>false).then(ok=>{
            if (version!==ultimaVersion) return;
            if (!ok) {
              ultimaVersion=null;
              toast("No se guardaron los cuidados. Guarda el borrador antes de salir.","warn");
            }
            estado.textContent=ok?"Cuidados guardados en el borrador.":"Cuidados pendientes de guardar.";
          });
        }
        const periodos=new Set((opciones.duration || []).map(normalizarPeriodo));
        const pautaCompleta=m=>m.posologia ? [m.posologia,m.duracion && !normalizarPeriodo(m.posologia).includes(normalizarPeriodo(m.duracion)) ? m.duracion : ""].filter(Boolean).join(" · ") : [m.dosis,m.via,m.frecuencia,m.duracion].filter(Boolean).join(" · ");
        const visible=k=>!Armador.estilo(justificante).ocultar?.[k];
        const lineasLibres=()=>{
          const filas=[];
          const agregar=(texto,k,parte="texto")=>texto.split("\n").forEach(t=>filas.push([t,k,parte]));
          items.forEach((m,i)=>{
            if(filas.length)filas.push([""]);
            agregar(`${i+1}. ${m.medicamento || ""}`,"medicamentos");
            agregar(pautaCompleta(m),"medicamentos","dosis");
            if(m.cantidad)agregar("Cantidad: "+m.cantidad,"medicamentos");
          });
          for(const [k,titulo] of Object.entries(camposCuidados)){
            if(!visible(k) || diseno?.campos[k] || k==="recomendaciones" && diseno?.campos.indicaciones)continue;
            const lineas=lineasCuidados(k);
            if(!lineas.length)continue;
            if(filas.length)filas.push([""]);
            agregar(titulo+":",k,"titulo");
            lineas.forEach(v=>agregar("• "+v.trim(),k));
          }
          return filas;
        };
        const wraps=[];
        let pendientes;
        let usarFilasActivo=true;
        const nuevaPagina=(medsEnPagina=0)=>{
          const wrap=document.createElement("div");wrap.className="sheet-paper-wrap";
          if(plantilla)wrap.dataset.fullPage="true";
          wrap.style.cssText="position:relative;background:white;break-inside:avoid;break-after:page;flex-shrink:0";
          let disenoEfectivo=diseno;
          const puedeMoverInd=!plantilla?.imagen || plantilla?.nativa || plantilla?.importador==="recetario-personal";
          if(diseno && puedeMoverInd && !justificante && usarFilasActivo && diseno.renglones?.length && diseno.campos.indicaciones && diseno.campos.alarmas && medsEnPagina>0 && medsEnPagina<diseno.renglones.length){
            const ultimaFila=diseno.renglones[medsEnPagina-1];
            const filaY=ultimaFila[0].y;
            const finMeds=Math.max(filaY+5.35,...ultimaFila.map(c=>c.y+c.h));
            const origInd=diseno.campos.indicaciones;
            // Recorre la banda e indicaciones hacia arriba dejando margen cómodo debajo del último medicamento.
            const nuevaBandaY=finMeds+0.9;
            const nuevoIndY=nuevaBandaY+3.08;
            if(nuevoIndY<origInd.y-1.5){
              const delta=origInd.y-nuevoIndY;
              disenoEfectivo={
                ...diseno,
                area:{...diseno.area,h:Math.max(6,nuevaBandaY-diseno.area.y)},
                campos:{
                  ...diseno.campos,
                  indicaciones:{...origInd,y:nuevoIndY,h:origInd.h+delta},
                },
              };
            }
          }
          const areaEfectiva=disenoEfectivo?.area || area;
          const nombre=String(paciente.nombre || "");
          const edad=paciente.edad_texto || (paciente.edad_num!=null ? paciente.edad_num+" "+(paciente.edad_tipo || "años") : "");
          const estandar=`<div style="position:absolute;top:6%;left:8%;right:8%;border-bottom:2px solid #435976;padding-bottom:10px;color:#24374d;font:18pt Arial;font-weight:700">${logo ? `<img alt="Logotipo" src="${escHtml(logo)}" style="float:left;width:96px;height:46px;object-fit:contain;margin-right:14px">` : ""}${escHtml(medico.prefijo || "Dr(a). ")} ${escHtml(medico.nombre || "")}<div style="font-size:10pt;font-weight:400">${escHtml(medico.especialidad || "")}${medico.cedula ? " · Cédula "+escHtml(medico.cedula) : ""}</div></div>`;
          const dx=visible("diagnostico")?diagnosticos().texto:"";
          const textos=pendientes || Object.fromEntries(Object.keys(camposCuidados).filter(visible).map(key=>[key,lineasCuidados(key).map(v=>"• "+v.trim()).join("\n")]));
          const fechaMostrar=paciente.fecha_receta || new Date().toLocaleDateString("es-MX");
          const datos={paciente:nombre,edad,sexo:paciente.sexo,mediciones:{...paciente.mediciones,peso:paciente.peso},fecha:fechaMostrar,diagnostico:justificante && dx?"IDX: "+dx:dx,...textos};
          if(justificante){
            datos.tratamientoJustificante=body.querySelector("#rxTratamientoJustificante").value;
            datos.recomendaciones=body.querySelector("#rxRecomendacionesJustificante").value;
          }
          const firma=`<footer style="flex-shrink:0;margin-top:16px;text-align:right;font-size:10pt">${escHtml(medico.prefijo || "Dr(a). ")} ${escHtml(medico.nombre || "")}${medico.cedula ? "<br>Cédula profesional: "+escHtml(medico.cedula) : ""}<div style="margin-top:20px;border-top:1px solid #555;display:inline-block;min-width:150px">Firma</div></footer>`;
          wrap.innerHTML=`<div class="sheet-canvas" style="position:absolute;width:${ancho}px;height:${alto}px;background:#fff;font-family:Arial;color:#111">
            ${plantilla ? `<div style="position:absolute;inset:0;overflow:hidden">${fondo}</div>` : estandar}
            <section style="position:absolute;${posicion(areaEfectiva)}display:flex;flex-direction:column;font-size:${areaEfectiva.letra}pt;line-height:1.35;color:#111">
              ${plantilla ? "" : `<div style="flex-shrink:0;margin-bottom:12px"><strong>${escHtml(nombre)}</strong>${edad ? " · "+escHtml(edad) : ""}<br>${escHtml(fechaMostrar)} · Receta médica</div>`}
              ${dx && !diseno?.campos.diagnostico ? `<div style="flex:none;margin-bottom:6px;overflow-wrap:anywhere"><b class="rx-dx-libre">Diagnóstico</b> · <span>${escHtml(dx)}</span></div>` : ""}
              <div data-rx-lineas style="flex:1;min-height:0"></div>
              ${!plantilla || diseno.firma && !diseno.campos.medico ? firma : ""}
            </section></div>`;
          paginas.append(wrap);wraps.push(wrap);
          const etiquetaDx=wrap.querySelector(".rx-dx-libre");
          if(etiquetaDx){
            const cfg=Armador.estilo(justificante);
            TipografiaReceta.aplicar(etiquetaDx,cfg,"diagnostico","titulo");
            TipografiaReceta.aplicar(etiquetaDx.nextElementSibling,cfg,"diagnostico");
            if(etiquetaDx.parentElement.querySelector(".rx-alineado")){
              etiquetaDx.nextSibling.textContent="";
              etiquetaDx.style.display=etiquetaDx.nextElementSibling.style.display="block";
            }
          }
          if(!plantilla && (qrCheck.checked || folioCheck.checked)){
            const pie=wrap.querySelector("footer");
            const firmaPie=document.createElement("div");
            firmaPie.append(...pie.childNodes);
            pie.append(firmaPie);
            pie.classList.add("rx-pie-estandar");
            identificador(pie,folioVista,Armador.estilo(false),qrCheck.checked,folioCheck.checked);
          }
          if(disenoEfectivo){
            const canvas=wrap.querySelector(".sheet-canvas");
            const personal=plantilla.nativa || plantilla.importador==="recetario-personal" && (plantilla.hoja?.trim().toUpperCase()==="RECETA" || justificante);
            const resto=justificante?null:{};
            imprimirCampos(canvas,disenoEfectivo,medico,datos,logo,imagenFirma,personal?folioVista:"",{reservarFirma:soloEntrega || !!incluirEntrega,resto,mostrarQR:qrCheck.checked,mostrarFolio:folioCheck.checked});
            if(resto && (pendientes || Object.keys(resto).length))pendientes=resto;
            canvas.append(canvas.querySelector("section"));
          }
          return wrap.querySelector("[data-rx-lineas]");
        };
        const ajustar=()=>{
          paginas.style.display="flex";paginas.style.gap="12px";
          wraps.forEach(w=>PrintDialog.applyFitPreview(w,ancho,alto,api.getPaper(),api.getOrientation(),900));
        };
        const dibujar=(usarFilas=true)=>{
          usarFilasActivo=usarFilas;
          paginas.replaceChildren();wraps.length=0;
          pendientes=null;
          const filas=diseno?.renglones;
          let espacio=nuevaPagina(usarFilas && filas?.length ? Math.min(filas.length,items.length) : 0);
          if(justificante){
            espacio.style.cssText+=";white-space:pre-wrap;overflow-wrap:anywhere;padding:4pt 2pt 0;box-sizing:border-box";
            espacio.textContent=textoLibre.value;
            let pt=TipografiaReceta.aplicar(espacio,Armador.estilo(true),"resumen","texto",area.letra);
            while(pt>8 && espacio.scrollHeight>espacio.clientHeight+1){pt-=.5;espacio.style.fontSize=pt+"pt";}
            if(espacio.scrollHeight>espacio.clientHeight+1)throw Error("El texto supera el espacio del resumen clínico. Abrevia el contenido antes de imprimir.");
          }else if(usarFilas && filas?.length && diseno.campos.indicaciones && diseno.campos.alarmas){
            try{
              items.forEach((m,i)=>{
                const j=i%filas.length;
                if(i && !j)espacio=nuevaPagina(Math.min(filas.length,items.length-i));
                imprimirRenglon(espacio.closest(".sheet-canvas"),filas[j],m,i,area.letra,periodos,Armador.estilo(false),idx=>{items.splice(idx,1);cambioMedicamentos();});
              });
            }catch(e){if(e.renglon)return dibujar(false);throw e;}
          }else for (const [linea,k,parte] of lineasLibres()) {
            const estiloLinea=`white-space:pre-wrap;overflow-wrap:anywhere;min-height:1.35em;${/^\d+\.\s/.test(linea) ? "font-weight:700" : ""}`;
            let p=document.createElement("div");p.style.cssText=estiloLinea;
            if(k)TipografiaReceta.aplicar(p,Armador.estilo(false),k,parte);
            espacio.append(p);
            const palabras=linea.split(/\s+/);
            for (const palabra of palabras) {
              const anterior=p.textContent;p.textContent=anterior ? anterior+" "+palabra : palabra;
              if (espacio.scrollHeight<=espacio.clientHeight+1) continue;
              p.textContent=anterior;
              if (!anterior) p.remove();
              espacio=nuevaPagina();p=p.cloneNode(false);p.textContent=palabra;espacio.append(p);
              if (espacio.scrollHeight>espacio.clientHeight+1) throw Error("El área de escritura es insuficiente. Amplíala en Mi recetario.");
            }
          }
          while(pendientes && Object.keys(pendientes).length)nuevaPagina();
          if (!justificante) for (const wrap of wraps) cerrarEspacios(wrap.querySelector(".sheet-canvas"));
          if (wraps.length) wraps.at(-1).style.breakAfter="auto";
          if (!soloEntrega) ajustar();
        };
        const actualizar=()=>{try{dibujar();}catch(err){toast(err.message,"warn");}window.DictadoReceta?.refresh();};
        const diagnosticos=diagnosticosReceta(body,contexto,vigente,actualizar,diagnostico_principal,diagnosticos_adicionales,filasDx);
        body.querySelectorAll("#rxJustificante textarea").forEach(el=>el.oninput=actualizar);
        const favoritos=FavoritosReceta.montar(body,{vigente,paciente:()=>paciente,items:()=>items,
          agregar:m=>{items.push(m);cambioMedicamentos();}});
        function cambioMedicamentos(redibujar=true){
          if(redibujar)mostrarMedicamentos();
          if(firmaActiva){firmaActiva=false;aplicarFirma();toast("Lista modificada. Revisa y vuelve a firmar.","warn");}
          else actualizar();
        }
        let editarIndice;
        const mostrarMedicamentos=()=>{
          favoritos.revisar();
          const propias=body.querySelector(".rx-por-medicamento");
          propias.innerHTML=items.map((m,i)=>`<div class="rx-care-row">
            <label for="rxNotaMed${i}">${i+1}. ${escHtml(m.medicamento || "Tratamiento")}</label>
            <input type="text" id="rxNotaMed${i}" value="${escHtml(m.indicacion || "")}" list="rxOpciones_instructions" placeholder="Indicación para este medicamento">
            <button type="button" class="btn btn-xs btn-ghost" title="Borrar indicación" aria-label="Borrar indicación del medicamento ${i+1}">×</button>
          </div>`).join("");
          [...propias.children].forEach((fila,i)=>{
            const campo=fila.querySelector("input");
            campo.oninput=()=>{items[i].indicacion=campo.value;cambioMedicamentos(false);};
            fila.querySelector("button").onclick=()=>{campo.value="";campo.dispatchEvent(new Event("input"));campo.focus();};
            favoritos.vincularTexto(campo,"indicaciones");
          });
          lista.innerHTML=items.length ? items.map((m,i)=>`<article class="rx-medicamento"><div class="row-between"><strong>${i+1}. ${escHtml(m.medicamento || "Tratamiento")}</strong><button class="btn btn-xs" type="button" data-rx-fav="${i}" aria-label="Guardar en favoritos" title="Guardar medicamento y pauta">★</button><button class="btn btn-xs" type="button" data-rx-editar="${i}" aria-label="Editar medicamento" title="Editar medicamento">${uiIcon("edit")}</button><button type="button" class="btn btn-ghost btn-xs" data-rx-quitar="${i}" aria-label="Quitar medicamento: ${escHtml(m.medicamento || "Tratamiento")}">×</button></div><p>${escHtml(pautaCompleta(m))}</p>${m.cantidad ? `<small>Cantidad: ${escHtml(m.cantidad)}</small>` : ""}</article>`).join("") : '<p class="text-muted">Agrega medicamentos con el asistente.</p>';
          lista.querySelectorAll("[data-rx-quitar]").forEach(b=>b.onclick=()=>{items.splice(Number(b.dataset.rxQuitar),1);cambioMedicamentos();});
          lista.querySelectorAll("[data-rx-fav]").forEach(b=>favoritos.vincular(b,()=>items[Number(b.dataset.rxFav)]));
          lista.querySelectorAll("[data-rx-editar]").forEach(b=>b.onclick=()=>{editarIndice=Number(b.dataset.rxEditar);boton.click();});
        };
        const mostrarCuidados=key=>{
          if (!cuidados[key].length) cuidados[key].push("");
          const grupo=body.querySelector(`[data-rx-cuidados="${key}"]`);
          grupo.innerHTML=cuidados[key].map((valor,i)=>`<div class="rx-care-row"><span aria-hidden="true">${i+1}</span><input type="text" value="${escHtml(valor)}" list="rxOpciones_${key==="alarmas"?"alarms":key==="indicaciones"?"instructions":"recomendaciones"}" aria-label="${camposCuidados[key]} ${i+1}" placeholder="${key==="indicaciones"?"Indicación general":camposCuidados[key]}"><button type="button" class="btn btn-ghost btn-xs" aria-label="Quitar ${camposCuidados[key].toLowerCase()} ${i+1}">×</button></div>`).join("");
          [...grupo.children].forEach((fila,i)=>{
            const campo=fila.querySelector("input");
            campo.oninput=()=>{cuidados[key][i]=campo.value;cambioMedicamentos(false);};
            fila.querySelector("button").onclick=()=>{cuidados[key].splice(i,1);mostrarCuidados(key);cambioMedicamentos(false);};
            if(key!=="alarmas")favoritos.vincularTexto(campo,key);
          });
        };
        const listaIndicaciones=body.querySelector("#rxOpciones_instructions");
        const listaRecomendaciones=body.querySelector("#rxOpciones_recomendaciones");
        listaRecomendaciones.replaceChildren(...[...listaIndicaciones.options].map(o=>o.cloneNode(true)));
        favoritos.sugerencias(listaIndicaciones,"indicaciones");
        favoritos.sugerencias(listaRecomendaciones,"recomendaciones");
        body.querySelectorAll("[data-fav-textos]").forEach(nodo=>{
          const key=nodo.dataset.favTextos;
          favoritos.menu(nodo,key,({texto})=>{
            if(cuidados[key].some(v=>v.trim()===texto)){toast("Este texto ya está en la sección.","warn");return false;}
            const vacio=cuidados[key].findIndex(v=>!v.trim());
            const i=vacio<0?cuidados[key].length:vacio;
            cuidados[key][i]=texto;
            mostrarCuidados(key);cambioMedicamentos(false);
            body.querySelectorAll(`[data-rx-cuidados="${key}"] input`)[i].focus({preventScroll:true});
          });
        });
        const resumenRecs=body.querySelector("#rxRecomendacionesJustificante");
        const lineaActiva=()=>resumenRecs.value.split("\n")[resumenRecs.value.slice(0,resumenRecs.selectionStart).split("\n").length-1];
        const refrescarLinea=favoritos.vincularTexto(resumenRecs,"recomendaciones",lineaActiva);
        resumenRecs.addEventListener("selectionchange",refrescarLinea);
        resumenRecs.setAttribute("aria-description","La estrella guarda la recomendación de la línea actual.");
        favoritos.menu(body.querySelector("#rxFavoritosResumen"),"recomendaciones",({texto})=>{
          if(resumenRecs.value.split("\n").some(v=>v.trim()===texto)){toast("Esta recomendación ya está en el resumen.","warn");return false;}
          resumenRecs.value=[resumenRecs.value.trimEnd(),texto].filter(Boolean).join("\n");
          refrescarLinea();cambioMedicamentos(false);
        });
        Object.keys(camposCuidados).forEach(mostrarCuidados);
        body.querySelectorAll("[data-rx-agregar]").forEach(b=>b.onclick=()=>{const key=b.dataset.rxAgregar;cuidados[key].push("");mostrarCuidados(key);[...body.querySelectorAll(`[data-rx-cuidados="${key}"] input`)].at(-1)?.focus();});
        boton.disabled=!paciente.id;
        boton.onclick=async()=>{
          boton.disabled=true;
          try {
            asistente=await RecetarioHelper.openMedBuilderModal({items,favoritos,patientCtx:{paciente_id:paciente.id,origen:boton,editarIndice,
              alergias:paciente.alergias || "",desde_receta:true,...diagnosticos(),diagnosticos:diagnosticos().texto,peso:paciente.peso || ""},
              onInsert:({items:nuevos})=>{if(!vigente())return;items=nuevos.map(m=>({...m}));cambioMedicamentos();}});
            if (!body.isConnected && asistente?.isConnected) closeModal();
          } catch(err){toast(err.message,"err");}
          finally {editarIndice=undefined;boton.disabled=false;}
        };
        sugerir.disabled=!paciente.id;
        sugerir.onclick=async()=>{
          if (!vigente()) return toast("Comprueba el expediente activo.","warn");
          const {diagnostico_principal,diagnosticos_adicionales}=diagnosticos();
          if(!diagnostico_principal && (!items.length || diagnosticos_adicionales.length)){
            estado.textContent="Escribe el diagnóstico principal para sugerir cuidados.";body.querySelector("#rxDiagnostico").focus();return;
          }
          const estadoReceta=()=>JSON.stringify([diagnosticos(),items,justificante]);
          const huella=estadoReceta();
          sugerir.disabled=boton.disabled=true;
          estado.textContent="Preparando propuesta de cuidados…";
          try {
            const propuesta=await AiPanel.solicitarIA("/api/ai/cuidados-receta",{paciente_id:paciente.id,
              diagnostico_principal,diagnosticos_adicionales,
              medicamentos:items.map(m=>[m.medicamento,pautaCompleta(m)].filter(Boolean).join(" · "))},()=>vigente() && estadoReceta()===huella);
            if (!vigente()) return;
            if (huella!==estadoReceta()) throw Error("Cambió la lista de medicamentos o el diagnóstico. Repite la solicitud.");
            if (!Object.keys(camposCuidados).every(key=>Array.isArray(propuesta[key]) && propuesta[key].every(v=>typeof v==="string"))) throw Error("La propuesta de cuidados está incompleta.");
            estado.textContent="Revisa la propuesta"+(propuesta.provider?" de "+propuesta.provider:"")+" antes de agregarla a la receta.";
            asistente=openModal("Revisar propuesta de cuidados",`<p>Selecciona y ajusta los textos que deseas agregar.</p>${Object.entries(camposCuidados).map(([key,titulo])=>`<fieldset class="rx-care rx-subcard" aria-label="${titulo}"><legend>${titulo}</legend>${propuesta[key].length ? propuesta[key].map((valor,i)=>`<label class="rx-propuesta"><input type="checkbox" checked data-rx-elegir="${key}" data-rx-indice="${i}"><input type="text" value="${escHtml(valor)}" aria-label="${titulo} propuesta ${i+1}"></label>`).join("") : '<p class="text-muted">Sin propuestas para este apartado.</p>'}</fieldset>`).join("")}`,
              '<button type="button" class="btn" onclick="closeModal()">Cancelar</button><button type="button" class="btn btn-primary" id="rxAplicarCuidados">Agregar seleccionadas</button>',true);
            asistente.style.zIndex="110";
            asistente.classList.add("rx-compact","rx-care-modal");
            window.RevisionIA?.fuentes?.(asistente.querySelector(".modal-body"),propuesta);
            asistente.querySelectorAll(".rx-care").forEach(seccion=>{
              const casillas=[...seccion.querySelectorAll("[data-rx-elegir]")];
              if(!casillas.length)return;
              const barra=document.createElement("div");
              barra.className="rx-pick-actions";
              const botones=["Seleccionar todas","Desmarcar todas"].map((texto,i)=>{
                const btn=document.createElement("button");
                btn.type="button";btn.className="btn btn-soft btn-xs";btn.textContent=texto;
                btn.onclick=()=>{casillas.forEach(el=>el.checked=i===0);actualizarSeleccion();};
                barra.append(btn);
                return btn;
              });
              const actualizarSeleccion=()=>{
                botones[0].disabled=casillas.every(el=>el.checked);
                botones[1].disabled=!casillas.some(el=>el.checked);
              };
              seccion.querySelector("legend").append(barra);
              seccion.addEventListener("change",actualizarSeleccion);
              actualizarSeleccion();
            });
            asistente.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();closeModal();}});
            asistente.querySelector("#rxAplicarCuidados").onclick=()=>{
              if (!vigente() || huella!==estadoReceta()) return toast("Cambió el expediente o la receta. Repite la solicitud.","warn");
              const normal=v=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," ").trim().toLowerCase();
              asistente.querySelectorAll("[data-rx-elegir]:checked").forEach(el=>{
                const key=el.dataset.rxElegir, texto=el.nextElementSibling.value.trim();
                if (texto && !cuidados[key].some(v=>normal(v)===normal(texto))) {
                  cuidados[key]=cuidados[key].filter(v=>v.trim());
                  cuidados[key].push(texto);
                }
              });
              Object.keys(camposCuidados).forEach(mostrarCuidados);actualizar();closeModal();
              estado.textContent="Cuidados agregados. Puedes seguir editándolos.";
              conservarCuidados();
            };
          } catch(err){if(body.isConnected)estado.textContent=err.message || "No se obtuvo una propuesta. Puedes continuar con las listas.";}
          finally {sugerir.disabled=boton.disabled=false;}
        };
        const selector=body.querySelector("#rxFormato"), aviso=body.querySelector("#rxFormatoEstado");
        const base=plantilla, formatos=new Map(),hojas=new Map();
        const tipo=p=>p?.campos?.tratamientoJustificante?"JUSTIFICANTE":p?.hoja?.trim().toUpperCase() || "RECETA";
        let elegido=tipo(base);
        const etiquetas={"RECETA":"Receta","JUSTIFICANTE":"Resumen clínico"};
        const formatoBox=body.querySelector("#rxSelector");
        if(inlineMount?.onFormats)formatoBox.remove();
        const syncFormatTabs=()=>{
          if(!inlineMount?.onFormats || !vigente())return;
          const opts=[...selector.options].map(o=>({value:o.value,label:o.textContent}));
          inlineMount.onFormats(opts,elegido,val=>{
            if(val===elegido || cambiando)return;
            selector.value=val;
            selector.onchange();
          });
        };
        const presentar=()=>{
          justificante=Boolean(diseno?.campos.tratamientoJustificante);
          Armador.activar(inlineMount?.topSlot,Armador.estilo(justificante));
          panelFirma.hidden=true;
          body.querySelector(".rx-identificadores").hidden=justificante;
          body.querySelector("#rxReceta").hidden=justificante;
          body.querySelector("#rxJustificante").hidden=!justificante;
          api.setDocument(etiquetas[elegido] || "Receta",justificante?"Escribe y revisa el resumen clínico antes de generar el PDF.":
            guardarCuidados && mismoMedico()?"Las indicaciones y los signos de alarma se guardan en el borrador de la nota.":"Revisa el tratamiento antes de imprimir.",
            nombreArchivo());
          syncFormatTabs();
          inlineMount?.onSignState?.(firmaActiva, Boolean(firmaGuardada));
          window.DictadoReceta?.refresh();
        };
        const cargarFormatos=async()=>{
          if(base?.nativa){
            for(const [k,titulo] of Object.entries(etiquetas)){
              selector.add(new Option(titulo,k));
              formatos.set(k,{plantilla:Armador.nativa(k==="JUSTIFICANTE",medico),fondo:""});
            }
            selector.value=elegido;
            formatoBox.hidden=false;
            syncFormatTabs();
            return;
          }
          if(!base || !mismoMedico() || (!libro && !base.libro_asociado && !["xlsx","xlsm"].includes(base.formato)))return;
          if(!libro){
            if(!base.original)return;
            aviso.textContent="Buscando formatos del libro…";
            libro=await leerLibro(base);
          }
          if(!vigente())return;
          for(const hoja of libro.sheets){
            const k=hoja.name.trim().toUpperCase();
            if(Object.hasOwn(etiquetas,k))hojas.set(k,hoja);
          }
          formatos.set(elegido,{plantilla:base,fondo});
          selector.replaceChildren();
          for(const k of new Set([...Object.keys(etiquetas),elegido])){
            if(k===elegido || hojas.has(k))selector.add(new Option(etiquetas[k] || k,k));
          }
          selector.value=elegido;
          formatoBox.hidden=selector.options.length<2;
          aviso.textContent="";
          syncFormatTabs();
          if(formatoInicial && formatoInicial!==elegido && hojas.has(formatoInicial)){
            selector.value=formatoInicial;
            await selector.onchange();
          }
        };
        selector.onchange=async()=>{
          if(!vigente() || cambiando)return;
          const k=selector.value;
          cambiando=selector.disabled=true;
          aviso.textContent="Preparando formato…";
          try{
            if(!formatos.has(k)){
              const p=await generarHoja(hojas.get(k),vigente);
              if(!p || !vigente())return;
              p.contacto={...p.contacto,...base.contacto};
              formatos.set(k,{plantilla:p,fondo:fondoOriginal(p)});
            }
            ({plantilla,fondo}=formatos.get(k));
            ancho=plantilla.ancho_cm*pxCm;alto=plantilla.alto_cm*pxCm;
            diseno=disenoDe(plantilla);area=diseno.area;elegido=k;
            presentar();actualizar();aviso.textContent="";
          }catch(e){selector.value=elegido;aviso.textContent=e.message;}
          finally{cambiando=selector.disabled=false;syncFormatTabs();}
        };
        if (!soloEntrega) {
          presentar();
          mostrarMedicamentos();
          dibujar();
          cargarFormatos().catch(e=>{if(vigente())aviso.textContent=e.message;});
        }
        const hooks = {onPaperChange:ajustar,restorePreview:ajustar,
          onClose(){conservarCuidados();if(asistente?.isConnected)closeModal();volverEntrega?.();},
          preparePrint(paper,orientation){
            if(!justificante)favoritos.validar();
            if(paginas.querySelector("[data-procesando]"))throw Error("Espera a que se preparen las imágenes.");
            if(!vigente() || cambiando)throw Error("Comprueba el expediente y espera a que se cargue el formato.");
            const dx=diagnosticos();
            if(visible("diagnostico") && !dx.diagnostico_principal && dx.diagnosticos_adicionales.length)throw Error("Escribe el diagnóstico principal antes de imprimir los adicionales.");
            if(justificante && !textoLibre.value.trim())throw Error("Escribe el texto del justificante antes de imprimir.");
            if (!justificante && !items.length && !Object.entries(cuidados).some(([k,lineas])=>visible(k) && lineas.some(v=>v.trim()))) throw Error("Agrega medicamentos o contenido en una sección visible antes de imprimir.");
            dibujar();
            paginas.style.display="block";paginas.style.gap="0";
            wraps.forEach(w=>PrintDialog.applyScaleToWrapper(w,ancho,alto,paper,orientation));
            return paginas;
          }};
        if (inlineMount?.topSlot) {
          body.querySelector(".rx-editor").prepend(inlineMount.topSlot);
        }
        if (inlineMount?.onReady) {
          const getSnapshot = () => {
            const {diagnostico_principal: dp, diagnosticos_adicionales: da, texto} = diagnosticos();
            return {
              folio: folioVista, filasDx:diagnosticos.snapshot(), formato:elegido, resumen:textoLibre.value,
              tratamientoResumen:body.querySelector("#rxTratamientoJustificante").value,
              recomendacionesResumen:body.querySelector("#rxRecomendacionesJustificante").value,
              paciente: {...paciente,diagnosticos:texto},
              diagnostico_principal: dp,
              diagnosticos_adicionales: da,
              medicamentos: items.map(m => ({...m})),
              cuidados: leerCuidados(),
            };
          };
          let esperaNombre;
          const firmaLista=cargarFirmaGuardada().then(Boolean);
          inlineMount.onReady({
            ajustesActuales(){
              return {plantilla:plantillaGuardada,logo,personal:AppState.status.logo,archivoLibro,libro,
                marca_agua:AppState.marcaAgua,firma:firmaGuardada,firmaLista};
            },
            setPaciente(nuevoPac,escribiendo=false) {
              paciente = {...nuevoPac};
              favoritos.revisar();
              contexto.paciente = paciente;
              if (nuevoPac.peso !== undefined) contexto.peso = nuevoPac.peso;
              clearTimeout(esperaNombre);
              if(escribiendo) esperaNombre=setTimeout(()=>{if(vigente())actualizar();},130);
              else actualizar();
            },
            setMedico(nuevoMed) {
              medico = {...nuevoMed};
              if(diseno?.nativa)diseno.contacto=Armador.nativa(justificante,medico).contacto;
              contexto.medico = medico;
              actualizar();
            },
            diagnosticosExcel: diagnosticos.excel,
            leerDiagnosticos: diagnosticos,
            actualizarImagen(datos){
              if("firma" in datos && firmaGuardada===datos.firma)return;
              if("logo" in datos)logo=datos.logo;
              if("personal" in datos)AppState.status.logo=datos.personal;
              if("firma" in datos && firmaGuardada!==datos.firma){
                firmaGuardada=datos.firma;firmaActiva=false;aplicarFirma();
              }else actualizar();
            },
            actualizarDiseno(){
              if(!plantilla)return false;
              Armador.activar(inlineMount.topSlot,Armador.estilo(justificante));
              actualizar();
              return true;
            },
            toggleFirma: alternarFirma,
            isFirmada: () => firmaActiva,
            esJustificante: () => justificante,
            getFilename: nombreArchivo,
            getSnapshot,
            snapshotVoz(){
              const pacActual={...leerPacienteFormulario()};
              const dx=diagnosticos();
              return {
                paciente:pacActual,
                diagnostico_principal:dx.diagnostico_principal,
                filasDx:diagnosticos.snapshot(),
                medicamentos:items.map(m=>({...m})),
                cuidados:leerCuidados(),
                resumen:textoLibre.value,
                tratamientoResumen:body.querySelector("#rxTratamientoJustificante").value,
                recomendacionesResumen:body.querySelector("#rxRecomendacionesJustificante").value,
              };
            },
            restaurarVoz(snap){
              if(!snap)return;
              const p=snap.paciente || {};
              const set=(id,val)=>{const el=document.getElementById(id);if(el)el.value=val ?? "";};
              set("pacNombre",p.nombre);
              set("pacEdad",p.edad_texto);
              set("pacPeso",p.peso);
              set("pacAlergias",p.alergias);
              const sexoHidden=document.getElementById("pacSexo");
              if(sexoHidden){
                sexoHidden.value=p.sexo || "";
                document.querySelectorAll("[data-pac-sexo]").forEach(b=>{
                  const act=sexoHidden.value===b.dataset.pacSexo;
                  b.setAttribute("aria-pressed",String(act));
                  b.hidden=b.dataset.pacSexo==="Intersexual" && !act;
                });
              }
              paciente={...leerPacienteFormulario()};
              window.AppState.pacienteActual=paciente;
              contexto.paciente=paciente;
              diagnosticos.restaurar(snap.filasDx);
              items=(snap.medicamentos || []).map(m=>({...m}));
              for(const k of Object.keys(camposCuidados)){
                cuidados[k]=[...(snap.cuidados?.[k] || [])];
                mostrarCuidados(k);
              }
              textoLibre.value=snap.resumen || "";
              body.querySelector("#rxTratamientoJustificante").value=snap.tratamientoResumen || "";
              body.querySelector("#rxRecomendacionesJustificante").value=snap.recomendacionesResumen || "";
              cambioMedicamentos();
            },
            aplicarVoz(datos,{esIA=false}={}){
              const tocados=[];
              const setPac=(id,val)=>{
                if(!val)return false;
                const el=document.getElementById(id);
                if(!el || el.value===String(val))return false;
                el.value=String(val);
                tocados.push("#"+id);
                return true;
              };
              let cambioPac=false;
              if(setPac("pacNombre",datos.nombre))cambioPac=true;
              if(setPac("pacEdad",datos.edad))cambioPac=true;
              if(setPac("pacPeso",datos.peso))cambioPac=true;
              if(setPac("pacAlergias",datos.alergias))cambioPac=true;
              if(datos.sexo){
                const sexoHidden=document.getElementById("pacSexo");
                if(sexoHidden && sexoHidden.value!==datos.sexo){
                  sexoHidden.value=datos.sexo;
                  document.querySelectorAll("[data-pac-sexo]").forEach(b=>{
                    const act=sexoHidden.value===b.dataset.pacSexo;
                    b.setAttribute("aria-pressed",String(act));
                    b.hidden=b.dataset.pacSexo==="Intersexual" && !act;
                  });
                  tocados.push(".pac-sexo");
                  cambioPac=true;
                }
              }
              if(cambioPac){
                paciente={...leerPacienteFormulario()};
                window.AppState.pacienteActual=paciente;
                contexto.paciente=paciente;
                if(paciente.peso)contexto.peso=paciente.peso;
              }
              if(datos.diagnostico_principal){
                const dxEl=body.querySelector("#rxDiagnostico");
                if(dxEl && dxEl.value!==datos.diagnostico_principal){
                  diagnosticos.setPrincipal(datos.diagnostico_principal);
                  tocados.push("#rxDiagnostico");
                }
              }
              if(Array.isArray(datos.diagnosticos_adicionales) && datos.diagnosticos_adicionales.length){
                diagnosticos.mergeAdicionales(datos.diagnosticos_adicionales);
                tocados.push(".arm-dx");
              }
              const normalKey=s=>String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," ").trim().toLowerCase();
              if(justificante){
                if(datos.resumen_clinico && textoLibre.value!==datos.resumen_clinico){
                  textoLibre.value=datos.resumen_clinico;
                  tocados.push("#rxTextoJustificante");
                }
                const tratRes=body.querySelector("#rxTratamientoJustificante");
                if(datos.tratamiento_resumen && tratRes.value!==datos.tratamiento_resumen){
                  tratRes.value=datos.tratamiento_resumen;
                  tocados.push("#rxTratamientoJustificante");
                }
                const recRes=body.querySelector("#rxRecomendacionesJustificante");
                if(datos.recomendaciones_resumen && recRes.value!==datos.recomendaciones_resumen){
                  recRes.value=datos.recomendaciones_resumen;
                  tocados.push("#rxRecomendacionesJustificante");
                }
              }else{
                let cambioMed=false;
                const quitados=Array.isArray(datos.quitar_medicamentos) ? datos.quitar_medicamentos.map(normalKey).filter(Boolean) : [];
                if(quitados.length && items.length){
                  const antes=items.length;
                  items=items.filter(m=>{
                    const k=normalKey(m.medicamento);
                    return !quitados.some(q=>k===q || k.includes(q) || (q.length>=5 && q.includes(k.split(" ")[0])));
                  });
                  if(items.length!==antes)cambioMed=true;
                }
                if(Array.isArray(datos.medicamentos) && datos.medicamentos.length){
                  for(const raw of datos.medicamentos){
                    const nm=String(raw?.medicamento || "").trim().toUpperCase();
                    if(!nm)continue;
                    const nmKey=normalKey(nm);
                    if(quitados.some(q=>nmKey===q || nmKey.includes(q)))continue;
                    const viaLimpia=String(raw.via || "").trim().toUpperCase().replace(/^(?:POR\s+)?V[IÍ]A\s+/,"");
                    const dosisConVerbo=raw.dosis && viaLimpia ? RecetarioHelper.conVerbo(String(raw.dosis).toUpperCase(),viaLimpia) : String(raw.dosis || "").toUpperCase();
                    const pautaStd=[dosisConVerbo,viaLimpia?"VÍA "+viaLimpia:"",String(raw.frecuencia || "").toUpperCase()].filter(Boolean).join(" ");
                    const nuevo=prepararMedicamento({
                      medicamento:nm,
                      dosis:dosisConVerbo,
                      via:viaLimpia,
                      frecuencia:String(raw.frecuencia || "").toUpperCase(),
                      duracion:String(raw.duracion || "").toUpperCase(),
                      cantidad:raw.cantidad || "",
                      indicacion:raw.indicacion || "",
                      posologia:raw.posologia ? String(raw.posologia).replace(/[.,;]+$/,"").trim() : pautaStd,
                    });
                    const baseNombre=nmKey.split(/\s+\d/)[0].trim();
                    const idx=items.findIndex(m=>{
                      const mk=normalKey(m.medicamento);
                      return mk===nmKey || (baseNombre.length>=4 && mk.split(/\s+\d/)[0].trim()===baseNombre);
                    });
                    if(idx>=0){
                      if(esIA || (nuevo.posologia && nuevo.posologia.length>(items[idx].posologia || "").length)){
                        items[idx]={...items[idx],...nuevo,indicacion:nuevo.indicacion || items[idx].indicacion || ""};
                        cambioMed=true;
                      }
                    }else{
                      items.push(nuevo);
                      cambioMed=true;
                    }
                  }
                }
                if(cambioMed){
                  tocados.push("#rxMedicamentos");
                  mostrarMedicamentos();
                }
                for(const k of Object.keys(camposCuidados)){
                  const incoming=Array.isArray(datos[k]) ? datos[k].map(v=>String(v || "").trim()).filter(Boolean) : [];
                  if(!incoming.length)continue;
                  let cambioC=false;
                  if(esIA){
                    cuidados[k]=incoming;
                    cambioC=true;
                  }else{
                    const actuales=cuidados[k].filter(v=>v.trim());
                    const vistos=new Set(actuales.map(normalKey));
                    for(const v of incoming){
                      if(!vistos.has(normalKey(v))){
                        vistos.add(normalKey(v));
                        actuales.push(v);
                        cambioC=true;
                      }
                    }
                    if(cambioC)cuidados[k]=actuales;
                  }
                  if(cambioC){
                    mostrarCuidados(k);
                    tocados.push(`.rx-care-${k}`);
                  }
                }
              }
              if(tocados.length){
                if(firmaActiva){firmaActiva=false;aplicarFirma();}
                else actualizar();
              }
              return tocados;
            },
            enfocarCampo(key){
              const map={
                paciente:"#pacNombre",
                edad:"#pacEdad",
                alergias:"#pacAlergias",
                peso:"#pacPeso",
                dx:"#rxDiagnostico",
                meds:"#rxAsistente",
                indicaciones:'[data-rx-cuidados="indicaciones"] input',
                alarmas:'[data-rx-cuidados="alarmas"] input',
                resumen:"#rxTextoJustificante",
                tratamientoResumen:"#rxTratamientoJustificante",
                recomendacionesResumen:"#rxRecomendacionesJustificante",
              };
              const target=document.querySelector(map[key] || "");
              if(!target)return;
              target.scrollIntoView({block:"center",behavior:"smooth"});
              target.focus({preventScroll:true});
              target.classList.remove("voice-highlight");
              void target.offsetWidth;
              target.classList.add("voice-highlight");
              setTimeout(()=>target.classList.remove("voice-highlight"),1400);
            },
            ajustar,
            preparePrint: hooks.preparePrint,
            restorePreview: hooks.restorePreview,
            setOrientation: () => ajustar(),
            setZoom: () => ajustar(),
          });
          firmaLista.then(()=>{if(vigente())inlineMount?.onSignState?.(firmaActiva,Boolean(firmaGuardada));});
        }
        if (soloEntrega || incluirEntrega) {
          const preparar=()=>{
            const paper=api.getPaper(),orientation=api.getOrientation();
            const html=PrintDialog.clonePrintableHtml(hooks.preparePrint(paper,orientation));
            return {html,paper,orientation,filename:nombreArchivo()};
          };
          if (soloEntrega) return preparar();
          const datosRevision=()=>{
            const {diagnostico_principal,diagnosticos_adicionales}=diagnosticos();
            return {medicamentos:items.map(m=>({...m})),diagnostico_principal,diagnosticos_adicionales,...leerCuidados()};
          };
          const inicial=JSON.stringify(datosRevision());
          let incluida=false;
          const alCerrar=hooks.onClose;
          hooks.onClose=()=>{
            try {
              if(incluida || justificante || !vigente() || !mismoMedico())return;
              const datos=datosRevision();
              if(JSON.stringify(datos)===inicial)return;
              let pdf=null;
              try {pdf=preparar();} catch(e) {toast(e.message,"warn");}
              incluirEntrega(pdf,datos,false);
            } catch(e) {toast(e.message,"warn");}
            finally {alCerrar();}
          };
          const agregar = document.createElement("button");
          agregar.type="button";
          agregar.className="btn btn-soft btn-sm";
          agregar.textContent=volverEntrega?"Confirmar receta y volver":"Incluir en entrega";
          agregar.onclick=()=>{
            try {
              if (justificante) throw Error("Selecciona un formato de receta.");
              if (!mismoMedico()) throw Error("Solo el médico de la receta puede prepararla para entrega.");
              incluirEntrega(preparar(),datosRevision(),true);
              incluida=true;
              PrintDialog.closePreviewModal();
              toast("Receta incluida en la entrega de esta nota.");
            } catch(e) { ajustar(); toast(e.message,"warn"); }
          };
          body.querySelector(".rx-editor").prepend(agregar);
        }
        return hooks;
      }};
    if (soloEntrega) {
      if (!mismoMedico()) throw Error("Solo el médico autor puede firmar esta receta.");
      if (justificante) throw Error("Selecciona una receta en «Revisar receta».");
      const cuerpo=document.createElement("div");
      cuerpo.style.cssText="position:fixed;left:-20000px;top:0;visibility:hidden";
      cuerpo.inert=true;
      document.body.append(cuerpo);
      try {
        return vista.mountBody(cuerpo,{getPaper:()=>"carta",getOrientation:()=>vista.defaultOrientation});
      } finally { cuerpo.remove(); }
    }
    if (inlineMount?.body) {
      inlineMount.body.replaceChildren();
      return vista.mountBody(inlineMount.body, inlineMount.api);
    }
    PrintDialog.openPreviewModal(vista);
    return true;
  }
  function ejemploArmador(root,plantilla,resumen,cfg,src,ma,muestra,verificacion,medico=AppState.user){
    const coincide=plantilla?.campos && resumen===Boolean(plantilla.campos.tratamientoJustificante);
    const p=coincide ? plantilla : Armador.nativa(resumen,medico);
    const d=disenoDe(p);
    if(coincide)root.innerHTML='<div style="position:absolute;inset:0;overflow:hidden">'+fondoOriginal(p)+'</div>';
    const datos={paciente:"PACIENTE DE EJEMPLO",mediciones:muestra,edad:"42 años",sexo:"Femenino",diagnostico:"Diagnóstico de ejemplo",
      indicaciones:"• Indicaciones de ejemplo",alarmas:"• Signos de alarma",tratamientoJustificante:"Tratamiento de ejemplo",recomendaciones:resumen?"Recomendaciones de ejemplo":"• Recomendaciones de ejemplo"};
    const muestraTexto=(k,valor)=>cfg.tipografia?.[k]?.texto?.alineacion==="justify"?
      valor+". Este párrafo muestra cómo se distribuyen las palabras entre los márgenes de la sección cuando el texto ocupa varias líneas. La última línea queda a la izquierda.":valor;
    for(const k of ["indicaciones","recomendaciones","alarmas","tratamientoJustificante"]){
      datos[k]=muestraTexto(k==="tratamientoJustificante"?"tratamiento":k,datos[k]);
    }
    imprimirCampos(root,d,medico,datos,src.logo,src.firma,"RX-EJEMPLO",{config:cfg,logo2:src.logo2,marcaAgua:ma,mostrarQR:AppState.mostrarQR,verificacion});
    if(d.renglones.length)imprimirRenglon(root,d.renglones[0],{medicamento:"MEDICAMENTO DE EJEMPLO",posologia:"Dosis, vía y frecuencia",duracion:"Duración"},0,d.area.letra,new Set(),cfg);
    else escribir(root,d.area,resumen?muestraTexto("resumen","Texto del resumen clínico"):"1. Medicamento de ejemplo",{letra:12},"left",resumen?"resumen":"medicamentos",null,cfg);
  }
  return {configurar,desdeNota,abrirVista,firmaPrivada,cuidadosGuardados,ejemploArmador};
})();

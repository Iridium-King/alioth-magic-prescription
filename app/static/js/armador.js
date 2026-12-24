window.Armador = (() => {
  const nombres = { vitales: "Signos vitales", somato: "Somatometría" };
  const campos = {
    vitales: [
      ["ta", "TA", "mmHg", "120/80"], ["fc", "FC", "lpm", "70"], ["fr", "FR", "rpm", "16"],
      ["temp", "Temp.", "°C", "36.5"], ["spo2", "SpO₂", "%", "98"]
    ],
    somato: [
      ["peso", "Peso", "kg", "68"], ["talla", "Talla", "cm", "170"],
      ["imc", "IMC", "kg/m²", "23.5"], ["cintura", "Cintura", "cm", "84"]
    ]
  };
  const paleta = {
    titulo: ["Título", "#002060"], subtitulo: ["Subtítulo", "#315c88"], direccion: ["Dirección", "#002060"], paciente: ["Paciente", "#f0f1f3"],
    edad:["Edad","#ffffff"], sexo:["Sexo","#ffffff"], fecha:["Fecha","#ffffff"], diagnostico:["Diagnóstico","#ffffff"], folio:["Folio","#09295d"],
    medicamentos: ["Medicamentos", "#09295d"], indicaciones: ["Indicaciones", "#09295d"],
    alarmas: ["Signos de alarma", "#c62540"], resumen: ["Resumen clínico", "#09295d"],
    tratamiento: ["Tratamiento", "#09295d"], recomendaciones: ["Recomendaciones", "#09295d"],
    contacto: ["Teléfono y correo", "#002060"],
    vitales: [nombres.vitales, "#e9f1fc"], somato: [nombres.somato, "#e9f1fc"]
  };
  const inicial = () => ({encabezado:"original", colores:{}, vitales:"no", somato:"no"});
  const estilo = (resumen, opciones = AppState.armador || {}) =>
    opciones[resumen ? "resumen" : "receta"] || opciones.base || inicial();
  const color = (cfg, k) => cfg.colores?.[k] || paleta[k][1];
  function tinta(hex) {
    const [r,g,b] = hex.slice(1).match(/../g).map(n => {
      const v = parseInt(n,16)/255;
      return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4;
    });
    return .2126*r + .7152*g + .0722*b > .179 ? "#101828" : "#ffffff";
  }
  function pintar(el, cfg, k) {
    const fondo = color(cfg,k);
    el.style.backgroundColor = fondo;
    el.style.color = tinta(fondo);
  }

  function captura(node, iniciales) {
    const iconos = { vitales: ["activity", "rose"], somato: ["ruler", "cyan"] };
    for (const [grupo, lista] of Object.entries(campos)) {
      const [icono, colorIco] = iconos[grupo];
      const panel = document.createElement("fieldset");
      panel.className = "arm-medidas";
      panel.dataset.medidas = grupo;
      panel.hidden = true;
      panel.innerHTML = `<legend><span class="rx-sec-title"><span class="rx-sec-ico rx-ico-${colorIco}">${uiIcon(icono)}</span>${nombres[grupo]}</span></legend><div class="rx-pac-grid">` +
        lista.filter(([k]) => k !== "peso").map(([k,label,unidad]) =>
          `<div><label for="pac-${k}">${label} (${unidad})</label>
           <input id="pac-${k}" data-medida="${k}" type="text" maxlength="12" inputmode="${k==="ta"?"text":"decimal"}" autocomplete="off"></div>`
        ).join("") + "</div>";
      node.append(panel);
    }
    node.querySelectorAll("[data-medida]").forEach(el => el.value = iniciales?.[el.dataset.medida] || "");
  }
  function activar(node, cfg) {
    node?.querySelectorAll("[data-medidas]").forEach(el => {
      const modo = cfg[el.dataset.medidas];
      el.hidden = !modo || modo === "no";
    });
  }
  function leer() {
    return Object.fromEntries([...document.querySelectorAll("#pacCard [data-medida]")]
      .filter(el => el.value.trim()).map(el => [el.dataset.medida, el.value.trim()]));
  }
  function series(cfg, datos) {
    return Object.entries(campos).flatMap(([k,lista]) => {
      const donde = cfg[k];
      if (!["inicio","fin","libre"].includes(donde)) return [];
      const texto = lista.filter(([id]) => String(datos?.[id] ?? "").trim())
        .map(([id,label,unidad]) => `${label} ${datos[id]} ${unidad}`).join("   ·   ");
      return texto ? [{k,donde,texto}] : [];
    });
  }
  const muestra = Object.fromEntries(Object.values(campos).flat().map(([k,,,valor])=>[k,valor]));
  const clavePos = k => "pos"+k[0].toUpperCase()+k.slice(1);
  const posicion = (k,cfg,ma) => cfg[clavePos(k)] || ({
    agua:{x:50,y:50,tamano:ma?.tamano ?? 55}, firma:{x:50,y:84,tamano:40},
    vitales:{x:50,y:15,tamano:94}, somato:{x:50,y:18,tamano:94}
  })[k];
  function situar(el,k,cfg,ma) {
    const {x,y,tamano} = posicion(k,cfg,ma);
    const altura = k==="firma" ? tamano*.24 : k==="agua" ? tamano : 2.4;
    Object.assign(el.style,{position:"absolute",left:x+"%",top:y+"%",width:tamano+"%",height:altura+"%",
      transform:`translate(-${x}%, -${y}%)`,boxSizing:"border-box",objectFit:"contain"});
    el.dataset.mover = k;
    if(k==="firma")girarFirma(el,cfg,x,y);
  }
  function girarFirma(img,cfg,x=50,y=50) {
    const grados=cfg.giroFirma;
    if(cfg.firmaLibre && cfg.posFirma){
      img.style.transform="translate(-50%, -50%) rotate("+(grados||0)+"deg)";
      return;
    }
    if(!grados)return;
    const a=grados*Math.PI/180, c=Math.abs(Math.cos(a)), s=Math.abs(Math.sin(a));
    const w=img.offsetWidth,h=img.offsetHeight;
    const dx=(.5-x/100)*(w*c+h*s-w),dy=(.5-y/100)*(w*s+h*c-h);
    img.style.transform+=" translate("+dx+"px,"+dy+"px) rotate("+grados+"deg)";
  }
  function ficha(root, cfg, datos, contenedor) {
    const grupos = series(cfg, datos);
    const alInicio = grupos.filter(g=>g.donde==="inicio").length;
    const alFinal = grupos.filter(g=>g.donde==="fin").length;
    const extenso = contenedor?.querySelector(".rx-id-diagnostico b")?.textContent.length>75;
    if (contenedor && (alInicio || alFinal || extenso)) {
      contenedor.classList.add("arm-compacta");
      if(extenso) {
        contenedor.classList.add("arm-dx-amplio");
        contenedor.insertBefore(contenedor.querySelector(".rx-id-fecha"),contenedor.querySelector(".rx-id-diagnostico"));
      }
      contenedor.style.gridTemplateRows = "1fr ".repeat(alInicio) +
        (extenso ? "1.45fr 1.95fr " : "1.4fr 1.2fr ") + "1fr ".repeat(alFinal);
    }
    const previo = contenedor?.firstChild;
    for (const {k,donde,texto} of grupos) {
      const fila = document.createElement("div");
      fila.className = "arm-fila";
      fila.innerHTML = `<strong>${nombres[k]}</strong><span>${escHtml(texto)}</span>`;
      pintar(fila,cfg,k);
      TipografiaReceta.aplicar(fila.firstChild,cfg,k,"titulo");
      const letra=TipografiaReceta.aplicar(fila.lastChild,cfg,k,"texto",9);
      if (donde==="libre") {
        situar(fila,k,cfg);
        fila.classList.add("arm-libre");
        root.append(fila);
      } else if (contenedor) {
        contenedor.insertBefore(fila, donde==="inicio" ? previo : null);
      } else {
        const lineas = root.querySelector("[data-rx-lineas]");
        if (lineas && donde==="inicio") lineas.before(fila);
        else if(lineas) lineas.after(fila);
        else {situar(fila,k,cfg);fila.classList.add("arm-libre");root.append(fila);}
      }
      const textoEl = fila.lastChild;
      TipografiaReceta.ajustar(fila.firstChild,fila.clientHeight,fila.clientWidth*.35);
      for(let pt=letra;pt>6 && (textoEl.scrollWidth>textoEl.clientWidth+1 || textoEl.scrollHeight>fila.clientHeight+1);pt-=.5) textoEl.style.fontSize=(pt-.5)+"pt";
      if (fila.clientWidth && (textoEl.scrollWidth>textoEl.clientWidth+1 || fila.scrollWidth>fila.clientWidth+1))
        throw Error("Amplía la sección de "+nombres[k]+" o acorta los valores.");
    }
  }

  // Transformaciones sobre una copia local de los píxeles, sin sustituir el archivo.
  function efecto(pixels, width, alto, cfg) {
    const {tono,quitar,tolerancia=35} = cfg;
    const extremos = [0,width-1,width*(alto-1),width*alto-1].map(i=>i*4);
    const fondo = [0,1,2].map(c => extremos.map(i=>pixels[i+3]<16 ? 255 : pixels[i+c]).sort((a,b)=>a-b)[2]);
    for(let i=0;i<pixels.length;i+=4) {
      const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
      if(quitar) {
        const dist=Math.max(Math.abs(r-fondo[0]),Math.abs(g-fondo[1]),Math.abs(b-fondo[2]));
        pixels[i+3]*=Math.max(0,Math.min(1,(dist-tolerancia)/16));
      }
      if(tono==="gris" || tono==="bn") {
        const gris=.2126*r+.7152*g+.0722*b;
        pixels[i]=pixels[i+1]=pixels[i+2]=tono==="bn" ? (gris<150?0:255) : gris;
      }
    }
  }
  const cache = new Map();
  function imagen(el, tipo, src, cfg) {
    const fx = cfg[tipo] || {};
    if(tipo==="logo" || tipo==="logo2")el.dataset.logotipo=tipo;
    if(fx.sombra){
      const {color,opacidad,x,y,desenfoque}=fx.sombra;
      const alpha=Math.round(opacidad*2.55).toString(16).padStart(2,"0");
      el.style.filter="drop-shadow("+x+"px "+y+"px "+desenfoque+"px "+color+alpha+")";
    }
    const filtro=fx.quitar || fx.tono==="gris" || fx.tono==="bn";
    if (!filtro && !fx.recorte) { el.src=src; return; }
    const key=JSON.stringify([fx.recorte,fx.tono,fx.quitar,fx.tolerancia]);
    let item=cache.get(tipo);
    if(!item || item.src!==src || item.key!==key) {
      item={src,key};
      cache.set(tipo,item);
      const img=new Image();
      img.src=src;
      item.lista=img.decode().then(()=>{
        const canvas=document.createElement("canvas");
        const {izq=0,der=0,sup=0,inf=0}=fx.recorte || {};
        const w=img.naturalWidth,h=img.naturalHeight;
        const x=Math.floor(w*izq/100), y=Math.floor(h*sup/100);
        canvas.width=w-x-Math.floor(w*der/100);
        canvas.height=h-y-Math.floor(h*inf/100);
        const ctx=canvas.getContext("2d");
        ctx.drawImage(img,-x,-y);
        if(filtro){
          const datos=ctx.getImageData(0,0,canvas.width,canvas.height);
          efecto(datos.data,canvas.width,canvas.height,fx);
          ctx.putImageData(datos,0,0);
        }
        item.url=canvas.toDataURL("image/png");
      }).catch(()=>{item.error=true;});
    }
    if(item.url) el.src=item.url;
    else {
      el.dataset.procesando="1";
      item.lista.then(()=>{
        if(item.url) {el.src=item.url;delete el.dataset.procesando;}
        else if(el.isConnected) toast("No se pudo aplicar el efecto de imagen. Revisa el archivo.","err");
      });
    }
  }
  // En la plantilla importada el distintivo forma parte de la misma imagen que la barra.
  function distintivo(root,src,oculto,centro){
    let item=cache.get("distintivo");
    if(!item || item.src!==src){
      const fondo=new Image();
      fondo.src=src;
      item={src};
      cache.set("distintivo",item);
      item.lista=fondo.decode().then(()=>{
        const c=document.createElement("canvas"), ctx=c.getContext("2d");
        const w=fondo.naturalWidth,h=fondo.naturalHeight;
        c.width=Math.ceil(w*.1);
        c.height=Math.ceil(h*.07);
        ctx.drawImage(fondo,-Math.floor(w*.90),-Math.floor(h*.886));
        const pixels=ctx.getImageData(0,0,c.width,c.height);
        const p=pixels.data;
        let x1=c.width,y1=c.height,x2=0,y2=0,n=0;
        for(let i=0;i<p.length;i+=4){
          const r=p[i],g=p[i+1],b=p[i+2];
          if(g<85 || g-b<28 || r>g+10 || !p[i+3]){p[i+3]=0;continue;}
          const x=i/4%c.width,y=Math.floor(i/4/c.width);
          x1=Math.min(x1,x);x2=Math.max(x2,x);
          y1=Math.min(y1,y);y2=Math.max(y2,y);n++;
        }
        if(n<c.width*c.height*.02 || x2-x1<c.width*.2 || x2-x1>c.width*.9 || y2-y1<c.height*.3)return;
        // Conserva los detalles blancos interiores del símbolo sobre la banda oscura.
        for(let y=y1;y<=y2;y++){
          const fila=y*c.width*4;
          if(p[fila]+p[fila+1]+p[fila+2]>600)continue;
          let izq=fila+x1*4,der=fila+x2*4;
          while(izq<der && !p[izq+3])izq+=4;
          while(der>izq && !p[der+3])der-=4;
          for(let i=izq;i<der;i+=4)if(Math.min(p[i],p[i+1],p[i+2])>225)p[i+3]=255;
        }
        c.width=x2-x1+1;
        c.height=y2-y1+1;
        ctx.putImageData(pixels,-x1,-y1);
        item.url=c.toDataURL();
      }).catch(()=>{}).finally(()=>{item.listo=true;});
    }
    const capa=document.createElement("div");
    capa.className="rx-pie-contacto";
    root.querySelector(".rx-b3").prepend(capa);
    function mostrar(){
      delete capa.dataset.procesando;
      if(!item.url){capa.remove();return;}
      if(oculto)return;
      const barra=root.querySelector(".rx-contacto");
      if(!barra)return;
      if(!barra.classList.contains("arm-contacto")){
        const fondoBarra=document.createElement("div");
        fondoBarra.className="arm-base-contacto";
        fondoBarra.style.cssText="left:0;width:100%;top:"+barra.style.top+";height:"+barra.style.height;
        barra.before(fondoBarra);
        barra.classList.add("arm-contacto");
      }
      const img=new Image();
      img.className="rx-distintivo";
      img.alt="";
      img.src=item.url;
      img.style.top=centro+"%";
      root.append(img);
    }
    if(item.listo)mostrar();
    else {capa.dataset.procesando="1";item.lista.then(mostrar);}
  }
  async function esperar(root) {
    if(!root?.querySelector("[data-procesando]")) return;
    await Promise.all([...cache.values()].map(v=>v.lista));
    if(root.querySelector("[data-procesando]")) throw Error("No se pudo preparar una imagen. Revisa sus efectos.");
  }
  function marca(root,cfg,ma) {
    if (!ma?.imagen) return;
    const img=document.createElement("img");
    img.className="arm-agua";
    img.alt="";
    situar(img,"agua",cfg,ma);
    img.style.opacity=(cfg.opacidad ?? ma.opacidad*100)/100;
    imagen(img,"agua",ma.imagen,cfg);
    root.append(img);
  }
  function firma(root,cfg,src,rect) {
    if(!src) return;
    const img=document.createElement("img");
    img.alt="Firma personal";
    img.className="arm-firma";
    root.append(img);
    if(!cfg.posFirma && rect) {
      const {x,y,w,h}=rect;
      img.style.cssText=`left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
      img.dataset.mover="firma";
      girarFirma(img,cfg);
    } else situar(img,"firma",cfg);
    imagen(img,"firma",src,cfg);
  }

  const estilosBarra = {
    linea:["linea","texto","texto"], capsula:["capsula","redonda","capsula"],
    cinta:["diagonal","diagonal","diagonal"], marco:["marco","texto","linea"],
    bloque:["recta","recta","recta"]
  };
  const formas = {tema:"Del tema",recta:"Recta",redonda:"Redondeada",capsula:"Cápsula",
    diagonal:"Diagonal",marco:"Contorno",linea:"Subrayada",texto:"Sin fondo"};
  function franja(root,imagen,alt,y,h,x=0,w=100) {
    const img=document.createElement("img");
    img.alt=alt;
    img.className="arm-franja-impresa";
    img.style.cssText="top:"+y+"%;height:"+h+"%;left:"+x+"%;width:"+w+"%";
    img.src=imagen.src;
    root.append(img);
  }
  function encabezado(root,cfg,medico,contacto,logo,resumen,alto=9.8,logo2=AppState.armador?.logoSecundario) {
    const banner=cfg.imagenEncabezado;
    if(banner?.modo==="completo")return franja(root,banner,"Encabezado",0,alto);
    const head=document.createElement("div"), modelo=cfg.encabezado;
    head.className="arm-head arm-"+modelo;
    head.style.height=alto+"%";
    const membrete=document.createElement("div");
    membrete.className="arm-membrete";
    const agregarLogo=(tipo,src)=>{
      if(!src)return;
      const img=document.createElement("img");
      img.alt=tipo==="logo"?"Logotipo":"Segundo logotipo";
      imagen(img,tipo,src,cfg);
      head.append(img);
    };
    agregarLogo("logo",logo);
    head.append(membrete);
    if(cfg.usarLogo2 && modelo!=="original")agregarLogo("logo2",logo2);
    if(head.children.length===3)head.classList.add("arm-doble");
    const textos={
      titulo:cfg.titulo?.trim() || (resumen ? "Resumen clínico" : "Receta médica"),
      subtitulo:modelo!=="original" && cfg.subtitulo?.trim(),
      direccion:cfg.direccion?.trim() || contacto?.direccion || medico.direccion || ""
    };
    const filas=[];
    Object.entries(textos).forEach(([k,valor],i)=>{
      if(!valor)return;
      if(k==="titulo" && banner){
        const img=document.createElement("img");
        img.src=banner.src;
        img.alt="Título";
        img.className="arm-titulo-imagen";
        membrete.append(img);
        filas.push("1.45fr");
        return;
      }
      const barra=document.createElement(k==="titulo"?"b":"span");
      barra.className="arm-barra-"+k;
      barra.textContent=valor;
      let forma=cfg.formas?.[k];
      if(!forma || forma==="tema")forma=estilosBarra[modelo]?.[i];
      if(forma)barra.classList.add("arm-forma-"+forma);
      if(["linea","texto","marco"].includes(forma))barra.style.color=color(cfg,k);
      else pintar(barra,cfg,k);
      filas.push(k==="titulo"?"1.45fr":k==="subtitulo"?".95fr":"1.2fr");
      TipografiaReceta.aplicar(barra,cfg,k);
      membrete.append(barra);
    });
    membrete.style.gridTemplateRows=filas.map(v=>"minmax(0,"+v+")").join(" ");
    if(filas.length===3)head.classList.add("arm-tres");
    root.append(head);
    const doble=head.classList.contains("arm-doble");
    if(modelo==="clasico"){
      const puntos=[...membrete.querySelectorAll('span:not([class*="arm-forma-"])')];
      const diametro=Math.max(0,...puntos.map(el=>parseFloat(getComputedStyle(el,"::before").width)||0));
      if(diametro)membrete.style.paddingLeft="calc("+diametro+"px + var(--espacio-punto))";
    }
    const logos=head.querySelectorAll("[data-logotipo]");
    for(const img of logos){
      const escala=(cfg[img.dataset.logotipo]?.escala ?? 100)/100;
      if(escala===1)continue;
      img.style.maxWidth=(doble?17:22)*escala+"%";
      const alto=head.clientHeight,padding=parseFloat(getComputedStyle(head).paddingTop);
      img.style.height=alto?Math.min(alto,(alto-2*padding)*escala)+"px":Math.min(1,escala)*100+"%";
    }
    function ajustarTexto(){
      for(const el of membrete.children){
        if(el.tagName==="IMG")continue;
        let pt=parseFloat(el.style.fontSize) || (el.tagName==="B"?18:el.classList.contains("arm-barra-subtitulo")?11:9);
        el.style.fontSize=pt+"pt";
        const excede=()=>el.scrollHeight>el.clientHeight+1 || el.scrollWidth>el.clientWidth+1;
        while(pt>6 && excede()){pt-=.5;el.style.fontSize=pt+"pt";}
        if(el.clientWidth && excede())throw Error("Acorta el título, el subtítulo o la dirección del encabezado.");
      }
    }
    ajustarTexto();
    for(const img of logos)if(!img.naturalWidth)img.onload=()=>{
      if(!head.isConnected)return;
      try{ajustarTexto();}catch(err){toast(err.message,"err");}
    };
  }

  function nativa(resumen,medico) {
    const r=(x,y,w,h)=>({x,y,w,h});
    const campos={
      paciente:r(3,10.3,94,3.6), edad:r(3,14,94,2), diagnostico:r(3,16.1,65,2.6), fecha:r(69,16.1,28,2.6),
      medico:r(17,83.67,66,3.45),cedula:r(17,87.5,66,2),
      telefono:r(3,90,94,2),correo:r(3,92,94,2),formacion:r(0,95.5,100,4.5),
      ...(resumen ? {tratamientoJustificante:r(3,56,94,12),recomendaciones:r(3,72,94,10)} :
        {indicaciones:r(3,52.3,94,15),alarmas:r(3,71.1,94,11)})
    };
    const area={...r(6.7,22.4,90,resumen?29:26.4),letra:12};
    const renglones=resumen ? [] : Array.from({length:5},(_,i)=>{
      const y=22.4+i*5.3;
      return [r(7,y,89,2.5),r(7,y+2.5,68,2.45),r(76,y+2.5,20,2.45)];
    });
    return {nativa:true,hoja:resumen?"JUSTIFICANTE":"RECETA",nombre:"Diseño del médico",campos,area,renglones,
      contacto:{telefono:medico.telefono,correo:medico.correo,formacion:medico.formacion,direccion:medico.direccion},
      ancho_cm:21.59,alto_cm:27.94,limpiar:[],estilos:{telefono:{letra:10,color:"#ffffff"},correo:{letra:9,color:"#ffffff"}}};
  }

  const presets = {original:"Original",clasico:"Institucional",linea:"Minimalista",derecha:"Logo derecho",
    capsula:"Cápsula",cinta:"Diagonal",marco:"Contorno",bloque:"Bloques"};
  function opciones(lista, actual) {
    return Object.entries(lista).map(([k,v])=>`<option value="${k}" ${k===actual?"selected":""}>${v}</option>`).join("");
  }
  const rango=(k,label,valor,min,max,unidad="%")=>`<label class="arm-range">${label}<output>${valor}${unidad}</output>
    <input data-rango="${k}" type="range" min="${min}" max="${max}" value="${valor}"></label>`;
  function herramientas(k,cfg,ma) {
    const p=posicion(k,cfg,ma);
    return `<div class="arm-pos" data-pos="${k}">
      ${rango("tamano",nombres[k]?"Ancho":"Tamaño",p.tamano,nombres[k]?40:5,100)}
      ${k==="firma"?rango("giro","Rotación",cfg.giroFirma??0,-180,180,"°"):""}
      ${rango("x","Horizontal",p.x,0,100)}${rango("y","Vertical",p.y,0,100)}
      ${k==="agua"?rango("opacidad","Opacidad",cfg.opacidad??Math.round(ma.opacidad*100),5,60):""}
      <button type="button" class="btn btn-xs" data-reset="${k}">${k==="firma"?"Restablecer posición y giro":"Restablecer posición"}</button>
    </div>`;
  }
  function editorLogo(box,cfg,src,dibujar){
    const k=box.dataset.editarLogo;
    const fx=cfg[k] ||= {};
    const lados={izq:"Izquierda",sup:"Arriba",der:"Derecha",inf:"Abajo"};
    const opuesto={izq:"der",der:"izq",sup:"inf",inf:"sup"};
    const limites={izq:0,der:0,sup:0,inf:0,...fx.recorte};
    box.innerHTML=`<label class="arm-range">Tamaño<output>${fx.escala??100}%</output>
      <input type="range" min="1" max="200" value="${fx.escala??100}" data-escala-logo="${k}"></label>
      <div class="arm-recorte-barra"><strong>Recortar</strong><button type="button" class="btn btn-xs" data-original>Restablecer</button></div>
      <div class="arm-recorte-base">
        <div class="arm-recorte-foto">
          <img alt="Imagen sin recortar" draggable="false">
          <div class="arm-recorte-marco">${["sup izq","sup","sup der","der","inf der","inf","inf izq","izq"].map(l=>`<i data-borde="${l}"></i>`).join("")}</div>
        </div>
      </div>
      <small>Arrastra los bordes para recortar o mueve el marco. También puedes ajustar los márgenes en %.</small>
      <div class="arm-margenes">${Object.entries(lados).map(([lado,nombre])=>`<label>${nombre}<input type="number" min="0" step="1" data-margen="${lado}"></label>`).join("")}</div>
      <small data-nota-logo></small>`;
    const foto=box.querySelector(".arm-recorte-foto"),marco=foto.querySelector(".arm-recorte-marco");
    const escala=box.querySelector("[data-escala-logo]");
    foto.querySelector("img").src=src;
    function mostrar(){
      const {izq,der,sup,inf}=limites;
      marco.style.inset=`${sup}% ${der}% ${inf}% ${izq}%`;
      for(const campo of box.querySelectorAll("[data-margen]")){
        const l=campo.dataset.margen;
        campo.max=99-limites[opuesto[l]];
        if(campo!==document.activeElement || campo.value!=="")campo.value=limites[l];
      }
      escala.previousElementSibling.textContent=escala.value+"%";
    }
    function aplicar(){
      if(Object.values(limites).some(Boolean))fx.recorte={...limites};
      else delete fx.recorte;
      mostrar();
      dibujar();
    }
    const acotar=(valor,max)=>Math.min(max,Math.max(0,Math.round(valor)));
    box.oninput=e=>{
      e.stopPropagation();
      const el=e.target, lado=el.dataset.margen;
      if(el===escala)fx.escala=el.valueAsNumber;
      if(lado && el.value!=="")limites[lado]=acotar(el.valueAsNumber,Number(el.max));
      aplicar();
    };
    box.onfocusout=()=>mostrar();
    box.onclick=e=>{
      e.stopPropagation();
      if(e.target.closest("[data-original]")){
        for(const l in lados)limites[l]=0;
        escala.value=100;
        delete fx.escala;
        aplicar();
      }
    };
    marco.onpointerdown=e=>{
      if(e.button!==0)return;
      e.preventDefault();
      const r=foto.getBoundingClientRect(), inicio={...limites};
      const bordes=e.target.dataset.borde?.split(" ");
      marco.setPointerCapture(e.pointerId);
      marco.onpointermove=mov=>{
        const dx=(mov.clientX-e.clientX)*100/r.width, dy=(mov.clientY-e.clientY)*100/r.height;
        if(bordes){
          const delta={izq:dx,der:-dx,sup:dy,inf:-dy};
          for(const l of bordes)limites[l]=acotar(inicio[l]+delta[l],99-inicio[opuesto[l]]);
        }else{
          const libreX=inicio.izq+inicio.der, libreY=inicio.sup+inicio.inf;
          limites.izq=acotar(inicio.izq+dx,libreX);
          limites.der=libreX-limites.izq;
          limites.sup=acotar(inicio.sup+dy,libreY);
          limites.inf=libreY-limites.sup;
        }
        aplicar();
      };
      marco.onlostpointercapture=()=>{marco.onpointermove=null;};
    };
    mostrar();
  }

  async function editor(panel,alGuardar,obtenerAjustes) {
    const perfil=API.perfil;
    let data=structuredClone(AppState.armador || {}), titular=null;
    data.base ||= inicial();
    const consultar=async()=>{
      const [a,b]=await Promise.all([API.get("/api/auth/receta-plantilla"),API.get("/api/auth/firma-receta")]);
      return {...a,firma:b.firma};
    };
    const archivo=obtenerAjustes?.() || await consultar();
    if(!panel.isConnected) return;
    const ma={},src={};
    function imagenesActuales(){
      const rec=data.recursos;
      Object.assign(ma,rec?.agua!=null ? {imagen:rec.agua,opacidad:rec.opacidad,tamano:rec.tamano} :
        archivo.marca_agua || AppState.marcaAgua);
      Object.assign(src,{logo:rec?.logo??archivo.logo,logo2:data.logoSecundario || "",
        firma:titular?.firma??archivo.firma,agua:ma.imagen});
    }
    imagenesActuales();
    if(!archivo.plantilla && !AppState.armador?.base)data.base.encabezado="clasico";
    let tipo="receta",cfg,vista="elemento",elemento="titulo";
    panel.classList.add("rx-config-modal");
    panel.innerHTML=`<div class="modal-body"><div class="rx-mapper arm-editor">
      <section class="rx-map-workspace">
        <div class="rx-map-toolbar"><strong>Vista de ejemplo</strong>
          <select id="armTipo" aria-label="Formato">${opciones({receta:"Receta",resumen:"Resumen clínico"},tipo)}</select>
          <select id="armZoom" aria-label="Zoom"><option value="ancho">Ajustar al ancho</option><option value="0">Página completa</option><option value="1">100 %</option><option value="1.5">150 %</option></select>
          <button type="button" class="btn btn-sm" id="armAmpliar" aria-pressed="false" title="Mostrar solo la vista previa">Ampliar</button></div>
        <div class="rx-map-stage"><div class="rx-map-sheet"><div class="rx-map-paper"><div id="armPapel"></div></div></div></div>
        <small class="text-muted" id="armAviso" role="status"></small>
      </section>
      <aside class="rx-map-tools">
        <nav class="arm-vistas" aria-label="Herramientas de diseño">
          ${Object.entries({elemento:"Elemento",general:"Diseño",biblioteca:"Plantillas",qr:"QR"}).map(([k,v])=>`<button type="button" class="btn" data-vista="${k}">${v}</button>`).join("")}
        </nav>
        <div class="arm-pagina" data-panel="elemento">
          <label class="arm-elegir">Editar elemento<select id="armSeccionTexto"></select></label>
          <div id="armControles"></div>
        </div>
        <div class="arm-pagina" data-panel="general" hidden>
        <div class="arm-scope"><label id="armModo" class="arm-check" ${archivo.plantilla?"":"hidden"}><input type="checkbox" id="armNativo" ${data.sin_plantilla?"checked":""}> Diseñar sin la plantilla importada</label><label class="arm-check"><input type="checkbox" id="armPropio"> Diseño independiente</label>
        <small id="armAlcance"></small></div>
          <div id="armGeneral"></div>
        </div>
        <div class="arm-pagina" data-panel="biblioteca" hidden></div>
        <div class="arm-pagina" data-panel="qr" hidden>
          <section class="arm-card"><h4>Verificación por QR</h4>
          <label class="arm-check"><input id="armVincular" type="checkbox"> Usar enlace de verificación</label>
          <label>URL con {folio}<input type="url" id="armUrl" placeholder="https://ejemplo.invalid/verificar/{folio}" autocomplete="off" spellcheck="false"></label>
          <small>Coloca {folio} en la ruta o la consulta de una página HTTPS. Actívalo cuando la página esté lista.</small>
          <div class="arm-qr-ejemplo"><div id="armCodigo"></div><div><strong>Contenido de ejemplo</strong><output id="armDestino"></output></div></div>
          <small id="armQrAyuda" role="status"></small>
          <small>Esta opción pertenece al perfil. Para mostrar u ocultar el QR utiliza la casilla de la receta.</small></section>
        </div>
      </aside>
    </div></div>
    <div class="modal-footer"><span class="text-muted arm-info"><span id="armPendiente">Los datos de ejemplo no se guardan en la receta.</span></span>
    <button type="button" class="btn btn-primary" id="armGuardar">${uiIcon("save")} Guardar diseño</button></div>`;
    const $=s=>panel.querySelector(s);
    const ctrl=$("#armControles"), papel=$("#armPapel"), stage=$(".rx-map-stage");
    const aviso=$("#armAviso"), guardar=$("#armGuardar");
    const formato=()=>tipo==="resumen";
    const tipografia=TipografiaReceta.editor(panel,papel,()=>cfg,formato,(k,personalizar)=>{
      if(personalizar && ["titulo","subtitulo","direccion"].includes(k))usarCabecera();
      dibujar();
    });
    async function comprobarServidor(){
      const version=19;
      const estado=await API.req("/api/health",{cache:"no-store"});
      if(estado.app==="generador-recetas" && estado.version_armador>=version)return;
      const info=await API.req("/api/perfil",{cache:"no-store",headers:{"X-Recetario":perfil}});
      if(info.perfil_recetario!==perfil || !(info.version_armador>=version))
        throw Error("La versión activa no admite este diseño. Verifica que detener.bat libere el puerto 8010 antes de abrir iniciar.bat. Puedes reintentar sin cerrar el editor.");
    }
    let primerDibujo=true;
    const dibujar=()=>{
      if(primerDibujo || !stage.clientWidth) return;
      try {
        papel.replaceChildren();
        RecetarioPersonal.ejemploArmador(papel,data.sin_plantilla?null:archivo.plantilla,formato(),cfg,src,ma,muestra,configQR(),titular?.medico);
        if(vista==="elemento"){
          const firma=elemento==="firma" && papel.querySelector(".arm-firma");
          if(firma){
            const centro=centroFirma(firma.getBoundingClientRect(),papel.getBoundingClientRect());
            for(const key of ["x","y"]){
              const campo=ctrl.querySelector('[data-pos="firma"] [data-rango="'+key+'"]');
              campo.step="0.1";campo.value=centro[key];campo.previousElementSibling.textContent=campo.value+"%";
            }
          }
          tipografia.sincronizar();
          papel.querySelector(selectorImagenActivo())?.classList.add("arm-seleccion-texto");
        }
        for(const box of ctrl.querySelectorAll("[data-editar-logo]")){
          const img=papel.querySelector('[data-logotipo="'+box.dataset.editarLogo+'"]');
          box.querySelector("[data-nota-logo]").textContent=img?.dataset.ajuste ||
            (img?"":cfg.imagenEncabezado?.modo==="completo"?"La imagen de encabezado completo sustituye los logos.":"Este logo no está visible en el encabezado actual.");
        }
        aviso.textContent="Selecciona un texto o imagen para editarlo. Arrastra la firma, la marca de agua o las secciones libres para moverlas.";
        aviso.classList.remove("arm-error");
        guardar.disabled=false;
      } catch(e) {aviso.textContent=e.message;aviso.classList.add("arm-error");guardar.disabled=true;}
    };
    const escalar=()=>{
      if(!stage.clientWidth || !stage.clientHeight)return;
      const zoom=$("#armZoom").value, ancho=(stage.clientWidth-26)/816;
      const escala=zoom==="ancho"?ancho:Number(zoom) || Math.min(ancho,(stage.clientHeight-26)/1056);
      const hoja=$(".rx-map-sheet");
      hoja.style.width=816*escala+"px";hoja.style.height=1056*escala+"px";
      $(".rx-map-paper").style.cssText=`width:816px;height:1056px;transform:scale(${escala})`;
    };
    function selectorImagen(k,titulo,completo,franja) {
      const img=cfg[k];
      return `<div class="arm-imagen-bloque">
        <strong>${titulo}</strong>
        <input type="file" accept="image/png,image/jpeg,image/webp" hidden data-archivo="${k}">
        <button type="button" class="btn btn-sm" data-subir="${k}">${uiIcon("upload")} ${img?"Cambiar":"Agregar imagen"}</button>
        ${img?`<button type="button" class="btn btn-sm" data-borrar="${k}" aria-label="Quitar imagen de ${titulo.toLowerCase()}">${uiIcon("trash")}</button>
          <img src="${escHtml(img.src)}" alt="Vista de ${titulo.toLowerCase()}">
          <label>Sustituir<select data-sustituir="${k}">${opciones({completo,franja},img.modo)}</select></label>`:""}
      </div>`;
    }
    const seccion=$("#armSeccionTexto");
    const generales=$("#armGeneral"),tools=$(".rx-map-tools");
    const etiquetas={logo:"Logotipo",logo2:"Segundo logotipo",agua:"Marca de agua",firma:"Firma",imagenEncabezado:"Imagen del encabezado",imagenPie:"Imagen del pie"};
    const selectorImagenActivo=()=>({
      logo:'[data-logotipo="logo"]',logo2:'[data-logotipo="logo2"]',agua:".arm-agua",firma:".arm-firma",
      imagenEncabezado:'.arm-franja-impresa:not([alt="Pie de página"]),.arm-titulo-imagen',imagenPie:'.arm-franja-impresa[alt="Pie de página"]'
    })[elemento] || ".arm-ninguno";
    function configQR(){
      return {activa:$("#armVincular").checked,url:$("#armUrl").value.trim()};
    }
    function ejemploQR(){
      const q=configQR(),estado=$("#armQrAyuda");
      let error="";
      try{
        if(q.url || q.activa)FormatosClinicos.destinoQR("RX-EJEMPLO",{...q,activa:true});
        const texto=FormatosClinicos.destinoQR("RX-EJEMPLO",q);
        $("#armCodigo").innerHTML=FormatosClinicos.qrFolio(texto);
        $("#armDestino").textContent=texto;
      }catch(e){
        error=e.message || "Acorta la URL para que quepa en el código QR.";
        $("#armCodigo").replaceChildren();$("#armDestino").textContent="Sin vista previa";
      }
      estado.classList.toggle("arm-error",!!error);
      estado.textContent=error || (q.activa?"Al escanear se abrirá el enlace con el folio. El recetario no consulta esa página.":"Desactivado. El QR contiene solo el folio.");
      return error;
    }
    $("#armVincular").checked=!!data.verificacion?.activa;
    $("#armUrl").value=data.verificacion?.url || "";
    $("#armVincular").onchange=$("#armUrl").oninput=()=>{if(!ejemploQR())dibujar();};
    function capturar(guardarCopia){
      const {base,receta,resumen,logoSecundario,sin_plantilla,recursos}=data;
      const diseno={base,receta,resumen,logoSecundario,sin_plantilla,recursos};
      if(guardarCopia)diseno.recursos={logo:src.logo || "",agua:ma.imagen || "",opacidad:ma.opacidad,tamano:ma.tamano};
      return structuredClone({diseno,titular});
    }
    function cargar({diseno,titular:nuevo}){
      data=diseno;titular=nuevo;
      imagenesActuales();
      $("#armPendiente").textContent=titular?"Vista previa · "+(titular.medico.nombre || "Sin nombre")+(titular.firma?" · Con firma":" · Sin firma"):"Los datos de ejemplo no se guardan en la receta.";
      controles();
      stage.scrollTop=0;
    }
    const biblioteca=PlantillasDiseno.montar($('[data-panel="biblioteca"]'),{perfil,capturar,cargar,
      validar:async()=>{
        if(guardar.disabled)throw Error("Revisa el diseño antes de guardar la plantilla.");
        await Promise.all([esperar(papel),comprobarServidor()]);
      }
    });
    function abrirVista(k){
      vista=k;
      panel.querySelectorAll("[data-vista]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.vista===k)));
      panel.querySelectorAll("[data-panel]").forEach(p=>p.hidden=p.dataset.panel!==k);
      tools.scrollTop=0;
      if(k==="biblioteca")biblioteca.listar();
      if(k==="qr"){ejemploQR();enfocar("contacto");}
      if(k==="general"){generales.innerHTML=general();stage.scrollTop=0;}
      else generales.replaceChildren();
      papel.querySelectorAll(".arm-seleccion-texto").forEach(el=>el.classList.remove("arm-seleccion-texto"));
      if(k==="elemento")enfocarElemento();
    }
    $(".arm-vistas").onclick=e=>{
      const boton=e.target.closest("[data-vista]");
      if(!boton)return;
      if(boton.dataset.vista==="elemento" && vista!=="elemento")controles();
      abrirVista(boton.dataset.vista);
    };
    function enfocarElemento(){
      if(etiquetas[elemento]){
        papel.querySelector(selectorImagenActivo())?.classList.add("arm-seleccion-texto");
        enfocar(elemento);
      }else tipografia.enfocar();
    }
    function elegir(k,parte){
      elemento=k;
      if($(".arm-editor").classList.contains("arm-amplia"))$("#armAmpliar").click();
      controles(false,parte);
      abrirVista("elemento");
    }
    seccion.onchange=()=>elegir(seccion.value,"texto");
    const visibilidad=k=>["telefono","correo"].includes(k)?"contacto":k;
    const cabecera=k=>["titulo","subtitulo","direccion"].includes(k);
    function mostrar(k,txt){
      if(k==="sexo")return '<label class="arm-check"><input type="checkbox" data-sexo '+(cfg.mostrarSexo?"checked":"")+'> Mostrar sexo en la ficha</label>';
      return `<label class="arm-check"><input type="checkbox" data-visible="${k}" ${cfg.ocultar?.[k]?"":"checked"}> ${txt}</label>`;
    }
    function general(){
      const temas=Object.entries(presets).map(([k,v])=>
        `<button class="btn" type="button" data-cab="${k}" aria-pressed="${cfg.encabezado===k}"><i class="arm-mini arm-${k}"></i>${v}</button>`).join("");
      const campos={sexo:"Sexo en la ficha",diagnostico:"Diagnóstico",contacto:"Teléfono y correo",...(!formato()?{indicaciones:"Indicaciones",alarmas:"Signos de alarma"}:{})};
      return `<section class="arm-card"><h4>Tema del encabezado</h4><div class="arm-presets">${temas}</div>
        <div class="arm-atajos">${["titulo","subtitulo","direccion","logo","logo2"].map(k=>`<button type="button" class="btn btn-xs" data-elegir="${k}">${etiquetas[k]||paleta[k][0]}</button>`).join("")}</div></section>
        <section class="arm-card"><h4>Secciones visibles</h4>${Object.entries(campos).map(([k,v])=>mostrar(k,v)).join("")}
        <small>La captura se conserva al ocultar una sección.</small>
        <div class="arm-atajos">${Object.entries(nombres).map(([k,label])=>`<button class="btn btn-xs" type="button" data-elegir="${k}">${label}</button>`).join("")}</div></section>`;
    }
    function campoTexto(k){
      const barra=visibilidad(k);
      const visible=["sexo","diagnostico","contacto","indicaciones","alarmas"].includes(barra);
      return `<section class="arm-card">
        ${visible?mostrar(barra,barra==="contacto"?"Mostrar teléfono y correo":"Mostrar en el documento"):""}
        ${cabecera(k)?`<div class="arm-campo-barra">
          <label>${paleta[k][0]}${k==="direccion"?`<textarea rows="2" maxlength="240" data-texto="direccion" placeholder="Del formato o perfil">${escHtml(cfg.direccion)}</textarea>`:
          `<input type="text" data-texto="${k}" maxlength="${k==="titulo"?70:90}" value="${escHtml(cfg[k])}" placeholder="${k==="subtitulo"?"Opcional":formato()?"Resumen clínico":"Receta médica"}">`}</label>
          <label>Forma<select data-forma="${k}">${opciones(formas,cfg.formas?.[k]||"tema")}</select></label></div>`:""}
        ${nombres[k]?`<label>Ubicación<select data-grupo-med="${k}">${opciones({no:"Ocultar",captura:"Solo captura",inicio:"Inicio de la ficha",fin:"Final de la ficha",libre:"Ubicación libre"},cfg[k])}</select></label>
          ${cfg[k]==="libre"?herramientas(k,cfg,ma):""}<small>Solo se imprimen los valores capturados.</small>`:""}
        ${paleta[barra]?`<div class="arm-fondo"><label><input type="color" data-color="${barra}" value="${color(cfg,barra)}">${barra==="contacto"?"Barra de teléfono y correo":"Color de fondo"}</label>
          <button type="button" class="btn btn-xs" data-borrar-color="${barra}">Del diseño</button></div>`:""}
        <div id="armTipografia"></div>
      </section>`;
    }
    function campoImagen(k){
      if(k==="imagenEncabezado" || k==="imagenPie")return `<section class="arm-card">
        ${k==="imagenEncabezado"?selectorImagen(k,"Encabezado","Encabezado completo","Solo el título"):selectorImagen(k,"Pie de página","Pie completo desde el contacto","Solo la franja inferior")}
        <small>Usa una imagen horizontal PNG, JPG o WebP.</small></section>`;
      const fx=cfg[k] || {};
      const sombra=fx.sombra;
      const logo=k.startsWith("logo"),segundo=k==="logo2";
      const origen=data.recursos?.[k]!=null;
      return `<section class="arm-card" data-grupo="${k}">
        ${k==="firma"?'<small>La imagen se administra en Perfil. Aquí ajustas su posición y aspecto.</small>':
        `<div class="arm-logo-extra">
          <input type="file" data-recurso="${k}" accept="image/png,image/jpeg,image/webp" hidden>
          <button type="button" class="btn btn-sm" data-cargar="${k}">${uiIcon("upload")} ${src[k]?"Cambiar":"Agregar imagen"}</button>
          ${src[k]?`<button type="button" class="btn btn-sm" data-quitar="${k}">Quitar</button>`:""}
          ${origen?`<button type="button" class="btn btn-xs" data-perfil-imagen="${k}">Usar la del perfil</button>`:""}
          ${segundo && src[k]?`<label class="arm-check"><input type="checkbox" data-usar-logo ${cfg.usarLogo2 && cfg.encabezado!=="original"?"checked":""}> Mostrar segundo logo</label>`:""}
        </div>
        <small>${segundo?"Segundo logo del diseño.":origen?"Imagen propia del diseño.":"Se usa la imagen del perfil."}</small>`}
        ${logo?(src[k]?`<div data-editar-logo="${k}"></div>`:""):herramientas(k,cfg,ma)}
      </section>
      <section class="arm-card" data-fx="${k}"><h4>Efectos</h4>
        ${k==="firma"?"":`<label class="arm-check"><input type="checkbox" data-sombra-activa ${sombra?"checked":""}> Sombra</label>
        ${sombra?`<div class="arm-sombra">
          <div class="arm-fondo"><label><input type="color" data-sombra="color" value="${sombra.color}">Color de sombra</label></div>
          <div class="arm-pos">${rango("opacidad","Intensidad",sombra.opacidad,0,100)}${rango("desenfoque","Desenfoque",sombra.desenfoque,0,30," px")}
            ${rango("x","Horizontal",sombra.x,-30,30," px")}${rango("y","Vertical",sombra.y,-30,30," px")}</div></div>`:""}`}
        <label>Tono<select data-efecto="tono">${opciones({color:"Color original",gris:"Escala de grises",bn:"Blanco y negro"},fx.tono||"color")}</select></label>
        <label class="arm-check"><input type="checkbox" data-efecto="quitar" ${fx.quitar?"checked":""}> Quitar fondo uniforme</label>
        <label class="arm-range" ${fx.quitar?"":"hidden"}>Tolerancia<output>${fx.tolerancia??35}</output><input type="range" min="0" max="150" data-efecto="tolerancia" value="${fx.tolerancia??35}"></label>
      </section>`;
    }
    function controles(inicio=false,parte){
      cfg=estilo(formato(),data);
      cfg.colores ||= {};
      $("#armPropio").checked=Boolean(data[tipo]);
      $("#armNativo").checked=Boolean(data.sin_plantilla);
      $("#armAlcance").textContent=data[tipo]?"Solo cambia este formato. Desactiva para volver al diseño base.":"Editas el diseño base compartido.";
      const grupos={...tipografia.grupos(),"Imágenes y firma":etiquetas};
      if(!Object.values(grupos).some(g=>Object.hasOwn(g,elemento)))elemento="titulo";
      seccion.innerHTML=Object.entries(grupos).map(([nombre,items])=>`<optgroup label="${nombre}">${opciones(items,elemento)}</optgroup>`).join("");
      ctrl.innerHTML=etiquetas[elemento]?campoImagen(elemento):campoTexto(elemento);
      const box=ctrl.querySelector("[data-editar-logo]");
      if(box)editorLogo(box,cfg,src[elemento],dibujar);
      tipografia.montar(elemento,parte);
      if(vista==="general")generales.innerHTML=general();
      if(inicio)abrirVista("elemento");
      dibujar();
    }
    $("#armNativo").onchange=e=>{data.sin_plantilla=e.target.checked;dibujar();};
    $("#armTipo").onchange=e=>{tipo=e.target.value;controles();};
    $("#armPropio").onchange=e=>{
      if(e.target.checked) data[tipo]=structuredClone(data.base);
      else delete data[tipo];
      controles();
    };
    $("#armZoom").onchange=escalar;
    $("#armAmpliar").onclick=e=>{
      const amplia=$(".arm-editor").classList.toggle("arm-amplia");
      e.currentTarget.setAttribute("aria-pressed",String(amplia));
      e.currentTarget.title=e.currentTarget.textContent=amplia?"Ver ajustes":"Ampliar";
      escalar();
    };
    function enfocar(k) {
      if(!k || !stage.clientHeight)return;
      const y={agua:posicion("agua",cfg,ma).y,firma:posicion("firma",cfg,ma).y,
        contacto:92,imagenPie:96,indicaciones:53,alarmas:71,tratamiento:56,recomendaciones:72}[k] ?? 0;
      stage.scrollTop=papel.getBoundingClientRect().height*y/100-stage.clientHeight/2;
    }
    function recurso(k,url){
      if(k==="logo2"){
        data.logoSecundario=url;
        if(!url)for(const c of [data.base,data.receta,data.resumen]){if(c)c.usarLogo2=false;}
        else {cfg.usarLogo2=true;usarCabecera();}
      }else if(url==null){
        delete data.recursos[k];
      }else{
        data.recursos ||= {};
        if(k==="agua")Object.assign(data.recursos,{tamano:ma.tamano,opacidad:ma.opacidad});
        data.recursos[k]=url;
      }
      imagenesActuales();
    }
    generales.onclick=ctrl.onclick=e=>{
      const btn=e.target.closest("button");
      if(!btn)return;
      const {elegir:k,borrarColor,subir,borrar,cargar,quitar,perfilImagen}=btn.dataset;
      if(k)return elegir(k,"texto");
      if(subir)return $('[data-archivo="'+subir+'"]').click();
      if(cargar)return $('[data-recurso="'+cargar+'"]').click();
      if(quitar){
        if(!confirm("¿Quitar la imagen de este diseño en ambos formatos?"))return;
        recurso(quitar,"");
      }
      if(perfilImagen)recurso(perfilImagen,null);
      if(borrarColor)delete cfg.colores[borrarColor];
      if(borrar){
        delete cfg[borrar];
        enfocar(borrar);
      }
      if(btn.dataset.cab && btn.dataset.cab!==cfg.encabezado){
        cfg.encabezado=btn.dataset.cab;
        cfg.formas={};
        stage.scrollTop=0;
      }
      if(btn.dataset.reset){
        delete cfg[clavePos(btn.dataset.reset)];
        if(btn.dataset.reset==="agua")delete cfg.opacidad;
        if(btn.dataset.reset==="firma"){delete cfg.giroFirma;delete cfg.firmaLibre;}
      }
      controles();
    };
    function usarCabecera(){
      if (cfg.encabezado!=="original")return;
      cfg.encabezado="clasico";
      const segundo=$("[data-usar-logo]");
      if(segundo)segundo.checked=Boolean(cfg.usarLogo2);
      generales.querySelectorAll("[data-cab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.cab==="clasico")));
    }
    ctrl.onchange=async e=>{
      const {archivo:franja,recurso:k}=e.target.dataset;
      if(!franja && !k)return;
      const file=e.target.files[0];
      if(!file)return;
      e.target.value="";
      if(!["image/png","image/jpeg","image/webp"].includes(file.type))
        return toast("Elige una imagen PNG, JPG o WebP.","err");
      const destino=cfg;
      guardar.disabled=true;
      try {
        const img=await createImageBitmap(file);
        try {
          const [ancho,alto]=franja?[2000,400]:k==="agua"?[1200,1200]:[480,240];
          const esc=Math.min(1,ancho/img.width,alto/img.height);
          const c=document.createElement("canvas");
          c.width=Math.max(1,Math.round(img.width*esc));c.height=Math.max(1,Math.round(img.height*esc));
          c.getContext("2d").drawImage(img,0,0,c.width,c.height);
          const url=c.toDataURL("image/png");
          if(franja)destino[franja]={src:url,modo:destino[franja]?.modo || "completo"};
          else recurso(k,url);
        } finally {img.close();}
        enfocar(franja || k);
        controles();
      }catch{dibujar();toast("No se pudo leer la imagen. Revisa el archivo.","err");}
    };
    generales.oninput=ctrl.oninput=e=>{
      const el=e.target, {texto,color:barra,grupoMed,rango,efecto}=el.dataset;
      if(el.type==="file")return;
      if(el.hasAttribute("data-sombra-activa")){
        const fx=cfg[elemento] ||= {};
        if(el.checked)fx.sombra={color:"#102039",x:2,y:3,opacidad:45,desenfoque:4};
        else delete fx.sombra;
        controles();return;
      }
      if(el.closest(".arm-sombra")){
        const key=el.dataset.sombra||rango;
        cfg[elemento].sombra[key]=key==="color"?el.value:el.valueAsNumber;
        if(rango)el.previousElementSibling.textContent=el.value+(key==="opacidad"?"%":" px");
        dibujar();return;
      }
      const {forma,visible,sustituir}=el.dataset;
      if(sustituir)cfg[sustituir].modo=el.value;
      if(el.hasAttribute("data-sexo"))cfg.mostrarSexo=el.checked;
      if(visible)(cfg.ocultar ||= {})[visible]=!el.checked;
      if(el.hasAttribute("data-usar-logo")){
        cfg.usarLogo2=el.checked;
        if(el.checked)usarCabecera();
      }
      if(forma){usarCabecera();(cfg.formas ||= {})[forma]=el.value;}
      if(texto){usarCabecera();cfg[texto]=el.value;}
      if(forma || texto || el.hasAttribute("data-usar-logo"))stage.scrollTop=0;
      if(barra){
        if(["direccion","titulo","subtitulo"].includes(barra))usarCabecera();
        cfg.colores[barra]=el.value;
      }
      if(grupoMed){cfg[grupoMed]=el.value;controles();return;}
      if(rango){
        const k=el.closest("[data-pos]").dataset.pos;
        if(k==="firma" && (rango==="x" || rango==="y") && !cfg.firmaLibre){
          const firma=papel.querySelector(".arm-firma");
          const pos={...posicion(k,cfg,ma)};
          if(firma)Object.assign(pos,centroFirma(firma.getBoundingClientRect(),papel.getBoundingClientRect()));
          cfg.posFirma=pos;
          cfg.firmaLibre=true;
        }
        if(rango==="giro")cfg.giroFirma=Number(el.value);
        else if(rango==="opacidad") cfg.opacidad=Number(el.value);
        else cfg[clavePos(k)]={...posicion(k,cfg,ma),[rango]:Number(el.value)};
        el.previousElementSibling.textContent=el.value+(rango==="giro"?"°":"%");
      }
      if(efecto) {
        const k=el.closest("[data-fx]").dataset.fx;
        (cfg[k] ||= {})[efecto]=el.type==="checkbox"?el.checked:efecto==="tono"?el.value:Number(el.value);
        if(efecto==="quitar") el.closest("label").nextElementSibling.hidden=!el.checked;
        if(efecto==="tolerancia") el.previousElementSibling.textContent=el.value;
      }
      dibujar();
      enfocar(sustituir || visible || barra || (rango && el.closest("[data-pos]").dataset.pos));
    };
    papel.onclick=e=>{
      const t=e.target;
      if(t.closest("[data-mover]"))return;
      if(t.closest(".fc-qr img"))return abrirVista("qr");
      if(t.dataset.logotipo)return elegir(t.dataset.logotipo);
      if(t.matches(".arm-franja-impresa,.arm-titulo-imagen"))
        return elegir(t.alt==="Pie de página"?"imagenPie":"imagenEncabezado");
      const el=t.closest("[data-seccion-texto]") || t.closest(".rx-ficha>div")?.querySelector("[data-seccion-texto]");
      if(el)return elegir(el.dataset.seccionTexto,el.dataset.parteTexto);
    };
    function centroFirma(rect,hoja,dx=0,dy=0){
      const porcentaje=v=>Math.max(0,Math.min(100,Math.round(v*1000)/10));
      return {x:porcentaje((rect.left+rect.width/2-hoja.left+dx)/hoja.width),
        y:porcentaje((rect.top+rect.height/2-hoja.top+dy)/hoja.height)};
    }
    papel.onpointerdown=e=>{
      const target=e.target.closest("[data-mover]");
      if(!target || e.button!==0)return;
      e.preventDefault();
      const k=target.dataset.mover, rect=target.getBoundingClientRect(), hoja=papel.getBoundingClientRect();
      const parte=e.target.closest("[data-parte-texto]")?.dataset.parteTexto;
      let movido=false;
      const punto=(v,libre)=>libre<=0?50:Math.max(0,Math.min(100,Math.round(100*v/libre)));
      const dx=e.clientX-rect.left,dy=e.clientY-rect.top;
      const pos={...posicion(k,cfg,ma)};
      papel.setPointerCapture(e.pointerId);
      papel.onpointermove=ev=>{
        if(!movido && Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<3)return;
        movido=true;
        cfg[clavePos(k)]=pos;
        if(k==="firma"){
          cfg.firmaLibre=true;
          Object.assign(pos,centroFirma(rect,hoja,ev.clientX-e.clientX,ev.clientY-e.clientY));
        }else{
          pos.x=punto(ev.clientX-dx-hoja.left,hoja.width-rect.width);
          pos.y=punto(ev.clientY-dy-hoja.top,hoja.height-rect.height);
        }
        situar(target,k,cfg,ma);
        for(const key of ["x","y"]) {
          const input=ctrl.querySelector(`[data-pos="${k}"] [data-rango="${key}"]`);
          if(input){input.value=pos[key];input.previousElementSibling.textContent=pos[key]+"%";}
        }
      };
      papel.onlostpointercapture=ev=>{
        papel.onpointermove=null;
        if(!movido && ev.type==="lostpointercapture")elegir(k,parte);
        else dibujar();
      };
    };
    guardar.onclick=async()=>{
      const mensaje=ejemploQR();
      if(mensaje){abrirVista("qr");$("#armUrl").focus();return toast(mensaje,"err");}
      const perfilNombre=perfil==="trabajo"?"Trabajo":"Personal";
      if(titular && !confirm("¿Aplicar los datos de "+(titular.medico.nombre||"médico sin nombre")+" a "+perfilNombre+
        (titular.firma?" y reemplazar la firma por la guardada en la plantilla?":" y quitar la firma actual? La plantilla no tiene firma.")+
        " La receta quedará sin firmar hasta que la revises."))return;
      guardar.disabled=true;
      try {
        await Promise.all([esperar(papel),comprobarServidor()]);
        if(perfil!==API.perfil || !panel.isConnected)return;
        const cambiaBase=Boolean(AppState.armador?.sin_plantilla)!==Boolean(data.sin_plantilla);
        const cambiaTitular=!!titular;
        const guardado=await API.put("/api/armador",{...data,verificacion:configQR(),titular},perfil);
        if(perfil!==API.perfil)return;
        AppState.armador=guardado;
        await alGuardar(cambiaBase || cambiaTitular,cambiaTitular);
        if(cambiaTitular){
          archivo.firma=titular.firma;
          titular=null;
          $("#armPendiente").textContent="Los datos de ejemplo no se guardan en la receta.";
        }
        biblioteca.aplicado();
        toast("Diseño guardado");
      } catch(e) {
        toast(e instanceof TypeError && /fetch/i.test(e.message)
          ? "Sin conexión con el servidor. Abre iniciar.bat y vuelve a guardar sin cerrar este editor."
          : e.message,"err");
      } finally {guardar.disabled=false;}
    };
    const obs=new ResizeObserver(()=>{escalar();if(!papel.childElementCount)dibujar();});
    obs.observe(stage);
    const fin=new MutationObserver(()=>{if(!panel.isConnected){obs.disconnect();fin.disconnect();}});
    fin.observe(document.body,{childList:true});
    panel.actualizarImagenes=async()=>{
      const a=obtenerAjustes?.() || await consultar();
      if(!panel.isConnected)return;
      Object.assign(archivo,a);
      $("#armModo").hidden=!a.plantilla;
      imagenesActuales();
      controles();
    };
    guardar.disabled=true;
    controles(true);
    requestAnimationFrame(()=>setTimeout(()=>{
      if(!panel.isConnected)return;
      primerDibujo=false;
      escalar();
      dibujar();
    },0));
    if(!src.firma)archivo.firmaLista?.then(firma=>{if(firma && panel.isConnected)panel.actualizarImagenes();});
  }
  return {estilo,pintar,tinta,franja,captura,activar,leer,ficha,marca,firma,encabezado,imagen,distintivo,esperar,nativa,editor};
})();

window.VentanaRecetario = (() => {
  const nav=performance.getEntriesByType("navigation")[0];
  const retorno=sessionStorage.getItem("rxReinicio");
  const forzada=!retorno && nav?.type==="reload" && nav.serverTiming.some(s=>s.name==="recarga-completa");
  const perfil=retorno || (forzada && sessionStorage.getItem("rxUltimoPerfil"));
  sessionStorage.removeItem("rxReinicio");
  if(perfil==="trabajo")API.perfil=perfil;
  let socket, conectado=false, salir=false, timer, limite, intento=0, estado="normal";

  function reiniciar(){
    if(estado!=="normal")return;
    estado="pedido";
    document.body.inert=true;
    toast("Reiniciando el servidor…");
    if(conectado && socket.readyState===WebSocket.OPEN)socket.send("reiniciar");
    limite=setTimeout(()=>{
      estado="normal";
      document.body.inert=false;
      toast("No se pudo confirmar el reinicio. Vuelve a abrir el recetario desde iniciar.bat.","err");
    },30000);
  }
  function conectar(){
    if(salir)return;
    conectado=false;
    socket=new WebSocket("ws://"+location.host+"/api/ventana");
    socket.onmessage=({data})=>{
      if(data==="reiniciando"){
        estado="espera";
      }else if(data==="lista"){
        conectado=true;
        intento=0;
        if(estado==="pedido")socket.send("reiniciar");
        if(estado==="espera"){
          clearTimeout(limite);
          sessionStorage.setItem("rxReinicio",API.perfil);
          location.reload();
        }
      }
    };
    socket.onclose=()=>{
      conectado=false;
      if(!salir)timer=setTimeout(conectar,Math.min(300*2**intento++,3000));
    };
  }
  window.addEventListener("keydown",e=>{
    if(e.ctrlKey && e.shiftKey && !e.altKey && (e.code==="KeyR" || e.key.toLowerCase()==="r")){
      e.preventDefault();
      if(!e.repeat && !document.body.inert)reiniciar();
    }
  },true);
  window.addEventListener("pagehide",()=>{
    sessionStorage.setItem("rxUltimoPerfil",API.perfil);
    salir=true;
    clearTimeout(timer);
    socket.onclose=null;
    socket.close();
  });
  window.addEventListener("pageshow",e=>{
    if(e.persisted){salir=false;conectar();}
  });
  conectar();
  if(forzada)reiniciar();
  return {forzada};
})();

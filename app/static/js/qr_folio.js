// Generador de código QR para el folio de la receta
window.FormatosClinicos = (() => {
  function destinoQR(folio,config) {
    if(!config?.activa)return folio;
    const plantilla=config.url?.trim() || "";
    const error=new Error("Usa una URL HTTPS con {folio} en la ruta o consulta, sin credenciales.");
    if(!/^https:\/\//i.test(plantilla) || /[\s\\]/.test(plantilla) ||
        plantilla.split("{folio}").length!==2 || /[{}]/.test(plantilla.replace("{folio}","")))throw error;
    const destino=plantilla.replace("{folio}",encodeURIComponent(folio));
    let url;
    try{url=new URL(destino);}catch{throw error;}
    if(url.username || url.password || url.port==="0" ||
       !/^https:\/\/[^/?#@]+[/?][^#]*\{folio\}/i.test(plantilla))throw error;
    return url.href;
  }
  function qrFolio(folio) {
    if (!folio || !window.QRCode) return "";
    const base = document.createElement("div");
    new QRCode(base, {
      text: folio,
      width: 252,
      height: 252,
      colorDark: "#09295d",
      correctLevel: QRCode.CorrectLevel.M,
    });
    const canvas = base.querySelector("canvas");
    if (!canvas) return "";
    const png = canvas.toDataURL("image/png");
    return `<img alt="Código QR" src="${png}">`;
  }
  return { qrFolio, destinoQR };
})();

window.RecetarioImport = (() => {
let carga;
const rgb=(...values)=>window.PDFLib.rgb(...values);
function validarLibro(buffer){
  const v=new DataView(buffer);let end=-1;
  for(let i=v.byteLength-22;i>=Math.max(0,v.byteLength-65557);i--)if(v.getUint32(i,true)===0x06054b50 && i+22+v.getUint16(i+20,true)===v.byteLength){end=i;break;}
  if(end<0)throw Error('El archivo no es un libro Excel válido.');
  const count=v.getUint16(end+10,true);let offset=v.getUint32(end+16,true),size=0;
  if(count>2500)throw Error('El libro contiene demasiados elementos.');
  for(let i=0;i<count;i++){
    if(offset+46>end || v.getUint32(offset,true)!==0x02014b50)throw Error('El libro Excel está dañado.');
    size+=v.getUint32(offset+24,true);if(size>50*1024*1024)throw Error('El contenido del libro supera 50 MB.');
    offset+=46+v.getUint16(offset+28,true)+v.getUint16(offset+30,true)+v.getUint16(offset+32,true);
  }
}
let cargaPDF;
function biblioteca(global,file){
  if(window[global])return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='/vendor/recetario/'+file;script.onload=resolve;script.onerror=()=>{script.remove();reject(Error('No se pudo cargar '+global+'.'));};document.head.append(script);
  });
}
function cargarPDF(){
  return cargaPDF ||= biblioteca('PDFLib','pdf-lib.min.js').catch(error=>{cargaPDF=null;throw error;});
}
function cargar(){
  return carga ||= Promise.all([biblioteca('ExcelJS','exceljs.min.js'),cargarPDF()]).catch(error=>{carga=null;throw error;});
}
function normalizarColores(workbook){
  const xml=new DOMParser().parseFromString(workbook._themes?.theme1 || '<theme/>','application/xml');
  const names=['lt1','dk1','lt2','dk2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink'];
  const fallback=['FFFFFF','000000','EEECE1','1F497D','4F81BD','C0504D','9BBB59','8064A2','4BACC6','F79646','0000FF','800080'];
  const theme=names.map((name,i)=>{const node=xml.getElementsByTagNameNS('*',name)[0]?.firstElementChild;return node?.getAttribute('lastClr') || node?.getAttribute('val') || fallback[i];});
  const indexed=['000000','FFFFFF','FF0000','00FF00','0000FF','FFFF00','FF00FF','00FFFF'];
  const convert=c=>{
    if(!c)return c;
    const hex=c.argb?.slice(-6) || (Number.isInteger(c.theme) ? theme[c.theme] : indexed[c.indexed]);
    if(!hex || !/^[a-f0-9]{6}$/i.test(hex))return c;
    const tint=c.tint || 0;
    return {argb:'FF'+[0,2,4].map(i=>{const v=parseInt(hex.slice(i,i+2),16);return Math.round(Math.max(0,Math.min(255,tint<0 ? v*(1+tint) : v+(255-v)*tint))).toString(16).padStart(2,'0');}).join('')};
  };
  for(const ws of workbook.worksheets)if(ws.state==='visible')ws.eachRow(row=>row.eachCell(cell=>{
    if(cell.font?.color)cell.font={...cell.font,color:convert(cell.font.color)};
    if(cell.fill?.type==='pattern')cell.fill={...cell.fill,fgColor:convert(cell.fill.fgColor),bgColor:convert(cell.fill.bgColor)};
    if(cell.border)cell.border=Object.fromEntries(Object.entries(cell.border).map(([key,border])=>[key,{...border,color:convert(border?.color)}]));
  }));
}
function cellText(cell){const v=cell.value;if(v==null)return '';if(v instanceof Date)return v.toLocaleDateString('es-MX');if(typeof v==='object'){if('formula'in v||'sharedFormula'in v)return v.result==null?'':v.result instanceof Date?v.result.toLocaleDateString('es-MX',{timeZone:'UTC'}):String(v.result);if(v.richText)return v.richText.map(x=>x.text).join('');if(v.text)return v.text;if(v.error)return '';}return String(v);}
function color(c,defaultColor=rgb(.12,.12,.12)){if(!c?.argb)return defaultColor;const hex=c.argb.slice(-6);return rgb(...[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255));}
function printable(t){return t.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/[\u2010-\u2015]/g,'-').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[^\u0020-\u00ff\n\r]/g,' ');}
async function loadExcel(file){
 await cargar();
 const buffer=await file.arrayBuffer(),workbook=new window.ExcelJS.Workbook();
 validarLibro(buffer);
 await workbook.xlsx.load(buffer);normalizarColores(workbook);
 const sheets=workbook.worksheets.filter(w=>w.state==='visible');
 if(!sheets.length)throw new Error('El libro no contiene hojas visibles.');
 return {workbook,sheets};
}
function mapaReceta(ws,box,justificante){
 const rotulo=a=>cellText(ws.getCell(a)).trim().toUpperCase().replace(/:$/,"");
 const rangos=["B11:P12","O13:O14","P13:P14","M15:P16","F6:P7",...(justificante
   ? ["A20:P49","A50:P51","A56:P64","A67:P71","D72:M73","D74:M74","A76:P76","A77:P77","A80:P83"]
   : ["B15:L16","B47:P48","B57:P58","B62:P62","B68:P68","D70:M71","D72:M72","A74:P74","A75:P75","A78:P81"])];
 const filas=justificante?[]:Array.from({length:5},(_,i)=>20+5*i);
 for(const r of filas)rangos.push(`B${r}:P${r+1}`,`B${r+2}:L${r+3}`,`M${r+2}:P${r+3}`);
 if(rotulo("A11")!=="PACIENTE" || rotulo("A13")!=="EDAD")return null;
 if(justificante ? rotulo("A54")!=="TRATAMIENTO" || rotulo("A65")!=="RECOMENDACIONES" :
   rotulo("A18")!=="MEDICAMENTOS" || rotulo("A45")!=="INDICACIONES" || rotulo("A60")!=="SIGNOS DE ALARMA")return null;
 const merges=new Set(Object.values(ws._merges).map(m=>m.range));
 if(!rangos.every(r=>merges.has(r)))return null;
 const campos={paciente:box("B11","P12"),edad:box("O13","P14"),fecha:box("M15","P16"),direccion:box("F6","P7"),...(justificante?{
   diagnostico:box("A50","P51"),tratamientoJustificante:box("A56","P64"),recomendaciones:box("A67","P71"),
   medico:box("D72","M73"),cedula:box("D74","M74"),telefono:box("A76","P76"),correo:box("A77","P77"),formacion:box("A80","P83")
 }:{diagnostico:box("B15","L16"),
   indicaciones:box("B47","P58"),alarmas:box("B62",merges.has("B69:P69")?"P69":"P68"),
   medico:box("D70","M71"),cedula:box("D72","M72"),telefono:box("A74","P74"),correo:box("A75","P75"),formacion:box("A78","P81")})};
 const area={...(justificante?box("A20","P49"):box("B20","P43")),letra:12};
 const renglones=filas.map(r=>[box("B"+r,"P"+(r+1)),box("B"+(r+2),"L"+(r+3)),box("M"+(r+2),"P"+(r+3))]);
 const contacto=Object.fromEntries(Object.entries({direccion:"F6",telefono:justificante?"A76":"A74",correo:justificante?"A77":"A75",formacion:justificante?"A80":"A78"}).map(([k,a])=>[k,cellText(ws.getCell(a)).trim()]));
 const estilos={};
 for(const [key,letra] of Object.entries({paciente:13,edad:11,fecha:13.5,diagnostico:10,medico:16,cedula:10,indicaciones:10.5,alarmas:10,direccion:9,telefono:9,correo:8,formacion:8,tratamientoJustificante:11,recomendaciones:10})){
   if(campos[key])estilos[key]={letra,color:key==="fecha"?"#c00000":["direccion","telefono","correo"].includes(key)?"#ffffff":"#000000",negrita:!["indicaciones","alarmas","formacion","tratamientoJustificante","recomendaciones"].includes(key),cursiva:["cedula","direccion","formacion"].includes(key)};
 }
 return {campos,area,estilos,renglones,contacto,firma:false,limpiar:[]};
}
async function excelPDF(workbook,ws){
 const {PDFDocument,StandardFonts}=window.PDFLib;
 const doc=await PDFDocument.create(),normal=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold),italic=await doc.embedFont(StandardFonts.HelveticaOblique),boldItalic=await doc.embedFont(StandardFonts.HelveticaBoldOblique);
 let firstRow=1,lastRow=Math.min(ws.rowCount,120),firstCol=1,lastCol=Math.min(ws.columnCount,24);
 const print=ws.pageSetup.printArea?.split('&&')[0].replace(/\$/g,'').match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
 const colNum=s=>[...s].reduce((v,c)=>v*26+c.charCodeAt(0)-64,0);
 if(print){firstCol=colNum(print[1]);firstRow=+print[2];lastCol=Math.min(colNum(print[3]),80);lastRow=Math.min(+print[4],250);}
 if(lastRow<firstRow||lastCol<firstCol||(lastRow-firstRow)*(lastCol-firstCol)>16000)throw new Error('Área de impresión demasiado grande. Reduce la plantilla.');
 const size={5:[612,1008],9:[595.28,841.89]}[ws.pageSetup.paperSize] || [612,792],landscape=ws.pageSetup.orientation==='landscape',W=size[landscape?1:0],H=size[landscape?0:1],page=doc.addPage([W,H]);
 const widths={},heights={},xs={},ys={};let tw=0,th=0;
 for(let c=firstCol;c<=lastCol;c++){xs[c]=tw;widths[c]=ws.getColumn(c).hidden?0:(ws.getColumn(c).width||ws.properties.defaultColWidth||10)*5.25;tw+=widths[c];}
 for(let r=firstRow;r<=lastRow;r++){ys[r]=th;heights[r]=ws.getRow(r).hidden?0:(ws.getRow(r).height||ws.properties.defaultRowHeight||15);th+=heights[r];}
 if(tw<=0||th<=0)throw new Error('La hoja no contiene un área visible para imprimir.');
 const sx=W/tw,sy=H/th,scale=Math.min(sx,sy);
 xs[lastCol+1]=tw;ys[lastRow+1]=th;
 const pct=v=>Math.round(v*100000)/1000;
 const box=(start,end)=>{
   const a=ws.getCell(start),b=ws.getCell(end),x=pct(xs[a.col]/tw),y=pct(ys[a.row]/th);
   return {x,y,w:+(pct(xs[b.col+1]/tw)-x).toFixed(3),h:+(pct(ys[b.row+1]/th)-y).toFixed(3)};
 };
 const justificante=ws.name.trim().toUpperCase()==="JUSTIFICANTE";
 const diseno=firstCol===1 && firstRow===1 && lastCol===16 && lastRow===(justificante?83:81) ? mapaReceta(ws,box,justificante) : null;
 if(justificante && !diseno)throw Error("No se identificaron los campos de la hoja JUSTIFICANTE. Revisa el área de impresión.");
 const dinamicas=diseno?[diseno.area,...Object.values(diseno.campos)]:[];
 for(let r=firstRow;r<=lastRow;r++)for(let c=firstCol;c<=lastCol;c++){
  const cell=ws.getCell(r,c);if(!widths[c]||!heights[r]||(cell.isMerged&&cell.master.address!==cell.address))continue;
  let w=widths[c],h=heights[r];const merge=Object.values(ws._merges||{}).find(m=>m.top===r&&m.left===c);
  if(merge){w=0;h=0;for(let a=c;a<=Math.min(merge.right,lastCol);a++)w+=widths[a]||0;for(let a=r;a<=Math.min(merge.bottom,lastRow);a++)h+=heights[a]||0;}
  const x=xs[c]*sx,y=H-(ys[r]+h)*sy,pw=w*sx,ph=h*sy;
  const fill=cell.fill;if(fill?.type==='pattern'&&fill.pattern==='solid')page.drawRectangle({x,y,width:pw,height:ph,color:color(fill.fgColor,rgb(1,1,1))});
  const border=cell.border||{};for(const [edge,a,b] of [['top',[x,y+ph],[x+pw,y+ph]],['bottom',[x,y],[x+pw,y]],['left',[x,y],[x,y+ph]],['right',[x+pw,y],[x+pw,y+ph]]])if(border[edge]?.style)page.drawLine({start:{x:a[0],y:a[1]},end:{x:b[0],y:b[1]},thickness:.4,color:color(border[edge].color)});
  if(dinamicas.some(z=>pct(xs[c]/tw)>=z.x && pct(xs[c]/tw)<z.x+z.w-.001 && pct(ys[r]/th)>=z.y && pct(ys[r]/th)<z.y+z.h-.001) || diseno && !justificante && c===1 && r>=62 && r<=69)continue;
  const text=justificante && (cell.address==="H2" || cell.address==="A78")
    ? (cell.address==="H2" ? "RESUMEN CLÍNICO" : "")
    : printable(cellText(cell));if(!text.trim())continue;
  const font=cell.font?.italic?(cell.font?.bold?boldItalic:italic):(cell.font?.bold?bold:normal);
  let size=Math.max(4,(cell.font?.size||11)*scale),lines,lineHeight;
  const measure=()=>{lines=[];lineHeight=size*1.15;for(const par of text.split(/\r?\n/)){let line='';for(const word of par.split(/\s+/)){const next=line?line+' '+word:word;if(font.widthOfTextAtSize(next,size)>pw-3&&line){lines.push(line);line=word;}else line=next;}lines.push(line);}};
  measure();while(size>4&&(lines.length*lineHeight>ph-1||lines.some(line=>font.widthOfTextAtSize(line,size)>pw-3))){size=Math.max(4,size-.25);measure();}
  const contentHeight=lines.length*lineHeight,vertical=cell.alignment?.vertical,top=vertical==='middle'?y+(ph+contentHeight)/2:vertical==='bottom'?y+contentHeight+1:y+ph;
  for(let i=0;i<lines.length&&i*lineHeight+size<ph+1;i++){const line=lines[i],align=cell.alignment?.horizontal,tx=align==='center'?x+(pw-font.widthOfTextAtSize(line,size))/2:align==='right'?x+pw-font.widthOfTextAtSize(line,size)-1.5:x+1.5;page.drawText(line,{x:tx,y:top-size-i*lineHeight-1,size,font,color:color(cell.font?.color)});}

 }
 if(diseno){
   const azul=rgb(0,.125,.376);
   for(const [c,r,hasta] of [[8,2,5],[6,6,8]]){
     const x=xs[c]*sx,radio=(ys[hasta]-ys[r])*sy/2,y=H-ys[r]*sy-radio;
     for(const cx of [x,x-4.5*radio])page.drawCircle({x:cx,y,size:radio,color:azul});
   }
   for(const r of justificante?[10,15,17]:[10,15,17,44,59,72]){
     const y=H-ys[r]*sy;
     page.drawLine({start:{x:r>=72?xs[4]*sx:0,y},end:{x:r>=72?xs[14]*sx:W,y},thickness:1.6,color:azul});
   }
   if(!justificante)for(const r of [20,25,30,35,40,47,49,51,53,55,57]){
     page.drawRectangle({x:0,y:H-ys[r+1]*sy,width:xs[2]*sx,height:heights[r]*sy,color:rgb(.95,.95,.95)});
   }
 }
 if(diseno)diseno.campos.logo=box("A1","E9");
 const firmada=ws.name.trim().toUpperCase()==="RECETA FIRMADA";
 for(const entry of ws.getImages()){
  const image=workbook.getImage(entry.imageId);if(!['png','jpeg','jpg'].includes(image.extension))continue;
  const range=entry.range,tl=range.tl,br=range.br;if(!tl)continue;const col=tl.nativeCol+1,row=tl.nativeRow+1;if(col<firstCol||col>lastCol||row<firstRow||row>lastRow)continue;
  const x=xs[col]+(tl.nativeColOff||0)/12700,y=ys[row]+(tl.nativeRowOff||0)/12700;
  let iw,ih;if(br){iw=(xs[br.nativeCol+1]??tw)+(br.nativeColOff||0)/12700-x;ih=(ys[br.nativeRow+1]??th)+(br.nativeRowOff||0)/12700-y;}else{iw=(range.ext?.width||100)*.75;ih=(range.ext?.height||60)*.75;}
  if(firmada ? col>5 || row>9 : diseno && !justificante && col===5 && row===64)continue;
  if(iw<=0||ih<=0)continue;try{const b=image.buffer||Uint8Array.from(atob(image.base64.split(',').pop()),c=>c.charCodeAt(0)),embedded=image.extension==='png'?await doc.embedPng(b):await doc.embedJpg(b);
    const factor=Math.min(iw*sx/embedded.width,ih*sy/embedded.height,(W-x*sx)/embedded.width,(H-y*sy)/embedded.height);
    if(factor>0){
      if(diseno && col<=5 && row<=9 && x>=0 && y>=0){
        const w=pct(embedded.width*factor/W),h=pct(embedded.height*factor/H);
        const zona={x:pct(x/tw),y:pct(y/th),w,h};
        if(w>=1 && h>=1 && zona.x+w<=diseno.campos.direccion.x && zona.y+h<=diseno.campos.paciente.y)
          diseno.campos.logo=zona;
      }
      page.drawImage(embedded,{x:x*sx,y:H-y*sy-embedded.height*factor,width:embedded.width*factor,height:embedded.height*factor});
    }
  }catch{}
 }
 return {pdf:await doc.save(),diseno};
}

return {loadExcel,excelPDF,cargarPDF};
})();

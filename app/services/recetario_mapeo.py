import re


def sugerir_diseno(page):
    width, height = page.get_size()
    textpage = page.get_textpage()
    try:
        def buscar(value):
            search = textpage.search(value)
            try:
                hit = search.get_next()
            finally:
                search.close()
            if not hit:
                return None
            boxes = [textpage.get_charbox(i) for i in range(hit[0], hit[0]+hit[1])]
            return (min(b[0] for b in boxes), height-max(b[3] for b in boxes), max(b[2] for b in boxes), height-min(b[1] for b in boxes))

        labels = {key: buscar(value) for key, value in {"paciente":"PACIENTE", "edad":"EDAD", "idx":"IDX", "medicamentos":"MEDICAMENTOS", "indicaciones":"INDICACIONES", "alarmas":"SIGNOS DE ALARMA"}.items()}
        text = textpage.get_text_range()
        date = re.search(r"\b\d{1,2}/\d{1,2}/\d{2,4}\b", text)
        fecha = buscar(date.group()) if date else None
        if not fecha or not all(labels[k] for k in ("paciente", "edad", "medicamentos", "indicaciones", "alarmas")):
            return None
        rects = []
        for i in range(textpage.count_rects()):
            left, bottom, right, top = textpage.get_rect(i)
            rects.append((left, height-top, right, height-bottom))

        def region(left, top, right, bottom):
            return {"x":round(left/width*100, 3), "y":round(top/height*100, 3), "w":round((right-left)/width*100, 3), "h":round((bottom-top)/height*100, 3)}

        paciente, edad = labels["paciente"], labels["edad"]
        patient_values = [r for r in rects if r[0] > paciente[2]+2 and abs(r[1]-paciente[1]) < 9]
        age_values = [r for r in rects if r[0] > width*.7 and abs(r[1]-edad[1]) < 9]
        if not patient_values or not age_values:
            return None
        patient_value = max(patient_values, key=lambda r:r[3]-r[1])
        right = max(patient_value[2], fecha[2], *(r[2] for r in age_values))+1
        left = paciente[2]+4
        campos = {
            "paciente":region(left, patient_value[1]-2, right, patient_value[3]+2),
            "edad":region(width*.76, min(r[1] for r in age_values)-2, right, max(r[3] for r in age_values)+2),
            "fecha":region(width*.73, fecha[1]-2, right, fecha[3]+.5),
        }
        meds, instructions, alarms = (labels[k] for k in ("medicamentos", "indicaciones", "alarmas"))
        body = [r for r in rects if meds[3]+3 < r[1] < instructions[1]-8 and r[0] < width*.4]
        if body:
            left = min(r[0] for r in body)
        top = min((r[1]-1 for r in body), default=meds[3]+10)
        area = {**region(left, top, right, instructions[1]-14), "letra":12}
        campos["indicaciones"] = region(left, instructions[3]+8, right, alarms[1]-16)
        doctor = re.search(r"(?im)^DR[ .(][^\r\n]{2,80}", text)
        doctor_box = buscar(doctor.group()) if doctor else None
        end = doctor_box[1]-8 if doctor_box else height*.81
        campos["alarmas"] = region(left, alarms[3]+8, right, end)
        limpiar = []
        if labels["idx"]:
            idx = labels["idx"]
            values=[r for r in rects if r[0]>idx[2]+2 and r[2]<fecha[0]-4 and abs(r[1]-idx[1])<5]
            limpiar.append(region(idx[2]+4,min([idx[1],*(r[1] for r in values)])-1,width*.73-3,max([idx[3],*(r[3] for r in values)])+1))
        marcadores=[r for r in rects if alarms[3]+3<r[1]<end and r[0]<left-1 and r[0]>width*.04]
        if marcadores:
            limpiar.append(region(min(r[0] for r in marcadores)-1,alarms[3]+8,left-1,end))
        cedula = re.search(r"(?im)^C[ÉE]D\.?\s*PROF\.?[^\r\n]*", text)
        licencia = buscar(cedula.group()) if cedula else None
        if doctor_box and licencia and end > alarms[3] and licencia[1] > doctor_box[3]+2:
            campos["medico"]=region(width*.14,doctor_box[1]-2,width*.86,doctor_box[3]+2)
            campos["cedula"]=region(width*.14,licencia[1]-1,width*.86,licencia[3]+1)
            if labels["idx"]:
                limpiar.pop(0)
                campos["diagnostico"]=region(min(left,min((r[0] for r in values),default=left))-1,fecha[1]-1,width*.73-2,fecha[3]+.5)
        if any(r["w"]<1 or r["h"]<1 or r["x"]<0 or r["y"]<0 or r["x"]+r["w"]>100 or r["y"]+r["h"]>100 for r in [area,*campos.values(),*limpiar]):
            return None
        estilos={"paciente":{"letra":13,"color":"#000000","negrita":True,"cursiva":False},"edad":{"letra":11,"color":"#000000","negrita":True,"cursiva":False},"fecha":{"letra":13.5,"color":"#c00000","negrita":True,"cursiva":False},"indicaciones":{"letra":10.5,"color":"#000000","negrita":False,"cursiva":False},"alarmas":{"letra":10,"color":"#000000","negrita":False,"cursiva":False}}
        for key,size in (("medico",15),("cedula",10),("diagnostico",10)):
            if key in campos:
                estilos[key]={"letra":size,"color":"#000000","negrita":True,"cursiva":key=="cedula"}
        resultado={"area":area, "campos":campos, "limpiar":limpiar, "firma":False, "estilos":estilos}
        if "medico" in campos:
            def contenido(r):
                return textpage.get_text_bounded(r[0],height-r[3],r[2],height-r[1]).strip()

            direcciones=[r for r in rects if r[1]<paciente[1] and r[0]>width*.28 and r[2]>width*.9 and len(contenido(r))>30]
            pie=sorted((r for r in rects if r[1]>licencia[3]),key=lambda r:r[1])
            telefono=next((r for r in pie if re.fullmatch(r"[+()\d -]{7,22}",contenido(r))),None)
            correo=next((r for r in pie if "@" in contenido(r)),None)
            formacion=[r for r in pie if r[1]>height*.93 and r[0]>width*.06 and len(contenido(r))>40]
            if len(direcciones)==1 and telefono and correo and formacion and telefono[3]+1<correo[1]:
                direccion=direcciones[0]
                resultado["contacto"]={"direccion":contenido(direccion),"telefono":contenido(telefono),"correo":contenido(correo),"formacion":"\n".join(map(contenido,formacion))}
                campos["direccion"]=region(direccion[0]-2,direccion[1]-2,direccion[2]+1,direccion[3]+2)
                campos["telefono"]=region(width*.2,telefono[1]-1,width*.8,telefono[3]+.5)
                campos["correo"]=region(width*.2,correo[1]-.5,width*.8,correo[3]+.5)
                campos["formacion"]=region(width*.05,formacion[0][1]-1,width*.95,formacion[-1][3]+1)
                for k in resultado["contacto"]:
                    estilos[k]={"letra":8,"color":"#000000" if k=="formacion" else "#ffffff","negrita":k!="formacion","cursiva":k in ("formacion","direccion")}
        return resultado
    finally:
        textpage.close()


def ajustar_pagina(imagen, diseno):
    from PIL import ImageChops, Image
    rgb=imagen.convert("RGB")
    limites=ImageChops.difference(rgb, Image.new("RGB", rgb.size, "white")).getbbox()
    if not limites:
        return imagen
    x,y,d,b=limites
    zonas=[diseno["area"],*diseno["campos"].values(),*diseno["limpiar"]]
    for r in zonas:
        x=min(x,int(r["x"]*rgb.width/100))
        y=min(y,int(r["y"]*rgb.height/100))
        d=max(d,round((r["x"]+r["w"])*rgb.width/100))
        b=max(b,round((r["y"]+r["h"])*rgb.height/100))
    for r in zonas:
        for k,m,start,end,total in (("x","w",x,d,rgb.width),("y","h",y,b,rgb.height)):
            r[k]=round((r[k]*total-start*100)/(end-start),4)
            r[m]=min(100-r[k],round(r[m]*total/(end-start),4))
    recorte=rgb.crop((x,y,d,b))
    area=diseno["area"]
    # La columna gris a la izquierda marca el inicio de cada medicamento.
    if diseno.get("contacto"):
        columna=int(area["x"]*recorte.width/200)
        inicio=int(area["y"]*recorte.height/100)
        fin=int((area["y"]+area["h"])*recorte.height/100)
        gris=[v for v in range(inicio,fin) if 224<=min(recorte.getpixel((columna,v)))<250]
        cortes=[v for i,v in enumerate(gris) if not i or v>gris[i-1]+1]
        if len(cortes)==5:
            paso=(cortes[-1]-cortes[0])/4
            if all(abs(v-cortes[0]-i*paso)<paso*.1 for i,v in enumerate(cortes)):
                filas=[]
                for v in cortes:
                    top=round(max(area["y"],100*v/recorte.height),4)
                    h=round(min(paso*40/recorte.height,(area["y"]+area["h"]-top)/2),4)
                    w=round(area["w"]*.74,4)
                    caja={"x":area["x"],"y":top,"w":area["w"],"h":h}
                    filas.append([caja,{**caja,"y":top+h,"w":w},{**caja,"x":area["x"]+w,"y":top+h,"w":area["w"]-w}])
                if min(f[0]["h"] for f in filas)>=1:
                    diseno["renglones"]=filas
    return recorte

// Internacionalización ligera (es, en, zh-CN, fr, ko, it) para Alioth Magic Prescription
// Traduce la interfaz Y los encabezados impresos de la receta sin alterar los datos clínicos capturados.
window.I18N = (() => {
  const STORAGE_KEY = "amp_lang";

  const IDIOMAS = {
    es: { nombre: "Español", nativo: "Español", flag: "🇪🇸", htmlLang: "es" },
    en: { nombre: "Inglés", nativo: "English", flag: "🇺🇸", htmlLang: "en" },
    "zh-CN": { nombre: "Chino", nativo: "简体中文", flag: "🇨🇳", htmlLang: "zh-CN" },
    fr: { nombre: "Francés", nativo: "Français", flag: "🇫🇷", htmlLang: "fr" },
    ko: { nombre: "Coreano", nativo: "한국어", flag: "🇰🇷", htmlLang: "ko" },
    it: { nombre: "Italiano", nativo: "Italiano", flag: "🇮🇹", htmlLang: "it" },
  };

  const DICTS = {
    es: {
      app_title: "Alioth Magic Prescription",
      brand_title: "ALIOTH MAGIC PRESCRIPTION",
      brand_sub_empty: "Listo para emitir recetas",
      profile_personal: "Personal",
      profile_work: "Trabajo",
      btn_new: "Nueva",
      btn_history: "Historial",
      btn_settings: "Configuración",
      btn_dictate: "Dictar",
      btn_stop: "Detener",
      btn_save: "Guardar",
      btn_sign: "Firmar",
      btn_signed: "Firmada",
      btn_pdf: "Generar PDF",
      btn_pdf_busy: "Generando PDF…",
      btn_print: "Imprimir",
      zoom_fit: "Ajustar",
      orient_portrait: "Vertical",
      orient_landscape: "Horizontal",
      doc_recipe: "Receta",
      doc_summary: "Resumen clínico",
      pac_title: "Datos del paciente",
      pac_name: "Nombre completo",
      pac_name_ph: "Escribe para buscar en Excel o capturar manualmente",
      pac_age: "Edad",
      pac_age_ph: "Ej. 34 años",
      pac_dob: "Fecha de nac.",
      pac_weight: "Peso (kg)",
      pac_weight_ph: "Opcional",
      pac_allergies: "Alergias",
      pac_allergies_ph: "Negadas / ...",
      pac_sex: "Sexo",
      sex_male: "Hombre",
      sex_female: "Mujer",
      sex_intersex: "Intersexual",
      pac_date: "Fecha de la receta / resumen",
      cfg_title: "Configuración",
      tab_recetario: "Mi recetario",
      tab_profile: "Perfil",
      tab_ai: "IA",
      tab_excel: "Excel",
      tab_language: "Idioma",
      tab_about: "Acerca de",
      sub_design: "Diseño y ficha",
      sub_files: "Archivos y campos",
      lang_heading: "Idioma de la aplicación y de la receta",
      lang_desc: "Selecciona el idioma de la interfaz y de los encabezados impresos de la receta. Los medicamentos, dosis y texto que captures o dictes se conservan sin alterar.",
      lang_saved: "Idioma actualizado",
      about_version: "Versión",
      about_org: "Organización",
      about_license: "Licencia",
      about_disclaimer: "Herramienta de apoyo administrativo para profesionales de la salud. No sustituye el criterio clínico, diagnóstico ni responsabilidad médica. Revisa siempre dosis, interacciones y alergias antes de firmar o imprimir.",
      about_close: "Cerrar",
      voice_auto_ia: "IA automática",
      voice_placeholder: "Dicta paciente, edad, sexo, alergias, diagnóstico, medicamentos y cuidados…",
      rx_patient: "Paciente",
      rx_age: "Edad",
      rx_sex: "Sexo",
      rx_dx: "Diagnóstico",
      rx_date: "Fecha",
      rx_meds: "Medicamentos",
      rx_indications: "Indicaciones",
      rx_recommendations: "Recomendaciones",
      rx_alarms: "Signos de alarma",
      rx_summary: "Resumen clínico",
      rx_treatment: "Tratamiento",
      rx_cancelled: "ESPACIO CANCELADO",
      rx_header_title: "PRESCRIPCIÓN MÉDICA",
    },
    en: {
      app_title: "Alioth Magic Prescription",
      brand_title: "ALIOTH MAGIC PRESCRIPTION",
      brand_sub_empty: "Ready to issue prescriptions",
      profile_personal: "Personal",
      profile_work: "Work",
      btn_new: "New",
      btn_history: "History",
      btn_settings: "Settings",
      btn_dictate: "Dictate",
      btn_stop: "Stop",
      btn_save: "Save",
      btn_sign: "Sign",
      btn_signed: "Signed",
      btn_pdf: "Generate PDF",
      btn_pdf_busy: "Generating PDF…",
      btn_print: "Print",
      zoom_fit: "Fit",
      orient_portrait: "Portrait",
      orient_landscape: "Landscape",
      doc_recipe: "Prescription",
      doc_summary: "Clinical summary",
      pac_title: "Patient details",
      pac_name: "Full name",
      pac_name_ph: "Type to search Excel or enter manually",
      pac_age: "Age",
      pac_age_ph: "e.g. 34 years",
      pac_dob: "Date of birth",
      pac_weight: "Weight (kg)",
      pac_weight_ph: "Optional",
      pac_allergies: "Allergies",
      pac_allergies_ph: "NKDA / ...",
      pac_sex: "Sex",
      sex_male: "Male",
      sex_female: "Female",
      sex_intersex: "Intersex",
      pac_date: "Prescription / summary date",
      cfg_title: "Settings",
      tab_recetario: "My template",
      tab_profile: "Profile",
      tab_ai: "AI",
      tab_excel: "Excel",
      tab_language: "Language",
      tab_about: "About",
      sub_design: "Design & header",
      sub_files: "Files & fields",
      lang_heading: "Application and prescription language",
      lang_desc: "Choose the language for the interface and printed prescription headers. Medications, dosages, and clinical text you type or dictate remain unchanged.",
      lang_saved: "Language updated",
      about_version: "Version",
      about_org: "Organization",
      about_license: "License",
      about_disclaimer: "Administrative support tool for healthcare professionals. It does not replace clinical judgment, diagnosis, or medical responsibility. Always verify dosages, interactions, and allergies before signing or printing.",
      about_close: "Close",
      voice_auto_ia: "Auto AI",
      voice_placeholder: "Dictate patient, age, sex, allergies, diagnosis, medications and care instructions…",
      rx_patient: "Patient",
      rx_age: "Age",
      rx_sex: "Sex",
      rx_dx: "Diagnosis",
      rx_date: "Date",
      rx_meds: "Medications",
      rx_indications: "Instructions",
      rx_recommendations: "Recommendations",
      rx_alarms: "Warning signs",
      rx_summary: "Clinical summary",
      rx_treatment: "Treatment",
      rx_cancelled: "BLANK SPACE",
      rx_header_title: "MEDICAL PRESCRIPTION",
    },
    "zh-CN": {
      app_title: "Alioth Magic Prescription",
      brand_title: "ALIOTH MAGIC PRESCRIPTION",
      brand_sub_empty: "准备开具处方",
      profile_personal: "个人",
      profile_work: "工作",
      btn_new: "新建",
      btn_history: "历史记录",
      btn_settings: "设置",
      btn_dictate: "语音",
      btn_stop: "停止",
      btn_save: "保存",
      btn_sign: "签名",
      btn_signed: "已签名",
      btn_pdf: "生成 PDF",
      btn_pdf_busy: "正在生成…",
      btn_print: "打印",
      zoom_fit: "自适应",
      orient_portrait: "纵向",
      orient_landscape: "横向",
      doc_recipe: "处方",
      doc_summary: "临床摘要",
      pac_title: "患者信息",
      pac_name: "姓名",
      pac_name_ph: "输入以搜索 Excel 或手动填写",
      pac_age: "年龄",
      pac_age_ph: "例：34岁",
      pac_dob: "出生日期",
      pac_weight: "体重 (kg)",
      pac_weight_ph: "可选",
      pac_allergies: "过敏史",
      pac_allergies_ph: "无 / ...",
      pac_sex: "性别",
      sex_male: "男",
      sex_female: "女",
      sex_intersex: "双性",
      pac_date: "处方/摘要日期",
      cfg_title: "设置",
      tab_recetario: "我的模板",
      tab_profile: "医生资料",
      tab_ai: "AI",
      tab_excel: "Excel",
      tab_language: "语言",
      tab_about: "关于",
      sub_design: "设计与表头",
      sub_files: "文件与字段",
      lang_heading: "应用与处方语言",
      lang_desc: "选择界面及打印处方标题的语言。您输入或口述的药物、剂量及临床内容将保持不变。",
      lang_saved: "语言已更新",
      about_version: "版本",
      about_org: "开发机构",
      about_license: "开源协议",
      about_disclaimer: "本软件仅为医疗专业人员提供行政辅助，不能替代临床判断、诊断或医疗责任。签名或打印前请务必核对剂量、药物相互作用及过敏史。",
      about_close: "关闭",
      voice_auto_ia: "自动 AI",
      voice_placeholder: "口述患者、年龄、性别、过敏史、诊断、药物及注意事项…",
      rx_patient: "患者",
      rx_age: "年龄",
      rx_sex: "性别",
      rx_dx: "诊断",
      rx_date: "日期",
      rx_meds: "药物",
      rx_indications: "医嘱与用法",
      rx_recommendations: "建议",
      rx_alarms: "警示症状",
      rx_summary: "临床摘要",
      rx_treatment: "治疗方案",
      rx_cancelled: "空白区域",
      rx_header_title: "医疗处方",
    },
    fr: {
      app_title: "Alioth Magic Prescription",
      brand_title: "ALIOTH MAGIC PRESCRIPTION",
      brand_sub_empty: "Prêt à établir des ordonnances",
      profile_personal: "Personnel",
      profile_work: "Travail",
      btn_new: "Nouvelle",
      btn_history: "Historique",
      btn_settings: "Paramètres",
      btn_dictate: "Dicter",
      btn_stop: "Arrêter",
      btn_save: "Enregistrer",
      btn_sign: "Signer",
      btn_signed: "Signée",
      btn_pdf: "Générer PDF",
      btn_pdf_busy: "Génération…",
      btn_print: "Imprimer",
      zoom_fit: "Ajuster",
      orient_portrait: "Portrait",
      orient_landscape: "Paysage",
      doc_recipe: "Ordonnance",
      doc_summary: "Résumé clinique",
      pac_title: "Données du patient",
      pac_name: "Nom complet",
      pac_name_ph: "Rechercher dans Excel ou saisir",
      pac_age: "Âge",
      pac_age_ph: "Ex. 34 ans",
      pac_dob: "Date de naiss.",
      pac_weight: "Poids (kg)",
      pac_weight_ph: "Optionnel",
      pac_allergies: "Allergies",
      pac_allergies_ph: "Aucune / ...",
      pac_sex: "Sexe",
      sex_male: "Homme",
      sex_female: "Femme",
      sex_intersex: "Intersexe",
      pac_date: "Date de l'ordonnance",
      cfg_title: "Paramètres",
      tab_recetario: "Mon modèle",
      tab_profile: "Profil",
      tab_ai: "IA",
      tab_excel: "Excel",
      tab_language: "Langue",
      tab_about: "À propos",
      sub_design: "Design et fiche",
      sub_files: "Fichiers et champs",
      lang_heading: "Langue de l'application et de l'ordonnance",
      lang_desc: "Choisissez la langue de l'interface et des en-têtes imprimés. Les médicaments, posologies et textes saisis ou dictés restent inchangés.",
      lang_saved: "Langue mise à jour",
      about_version: "Version",
      about_org: "Organisation",
      about_license: "Licence",
      about_disclaimer: "Outil d'aide administrative pour les professionnels de santé. Il ne remplace pas le jugement clinique, le diagnostic ni la responsabilité médicale. Vérifiez toujours les doses, interactions et allergies avant de signer ou d'imprimer.",
      about_close: "Fermer",
      voice_auto_ia: "IA auto",
      voice_placeholder: "Dictez patient, âge, sexe, allergies, diagnostic, médicaments et consignes…",
      rx_patient: "Patient",
      rx_age: "Âge",
      rx_sex: "Sexe",
      rx_dx: "Diagnostic",
      rx_date: "Date",
      rx_meds: "Médicaments",
      rx_indications: "Consignes",
      rx_recommendations: "Recommandations",
      rx_alarms: "Signes d'alerte",
      rx_summary: "Résumé clinique",
      rx_treatment: "Traitement",
      rx_cancelled: "ESPACE ANNULÉ",
      rx_header_title: "ORDONNANCE MÉDICALE",
    },
    ko: {
      app_title: "Alioth Magic Prescription",
      brand_title: "ALIOTH MAGIC PRESCRIPTION",
      brand_sub_empty: "처방전 작성 준비 완료",
      profile_personal: "개인",
      profile_work: "업무",
      btn_new: "새 처방",
      btn_history: "기록",
      btn_settings: "설정",
      btn_dictate: "음성 입력",
      btn_stop: "중지",
      btn_save: "저장",
      btn_sign: "서명",
      btn_signed: "서명됨",
      btn_pdf: "PDF 생성",
      btn_pdf_busy: "생성 중…",
      btn_print: "인쇄",
      zoom_fit: "맞춤",
      orient_portrait: "세로",
      orient_landscape: "가로",
      doc_recipe: "처방전",
      doc_summary: "임상 요약",
      pac_title: "환자 정보",
      pac_name: "성명",
      pac_name_ph: "Excel 검색 또는 직접 입력",
      pac_age: "나이",
      pac_age_ph: "예: 34세",
      pac_dob: "생년월일",
      pac_weight: "체중 (kg)",
      pac_weight_ph: "선택 사항",
      pac_allergies: "알레르기",
      pac_allergies_ph: "없음 / ...",
      pac_sex: "성별",
      sex_male: "남성",
      sex_female: "여성",
      sex_intersex: "간성",
      pac_date: "처방/요약 날짜",
      cfg_title: "설정",
      tab_recetario: "내 서식",
      tab_profile: "프로필",
      tab_ai: "AI",
      tab_excel: "Excel",
      tab_language: "언어",
      tab_about: "정보",
      sub_design: "디자인 및 상단",
      sub_files: "파일 및 항목",
      lang_heading: "앱 및 처방전 언어",
      lang_desc: "인터페이스 및 인쇄된 처방전 제목의 언어를 선택하세요. 입력하거나 음성으로 받아쓴 약물, 용량 및 임상 내용은 변경되지 않습니다.",
      lang_saved: "언어가 변경되었습니다",
      about_version: "버전",
      about_org: "조직",
      about_license: "라이선스",
      about_disclaimer: "의료 전문가를 위한 행정 지원 도구입니다. 임상적 판단, 진단 또는 의학적 책임을 대체하지 않습니다. 서명 또는 인쇄 전에 항상 용량, 상호작용 및 알레르기를 확인하십시오.",
      about_close: "닫기",
      voice_auto_ia: "자동 AI",
      voice_placeholder: "환자, 나이, 성별, 알레르기, 진단, 약물 및 주의사항을 말하세요…",
      rx_patient: "환자",
      rx_age: "나이",
      rx_sex: "성별",
      rx_dx: "진단",
      rx_date: "날짜",
      rx_meds: "처방 약물",
      rx_indications: "복용 안내",
      rx_recommendations: "권고사항",
      rx_alarms: "위험 징후",
      rx_summary: "임상 요약",
      rx_treatment: "치료",
      rx_cancelled: "여백",
      rx_header_title: "의료 처방전",
    },
    it: {
      app_title: "Alioth Magic Prescription",
      brand_title: "ALIOTH MAGIC PRESCRIPTION",
      brand_sub_empty: "Pronto per emettere prescrizioni",
      profile_personal: "Personale",
      profile_work: "Lavoro",
      btn_new: "Nuova",
      btn_history: "Cronologia",
      btn_settings: "Impostazioni",
      btn_dictate: "Dettare",
      btn_stop: "Ferma",
      btn_save: "Salva",
      btn_sign: "Firma",
      btn_signed: "Firmata",
      btn_pdf: "Genera PDF",
      btn_pdf_busy: "Generazione…",
      btn_print: "Stampa",
      zoom_fit: "Adatta",
      orient_portrait: "Verticale",
      orient_landscape: "Orizzontale",
      doc_recipe: "Ricetta",
      doc_summary: "Riepilogo clinico",
      pac_title: "Dati del paziente",
      pac_name: "Nome completo",
      pac_name_ph: "Scrivi per cercare in Excel o inserire",
      pac_age: "Età",
      pac_age_ph: "Es. 34 anni",
      pac_dob: "Data di nasc.",
      pac_weight: "Peso (kg)",
      pac_weight_ph: "Opzionale",
      pac_allergies: "Allergie",
      pac_allergies_ph: "Nessuna / ...",
      pac_sex: "Sesso",
      sex_male: "Uomo",
      sex_female: "Donna",
      sex_intersex: "Intersessuale",
      pac_date: "Data della ricetta / riepilogo",
      cfg_title: "Impostazioni",
      tab_recetario: "Il mio modello",
      tab_profile: "Profilo",
      tab_ai: "IA",
      tab_excel: "Excel",
      tab_language: "Lingua",
      tab_about: "Info",
      sub_design: "Design e scheda",
      sub_files: "File e campi",
      lang_heading: "Lingua dell'app e della ricetta",
      lang_desc: "Seleziona la lingua dell'interfaccia e delle intestazioni stampate della ricetta. Farmaci, dosaggi e testi inseriti o dettati rimangono invariati.",
      lang_saved: "Lingua aggiornata",
      about_version: "Versione",
      about_org: "Organizzazione",
      about_license: "Licenza",
      about_disclaimer: "Strumento di supporto amministrativo per professionisti sanitari. Non sostituisce il giudizio clinico, la diagnosi né la responsabilità medica. Verifica sempre dosi, interazioni e allergie prima di firmare o stampare.",
      about_close: "Chiudi",
      voice_auto_ia: "IA automatica",
      voice_placeholder: "Detta paziente, età, sesso, allergie, diagnosi, farmaci e indicazioni…",
      rx_patient: "Paziente",
      rx_age: "Età",
      rx_sex: "Sesso",
      rx_dx: "Diagnosi",
      rx_date: "Data",
      rx_meds: "Farmaci",
      rx_indications: "Indicazioni",
      rx_recommendations: "Raccomandazioni",
      rx_alarms: "Segnali d'allarme",
      rx_summary: "Riepilogo clinico",
      rx_treatment: "Trattamento",
      rx_cancelled: "SPAZIO ANNULLATO",
      rx_header_title: "PRESCRIZIONE MEDICA",
    },
  };

  let lang = "es";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && Object.hasOwn(DICTS, saved)) lang = saved;
  } catch {}

  const t = (key) => DICTS[lang]?.[key] ?? DICTS.es[key] ?? key;

  function setTextWithIcon(el, txt) {
    if (!el) return;
    const svg = el.querySelector("svg.ui-ico");
    if (svg) {
      el.replaceChildren(svg, document.createTextNode(" " + txt));
    } else {
      el.textContent = txt;
    }
  }

  // Mapeo inverso para traducir encabezados ya renderizados de la receta (Opción B).
  const RX_FICHA_KEYS = {
    "rx-id-paciente": "rx_patient",
    "rx-id-edad": "rx_age",
    "rx-id-sexo": "rx_sex",
    "rx-id-diagnostico": "rx_dx",
    "rx-id-fecha": "rx_date",
    "rx-dato-edad-ficha": "rx_age",
  };
  const RX_BANDA_KEYS = {
    medicamentos: "rx_meds",
    indicaciones: "rx_indications",
    recomendaciones: "rx_recommendations",
    alarmas: "rx_alarms",
    resumen: "rx_summary",
    tratamiento: "rx_treatment",
  };
  const canon = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  const RX_BANDA_MAP = new Map();
  for (const dict of Object.values(DICTS)) {
    for (const [esKey, i18nKey] of Object.entries(RX_BANDA_KEYS)) {
      RX_BANDA_MAP.set(canon(dict[i18nKey]), i18nKey);
    }
    RX_BANDA_MAP.set(canon("Signos de alarma"), "rx_alarms");
    RX_BANDA_MAP.set(canon("Resumen clínico"), "rx_summary");
  }

  let aplicandoRx = false;
  function translatePrescription(root = document) {
    if (aplicandoRx) return;
    aplicandoRx = true;
    try {
      root.querySelectorAll(".rx-ficha [class*='rx-id-'], .rx-ficha .rx-dato-edad-ficha").forEach((el) => {
        for (const [cls, key] of Object.entries(RX_FICHA_KEYS)) {
          if (el.classList.contains(cls)) {
            const lbl = el.querySelector(":scope > span");
            if (lbl && lbl.textContent !== t(key)) lbl.textContent = t(key);
          }
        }
      });
      root.querySelectorAll(".rx-banda").forEach((el) => {
        const key = RX_BANDA_MAP.get(canon(el.textContent));
        if (key) {
          const svg = el.querySelector("svg.ui-ico");
          const nuevo = t(key);
          if (el.textContent.trim() !== nuevo) {
            el.replaceChildren(...(svg ? [svg] : []), document.createTextNode(nuevo));
          }
        }
      });
      root.querySelectorAll(".rx-cierre").forEach((el) => {
        if (el.textContent.trim()) {
          const target = t("rx_cancelled");
          if (el.textContent !== target) el.textContent = target;
        }
      });
    } finally {
      aplicandoRx = false;
    }
  }

  function apply() {
    document.documentElement.lang = IDIOMAS[lang]?.htmlLang || "es";
    document.title = t("app_title");
    const bt = document.querySelector(".brand-title");
    if (bt) bt.textContent = t("brand_title");

    setTextWithIcon(document.querySelector('[data-perfil-rx="personal"]'), t("profile_personal"));
    setTextWithIcon(document.querySelector('[data-perfil-rx="trabajo"]'), t("profile_work"));
    setTextWithIcon(document.getElementById("btnNuevaReceta"), t("btn_new"));
    setTextWithIcon(document.getElementById("btnHistorial"), t("btn_history"));
    setTextWithIcon(document.getElementById("btnConfiguracion"), t("btn_settings"));

    setTextWithIcon(document.getElementById("inBtnDictar"), t("btn_dictate"));
    setTextWithIcon(document.getElementById("inBtnSave"), t("btn_save"));
    const firmBtn = document.getElementById("inBtnFirmar");
    if (firmBtn) setTextWithIcon(firmBtn, firmBtn.classList.contains("is-signed") ? t("btn_signed") : t("btn_sign"));
    const pdfBtn = document.getElementById("inBtnPdf");
    if (pdfBtn && !pdfBtn.disabled) setTextWithIcon(pdfBtn, t("btn_pdf"));
    setTextWithIcon(document.getElementById("inBtnPrint"), t("btn_print"));

    const fitOpt = document.querySelector('#inZoomSel option[value="fit"]');
    if (fitOpt) fitOpt.textContent = t("zoom_fit");
    const op = document.querySelector('#inOrientSel option[value="portrait"]');
    if (op) op.textContent = t("orient_portrait");
    const ol = document.querySelector('#inOrientSel option[value="landscape"]');
    if (ol) ol.textContent = t("orient_landscape");

    // Pestañas de formato (Receta / Resumen clínico)
    document.querySelectorAll("#inlineFormatoTabs [data-fmt]").forEach((btn) => {
      const f = btn.dataset.fmt.toUpperCase();
      if (f === "RECETA") btn.textContent = t("doc_recipe");
      else if (f === "JUSTIFICANTE" || f === "RESUMEN") btn.textContent = t("doc_summary");
    });

    // Ficha del paciente (editor izquierdo)
    const pacTitle = document.querySelector("#pacCard .rx-sec-title");
    if (pacTitle) {
      const ico = pacTitle.querySelector(".rx-sec-ico");
      pacTitle.replaceChildren(...(ico ? [ico] : []), document.createTextNode(t("pac_title")));
    }
    const setLbl = (sel, key) => { const el = document.querySelector(sel); if (el) el.textContent = t(key); };
    const setPh = (sel, key) => { const el = document.querySelector(sel); if (el) el.placeholder = t(key); };
    setLbl('label[for="pacNombre"]', "pac_name");
    setPh("#pacNombre", "pac_name_ph");
    setLbl('label[for="pacEdad"]', "pac_age");
    setPh("#pacEdad", "pac_age_ph");
    setLbl('label[for="pacFn"]', "pac_dob");
    setLbl('label[for="pacPeso"]', "pac_weight");
    setPh("#pacPeso", "pac_weight_ph");
    setLbl('label[for="pacAlergias"]', "pac_allergies");
    setPh("#pacAlergias", "pac_allergies_ph");
    setLbl("#pacSexoTitulo", "pac_sex");
    setLbl('[data-pac-sexo="Masculino"]', "sex_male");
    setLbl('[data-pac-sexo="Femenino"]', "sex_female");
    setLbl('[data-pac-sexo="Intersexual"]', "sex_intersex");
    setLbl('label[for="pacFecha"]', "pac_date");

    // Dictado por voz
    const vLbl = document.querySelector(".rx-voice-ia-toggle");
    if (vLbl) {
      const chk = vLbl.querySelector("input");
      vLbl.replaceChildren(...(chk ? [chk] : []), document.createTextNode(" " + t("voice_auto_ia")));
    }
    setPh("#rxVoiceTranscript", "voice_placeholder");
    const vtLbl = document.getElementById("rxVoiceToggleLabel");
    if (vtLbl) vtLbl.textContent = document.getElementById("rxVoiceToggle")?.classList.contains("voice-active") ? t("btn_stop") : t("btn_dictate");

    // Encabezados impresos de la receta
    translatePrescription(document);
  }

  function setLang(code) {
    if (!Object.hasOwn(DICTS, code)) return;
    lang = code;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch {}
    apply();
    window.dispatchEvent(new CustomEvent("amp-lang-change", { detail: { lang } }));
  }

  // Observa re-renderizados de la vista previa de receta para traducir encabezados automáticamente.
  let rxObserver = null;
  function initObserver() {
    if (rxObserver || !document.body) return;
    let raf = 0;
    rxObserver = new MutationObserver(() => {
      if (aplicandoRx) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => translatePrescription(document));
    });
    rxObserver.observe(document.getElementById("inlineRecetaBody") || document.body, {
      childList: true,
      subtree: true,
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    apply();
    initObserver();
  });

  return { IDIOMAS, t, getLang: () => lang, setLang, apply, translatePrescription };
})();

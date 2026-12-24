// Dialogo previo a impresion: Carta / Media carta / Descargar PDF
window.PrintDialog = (() => {
  const MM_PX = 96 / 25.4;

  function nombrePDF(slug, paciente, doc = {}) {
    const tipo = {
      receta: "RECETA", nota__receta_imss: "RECETA", nota__receta_ssa: "RECETA",
      nota__labs: "SOLICITUD DE LABORATORIO",
      nota__otros_estudios: "SOLICITUD DE ESTUDIOS", nota__estudios_subrogados: "SOLICITUD DE ESTUDIOS",
    }[slug];
    if (!tipo) return "";
    const nombre = (doc.datos?.__ficha_impresa?.nombre || paciente || "").toUpperCase().normalize("NFC")
      .replace(/[^\p{L}\p{N}.’'-]+/gu, " ").replace(/\.{2,}/g, ".").slice(0, 104).trim();
    if (!nombre) return "";
    const fecha = doc.datos?.__solicitud?.fecha || doc.datos?.__ficha_impresa?.fecha || doc.created_at;
    const dia = fmtDateMX(/^\d{4}-\d{2}-\d{2}/.test(fecha) ? fecha : localDateISO()).replaceAll("/", "-");
    return `${tipo} - ${nombre} - ${dia}.pdf`;
  }

  function paperDimsMm(paper, orientation) {
    const [w, h] = paper === "media_carta" ? [139.7, 215.9] : [215.9, 279.4];
    return orientation === "landscape" ? { w: h, h: w } : { w, h };
  }

  function placeHeader(wrap, width, pad, scale = 1) {
    const header = wrap.querySelector(".sheet-letterhead");
    if (!header) return 0;
    header.style.width = width + "px";
    header.style.transform = `translate(${pad * scale}px, ${pad * scale}px) scale(${scale})`;
    return header.offsetHeight + 5;
  }

  function applyScaleToWrapper(wrapEl, contentW, contentH, paper, orientation) {
    const dim = paperDimsMm(paper, orientation);
    const padPx = (wrapEl.dataset.fullPage === "true" ? 3 : 5) * MM_PX;
    const availW = dim.w * MM_PX - padPx * 2;
    const headerH = placeHeader(wrapEl, availW, padPx);
    const availH = dim.h * MM_PX - padPx * 2 - headerH;
    const scale = Math.min(availW / contentW, availH / contentH);
    const scaledW = contentW * scale;
    const scaledH = contentH * scale;
    const leftPx = Math.max(0, (dim.w * MM_PX - scaledW) / 2);
    const topPx = padPx + headerH;

    wrapEl.style.width = `${dim.w}mm`;
    wrapEl.style.height = `${dim.h}mm`;
    wrapEl.style.overflow = "hidden";
    const canvas = wrapEl.querySelector(".sheet-canvas");
    if (canvas) {
      canvas.style.transformOrigin = "top left";
      canvas.style.transform = wrapEl.dataset.fullPage==="true" ? `translate(${padPx}px,${padPx}px) scale(${availW/contentW},${availH/contentH})` : `translate(${leftPx}px, ${topPx}px) scale(${scale})`;
    }
    return { dim, scale };
  }

  function applyFitPreview(wrapEl, contentW, contentH, paper, orientation, maxDisplayW = 780, zoomOverride = null, isFitOverride = null) {
    if (!wrapEl) return;
    const dim = paperDimsMm(paper, orientation);
    const dimWpx = dim.w * MM_PX;
    const dimHpx = dim.h * MM_PX;
    const padPx = (wrapEl.dataset.fullPage === "true" ? 3 : 5) * MM_PX;
    const availW = dimWpx - padPx * 2;
    const headerH = placeHeader(wrapEl, availW, padPx);
    const availH = dimHpx - padPx * 2 - headerH;
    const baseScale = Math.min(availW / contentW, availH / contentH);
    const leftPx = Math.max(0, (dimWpx - contentW * baseScale) / 2);
    const topPx = padPx + headerH;

    const parentW = wrapEl.parentElement ? Math.max(320, wrapEl.parentElement.clientWidth - 36) : maxDisplayW;
    let fit = Math.min(1, Math.min(maxDisplayW, parentW) / dimWpx);

    let zoomVal = zoomOverride;
    let isFit = isFitOverride;
    if (zoomVal === null) {
      const pmBd = wrapEl.closest("#printModalBackdrop") || wrapEl.closest(".rx-inline-shell");
      const sel = pmBd ? pmBd.querySelector("#pmZoomSel, [data-inline-zoom]") : null;
      if (sel) {
        if (sel.value === "fit") { isFit = true; zoomVal = 1; }
        else { isFit = false; zoomVal = Number(sel.value) || 1; }
      } else {
        isFit = true; zoomVal = 1;
      }
    }
    if (isFit === false) {
      fit = Math.min(2.0, Math.max(0.35, Number(zoomVal) || 1));
    }

    placeHeader(wrapEl, availW, padPx, fit);
    wrapEl.style.width = `${Math.round(dimWpx * fit)}px`;
    wrapEl.style.height = `${Math.round(dimHpx * fit)}px`;
    wrapEl.style.margin = "0 auto";
    wrapEl.style.flexShrink = "0";
    wrapEl.style.overflow = "hidden";
    const canvas = wrapEl.querySelector(".sheet-canvas");
    if (canvas) {
      canvas.style.transformOrigin = "top left";
      canvas.style.transform = wrapEl.dataset.fullPage==="true" ? `translate(${padPx*fit}px,${padPx*fit}px) scale(${availW*fit/contentW},${availH*fit/contentH})` : `translate(${leftPx * fit}px, ${topPx * fit}px) scale(${baseScale * fit})`;
    }
  }

  function injectPageRule(paper, orientation) {
    const dim = paperDimsMm(paper, orientation);
    let styleEl = document.getElementById("dynamicPageStyle");
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "dynamicPageStyle";
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@media print { @page { size: ${dim.w}mm ${dim.h}mm; margin: 0; } }`;
  }

  function printElementDirect(element, paper, orientation) {
    const { w, h } = paperDimsMm(paper, orientation);
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;left:-10000px;width:1px;height:1px;border:0";
    frame.title = "Hoja de impresión";
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    const style = doc.createElement("style");
    style.textContent = `@page { size: ${w}mm ${h}mm; margin: 0; } body { margin: 0; }`;
    doc.head.appendChild(style);
    doc.body.appendChild(doc.importNode(element, true));
    frame.contentWindow.addEventListener("afterprint", () => frame.remove(), { once: true });
    frame.contentWindow.print();
  }

  function clonePrintableHtml(wrapEl) {
    // Clona el DOM sincronizando valores de inputs/selects/checkboxes/textareas al HTML estatico para PDF
    const clone = wrapEl.cloneNode(true);
    const origInputs = wrapEl.querySelectorAll("input, select, textarea");
    const cloneInputs = clone.querySelectorAll("input, select, textarea");
    origInputs.forEach((src, idx) => {
      const dst = cloneInputs[idx];
      if (!dst) return;
      if (src.tagName === "INPUT" && src.type === "checkbox") {
        if (src.checked) dst.setAttribute("checked", "checked");
        else dst.removeAttribute("checked");
      } else if (src.tagName === "SELECT") {
        const span = document.createElement("span");
        span.textContent = src.value || "";
        span.style.cssText = "display:block;width:100%;font:inherit;color:inherit;text-align:inherit;";
        dst.replaceWith(span);
      } else if (src.tagName === "TEXTAREA") {
        dst.textContent = src.value || "";
      } else {
        dst.setAttribute("value", src.value || "");
      }
    });
    clone.querySelectorAll(".xl-textbox-bar, .no-print, .blanca-ruler-v, .blanca-occupied, .blanca-drag-handle").forEach((el) => el.remove());
    clone.querySelectorAll(".xl-textbox-wrap").forEach((el) => { el.style.border = "none"; el.style.background = "#ffffff"; });
    clone.querySelectorAll(".blanca-box").forEach((el) => { el.style.border = "none"; el.style.background = "transparent"; });
    clone.querySelectorAll(".xl-input, .xl-textarea").forEach((el) => { el.style.background = "transparent"; el.style.border = "none"; });
    clone.style.transform = "";
    clone.style.boxShadow = "none";

    const cssLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
      .map((l) => `<link rel="stylesheet" href="${l.getAttribute("href")}">`)
      .join("");
    const inlineCss = Array.from(document.querySelectorAll("style"))
      .filter((s) => s.id !== "dynamicPageStyle")
      .map((s) => s.outerHTML)
      .join("");
    return `<!doctype html><html data-theme="light"><head><meta charset="utf-8">${cssLinks}${inlineCss}</head><body style="margin:0;padding:0;background:#fff;color:#000;">${clone.outerHTML}</body></html>`;
  }

  let activePreviewClose = null;

  async function downloadPdf(button, html, paper, orientation, filename) {
    const response = await API.post("/api/documentos/render-pdf", { html, paper, orientation, filename });
    const blob = await response.blob();
    // No iniciar una descarga si se cerró la vista o la sesión durante la conversión.
    if (!button.isConnected || API.controller.signal.aborted) return false;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = /\.pdf$/i.test(filename) ? filename : filename + ".pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return true;
  }

  function closePreviewModal() {
    if (activePreviewClose) {
      const fn = activePreviewClose;
      activePreviewClose = null;
      fn();
    } else {
      const el = document.getElementById("printModalBackdrop");
      if (el) el.remove();
      document.body.classList.remove("printing-modal");
    }
  }

  function openPreviewModal({
    title = "Vista previa de impresión",
    subtitle = "",
    defaultPaper = "carta",
    defaultOrientation = "portrait",
    lockOrientation = false,
    blancaMode = false,
    filename = "documento.pdf",
    signButton = null,
    onSign = null,
    mountBody,
  }) {
    closePreviewModal();
    const paper = defaultPaper === "media_carta" ? "media_carta" : "carta";
    let orientation = defaultOrientation === "landscape" ? "landscape" : "portrait";

    const bd = document.createElement("div");
    bd.id = "printModalBackdrop";
    bd.className = "print-modal-backdrop";
    bd.innerHTML = `
      <div class="print-modal">
        <div class="print-modal-head no-print">
          <div class="print-modal-title">
            <div>
              <h3>${escHtml(title)}</h3>
              ${subtitle ? `<small class="text-muted" style="display:block;font-size:11.5px;">${escHtml(subtitle)}</small>` : ""}
            </div>
          </div>
          <div class="print-modal-controls">
            <div class="pm-zoom-wrap" id="pmZoomWrap">
              <button type="button" class="btn btn-sm" id="pmZoomOut" title="Alejar">−</button>
              <select id="pmZoomSel" title="Zoom de vista previa">
                <option value="fit" selected>Ajustar</option>
                <option value="0.5">50%</option>
                <option value="0.75">75%</option>
                <option value="1">100%</option>
                <option value="1.25">125%</option>
                <option value="1.5">150%</option>
              </select>
              <button type="button" class="btn btn-sm" id="pmZoomIn" title="Acercar">+</button>
            </div>
            <span class="badge badge-muted" id="pmPaperSeg" data-pm-paper="${paper}">${paper === "media_carta" ? "Media carta" : "Carta"}</span>
            ${!lockOrientation ? `
              <select id="pmOrientSel" style="width:auto;padding:5px 9px;font-size:12.5px;">
                <option value="portrait" ${orientation === "portrait" ? "selected" : ""}>Vertical</option>
                <option value="landscape" ${orientation === "landscape" ? "selected" : ""}>Horizontal</option>
              </select>
            ` : ""}
            <button type="button" class="btn btn-accent btn-sm" id="pmBtnPdf">Descargar PDF</button>
            <button type="button" class="btn btn-primary btn-sm" id="pmBtnPrint">Imprimir ahora</button>
            ${signButton ? '<button type="button" class="btn btn-ok btn-sm" id="pmBtnSign"></button>' : ""}
            <button type="button" class="btn btn-sm" id="pmBtnClose">${uiIcon("x")} Cerrar</button>
          </div>
        </div>
        <div class="print-modal-body ${blancaMode ? "blanca-mode" : ""}" id="pmBody"></div>
      </div>
    `;
    document.body.appendChild(bd);
    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const bodyEl = bd.querySelector("#pmBody");
    const zoomSel = bd.querySelector("#pmZoomSel");
    let zoomFactor = 1;
    let zoomMode = "fit";


    const applyFallbackBlancaZoom = () => {
      const targetPaper = bodyEl.querySelector(".bl-paper");
      if (targetPaper) {
        if (zoomMode === "fit") {
          targetPaper.style.zoom = "";
        } else {
          targetPaper.style.zoom = String(zoomFactor);
        }
      }
    };

    const notifyZoom = () => {
      if (hooks.onZoomChange) hooks.onZoomChange(zoomFactor, zoomMode);
      else if (hooks.restorePreview) hooks.restorePreview();
      applyFallbackBlancaZoom();
    };

    let hooks = {};
    let cancelPrint = null;
    const doClose = () => {
      cancelPrint?.();
      window.removeEventListener("keydown", onEsc);
      window.removeEventListener("resize", onResize);
      document.body.classList.remove("printing-modal");
      document.body.style.overflow = prevBodyOverflow;
      if (hooks.onClose) {
        try { hooks.onClose(); } catch {}
      }
      bd.remove();
      activePreviewClose = null;
    };
    activePreviewClose = doClose;

    const onEsc = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        doClose();
      }
    };
    const onResize = () => {
      if (hooks.restorePreview) hooks.restorePreview();
    };
    window.addEventListener("keydown", onEsc);
    window.addEventListener("resize", onResize);

    bd.addEventListener("click", (e) => {
      if (e.target === bd) doClose();
    });
    bd.querySelector("#pmBtnClose").onclick = doClose;
    if (signButton) {
      const firma = bd.querySelector("#pmBtnSign");
      const paciente = window.AppState?.pacienteId, usuario = window.AppState?.user?.id;
      firma.textContent = signButton.textContent;
      firma.onclick = () => {
        if (!bd.isConnected || cancelPrint || bd.querySelector("#pmBtnPdf").disabled) return;
        if (!signButton.isConnected || signButton.disabled || signButton.closest("[inert]") ||
            paciente !== window.AppState?.pacienteId || usuario !== window.AppState?.user?.id) {
          doClose();
          return toast("Vuelve a abrir el documento antes de firmar.", "warn");
        }
        doClose();
        if (onSign) onSign();
        else signButton.click();
      };
    }

    const zoomSteps = [0.5, 0.75, 1, 1.25, 1.5];
    zoomSel.onchange = () => {
      if (zoomSel.value === "fit") { zoomMode = "fit"; zoomFactor = 1; }
      else { zoomMode = "manual"; zoomFactor = Number(zoomSel.value) || 1; }
      notifyZoom();
    };
    bd.querySelector("#pmZoomOut").onclick = () => {
      const cur = zoomMode === "fit" ? 1 : zoomFactor;
      const next = [...zoomSteps].reverse().find((v) => v < cur - 0.01) || zoomSteps[0];
      zoomMode = "manual"; zoomFactor = next; zoomSel.value = String(next);
      notifyZoom();
    };
    bd.querySelector("#pmZoomIn").onclick = () => {
      const cur = zoomMode === "fit" ? 0.75 : zoomFactor;
      const next = zoomSteps.find((v) => v > cur + 0.01) || zoomSteps[zoomSteps.length - 1];
      zoomMode = "manual"; zoomFactor = next; zoomSel.value = String(next);
      notifyZoom();
    };

    const api = {
      setDocument: (name, help, archivo) => {
        filename=archivo || name+".pdf";
        bd.querySelector(".print-modal-title h3").textContent=name+" · Vista previa / Imprimir";
        const info=bd.querySelector(".print-modal-title small");
        if(info)info.textContent=help;
      },
      getPaper: () => paper,
      getOrientation: () => orientation,
      getZoom: () => zoomFactor,
      getZoomMode: () => zoomMode,
      setOrientation: (o, silent = false) => {
        orientation = o === "landscape" ? "landscape" : "portrait";
        const sel = bd.querySelector("#pmOrientSel");
        if (sel) sel.value = orientation;
        if (!silent && hooks.onPaperChange) hooks.onPaperChange(paper, orientation);
      },
      close: doClose,
    };

    hooks = (mountBody && mountBody(bodyEl, api)) || {};

    const orientSel = bd.querySelector("#pmOrientSel");
    if (orientSel) {
      orientSel.onchange = () => {
        orientation = orientSel.value;
        if (hooks.onPaperChange) hooks.onPaperChange(paper, orientation);
      };
    }

    bd.querySelector("#pmBtnPrint").onclick = () => {
      if (!hooks.preparePrint || cancelPrint) return;
      let timer;
      const finish = (completed = true) => {
        if (!cancelPrint) return;
        cancelPrint = null;
        clearTimeout(timer);
        window.removeEventListener("afterprint", finish);
        document.body.classList.remove("printing-modal");
        if (!bd.isConnected) return;
        hooks.restorePreview?.();
        if (completed) hooks.onAfterPrint?.(paper, orientation);
      };
      cancelPrint = () => finish(false);
      try {
        document.body.classList.add("printing-modal");
        hooks.preparePrint(paper, orientation);
        injectPageRule(paper, orientation);
        window.addEventListener("afterprint", finish);
        timer = setTimeout(() => {
          if (!bd.isConnected) return finish(false);
          try {
            window.print();
            if (cancelPrint) timer = setTimeout(finish, 250);
          } catch (err) {
            finish(false);
            toast(err.message, "err");
          }
        }, 90);
      } catch (err) {
        finish(false);
        toast(err.message, "err");
      }
    };

    bd.querySelector("#pmBtnPdf").onclick = async () => {
      if (!hooks.preparePrint) return;
      const btn = bd.querySelector("#pmBtnPdf");
      btn.disabled = true;
      btn.textContent = "Generando PDF...";
      try {
        const wrap = hooks.preparePrint(paper, orientation);
        const html = clonePrintableHtml(wrap);
        if (hooks.restorePreview) hooks.restorePreview();
        if (!await downloadPdf(btn, html, paper, orientation, filename)) return;
        if (hooks.onAfterPrint) hooks.onAfterPrint(paper, orientation);
        toast("PDF generado y descargado");
      } catch (e) {
        if (!btn.isConnected) return;
        if (hooks.restorePreview) hooks.restorePreview();
        toast(e.message, "err");
      } finally {
        btn.disabled = false;
        btn.textContent = "Descargar PDF";
      }
    };
  }

  function show({ defaultPaper = "carta", defaultOrientation = "portrait", filename = "documento.pdf", getPrintableWrap, onAfterPrint, onRestorePreview }) {
    const body = `
      <div class="form-row">
        <label>Tamaño de papel físico</label>
        <div class="flex-gap">
          <strong>${defaultPaper === "media_carta" ? "Media carta" : "Carta"}</strong>
        </div>
      </div>
      <div class="form-row">
        <label>Orientación</label>
        <select id="pdOrient">
          <option value="portrait" ${defaultOrientation === "portrait" ? "selected" : ""}>Vertical</option>
          <option value="landscape" ${defaultOrientation === "landscape" ? "selected" : ""}>Horizontal</option>
        </select>
      </div>
    `;
    const footer = `
      <button class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn btn-accent" id="pdBtnPdf">Descargar PDF</button>
      <button class="btn btn-primary" id="pdBtnPrint">Imprimir ahora</button>
    `;
    openModal("Opciones de Impresión / PDF", body, footer);

    const readChoices = () => ({
      paper: defaultPaper === "media_carta" ? "media_carta" : "carta",
      orientation: document.getElementById("pdOrient").value || "portrait",
    });

    document.getElementById("pdBtnPrint").onclick = () => {
      const { paper, orientation } = readChoices();
      const wrap = getPrintableWrap(paper, orientation);
      injectPageRule(paper, orientation);
      closeModal();
      setTimeout(() => {
        if (!wrap.isConnected) return;
        window.print();
        if (onAfterPrint) onAfterPrint(paper, orientation);
        if (onRestorePreview) onRestorePreview();
      }, 120);
    };

    document.getElementById("pdBtnPdf").onclick = async () => {
      const btn = document.getElementById("pdBtnPdf");
      const { paper, orientation } = readChoices();
      btn.disabled = true;
      btn.textContent = "Generando PDF...";
      try {
        const wrap = getPrintableWrap(paper, orientation);
        const html = clonePrintableHtml(wrap);
        if (onRestorePreview) onRestorePreview();
        if (!await downloadPdf(btn, html, paper, orientation, filename)) return;
        if (onAfterPrint) onAfterPrint(paper, orientation);
        closeModal();
        toast("PDF generado y descargado");
      } catch (e) {
        if (!btn.isConnected) return;
        if (onRestorePreview) onRestorePreview();
        toast(e.message, "err");
        btn.disabled = false;
        btn.textContent = "Descargar PDF";
      }
    };
  }

  return {
    nombrePDF,
    show,
    openPreviewModal,
    closePreviewModal,
    applyScaleToWrapper,
    applyFitPreview,
    paperDimsMm,
    clonePrintableHtml,
    injectPageRule,
    printElementDirect,
  };
})();

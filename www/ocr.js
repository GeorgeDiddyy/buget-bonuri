window.addEventListener("DOMContentLoaded", () => {
  const attachAutoComplete = (inp) => {
    if (!inp) return;
    const box = document.createElement("div");
    box.style.cssText = "display:none;background:#0f172a;border:1px solid #38bdf8;border-radius:10px;max-height:140px;overflow-y:auto;margin-top:4px;margin-bottom:6px";
    inp.parentNode.insertBefore(box, inp.nextSibling);

    const showSug = () => {
      const q = inp.value.trim().toLowerCase();
      if (!q || !Array.isArray(window.txs)) { box.style.display = "none"; return; }
      const uniq = [...new Set(window.txs.map(t => t.name.trim()).filter(n => n.toLowerCase().includes(q) && n.toLowerCase() !== q))].slice(0, 8);
      if (!uniq.length) { box.style.display = "none"; return; }
      box.innerHTML = uniq.map(n => `<div style="padding:8px 10px;border-bottom:1px solid #1e293b;color:#38bdf8;font-size:14px">${n}</div>`).join("");
      box.style.display = "block";
    };

    box.onclick = e => {
      const item = e.target.closest("div");
      if (!item || item === box) return;
      inp.value = item.textContent;
      box.style.display = "none";
      inp.dispatchEvent(new Event("input"));
    };

    inp.addEventListener("input", showSug);
    inp.addEventListener("focus", showSug);
    document.addEventListener("click", e => { if (e.target !== inp && !box.contains(e.target)) box.style.display = "none"; });
  };

  attachAutoComplete(document.getElementById("qBox"));
  attachAutoComplete(document.getElementById("mN"));

  const rIn = document.getElementById("rIn");
  if (!rIn) return;
  rIn.onchange = async e => {
    const f = e.target.files?.[0]; if (!f) return;
    const st = document.getElementById("stMsg"); st.textContent = "⏳ Se scanează codul și produsele...";
    try {
      const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = ev => res(ev.target.result); fr.onerror = rej; fr.readAsDataURL(f); });
      if (!window.NativeApp?.scanReceipt) throw new Error("Scaner nativ indisponibil.");
      const txt = window.NativeApp.scanReceipt(b64);
      if (!txt || txt.startsWith("ERR:")) throw new Error(txt || "Nu s-a detectat text.");

      const lines = txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      let barcodeVal = "", qrTotal = null;
      if (lines[0]?.startsWith("BARCODE:")) {
        barcodeVal = lines.shift().replace("BARCODE:", "").trim();
        const seen = JSON.parse(localStorage.getItem("seen_barcodes") || "[]");
        if (barcodeVal && seen.includes(barcodeVal) && !confirm("Atenție: Acest bon (" + barcodeVal.slice(0, 18) + ") a mai fost scanat! Îl adaugi din nou?")) {
          st.textContent = ""; e.target.value = ""; return;
        }
        const qm = barcodeVal.match(/(?:tot|total|sum|val|lei|ron)[=:]\s*(\d+[.,]\d{2})/i) || barcodeVal.match(/\|(\d+[.,]\d{2})(?:\||$)/);
        if (qm) qrTotal = parseFloat(qm[1].replace(",", "."));
      }

      const stopRe = /^(?:total|subtotal|suma\s+de\s+plata|de\s+plata)\b/i;
      const ign = /tva|numerar|card|rest|reducere|discount|bon|fiscal|cif|cui|casa|ora|data|multumim|va mai|lei|ron|cod|art|plata|banca|pos|auth|tid|mid|b2100|c1100|(?:buc|kg|g|l|ml)\s*[xX*]/i;
      const found = [];
      let receiptTotal = qrTotal;

      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (stopRe.test(l)) {
          const tm = l.match(/(\d+[.,]\d{2})/);
          if (tm && !receiptTotal) receiptTotal = parseFloat(tm[1].replace(",", "."));
          break;
        }
        if (ign.test(l)) continue;
        const pm = l.match(/(\d+[.,]\d{2})(?:\s*[A-Z0-9%]{1,3})?$/);
        if (pm) {
          const pr = parseFloat(pm[1].replace(",", "."));
          if (isNaN(pr) || pr <= 0 || pr >= 5000) continue;
          let left = l.slice(0, pm.index).replace(/\d+[.,]?\d*\s*(?:buc|kg|g|l|ml)?\s*[xX*]\s*\d+[.,]\d{2}/gi, "").replace(/[^a-zA-ZăâîșțĂÂÎȘȚ0-9\s.-]/g, "").trim();
          if (left.length < 2 && i > 0 && !ign.test(lines[i - 1]) && !/\d+[.,]\d{2}$/.test(lines[i - 1])) {
            left = lines[i - 1].replace(/\d+[.,]?\d*\s*(?:buc|kg|g|l|ml)?\s*[xX*].*/gi, "").replace(/[^a-zA-ZăâîșțĂÂÎȘȚ0-9\s.-]/g, "").trim();
          }
          if (left.length >= 2 && /[a-zA-ZăâîșțĂÂÎȘȚ]{2,}/.test(left)) found.push({ nm: left, pr });
        }
      }

      st.textContent = barcodeVal ? "Cod bon: " + barcodeVal.slice(0, 24) : "";
      document.getElementById("sBox").innerHTML = "";
      if (found.length) found.forEach(x => addR(x.nm, x.pr.toFixed(2)));
      else if (receiptTotal) addR("Bon fiscal" + (barcodeVal ? " #" + barcodeVal.slice(-6) : ""), receiptTotal.toFixed(2));
      else addR("", "");

      window.updTot = function() {
        let t = 0;
        document.querySelectorAll(".sp").forEach(i => { const v = parseFloat(String(i.value).replace(",", ".")); if (!isNaN(v)) t += v; });
        const el = document.getElementById("sTot");
        if (el) el.textContent = (receiptTotal ? `Bon/QR: ${receiptTotal.toFixed(2)} LEI | ` : "") + `Detectat: ${t.toFixed(2)} LEI`;
      };
      updTot();

      const origSave = window.saveScan;
      window.saveScan = function() {
        if (barcodeVal) {
          const seen = JSON.parse(localStorage.getItem("seen_barcodes") || "[]");
          if (!seen.includes(barcodeVal)) { seen.push(barcodeVal); localStorage.setItem("seen_barcodes", JSON.stringify(seen)); }
        }
        if (typeof origSave === "function") origSave.apply(this, arguments);
      };

      document.getElementById("sMod").style.display = "block";
    } catch (err) { st.textContent = "Eroare: " + (err.message || err); }
    e.target.value = "";
  };
});

window.addEventListener("DOMContentLoaded", () => {
  let selDay = new Date().toISOString().slice(0, 10);
  let selMonth = new Date().toISOString().slice(0, 7);
  let selYear = new Date().toISOString().slice(0, 4);

  const sD = document.getElementById("sD");
  const sM = document.getElementById("sM");
  const sY = document.getElementById("sY");

  const makePicker = (box, type, getVal, onPick) => {
    if (!box) return;
    box.style.cursor = "pointer";
    const inp = document.createElement("input");
    inp.type = type;
    inp.style.cssText = "position:fixed;opacity:0;pointer-events:none;width:1px;height:1px";
    document.body.appendChild(inp);
    box.onclick = () => { inp.value = getVal(); if (inp.showPicker) inp.showPicker(); else inp.click(); };
    inp.onchange = () => { if (inp.value) { onPick(inp.value); if (typeof window.draw === "function") window.draw(); } };
  };

  makePicker(sD?.parentElement, "date", () => selDay, v => { selDay = v; });
  makePicker(sM?.parentElement, "month", () => selMonth, v => { selMonth = v; });
  if (sY?.parentElement) {
    sY.parentElement.style.cursor = "pointer";
    sY.parentElement.onclick = () => {
      const y = prompt("Introdu anul (ex: 2025, 2026):", selYear);
      if (y && /^\d{4}$/.test(y.trim())) { selYear = y.trim(); if (typeof window.draw === "function") window.draw(); }
    };
  }

  const origDraw = window.draw;
  window.draw = function() {
    if (typeof origDraw === "function") origDraw.apply(this, arguments);
    if (!Array.isArray(window.txs)) return;
    let dSum = 0, mSum = 0, ySum = 0;
    window.txs.forEach(t => {
      if (t.type !== "income") {
        if (t.date.startsWith(selDay)) dSum += t.amount;
        if (t.date.startsWith(selMonth)) mSum += t.amount;
        if (t.date.startsWith(selYear)) ySum += t.amount;
      }
    });
    if (sD) { const p = selDay.split("-"); sD.previousElementSibling.textContent = "Zi: " + p[2] + "." + p[1] + " ▾"; sD.textContent = dSum.toFixed(2) + " LEI"; }
    if (sM) { const p = selMonth.split("-"); sM.previousElementSibling.textContent = "Lună: " + p[1] + "." + p[0] + " ▾"; sM.textContent = mSum.toFixed(2) + " LEI"; }
    if (sY) { sY.previousElementSibling.textContent = "An: " + selYear + " ▾"; sY.textContent = ySum.toFixed(2) + " LEI"; }
  };
  if (typeof window.draw === "function") window.draw();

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
    const st = document.getElementById("stMsg"); st.textContent = "⏳ Se citește bonul...";
    try {
      const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = ev => res(ev.target.result); fr.onerror = rej; fr.readAsDataURL(f); });
      if (!window.NativeApp?.scanReceipt) throw new Error("Scaner nativ indisponibil.");
      const txt = window.NativeApp.scanReceipt(b64);
      if (!txt || txt.startsWith("ERR:")) throw new Error(txt || "Nu s-a detectat text.");

      const lines = txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const stopRe = /^(?:total|subtotal|suma\s+de\s+plata|de\s+plata)\b/i;
      const qtyLineRe = /^\d+[.,]\d+\s*(?:buc|kg|g|l|ml)?\s*[xX*]/i;
      const ign = /tva|numerar|card|rest|reducere|discount|bon|fiscal|cif|cui|casa|ora|data|multumim|va mai|lei|ron|cod|art|plata|banca|pos|auth|tid|mid/i;
      const found = [];
      let receiptTotal = null;

      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (stopRe.test(l)) {
          const tm = l.match(/(\d+[.,]\d{2})/);
          if (tm) receiptTotal = parseFloat(tm[1].replace(",", "."));
          break;
        }
        if (ign.test(l) || qtyLineRe.test(l)) continue;

        const pm = l.match(/(\d+[.,]\d{2})(?:\s*[A-Z0-9%]{1,3})?$/);
        if (pm) {
          const pr = parseFloat(pm[1].replace(",", "."));
          if (isNaN(pr) || pr <= 0 || pr >= 5000) continue;
          let left = l.slice(0, pm.index).replace(/\d+[.,]?\d*\s*(?:buc|kg|g|l|ml)?\s*[xX*]\s*\d+[.,]\d{2}/gi, "").replace(/[^a-zA-ZăâîșțĂÂÎȘȚ0-9\s.-]/g, "").trim();
          if (left.length < 2 && i > 0) {
            const prev = lines[i - 1];
            if (!ign.test(prev) && !qtyLineRe.test(prev) && !/\d+[.,]\d{2}(?:\s*[A-Z])?$/.test(prev)) {
              left = prev.replace(/[^a-zA-ZăâîșțĂÂÎȘȚ0-9\s.-]/g, "").trim();
            }
          }
          if (left.length >= 2 && /[a-zA-ZăâîșțĂÂÎȘȚ]{2,}/.test(left)) found.push({ nm: left, pr });
        }
      }

      st.textContent = "";
      document.getElementById("sBox").innerHTML = "";
      if (found.length) found.forEach(x => addR(x.nm, x.pr.toFixed(2)));
      else addR("", "");

      window.updTot = function() {
        let t = 0;
        document.querySelectorAll(".sp").forEach(i => { const v = parseFloat(String(i.value).replace(",", ".")); if (!isNaN(v)) t += v; });
        const el = document.getElementById("sTot");
        if (el) el.textContent = (receiptTotal ? `Bon: ${receiptTotal.toFixed(2)} LEI | ` : "") + `Detectat: ${t.toFixed(2)} LEI`;
      };
      updTot();
      document.getElementById("sMod").style.display = "block";
    } catch (err) { st.textContent = "Eroare: " + (err.message || err); }
    e.target.value = "";
  };
});

window.addEventListener("DOMContentLoaded", () => {
  let selDay = new Date().toISOString().slice(0, 10);
  let selMonth = new Date().toISOString().slice(0, 7);
  let selYear = new Date().toISOString().slice(0, 4);

  const sD = document.getElementById("sD"), sM = document.getElementById("sM"), sY = document.getElementById("sY");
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

      const rawLines = txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const stopRe = /\b(?:total|subtotal|suma\s+de\s+plata|de\s+plata)\b/i;
      const qtyLineRe = /^\d+[.,\s]*\d+\s*(?:[a-zA-Z]{1,6}\s*)?[xX*]/i;
      const headerRe = /(?:pre[țt]\s*)?(?:lei|ron)$/i;
      const catRe = /[a-zA-ZăâîșțĂÂÎȘȚ]{3,}\s*\/\s*[a-zA-ZăâîșțĂÂÎȘȚ]{3,}/;
      const ignRe = /economisi|tva|numerar|card\s*xtra|card|rest|reducere|discount|bon|fiscal|cif|cui|casa|ora|data|multumim|va mai|cod|art|plata|banca|pos|auth|tid|mid|dulciuri|nonfood|altele|carrefour|kaufland|lidl|mega\s*image|profi|penny|auchan|selgros|metro|cora|jumbo|romania|s\.?r\.?l|s\.?a\.?|str\.|nr\.|jud\.|mun\.|sect|bl\.|ap\.|tel|fax|www|http/i;

      let startY = 0, stopY = 999999, receiptTotal = null;
      const items = [];
      for (const rl of rawLines) {
        const m = rl.match(/^([LR]):(\d+):(.*)$/);
        if (!m) continue;
        const side = m[1], y = parseInt(m[2], 10), text = m[3].replace(/(\d)\s*[.,]\s*(\d)/g, "$1.$2").trim();
        items.push({ side, y, text });
        if (side === "R" && headerRe.test(text) && startY === 0) startY = y;
        if (stopRe.test(text) && y < stopY) {
          stopY = y;
          const tm = text.match(/(\d+\.\d{2})/);
          if (tm) receiptTotal = parseFloat(tm[1]);
        }
      }

      if (receiptTotal === null && stopY < 999999) {
        const totPrice = items.find(it => it.side === "R" && Math.abs(it.y - stopY) < 45 && /\d+\.\d{2}/.test(it.text));
        if (totPrice) receiptTotal = parseFloat(totPrice.text.match(/(\d+\.\d{2})/)[1]);
      }

      const saveYs = items.filter(it => /economisi/i.test(it.text)).map(it => it.y);
      const isSaveRow = y => saveYs.some(sy => Math.abs(sy - y) < 25);

      const leftNames = [];
      const rightPrices = [];
      const cleanFn = s => s
        .replace(/\d+[.,\s]*\d{2,3}\s*(?:kg|buc|g|l|ml)?\b\.?/gi, "")
        .replace(/\b\d+\s*\*\s*\d+\.\d{2}\b/g, "")
        .replace(/\b(?:buc|kg|g|l|ml)\b\.?/gi, "")
        .replace(/[^a-zA-ZăâîșțĂÂÎȘȚ0-9\s.%-]/g, "")
        .replace(/\s+\d+(?:\s+\d+)?$/, "")
        .replace(/\s+/g, " ")
        .trim();

      items.forEach(it => {
        if (it.y <= startY || it.y >= stopY - 22 || isSaveRow(it.y)) return;
        if (it.side === "L") {
          if (ignRe.test(it.text) || qtyLineRe.test(it.text) || catRe.test(it.text)) return;
          const endPm = it.text.match(/^(.+?)\s+(-?\d+\.\d{2})(?:\s*[A-Z0-9]{1,2})?$/);
          if (endPm) {
            const nm = cleanFn(endPm[1]), pr = parseFloat(endPm[2]);
            if (nm.length >= 2 && /[a-zA-ZăâîșțĂÂÎȘȚ]{2,}/.test(nm) && !isNaN(pr) && pr !== 0 && Math.abs(pr) < 5000) {
              leftNames.push({ y: it.y, nm, used: false });
              rightPrices.push({ y: it.y, pr });
              return;
            }
          }
          const soloPm = it.text.match(/^(-?\d+\.\d{2})(?:\s*[A-Z])?$/);
          if (soloPm) {
            const pr = parseFloat(soloPm[1]);
            if (!isNaN(pr) && pr !== 0 && Math.abs(pr) < 5000) { rightPrices.push({ y: it.y, pr }); return; }
          }
          const cleanName = cleanFn(it.text);
          if (cleanName.length >= 2 && /[a-zA-ZăâîșțĂÂÎȘȚ]{2,}/.test(cleanName)) {
            leftNames.push({ y: it.y, nm: cleanName, used: false });
          }
        } else if (it.side === "R") {
          const pm = it.text.match(/(-?\d+\.\d{2})(?:\s*[A-Z0-9]{1,2})?$/);
          if (pm) {
            const pr = parseFloat(pm[1]);
            if (!isNaN(pr) && pr !== 0 && Math.abs(pr) < 5000) rightPrices.push({ y: it.y, pr });
          }
        }
      });

      const found = [];
      for (const rp of rightPrices) {
        if (rp.pr < 0) {
          if (found.length > 0) found[found.length - 1].pr = Math.max(0.01, +(found[found.length - 1].pr + rp.pr).toFixed(2));
          continue;
        }
        let best = null, bestDiff = 9999;
        for (const ln of leftNames) {
          if (ln.used) continue;
          const diff = rp.y - ln.y;
          if (diff >= -30 && diff <= 85 && Math.abs(diff) < bestDiff) {
            best = ln;
            bestDiff = Math.abs(diff);
          }
        }
        if (best) {
          best.used = true;
          found.push({ nm: best.nm, pr: rp.pr });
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

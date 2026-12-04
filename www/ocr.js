window.addEventListener("DOMContentLoaded", () => {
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
      const ign = /total|tva|numerar|card|rest|subtotal|reducere|discount|bon|fiscal|cif|cui|casa|ora|data|multumim|va mai|lei|ron|cod|art|plata|banca|pos|auth|tid|mid/i;
      const found = [];
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i]; if (ign.test(l)) continue;
        const pm = l.match(/(\d+[.,]\d{2})(?:\s*[A-Z0-9%]{1,3})?$/);
        if (pm) {
          const pr = parseFloat(pm[1].replace(",", "."));
          if (isNaN(pr) || pr <= 0 || pr >= 5000) continue;
          let left = l.slice(0, pm.index).replace(/\d+[.,]?\d*\s*(?:buc|kg|g|l|ml)?\s*[xX*]\s*\d+[.,]\d{2}/gi, "").replace(/[^a-zA-ZăâîșțĂÂÎȘȚ0-9\s.-]/g, "").trim();
          if (left.length < 2 && i > 0 && !ign.test(lines[i - 1]) && !/\d+[.,]\d{2}$/.test(lines[i - 1])) {
            left = lines[i - 1].replace(/\d+[.,]?\d*\s*(?:buc|kg|g|l|ml)?\s*[xX*].*/gi, "").replace(/[^a-zA-ZăâîșțĂÂÎȘȚ0-9\s.-]/g, "").trim();
          }
          if (left.length >= 2 && !/^\d+$/.test(left)) found.push({ nm: left, pr });
        }
      }
      st.textContent = ""; document.getElementById("sBox").innerHTML = "";
      if (found.length) found.forEach(x => addR(x.nm, x.pr.toFixed(2))); else addR("", "");
      updTot(); document.getElementById("sMod").style.display = "block";
    } catch (err) { st.textContent = "Eroare: " + (err.message || err); }
    e.target.value = "";
  };
});

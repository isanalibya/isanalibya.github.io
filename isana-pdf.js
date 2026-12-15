/* ISANA – طلب شراء PDF مع الأسعار والإجمالي. يرسم على canvas ثم يلفّه في PDF بدون مكتبات خارجية. */
(function () {
  const W = 1240, H = 1754, M = 72;
  const C = { fg: '#2B1520', muted: '#7B6070', line: '#EBD3DB', brand: '#D6177F', deep: '#A30E60', blush: '#FBE3EA', head: '#FBE3EA' };
  const fmt = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const FONT = '"IBM Plex Sans Arabic","Readex Pro",Tahoma,Arial,sans-serif';

  function loadImg(src) {
    return new Promise(res => {
      if (!src) return res(null);
      const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => res(im); im.onerror = () => res(null); im.src = src;
    });
  }
  function wrap(ctx, text, maxW, maxLines) {
    const words = String(text || '').split(/\s+/), lines = []; let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width <= maxW) cur = t; else { if (cur) lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/.{0,2}$/, '…'); }
    return lines;
  }

  // order = {number, created_at, total, note, items:[{name_ar,size,img,qty,unit_price,line_total}]}, pharmacy={code,name,city,phone}
  async function buildOrderPdf(order, pharmacy, opt) {
    opt = opt || {}; const cur = opt.currency || 'د.ل', base = opt.imgBase || '';
    try { await Promise.all([document.fonts.load('600 28px "IBM Plex Sans Arabic"'), document.fonts.load('400 24px "IBM Plex Sans Arabic"'), document.fonts.load('600 28px "Readex Pro"')]); } catch (e) {}
    const imgs = await Promise.all(order.items.map(i => loadImg(i.img ? (/^https?:/.test(i.img) ? i.img : base + i.img) : null)));
    // أعمدة من اليمين إلى اليسار
    const right = W - M, colW = { n: 70, img: 120, qty: 110, price: 170, total: 190 };
    colW.name = (W - 2 * M) - colW.n - colW.img - colW.qty - colW.price - colW.total;
    const x = {}; let cx = right;
    for (const k of ['n', 'img', 'name', 'qty', 'price', 'total']) { x[k] = { r: cx, l: cx - colW[k], w: colW[k] }; cx -= colW[k]; }
    const ROW = 112, HEAD_H = 330, TH = 64, FOOT = 120, TOTAL_H = 190;
    const perFirst = Math.floor((H - HEAD_H - TH - FOOT) / ROW);
    const perNext = Math.floor((H - M - TH - FOOT - 40) / ROW);
    const pages = []; let idx = 0, first = true;
    while (idx < order.items.length || first) {
      const cap = first ? perFirst : perNext;
      pages.push(order.items.slice(idx, idx + cap).map((it, k) => ({ it, i: idx + k })));
      idx += cap; first = false;
    }
    // هل يتّسع صندوق الإجمالي في الصفحة الأخيرة؟
    const lastCap = pages.length === 1 ? perFirst : perNext;
    if (pages[pages.length - 1].length * ROW + TOTAL_H > lastCap * ROW + ROW) pages.push([]);

    const canvases = [];
    pages.forEach((rows, pi) => {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d'); g.direction = 'rtl'; g.textBaseline = 'middle';
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      let y = M;
      if (pi === 0) {
        g.textAlign = 'left'; g.direction = 'ltr'; g.fillStyle = C.fg; g.font = `600 64px "Readex Pro",${FONT}`; g.fillText('ISANA', M, y + 30);
        g.font = `400 20px ${FONT}`; g.fillStyle = C.muted; g.fillText('LIBYA · SKINCARE', M + 4, y + 76);
        g.direction = 'rtl'; g.textAlign = 'right'; g.fillStyle = C.deep; g.font = `600 44px "Readex Pro",${FONT}`; g.fillText('طلب شراء', right, y + 30);
        const d = new Date(order.created_at || Date.now());
        const ds = d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        g.font = `400 24px ${FONT}`; g.fillStyle = C.muted; g.fillText('رقم الطلب: #' + order.number + '   ·   ' + ds, right, y + 78);
        y += 122;
        g.strokeStyle = C.brand; g.lineWidth = 3; g.beginPath(); g.moveTo(M, y); g.lineTo(right, y); g.stroke(); y += 24;
        g.fillStyle = C.blush; rr(g, M, y, W - 2 * M, 112, 18); g.fill();
        g.fillStyle = C.fg; g.font = `600 30px ${FONT}`; g.fillText(pharmacy.name || '', right - 24, y + 36);
        g.font = `400 23px ${FONT}`; g.fillStyle = C.muted;
        g.fillText([pharmacy.code ? 'الرمز: ' + pharmacy.code : '', pharmacy.city || '', pharmacy.phone || ''].filter(Boolean).join('   ·   '), right - 24, y + 80);
        y += 112 + 28;
        if (order.note) { g.fillStyle = C.muted; g.font = `400 22px ${FONT}`; const nl = wrap(g, 'ملاحظة: ' + order.note, W - 2 * M, 1); g.fillText(nl[0], right, y + 4); y += 34; }
        y = Math.max(y, HEAD_H);
      } else { y = M; }
      // رأس الجدول
      g.fillStyle = C.head; g.fillRect(M, y, W - 2 * M, TH);
      g.fillStyle = C.deep; g.font = `600 22px ${FONT}`; g.textAlign = 'center';
      const heads = { n: '#', img: 'الصورة', name: 'الصنف', qty: 'الكمية', price: 'السعر (' + cur + ')', total: 'الإجمالي (' + cur + ')' };
      for (const k in heads) { if (k === 'name') { g.textAlign = 'right'; g.fillText(heads[k], x[k].r - 14, y + TH / 2); g.textAlign = 'center'; } else g.fillText(heads[k], (x[k].l + x[k].r) / 2, y + TH / 2); }
      y += TH;
      rows.forEach(({ it, i }, r) => {
        const ry = y + r * ROW;
        if (r % 2) { g.fillStyle = '#FFF9FA'; g.fillRect(M, ry, W - 2 * M, ROW); }
        g.strokeStyle = C.line; g.lineWidth = 1.5; g.beginPath(); g.moveTo(M, ry + ROW); g.lineTo(right, ry + ROW); g.stroke();
        g.textAlign = 'center'; g.fillStyle = C.muted; g.font = `400 24px ${FONT}`; g.fillText(String(i + 1), (x.n.l + x.n.r) / 2, ry + ROW / 2);
        const im = imgs[i];
        if (im) { const s = Math.min(92 / im.width, 92 / im.height); const w = im.width * s, h = im.height * s; g.drawImage(im, (x.img.l + x.img.r) / 2 - w / 2, ry + ROW / 2 - h / 2, w, h); }
        g.textAlign = 'right'; g.fillStyle = C.fg; g.font = `600 26px ${FONT}`;
        const nl = wrap(g, it.name_ar, x.name.w - 28, 2), ty = ry + ROW / 2 - (nl.length - 1) * 17 - (it.size ? 12 : 0);
        nl.forEach((t, k) => g.fillText(t, x.name.r - 14, ty + k * 34));
        if (it.size) { g.font = `400 21px ${FONT}`; g.fillStyle = C.deep; g.fillText(it.size, x.name.r - 14, ty + nl.length * 34 - 4); }
        g.textAlign = 'center'; g.direction = 'ltr'; g.fillStyle = C.fg; g.font = `600 28px "Readex Pro",${FONT}`;
        g.fillText(String(it.qty), (x.qty.l + x.qty.r) / 2, ry + ROW / 2);
        g.font = `400 25px "Readex Pro",${FONT}`; g.fillText(fmt(it.unit_price), (x.price.l + x.price.r) / 2, ry + ROW / 2);
        g.font = `600 26px "Readex Pro",${FONT}`; g.fillText(fmt(it.line_total != null ? it.line_total : it.qty * it.unit_price), (x.total.l + x.total.r) / 2, ry + ROW / 2);
        g.direction = 'rtl';
      });
      y += rows.length * ROW;
      if (pi === pages.length - 1) {
        y += 36;
        const bw = 560, bx = right - bw;
        g.fillStyle = C.brand; rr(g, M, y, W - 2 * M, 96, 22); g.fill();
        g.fillStyle = '#fff'; g.textAlign = 'right'; g.font = `600 32px ${FONT}`; g.fillText('إجمالي الطلب', right - 32, y + 48);
        g.textAlign = 'left'; g.direction = 'ltr'; g.font = `600 42px "Readex Pro",${FONT}`; g.fillText(fmt(order.total) + ' ' + cur, M + 32, y + 48); g.direction = 'rtl';
        y += 96 + 24;
        g.fillStyle = C.muted; g.textAlign = 'right'; g.font = `400 21px ${FONT}`;
        const nitems = order.items.length, nq = order.items.reduce((a, b) => a + b.qty, 0);
        g.fillText(nitems + ' صنف  ·  ' + nq + ' قطعة  ·  الأسعار بتاريخ الطلب ولا تتأثر بأي تعديل لاحق', right, y);
      }
      g.fillStyle = C.muted; g.font = `400 20px ${FONT}`; g.textAlign = 'center'; g.fillText('ISANA Libya · بنغازي', W / 2, H - 44);
      g.textAlign = 'left'; g.direction = 'ltr'; g.fillText((pi + 1) + ' / ' + pages.length, M, H - 44);
      canvases.push(cv);
    });
    return canvasesToPdf(canvases);
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  function canvasesToPdf(canvases) {
    const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
    const push = b => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); len += u.length; };
    const obj = (n, body) => { offs[n] = len; push(n + ' 0 obj\n'); body.forEach(push); push('\nendobj\n'); };
    const jpgs = canvases.map(c => { const d = c.toDataURL('image/jpeg', 0.86).split(',')[1]; const bin = atob(d), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; });
    const N = canvases.length, PW = 595.28, PH = 841.89;
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
    obj(2, ['<< /Type /Pages /Count ' + N + ' /Kids [' + canvases.map((_, i) => (3 + i * 3) + ' 0 R').join(' ') + '] >>']);
    canvases.forEach((c, i) => {
      const p = 3 + i * 3, cn = p + 1, im = p + 2, content = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
      obj(p, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${cn} 0 R >>`]);
      obj(cn, [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`]);
      obj(im, [`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpgs[i].length} >>\nstream\n`, jpgs[i], '\nendstream']);
    });
    const total = 3 + N * 3, xref = len;
    push('xref\n0 ' + total + '\n0000000000 65535 f \n');
    for (let i = 1; i < total; i++) push(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
    push('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    return new Blob(parts, { type: 'application/pdf' });
  }
  function blobToBase64(b) { return new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(',')[1]); f.onerror = rej; f.readAsDataURL(b); }); }
  window.IsanaPdf = { buildOrderPdf, blobToBase64, fmt };
})();

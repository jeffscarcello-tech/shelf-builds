/* Barcode scanning: the phone's own reader when it has one, else the bundled one (saved on the phone after the first use). */
const Scan = (() => {
  let stream = null, on = 0, lib = null;
  function stop() { on++; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }
  const reader = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/zxing-reader.js?v=__BUILD__'; s.onload = () => { ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => (f.endsWith('.wasm') ? '/zxing_reader.wasm?v=__BUILD__' : f) } }); ok(ZXingWASM); }; s.onerror = () => { lib = null; no(new Error('The barcode reader could not load. Check your signal, or type the number instead.')); }; document.head.append(s); }));
  async function finder() {
    try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('ean_13')) { const d = new BarcodeDetector({ formats: ['ean_13'] }); return async c => (await d.detect(c)).map(x => x.rawValue); } } catch (e) {}
    const z = await reader(); return async c => (await z.readBarcodes(c.getContext('2d').getImageData(0, 0, c.width, c.height), { formats: ['EAN13'], tryHarder: true, maxNumberOfSymbols: 4 })).map(x => x.text);
  }
  async function start(v, say, found) {
    stop(); const me = on;
    try {
      if (!navigator.mediaDevices) throw new Error('This browser does not offer the camera here. Type the number instead.');
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (me !== on) { s.getTracks().forEach(t => t.stop()); return; } stream = s; v.srcObject = s; await v.play().catch(() => {});
      const read = await finder(); if (me !== on) return; say('Hold the barcode steady in the picture.'); const c = document.createElement('canvas'), t0 = Date.now(); let last = '';
      while (me === on) {
        if (v.videoWidth) {
          const k = Math.min(1, 1280 / v.videoWidth); c.width = v.videoWidth * k; c.height = v.videoHeight * k; c.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, c.width, c.height);
          const hits = await read(c); if (me !== on) return; const code = hits.find(x => /^97[89]\d{10}$/.test(x));
          if (code && code === last) { stop(); if (navigator.vibrate) navigator.vibrate(60); found(code); return; }   // the same number twice in a row, so a blurry misread is not used
          last = code || ''; if (!code && hits.length) say('That is not a book barcode. Look for one that starts with 978.'); else if (!code && Date.now() - t0 > 12000) say('Still looking. Try more light, or hold it a bit further away. You can also type the number.');
        }
        await new Promise(r => setTimeout(r, 160));
      }
    } catch (e) { if (me === on) { stop(); say(e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it for this site in your phone settings, or type the number instead.' : e.name === 'NotFoundError' ? 'No camera was found. Type the number instead.' : e.message); } }
  }
  return { start, stop, get live() { return !!stream; } };
})();

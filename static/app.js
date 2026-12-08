(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const form = $('#meme-form');
  const fileInput = $('#image');
  const camBox = $('#cam-box');
  const video = $('#video');
  const canvas = $('#canvas');
  const camMsg = $('#cam-msg');
  const editor = $('#editor');
  const frame = $('#frame');
  const preview = $('#preview');
  const errorBox = $('#error');
  const modal = $('#modal');
  const resultImg = $('#result-img');
  const download = $('#download');
  const fileName = $('#file-name');
  const submitBtn = $('#submit');
  const themeSwitch = $('#theme-switch');

  const TEXT_ON_BAR = '#000000';
  const TEXT_ON_IMAGE = '#ffffff';
  const MAX_OUT_WIDTH = 1200; // strežnik pomanjša širše slike na to širino
  const MAX_FRAME_WIDTH = 560; // največja širina predogleda (samo vizualno)
  const MIN_FRAME_WIDTH = 110;
  const BOTTOM_RESERVE = 64;   // prostor pod predogledom (odmik strani, orodja ob črti)
  const MENU_W = 230;          // širina menija oblike (levo)
  const GRID_GAP = 28;
  const PICKER_GAP = 12;       // najmanjši razmik med orodjema zgoraj in spodaj
  const NARROW = () => window.innerWidth <= 880;

  // ---------- stanje za zgornji in spodnji tekst ----------
  const slots = {};
  for (const pos of ['top', 'bottom']) {
    const slot = $('#slot-' + pos);
    slots[pos] = {
      slot,
      txt: $('#txt-' + pos),
      hidden: $('#' + pos + '_text'),
      barColor: form.elements[pos + '_bar_color'],
      textColor: form.elements[pos + '_text_color'],
      sizeField: form.elements[pos + '_font_size'],
      boldField: form.elements[pos + '_bold'],
      italicField: form.elements[pos + '_italic'],
      underlineField: form.elements[pos + '_underline'],
      num: $('.size-num', slot),
      range: $('.size-range', slot),
      autoBtn: $('.auto-btn', slot),
      styleBtns: {
        bold: $('[data-style=bold]', slot),
        italic: $('[data-style=italic]', slot),
        underline: $('[data-style=underline]', slot),
      },
      state: { size: null, bold: true, italic: false, underline: false }, // size null = samodejno
      autoPx: 0,
      dirty: false, // ali je uporabnik ročno izbral barvo teksta
    };
  }

  // ---------- pomožne funkcije ----------
  function luminance(hex) {
    const n = parseInt(hex.slice(1), 16);
    return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  }

  function outlineShadow(color) {
    const d = '0.06em', n = '-0.06em';
    return [[d, 0], [n, 0], [0, d], [0, n], [d, d], [n, n], [d, n], [n, d]]
      .map(([x, y]) => `${x} ${y} 0 ${color}`).join(',');
  }

  const currentFormat = () => form.querySelector('input[name=format]:checked').value;
  const isOverlay = () => currentFormat() === 'none';
  const outWidth = () => Math.min(preview.naturalWidth || frame.clientWidth || 1, MAX_OUT_WIDTH);

  function showError(msg) { errorBox.textContent = msg; errorBox.hidden = false; }
  function hideError() { errorBox.hidden = true; }

  // ---------- svetli / temni način ----------
  function syncSwitch() {
    themeSwitch.setAttribute('aria-checked',
      String(document.documentElement.getAttribute('data-theme') === 'dark'));
  }
  themeSwitch.addEventListener('click', () => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    window.__setTheme(dark ? 'light' : 'dark');
    syncSwitch();
  });
  syncSwitch();

  // ---------- stil in velikost teksta ----------
  function styleSlot(pos) {
    const s = slots[pos];
    const textColor = s.textColor.value;
    s.slot.style.setProperty('--bar', s.barColor.value);
    s.txt.style.color = textColor;
    s.txt.style.fontWeight = s.state.bold ? '700' : '400';
    s.txt.style.fontStyle = s.state.italic ? 'italic' : 'normal';
    s.txt.style.textDecoration = s.state.underline ? 'underline' : 'none';
    if (isOverlay()) {
      s.txt.style.textShadow = outlineShadow(luminance(textColor) > 110 ? '#000' : '#fff');
      s.txt.style.setProperty('--dash', 'rgba(255,255,255,.95)');
    } else {
      s.txt.style.textShadow = 'none';
      s.txt.style.setProperty('--dash',
        luminance(s.barColor.value) > 140 ? 'rgba(0,0,0,.45)' : 'rgba(255,255,255,.65)');
    }
  }

  function updateSizeUI(pos) {
    const s = slots[pos];
    const manual = s.state.size !== null;
    const value = manual ? s.state.size : s.autoPx;
    if (value) {
      if (document.activeElement !== s.num) s.num.value = value;
      s.range.value = value;
    }
    s.autoBtn.setAttribute('aria-pressed', String(!manual));
  }

  function fit(pos) {
    const s = slots[pos];
    if (s.slot.hidden) return;
    const w = frame.clientWidth;
    if (!w) return;
    const scale = w / outWidth(); // koliko CSS pikslov je 1 piksel končne slike

    if (s.state.size !== null) {
      s.txt.style.fontSize = (s.state.size * scale) + 'px';
    } else {
      const empty = !s.txt.textContent.trim();
      let size = w / (empty ? 18 : 11);
      s.txt.style.fontSize = size + 'px';
      const maxH = s.slot.clientHeight * 0.82;
      let guard = 60;
      while (size > 10 && guard-- > 0 &&
             (s.txt.offsetHeight > maxH || s.txt.scrollWidth > s.txt.clientWidth + 1)) {
        size -= 2;
        s.txt.style.fontSize = size + 'px';
      }
      s.autoPx = Math.round(size / scale);
    }
    updateSizeUI(pos);
  }

  function fitAll() { fit('top'); fit('bottom'); }

  // Predogled vizualno zmanjšamo, da stran ni treba drseti. Dejanska slika ostane nespremenjena.
  function resizeStage() {
    if (editor.hidden || !preview.naturalWidth) return;
    if (NARROW()) { frame.style.width = ''; return; }
    const f = currentFormat();
    const bars = f === 'both' ? 2 : (f === 'top' || f === 'bottom') ? 1 : 0;
    const ratio = preview.naturalHeight / preview.naturalWidth + 0.2 * bars; // višina / širina
    // predogled je na sredini, na vsaki strani pa mora biti prostor za meni oz. orodja
    const stageW = Math.max(MIN_FRAME_WIDTH, editor.clientWidth - 2 * (MENU_W + GRID_GAP));
    const docTop = frame.getBoundingClientRect().top + window.scrollY;
    const availH = window.innerHeight - docTop - BOTTOM_RESERVE;
    let w = Math.min(MAX_FRAME_WIDTH, stageW, availH / ratio);
    w = Math.max(w, Math.min(MIN_FRAME_WIDTH, stageW));
    frame.style.width = Math.floor(w) + 'px';
  }

  // Orodja ob črti: poravnana s črto, a se pri majhnih slikah ne prekrivata.
  function layoutPickers() {
    const info = [];
    for (const pos of ['top', 'bottom']) {
      const s = slots[pos];
      const panel = s.slot.querySelector('.pickers');
      if (NARROW() || s.slot.hidden) { panel.style.top = ''; panel.style.transform = ''; continue; }
      const h = panel.offsetHeight;
      info.push({ s, panel, h, y: s.slot.offsetTop + s.slot.offsetHeight / 2 - h / 2 });
    }
    if (info.length === 2) {
      const [a, b] = info;
      const overlap = a.y + a.h + PICKER_GAP - b.y;
      if (overlap > 0) { a.y -= overlap / 2; b.y += overlap / 2; }
    }
    for (const i of info) {
      i.panel.style.top = (i.y - i.s.slot.offsetTop) + 'px';
      i.panel.style.transform = 'none';
    }
  }

  function relayout() { fitAll(); layoutPickers(); }

  // ---------- oblika mema ----------
  function applyFormat() {
    const f = currentFormat();
    const overlay = f === 'none';
    frame.classList.toggle('overlay', overlay);
    frame.classList.toggle('has-top', f === 'top' || f === 'both');
    frame.classList.toggle('has-bottom', f === 'bottom' || f === 'both');
    slots.top.slot.hidden = !(overlay || f === 'top' || f === 'both');
    slots.bottom.slot.hidden = !(overlay || f === 'bottom' || f === 'both');
    for (const pos of ['top', 'bottom']) {
      const s = slots[pos];
      if (!s.dirty) s.textColor.value = overlay ? TEXT_ON_IMAGE : TEXT_ON_BAR;
      styleSlot(pos);
    }
    document.querySelectorAll('.fmt').forEach((el) =>
      el.classList.toggle('active', el.querySelector('input').checked));
    resizeStage();
    requestAnimationFrame(relayout);
  }

  form.querySelectorAll('input[name=format]').forEach((r) =>
    r.addEventListener('change', applyFormat));

  // ---------- pojavni meniji (slog, velikost) ----------
  function closePopovers() {
    document.querySelectorAll('.popover').forEach((p) => { p.hidden = true; });
    document.querySelectorAll('.tool-btn').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    document.querySelectorAll('.pickers.open').forEach((p) => p.classList.remove('open'));
  }

  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const pop = btn.parentElement.querySelector('.popover');
      const willOpen = pop.hidden;
      closePopovers();
      if (willOpen) {
        pop.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        btn.closest('.pickers').classList.add('open');
      }
    });
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.popover')) closePopovers(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePopovers(); });

  // ---------- dogodki za posamezen tekst ----------
  for (const pos of ['top', 'bottom']) {
    const s = slots[pos];

    s.barColor.addEventListener('input', () => styleSlot(pos));
    s.textColor.addEventListener('input', () => { s.dirty = true; styleSlot(pos); });

    s.txt.addEventListener('input', () => {
      if (!s.txt.textContent.trim()) s.txt.innerHTML = '';
      s.hidden.value = s.txt.innerText.replace(/\s+/g, ' ').trim();
      fit(pos);
    });
    s.txt.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
    s.txt.addEventListener('paste', (e) => {
      e.preventDefault();
      const text = (e.clipboardData || window.clipboardData).getData('text').replace(/\s+/g, ' ');
      document.execCommand('insertText', false, text);
    });

    // krepko / ležeče / podčrtano
    for (const [key, btn] of Object.entries(s.styleBtns)) {
      btn.addEventListener('click', () => {
        s.state[key] = !s.state[key];
        btn.setAttribute('aria-pressed', String(s.state[key]));
        styleSlot(pos);
        fit(pos);
      });
    }

    // velikost pisave: številka, drsnik, samodejno
    s.num.addEventListener('input', () => {
      const v = parseInt(s.num.value, 10);
      if (!Number.isFinite(v) || v < 8) return;
      s.state.size = Math.min(v, parseInt(s.num.max, 10) || 600);
      fit(pos);
    });
    s.range.addEventListener('input', () => {
      s.state.size = parseInt(s.range.value, 10);
      s.num.value = s.range.value;
      fit(pos);
    });
    s.autoBtn.addEventListener('click', () => { s.state.size = null; fit(pos); });
  }

  // ---------- ponastavitev besedila, barv in sloga na začetne vrednosti ----------
  function resetAll() {
    closePopovers();
    for (const pos of ['top', 'bottom']) {
      const s = slots[pos];
      s.txt.innerHTML = '';
      s.hidden.value = '';
      s.barColor.value = '#ffffff';
      s.dirty = false; // barvo teksta nastavi applyFormat glede na obliko
      s.state = { size: null, bold: true, italic: false, underline: false };
      s.styleBtns.bold.setAttribute('aria-pressed', 'true');
      s.styleBtns.italic.setAttribute('aria-pressed', 'false');
      s.styleBtns.underline.setAttribute('aria-pressed', 'false');
    }
    applyFormat();
  }
  $('#reset-btn').addEventListener('click', resetAll);

  new ResizeObserver(relayout).observe(frame);
  window.addEventListener('resize', () => { resizeStage(); relayout(); });

  // ---------- izbira slike ----------
  function showFile(file) {
    preview.onload = () => {
      const max = Math.max(60, Math.round(outWidth() / 3));
      for (const pos of ['top', 'bottom']) {
        slots[pos].range.max = max;
        slots[pos].num.max = max;
      }
      editor.hidden = false;
      applyFormat();
    };
    preview.src = URL.createObjectURL(file);
  }

  $('#btn-file').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const f = fileInput.files[0];
    if (f) showFile(f);
  });

  // ---------- kamera ----------
  let stream = null;

  function stopCamera() {
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    video.srcObject = null;
    camBox.hidden = true;
  }

  $('#btn-cam').addEventListener('click', async () => {
    camMsg.hidden = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      video.srcObject = stream;
      camBox.hidden = false;
    } catch (err) {
      camMsg.textContent = 'Kamere ni mogoče odpreti: ' + err.message;
      camMsg.hidden = false;
    }
  });

  $('#cam-close').addEventListener('click', stopCamera);

  $('#cam-snap').addEventListener('click', () => {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      const file = new File([blob], 'kamera.jpg', { type: 'image/jpeg' });
      const dt = new DataTransfer();
      dt.items.add(file);
      fileInput.files = dt.files;
      showFile(file);
      stopCamera();
    }, 'image/jpeg', 0.92);
  });

  // ---------- popup z rezultatom ----------
  function updateDownloadName() {
    const base = fileName.value.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim().replace(/\.png$/i, '');
    download.download = (base || 'meme') + '.png';
  }
  fileName.addEventListener('input', updateDownloadName);
  fileName.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); download.click(); } });

  function openModal() {
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    updateDownloadName();
    fileName.focus();
    fileName.select();
  }
  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = '';
  }
  $('#modal-close').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  // ---------- pošiljanje na strežnik ----------
  function syncHiddenFields() {
    for (const pos of ['top', 'bottom']) {
      const s = slots[pos];
      s.hidden.value = s.txt.innerText.replace(/\s+/g, ' ').trim();
      s.sizeField.value = s.state.size === null ? '' : String(s.state.size);
      s.boldField.value = s.state.bold ? '1' : '0';
      s.italicField.value = s.state.italic ? '1' : '0';
      s.underlineField.value = s.state.underline ? '1' : '0';
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideError();
    if (!fileInput.files[0]) {
      showError('Izberite sliko ali jo posnemite s kamero.');
      return;
    }
    syncHiddenFields();

    submitBtn.disabled = true;
    submitBtn.textContent = 'Ustvarjam…';
    try {
      const res = await fetch('/generate', { method: 'POST', body: new FormData(form) });
      if (!res.ok) {
        let msg = 'Napaka pri ustvarjanju mema.';
        try { msg = (await res.json()).error || msg; } catch (_) { /* ni JSON */ }
        showError(msg);
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      resultImg.src = url;
      download.href = url;
      openModal();
    } catch (_) {
      showError('Strežnik ni dosegljiv.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Ustvari meme';
    }
  });

  applyFormat();
})();

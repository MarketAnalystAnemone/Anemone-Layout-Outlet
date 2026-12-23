// Pembuka situs berkunci (disalin ke site/kunci.js oleh build_site.py).
// Isi cabang disimpan terenkripsi (AES-GCM). Kunci ada di link: ...#k=KUNCI (bagian setelah # tidak dikirim ke server).
// Halaman cabang: <body data-mode="outlet">, halaman tim: <body data-mode="team">.
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
  const K = new URLSearchParams(location.hash.slice(1)).get('k');
  const imp = (k) => crypto.subtle.importKey('raw', b64(k), 'AES-GCM', false, ['decrypt']);
  async function dec(url, key) {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error('unduh ' + r.status);
    const b = new Uint8Array(await r.arrayBuffer());
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12));
  }
  const txt = (buf) => new TextDecoder().decode(buf);
  const blob = (buf, type) => URL.createObjectURL(new Blob([buf], { type }));
  const lock = (t, s) => { $('#main').innerHTML = `<div class="lock"><b>${t}</b><span>${s}</span></div>`; };

  async function outlet() {
    const key = await imp(K), d = JSON.parse(txt(await dec('d.bin', key)));
    document.title = 'Anemone ' + d.name;
    $('#head').innerHTML = `<b>Anemone ${esc(d.name)}</b><small>${esc(d.address)}</small>`;
    const tabs = [['t3d', 'Tampilan 3D']].concat(d.layout.length ? [['t2d', 'Layout 2D']] : [], d.guide ? [['tpd', 'Buku Panduan']] : []);
    let h = '<nav>' + tabs.map(([i, t]) => `<button data-t="${i}">${t}</button>`).join('') + '</nav>';
    h += '<section class="tab" id="t3d"><iframe title="3D" allowfullscreen></iframe></section>';
    if (d.layout.length) h += '<section class="tab" id="t2d"><div class="pages"><a class="dl" href="#" id="dl2d">Unduh PDF layout</a>'
      + d.layout.map((f, i) => `<img data-e="${f}" alt="halaman ${i + 1}">`).join('') + '</div></section>';
    if (d.guide) h += `<section class="tab" id="tpd"><div class="pages"><a class="dl" href="../panduan/${d.guide.pdf}" download>Unduh PDF</a>`
      + d.guide.pages.map((f, i) => `<img loading="lazy" src="../panduan/${f}" alt="halaman ${i + 1}">`).join('') + '</div></section>';
    $('#main').innerHTML = h;
    const done = {};
    async function show(id) {
      document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.t === id));
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.id === id));
      if (done[id]) return; done[id] = 1;
      if (id === 't3d') $('#t3d iframe').srcdoc = txt(await dec('3d.bin', key)); // ../engine.js terbaca dari alamat halaman ini
      if (id === 't2d') for (const im of document.querySelectorAll('img[data-e]')) dec(im.dataset.e, key).then((b) => (im.src = blob(b, 'image/jpeg')));
    }
    document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => show(b.dataset.t)));
    const dl = $('#dl2d');
    if (dl) dl.onclick = async (e) => {
      e.preventDefault(); dl.textContent = 'Menyiapkan PDF...';
      const a = document.createElement('a'); a.href = blob(await dec('pdf.bin', key), 'application/pdf');
      a.download = 'Layout ' + d.name.replace(/[\\/:*?"<>|]/g, '') + '.pdf'; document.body.append(a); a.click(); a.remove();
      dl.textContent = 'Unduh PDF layout';
    };
    show('t3d');
  }

  async function team() {
    const list = JSON.parse(txt(await dec('t.bin', await imp(K))));
    $('#head').innerHTML = '<b>Layout Outlet Anemone</b><small>Khusus tim · jangan bagikan link halaman ini</small>';
    const cards = list.outlets.map((o, i) => `<a class="card" href="${o.id}/#k=${o.key}">${o.cover ? `<img id="cv${i}" alt="">` : ''}`
      + `<div><b>${esc(o.name)}</b><span>${esc(o.address)}<br>${esc(o.note)}</span></div></a>`).join('');
    let h = `<h2>Outlet (${list.outlets.length})</h2><div class="find"><input id="q" type="search" placeholder="Cari cabang, kota, atau alamat..."></div>`
      + `<div class="grid" id="outlets">${cards}</div>`
      + '<p class="tip">Kirim ke cabang: buka kartunya, lalu salin link dari address bar (link lengkap dengan #k=...). Tiap cabang hanya bisa membuka layoutnya sendiri.</p>';
    if (list.guide) h += '<h2>Standar</h2><div class="grid"><a class="card" href="panduan/"><img src="panduan/p01.jpg" alt="">'
      + '<div><b>Buku Panduan Outlet 2026</b><span>Standarisasi gedung &amp; kelas Anemone</span></div></a></div>';
    $('#main').innerHTML = h;
    $('#q').oninput = (e) => { for (const c of document.querySelectorAll('#outlets .card')) c.hidden = !c.textContent.toLowerCase().includes(e.target.value.toLowerCase()); };
    list.outlets.forEach(async (o, i) => { if (o.cover) $('#cv' + i).src = blob(await dec(o.id + '/c.bin', await imp(o.key)), 'image/jpeg'); });
  }

  const mode = document.body.dataset.mode;
  if (!K) return lock(mode === 'team' ? 'Halaman ini khusus tim Anemone.' : 'Link belum lengkap.',
    mode === 'team' ? 'Layout tiap cabang dibuka lewat link khusus yang dikirim tim Anemone.' : 'Minta link lengkap untuk cabang Anda dari tim Anemone.');
  if (!window.crypto?.subtle) return lock('Browser tidak mendukung.', 'Buka link ini di Chrome, Safari, atau browser terbaru.');
  (mode === 'team' ? team() : outlet()).catch(() => lock('Link tidak valid.', 'Pastikan link disalin lengkap, atau minta link baru dari tim Anemone.'));
})();

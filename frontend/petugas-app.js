const token = localStorage.getItem('token');
const role = localStorage.getItem('role');
let cacheNasabah = [], cacheSampah = [];

async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
        ...options,
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, ...(options.headers || {}) }
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('token'); localStorage.removeItem('role');
        window.location.href = 'login.html'; throw new Error('Unauthorized');
    }
    if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan server.');
    return data;
}

function formatRupiah(angka) { return 'Rp ' + (Number(angka) || 0).toLocaleString('id-ID'); }

function showPage(pageId, title, element) {
    document.querySelectorAll('.page-content').forEach(p => p.classList.add('hidden-page'));
    document.getElementById(pageId).classList.remove('hidden-page');
    document.getElementById('header-title').innerText = title;
    document.querySelectorAll('.menu-link').forEach(l => {
        l.classList.remove('bg-blue-600', 'text-white');
        l.classList.add('text-slate-600', 'hover:bg-blue-50', 'hover:text-blue-600');
    });
    if (element) {
        element.classList.remove('text-slate-600', 'hover:bg-blue-50', 'hover:text-blue-600');
        element.classList.add('bg-blue-600', 'text-white');
    }
    if (pageId === 'page-dashboard') renderDashboard();
    if (pageId === 'page-nasabah') renderNasabah();
    if (pageId === 'page-setoran') renderSetoran();
    if (pageId === 'page-sampah') renderSampah();
    if (pageId === 'page-riwayat') renderRiwayat();
    if (pageId === 'page-pengajuan') renderPengajuan();
    if (pageId === 'page-laporan') renderLaporan();
    if (pageId === 'page-notifikasi') { populateNotifNasabah(); renderPemberitahuan(); }
}

function handleLogout() {
    if (!confirm('Yakin ingin logout?')) return;
    localStorage.removeItem('token'); localStorage.removeItem('role'); localStorage.removeItem('loggedInNasabah');
    window.location.href = 'login.html';
}
function openModal(id) { document.getElementById(id).classList.remove('hidden'); document.getElementById(id).classList.add('flex'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); document.getElementById(id).classList.remove('flex'); }

async function renderDashboard() {
    const [dbNasabah, dbSetoran, dbPengajuan, dbLaporan] = await Promise.all([
        apiFetch('/api/nasabah'), apiFetch('/api/setoran'), apiFetch('/api/pengajuan'), apiFetch('/api/laporan')
    ]);
    cacheNasabah = dbNasabah;
    document.getElementById('stat-nasabah').innerText = dbNasabah.length;
    document.getElementById('stat-sampah').innerText = dbSetoran.reduce((s, x) => s + (Number(x.totalBerat) || 0), 0).toFixed(2);
    document.getElementById('stat-transaksi').innerText = dbSetoran.length;
    document.getElementById('stat-saldo').innerText = formatRupiah(dbNasabah.reduce((s, n) => s + (Number(n.saldo) || 0), 0));

    const pP = dbPengajuan.filter(p => p.status === 'Menunggu').length;
    const pL = dbLaporan.filter(l => l.status === 'Menunggu').length;
    const bP = document.getElementById('badge-pengajuan'), bL = document.getElementById('badge-laporan');
    if (pP > 0) { bP.innerText = pP; bP.classList.remove('hidden'); } else bP.classList.add('hidden');
    if (pL > 0) { bL.innerText = pL; bL.classList.remove('hidden'); } else bL.classList.add('hidden');

    const recent = dbPengajuan.filter(p => p.status === 'Menunggu').slice(-3).reverse();
    document.getElementById('dashboard-pengajuan-list').innerHTML = recent.length === 0
        ? '<p class="text-slate-500">Tidak ada pengajuan yang menunggu persetujuan.</p>'
        : recent.map(p => `<div class="flex justify-between items-center py-2 border-b border-slate-100 last:border-0"><div><p class="font-semibold text-slate-800">${p.nasabahNama} <span class="text-xs text-slate-400">(${p.nasabahKode})</span></p><p class="text-xs text-slate-500">Ganti <b>${p.jenis}</b> →${p.dataBaru}</p></div><span class="text-xs bg-amber-100 text-amber-700 px-2 py-1 rounded font-semibold">Menunggu</span></div>`).join('');
}
async function renderNasabah() {
    const kw = (document.getElementById('search-nasabah')?.value || '').toLowerCase();
    let db = await apiFetch('/api/nasabah'); cacheNasabah = db;
    if (kw) db = db.filter(n => [n.nama, n.email, n.kode, n.username].some(v => (v || '').toLowerCase().includes(kw)));
    const tbody = document.getElementById('tabel-nasabah-body'), kosong = document.getElementById('kosong-nasabah');
    if (db.length === 0) { tbody.innerHTML = ''; kosong.classList.remove('hidden'); return; }
    kosong.classList.add('hidden');
    tbody.innerHTML = db.map((n, i) => `<tr class="border-b border-slate-100 hover:bg-slate-50"><td class="py-3 px-4">${i + 1}</td><td class="py-3 px-4 font-mono font-semibold text-blue-700">${n.kode}</td><td class="py-3 px-4 font-semibold">${n.nama}</td><td class="py-3 px-4">${n.username}</td><td class="py-3 px-4 text-slate-400 italic">Bcrypt</td><td class="py-3 px-4">${n.email}</td><td class="py-3 px-4">${n.hp}</td><td class="py-3 px-4 max-w-[200px] truncate">${n.alamat}</td><td class="py-3 px-4 font-bold text-emerald-600">${formatRupiah(n.saldo)}</td><td class="py-3 px-4 text-center whitespace-nowrap"><button onclick="lihatNasabah('${n.kode}')" class="text-blue-600 px-2 py-1 text-xs font-bold">Lihat</button><button onclick="editNasabah('${n.kode}')" class="text-amber-600 px-2 py-1 text-xs font-bold">Edit</button><button onclick="hapusNasabah('${n.kode}')" class="text-red-600 px-2 py-1 text-xs font-bold">Hapus</button></td></tr>`).join('');
}

function openModalNasabah(mode) {
    document.querySelector('#modal-nasabah form').reset();
    document.getElementById('input-old-kode-nasabah').value = '';
    if (mode === 'tambah') {
        document.getElementById('modal-nasabah-title').innerText = 'Tambah Nasabah Baru';
        const d = new Date();
        document.getElementById('input-kode-nasabah').value = `BS-${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}-${String(cacheNasabah.length+1).padStart(4,'0')}`;
        document.getElementById('input-pass-nasabah').required = true;
    }
    openModal('modal-nasabah');
}

function editNasabah(kode) {
    const n = cacheNasabah.find(x => x.kode === kode); if (!n) return;
    document.getElementById('modal-nasabah-title').innerText = 'Edit Data Nasabah';
    document.getElementById('input-old-kode-nasabah').value = n.kode;
    document.getElementById('input-kode-nasabah').value = n.kode;
    document.getElementById('input-nama-nasabah').value = n.nama;
    document.getElementById('input-username-nasabah').value = n.username;
    const p = document.getElementById('input-pass-nasabah'); p.value = ''; p.required = false; p.placeholder = 'Kosongkan jika tidak diubah';
    document.getElementById('input-email-nasabah').value = n.email;
    document.getElementById('input-hp-nasabah').value = n.hp;
    document.getElementById('input-alamat-nasabah').value = n.alamat;
    openModal('modal-nasabah');
}

async function simpanNasabah(e) {
    e.preventDefault();
    const oldKode = document.getElementById('input-old-kode-nasabah').value;
    const payload = {
        kode: document.getElementById('input-kode-nasabah').value.trim(),
        nama: document.getElementById('input-nama-nasabah').value.trim(),
        username: document.getElementById('input-username-nasabah').value.trim(),
        password: document.getElementById('input-pass-nasabah').value,
        email: document.getElementById('input-email-nasabah').value.trim(),
        hp: document.getElementById('input-hp-nasabah').value.trim(),
        alamat: document.getElementById('input-alamat-nasabah').value.trim()
    };
    try {
        if (oldKode) await apiFetch(`/api/nasabah/${encodeURIComponent(oldKode)}`, { method: 'PUT', body: JSON.stringify(payload) });
        else await apiFetch('/api/nasabah', { method: 'POST', body: JSON.stringify(payload) });
        alert('Data nasabah berhasil disimpan!'); closeModal('modal-nasabah'); renderNasabah(); renderDashboard();
    } catch (err) { alert(err.message); }
}

function lihatNasabah(kode) {
    const n = cacheNasabah.find(x => x.kode === kode); if (!n) return;
    document.getElementById('detail-nasabah-content').innerHTML = `<div class="grid grid-cols-3 gap-2"><span class="text-slate-500">Kode</span><span class="col-span-2 font-mono font-bold">${n.kode}</span></div><div class="grid grid-cols-3 gap-2"><span class="text-slate-500">Nama</span><span class="col-span-2 font-bold">${n.nama}</span></div><div class="grid grid-cols-3 gap-2"><span class="text-slate-500">Username</span><span class="col-span-2">${n.username}</span></div><div class="grid grid-cols-3 gap-2"><span class="text-slate-500">Email</span><span class="col-span-2">${n.email}</span></div><div class="grid grid-cols-3 gap-2"><span class="text-slate-500">No. HP</span><span class="col-span-2">${n.hp}</span></div><div class="grid grid-cols-3 gap-2"><span class="text-slate-500">Alamat</span><span class="col-span-2">${n.alamat}</span></div><div class="grid grid-cols-3 gap-2"><span class="text-slate-500">Saldo</span><span class="col-span-2 font-bold text-emerald-600">${formatRupiah(n.saldo)}</span></div>`;
    openModal('modal-detail-nasabah');
}

async function hapusNasabah(kode) {
    if (!confirm(`Hapus nasabah ${kode}?`)) return;
    try { await apiFetch(`/api/nasabah/${encodeURIComponent(kode)}`, { method: 'DELETE' }); renderNasabah(); renderDashboard(); }
    catch (err) { alert(err.message); }
}

async function renderSetoran() {
    const kw = (document.getElementById('search-setoran')?.value || '').toLowerCase();
    let db = await apiFetch('/api/setoran');
    if (kw) db = db.filter(s => (s.nasabahNama || '').toLowerCase().includes(kw) || (s.nasabahKode || '').toLowerCase().includes(kw));
    const tbody = document.getElementById('tabel-setoran-body'), kosong = document.getElementById('kosong-setoran');
    if (db.length === 0) { tbody.innerHTML = ''; kosong.classList.remove('hidden'); return; }
    kosong.classList.add('hidden');
    tbody.innerHTML = db.map((s, i) => `<tr class="border-b border-slate-100"><td class="py-3 px-6">${i+1}</td><td class="py-3 px-6 text-xs">${s.waktu}</td><td class="py-3 px-6 font-semibold">${s.nasabahNama} (${s.nasabahKode})</td><td class="py-3 px-6">${Number(s.totalBerat).toFixed(2)} Kg</td><td class="py-3 px-6 font-bold text-emerald-600">${formatRupiah(s.totalNominal)}</td><td class="py-3 px-6 text-xs">${s.teller}</td></tr>`).join('');
}

async function openModalSetoran() {
    const [dbN, dbS] = await Promise.all([apiFetch('/api/nasabah'), fetch('/api/sampah').then(r => r.json())]);
    document.getElementById('setor-nasabah').innerHTML = '<option value="">-- Pilih Nasabah --</option>' + dbN.map(n => `<option value="${n.kode}">${n.nama} (${n.kode})</option>`).join('');
    document.getElementById('setor-jenis').innerHTML = '<option value="">-- Pilih Sampah --</option>' + dbS.map(s => `<option value="${s.id}" data-harga="${s.harga}">${s.nama} (Rp ${s.harga.toLocaleString('id-ID')}/kg)</option>`).join('');
    document.getElementById('setor-berat').value = ''; document.getElementById('setor-nominal').innerText = 'Rp 0';
    openModal('modal-setoran');
}

function updateSetoranNominal() {
    const sel = document.getElementById('setor-jenis'), berat = parseFloat(document.getElementById('setor-berat').value) || 0;
    const harga = (sel.value && sel.selectedIndex >= 0) ? (parseFloat(sel.options[sel.selectedIndex].getAttribute('data-harga')) || 0) : 0;
    document.getElementById('setor-nominal').innerText = formatRupiah(harga * berat);
}

async function prosesSetoranPetugas(e) {
    e.preventDefault();
    const nasabahKode = document.getElementById('setor-nasabah').value;
    const sampahId = document.getElementById('setor-jenis').value;
    const berat = parseFloat(document.getElementById('setor-berat').value) || 0;
    try {
        const res = await apiFetch('/api/setoran', { method: 'POST', body: JSON.stringify({ nasabahKode, items: [{ sampahId, berat }] }) });
        alert(`Setoran berhasil dicatat! Total: ${formatRupiah(res.totalNominal)}`);
        closeModal('modal-setoran'); renderSetoran(); renderDashboard();
    } catch (err) { alert(err.message); }
}
async function renderSampah() {
    const kw = (document.getElementById('search-sampah')?.value || '').toLowerCase();
    let db = await fetch('/api/sampah').then(r => r.json()); cacheSampah = db;
    if (kw) db = db.filter(s => (s.nama || '').toLowerCase().includes(kw) || (s.kategori || '').toLowerCase().includes(kw));
    const tbody = document.getElementById('tabel-sampah-body'), kosong = document.getElementById('kosong-sampah');
    if (db.length === 0) { tbody.innerHTML = ''; kosong.classList.remove('hidden'); return; }
    kosong.classList.add('hidden');
    tbody.innerHTML = db.map((s, i) => `<tr class="border-b border-slate-100"><td class="py-3 px-6">${i+1}</td><td class="py-3 px-6">${s.kategori}</td><td class="py-3 px-6 font-semibold">${s.nama}</td><td class="py-3 px-6 font-bold text-emerald-600">${formatRupiah(s.harga)}</td><td class="py-3 px-6 text-xs text-slate-500">${s.keterangan || '-'}</td><td class="py-3 px-6 text-center"><button onclick="editSampah('${s.id}')" class="text-amber-600 px-2 py-1 text-xs font-bold">Edit</button><button onclick="hapusSampah('${s.id}')" class="text-red-600 px-2 py-1 text-xs font-bold">Hapus</button></td></tr>`).join('');
}

function openModalSampah(mode) {
    document.querySelector('#modal-sampah form').reset();
    document.getElementById('input-id-sampah').value = '';
    document.getElementById('modal-sampah-title').innerText = mode === 'tambah' ? 'Tambah Jenis Sampah' : 'Edit Jenis Sampah';
    openModal('modal-sampah');
}

function editSampah(id) {
    const s = cacheSampah.find(x => x.id === id); if (!s) return;
    document.getElementById('modal-sampah-title').innerText = 'Edit Jenis Sampah';
    document.getElementById('input-id-sampah').value = s.id;
    document.getElementById('input-kategori-sampah').value = s.kategori;
    document.getElementById('input-nama-sampah').value = s.nama;
    document.getElementById('input-harga-sampah').value = s.harga;
    document.getElementById('input-keterangan-sampah').value = s.keterangan || '';
    openModal('modal-sampah');
}

async function simpanSampah(e) {
    e.preventDefault();
    const id = document.getElementById('input-id-sampah').value;
    const payload = {
        kategori: document.getElementById('input-kategori-sampah').value.trim(),
        nama: document.getElementById('input-nama-sampah').value.trim(),
        harga: parseFloat(document.getElementById('input-harga-sampah').value) || 0,
        keterangan: document.getElementById('input-keterangan-sampah').value.trim()
    };
    try {
        if (id) await apiFetch(`/api/sampah/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
        else await apiFetch('/api/sampah', { method: 'POST', body: JSON.stringify(payload) });
        alert('Data sampah berhasil disimpan!'); closeModal('modal-sampah'); renderSampah();
    } catch (err) { alert(err.message); }
}

async function hapusSampah(id) {
    if (!confirm('Hapus jenis sampah ini?')) return;
    try { await apiFetch(`/api/sampah/${encodeURIComponent(id)}`, { method: 'DELETE' }); renderSampah(); } catch (err) { alert(err.message); }
}

async function renderRiwayat() {
    const kw = (document.getElementById('search-riwayat')?.value || '').toLowerCase();
    let all = await apiFetch('/api/transaksi');
    if (kw) all = all.filter(r => [r.nasabahNama, r.jenis, r.keterangan].some(v => (v || '').toLowerCase().includes(kw)));
    const tbody = document.getElementById('tabel-riwayat-body'), kosong = document.getElementById('kosong-riwayat');
    if (all.length === 0) { tbody.innerHTML = ''; kosong.classList.remove('hidden'); return; }
    kosong.classList.add('hidden');
    tbody.innerHTML = all.map(r => `<tr class="border-b border-slate-100"><td class="py-3 px-6 text-xs">${r.waktu}</td><td class="py-3 px-6 font-semibold">${r.nasabahNama} (${r.nasabahKode})</td><td class="py-3 px-6"><span class="${r.isPemasukan ? 'bg-blue-100 text-blue-700' : 'bg-red-100 text-red-700'} px-2 py-1 rounded text-xs font-bold">${r.jenis}</span></td><td class="py-3 px-6 text-xs">${r.keterangan}</td><td class="py-3 px-6 text-right font-bold ${r.isPemasukan ? 'text-blue-600' : 'text-red-600'}">${r.isPemasukan ? '+ ' : '- '}${formatRupiah(r.nominal)}</td></tr>`).join('');
}

async function renderPengajuan() {
    const db = (await apiFetch('/api/pengajuan')).slice().reverse();
    const tbody = document.getElementById('tabel-pengajuan-body'), kosong = document.getElementById('kosong-pengajuan');
    if (db.length === 0) { tbody.innerHTML = ''; kosong.classList.remove('hidden'); return; }
    kosong.classList.add('hidden');
    tbody.innerHTML = db.map(p => `<tr class="border-b border-slate-100"><td class="py-3 px-6 text-xs">${p.waktu}</td><td class="py-3 px-6 font-semibold">${p.nasabahNama} (${p.nasabahKode})</td><td class="py-3 px-6">${p.jenis}</td><td class="py-3 px-6 text-xs font-mono">${p.dataLama}</td><td class="py-3 px-6 text-xs font-mono font-bold">${p.dataBaru}</td><td class="py-3 px-6">${p.status}</td><td class="py-3 px-6 text-center">${p.status === 'Menunggu' ? `<button onclick="setujuiPengajuan('${p.id}')" class="bg-green-500 text-white px-2 py-1 rounded text-xs font-bold mr-1">Setujui</button><button onclick="tolakPengajuan('${p.id}')" class="bg-red-500 text-white px-2 py-1 rounded text-xs font-bold">Tolak</button>` : '-'}</td></tr>`).join('');
}
async function setujuiPengajuan(id) { if (!confirm('Setujui pengajuan?')) return; try { await apiFetch(`/api/pengajuan/${id}/approve`, { method: 'PUT' }); renderPengajuan(); renderDashboard(); } catch (err) { alert(err.message); } }
async function tolakPengajuan(id) { if (!confirm('Tolak pengajuan?')) return; try { await apiFetch(`/api/pengajuan/${id}/reject`, { method: 'PUT' }); renderPengajuan(); renderDashboard(); } catch (err) { alert(err.message); } }

async function renderLaporan() {
    const db = await apiFetch('/api/laporan');
    const tbody = document.getElementById('tabel-laporan-body'), kosong = document.getElementById('kosong-laporan');
    if (db.length === 0) { tbody.innerHTML = ''; kosong.classList.remove('hidden'); return; }
    kosong.classList.add('hidden');
    tbody.innerHTML = db.map(l => `<tr class="border-b border-slate-100"><td class="py-3 px-6 text-xs">${l.waktu}</td><td class="py-3 px-6 font-semibold">${l.nasabahNama} (${l.nasabahKode})</td><td class="py-3 px-6 font-semibold">${l.subjek}</td><td class="py-3 px-6 text-xs">${l.pesan}</td><td class="py-3 px-6 text-center">${l.status === 'Selesai' ? `<button onclick="hapusLaporan('${l.id}')" class="text-red-500 text-xs font-bold">Hapus</button>` : `<button onclick="selesaikanLaporan('${l.id}')" class="bg-green-500 text-white px-2 py-1 rounded text-xs font-bold">Tandai Selesai</button>`}</td></tr>`).join('');
}
async function selesaikanLaporan(id) { await apiFetch(`/api/laporan/${id}/selesai`, { method: 'PUT' }); renderLaporan(); renderDashboard(); }
async function hapusLaporan(id) { if (confirm('Hapus laporan?')) { await apiFetch(`/api/laporan/${id}`, { method: 'DELETE' }); renderLaporan(); renderDashboard(); } }

function toggleNasabahTarget() { document.getElementById('field-nasabah-target').classList.toggle('hidden', document.getElementById('notif-target').value !== 'tertentu'); }
async function populateNotifNasabah() { const db = await apiFetch('/api/nasabah'); document.getElementById('notif-nasabah').innerHTML = '<option value="">-- Pilih Nasabah --</option>' + db.map(n => `<option value="${n.kode}">${n.nama} (${n.kode})</option>`).join(''); }
async function kirimPemberitahuan(e) {
    e.preventDefault();
    const target = document.getElementById('notif-target').value, judul = document.getElementById('notif-judul').value.trim(), pesan = document.getElementById('notif-pesan').value.trim();
    const nasabahKode = target === 'tertentu' ? document.getElementById('notif-nasabah').value : null;
    if (target === 'tertentu' && !nasabahKode) return alert('Pilih nasabah terlebih dahulu!');
    await apiFetch('/api/pemberitahuan', { method: 'POST', body: JSON.stringify({ target, nasabahKode, judul, pesan }) });
    alert('Pemberitahuan terkirim!'); e.target.reset(); toggleNasabahTarget(); renderPemberitahuan();
}
async function renderPemberitahuan() {
    const db = await apiFetch('/api/pemberitahuan');
    const tbody = document.getElementById('tabel-notifikasi-body'), kosong = document.getElementById('kosong-notifikasi');
    if (db.length === 0) { tbody.innerHTML = ''; kosong.classList.remove('hidden'); return; }
    kosong.classList.add('hidden');
    tbody.innerHTML = db.map(p => `<tr class="border-b border-slate-100"><td class="py-3 px-4 text-xs">${p.waktu}</td><td class="py-3 px-4">${p.target === 'semua' ? 'Semua' : p.nasabahKode}</td><td class="py-3 px-4 font-semibold">${p.judul}</td><td class="py-3 px-4 text-xs">${p.pesan}</td><td class="py-3 px-4 text-center"><button onclick="hapusPemberitahuan('${p.id}')" class="text-red-500 text-xs font-bold">Hapus</button></td></tr>`).join('');
}
async function hapusPemberitahuan(id) { if (confirm('Hapus pemberitahuan?')) { await apiFetch(`/api/pemberitahuan/${id}`, { method: 'DELETE' }); renderPemberitahuan(); } }

window.addEventListener('load', () => {
    if (!token || role !== 'petugas') { alert('Anda belum login sebagai Petugas!'); window.location.href = 'login.html'; return; }
    renderDashboard();
});
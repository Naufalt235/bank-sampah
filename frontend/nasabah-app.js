const token = localStorage.getItem('token');
const role = localStorage.getItem('role');
if (!token || role !== 'nasabah') { alert('Silakan login terlebih dahulu.'); window.location.href = 'login.html'; }

let currentUser = { kode: '-', nama: 'Nasabah', username: '-', email: '-', hp: '-', alamat: '', saldo: 0 };
let saldoSaatIni = 0, riwayatTransaksi = [], totalTransaksi = 0, totalBeratSampah = 0;
let masterSampahList = [], myPengajuanList = [], myLaporanList = [], myNotifList = [];
let isPasswordShown = false;
let isAudioGuideActive = localStorage.getItem('isAudioGuideActive') === 'true';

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

async function loadAllData() {
    const [user, transaksi, sampah, pengajuan, laporan, notifs] = await Promise.all([
        apiFetch('/api/nasabah/me'),
        apiFetch('/api/transaksi'),
        fetch('/api/sampah').then(r => r.json()),
        apiFetch('/api/pengajuan'),
        apiFetch('/api/laporan'),
        apiFetch('/api/pemberitahuan')
    ]);
    currentUser = user;
    saldoSaatIni = Number(user.saldo) || 0;
    riwayatTransaksi = transaksi;
    totalTransaksi = riwayatTransaksi.length;
    totalBeratSampah = riwayatTransaksi.filter(r => r.jenis === 'Setoran').reduce((sum, r) => {
        const matches = [...r.keterangan.matchAll(/\(([\d.]+)\s*Kg\)/g)];
        return sum + matches.reduce((s, m) => s + parseFloat(m[1]), 0);
    }, 0);
    masterSampahList = sampah; myPengajuanList = pengajuan; myLaporanList = laporan; myNotifList = notifs;
}

function showPage(pageId, title, element) {
    document.querySelectorAll('.page-content').forEach(p => p.classList.add('hidden-page'));
    document.getElementById(pageId).classList.remove('hidden-page');
    { const _el = document.getElementById('header-title'); if (_el) _el.innerText = title; }
    document.querySelectorAll('.menu-link').forEach(l => {
        l.classList.remove('bg-blue-600', 'text-white');
        l.classList.add('text-slate-600', 'hover:bg-blue-50', 'hover:text-blue-600');
    });
    if (element) {
        element.classList.remove('text-slate-600', 'hover:bg-blue-50', 'hover:text-blue-600');
        element.classList.add('bg-blue-600', 'text-white');
    }
    if (pageId === 'page-tarik') resetFormTarik();
    if (pageId === 'page-setor') { updateDropdownSampah(); resetFormSetor(); }
    if (pageId === 'page-profil') { renderPengajuanStatus(); renderRiwayatLaporanSaya(); }
    if (isAudioGuideActive) bacakanHalamanAktif(pageId);
}

function handleLogout() {
    if (!confirm('Yakin ingin logout?')) return;
    localStorage.removeItem('token'); localStorage.removeItem('role'); localStorage.removeItem('loggedInNasabah');
    window.location.href = 'login.html';
}

function updateUI() {
    { const _el = document.getElementById('header-greeting'); if (_el) _el.innerText = `Halo, ${currentUser.nama.split(' ')[0]}`; }
    { const _el = document.getElementById('header-avatar'); if (_el) _el.innerText = currentUser.nama.charAt(0).toUpperCase(); }
    { const _el = document.getElementById('profil-nama'); if (_el) _el.innerText = currentUser.nama; }
    { const _el = document.getElementById('profil-id'); if (_el) _el.innerText = `ID Nasabah: ${currentUser.kode}`; }
    document.getElementById('input-profil-nama').value = currentUser.nama;
    document.getElementById('input-profil-alamat').value = currentUser.alamat || '';
    { const _el = document.getElementById('profil-username'); if (_el) _el.innerText = currentUser.username || '-'; }
    { const _el = document.getElementById('profil-email'); if (_el) _el.innerText = currentUser.email || 'Belum ada email'; }
    { const _el = document.getElementById('profil-hp'); if (_el) _el.innerText = currentUser.hp || '-'; }
    _restoreSavedAvatar();
    { const _el = document.getElementById('saldo-dashboard'); if (_el) _el.innerText = formatRupiah(saldoSaatIni); }
    { const _el = document.getElementById('id-nasabah-dash'); if (_el) _el.innerText = `ID Nasabah: ${currentUser.kode}`; }
    { const _el = document.getElementById('total-transaksi-dash'); if (_el) _el.innerText = `${totalTransaksi} Kali`; }
    { const _el = document.getElementById('total-sampah-dash'); if (_el) _el.innerText = `${totalBeratSampah.toFixed(2)} Kg`; }
    { const _el = document.getElementById('saldo-tersedia-teks'); if (_el) _el.innerText = formatRupiah(saldoSaatIni); }

    const tbody = document.getElementById('tabel-riwayat-body');
    const pesanKosong = document.getElementById('pesan-kosong');
    if (riwayatTransaksi.length === 0) { tbody.innerHTML = ''; pesanKosong.classList.remove('hidden'); return; }
    pesanKosong.classList.add('hidden');
    tbody.innerHTML = riwayatTransaksi.slice().reverse().map(item => {
        const badge = item.isPemasukan ? 'text-blue-600 bg-blue-50 border-blue-100' : 'text-red-600 bg-red-50 border-red-100';
        const col = item.isPemasukan ? 'text-blue-600' : 'text-red-600';
        const nom = (item.isPemasukan ? '+ ' : '- ') + formatRupiah(item.nominal);
        return `<tr class="border-b border-slate-100 hover:bg-slate-50"><td class="py-4 px-6">${item.waktu}</td><td class="py-4 px-6"><span class="${badge} font-bold px-2 py-1 rounded border">${item.jenis}</span></td><td class="py-4 px-6">${item.keterangan}</td><td class="py-4 px-6 text-right font-bold ${col}">${nom}</td></tr>`;
    }).join('');
}
function updateDropdownSampah() {
    const opts = '<option value="0">-- Pilih Sampah --</option>' +
        masterSampahList.map(s => `<option value="${s.id}" data-harga="${s.harga}" data-nama="${s.nama}">${s.nama} (Rp ${s.harga.toLocaleString('id-ID')}/kg)</option>`).join('');
    document.querySelectorAll('#list-sampah .input-jenis').forEach(sel => {
        const prev = sel.value; sel.innerHTML = opts; if (prev) sel.value = prev;
    });
}

function tambahBaris() {
    const div = document.createElement('div');
    div.className = 'flex flex-col sm:flex-row gap-4 items-start sm:items-center baris-sampah mt-4 border-t border-slate-100 pt-4';
    div.innerHTML = `<div class="flex-1 w-full"><label class="block text-xs text-slate-500 mb-1">Jenis Sampah</label><select title="Pilih Jenis Sampah" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none input-jenis" onchange="hitungTotal(); bacaJenisSampah(this)" onmouseenter="bacaPetunjukDropdown()"></select></div><div class="w-full sm:w-32"><label class="block text-xs text-slate-500 mb-1">Berat (Kg)</label><input type="number" min="0.1" step="0.1" placeholder="0.0" title="Masukkan Berat Sampah" class="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none input-berat" oninput="hitungTotal()"></div><div class="w-full sm:w-32"><label class="block text-xs text-slate-500 mb-1">Subtotal</label><div class="font-bold text-slate-800 py-2.5 label-subtotal">Rp 0</div></div><div class="mt-5 sm:mt-0"><button title="Hapus Baris Ini" class="text-red-500 hover:text-red-700 p-2 bg-red-50 rounded-lg transition btn-hapus" onclick="hapusBaris(this)" onmouseenter="bacakanElemen(this)"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button></div>`;
    document.getElementById('list-sampah').appendChild(div);
    updateDropdownSampah();
}

function hapusBaris(btn) {
    if (document.querySelectorAll('.baris-sampah').length > 1) { btn.closest('.baris-sampah').remove(); hitungTotal(); }
    else alert('Minimal harus ada satu baris input.');
}

function hitungTotal() {
    let total = 0;
    document.querySelectorAll('.baris-sampah').forEach(b => {
        const sel = b.querySelector('.input-jenis');
        const berat = parseFloat(b.querySelector('.input-berat').value) || 0;
        const harga = (sel.value !== '0' && sel.selectedIndex >= 0) ? (parseFloat(sel.options[sel.selectedIndex].getAttribute('data-harga')) || 0) : 0;
        const sub = harga * berat;
        { const _sub = b.querySelector('.label-subtotal'); if (_sub) _sub.innerText = formatRupiah(sub); }
        total += sub;
    });
    { const _el = document.getElementById('total-keseluruhan'); if (_el) _el.innerText = formatRupiah(total); }
}

function bacaJenisSampah(sel) {
    if (!isAudioGuideActive) return;
    const opt = sel.options[sel.selectedIndex];
    if (opt && opt.value !== '0') speak(`Anda memilih ${opt.getAttribute('data-nama')}, harga ${parseFloat(opt.getAttribute('data-harga')).toLocaleString('id-ID')} rupiah per kilogram.`);
}
function bacaPetunjukDropdown() { if (isAudioGuideActive) speak("Silakan pilih jenis sampah."); }

async function prosesSetoran() {
    const items = [];
    document.querySelectorAll('.baris-sampah').forEach(b => {
        const sel = b.querySelector('.input-jenis');
        const berat = parseFloat(b.querySelector('.input-berat').value) || 0;
        if (berat > 0 && sel.value !== '0') items.push({ sampahId: sel.value, berat });
    });
    if (items.length === 0) return alert('Pilih jenis sampah dan masukkan berat terlebih dahulu!');
    try {
        const res = await apiFetch('/api/setoran', { method: 'POST', body: JSON.stringify({ items }) });
        { const _el = document.getElementById('struk-total-berat'); if (_el) _el.innerText = Number(res.totalBerat).toFixed(2) + ' Kg'; }
        { const _el = document.getElementById('struk-waktu-setor'); if (_el) _el.innerText = res.waktu; }
        { const _el = document.getElementById('struk-total-setor'); if (_el) _el.innerText = '+ ' + formatRupiah(res.totalNominal); }
        document.getElementById('form-setor-container').classList.add('hidden');
        document.getElementById('struk-setor-container').classList.remove('hidden');
        await loadAllData();
        if (typeof _restoreSavedAvatar === 'function') _restoreSavedAvatar(); updateUI();
        if (isAudioGuideActive) speak(`Setoran berhasil. Saldo didapat ${formatRupiah(res.totalNominal)}.`);
    } catch (err) { alert(err.message); }
}

function resetFormSetor() {
    document.getElementById('form-setor-container').classList.remove('hidden');
    document.getElementById('struk-setor-container').classList.add('hidden');
    const list = document.getElementById('list-sampah');
    const first = list.querySelector('.baris-sampah').cloneNode(true);
    first.querySelector('.input-jenis').value = '0';
    first.querySelector('.input-berat').value = '';
    { const _sub0 = first.querySelector('.label-subtotal'); if (_sub0) _sub0.innerText = 'Rp 0'; }
    list.innerHTML = ''; list.appendChild(first);
    updateDropdownSampah(); hitungTotal();
}

function validasiTarik() {
    const nom = parseFloat(document.getElementById('input-tarik').value) || 0;
    const btn = document.getElementById('btn-tarik');
    const err = document.getElementById('error-tarik');
    err.classList.add('hidden'); btn.disabled = true;
    if (nom > 0 && nom < 10000) { if (err) { err.innerText = "Gagal: Minimal penarikan Rp 10.000!"; err.classList.remove('hidden'); } return; }
    if (nom > saldoSaatIni) { if (err) { err.innerText = "Gagal: Melebihi saldo tersedia!"; err.classList.remove('hidden'); } return; }
    if (nom > 0 && nom % 5000 !== 0) { if (err) { err.innerText = "Gagal: Harus kelipatan Rp 5.000!"; err.classList.remove('hidden'); } return; }
    if (nom >= 10000) btn.disabled = false;
}

async function prosesTarik() {
    const nominal = parseFloat(document.getElementById('input-tarik').value);
    try {
        const res = await apiFetch('/api/penarikan', { method: 'POST', body: JSON.stringify({ nominal }) });
        { const _el = document.getElementById('struk-nominal'); if (_el) _el.innerText = formatRupiah(res.nominal); }
        { const _el = document.getElementById('struk-sisa-saldo'); if (_el) _el.innerText = formatRupiah(res.sisaSaldo); }
        { const _el = document.getElementById('struk-waktu'); if (_el) _el.innerText = res.waktu; }
        document.getElementById('form-tarik-container').classList.add('hidden');
        document.getElementById('struk-tarik-container').classList.remove('hidden');
        await loadAllData();
        if (typeof _restoreSavedAvatar === 'function') _restoreSavedAvatar(); updateUI();
        if (isAudioGuideActive) speak(`Penarikan berhasil sebesar ${formatRupiah(res.nominal)}.`);
    } catch (err) { alert(err.message); }
}

function resetFormTarik() {
    document.getElementById('form-tarik-container').classList.remove('hidden');
    document.getElementById('struk-tarik-container').classList.add('hidden');
    document.getElementById('input-tarik').value = '';
    document.getElementById('btn-tarik').disabled = true;
}
let _pendingAvatarDataUrl = "";

function _getAvatarStorageKey() {
    const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null;
    const idPart = (u && (u.kode || u.id || u.username)) ? String(u.kode || u.id || u.username) : 'default';
    return 'bs_c4_avatar_' + idPart;
}

function _restoreSavedAvatar() {
    const img = document.getElementById('preview-avatar');
    if (!img) return;
    try {
        const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null;
        if (u && typeof u.avatar === 'string' && u.avatar.startsWith('data:image/')) {
            img.src = u.avatar;
            try { localStorage.setItem(_getAvatarStorageKey(), u.avatar); } catch (_) {}
            return;
        }
        const key = _getAvatarStorageKey();
        let saved = localStorage.getItem(key);
        if (!saved && key !== 'bs_c4_avatar_default') {
            saved = localStorage.getItem('bs_c4_avatar_default');
        }
        if (saved && saved.startsWith('data:image/')) {
            img.src = saved;
        }
    } catch (_) {}
}

async function simpanProfil(e) {
    e.preventDefault();
    try {
        const img = document.getElementById('preview-avatar');
        const currentSrc = _pendingAvatarDataUrl || (img ? (img.getAttribute('src') || img.src || '') : '');
        const payload = {
            nama: document.getElementById('input-profil-nama').value,
            alamat: document.getElementById('input-profil-alamat').value
        };
        if (currentSrc.startsWith('data:image/')) {
            payload.avatar = currentSrc;
        }
        await apiFetch('/api/nasabah/me', {
            method: 'PUT',
            body: JSON.stringify(payload)
        });
        if (currentSrc.startsWith('data:image/')) {
            try {
                localStorage.setItem(_getAvatarStorageKey(), currentSrc);
                _pendingAvatarDataUrl = "";
            } catch (_) {}
        }
        await loadAllData();
        updateUI();
        _restoreSavedAvatar();
        alert('Profil berhasil diperbarui!');
    } catch (err) {
        alert(err.message);
    }
}

function previewImage(e) {
    const file = e && e.target && e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(ev) {
        const rawDataUrl = ev.target.result;
        const imgObj = new Image();
        imgObj.onload = function() {
            const maxDim = 420;
            let w = imgObj.width || maxDim;
            let h = imgObj.height || maxDim;
            if (w > maxDim || h > maxDim) {
                if (w >= h) {
                    h = Math.round((h * maxDim) / w);
                    w = maxDim;
                } else {
                    w = Math.round((w * maxDim) / h);
                    h = maxDim;
                }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(imgObj, 0, 0, w, h);
            const compressed = canvas.toDataURL('image/jpeg', 0.82);
            _pendingAvatarDataUrl = compressed;
            const targetImg = document.getElementById('preview-avatar');
            if (targetImg) targetImg.src = compressed;
        };
        imgObj.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
}

window.addEventListener('DOMContentLoaded', function() {
    setTimeout(_restoreSavedAvatar, 200);
    setTimeout(_restoreSavedAvatar, 800);
});

function togglePassword() { isPasswordShown = !isPasswordShown; updateUI(); }

function renderPengajuanStatus() {
    const ids = { 'Username': 'btn-ganti-username', 'Email': 'btn-ganti-email', 'No HP': 'btn-ganti-hp', 'Password': 'btn-ganti-password' };
    Object.keys(ids).forEach(j => {
        const btn = document.getElementById(ids[j]); if (!btn) return;
        const p = myPengajuanList.find(x => x.jenis === j && x.status === 'Menunggu');
        if (p) {
            btn.innerHTML = '⏳ Menunggu Persetujuan';
            btn.classList.remove('bg-amber-500', 'hover:bg-amber-600'); btn.classList.add('bg-slate-400', 'cursor-not-allowed');
        } else {
            btn.innerHTML = `Ajukan Ganti ${j}`;
            btn.classList.remove('bg-slate-400', 'cursor-not-allowed'); btn.classList.add('bg-amber-500', 'hover:bg-amber-600');
        }
    });
}

function bukaModalPengajuan(jenis) {
    const p = myPengajuanList.find(x => x.jenis === jenis && x.status === 'Menunggu');
    if (p) return alert(`Pengajuan ganti ${jenis} (${p.dataBaru}) masih menunggu persetujuan petugas.`);
    const modal = document.getElementById('modal-pengajuan');
    modal.classList.remove('hidden'); modal.classList.add('flex');
    document.getElementById('pengajuan-jenis').value = jenis;
    { const _el = document.getElementById('modal-pengajuan-title'); if (_el) _el.innerText = `Ajukan Ganti ${jenis}`; }
    const map = { 'Username': ['field-username-baru','input-username-baru'], 'Email': ['field-email-baru','input-email-baru'], 'No HP': ['field-hp-baru','input-hp-baru'], 'Password': ['field-pass-baru','input-pass-baru'] };
    Object.values(map).forEach(([f, i]) => { document.getElementById(f).style.display = 'none'; document.getElementById(i).required = false; document.getElementById(i).value = ''; });
    document.getElementById(map[jenis][0]).style.display = 'block';
    document.getElementById(map[jenis][1]).required = true;
}

function tutupModalPengajuan() { const m = document.getElementById('modal-pengajuan'); m.classList.add('hidden'); m.classList.remove('flex'); }

async function kirimPengajuan(e) {
    e.preventDefault();
    const jenis = document.getElementById('pengajuan-jenis').value;
    const inpMap = { 'Username': 'input-username-baru', 'Email': 'input-email-baru', 'No HP': 'input-hp-baru', 'Password': 'input-pass-baru' };
    const dataBaru = document.getElementById(inpMap[jenis]).value.trim();
    try {
        await apiFetch('/api/pengajuan', { method: 'POST', body: JSON.stringify({ jenis, dataBaru }) });
        alert(`Pengajuan ganti ${jenis} berhasil dikirim!`);
        tutupModalPengajuan();
        myPengajuanList = await apiFetch('/api/pengajuan');
        renderPengajuanStatus();
    } catch (err) { alert(err.message); }
}

async function kirimLaporan(e) {
    e.preventDefault();
    try {
        await apiFetch('/api/laporan', { method: 'POST', body: JSON.stringify({ subjek: document.getElementById('laporan-subjek').value, pesan: document.getElementById('laporan-pesan').value.trim() }) });
        alert('Laporan berhasil dikirim!');
        document.getElementById('laporan-subjek').value = ''; document.getElementById('laporan-pesan').value = '';
        myLaporanList = await apiFetch('/api/laporan'); renderRiwayatLaporanSaya();
    } catch (err) { alert(err.message); }
}

function renderRiwayatLaporanSaya() {
    const el = document.getElementById('riwayat-laporan-saya');
    if (myLaporanList.length === 0) { el.innerHTML = '<p class="text-xs text-slate-400 italic">Belum ada laporan yang Anda kirim.</p>'; return; }
    el.innerHTML = myLaporanList.map(l => `<div class="border border-slate-200 rounded-lg p-3 bg-white"><div class="flex justify-between items-start gap-2 mb-1"><div class="font-semibold text-slate-800 text-sm">${l.subjek}</div>${l.status === 'Selesai' ? '<span class="bg-green-100 text-green-700 px-2 py-0.5 rounded text-xs font-bold">✓ Selesai</span>' : '<span class="bg-amber-100 text-amber-700 px-2 py-0.5 rounded text-xs font-bold">⏳ Menunggu</span>'}</div><p class="text-xs text-slate-600 mb-1">${l.pesan}</p><p class="text-xs text-slate-400">${l.waktu}</p></div>`).join('');
}

function renderNotifBadge() {
    const unread = myNotifList.filter(n => !n.isRead).length;
    const badge = document.getElementById('notif-badge');
    if (unread > 0 && badge) { badge.innerText = unread > 9 ? '9+' : unread; badge.classList.remove('hidden'); }
    else badge.classList.add('hidden');
}

async function bukaPanelNotifikasi() {
    const listEl = document.getElementById('notifikasi-list');
    listEl.innerHTML = myNotifList.length === 0
        ? '<div class="text-center py-12 px-6 text-slate-500"><p class="font-semibold">Belum ada pemberitahuan</p></div>'
        : myNotifList.map(n => `<div class="border-b border-slate-100 p-4 ${!n.isRead ? 'bg-blue-50' : ''}"><h4 class="font-bold text-slate-800 text-sm">${n.judul}</h4><p class="text-sm text-slate-600 whitespace-pre-line mt-1">${n.pesan}</p><p class="text-xs text-slate-400 mt-2">${n.waktu}</p></div>`).join('');
    const m = document.getElementById('modal-notifikasi'); m.classList.remove('hidden'); m.classList.add('flex');
    await apiFetch('/api/pemberitahuan/read', { method: 'POST' });
    myNotifList = myNotifList.map(n => ({ ...n, isRead: true })); renderNotifBadge();
}
function tutupPanelNotifikasi() { const m = document.getElementById('modal-notifikasi'); m.classList.add('hidden'); m.classList.remove('flex'); }

function toggleAudioGuide() {
    isAudioGuideActive = !isAudioGuideActive; localStorage.setItem('isAudioGuideActive', isAudioGuideActive);
    const btn = document.getElementById('audio-guide-btn'), text = document.getElementById('audio-text');
    if (isAudioGuideActive) { if (btn) btn.classList.replace('bg-yellow-500','bg-green-500'); if (text) text.innerText = 'Pemandu Suara: ON'; speak("Pemandu suara diaktifkan."); attachAudioListeners(); }
    else { if (btn) btn.classList.replace('bg-green-500','bg-yellow-500'); if (text) text.innerText = 'Pemandu Suara: OFF'; speak("Pemandu suara dimatikan."); }
}
function attachAudioListeners() {
    document.querySelectorAll('a, button, input, select, textarea').forEach(el => {
        if (el.dataset.audioAttached) return; el.dataset.audioAttached = 'true';
        el.addEventListener('mouseenter', () => { if (isAudioGuideActive) bacakanElemen(el); });
    });
}
function speak(text) { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'id-ID'; window.speechSynthesis.speak(u); }
function bacakanElemen(el) { const label = el.getAttribute('title') || el.innerText || el.placeholder || ''; if (label.trim()) speak(label); }
function bacakanHalamanAktif(id) { if (id === 'page-dashboard') speak(`Halaman Dashboard. Saldo Anda ${(document.getElementById('saldo-dashboard')?.innerText || '')}`); }

window.onload = async () => {
    if (isAudioGuideActive) { { const _el = document.getElementById('audio-text'); if (_el) _el.innerText = 'Pemandu Suara: ON'; } attachAudioListeners(); }
    await loadAllData();
        if (typeof _restoreSavedAvatar === 'function') _restoreSavedAvatar(); updateDropdownSampah(); updateUI(); renderNotifBadge(); renderPengajuanStatus(); renderRiwayatLaporanSaya();
};
window.addEventListener('load', function() {
    setTimeout(function() {
        if (typeof _restoreSavedAvatar === 'function') {
            _restoreSavedAvatar();
            console.log('[AVATAR DEBUG] load+1200ms key=', typeof _getAvatarStorageKey === 'function' ? _getAvatarStorageKey() : 'none', 'currentUser=', typeof currentUser !== 'undefined' ? currentUser : null);
        }
    }, 1200);
});


(function() {
  const _origLoadAllData = typeof loadAllData === 'function' ? loadAllData : null;
  if (_origLoadAllData) {
    window.loadAllData = async function() {
      const res = await _origLoadAllData.apply(this, arguments);
      try {
        if (typeof updateUI === 'function') updateUI();
        if (typeof _restoreSavedAvatar === 'function') _restoreSavedAvatar();
      } catch (_) {}
      return res;
    };
  }
})();

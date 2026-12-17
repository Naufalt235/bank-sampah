let isAudioGuideActive = localStorage.getItem('isAudioGuideActive') === 'true';

document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('audio-guide-btn');
    const text = document.getElementById('audio-text');
    if (btn && text && isAudioGuideActive) {
        btn.classList.remove('bg-yellow-500', 'hover:bg-yellow-600');
        btn.classList.add('bg-green-500', 'hover:bg-green-600');
        text.innerText = 'Pemandu Suara: ON';
        attachAudioListeners();
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'register') toggleAuth('register');
});

function toggleAudioGuide() {
    isAudioGuideActive = !isAudioGuideActive;
    localStorage.setItem('isAudioGuideActive', isAudioGuideActive);
    const btn = document.getElementById('audio-guide-btn');
    const text = document.getElementById('audio-text');
    if (isAudioGuideActive) {
        btn.classList.remove('bg-yellow-500', 'hover:bg-yellow-600');
        btn.classList.add('bg-green-500', 'hover:bg-green-600');
        text.innerText = 'Pemandu Suara: ON';
        speak('Pemandu suara diaktifkan.');
        attachAudioListeners();
    } else {
        btn.classList.remove('bg-green-500', 'hover:bg-green-600');
        btn.classList.add('bg-yellow-500', 'hover:bg-yellow-600');
        text.innerText = 'Pemandu Suara: OFF';
        speak('Pemandu suara dimatikan.');
    }
}

function attachAudioListeners() {
    document.querySelectorAll('a, button, input, select').forEach(el => {
        if (el.dataset.audioAttached) return;
        el.dataset.audioAttached = 'true';
        el.addEventListener('mouseenter', () => { if (isAudioGuideActive) bacakanElemen(el); });
        el.addEventListener('focus', () => { if (isAudioGuideActive) bacakanElemen(el); });
    });
}

function speak(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'id-ID';
    window.speechSynthesis.speak(u);
}

function bacakanElemen(el) {
    const label = el.getAttribute('title') || el.innerText || el.placeholder || '';
    if (label.trim()) speak(label);
}

function bacaRole(sel) {
    if (isAudioGuideActive) speak('Peran ' + sel.options[sel.selectedIndex].text);
}

function toggleAuth(mode) {
    const loginSec = document.getElementById('login-section');
    const regSec = document.getElementById('register-section');
    if (mode === 'register') {
        loginSec.classList.add('hidden');
        regSec.classList.remove('hidden');
    } else {
        regSec.classList.add('hidden');
        loginSec.classList.remove('hidden');
    }
}

async function handleRegister(e) {
    if (e) e.preventDefault();
    const payload = {
        nama: document.getElementById('reg-nama').value.trim(),
        email: document.getElementById('reg-email').value.trim().toLowerCase(),
        hp: document.getElementById('reg-hp').value.trim(),
        alamat: document.getElementById('reg-alamat').value.trim(),
        username: document.getElementById('reg-username').value.trim(),
        password: document.getElementById('reg-password').value
    };
    try {
        const res = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) { alert(data.error || 'Pendaftaran gagal'); return false; }
        const kode = data.nasabah.kode;
        alert('Pendaftaran Berhasil! ID Nasabah Anda: ' + kode);
        toggleAuth('login');
        document.getElementById('login-role').value = 'nasabah';
        document.getElementById('login-username').value = payload.username;
        document.getElementById('login-password').value = '';
    } catch (err) {
        alert('Error: ' + err.message);
    }
    return false;
}

async function handleLogin(e) {
    if (e) e.preventDefault();
    const role = document.getElementById('login-role').value;
    const identifier = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    try {
        const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role, identifier, password })
        });
        const data = await res.json();
        if (!res.ok) { alert(data.error || 'Login gagal'); return false; }
        localStorage.setItem('token', data.token);
        localStorage.setItem('role', data.role);
        if (data.role === 'petugas') {
            window.location.href = 'petugas.html';
        } else {
            localStorage.setItem('loggedInNasabah', data.user.kode);
            window.location.href = 'nasabah.html';
        }
    } catch (err) {
        alert('Error: ' + err.message);
    }
    return false;
}

// Handler Modal Lupa Password
document.addEventListener("DOMContentLoaded", function () {
  const WA_PETUGAS = "6281318933776";
  const btnOpen = document.getElementById("btnLupaPassword");
  const modal = document.getElementById("modalLupaPassword");
  const btnClose = document.getElementById("tutupModalLupaPassword");
  const inputIdentitas = document.getElementById("resetIdentitas");
  const inputNoHp = document.getElementById("resetNoHp");
  const errMsg = document.getElementById("resetErrorMsg");
  const copiedMsg = document.getElementById("resetCopiedMsg");
  const btnWa = document.getElementById("btnKirimWaReset");
  const btnSalin = document.getElementById("btnSalinReset");

  if (!btnOpen || !modal) return;

  btnOpen.addEventListener("click", function (e) {
    e.preventDefault();
    if (errMsg) errMsg.style.display = "none";
    if (copiedMsg) copiedMsg.style.display = "none";
    modal.style.display = "flex";
  });

  if (btnClose) {
    btnClose.addEventListener("click", function () {
      modal.style.display = "none";
    });
  }

  modal.addEventListener("click", function (e) {
    if (e.target === modal) modal.style.display = "none";
  });

  function buildPesan() {
    const idVal = (inputIdentitas ? inputIdentitas.value : "").trim();
    const hpVal = (inputNoHp ? inputNoHp.value : "").trim();
    if (!idVal || !hpVal) {
      if (errMsg) errMsg.style.display = "block";
      if (copiedMsg) copiedMsg.style.display = "none";
      return null;
    }
    if (errMsg) errMsg.style.display = "none";
    return (
      "Halo Petugas Bank Sampah C4, saya lupa password akun nasabah.\n\n" +
      "• Kode/Username/Email: " + idVal + "\n" +
      "• No. HP Terdaftar: " + hpVal + "\n\n" +
      "Mohon bantuannya untuk verifikasi dan reset password akun saya. Terima kasih."
    );
  }

  if (btnWa) {
    btnWa.addEventListener("click", function () {
      const pesan = buildPesan();
      if (!pesan) return;
      window.open("https://wa.me/" + WA_PETUGAS + "?text=" + encodeURIComponent(pesan), "_blank", "noopener");
    });
  }

  if (btnSalin) {
    btnSalin.addEventListener("click", async function () {
      const pesan = buildPesan();
      if (!pesan) return;
      try {
        await navigator.clipboard.writeText(pesan);
        if (copiedMsg) copiedMsg.style.display = "block";
      } catch (e) {
        alert(pesan);
      }
    });
  }
});

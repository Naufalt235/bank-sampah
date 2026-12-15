// LOGIN
function handleLogin(event) {
    event.preventDefault(); // Mencegah form reload

    const role = document.getElementById('role').value;
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;

    // Simulasi Validasi
    if (username && password) {
        // Simpan role di localStorage
        localStorage.setItem('role', role);
        localStorage.setItem('username', username);

        alert(`Login Berhasil sebagai ${role.toUpperCase()}!`);
        
        // Redirect ke halaman dashboard
        window.location.href = 'dashboard.html';
    } else {
        alert("Username dan Password wajib diisi!");
    }
}

// LOGOUT
function handleLogout() {
    localStorage.removeItem('role');
    localStorage.removeItem('username');
    window.location.href = 'index.html';
}

// SIMULASI PENARIKAN (NASABAH)
function validasiTarik() {
    const inputTarik = document.getElementById('inputTarik');
    const btnTarik = document.getElementById('btnTarik');
    const errorTarik = document.getElementById('errorTarik');
    
    // saldo saat ini adalah 150.000 
    const saldoSaatIni = 150000; 
    const nominalTarik = parseFloat(inputTarik.value) || 0;

    // Penarikan tidak boleh > saldo & tidak boleh <= 0
    if (nominalTarik > saldoSaatIni) {
        errorTarik.classList.remove('hidden');
        errorTarik.innerText = "Gagal: Penarikan tidak boleh melebihi saldo tersedia!";
        btnTarik.disabled = true;
    } else if (nominalTarik <= 0) {
        errorTarik.classList.remove('hidden');
        errorTarik.innerText = "Gagal: Nominal penarikan harus lebih dari 0!";
        btnTarik.disabled = true;
    } else {
        errorTarik.classList.add('hidden');
        btnTarik.disabled = false;
    }
}
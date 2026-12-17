const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const helmet = require('helmet');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'RahasiaJwtBankSampahC4_2026_SecureKey!';

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '5mb' }));

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'db',
    user: process.env.DB_USER || 'banksampah_user',
    password: process.env.DB_PASSWORD || 'UserBankSampah2026!',
    database: process.env.DB_NAME || 'bank_sampah_db',
    allowPublicKeyRetrieval: true,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

function getWaktuSekarang() {
    const now = new Date();
    return now.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta'
    });
}

async function ensureDefaultPetugas() {
    try {
        const [rows] = await pool.query('SELECT id FROM petugas WHERE username = ?', ['admin']);
        if (rows.length === 0) {
            const hash = await bcrypt.hash('admin', 10);
            await pool.query(
                'INSERT INTO petugas (username, password_hash, nama) VALUES (?, ?, ?)',
                ['admin', hash, 'Petugas Admin']
            );
            console.log('Akun default petugas (admin) berhasil dibuat.');
        }
    } catch (err) {
        console.error('Gagal inisialisasi petugas default:', err.message);
    }
}

function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Token autentikasi tidak ditemukan.' });

    try {
        req.user = jwt.verify(token, JWT_SECRET);
        next();
    } catch {
        return res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir.' });
    }
}

function requireRole(role) {
    return (req, res, next) => {
        if (!req.user || req.user.role !== role) {
            return res.status(403).json({ error: 'Akses ditolak untuk peran ini.' });
        }
        next();
    };
}

// ==================== HEALTH CHECK ====================
app.get('/api/health', async (req, res) => {
    try {
        await pool.query('SELECT 1');
        res.json({ status: 'ok', database: 'connected' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

// ==================== AUTH ====================
app.post('/api/auth/register', async (req, res) => {
    const { nama, email, hp, alamat, username, password } = req.body;
    if (!nama || !email || !hp || !alamat || !username || !password) {
        return res.status(400).json({ error: 'Semua kolom wajib diisi.' });
    }

    const emailClean = email.trim().toLowerCase();
    const usernameClean = username.trim();
    const hpClean = hp.trim();

    try {
        const [dupUser] = await pool.query('SELECT id FROM nasabah WHERE LOWER(username) = LOWER(?)', [usernameClean]);
        if (dupUser.length > 0) return res.status(409).json({ error: 'Username sudah digunakan, silakan pilih yang lain!' });

        const [dupEmail] = await pool.query('SELECT id FROM nasabah WHERE LOWER(email) = ?', [emailClean]);
        if (dupEmail.length > 0) return res.status(409).json({ error: 'Email sudah terdaftar, silakan gunakan email lain!' });

        const [dupHp] = await pool.query('SELECT id FROM nasabah WHERE hp = ?', [hpClean]);
        if (dupHp.length > 0) return res.status(409).json({ error: 'Nomor HP sudah terdaftar, silakan gunakan nomor lain!' });

        const [maxRows] = await pool.query('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM nasabah');
        const nextId = maxRows[0].nextId;
        const now = new Date();
        const newKode = `BS-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${String(nextId).padStart(4, '0')}`;
        const tglDaftar = now.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
        const passwordHash = await bcrypt.hash(password, 10);

        await pool.query(
            'INSERT INTO nasabah (kode, username, password_hash, nama, email, hp, alamat, saldo, tgl_daftar) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)',
            [newKode, usernameClean, passwordHash, nama.trim(), emailClean, hpClean, alamat.trim(), tglDaftar]
        );

        res.status(201).json({
            message: 'Pendaftaran berhasil',
            nasabah: {
                kode: newKode,
                username: usernameClean,
                nama: nama.trim(),
                email: emailClean,
                hp: hpClean,
                alamat: alamat.trim(),
                saldo: 0,
                tglDaftar
            }
        });
    } catch (err) {
        res.status(500).json({ error: 'Terjadi kesalahan server: ' + err.message });
    }
});

app.post('/api/auth/login', async (req, res) => {
    const { role, identifier, password } = req.body;
    if (!role || !identifier || !password) {
        return res.status(400).json({ error: 'Peran, identitas login, dan password wajib diisi.' });
    }

    try {
        if (role === 'petugas') {
            const [rows] = await pool.query('SELECT * FROM petugas WHERE username = ?', [identifier.trim()]);
            if (rows.length === 0) return res.status(401).json({ error: 'Username atau Password Petugas salah!' });

            const petugas = rows[0];
            const valid = await bcrypt.compare(password, petugas.password_hash);
            if (!valid) return res.status(401).json({ error: 'Username atau Password Petugas salah!' });

            const token = jwt.sign(
                { id: petugas.id, role: 'petugas', username: petugas.username, nama: petugas.nama },
                JWT_SECRET,
                { expiresIn: '12h' }
            );
            return res.json({
                token,
                role: 'petugas',
                user: { id: petugas.id, username: petugas.username, nama: petugas.nama }
            });
        }

        const inputLower = identifier.trim().toLowerCase();
        const [rows] = await pool.query(
            'SELECT * FROM nasabah WHERE LOWER(username) = ? OR LOWER(kode) = ? OR LOWER(email) = ?',
            [inputLower, inputLower, inputLower]
        );

        if (rows.length === 0) {
            return res.status(404).json({ error: 'Akun tidak ditemukan!' });
        }

        const nasabah = rows[0];
        const valid = await bcrypt.compare(password, nasabah.password_hash);
        if (!valid) {
            return res.status(401).json({ error: 'Password salah! Silakan coba lagi.' });
        }

        const token = jwt.sign(
            { id: nasabah.id, role: 'nasabah', kode: nasabah.kode, nama: nasabah.nama },
            JWT_SECRET,
            { expiresIn: '12h' }
        );

        return res.json({
            token,
            role: 'nasabah',
            user: {
                id: String(nasabah.id),
                kode: nasabah.kode,
                username: nasabah.username,
                nama: nasabah.nama,
                email: nasabah.email,
                hp: nasabah.hp,
                alamat: nasabah.alamat,
                saldo: Number(nasabah.saldo),
                tglDaftar: nasabah.tgl_daftar
            }
        });
    } catch (err) {
        res.status(500).json({ error: 'Kesalahan server: ' + err.message });
    }
});

// ==================== MASTER SAMPAH ====================
app.get('/api/sampah', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM master_sampah ORDER BY id ASC');
        res.json(rows.map(r => ({
            id: String(r.id),
            kategori: r.kategori,
            nama: r.nama,
            harga: Number(r.harga),
            keterangan: r.keterangan || ''
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/sampah', authMiddleware, requireRole('petugas'), async (req, res) => {
    const { kategori, nama, harga, keterangan } = req.body;
    if (!kategori || !nama || harga === undefined) {
        return res.status(400).json({ error: 'Kategori, nama, dan harga wajib diisi.' });
    }
    try {
        const [result] = await pool.query(
            'INSERT INTO master_sampah (kategori, nama, harga, keterangan) VALUES (?, ?, ?, ?)',
            [kategori.trim(), nama.trim(), Number(harga), (keterangan || '').trim()]
        );
        res.status(201).json({ id: String(result.insertId), message: 'Data sampah ditambahkan.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/sampah/:id', authMiddleware, requireRole('petugas'), async (req, res) => {
    const { kategori, nama, harga, keterangan } = req.body;
    try {
        await pool.query(
            'UPDATE master_sampah SET kategori = ?, nama = ?, harga = ?, keterangan = ? WHERE id = ?',
            [kategori.trim(), nama.trim(), Number(harga), (keterangan || '').trim(), req.params.id]
        );
        res.json({ message: 'Data sampah diperbarui.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/sampah/:id', authMiddleware, requireRole('petugas'), async (req, res) => {
    try {
        await pool.query('DELETE FROM master_sampah WHERE id = ?', [req.params.id]);
        res.json({ message: 'Data sampah dihapus.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==================== NASABAH ====================
app.get('/api/nasabah', authMiddleware, requireRole('petugas'), async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM nasabah ORDER BY id ASC');
        res.json(rows.map(n => ({
            id: String(n.id),
            kode: n.kode,
            username: n.username,
            nama: n.nama,
            email: n.email,
            hp: n.hp,
            alamat: n.alamat,
            avatar: n.avatar || null,
            saldo: Number(n.saldo),
            tglDaftar: n.tgl_daftar
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/nasabah/me', authMiddleware, requireRole('nasabah'), async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM nasabah WHERE kode = ?', [req.user.kode]);
        if (rows.length === 0) return res.status(404).json({ error: 'Nasabah tidak ditemukan.' });
        const n = rows[0];
        res.json({
            id: String(n.id),
            kode: n.kode,
            username: n.username,
            nama: n.nama,
            email: n.email,
            hp: n.hp,
            alamat: n.alamat,
            avatar: n.avatar || null,
            saldo: Number(n.saldo),
            tglDaftar: n.tgl_daftar
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

async function ensureNasabahAvatarColumn() {
    try {
        await pool.query("ALTER TABLE nasabah ADD COLUMN avatar LONGTEXT NULL");
    } catch (err) {
        if (err && err.code !== 'ER_DUP_FIELDNAME') {
            console.warn("Cek kolom avatar nasabah:", err.message);
        }
    }
}

app.put('/api/nasabah/me', authMiddleware, requireRole('nasabah'), async (req, res) => {
    const { nama, alamat, avatar } = req.body;
    if (!nama || !alamat) return res.status(400).json({ error: 'Nama dan alamat wajib diisi.' });
    try {
        await ensureNasabahAvatarColumn();
        if (typeof avatar === 'string') {
            if (avatar.startsWith('data:image/')) {
                await pool.query(
                    'UPDATE nasabah SET nama = ?, alamat = ?, avatar = ? WHERE kode = ?',
                    [nama.trim(), alamat.trim(), avatar, req.user.kode]
                );
            } else if (avatar === '') {
                await pool.query(
                    'UPDATE nasabah SET nama = ?, alamat = ?, avatar = NULL WHERE kode = ?',
                    [nama.trim(), alamat.trim(), req.user.kode]
                );
            } else {
                await pool.query(
                    'UPDATE nasabah SET nama = ?, alamat = ? WHERE kode = ?',
                    [nama.trim(), alamat.trim(), req.user.kode]
                );
            }
        } else {
            await pool.query(
                'UPDATE nasabah SET nama = ?, alamat = ? WHERE kode = ?',
                [nama.trim(), alamat.trim(), req.user.kode]
            );
        }
        res.json({ message: 'Profil berhasil diperbarui!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/nasabah', authMiddleware, requireRole('petugas'), async (req, res) => {
    const { kode, nama, username, password, email, hp, alamat } = req.body;
    if (!kode || !nama || !username || !password || !email || !hp || !alamat) {
        return res.status(400).json({ error: 'Semua kolom wajib diisi.' });
    }
    try {
        const [dup] = await pool.query(
            'SELECT id FROM nasabah WHERE kode = ? OR LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?) OR hp = ?',
            [kode.trim(), username.trim(), email.trim(), hp.trim()]
        );
        if (dup.length > 0) return res.status(409).json({ error: 'Kode, Username, Email, atau No. HP sudah terdaftar!' });

        const passwordHash = await bcrypt.hash(password, 10);
        const tglDaftar = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
        await pool.query(
            'INSERT INTO nasabah (kode, username, password_hash, nama, email, hp, alamat, saldo, tgl_daftar) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)',
            [kode.trim(), username.trim(), passwordHash, nama.trim(), email.trim().toLowerCase(), hp.trim(), alamat.trim(), tglDaftar]
        );
        res.status(201).json({ message: 'Nasabah berhasil ditambahkan!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/nasabah/:oldKode', authMiddleware, requireRole('petugas'), async (req, res) => {
    const { oldKode } = req.params;
    const { kode, nama, username, password, email, hp, alamat } = req.body;
    try {
        const [existing] = await pool.query('SELECT * FROM nasabah WHERE kode = ?', [oldKode]);
        if (existing.length === 0) return res.status(404).json({ error: 'Nasabah tidak ditemukan.' });

        const [dup] = await pool.query(
            'SELECT id FROM nasabah WHERE (kode = ? OR LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)) AND kode != ?',
            [kode.trim(), username.trim(), email.trim(), oldKode]
        );
        if (dup.length > 0) return res.status(409).json({ error: 'Kode, Username, atau Email sudah dipakai nasabah lain!' });

        let passwordHash = existing[0].password_hash;
        if (password && password.trim() !== '' && !password.includes('•')) {
            passwordHash = await bcrypt.hash(password, 10);
        }

        await pool.query(
            'UPDATE nasabah SET kode = ?, nama = ?, username = ?, password_hash = ?, email = ?, hp = ?, alamat = ? WHERE kode = ?',
            [kode.trim(), nama.trim(), username.trim(), passwordHash, email.trim().toLowerCase(), hp.trim(), alamat.trim(), oldKode]
        );
        res.json({ message: 'Data nasabah berhasil diperbarui!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/nasabah/:kode', authMiddleware, requireRole('petugas'), async (req, res) => {
    try {
        await pool.query('DELETE FROM nasabah WHERE kode = ?', [req.params.kode]);
        res.json({ message: 'Nasabah dihapus.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==================== SETORAN SAMPAH (TRANSAKSI ATOMIK) ====================
app.get('/api/setoran', authMiddleware, requireRole('petugas'), async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM setoran ORDER BY id DESC');
        res.json(rows.map(s => ({
            id: String(s.id),
            waktu: s.waktu,
            nasabahKode: s.nasabah_kode,
            nasabahNama: s.nasabah_nama,
            totalBerat: Number(s.total_berat),
            totalNominal: Number(s.total_nominal),
            teller: s.teller
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/setoran', authMiddleware, async (req, res) => {
    const targetKode = req.user.role === 'nasabah' ? req.user.kode : req.body.nasabahKode;
    const items = req.body.items || [];
    const teller = req.user.role === 'nasabah' ? 'Mandiri (Nasabah)' : 'Petugas Admin';

    if (!targetKode || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Pilih jenis sampah dan masukkan berat terlebih dahulu!' });
    }

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const [nasabahRows] = await conn.query('SELECT * FROM nasabah WHERE kode = ? FOR UPDATE', [targetKode]);
        if (nasabahRows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ error: 'Nasabah tidak ditemukan.' });
        }
        const nasabah = nasabahRows[0];

        let totalBerat = 0;
        let totalNominal = 0;
        const rincian = [];

        for (const item of items) {
            const berat = parseFloat(item.berat) || 0;
            if (berat <= 0 || !item.sampahId) continue;

            const [sampahRows] = await conn.query('SELECT * FROM master_sampah WHERE id = ?', [item.sampahId]);
            if (sampahRows.length === 0) continue;

            const sampah = sampahRows[0];
            const subtotal = Number(sampah.harga) * berat;
            totalBerat += berat;
            totalNominal += subtotal;
            rincian.push(`${sampah.nama} (${berat} Kg)`);
        }

        if (totalNominal <= 0 || totalBerat <= 0) {
            await conn.rollback();
            return res.status(400).json({ error: 'Data berat atau jenis sampah tidak valid.' });
        }

        const waktu = getWaktuSekarang();
        const sisaSaldo = Number(nasabah.saldo) + totalNominal;

        await conn.query('UPDATE nasabah SET saldo = ? WHERE kode = ?', [sisaSaldo, targetKode]);
        await conn.query(
            'INSERT INTO setoran (waktu, nasabah_kode, nasabah_nama, total_berat, total_nominal, teller) VALUES (?, ?, ?, ?, ?, ?)',
            [waktu, targetKode, nasabah.nama, totalBerat, totalNominal, teller]
        );
        await conn.query(
            'INSERT INTO transaksi (nasabah_kode, waktu, jenis, keterangan, nominal, is_pemasukan) VALUES (?, ?, ?, ?, ?, 1)',
            [targetKode, waktu, 'Setoran', rincian.join(', '), totalNominal]
        );

        await conn.commit();
        res.status(201).json({
            message: 'Setoran berhasil dicatat!',
            totalBerat,
            totalNominal,
            sisaSaldo,
            waktu
        });
    } catch (err) {
        await conn.rollback();
        res.status(500).json({ error: err.message });
    } finally {
        conn.release();
    }
});

// ==================== PENARIKAN SALDO (TRANSAKSI ATOMIK) ====================
app.post('/api/penarikan', authMiddleware, requireRole('nasabah'), async (req, res) => {
    const nominal = parseFloat(req.body.nominal) || 0;
    if (nominal < 10000) return res.status(400).json({ error: 'Minimal penarikan adalah Rp 10.000!' });
    if (nominal % 5000 !== 0) return res.status(400).json({ error: 'Penarikan harus kelipatan Rp 5.000!' });

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const [rows] = await conn.query('SELECT saldo FROM nasabah WHERE kode = ? FOR UPDATE', [req.user.kode]);
        if (rows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ error: 'Nasabah tidak ditemukan.' });
        }

        const saldoSaatIni = Number(rows[0].saldo);
        if (nominal > saldoSaatIni) {
            await conn.rollback();
            return res.status(400).json({ error: 'Penarikan tidak boleh melebihi saldo tersedia!' });
        }

        const sisaSaldo = saldoSaatIni - nominal;
        const waktu = getWaktuSekarang();

        await conn.query('UPDATE nasabah SET saldo = ? WHERE kode = ?', [sisaSaldo, req.user.kode]);
        await conn.query(
            'INSERT INTO transaksi (nasabah_kode, waktu, jenis, keterangan, nominal, is_pemasukan) VALUES (?, ?, ?, ?, ?, 0)',
            [req.user.kode, waktu, 'Penarikan', 'Tarik Tunai', nominal]
        );

        await conn.commit();
        res.status(201).json({ message: 'Penarikan berhasil!', nominal, sisaSaldo, waktu });
    } catch (err) {
        await conn.rollback();
        res.status(500).json({ error: err.message });
    } finally {
        conn.release();
    }
});

// ==================== RIWAYAT TRANSAKSI ====================
app.get('/api/transaksi', authMiddleware, async (req, res) => {
    try {
        if (req.user.role === 'nasabah') {
            const [rows] = await pool.query(
                'SELECT * FROM transaksi WHERE nasabah_kode = ? ORDER BY id ASC',
                [req.user.kode]
            );
            return res.json(rows.map(r => ({
                id: String(r.id),
                waktu: r.waktu,
                jenis: r.jenis,
                keterangan: r.keterangan,
                nominal: Number(r.nominal),
                isPemasukan: Boolean(r.is_pemasukan)
            })));
        }

        const [rows] = await pool.query(
            `SELECT t.*, n.nama AS nasabah_nama
             FROM transaksi t
             JOIN nasabah n ON t.nasabah_kode = n.kode
             ORDER BY t.id DESC`
        );
        res.json(rows.map(r => ({
            id: String(r.id),
            nasabahKode: r.nasabah_kode,
            nasabahNama: r.nasabah_nama,
            waktu: r.waktu,
            jenis: r.jenis,
            keterangan: r.keterangan,
            nominal: Number(r.nominal),
            isPemasukan: Boolean(r.is_pemasukan)
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==================== PENGAJUAN PERUBAHAN DATA ====================
app.get('/api/pengajuan', authMiddleware, async (req, res) => {
    try {
        const query = req.user.role === 'nasabah'
            ? 'SELECT * FROM pengajuan WHERE nasabah_kode = ? ORDER BY id ASC'
            : 'SELECT * FROM pengajuan ORDER BY id ASC';
        const params = req.user.role === 'nasabah' ? [req.user.kode] : [];
        const [rows] = await pool.query(query, params);
        res.json(rows.map(p => ({
            id: String(p.id),
            waktu: p.waktu,
            nasabahKode: p.nasabah_kode,
            nasabahNama: p.nasabah_nama,
            jenis: p.jenis,
            dataLama: p.data_lama,
            dataBaru: p.data_baru,
            status: p.status
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/pengajuan', authMiddleware, requireRole('nasabah'), async (req, res) => {
    const { jenis, dataBaru } = req.body;
    if (!jenis || !dataBaru) return res.status(400).json({ error: 'Jenis dan data baru wajib diisi.' });

    try {
        const [pending] = await pool.query(
            "SELECT id FROM pengajuan WHERE nasabah_kode = ? AND jenis = ? AND status = 'Menunggu'",
            [req.user.kode, jenis]
        );
        if (pending.length > 0) {
            return res.status(409).json({ error: `Anda sudah memiliki pengajuan ganti ${jenis} yang sedang menunggu persetujuan.` });
        }

        const [nasabahRows] = await pool.query('SELECT * FROM nasabah WHERE kode = ?', [req.user.kode]);
        if (nasabahRows.length === 0) return res.status(404).json({ error: 'Nasabah tidak ditemukan.' });
        const user = nasabahRows[0];

        const cleanVal = jenis === 'Email' ? dataBaru.trim().toLowerCase() : dataBaru.trim();
        let dataLama = '-';
        let dataBaruDisplay = cleanVal;
        let dataBaruHash = null;

        if (jenis === 'Username') {
            const [dup] = await pool.query('SELECT id FROM nasabah WHERE LOWER(username) = LOWER(?) AND kode != ?', [cleanVal, req.user.kode]);
            if (dup.length > 0) return res.status(409).json({ error: 'Username tersebut sudah dipakai nasabah lain.' });
            dataLama = user.username;
        } else if (jenis === 'Email') {
            const [dup] = await pool.query('SELECT id FROM nasabah WHERE LOWER(email) = ? AND kode != ?', [cleanVal, req.user.kode]);
            if (dup.length > 0) return res.status(409).json({ error: 'Email tersebut sudah dipakai nasabah lain.' });
            dataLama = user.email;
        } else if (jenis === 'No HP') {
            const [dup] = await pool.query('SELECT id FROM nasabah WHERE hp = ? AND kode != ?', [cleanVal, req.user.kode]);
            if (dup.length > 0) return res.status(409).json({ error: 'Nomor HP tersebut sudah dipakai nasabah lain.' });
            dataLama = user.hp;
        } else if (jenis === 'Password') {
            dataLama = '••••••••';
            dataBaruDisplay = '•••••••• (Password Baru)';
            dataBaruHash = await bcrypt.hash(dataBaru, 10);
        }

        await pool.query(
            'INSERT INTO pengajuan (waktu, nasabah_kode, nasabah_nama, jenis, data_lama, data_baru, data_baru_hash, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [getWaktuSekarang(), user.kode, user.nama, jenis, dataLama, dataBaruDisplay, dataBaruHash, 'Menunggu']
        );

        res.status(201).json({ message: 'Pengajuan berhasil dikirim!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/pengajuan/:id/approve', authMiddleware, requireRole('petugas'), async (req, res) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const [rows] = await conn.query("SELECT * FROM pengajuan WHERE id = ? AND status = 'Menunggu' FOR UPDATE", [req.params.id]);
        if (rows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ error: 'Pengajuan tidak ditemukan atau sudah diproses.' });
        }
        const p = rows[0];

        if (p.jenis === 'Username') {
            const [dup] = await conn.query('SELECT id FROM nasabah WHERE LOWER(username) = LOWER(?) AND kode != ?', [p.data_baru, p.nasabah_kode]);
            if (dup.length > 0) { await conn.rollback(); return res.status(409).json({ error: 'Username sudah dipakai nasabah lain!' }); }
            await conn.query('UPDATE nasabah SET username = ? WHERE kode = ?', [p.data_baru, p.nasabah_kode]);
        } else if (p.jenis === 'Email') {
            const [dup] = await conn.query('SELECT id FROM nasabah WHERE LOWER(email) = LOWER(?) AND kode != ?', [p.data_baru, p.nasabah_kode]);
            if (dup.length > 0) { await conn.rollback(); return res.status(409).json({ error: 'Email sudah dipakai nasabah lain!' }); }
            await conn.query('UPDATE nasabah SET email = ? WHERE kode = ?', [p.data_baru, p.nasabah_kode]);
        } else if (p.jenis === 'No HP' || p.jenis === 'HP') {
            const [dup] = await conn.query('SELECT id FROM nasabah WHERE hp = ? AND kode != ?', [p.data_baru, p.nasabah_kode]);
            if (dup.length > 0) { await conn.rollback(); return res.status(409).json({ error: 'Nomor HP sudah dipakai nasabah lain!' }); }
            await conn.query('UPDATE nasabah SET hp = ? WHERE kode = ?', [p.data_baru, p.nasabah_kode]);
        } else if (p.jenis === 'Password') {
            await conn.query('UPDATE nasabah SET password_hash = ? WHERE kode = ?', [p.data_baru_hash, p.nasabah_kode]);
        }

        await conn.query("UPDATE pengajuan SET status = 'Disetujui' WHERE id = ?", [p.id]);
        await conn.commit();
        res.json({ message: 'Pengajuan disetujui!' });
    } catch (err) {
        await conn.rollback();
        res.status(500).json({ error: err.message });
    } finally {
        conn.release();
    }
});

app.put('/api/pengajuan/:id/reject', authMiddleware, requireRole('petugas'), async (req, res) => {
    try {
        await pool.query("UPDATE pengajuan SET status = 'Ditolak' WHERE id = ?", [req.params.id]);
        res.json({ message: 'Pengajuan ditolak.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==================== LAPORAN BUG / KOMPLAIN ====================
app.get('/api/laporan', authMiddleware, async (req, res) => {
    try {
        const query = req.user.role === 'nasabah'
            ? 'SELECT * FROM laporan WHERE nasabah_kode = ? ORDER BY id DESC'
            : 'SELECT * FROM laporan ORDER BY id DESC';
        const params = req.user.role === 'nasabah' ? [req.user.kode] : [];
        const [rows] = await pool.query(query, params);
        res.json(rows.map(l => ({
            id: String(l.id),
            waktu: l.waktu,
            nasabahKode: l.nasabah_kode,
            nasabahNama: l.nasabah_nama,
            subjek: l.subjek,
            pesan: l.pesan,
            status: l.status
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/laporan', authMiddleware, requireRole('nasabah'), async (req, res) => {
    const { subjek, pesan } = req.body;
    if (!subjek || !pesan) return res.status(400).json({ error: 'Subjek dan detail masalah wajib diisi.' });
    try {
        await pool.query(
            'INSERT INTO laporan (waktu, nasabah_kode, nasabah_nama, subjek, pesan, status) VALUES (?, ?, ?, ?, ?, ?)',
            [getWaktuSekarang(), req.user.kode, req.user.nama, subjek.trim(), pesan.trim(), 'Menunggu']
        );
        res.status(201).json({ message: 'Laporan berhasil dikirim!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/laporan/:id/selesai', authMiddleware, requireRole('petugas'), async (req, res) => {
    try {
        await pool.query("UPDATE laporan SET status = 'Selesai' WHERE id = ?", [req.params.id]);
        res.json({ message: 'Laporan ditandai selesai.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/laporan/:id', authMiddleware, requireRole('petugas'), async (req, res) => {
    try {
        await pool.query('DELETE FROM laporan WHERE id = ?', [req.params.id]);
        res.json({ message: 'Laporan dihapus.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==================== PEMBERITAHUAN / NOTIFIKASI ====================
app.get('/api/pemberitahuan', authMiddleware, async (req, res) => {
    try {
        if (req.user.role === 'nasabah') {
            const [rows] = await pool.query(
                `SELECT p.*, (pr.pemberitahuan_id IS NOT NULL) AS is_read
                 FROM pemberitahuan p
                 LEFT JOIN pemberitahuan_read pr
                   ON p.id = pr.pemberitahuan_id AND pr.nasabah_kode = ?
                 WHERE p.target = 'semua' OR p.nasabah_kode = ?
                 ORDER BY p.id DESC`,
                [req.user.kode, req.user.kode]
            );
            return res.json(rows.map(p => ({
                id: String(p.id),
                waktu: p.waktu,
                target: p.target,
                nasabahKode: p.nasabah_kode,
                judul: p.judul,
                pesan: p.pesan,
                isRead: Boolean(p.is_read)
            })));
        }

        const [rows] = await pool.query('SELECT * FROM pemberitahuan ORDER BY id DESC');
        res.json(rows.map(p => ({
            id: String(p.id),
            waktu: p.waktu,
            target: p.target,
            nasabahKode: p.nasabah_kode,
            judul: p.judul,
            pesan: p.pesan
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/pemberitahuan/read', authMiddleware, requireRole('nasabah'), async (req, res) => {
    try {
        await pool.query(
            `INSERT IGNORE INTO pemberitahuan_read (nasabah_kode, pemberitahuan_id)
             SELECT ?, id FROM pemberitahuan WHERE target = 'semua' OR nasabah_kode = ?`,
            [req.user.kode, req.user.kode]
        );
        res.json({ message: 'Semua pemberitahuan ditandai dibaca.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/pemberitahuan', authMiddleware, requireRole('petugas'), async (req, res) => {
    const { target, nasabahKode, judul, pesan } = req.body;
    if (!judul || !pesan) return res.status(400).json({ error: 'Judul dan pesan wajib diisi.' });
    try {
        await pool.query(
            'INSERT INTO pemberitahuan (waktu, target, nasabah_kode, judul, pesan) VALUES (?, ?, ?, ?, ?)',
            [getWaktuSekarang(), target, target === 'tertentu' ? nasabahKode : null, judul.trim(), pesan.trim()]
        );
        res.status(201).json({ message: 'Pemberitahuan berhasil dikirim!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/pemberitahuan/:id', authMiddleware, requireRole('petugas'), async (req, res) => {
    try {
        await pool.query('DELETE FROM pemberitahuan WHERE id = ?', [req.params.id]);
        res.json({ message: 'Pemberitahuan dihapus.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.listen(PORT, async () => {
    await ensureDefaultPetugas();
    console.log(`Bank Sampah Backend berjalan di port ${PORT}`);
});

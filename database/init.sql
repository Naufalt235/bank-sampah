CREATE DATABASE IF NOT EXISTS bank_sampah_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE bank_sampah_db;

CREATE TABLE IF NOT EXISTS petugas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    nama VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS nasabah (
    id INT AUTO_INCREMENT PRIMARY KEY,
    kode VARCHAR(30) NOT NULL UNIQUE,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    nama VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    hp VARCHAR(25) NOT NULL UNIQUE,
    alamat TEXT NOT NULL,
    saldo DECIMAL(15,2) NOT NULL DEFAULT 0,
    tgl_daftar VARCHAR(30) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS master_sampah (
    id INT AUTO_INCREMENT PRIMARY KEY,
    kategori VARCHAR(50) NOT NULL,
    nama VARCHAR(100) NOT NULL,
    harga DECIMAL(12,2) NOT NULL,
    keterangan VARCHAR(255) DEFAULT ''
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS setoran (
    id INT AUTO_INCREMENT PRIMARY KEY,
    waktu VARCHAR(50) NOT NULL,
    nasabah_kode VARCHAR(30) NOT NULL,
    nasabah_nama VARCHAR(100) NOT NULL,
    total_berat DECIMAL(10,2) NOT NULL,
    total_nominal DECIMAL(15,2) NOT NULL,
    teller VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_setoran_nasabah FOREIGN KEY (nasabah_kode) REFERENCES nasabah(kode) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS transaksi (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nasabah_kode VARCHAR(30) NOT NULL,
    waktu VARCHAR(50) NOT NULL,
    jenis ENUM('Setoran', 'Penarikan') NOT NULL,
    keterangan TEXT NOT NULL,
    nominal DECIMAL(15,2) NOT NULL,
    is_pemasukan TINYINT(1) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_transaksi_nasabah FOREIGN KEY (nasabah_kode) REFERENCES nasabah(kode) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pengajuan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    waktu VARCHAR(50) NOT NULL,
    nasabah_kode VARCHAR(30) NOT NULL,
    nasabah_nama VARCHAR(100) NOT NULL,
    jenis VARCHAR(30) NOT NULL,
    data_lama VARCHAR(255) NOT NULL,
    data_baru VARCHAR(255) NOT NULL,
    data_baru_hash VARCHAR(255) NULL,
    status ENUM('Menunggu', 'Disetujui', 'Ditolak') NOT NULL DEFAULT 'Menunggu',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pengajuan_nasabah FOREIGN KEY (nasabah_kode) REFERENCES nasabah(kode) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS laporan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    waktu VARCHAR(50) NOT NULL,
    nasabah_kode VARCHAR(30) NOT NULL,
    nasabah_nama VARCHAR(100) NOT NULL,
    subjek VARCHAR(100) NOT NULL,
    pesan TEXT NOT NULL,
    status ENUM('Menunggu', 'Selesai') NOT NULL DEFAULT 'Menunggu',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_laporan_nasabah FOREIGN KEY (nasabah_kode) REFERENCES nasabah(kode) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pemberitahuan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    waktu VARCHAR(50) NOT NULL,
    target ENUM('semua', 'tertentu') NOT NULL,
    nasabah_kode VARCHAR(30) NULL,
    judul VARCHAR(150) NOT NULL,
    pesan TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pemberitahuan_read (
    nasabah_kode VARCHAR(30) NOT NULL,
    pemberitahuan_id INT NOT NULL,
    PRIMARY KEY (nasabah_kode, pemberitahuan_id),
    CONSTRAINT fk_read_nasabah FOREIGN KEY (nasabah_kode) REFERENCES nasabah(kode) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_read_notif FOREIGN KEY (pemberitahuan_id) REFERENCES pemberitahuan(id) ON DELETE CASCADE
) ENGINE=InnoDB;

INSERT INTO master_sampah (kategori, nama, harga, keterangan) VALUES
('Plastik', 'Botol Plastik PET', 4000, 'Bersih, tanpa label'),
('Plastik', 'Gelas Plastik', 3000, 'Bersih'),
('Kertas', 'Kardus', 2500, 'Kering'),
('Kertas', 'Kertas HVS', 2000, 'Kering'),
('Logam', 'Kaleng Aluminium', 12000, 'Bersih'),
('Logam', 'Besi', 5000, 'Bersih'),
('Organik', 'Sisa Makanan', 1000, 'Kompos');

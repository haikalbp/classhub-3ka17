const bcrypt = require('bcryptjs');
const pool = require('./config/db');

async function setup() {
  const hash = await bcrypt.hash('3ka17jaya', 10);
  await pool.query(`
    DROP TABLE IF EXISTS log_aktivitas, materi_kuliah, pengumuman, tugas_kelas, jadwal_kuliah, users, mahasiswa, mata_kuliah CASCADE;

    CREATE TABLE mata_kuliah (
        id SERIAL PRIMARY KEY,
        nama VARCHAR(100) UNIQUE NOT NULL
    );

    CREATE TABLE mahasiswa (
        id SERIAL PRIMARY KEY,
        npm VARCHAR(8) UNIQUE NOT NULL,
        nama_lengkap VARCHAR(100) NOT NULL,
        status_mahasiswa VARCHAR(20) NOT NULL DEFAULT 'Aktif' CHECK (status_mahasiswa IN ('Aktif', 'Cuti', 'Non-Aktif'))
    );

    CREATE TABLE users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        nama_lengkap VARCHAR(100) NOT NULL,
        npm VARCHAR(8) UNIQUE REFERENCES mahasiswa(npm) ON UPDATE CASCADE ON DELETE SET NULL,
        peran VARCHAR(20) NOT NULL DEFAULT 'anggota' CHECK (peran IN ('admin', 'anggota')),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE jadwal_kuliah (
        id SERIAL PRIMARY KEY,
        mata_kuliah_id INT NOT NULL REFERENCES mata_kuliah(id) ON DELETE CASCADE,
        hari VARCHAR(10) NOT NULL CHECK (hari IN ('Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu')),
        jam_mulai TIME NOT NULL,
        jam_selesai TIME NOT NULL,
        dosen VARCHAR(100),
        ruangan VARCHAR(50),
        keterangan VARCHAR(100),
        CHECK (jam_selesai > jam_mulai)
    );

    CREATE TABLE tugas_kelas (
        id SERIAL PRIMARY KEY,
        mata_kuliah_id INT NOT NULL REFERENCES mata_kuliah(id) ON DELETE CASCADE,
        judul_tugas VARCHAR(150) NOT NULL,
        deskripsi TEXT,
        deadline TIMESTAMP NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif', 'Selesai')),
        dibuat_oleh INT REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE pengumuman (
        id SERIAL PRIMARY KEY,
        judul VARCHAR(150) NOT NULL,
        isi_pengumuman TEXT NOT NULL,
        tanggal_dibuat TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        dibuat_oleh INT REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE materi_kuliah (
        id SERIAL PRIMARY KEY,
        mata_kuliah_id INT NOT NULL REFERENCES mata_kuliah(id) ON DELETE CASCADE,
        judul_materi VARCHAR(150) NOT NULL,
        gdrive_url TEXT NOT NULL,
        gdrive_file_id VARCHAR(120),
        diunggah_oleh INT REFERENCES users(id) ON DELETE SET NULL,
        diunggah_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE log_aktivitas (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id) ON DELETE SET NULL,
        aksi VARCHAR(255) NOT NULL,
        waktu TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    INSERT INTO mata_kuliah (nama) VALUES
    ('Pemrograman Berbasis Web'), ('Metode Penelitian'), ('Pengantar Sains Data'),
    ('Interaksi Manusia Komputer'), ('Sistem Keamanan Teknologi Informasi'),
    ('Graf dan Analisis Algoritma'), ('Konsep Data Mining'), ('Jejaring Sosial dan Konten Kreatif');

    INSERT INTO mahasiswa (npm, nama_lengkap, status_mahasiswa) VALUES
    ('10124007', 'Abi Najwan Nikantio', 'Aktif'),
    ('10124461', 'Fathan Arrizky Casillas', 'Aktif'),
    ('12345680', 'Haikal Budi Putra', 'Aktif'),
    ('10124672', 'Lauren Hanifah Almutawaqilah', 'Aktif'),
    ('10124898', 'Muhammad Kahfi', 'Aktif'),
    ('11124080', 'Ombun Abinaya Hutagalung', 'Aktif');
  `);

  await pool.query(
    `INSERT INTO users (username, password, nama_lengkap, npm, peran) VALUES
    ('lauren.admin', $1, 'Lauren Hanifah Almutawaqilah', '10124672', 'admin'),
    ('abi.admin',    $1, 'Abi Najwan Nikantio',          '10124007', 'admin'),
    ('kahfi.3ka17',  $1, 'Muhammad Kahfi',               '10124898', 'anggota'),
    ('fathan.3ka17', $1, 'Fathan Arrizky Casillas',      '10124461', 'anggota'),
    ('haikal.3ka17', $1, 'Haikal Budi Putra',            '12345680', 'anggota'),
    ('ombun.3ka17',  $1, 'Ombun Abinaya Hutagalung',     '11124080', 'anggota')`,
    [hash]
  );

  console.log('DATABASE SIAP DIGUNAKAN!');
  process.exit(0);
}

setup().catch(e => { console.error(e); process.exit(1); });

const bcrypt = require('bcryptjs');
const pool = require('./config/db');

/**
 * Inisialisasi skema dan data awal secara idempoten (aman dijalankan berulang kali di cloud).
 * Tidak menghapus data yang sudah ada.
 */
async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS mata_kuliah (
      id SERIAL PRIMARY KEY,
      nama VARCHAR(100) UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mahasiswa (
      id SERIAL PRIMARY KEY,
      npm VARCHAR(8) UNIQUE NOT NULL,
      nama_lengkap VARCHAR(100) NOT NULL,
      status_mahasiswa VARCHAR(20) NOT NULL DEFAULT 'Aktif'
        CHECK (status_mahasiswa IN ('Aktif', 'Cuti', 'Non-Aktif'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      nama_lengkap VARCHAR(100) NOT NULL,
      npm VARCHAR(8) UNIQUE REFERENCES mahasiswa(npm) ON UPDATE CASCADE ON DELETE SET NULL,
      peran VARCHAR(20) NOT NULL DEFAULT 'anggota' CHECK (peran IN ('admin', 'anggota')),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS jadwal_kuliah (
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

    CREATE TABLE IF NOT EXISTS tugas_kelas (
      id SERIAL PRIMARY KEY,
      mata_kuliah_id INT NOT NULL REFERENCES mata_kuliah(id) ON DELETE CASCADE,
      judul_tugas VARCHAR(150) NOT NULL,
      deskripsi TEXT,
      deadline TIMESTAMP NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif', 'Selesai')),
      dibuat_oleh INT REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS pengumuman (
      id SERIAL PRIMARY KEY,
      judul VARCHAR(150) NOT NULL,
      isi_pengumuman TEXT NOT NULL,
      tanggal_dibuat TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      dibuat_oleh INT REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS materi_kuliah (
      id SERIAL PRIMARY KEY,
      mata_kuliah_id INT NOT NULL REFERENCES mata_kuliah(id) ON DELETE CASCADE,
      judul_materi VARCHAR(150) NOT NULL,
      gdrive_url TEXT NOT NULL,
      gdrive_file_id VARCHAR(120),
      diunggah_oleh INT REFERENCES users(id) ON DELETE SET NULL,
      diunggah_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS log_aktivitas (
      id SERIAL PRIMARY KEY,
      user_id INT REFERENCES users(id) ON DELETE SET NULL,
      aksi VARCHAR(255) NOT NULL,
      waktu TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_jadwal_hari ON jadwal_kuliah(hari, jam_mulai);
    CREATE INDEX IF NOT EXISTS idx_tugas_deadline ON tugas_kelas(deadline);
    CREATE INDEX IF NOT EXISTS idx_pengumuman_tgl ON pengumuman(tanggal_dibuat DESC);

    INSERT INTO mata_kuliah (nama) VALUES
      ('Pemrograman Berbasis Web'),
      ('Metode Penelitian'),
      ('Pengantar Sains Data'),
      ('Interaksi Manusia Komputer'),
      ('Sistem Keamanan Teknologi Informasi'),
      ('Graf dan Analisis Algoritma'),
      ('Konsep Data Mining'),
      ('Jejaring Sosial dan Konten Kreatif')
    ON CONFLICT (nama) DO NOTHING;

    INSERT INTO mahasiswa (npm, nama_lengkap, status_mahasiswa) VALUES
      ('10124007', 'Abi Najwan Nikantio', 'Aktif'),
      ('10124461', 'Fathan Arrizky Casillas', 'Aktif'),
      ('12345680', 'Haikal Budi Putra', 'Aktif'),
      ('10124672', 'Lauren Hanifah Almutawaqilah', 'Aktif'),
      ('10124898', 'Muhammad Kahfi', 'Aktif'),
      ('11124080', 'Ombun Abinaya Hutagalung', 'Aktif')
    ON CONFLICT (npm) DO NOTHING;
  `);

  const hash = await bcrypt.hash(process.env.DEFAULT_USER_PASSWORD || '3ka17jaya', 10);
  await pool.query(
    `INSERT INTO users (username, password, nama_lengkap, npm, peran) VALUES
      ('lauren.admin', $1, 'Lauren Hanifah Almutawaqilah', '10124672', 'admin'),
      ('abi.admin',    $1, 'Abi Najwan Nikantio',          '10124007', 'admin'),
      ('kahfi.3ka17',  $1, 'Muhammad Kahfi',               '10124898', 'anggota'),
      ('fathan.3ka17', $1, 'Fathan Arrizky Casillas',      '10124461', 'anggota'),
      ('haikal.3ka17', $1, 'Haikal Budi Putra',            '12345680', 'anggota'),
      ('ombun.3ka17',  $1, 'Ombun Abinaya Hutagalung',     '11124080', 'anggota')
    ON CONFLICT (username) DO NOTHING`,
    [hash]
  );

  const jadwalCount = await pool.query('SELECT COUNT(*)::int AS total FROM jadwal_kuliah');
  if (jadwalCount.rows[0].total === 0) {
    await pool.query(`
      INSERT INTO jadwal_kuliah (mata_kuliah_id, hari, jam_mulai, jam_selesai, dosen, ruangan, keterangan)
      SELECT mk.id, v.hari, v.jam_mulai::time, v.jam_selesai::time, v.dosen, v.ruangan, v.keterangan
      FROM (VALUES
        ('Pemrograman Berbasis Web',            'Senin',  '09:30', '11:30', 'Rheza Andika',             'E335',   '**'),
        ('Metode Penelitian',                   'Senin',  '11:30', '12:30', 'Puji Rahayu Setyaningsih', 'E335',   NULL),
        ('Pengantar Sains Data',                'Senin',  '15:30', '17:30', NULL,                       'F8-531', 'Python'),
        ('Interaksi Manusia Komputer',          'Rabu',   '07:30', '10:30', 'Febriani',                 'E212',   '*/**'),
        ('Sistem Keamanan Teknologi Informasi', 'Rabu',   '10:30', '13:30', 'Rodiah',                   'E212',   '*'),
        ('Graf dan Analisis Algoritma',         'Rabu',   '14:30', '17:30', 'Ricky Agus Tjiptanata',    'E448',   NULL),
        ('Pemrograman Berbasis Web',            'Kamis',  '09:30', '11:30', NULL,                       'H404',   'PHP'),
        ('Interaksi Manusia Komputer',          'Kamis',  '13:30', '15:30', NULL,                       'F8-423', 'Figma'),
        ('Pengantar Sains Data',                'Sabtu',  '11:30', '13:30', 'I Made Wiryana',           'E347',   '**'),
        ('Konsep Data Mining',                  'Sabtu',  '13:30', '15:30', 'Silvia Harlena',           'E347',   NULL),
        ('Jejaring Sosial dan Konten Kreatif',  'Sabtu',  '15:30', '17:30', 'Novia Fatimah',            'E317',   NULL)
      ) AS v(mata_kuliah, hari, jam_mulai, jam_selesai, dosen, ruangan, keterangan)
      JOIN mata_kuliah mk ON mk.nama = v.mata_kuliah;
    `);
  }

  const tugasCount = await pool.query('SELECT COUNT(*)::int AS total FROM tugas_kelas');
  if (tugasCount.rows[0].total === 0) {
    await pool.query(`
      INSERT INTO tugas_kelas (mata_kuliah_id, judul_tugas, deskripsi, deadline)
      SELECT mk.id, v.judul, v.deskripsi, v.deadline
      FROM (VALUES
        ('Pemrograman Berbasis Web', 'Tugas 1 HTML & CSS', 'Bikin tampilan profil kelas sederhana', (CURRENT_DATE + 7) + TIME '23:59'),
        ('Pengantar Sains Data', 'Latihan Pandas', 'Kerjakan latihan sesuai petunjuk di LMS', (CURRENT_DATE + 12) + TIME '23:59')
      ) AS v(mata_kuliah, judul, deskripsi, deadline)
      JOIN mata_kuliah mk ON mk.nama = v.mata_kuliah;
    `);
  }

  const pengumumanCount = await pool.query('SELECT COUNT(*)::int AS total FROM pengumuman');
  if (pengumumanCount.rows[0].total === 0) {
    await pool.query(`
      INSERT INTO pengumuman (judul, isi_pengumuman)
      VALUES (
        'Matkul Pemrograman Web Minggu Depan Libur',
        'Dosen bersangkutan sedang dinas luar kota, tugas dikumpul via email.'
      );
    `);
  }

  console.log('Inisialisasi database selesai (skema & data awal siap).');
}

if (require.main === module) {
  initDb()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Gagal menginisialisasi database:', err);
      process.exit(1);
    });
}

module.exports = initDb;

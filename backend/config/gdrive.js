const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { google } = require('googleapis');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive'];

/**
 * Ekstrak ID folder dari nilai env yang bisa berupa ID langsung atau URL folder Google Drive.
 */
function extractFolderId(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch) return folderMatch[1];

  const queryIdMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (queryIdMatch) return queryIdMatch[1];

  return trimmed;
}

/**
 * Tentukan path file credentials.json (Service Account).
 */
function resolveCredentialsPath() {
  const customPath =
    process.env.GOOGLE_CREDENTIALS_PATH || process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (customPath && customPath.trim()) {
    const trimmed = customPath.trim();
    return path.isAbsolute(trimmed)
      ? trimmed
      : path.resolve(__dirname, '..', trimmed);
  }
  return path.resolve(__dirname, '..', 'credentials.json');
}

/**
 * Buat klien autentikasi Google Drive:
 * 1. Prioritaskan OAuth2 jika GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, dan GOOGLE_REFRESH_TOKEN diisi di .env.
 * 2. Gunakan Service Account dari backend/credentials.json jika tersedia.
 */
function getDriveAuth() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim();

  if (clientId && clientSecret && refreshToken) {
    const oauth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
      process.env.GOOGLE_REDIRECT_URI?.trim() || 'https://developers.google.com/oauthplayground'
    );
    oauth2Client.setCredentials({ refresh_token: refreshToken });
    return { auth: oauth2Client, mode: 'oauth2', serviceAccountEmail: null };
  }

  const credentialsPath = resolveCredentialsPath();
  if (fs.existsSync(credentialsPath)) {
    let creds;
    try {
      creds = JSON.parse(fs.readFileSync(credentialsPath, 'utf8'));
    } catch (err) {
      const parseErr = new Error(`File credentials.json tidak valid: ${err.message}`);
      parseErr.statusCode = 500;
      throw parseErr;
    }

    if (creds.type !== 'service_account') {
      const typeErr = new Error(
        'File credentials.json bukan bertipe service_account. Gunakan JSON Service Account atau lengkapi GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, dan GOOGLE_REFRESH_TOKEN di backend/.env.'
      );
      typeErr.statusCode = 500;
      throw typeErr;
    }

    if (!creds.client_email || !creds.private_key) {
      const invalidErr = new Error('File credentials.json tidak memiliki client_email atau private_key.');
      invalidErr.statusCode = 500;
      throw invalidErr;
    }

    const auth = new google.auth.JWT({
      email: creds.client_email,
      key: creds.private_key,
      scopes: DRIVE_SCOPES,
    });

    return {
      auth,
      mode: 'service_account',
      serviceAccountEmail: creds.client_email || null,
    };
  }

  const configErr = new Error(
    'Kredensial Google Drive belum dikonfigurasi. Sediakan backend/credentials.json (Service Account) atau isi GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, dan GOOGLE_REFRESH_TOKEN di backend/.env.'
  );
  configErr.statusCode = 500;
  throw configErr;
}

/**
 * Terjemahkan error Google Drive API menjadi pesan yang jelas dan mudah ditindaklanjuti.
 */
function formatDriveError(err, { folderId, serviceAccountEmail, mode }) {
  const apiError = err?.response?.data?.error;
  const reason = apiError?.errors?.[0]?.reason || err?.errors?.[0]?.reason || '';
  const status = err?.code || err?.status || err?.response?.status;
  const rawMessage = apiError?.message || err?.message || 'Kesalahan tidak diketahui dari Google Drive API.';

  if (reason === 'storageQuotaExceeded' || /storage quota/i.test(rawMessage)) {
    return (
      `Service Account (${serviceAccountEmail || 'credentials.json'}) tidak memiliki kuota penyimpanan di My Drive pribadi. ` +
      'Solusi: gunakan folder di Shared Drive (Drive Bersama) pada GOOGLE_DRIVE_FOLDER_ID, atau gunakan autentikasi OAuth2 (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN) di backend/.env.'
    );
  }

  if (status === 404 || reason === 'notFound' || /File not found/i.test(rawMessage)) {
    if (folderId) {
      return (
        `Folder Google Drive (ID: ${folderId}) tidak ditemukan atau belum dibagikan ke ${serviceAccountEmail || 'akun Google Drive'}. ` +
        'Pastikan GOOGLE_DRIVE_FOLDER_ID benar dan folder sudah di-share dengan akses Editor.'
      );
    }
    return 'Target file atau folder di Google Drive tidak ditemukan.';
  }

  if (reason === 'accessNotConfigured' || /has not been used in project|is disabled/i.test(rawMessage)) {
    return 'Google Drive API belum diaktifkan di Google Cloud Console untuk project ini.';
  }

  if (/invalid_grant/i.test(rawMessage)) {
    return 'Token OAuth2 Google Drive tidak valid atau kedaluwarsa (invalid_grant). Perbarui GOOGLE_REFRESH_TOKEN di backend/.env.';
  }

  if (
    status === 403 ||
    reason === 'insufficientFilePermissions' ||
    reason === 'insufficientPermissions'
  ) {
    if (mode === 'service_account' && serviceAccountEmail) {
      return `Izin akses ditolak oleh Google Drive. Pastikan folder tujuan sudah dibagikan sebagai Editor ke ${serviceAccountEmail}.`;
    }
    return `Izin akses ke Google Drive ditolak: ${rawMessage}`;
  }

  return rawMessage;
}

/**
 * Unggah file (objek dari multer memoryStorage) ke Google Drive dan beri izin baca via tautan.
 */
async function uploadToGoogleDrive(fileObject) {
  if (!fileObject || !fileObject.buffer) {
    const fileErr = new Error('File materi tidak valid atau kosong.');
    fileErr.statusCode = 400;
    throw fileErr;
  }

  const { auth, mode, serviceAccountEmail } = getDriveAuth();
  const drive = google.drive({ version: 'v3', auth });
  const folderId = extractFolderId(process.env.GOOGLE_DRIVE_FOLDER_ID);

  const bufferStream = new Readable();
  bufferStream.push(fileObject.buffer);
  bufferStream.push(null);

  const requestBody = {
    name: fileObject.originalname,
  };
  if (folderId) {
    requestBody.parents = [folderId];
  }

  let response;
  try {
    response = await drive.files.create({
      requestBody,
      media: {
        mimeType: fileObject.mimetype || 'application/octet-stream',
        body: bufferStream,
      },
      fields: 'id, name, webViewLink, webContentLink',
      supportsAllDrives: true,
    });
  } catch (err) {
    const friendlyMessage = formatDriveError(err, { folderId, serviceAccountEmail, mode });
    const uploadErr = new Error(friendlyMessage);
    uploadErr.statusCode = err?.code && err.code >= 400 && err.code < 500 ? err.code : 500;
    uploadErr.cause = err;
    throw uploadErr;
  }

  const fileData = response.data;

  // Beri izin baca publik via tautan agar seluruh mahasiswa 3KA17 bisa membuka file
  try {
    await drive.permissions.create({
      fileId: fileData.id,
      supportsAllDrives: true,
      requestBody: {
        role: 'reader',
        type: 'anyone',
      },
    });
  } catch (permErr) {
    // Jangan gagalkan upload jika file sudah masuk (mis. folder induk sudah publik atau dibatasi kebijakan domain)
    console.warn(
      `Peringatan: File "${fileData.name}" berhasil diunggah (${fileData.id}), tetapi gagal mengatur izin publik:`,
      permErr.message
    );
  }

  if (!fileData.webViewLink && fileData.id) {
    fileData.webViewLink = `https://drive.google.com/file/d/${fileData.id}/view`;
  }

  return fileData;
}

module.exports = {
  uploadToGoogleDrive,
  extractFolderId,
  getDriveAuth,
  formatDriveError,
};

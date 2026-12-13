// Undangan Digital — server utama.
//   /admin           dashboard admin & klien
//   /i/<slug>/<kode> undangan personal tamu
//   /scan/<slug>     scanner petugas (check-in, amplop, souvenir)
//   /layar/<slug>    layar sambutan tamu (TV/proyektor)
const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');

app.set('trust proxy', true);
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

app.locals.baseUrl = req => (process.env.BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/healthz', (req, res) => res.json({ ok: true }));

app.use('/vendor/jsQR.js', (req, res) => res.sendFile(path.join(__dirname, 'node_modules', 'jsqr', 'dist', 'jsQR.js')));
app.use(express.static(PUBLIC, { index: false, maxAge: '1h' }));

app.use('/api', require('./src/routes/admin'));
app.use('/api', require('./src/routes/staff'));
app.use('/', require('./src/routes/public'));

const page = file => (req, res) => res.sendFile(path.join(PUBLIC, file));
app.get('/', (req, res) => res.redirect('/admin'));
app.get('/admin', page('admin/index.html'));
app.get('/admin/cetak', page('admin/cetak.html'));
app.get('/scan/:slug', page('scan/index.html'));
app.get('/layar/:slug', page('layar/index.html'));

app.use('/api', (req, res) => res.status(404).json({ error: 'Tidak ditemukan' }));
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  if (req.path.startsWith('/api')) return res.status(status).json({ error: status >= 500 ? 'Terjadi kesalahan server' : err.message });
  res.status(status).send(status >= 500 ? 'Terjadi kesalahan server' : err.message);
});

if (require.main === module) {
  // SEED_DEMO=1: isi data contoh bila database masih kosong (untuk server demo).
  if (process.env.SEED_DEMO === '1' && !require('./src/db').get('SELECT 1 FROM events LIMIT 1')) require('./src/seed');
  app.listen(PORT, () => {
    console.log(`Undangan Digital berjalan di http://localhost:${PORT}`);
    if (!process.env.ADMIN_PASSWORD) console.log('PERINGATAN: ADMIN_PASSWORD belum diset, memakai "admin123".');
  });
}

module.exports = app;

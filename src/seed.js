// Data contoh untuk demo ke calon klien:  npm run seed
// Membuat 2 acara (pernikahan & ulang tahun) dengan tamu, meja, RSVP, check-in, amplop, dan ucapan.
// Data contoh lama dengan kode yang sama akan diganti.
const { run, get, all, tx, getPool } = require('./db');
const S = require('./services');
const { TEMPLATES } = require('./templates');

async function upsertEvent(slug, data) {
  await run('DELETE FROM events WHERE slug = ?', slug);
  const r = await run(`INSERT INTO events (slug, type, title, theme, staff_pin, client_pin, content, settings) VALUES (?,?,?,?,?,?,?,?) RETURNING id`,
    slug, data.type, data.title, data.theme, data.staff_pin, data.client_pin, JSON.stringify(data.content), JSON.stringify(data.settings || {}));
  return r.lastInsertRowid;
}

async function seed() {
 await tx(async () => {
  // ---------- Pernikahan ----------
  const w = await upsertEvent('raka-sinta', {
    type: 'wedding', title: 'Pernikahan Raka & Sinta', theme: 'elegan', staff_pin: '111111', client_pin: '222222',
    content: {
      ...TEMPLATES.wedding(),
      headline: 'The Wedding of',
      display_names: 'Raka & Sinta',
      hosts: [
        { role: 'Mempelai Pria', name: 'Raka Aditya Pratama, S.T.', nickname: 'Raka', parents: 'Putra pertama Bapak Hendra Pratama & Ibu Wulan Sari', photo: '', instagram: '@raka.pratama' },
        { role: 'Mempelai Wanita', name: 'Sinta Maharani, S.Ds.', nickname: 'Sinta', parents: 'Putri kedua Bapak Agus Setiawan & Ibu Ratna Dewi', photo: '', instagram: '@sintamaharani' },
      ],
      sessions: [
        { name: 'Akad Nikah', date: '2027-02-14', start: '08:00', end: '10:00', venue: 'Masjid Raya Al-Falah', address: 'Jl. Darmo No. 137, Surabaya', maps: 'https://maps.google.com/?q=Masjid+Al-Falah+Surabaya' },
        { name: 'Resepsi', date: '2027-02-14', start: '11:00', end: '14:00', venue: 'Grand Ballroom Hotel Majapahit', address: 'Jl. Tunjungan No. 65, Surabaya', maps: 'https://maps.google.com/?q=Hotel+Majapahit+Surabaya' },
      ],
      story: [
        { year: '2019', title: 'Pertama bertemu', text: 'Kami bertemu di sebuah pameran desain di Bandung. Satu obrolan singkat tentang kopi berlanjut sampai larut.' },
        { year: '2023', title: 'Lamaran', text: 'Dengan restu kedua keluarga, Raka melamar Sinta di rumah keluarga di Surabaya.' },
        { year: '2027', title: 'Hari bahagia', text: 'Kami memulai babak baru dan ingin merayakannya bersama Anda.' },
      ],
      dress_code: 'Formal, nuansa krem & hijau sage',
      dress_colors: ['#e8dcc4', '#a3b18a', '#588157'],
      livestream: 'https://youtube.com/',
      gift_accounts: [
        { side: 'pria', bank: 'BCA', number: '1234567890', holder: 'Raka Aditya Pratama', qr_image: '' },
        { side: 'wanita', bank: 'Mandiri', number: '1400098765432', holder: 'Sinta Maharani', qr_image: '' },
        { side: 'bersama', bank: 'GoPay', number: '081234567890', holder: 'Sinta Maharani', qr_image: '' },
      ],
      gift_address: 'Jl. Kertajaya Indah No. 21, Surabaya 60116 (a.n. Sinta Maharani)',
    },
    settings: { rsvp_deadline: '2027-02-07', brand: 'Undangan Digital · contoh demo' },
  });

  const tables = {};
  for (const [n, c, z] of [['VIP 1', 8, 'VIP'], ['VIP 2', 8, 'VIP'], ['Keluarga 1', 10, 'Keluarga'], ['Meja 1', 10, 'Umum'], ['Meja 2', 10, 'Umum'], ['Meja 3', 10, 'Umum']])
    tables[n] = (await run('INSERT INTO seat_tables (event_id, name, capacity, zone) VALUES (?,?,?,?) RETURNING id', w, n, c, z)).lastInsertRowid;

  const guests = [
    // nama, hp, kategori, pihak, kuota, meja, status rsvp, pax rsvp, checkin?, souvenir?, amplop
    ['Bpk. Gubernur & Ibu', '081100000001', 'vvip', 'pria', 2, 'VIP 1', 'hadir', 2, true, true, 2000000],
    ['Bpk. Ir. Bambang Sutejo', '081100000002', 'vip', 'pria', 2, 'VIP 1', 'hadir', 2, true, false, 1000000],
    ['Ibu Dr. Lestari Wijaya', '081100000003', 'vip', 'wanita', 2, 'VIP 2', 'hadir', 2, false, false, null],
    ['Keluarga Bpk. Hadi (Pakde)', '081100000004', 'keluarga', 'pria', 5, 'Keluarga 1', 'hadir', 5, true, true, 500000],
    ['Keluarga Ibu Sri (Bulik)', '081100000005', 'keluarga', 'wanita', 4, 'Keluarga 1', 'hadir', 3, true, false, null],
    ['Dimas & Partner', '081100000006', 'reguler', 'pria', 2, 'Meja 1', 'hadir', 2, false, false, null],
    ['Ayu Puspita', '081100000007', 'reguler', 'wanita', 2, 'Meja 1', 'ragu', 0, false, false, null],
    ['Rekan Kantor PT Nusantara', '081100000008', 'reguler', 'pria', 6, 'Meja 2', 'hadir', 6, true, true, 300000],
    ['Teman SMA Sinta', '081100000009', 'reguler', 'wanita', 4, 'Meja 2', 'pending', 0, false, false, null],
    ['Bpk. Yusuf Mansur', '081100000010', 'reguler', 'pria', 2, 'Meja 3', 'tidak', 0, false, false, null],
    ['Nadia & Keluarga', '081100000011', 'reguler', 'wanita', 3, 'Meja 3', 'pending', 0, false, false, null],
    ['Komunitas Lari Surabaya', '', 'reguler', 'bersama', 4, '', 'pending', 0, false, false, null],
  ];
  let env = 1;
  for (const [name, phone, category, side, pax, table, status, rpax, ci, sv, amount] of guests) {
    const g = await S.createGuest(w, { name, phone, category, side, pax_quota: pax, session: 'Resepsi', table_id: table ? tables[table] : null });
    if (status !== 'pending') await run("UPDATE guests SET rsvp_status=?, rsvp_pax=?, rsvp_at=wib_ago('3 days'), opened_at=wib_ago('5 days'), open_count=2, sent_at=wib_ago('6 days') WHERE id=?", status, rpax, g.id);
    else await run("UPDATE guests SET sent_at=wib_ago('6 days') WHERE id=?", g.id);
    if (ci) {
      await run("UPDATE guests SET checkin_at=wib_ago('40 minutes'), checkin_pax=? WHERE id=?", rpax, g.id);
      await S.logActivity(w, g.id, 'checkin', `${rpax} org`);
      if (amount !== undefined) {
        const no = 'AMP-' + String(env++).padStart(4, '0');
        await run("INSERT INTO gifts (event_id, guest_id, method, envelope_no, amount, sender_name) VALUES (?,?, 'amplop', ?,?,?)", w, g.id, no, amount, name);
      }
    }
    if (sv) await run("UPDATE guests SET souvenir_at=wib_ago('30 minutes'), souvenir_qty=1 WHERE id=?", g.id);
  }
  const ayu = await get('SELECT id FROM guests WHERE event_id=? AND name=?', w, 'Ayu Puspita');
  await run("INSERT INTO gifts (event_id, guest_id, method, amount, account, sender_name, status) VALUES (?,?, 'transfer', 250000, 'Mandiri 1400098765432 a.n. Sinta Maharani', 'Ayu Puspita', 'klaim')", w, ayu.id);
  const lestari = await get('SELECT id FROM guests WHERE event_id=? AND name LIKE ?', w, 'Ibu Dr. Lestari%');
  await run("INSERT INTO gifts (event_id, guest_id, method, amount, account, sender_name, status) VALUES (?,?, 'transfer', 1500000, 'BCA 1234567890 a.n. Raka Aditya Pratama', 'Ibu Dr. Lestari Wijaya', 'diterima')", w, lestari.id);
  for (const [n, m] of [['Dimas & Partner', 'Selamat Raka & Sinta! Semoga jadi keluarga yang sakinah, mawaddah, warahmah. Sampai ketemu di resepsi!'],
   ['Ayu Puspita', 'Sinta cantik, selamat yaa! Maaf kalau belum bisa pastikan hadir, doaku menyertai kalian berdua.'],
   ['Rekan Kantor PT Nusantara', 'Selamat menempuh hidup baru, Mas Raka. Semoga langgeng sampai kakek nenek.']])
    await run('INSERT INTO wishes (event_id, guest_id, name, message) VALUES (?, (SELECT id FROM guests WHERE event_id=? AND name=?), ?, ?)', w, w, n, n, m);

  // ---------- Ulang tahun ----------
  const b = await upsertEvent('ultah-kirana-5', {
    type: 'birthday', title: 'Ulang Tahun Kirana ke-5', theme: 'ceria', staff_pin: '333333', client_pin: '444444',
    content: {
      ...TEMPLATES.birthday(),
      headline: 'Ulang Tahun ke-5',
      display_names: 'Kirana',
      hosts: [{ role: 'Yang berulang tahun ke-5', name: 'Kirana Ayudia Putri', nickname: 'Kirana', parents: 'Anak dari Bapak Fajar & Ibu Melati', photo: '', instagram: '' }],
      sessions: [{ name: 'Pesta Ulang Tahun', date: '2027-01-23', start: '15:00', end: '18:00', venue: 'Kids Fun Park', address: 'Pakuwon Mall Lt. 3, Surabaya', maps: 'https://maps.google.com/?q=Pakuwon+Mall+Surabaya' }],
      dress_code: 'Kostum superhero atau princess',
      faq: [{ q: 'Apakah orang tua ikut masuk?', a: 'Boleh, 1 pendamping per anak sudah termasuk dalam kuota.' }],
      gift_intro: 'Kehadiranmu sudah jadi hadiah. Tapi kalau mau kasih kado, Kirana lagi suka buku cerita & lego 😊',
    },
    settings: { show_table: false, brand: 'Undangan Digital · contoh demo' },
  });
  const kids = ['Bima (TK Bintang)', 'Cleo (TK Bintang)', 'Daffa & Mama', 'Elsa (tetangga)', 'Farel & Papa'];
  for (const [i, n] of kids.entries()) await S.createGuest(b, { name: n, pax_quota: 2, phone: '0812000000' + (20 + i) });
 });
}

// Untuk server demo: isi data contoh hanya bila database masih kosong (aman dipanggil berkali-kali).
async function seedIfEmpty() {
  return tx(async () => {
    await run('SELECT pg_advisory_xact_lock(4242)');
    if (await get('SELECT 1 FROM events LIMIT 1')) return false;
    await seed();
    return true;
  });
}

async function printSummary() {
 for (const e of await all('SELECT id, slug, title, staff_pin, client_pin FROM events WHERE slug IN (?, ?)', 'raka-sinta', 'ultah-kirana-5')) {
  const g = await get('SELECT code, name FROM guests WHERE event_id = ? ORDER BY id LIMIT 1', e.id);
  console.log(`\n${e.title}\n  undangan contoh : /i/${e.slug}/${g.code}  (${g.name})\n  scanner         : /scan/${e.slug}  PIN petugas ${e.staff_pin}\n  login klien     : kode ${e.slug}  PIN ${e.client_pin}`);
}
}

module.exports = { seed, seedIfEmpty };

if (require.main === module) {
  require('./migrate')()
    .then(seed).then(printSummary)
    .then(() => { console.log('\nSelesai. Jalankan: npm start'); return getPool().end(); })
    .catch(e => { console.error(e); process.exit(1); });
}

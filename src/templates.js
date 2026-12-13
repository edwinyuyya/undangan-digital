// Isi awal per jenis acara. Tiap pesanan baru cukup dibuat dari salah satu template ini
// (atau diduplikasi dari acara lain), lalu diganti nama, tanggal, foto, dan temanya.

const wedding = () => ({
  headline: 'Undangan Pernikahan',
  display_names: 'Nama & Nama',
  cover_image: '',
  opening: 'Dengan memohon rahmat dan ridho Tuhan Yang Maha Esa, kami bermaksud menyelenggarakan pernikahan putra-putri kami.',
  quote: 'Dan di antara tanda-tanda kekuasaan-Nya ialah Dia menciptakan untukmu pasangan hidup dari jenismu sendiri, supaya kamu merasa tenteram kepadanya.',
  quote_source: 'QS. Ar-Rum: 21',
  hosts: [
    { role: 'Mempelai Pria', name: 'Nama Lengkap Pria', nickname: 'Pria', parents: 'Putra dari Bapak ... & Ibu ...', photo: '', instagram: '' },
    { role: 'Mempelai Wanita', name: 'Nama Lengkap Wanita', nickname: 'Wanita', parents: 'Putri dari Bapak ... & Ibu ...', photo: '', instagram: '' },
  ],
  sessions: [
    { name: 'Akad Nikah', date: '', start: '08:00', end: '10:00', venue: '', address: '', maps: '' },
    { name: 'Resepsi', date: '', start: '11:00', end: '14:00', venue: '', address: '', maps: '' },
  ],
  story: [],
  gallery: [],
  dress_code: '',
  dress_colors: [],
  livestream: '',
  music: '',
  gift_intro: 'Doa restu Anda adalah hadiah terindah bagi kami. Namun jika Anda ingin memberikan tanda kasih, dapat melalui:',
  gift_accounts: [
    { side: 'pria', bank: 'BCA', number: '', holder: '', qr_image: '' },
    { side: 'wanita', bank: 'Mandiri', number: '', holder: '', qr_image: '' },
  ],
  gift_address: '',
  faq: [
    { q: 'Bolehkah membawa anak?', a: 'Silakan, sesuai jumlah tamu yang tertera di undangan.' },
    { q: 'Apakah tersedia parkir?', a: 'Tersedia parkir di area gedung.' },
  ],
  closing: 'Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberikan doa restu.',
  signature: 'Kami yang berbahagia, keluarga besar kedua mempelai',
});

const birthday = () => ({
  headline: 'Pesta Ulang Tahun',
  display_names: 'Nama',
  cover_image: '',
  opening: 'Hore! Kamu diundang ke pesta ulang tahunku. Datang ya, biar makin seru!',
  quote: '',
  quote_source: '',
  hosts: [{ role: 'Yang berulang tahun ke-...', name: 'Nama Lengkap', nickname: 'Nama', parents: 'Anak dari Bapak ... & Ibu ...', photo: '', instagram: '' }],
  sessions: [{ name: 'Pesta', date: '', start: '15:00', end: '18:00', venue: '', address: '', maps: '' }],
  story: [],
  gallery: [],
  dress_code: '',
  dress_colors: [],
  livestream: '',
  music: '',
  gift_intro: 'Kehadiranmu sudah jadi hadiah. Kalau mau kirim kado, bisa lewat:',
  gift_accounts: [],
  gift_address: '',
  faq: [],
  closing: 'Sampai jumpa di pesta!',
  signature: '',
});

const other = () => ({
  ...birthday(),
  headline: 'Undangan',
  opening: 'Dengan hormat, kami mengundang Bapak/Ibu/Saudara/i untuk hadir pada acara kami.',
  hosts: [{ role: 'Tuan rumah', name: 'Nama Penyelenggara', nickname: '', parents: '', photo: '', instagram: '' }],
  sessions: [{ name: 'Acara', date: '', start: '19:00', end: '21:00', venue: '', address: '', maps: '' }],
  closing: 'Atas perhatian dan kehadiran Anda, kami ucapkan terima kasih.',
});

const TEMPLATES = { wedding, birthday, other };
const DEFAULT_THEME = { wedding: 'elegan', birthday: 'ceria', other: 'botani' };

module.exports = { TEMPLATES, DEFAULT_THEME };

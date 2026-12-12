import { useMemo } from 'react'
import { BATAS, hitungPeringatan } from '../lib/peringatan'
import { rp } from '../lib/format'
import { Kartu, Lencana } from './Ui'
import Icon from './Icon'

const TEKS = { merah: 'Perlu tindakan', kuning: 'Waspada', hijau: 'Aman' }

export function useAturanPeringatan(dataset) {
  return useMemo(() => hitungPeringatan(dataset), [dataset])
}

export function KartuPeringatan({ dataset }) {
  const daftar = useAturanPeringatan(dataset)
  if (daftar.length === 0) return null
  const aktif = daftar.filter((p) => p.level !== 'hijau').length
  return (
    <Kartu
      judul="Peringatan otomatis"
      sub="Dicek ulang setiap data berubah. Setiap peringatan disertai saran tindakan."
      aksi={<Lencana jenis={aktif > 0 ? 'kuning' : 'hijau'}>{aktif > 0 ? `${aktif} perlu perhatian` : 'Semua aman'}</Lencana>}
    >
      <ul className="peringatan-daftar">
        {daftar.map((p) => (
          <li key={p.id} className={`peringatan ${p.level}`}>
            <span className="peringatan-ico"><Icon nama={p.level === 'hijau' ? 'cek' : 'waspada'} ukuran={17} /></span>
            <div>
              <div className="peringatan-judul"><b>{p.judul}</b><Lencana jenis={p.level}>{TEKS[p.level]}</Lencana></div>
              <p>{p.detail}</p>
              <p className="peringatan-saran"><b>Saran:</b> {p.saran}</p>
            </div>
          </li>
        ))}
      </ul>
    </Kartu>
  )
}

// Ringkasan kecil di Dashboard: hanya tampil kalau ada yang perlu perhatian.
export function SpanduPeringatan({ dataset }) {
  const daftar = useAturanPeringatan(dataset).filter((p) => p.level !== 'hijau')
  if (daftar.length === 0) return null
  const utama = daftar[0]
  return (
    <a className={`spandu ${utama.level}`} href="#adaptif">
      <Icon nama="waspada" ukuran={17} />
      <span><b>{utama.judul}.</b> {utama.detail}</span>
      <em>{daftar.length > 1 ? `${daftar.length} peringatan` : 'Lihat saran'}</em>
    </a>
  )
}

// Penjelasan rancangan Adaptive BI, memakai batas yang sama dengan aturan di atas.
export function CaraKerjaAdaptif() {
  const langkah = [
    'Data baru masuk (transaksi manual atau import Excel).',
    'Dashboard menghitung ulang rata-rata harian, saldo, dan perkiraan sisa Desember.',
    'Setiap aturan peringatan dicek terhadap angka terbaru.',
    'Aturan yang terpenuhi menampilkan peringatan beserta saran tindakan.',
    'Pengguna mencoba saran lewat simulasi di bawah, lalu hasilnya dihitung ulang.',
  ]
  return (
    <Kartu judul="Rancangan Adaptive BI" sub="Dashboard menyesuaikan diri dengan data terbaru dan memberi peringatan serta rekomendasi otomatis.">
      <div className="adaptif-rancangan">
        <section>
          <h4>Alur kerja</h4>
          <ol className="adaptif-langkah">{langkah.map((l) => <li key={l}>{l}</li>)}</ol>
        </section>
        <section>
          <h4>Aturan dan batasnya</h4>
          <ul className="analisis-daftar">
            <li>Pengeluaran harian lebih dari {rp(BATAS.keluarHarian)}.</li>
            <li>Pemasukan 7 hari terakhir turun lebih dari {BATAS.turunMasuk}% dari biasanya.</li>
            <li>Perkiraan total tabungan 31 Desember di bawah target.</li>
            <li>Jajan dan makanan lebih dari {BATAS.porsiJajan}% pengeluaran bulan berjalan.</li>
            <li>Besok hari Jumat sampai Minggu (hari rawan boros).</li>
          </ul>
        </section>
        <section>
          <h4>Bagian yang adaptif</h4>
          <ul className="analisis-daftar">
            <li>Model prediksi dipilih otomatis dari kesalahan paling kecil (halaman Prediksi dan Keputusan).</li>
            <li>Rata-rata, saldo, dan batas belanja harian dihitung ulang setiap ada transaksi baru.</li>
            <li>Rencana lanjutan: notifikasi WhatsApp atau email, dan peringatan saat prediksi meleset jauh.</li>
          </ul>
        </section>
      </div>
    </Kartu>
  )
}

import { useState } from 'react'
import { rp } from '../lib/format'
import { Kartu, Slider, Lencana } from './Ui'
import Icon from './Icon'
import { WARNA } from './Charts'

// Evaluasi keputusan saat pemasukan turun. Memakai angka dasar yang sama dengan halaman Keputusan.
export default function EvaluasiPemasukanTurun({ rataMasuk, nSisa, saldoTerakhir, prediksiSisaKeluar, tabunganTercatat, targetTabungan, proporsiKategori, modelTerbaik, opsi }) {
  const [turun, setTurun] = useState(30)

  const saldoDengan = (persenTurun, hemat = 0, ekstra = 0) =>
    Math.round(saldoTerakhir + Math.round(rataMasuk * (1 - persenTurun / 100)) * nSisa - prediksiSisaKeluar + hemat + ekstra)

  const normal = saldoDengan(0)
  const tanpaAksi = saldoDengan(turun)
  const hilang = normal - tanpaAksi

  const baris = opsi.map((o) => {
    const hemat = Math.round((prediksiSisaKeluar * o.potongPct) / 100)
    const saldo = saldoDengan(turun, hemat, o.ekstraMasuk)
    const total = tabunganTercatat + Math.max(0, saldo)
    return { ...o, hemat, saldo, total, capai: total >= targetTabungan, tutup: hilang > 0 ? Math.min(100, Math.round(((hemat + o.ekstraMasuk) / hilang) * 100)) : 100 }
  })

  // Aturan keputusan: tidak perlu aksi kalau tidak ada penurunan; pilih hemat seimbang kalau saldo tetap tidak turun; kejar target kalau saldo akan turun.
  const rekomendasiId = turun === 0 ? 'konservatif' : tanpaAksi >= saldoTerakhir ? 'seimbang' : 'akselerasi'
  const rek = baris.find((b) => b.id === rekomendasiId)
  const terbesar = [...proporsiKategori].sort((a, b) => b.rasio - a.rasio)[0]
  const aman = tanpaAksi + tabunganTercatat >= targetTabungan

  return (
    <Kartu
      judul="Evaluasi keputusan saat pemasukan turun"
      sub={`Geser seberapa besar pemasukan turun untuk ${nSisa} hari tersisa. Perkiraan pengeluaran memakai metode ${modelTerbaik}.`}
      aksi={<Lencana jenis={aman ? 'hijau' : 'merah'}>{aman ? 'Target masih aman' : 'Target terancam'}</Lencana>}
    >
      <Slider
        judul="Pemasukan harian turun"
        lencana={`-${turun}%`}
        jenisLencana={turun >= 30 ? 'merah' : turun > 0 ? 'kuning' : 'abu'}
        min={0} max={80} step={5}
        value={turun}
        onChange={setTurun}
        warna={WARNA.oranye}
        kiri={`Rata-rata sekarang ${rp(rataMasuk)} per hari`}
        kanan={<>Jadi <b>{rp(Math.round(rataMasuk * (1 - turun / 100)))}</b> per hari</>}
      />

      <dl className="kv eval-ringkas">
        <div><dt>Saldo 31 Desember, kondisi normal</dt><dd>{rp(normal)}</dd></div>
        <div><dt>Saldo 31 Desember, pemasukan turun {turun}% dan tanpa tindakan</dt><dd className={tanpaAksi >= saldoTerakhir ? '' : 'neg'}>{rp(tanpaAksi)}</dd></div>
        <div><dt>Saldo yang hilang</dt><dd className="neg">{hilang > 0 ? `-${rp(hilang)}` : rp(0)}</dd></div>
      </dl>

      <div className="gulir eval-tabel">
        <table>
          <thead>
            <tr><th>Pilihan keputusan</th><th className="n">Tambahan uang</th><th className="n">Saldo 31 Des</th><th className="n">Menutup kerugian</th><th className="n">Target {rp(targetTabungan)}</th></tr>
          </thead>
          <tbody>
            {baris.map((b) => (
              <tr key={b.id} className={b.id === rek.id ? 'eval-pilih' : ''}>
                <td><b>{b.nama}</b>{b.id === rek.id && <> <Lencana jenis="hijau">Disarankan</Lencana></>}</td>
                <td className="n">+{rp(b.hemat + b.ekstraMasuk)}</td>
                <td className="n"><b>{rp(b.saldo)}</b></td>
                <td className="n">{b.tutup}%</td>
                <td className="n">{b.capai ? 'Tercapai' : 'Belum'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="eval-teks">
        <p className="langkah"><Icon nama="cek" ukuran={16} /><span>
          <b>Keputusan:</b> {rek.nama.split('·')[1]?.trim() || rek.nama}. {turun === 0
            ? 'Pemasukan tidak turun, jadi tidak perlu mengubah kebiasaan.'
            : rek.id === 'seimbang'
            ? `Saldo akhir tidak akan turun di bawah saldo sekarang (${rp(saldoTerakhir)}), jadi cukup berhemat 20% tanpa mengorbankan kebutuhan.`
            : `Tanpa tindakan saldo akan turun di bawah saldo sekarang (${rp(saldoTerakhir)}), jadi hemat lebih dalam dan cari tambahan pemasukan.`}
        </span></p>
        <p className="langkah"><Icon nama="info" ukuran={16} /><span>
          <b>Pertimbangan kebutuhan:</b> {terbesar ? `penghematan diambil dari ${terbesar.k} (${Math.round(terbesar.rasio * 100)}% dari pengeluaran, sifatnya pilihan). ` : ''}Pos kebutuhan pokok dan transport dijaga agar aktivitas harian tetap jalan.
        </span></p>
      </div>
    </Kartu>
  )
}

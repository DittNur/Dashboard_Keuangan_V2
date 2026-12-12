import { useMemo } from 'react'
import { analisisPola } from '../lib/analisis'
import { rp } from '../lib/format'
import { Kartu } from './Ui'

const Daftar = ({ isi }) => (isi.length ? <ul className="analisis-daftar">{isi.map((t, i) => <li key={i}>{t}</li>)}</ul> : null)

export default function AnalisisPola({ dataset }) {
  const a = useMemo(() => analisisPola(dataset), [dataset])
  if (!a) return null
  return (
    <Kartu
      judul="Analisis pola pemasukan dan pengeluaran"
      sub="Disusun otomatis dari seluruh transaksi di akunmu, dan diperbarui setiap data berubah."
    >
      <div className="analisis-grid">
        <section>
          <h4>Pola pemasukan</h4>
          <Daftar isi={a.pola.masuk} />
        </section>
        <section>
          <h4>Pola pengeluaran</h4>
          <Daftar isi={a.pola.keluar} />
        </section>
        <section className="lebar">
          <h4>Temuan penting</h4>
          <Daftar isi={a.temuan} />
        </section>
        <section>
          <h4>Dampaknya</h4>
          <Daftar isi={a.dampak.length ? a.dampak : ['Belum ada pola yang berisiko dari data saat ini.']} />
        </section>
        <section>
          <h4>Saran tindakan</h4>
          <Daftar isi={a.saran.length ? a.saran : ['Pertahankan kebiasaan sekarang.']} />
        </section>
      </div>
      <div className="gulir analisis-tabel">
        <table>
          <thead>
            <tr><th>Bulan</th><th className="n">Pemasukan</th><th className="n">Pengeluaran</th><th className="n">Sisa</th><th className="n">Sisa dari pemasukan</th></tr>
          </thead>
          <tbody>
            {a.bulan.map((b) => (
              <tr key={b.ym}>
                <td><b>{b.nama}</b>{!b.penuh && <span className="redup"> (belum penuh)</span>}</td>
                <td className="n">{rp(b.masuk)}</td>
                <td className="n">{rp(b.keluar)}</td>
                <td className="n"><b>{rp(b.sisa)}</b></td>
                <td className="n">{b.persenSisa}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Kartu>
  )
}

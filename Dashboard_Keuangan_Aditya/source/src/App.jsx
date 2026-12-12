import { useEffect, useState } from 'react'
import Dashboard from './pages/Dashboard'
import Prediksi from './pages/Prediksi'
import Optimasi from './pages/Optimasi'
import Adaptif from './pages/Adaptif'
import Keputusan from './pages/Keputusan'
import Icon from './components/Icon'
import ImportModal from './components/ImportModal'
import TambahTransaksiModal from './components/TambahTransaksiModal'
import { ToastProvider, useToast } from './components/Toast'
import { useKeuanganData } from './lib/useKeuanganData'

const HALAMAN = [
  { id: 'dashboard', nama: 'Dashboard', ikon: 'dashboard', komponen: Dashboard },
  { id: 'prediksi', nama: 'Prediksi', ikon: 'prediksi', komponen: Prediksi },
  { id: 'optimasi', nama: 'Optimasi', ikon: 'optimasi', komponen: Optimasi },
  { id: 'adaptif', nama: 'Adaptability', ikon: 'adaptif', komponen: Adaptif },
  { id: 'keputusan', nama: 'Keputusan', ikon: 'tabungan', komponen: Keputusan },
]
const dariHash = () => (HALAMAN.find((h) => h.id === location.hash.slice(1)) || HALAMAN[0]).id
const gelapSistem = () => window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches
const hariIni = () => new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

function Shell() {
  const toast = useToast()
  const [aktif, setAktif] = useState(dariHash)
  const [modalImport, setModalImport] = useState(false)
  const [modalTambah, setModalTambah] = useState(false)
  const [menu, setMenu] = useState(false)
  const [cari, setCari] = useState('')
  const { dataset, simpanDataset, tambahTransaksi, hapusTransaksiManual, resetDataset } = useKeuanganData()

  const [tema, setTema] = useState(() => { try { return localStorage.getItem('tema') || '' } catch { return '' } })
  useEffect(() => {
    const f = () => { setAktif(dariHash()); setMenu(false) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  useEffect(() => {
    if (tema) document.documentElement.dataset.tema = tema; else delete document.documentElement.dataset.tema
    try { localStorage.setItem('tema', tema) } catch { /* abaikan */ }
  }, [tema])
  useEffect(() => {
    if (!menu) return
    const f = (e) => { if (e.key === 'Escape') setMenu(false) }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [menu])

  const gelap = tema ? tema === 'gelap' : gelapSistem()
  const halaman = HALAMAN.find((h) => h.id === aktif)
  const Halaman = halaman.komponen

  const cariDiTopbar = (v) => {
    setCari(v)
    if (v && aktif !== 'dashboard') location.hash = '#dashboard'
  }
  const hapus = (id) => { hapusTransaksiManual(id); toast('Transaksi dihapus') }
  const bukaTambah = () => { setMenu(false); setModalTambah(true) }
  const bukaImport = () => { setMenu(false); setModalImport(true) }

  return (
    <div className={`app ${menu ? 'buka' : ''}`}>
      <aside className="side" aria-label="Navigasi utama">
        <div className="merek">
          <span className="merek-logo" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 24V8m0 9 8-9m-8 9 8 7" /></svg>
          </span>
          <div><b>Keuangan Aditya</b><small>Catatan pribadi</small></div>
        </div>

        <nav className="nav" aria-label="Halaman">
          <a href="#dashboard" className={aktif === 'dashboard' ? 'on' : ''} aria-current={aktif === 'dashboard' ? 'page' : undefined}>
            <Icon nama="dashboard" ukuran={18} /><span>Dashboard</span>
          </a>
          <div className="nav-judul">Analisis</div>
          {HALAMAN.slice(1).map((h) => (
            <a key={h.id} href={`#${h.id}`} className={h.id === aktif ? 'on' : ''} aria-current={h.id === aktif ? 'page' : undefined}>
              <Icon nama={h.ikon} ukuran={18} /><span>{h.nama}</span>
            </a>
          ))}
        </nav>

        <div className="side-bawah">
          <button type="button" className="btn-side btn-cta" onClick={bukaTambah}>
            <Icon nama="plus" ukuran={17} /><span>Tambah transaksi</span>
          </button>
          <button type="button" className="btn-side" onClick={bukaImport}>
            <Icon nama="excel" ukuran={18} /><span>Import / Export</span>
          </button>
          <button type="button" className="btn-side" onClick={() => setTema(gelap ? 'terang' : 'gelap')} aria-label={gelap ? 'Pakai tema terang' : 'Pakai tema gelap'}>
            <Icon nama={gelap ? 'matahari' : 'bulan'} ukuran={18} /><span>{gelap ? 'Tema terang' : 'Tema gelap'}</span>
          </button>
          <div className="side-profil">
            <span className="avatar" aria-hidden="true">AN</span>
            <div><b>Aditya Nurrohmat</b>NIM 241011701296</div>
          </div>
        </div>
      </aside>
      <div className="lapis" onClick={() => setMenu(false)} aria-hidden="true" />

      <div className="utama">
        <header className="topbar">
          <button type="button" className="btn-icon btn-menu" onClick={() => setMenu(true)} aria-label="Buka menu" aria-expanded={menu}>
            <Icon nama="menu" ukuran={20} />
          </button>
          <div className="crumb"><span className="pecah">Keuangan Aditya</span><Icon nama="panah" ukuran={13} className="pecah" /><b>{halaman.nama}</b></div>
          <div className="ruang" />
          <label className="cari-global">
            <Icon nama="cari" ukuran={16} />
            <span className="sr">Cari transaksi</span>
            <input type="search" placeholder="Cari transaksi, kategori, akun" value={cari} onChange={(e) => cariDiTopbar(e.target.value)} />
            {cari && <button type="button" onClick={() => setCari('')} aria-label="Hapus pencarian"><Icon nama="tutup" ukuran={14} /></button>}
          </label>
          <div className="tanggal"><Icon nama="kalender" ukuran={16} /><span>{hariIni()}</span></div>
        </header>

        <main className="konten" key={`${aktif}-${dataset.sumber}-${dataset.tx.length}-${dataset.tab.length}`}>
          <Halaman
            dataset={dataset}
            bukaImport={bukaImport}
            bukaTambah={bukaTambah}
            onHapusManual={hapus}
            cari={cari}
            setCari={setCari}
          />
        </main>
      </div>

      <TambahTransaksiModal terbuka={modalTambah} onTutup={() => setModalTambah(false)} onTambah={tambahTransaksi} />
      <ImportModal terbuka={modalImport} onTutup={() => setModalImport(false)} dataset={dataset} onSimpan={simpanDataset} onReset={resetDataset} />
    </div>
  )
}

export default function App() {
  return <ToastProvider><Shell /></ToastProvider>
}

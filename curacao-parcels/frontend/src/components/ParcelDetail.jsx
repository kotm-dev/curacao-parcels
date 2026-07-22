import { useEffect, useState } from 'react'
import { api } from '../api'

const ACQUISITION_STATES = [
  'not_started', 'researching', 'contacted', 'negotiating',
  'under_contract', 'acquired', 'passed',
]

export default function ParcelDetail({ parcelId, onClose }) {
  const [parcel, setParcel] = useState(null)
  const [notes, setNotes] = useState([])
  const [attachments, setAttachments] = useState([])
  const [newNote, setNewNote] = useState('')

  async function load() {
    const [p, n, a] = await Promise.all([
      api.getParcel(parcelId),
      api.listNotes(parcelId),
      api.listAttachments(parcelId),
    ])
    setParcel(p)
    setNotes(n)
    setAttachments(a)
  }

  useEffect(() => {
    load()
  }, [parcelId])

  async function addNote() {
    if (!newNote.trim()) return
    await api.addNote(parcelId, newNote)
    setNewNote('')
    load()
  }

  async function changeStatus(status) {
    await api.updateAcquisitionStatus(parcelId, status)
    load()
  }

  if (!parcel) return null

  return (
    <div className="panel">
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <h3>{parcel.address}</h3>
        <button onClick={onClose}>Close</button>
      </div>

      <div style={{ display: 'flex', gap: 8, margin: '8px 0' }}>
        <span className={`badge badge-${parcel.source}`}>{parcel.source}</span>
        <span className={`badge badge-${parcel.verification_status}`}>{parcel.verification_status}</span>
      </div>

      <p className="hint">Zoning: {parcel.zoning || '—'}</p>
      <p className="hint">Size (indicative, not measured): {parcel.size_m2_indicative || '—'}</p>
      {parcel.rejection_reason && <p className="error">Rejected: {parcel.rejection_reason}</p>}

      <label>Acquisition status</label>
      <select value={parcel.acquisition_status} onChange={(e) => changeStatus(e.target.value)}>
        {ACQUISITION_STATES.map((s) => (
          <option key={s} value={s}>{s.replace('_', ' ')}</option>
        ))}
      </select>

      <div style={{ marginTop: 16 }}>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Documents</p>
        <ul>
          {attachments.map((a) => <li key={a.id}>{a.file_name}</li>)}
        </ul>
      </div>

      <div style={{ marginTop: 16 }}>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Notes</p>
        {notes.map((n) => (
          <div key={n.id} className="note">
            <p>{n.body}</p>
            <p className="hint">{new Date(n.created_at).toLocaleString()}</p>
          </div>
        ))}
        <textarea value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="Add a note…" />
        <button onClick={addNote}>Add note</button>
      </div>
    </div>
  )
}

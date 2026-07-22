import { useEffect, useState } from 'react'
import { api } from '../api'

export default function AdminQueue() {
  const [pending, setPending] = useState([])
  const [attachmentsByParcel, setAttachmentsByParcel] = useState({})
  const [rejectReason, setRejectReason] = useState({})
  const [error, setError] = useState(null)

  async function load() {
    try {
      const items = await api.listPending()
      setPending(items)
      for (const p of items) {
        const atts = await api.listAttachments(p.id)
        setAttachmentsByParcel((prev) => ({ ...prev, [p.id]: atts }))
      }
    } catch (err) {
      setError(err.message)
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function approve(id) {
    await api.verifyParcel(id, true)
    load()
  }

  async function reject(id) {
    const reason = rejectReason[id]
    if (!reason) {
      setError('Add a reason before rejecting.')
      return
    }
    await api.verifyParcel(id, false, reason)
    load()
  }

  if (error) return <p className="error">{error}</p>
  if (pending.length === 0) return <p className="hint">No parcels waiting for review.</p>

  return (
    <div>
      <h3>Pending review ({pending.length})</h3>
      {pending.map((p) => (
        <div key={p.id} className="panel review-card">
          <div className="review-card-head">
            <div>
              <p style={{ fontWeight: 500 }}>{p.address}</p>
              <p className="hint">
                {p.zoning} · {p.size_m2_indicative || 'size not provided'} (indicative) · submitted{' '}
                {new Date(p.created_at).toLocaleDateString()}
              </p>
              <p className="hint">
                Contact: {p.owner_contact_name || '—'} {p.owner_contact_info ? `(${p.owner_contact_info})` : ''}
              </p>
            </div>
            <span className="badge badge-pending">Pending verification</span>
          </div>

          <div style={{ margin: '12px 0' }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Documents</p>
            {(attachmentsByParcel[p.id] || []).length === 0 && <p className="hint">No documents uploaded.</p>}
            <ul>
              {(attachmentsByParcel[p.id] || []).map((a) => (
                <li key={a.id}>{a.file_name}</li>
              ))}
            </ul>
          </div>

          <div className="review-actions">
            <button className="btn-primary" onClick={() => approve(p.id)}>Approve</button>
            <input
              placeholder="Rejection reason"
              value={rejectReason[p.id] || ''}
              onChange={(e) => setRejectReason((r) => ({ ...r, [p.id]: e.target.value }))}
            />
            <button onClick={() => reject(p.id)}>Reject</button>
          </div>
        </div>
      ))}
    </div>
  )
}

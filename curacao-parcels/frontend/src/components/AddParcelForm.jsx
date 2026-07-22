import { useState } from 'react'
import ParcelMap from './ParcelMap'
import { api } from '../api'

export default function AddParcelForm({ onSubmitted }) {
  const [drawnFeature, setDrawnFeature] = useState(null)
  const [form, setForm] = useState({
    address: '',
    size_m2_indicative: '',
    zoning: 'residential',
    owner_contact_name: '',
    owner_contact_info: '',
  })
  const [files, setFiles] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [submittedId, setSubmittedId] = useState(null)

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  function handleDrawComplete(feature) {
    setDrawnFeature(feature)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)

    if (!drawnFeature) {
      setError('Draw the parcel boundary or drop a pin on the map first.')
      return
    }

    setSubmitting(true)
    try {
      const geom = drawnFeature.geometry
      const payload = { ...form }

      if (geom.type === 'Polygon') {
        payload.boundary = geom.coordinates[0].map(([lng, lat]) => ({ lng, lat }))
      } else if (geom.type === 'Point') {
        const [lng, lat] = geom.coordinates
        payload.pin = { lng, lat }
      }

      const parcel = await api.createParcel(payload)

      for (const file of files) {
        await api.uploadAttachment(parcel.id, file)
      }

      setSubmittedId(parcel.id)
      onSubmitted?.(parcel)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  if (submittedId) {
    return (
      <div className="panel">
        <h3>Submitted for review</h3>
        <p>
          This parcel is now in the admin review queue and marked <strong>pending verification</strong>.
          It won't appear on the shared team map until an admin approves it.
        </p>
      </div>
    )
  }

  return (
    <div className="two-col">
      <div>
        <ParcelMap mode="draw" onDrawComplete={handleDrawComplete} />
        <p className="hint">
          Use the polygon or point tool (top-left of the map) to mark the parcel.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="panel">
        <h3>Add parcel</h3>

        <label>Address / area name</label>
        <input
          required
          value={form.address}
          onChange={(e) => update('address', e.target.value)}
          placeholder="Jan Thiel, Willemstad"
        />

        <label>Size (indicative, entered manually)</label>
        <input
          value={form.size_m2_indicative}
          onChange={(e) => update('size_m2_indicative', e.target.value)}
          placeholder="e.g. approx. 1,200 m²"
        />
        <p className="hint">This is an estimate provided by the submitter, not a measured value.</p>

        <label>Zoning</label>
        <select value={form.zoning} onChange={(e) => update('zoning', e.target.value)}>
          <option value="residential">Residential</option>
          <option value="commercial">Commercial</option>
          <option value="mixed_use">Mixed use</option>
        </select>

        <label>Owner / broker name</label>
        <input
          value={form.owner_contact_name}
          onChange={(e) => update('owner_contact_name', e.target.value)}
        />

        <label>Owner / broker contact</label>
        <input
          value={form.owner_contact_info}
          onChange={(e) => update('owner_contact_info', e.target.value)}
          placeholder="Phone or email"
        />

        <label>Supporting documents</label>
        <input type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files))} />

        {error && <p className="error">{error}</p>}

        <button type="submit" disabled={submitting}>
          {submitting ? 'Submitting…' : 'Submit for review'}
        </button>
      </form>
    </div>
  )
}

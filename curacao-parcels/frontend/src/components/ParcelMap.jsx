import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import MapboxDraw from '@mapbox/mapbox-gl-draw'
import '@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css'
import { api } from '../api'

mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN || ''

const CURACAO_CENTER = [-68.99, 12.17]

// Matches the design-system badge colors: government -> teal, submitted -> coral.
const LAYER_PAINT = {
  'fill-color': [
    'match', ['get', 'source'],
    'government', '#0F6E56',
    'submitted', '#D85A30',
    '#8C9295',
  ],
  'fill-opacity': 0.35,
}

const OUTLINE_PAINT = {
  'line-color': [
    'match', ['get', 'source'],
    'government', '#0F6E56',
    'submitted', '#D85A30',
    '#8C9295',
  ],
  'line-width': 1.5,
}

export default function ParcelMap({ mode = 'view', onParcelClick, onDrawComplete, includePending = false }) {
  const mapContainer = useRef(null)
  const mapRef = useRef(null)
  const drawRef = useRef(null)
  const [loaded, setLoaded] = useState(false)

  // init map once
  useEffect(() => {
    const map = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/light-v11',
      center: CURACAO_CENTER,
      zoom: 11,
    })
    mapRef.current = map

    if (mode === 'draw') {
      const draw = new MapboxDraw({
        displayControlsDefault: false,
        controls: { polygon: true, point: true, trash: true },
      })
      drawRef.current = draw
      map.addControl(draw)

      map.on('draw.create', (e) => {
        const feature = e.features[0]
        onDrawComplete?.(feature)
      })
      map.on('draw.update', (e) => {
        onDrawComplete?.(e.features[0])
      })
    }

    map.on('load', () => setLoaded(true))
    return () => map.remove()
  }, [mode])

  // load parcel layer for 'view' mode
  useEffect(() => {
    if (mode !== 'view' || !loaded) return
    const map = mapRef.current

    api.getMapGeoJSON(includePending).then((geojson) => {
      if (map.getSource('parcels')) {
        map.getSource('parcels').setData(geojson)
        return
      }
      map.addSource('parcels', { type: 'geojson', data: geojson })
      map.addLayer({ id: 'parcels-fill', type: 'fill', source: 'parcels', paint: LAYER_PAINT })
      map.addLayer({
        id: 'parcels-outline',
        type: 'line',
        source: 'parcels',
        paint: OUTLINE_PAINT,
      })
      map.on('click', 'parcels-fill', (e) => {
        const id = e.features[0].id
        onParcelClick?.(id)
      })
      map.on('mouseenter', 'parcels-fill', () => (map.getCanvas().style.cursor = 'pointer'))
      map.on('mouseleave', 'parcels-fill', () => (map.getCanvas().style.cursor = ''))
    })
  }, [mode, loaded, includePending])

  return <div ref={mapContainer} className="parcel-map-canvas" />
}

import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import styles from './WorkshopMap.module.css'

const villageCenter = [20.976, 105.916]
const visitIcon = L.divIcon({
  className: styles.visitPin,
  iconSize: [24, 30],
  iconAnchor: [12, 30],
  popupAnchor: [0, -30],
})
const closedIcon = L.divIcon({
  className: styles.closedPin,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
  popupAnchor: [0, -9],
})

export function coordinates(latitude, longitude) {
  if (latitude == null || longitude == null || latitude === '' || longitude === '') return null
  const lat = Number(latitude)
  const lng = Number(longitude)
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 85 && Math.abs(lng) <= 180
    ? [lat, lng]
    : null
}

export function todayHours(workshop) {
  if (!workshop.isOpenForVisit) return 'Xưởng chưa đón khách'
  const day = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'short',
  })
    .format(new Date())
    .toLowerCase()
  const slots = workshop.openingHours?.[day] ?? []
  return slots.length
    ? 'Hôm nay · ' + slots.map(([start, end]) => start + '–' + end).join(', ')
    : 'Hôm nay không có lịch tham quan'
}

function useMap(center) {
  const node = useRef(null)
  const [map, setMap] = useState(null)
  useEffect(() => {
    const instance = L.map(node.current, {
      scrollWheelZoom: false,
      minZoom: 2,
      zoomAnimation: false,
    }).setView(center, 15)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    }).addTo(instance)
    const observer = new ResizeObserver(() => instance.invalidateSize({ pan: false }))
    observer.observe(node.current)
    setMap(instance)
    return () => {
      observer.disconnect()
      instance.remove()
    }
  }, [center])
  return [node, map]
}

function popup(workshop) {
  const content = document.createElement('div')
  content.className = styles.popup
  if (workshop.thumbUrl) {
    const image = document.createElement('img')
    image.src = workshop.thumbUrl
    image.alt = ''
    content.append(image)
  }
  const title = document.createElement('strong')
  title.textContent = workshop.name
  content.append(title)
  if (workshop.description) {
    const description = document.createElement('p')
    description.textContent =
      workshop.description.length > 140
        ? workshop.description.slice(0, 140) + '…'
        : workshop.description
    content.append(description)
  }
  const hours = document.createElement('p')
  hours.textContent = todayHours(workshop)
  const detail = document.createElement('a')
  detail.href = '/xuong/' + encodeURIComponent(workshop.slug)
  detail.textContent = 'Xem hồ sơ xưởng'
  content.append(hours, detail)
  return content
}

export function VillageMap({ entries, selected }) {
  const [node, map] = useMap(villageCenter)
  const markers = useRef(new Map())
  useEffect(() => {
    if (!map) return
    const layer = L.featureGroup().addTo(map)
    const current = new Map()
    markers.current = current
    for (const workshop of entries) {
      const position = coordinates(workshop.latitude, workshop.longitude)
      if (!position) continue
      const marker = L.marker(position, {
        icon: workshop.isOpenForVisit ? visitIcon : closedIcon,
        alt: workshop.name,
        title: workshop.name,
      })
        .bindPopup(popup(workshop))
        .addTo(layer)
      marker.getElement()?.setAttribute('aria-label', workshop.name)
      current.set(workshop.slug, marker)
    }
    if (current.size)
      map.fitBounds(layer.getBounds(), { padding: [32, 32], maxZoom: 16, animate: false })
    return () => layer.remove()
  }, [map, entries])

  useEffect(() => {
    const marker = markers.current.get(selected?.slug)
    if (map && marker) {
      map.panTo(marker.getLatLng(), { animate: false })
      marker.openPopup()
      node.current.scrollIntoView({ block: 'nearest' })
    }
  }, [map, entries, node, selected])

  return <div ref={node} className={styles.map} role="region" aria-label="Bản đồ các xưởng gốm" />
}

export function CoordinateMap({ latitude, longitude, onPick, disabled }) {
  const [center] = useState(() => coordinates(latitude, longitude) ?? villageCenter)
  const [node, map] = useMap(center)
  useEffect(() => {
    if (!map || disabled) return
    const select = ({ latlng }) => {
      const wrapped = latlng.wrap()
      const lat = Math.max(-85, Math.min(85, wrapped.lat))
      onPick(lat.toFixed(6), wrapped.lng.toFixed(6))
    }
    map.on('click', select)
    return () => map.off('click', select)
  }, [map, onPick, disabled])

  useEffect(() => {
    const position = coordinates(latitude, longitude)
    if (!map || !position) return
    const marker = L.marker(position, { icon: visitIcon, keyboard: false }).addTo(map)
    if (!map.getBounds().contains(position)) map.panTo(position, { animate: false })
    return () => marker.remove()
  }, [map, latitude, longitude])

  return (
    <div ref={node} className={styles.picker} role="region" aria-label="Bản đồ chọn tọa độ xưởng" />
  )
}

import linkStyles from './Links.module.css'
import { t, localize, useLanguage } from '../i18n/index.js'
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
  if (!workshop.isOpenForVisit) return t('craftVillage.workshopIsClosedToVisitors')
  const day = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'short',
  })
    .format(new Date())
    .toLowerCase()
  const slots = workshop.openingHours?.[day] ?? []
  return slots.length
    ? t('craftVillage.today') + slots.map(([start, end]) => start + '–' + end).join(', ')
    : t('craftVillage.noVisitsScheduledToday')
}

function useMap(center) {
  const language = useLanguage()
  const node = useRef(null)
  const [map, setMap] = useState(null)
  useEffect(() => {
    const instance = L.map(node.current, {
      scrollWheelZoom: false,
      minZoom: 2,
      zoomAnimation: false,
    }).setView(center, 15)
    instance.zoomControl.remove()
    L.control
      .zoom({ zoomInTitle: t('common.zoomIn'), zoomOutTitle: t('common.zoomOut') })
      .addTo(instance)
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
  }, [center, language])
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
  title.textContent = localize(workshop.name)
  content.append(title)
  if (workshop.description) {
    const description = document.createElement('p')
    description.textContent =
      localize(workshop.description).length > 140
        ? localize(workshop.description).slice(0, 140) + '…'
        : localize(workshop.description)
    content.append(description)
  }
  const hours = document.createElement('p')
  hours.textContent = todayHours(workshop)
  const detail = document.createElement('a')
  detail.className = linkStyles.action
  detail.href = '/xuong/' + encodeURIComponent(workshop.slug)
  detail.textContent = t('craftVillage.viewWorkshopProfile')
  content.append(hours, detail)
  return content
}

export function VillageMap({ entries, selected }) {
  useLanguage()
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
        alt: localize(workshop.name),
        title: localize(workshop.name),
      })
        .bindPopup(popup(workshop))
        .addTo(layer)
      marker.getElement()?.setAttribute('aria-label', localize(workshop.name))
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

  return (
    <div
      ref={node}
      className={styles.map}
      role="region"
      aria-label={t('craftVillage.potteryWorkshopMap')}
    />
  )
}

export function CoordinateMap({ latitude, longitude, onPick, disabled }) {
  useLanguage()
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
    <div
      ref={node}
      className={styles.picker}
      role="region"
      aria-label={t('craftVillage.chooseWorkshopCoordinatesOnTheMap')}
    />
  )
}

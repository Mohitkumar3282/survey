import { useEffect, useRef } from 'react';
import { Circle, CircleMarker, MapContainer, Polygon, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';

const INDIA = [22.97, 78.66];

/** Fits the view when `fitKey` changes, so live updates do not keep moving the map. */
function Fit({ points, fitKey }) {
  const map = useMap();
  const done = useRef(null);
  useEffect(() => {
    if (!points.length || done.current === fitKey) return;
    done.current = fitKey;
    if (points.length === 1) map.setView(points[0], 16, { animate: false });
    else map.fitBounds(points, { padding: [40, 40], maxZoom: 17, animate: false });
  }, [map, points, fitKey]);
  return null;
}

/** Leaflet needs to re-measure when its container is resized. */
function AutoResize() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

function ClickCapture({ onClick }) {
  useMapEvents({ click: (e) => onClick(e.latlng) });
  return null;
}

const ll = (p) => [p.lat, p.lng];

/**
 * markers: [{ id, position:{lat,lng}, color, label, popup, onClick, radius }]
 * areas:   [{ _id, name, center, radius, polygon }]
 */
export default function MapView({ markers = [], areas = [], path = [], onClick, fitKey = 'initial', className = 'h-80' }) {
  const points = [
    ...markers.map((m) => ll(m.position)),
    ...path.map(ll),
    ...(markers.length || path.length ? [] : areas.filter((a) => a.center).map((a) => ll(a.center))),
  ];
  return (
    <div className={`overflow-hidden rounded-lg border border-slate-200 ${className}`}>
      <MapContainer center={points[0] || INDIA} zoom={points.length ? 15 : 5} className="size-full">
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Fit points={points} fitKey={fitKey} />
        <AutoResize />
        {onClick && <ClickCapture onClick={onClick} />}
        {areas.map((a) => {
          const style = { color: '#1d4ed8', weight: 1.5, fillOpacity: 0.06 };
          if (a.polygon?.length) return <Polygon key={a._id} positions={a.polygon} pathOptions={style}><Tooltip sticky>{a.name}</Tooltip></Polygon>;
          return a.center && <Circle key={a._id} center={ll(a.center)} radius={a.radius} pathOptions={style}><Tooltip sticky>{a.name}</Tooltip></Circle>;
        })}
        {path.length > 1 && <Polyline positions={path.map(ll)} pathOptions={{ color: '#1d4ed8', weight: 3 }} />}
        {markers.map((m) => (
          <CircleMarker key={m.id} center={ll(m.position)} radius={m.radius || 9}
            pathOptions={{ color: '#fff', weight: 2, fillColor: m.color || '#1d4ed8', fillOpacity: 1 }}
            eventHandlers={m.onClick ? { click: m.onClick } : undefined}>
            {m.label && <Tooltip>{m.label}</Tooltip>}
            {m.popup && <Popup>{m.popup}</Popup>}
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}

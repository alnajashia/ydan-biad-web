import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { useLang } from '../i18n/LanguageContext';
import L from 'leaflet';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// Leaflet's default icon paths break under bundlers; point them at the
// imported assets so the pin actually renders.
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

// Sanaa — sensible default centre for a Yemeni branch map.
const DEFAULT_CENTER = [15.3694, 44.191];

/**
 * Pick a location on the map instead of typing coordinates.
 * value: { latitude, longitude } (numbers or '' when unset).
 * onChange receives the same shape; the caller stores lat/long.
 */
export default function MapPicker({ value, onChange }) {
  const { tr } = useLang();
  const [open, setOpen] = useState(false);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const containerRef = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const hasValue = value.latitude !== '' && value.latitude !== null
    && value.longitude !== '' && value.longitude !== null;

  useEffect(() => {
    if (!open || !containerRef.current || mapRef.current) return undefined;

    const start = hasValue
      ? [Number(value.latitude), Number(value.longitude)]
      : DEFAULT_CENTER;
    const map = L.map(containerRef.current).setView(start, hasValue ? 15 : 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    if (hasValue) {
      markerRef.current = L.marker(start, { draggable: true }).addTo(map);
      markerRef.current.on('dragend', () => {
        const { lat, lng } = markerRef.current.getLatLng();
        onChangeRef.current({ latitude: lat, longitude: lng });
      });
    }

    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lng]);
      } else {
        markerRef.current = L.marker([lat, lng], { draggable: true }).addTo(map);
        markerRef.current.on('dragend', () => {
          const pos = markerRef.current.getLatLng();
          onChangeRef.current({ latitude: pos.lat, longitude: pos.lng });
        });
      }
      onChangeRef.current({ latitude: lat, longitude: lng });
    });

    mapRef.current = map;
    // The modal animates in; make sure tiles fill the box.
    setTimeout(() => map.invalidateSize(), 60);

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Initialise once per open; value changes flow through onChange.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <div>
      <div className="btn-row" style={{ margin: 0, alignItems: 'center', gap: 10 }}>
        <button type="button" className="btn" onClick={() => setOpen((v) => !v)}>
          {open ? tr('إخفاء الخريطة', 'Hide Map') : tr('اختيار الموقع على الخريطة', 'Pick Location on Map')}
        </button>
        {hasValue ? (
          <>
            <span dir="ltr" style={{ fontSize: 13 }}>
              {Number(value.latitude).toFixed(6)}, {Number(value.longitude).toFixed(6)}
            </span>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                if (markerRef.current && mapRef.current) {
                  markerRef.current.remove();
                  markerRef.current = null;
                }
                onChange({ latitude: '', longitude: '' });
              }}
            >
              {tr('مسح الموقع', 'Clear Location')}
            </button>
          </>
        ) : (
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>{tr('لم يُختر موقع بعد', 'No location picked yet')}</span>
        )}
      </div>
      {open && (
        <div
          ref={containerRef}
          dir="ltr"
          style={{
            height: 320,
            marginTop: 10,
            borderRadius: 10,
            border: '1px solid var(--border)',
            zIndex: 0,
          }}
        />
      )}
      {open && (
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
          {tr('انقر على الخريطة لتحديد موقع الفرع، ويمكنك سحب العلامة لضبطه بدقة.', 'Click the map to set the branch location; drag the pin to fine-tune it.')}
        </div>
      )}
    </div>
  );
}

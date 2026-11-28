import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, MapPin, Search } from 'lucide-react';
import { center, cityBounds, polygons, wardLabel, wardSource, type Point, type Wards } from './geo';

const wardColors: Record<string, string> = {Central:'#b68945',North:'#468167',South:'#927758',East:'#356b88',West:'#995a44'};
const initialBounds = L.latLngBounds([cityBounds[0], cityBounds[1]], [cityBounds[2], cityBounds[3]]);

type Props = { pin?: Point; wards?: Wards; onChange?: (value: Point) => void; explorer?: boolean };

export default function WardMap({ pin, wards, onChange, explorer }: Props) {
  const target = useRef<HTMLDivElement>(null);
  const instance = useRef<L.Map | null>(null);
  const marker = useRef<L.CircleMarker | null>(null);
  const overlay = useRef<L.GeoJSON | null>(null);
  const fitted = useRef(false);
  const change = useRef(onChange);
  change.current = onChange;
  const [showWards, setShowWards] = useState(true);
  const [query, setQuery] = useState('');
  const [searchMessage, setSearchMessage] = useState('');
  const searchId = explorer ? 'explore-ward-options' : 'report-ward-options';

  useEffect(() => {
    if (!target.current) return;
    const map = L.map(target.current, {
      center: [center.lat, center.lng], zoom: 11, minZoom: 10, maxZoom: 19, maxBounds: initialBounds.pad(.14),
      scrollWheelZoom: false, preferCanvas: true,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    }).addTo(map);
    map.on('click', ({latlng}: L.LeafletMouseEvent) => change.current?.({lat: latlng.lat, lng: latlng.lng}));
    map.on('keypress', (event: L.LeafletKeyboardEvent) => {
      if (event.originalEvent.key === 'Enter') change.current?.(map.getCenter());
    });
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(target.current);
    instance.current = map;
    return () => { resize.disconnect(); map.remove(); instance.current = null; marker.current = null; overlay.current = null; fitted.current = false; };
  }, []);

  useEffect(() => {
    const map = instance.current;
    if (!map || !wards || !showWards) return;
    const layer = L.geoJSON(wards, {
      style: (feature) => ({ color: wardColors[feature?.properties.corporation] ?? '#8b684e', weight: 1.15, opacity: .8, fillOpacity: .065 }),
      onEachFeature: (feature, wardLayer) => {
        const label = document.createElement('span');
        label.textContent = wardLabel(feature.properties);
        wardLayer.bindTooltip(label, {sticky: true});
      },
    }).addTo(map);
    overlay.current = layer;
    if (explorer && !fitted.current) {
      map.fitBounds(layer.getBounds(), {padding:[15,15]});
      fitted.current = true;
    }
    return () => { layer.remove(); overlay.current = null; };
  }, [wards, showWards, explorer]);

  useEffect(() => {
    const map = instance.current;
    if (!map || !pin) return;
    const point = L.latLng(pin.lat, pin.lng);
    if (!marker.current) {
      marker.current = L.circleMarker(point, { radius: 9, weight: 3, color: '#fffaf3', fillColor: '#9d4226', fillOpacity: 1, interactive: false }).addTo(map);
      map.setView(point, 15);
    } else {
      marker.current.setLatLng(point);
      if (!map.getBounds().pad(-.13).contains(point)) map.panTo(point);
    }
  }, [pin]);

  function find() {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle || !wards) return;
    const match = wards.features.find(({properties:p}) => wardLabel(p).toLocaleLowerCase() === needle || p.name.toLocaleLowerCase() === needle || p.nameKn === needle)
      ?? wards.features.find(({properties:p}) => p.name.toLocaleLowerCase().includes(needle));
    if (!match) { setSearchMessage('No matching ward. Try a different ward name.'); return; }
    const points = polygons(match).flatMap(([outer]) => outer.map(([lng,lat]): L.LatLngTuple => [lat,lng]));
    instance.current?.fitBounds(L.latLngBounds(points), {padding: [24,24], maxZoom: 16});
    setSearchMessage(`${wardLabel(match.properties)}. ${onChange ? 'Select the exact issue location on the map.' : match.properties.nameKn}`);
  }

  return (
    <div className={`map-wrap real-map ${explorer ? 'map-explorer' : ''}`}>
      {(explorer || onChange) && <div className="map-tools">
        <div className="ward-search">
          <label className="sr-only" htmlFor={`${searchId}-query`}>Search Bengaluru wards</label>
          <input id={`${searchId}-query`} list={searchId} value={query} placeholder="Search a ward, e.g. Indiranagar" onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); find(); } }} />
          <datalist id={searchId}>{wards?.features.map(({properties:p}) => <option key={`${p.corporation}-${p.ward}`} value={wardLabel(p)} label={p.nameKn} />)}</datalist>
          <button type="button" onClick={find} aria-label="Find ward"><Search size={17} /></button>
        </div>
        <button className="outline-button map-reset" type="button" onClick={() => { instance.current?.fitBounds(overlay.current?.getBounds() ?? initialBounds, {padding: [8,8]}); setSearchMessage(''); }} aria-label="Reset to the Bengaluru overview"><LocateFixed size={17} /> <span>City view</span></button>
      </div>}
      <div className="leaflet-host" ref={target} aria-label={onChange ? 'Bengaluru street map. Select an issue location. Use the arrow keys to pan and Enter to pin the centre.' : 'Bengaluru street and ward map'} />
      <div className="map-caption">
        <a href={wardSource} target="_blank" rel="noreferrer">Ward boundaries · OpenCity / bharatlas</a>
        <label><input type="checkbox" checked={showWards} onChange={(event) => setShowWards(event.target.checked)} /> Ward outlines</label>
      </div>
      {searchMessage && <p className="map-message" role="status">{searchMessage}</p>}
      {onChange && <p className="map-message"><MapPin size={14} /> {pin ? `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)} · tap the map to move the pin` : 'Zoom in and pin the issue location.'}</p>}
    </div>
  );
}

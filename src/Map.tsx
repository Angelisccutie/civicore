import { MapPin } from 'lucide-react';
import { samplePin, type Point } from './cases';

export default function WardMap({ pin, onChange }: { pin: Point; onChange?: (value: Point) => void }) {
  const mapContents = <>
    <span className="map-park" />
    <span className="map-block block-a" /><span className="map-block block-b" /><span className="map-block block-c" /><span className="map-block block-d" />
    <span className="map-road road-main" /><span className="map-road road-side" /><span className="map-road road-lane" />
    <span className="map-label main-label">MARKET ROAD</span>
    <span className="map-label park-label">WARD PARK</span>
    <span className="map-label school-label">SCHOOL CROSSING</span>
    <span className="map-marker" style={{ left: `${pin.x}%`, top: `${pin.y}%` }}><MapPin size={25} fill="currentColor" strokeWidth={1.5} /></span>
  </>;

  return (
    <div className="map-wrap">
      {onChange ? <button
        className="ward-map"
        type="button"
        aria-label="Set report location on the sample ward map. Press Enter to use the school crossing."
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          onChange(event.detail
            ? { x: ((event.clientX - rect.left) / rect.width) * 100, y: ((event.clientY - rect.top) / rect.height) * 100 }
            : samplePin);
        }}
        onKeyDown={(event) => {
          const offsets: Record<string, Point> = { ArrowUp: { x: 0, y: -4 }, ArrowDown: { x: 0, y: 4 }, ArrowLeft: { x: -4, y: 0 }, ArrowRight: { x: 4, y: 0 } };
          const step = offsets[event.key];
          if (!step) return;
          event.preventDefault();
          onChange({ x: Math.max(3, Math.min(97, pin.x + step.x)), y: Math.max(8, Math.min(92, pin.y + step.y)) });
        }}
      >{mapContents}</button> : <div className="ward-map map-static" role="img" aria-label="Illustrative map of Ward 42 with the reported location marked">{mapContents}</div>}
      <div className="map-caption"><span>Ward 42 · Delhi</span>{onChange ? <span>Click to move the pin</span> : <span>Illustrative map</span>}</div>
    </div>
  );
}

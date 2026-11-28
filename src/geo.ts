import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';

export type Point = { lat: number; lng: number };
export type WardInfo = { ward: string; name: string; nameKn: string; corporation: string; zone: string; assembly: string };
export type Ward = Feature<Polygon | MultiPolygon, WardInfo>;
export type Wards = FeatureCollection<Polygon | MultiPolygon, WardInfo>;
export const center: Point = {lat: 12.9716, lng: 77.5946};
export const cityBounds: [number, number, number, number] = [12.78, 77.35, 13.26, 77.88];
export const wardSource = 'https://bharatlas.com/view/wards_bengaluru_gba';

function insideRing(ring: Position[], {lng, lat}: Point) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function polygons(ward: Ward): Position[][][] {
  return ward.geometry.type === 'Polygon' ? [ward.geometry.coordinates] : ward.geometry.coordinates;
}

export function contains(ward: Ward, point: Point) {
  return polygons(ward).some(([outer, ...holes]) => insideRing(outer, point) && !holes.some((ring) => insideRing(ring, point)));
}

export function findWard(wards: Wards | undefined, point: Point | undefined) {
  if (!wards || !point) return undefined;
  return wards.features.find((ward) => contains(ward, point))?.properties;
}

export function distanceMeters(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h = Math.sin((a.lat - b.lat) * rad / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((a.lng - b.lng) * rad / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

export function wardLabel(ward: WardInfo) {
  return `${ward.name} · ${ward.corporation} Ward ${ward.ward}`;
}

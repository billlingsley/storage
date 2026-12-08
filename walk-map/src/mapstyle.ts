import type { StyleSpecification } from 'maplibre-gl';

// Night-blue base map built on OpenFreeMap's OpenMapTiles vector tiles.
// Everything is pushed down in contrast so the glowing route is the star.
export const BG = '#0b1024';

export function nightStyle(): StyleSpecification {
  const road = (minor: string, major: string) => ['match', ['get', 'class'],
    ['motorway', 'trunk', 'primary'], major, ['secondary', 'tertiary'], major, minor] as any;
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    sky: {
      'sky-color': '#0b1024', 'horizon-color': '#1b2350', 'fog-color': '#0b1024',
      'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.85, 'atmosphere-blend': 0,
    } as any,
    light: { anchor: 'map', color: '#aab4ff', intensity: 0.18, position: [1.4, 200, 40] },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': BG } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: ['in', ['get', 'class'], ['literal', ['park', 'grass', 'cemetery', 'pitch', 'playground']]], paint: { 'fill-color': '#0e1c2a', 'fill-opacity': 0.85 } },
      { id: 'park2', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#0e1c2a', 'fill-opacity': 0.85 } },
      { id: 'green', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'farmland']]], paint: { 'fill-color': '#0d1b27', 'fill-opacity': 0.8 } },
      { id: 'campus', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: ['in', ['get', 'class'], ['literal', ['school', 'college', 'university']]], paint: { 'fill-color': '#0e1330', 'fill-opacity': 0.9 } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#0a1a36' } },
      { id: 'water-edge', type: 'line', source: 'omt', 'source-layer': 'water', paint: { 'line-color': '#1b3566', 'line-width': 1, 'line-opacity': 0.6 } },
      { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': '#12264a', 'line-width': 1.2 } },
      { id: 'path', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['path', 'track']]], minzoom: 14,
        paint: { 'line-color': '#1a2350', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.4, 18, 1.6], 'line-dasharray': [2, 2] } },
      { id: 'road-minor', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['minor', 'service']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#141a3c', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 0.5, 17, 5, 19, 14] } },
      { id: 'road-major', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': road('#181f48', '#1c2452'), 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 12, 1, 17, 11, 19, 28] } },
      { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['rail', 'transit']]],
        paint: { 'line-color': '#232b5a', 'line-width': 1, 'line-dasharray': [3, 3] } },
      { id: 'building', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13,
        paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8], 0, '#0f1430', 40, '#151b40', 120, '#1e2556'],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, ['coalesce', ['get', 'render_height'], 8]],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.9, 'fill-extrusion-vertical-gradient': true,
        } },
      { id: 'water-name', type: 'symbol', source: 'omt', 'source-layer': 'water_name', filter: ['==', ['geometry-type'], 'LineString'],
        layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:zh-Hant'], ['get', 'name:zh'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'text-letter-spacing': 0.4 },
        paint: { 'text-color': '#3c5a96', 'text-halo-color': BG, 'text-halo-width': 1.2 } },
      { id: 'road-name', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 15.2,
        filter: ['in', ['get', 'class'], ['literal', ['primary', 'secondary', 'tertiary', 'trunk']]],
        layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:zh-Hant'], ['get', 'name:zh'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-max-angle': 30, 'symbol-spacing': 700, 'text-letter-spacing': 0.15 },
        paint: { 'text-color': '#4c5690', 'text-halo-color': BG, 'text-halo-width': 1.6, 'text-opacity': 0.75 } },
    ],
  } as StyleSpecification;
}

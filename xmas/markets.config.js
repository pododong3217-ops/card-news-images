/* Which places are on the map and when they open.
   Each market opens on its date at openTime in tz (when its video posts). Test with ?unlock=all
   or pretend another moment with ?now=2026-12-07T12:31:00%2B09:00 */
window.PV_MARKETS = {
  openTime: '12:30',
  tz: '+09:00',            // KST
  places: [
    { id: 'village',    name: 'Pixel Village',      opens: null,         lon: 4.6,   lat: 54.35 },
    { id: 'nuremberg',  name: 'Nuremberg',          opens: '2026-12-01', lon: 11.08, lat: 49.45 },
    { id: 'strasbourg', name: 'Strasbourg',         opens: '2026-12-04', lon: 7.75,  lat: 48.58 },
    { id: 'prague',     name: 'Prague',             opens: '2026-12-07', lon: 14.42, lat: 50.08 },
    { id: 'cologne',    name: 'Cologne',            opens: '2026-12-10', lon: 6.96,  lat: 50.94 },
    { id: 'vienna',     name: 'Vienna',             opens: '2026-12-13', lon: 16.37, lat: 48.21 },
    { id: 'space',      name: 'Christmas in Space', opens: '2026-12-16', space: true }
  ]
};

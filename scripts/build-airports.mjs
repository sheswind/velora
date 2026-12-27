// Regenerates src/lib/airports.json from OurAirports (public domain).
import { writeFileSync } from 'node:fs';
import tzlookup from 'tz-lookup';

const res = await fetch('https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv');
if (!res.ok) throw new Error(`OurAirports ${res.status}`);
const rows = []; let row = [], cell = '', q = false;
const text = await res.text();
for (let i = 0; i < text.length; i++) {
  const c = text[i];
  if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
  else if (c === '"') q = true;
  else if (c === ',') { row.push(cell); cell = ''; }
  else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
  else cell += c;
}
const head = rows.shift();
const at = (r, k) => r[head.indexOf(k)];
const out = rows
  .filter(r => /^(large|medium)_airport$/.test(at(r, 'type')) && at(r, 'iata_code') && at(r, 'scheduled_service') === 'yes')
  .map(r => {
    const lat = +(+at(r, 'latitude_deg')).toFixed(4), lon = +(+at(r, 'longitude_deg')).toFixed(4);
    // [iata, icao, name, city, country, lat, lon, elevationFt, isLarge, timeZone]
    return [at(r, 'iata_code'), at(r, 'icao_code') || at(r, 'ident'), at(r, 'name'), at(r, 'municipality'), at(r, 'iso_country'),
      lat, lon, +at(r, 'elevation_ft') || 0, at(r, 'type') === 'large_airport' ? 1 : 0, tzlookup(lat, lon)];
  });
writeFileSync('src/lib/airports.json', JSON.stringify(out));
console.log(`${out.length} airports`);

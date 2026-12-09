import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [directory] = process.argv.slice(2);
if (!directory) throw new Error('Pass the extracted data/json directory from docyx/pc-part-dataset');

const sources = [
  ['video-card', 95, row => /RTX (20|30|40|50)|RX (5[5-9]|6|7|9)|GTX 16|Arc [AB]/i.test(row.chipset), row =>
    [row.name.toLowerCase().includes(row.chipset.toLowerCase()) ? row.name : row.name + ' · ' + row.chipset,
      { length: row.length || 0 }]],
  ['cpu', 66, row => /Ryzen [3579]|Core i[3579]-(9|1[0-4])|Core Ultra/i.test(row.name) &&
    /Zen [2-5]|Coffee Lake Refresh|Comet Lake|Rocket Lake|Alder Lake|Raptor Lake|Arrow Lake/i.test(row.microarchitecture), row =>
    [row.name, { watts: row.tdp || 0, socket: cpuSocket(row.microarchitecture) }]],
  ['motherboard', 60, row => /^(AM4|AM5|LGA1200|LGA1700|LGA1851)$/.test(row.socket) &&
    /ASRock|Asus|Gigabyte|MSI/i.test(row.name), row =>
    [row.name, { socket: row.socket, format: boardFormat(row.form_factor), ram: row.socket === 'AM4' || row.socket === 'LGA1200' ? 'DDR4'
      : row.socket === 'AM5' || row.socket === 'LGA1851' ? 'DDR5' : /D4|DDR4/i.test(row.name) ? 'DDR4' : '' }]],
  ['memory', 62, row => [4, 5].includes(row.speed?.[0]) && row.modules?.[0] === 2 &&
    [8, 16, 24, 32].includes(row.modules?.[1]), row =>
    [row.name + ' · DDR' + row.speed[0] + '-' + row.speed[1] + (row.cas_latency ? ' CL' + row.cas_latency : ''),
      { ram: 'DDR' + row.speed[0] }]],
  ['internal-hard-drive', 46, row => row.type === 'SSD' && row.capacity >= 500 && row.capacity <= 4000, row =>
    [row.name + ' · ' + (row.capacity >= 1000 ? row.capacity / 1000 + ' To' : row.capacity + ' Go'), {}]],
  ['power-supply', 45, row => row.wattage >= 450 && row.wattage <= 1000 && ['ATX', 'SFX'].includes(row.type), row =>
    [row.name + ' · ' + row.wattage + ' W', { watts: row.wattage }]],
  ['case', 41, row => /^(ATX Mid Tower|MicroATX Mini Tower|Mini ITX Desktop)$/.test(row.type) &&
    /Fractal|Corsair|Cooler Master|Lian Li|Montech|NZXT|Phanteks|be quiet|Thermaltake/i.test(row.name), row =>
    [row.name + (row.color ? ' · ' + row.color : ''), { format: row.type === 'ATX Mid Tower' ? 'ATX,mATX,ITX'
      : row.type === 'MicroATX Mini Tower' ? 'mATX,ITX' : 'ITX' }]],
  ['cpu-cooler', 40, row => /Thermalright|Noctua|Deepcool|be quiet|ARCTIC|Corsair|Cooler Master/i.test(row.name), row =>
    [row.name, {}]],
];

function cpuSocket(architecture) {
  if (/^Zen [23]$/.test(architecture)) return 'AM4';
  if (/^Zen [45]$/.test(architecture)) return 'AM5';
  if (/Comet Lake|Rocket Lake/.test(architecture)) return 'LGA1200';
  if (/Alder Lake|Raptor Lake/.test(architecture)) return 'LGA1700';
  if (/Arrow Lake/.test(architecture)) return 'LGA1851';
  return '';
}

function boardFormat(format) {
  if (format === 'Micro ATX') return 'mATX';
  if (format === 'Mini ITX') return 'ITX';
  return format;
}

const output = sources.map(([source, limit, accepts, map]) => {
  const rows = JSON.parse(readFileSync(join(directory, source + '.json'), 'utf8'));
  const unique = new Map();
  for (const row of rows) {
    if (!accepts(row)) continue;
    const [name, specs] = map(row);
    const key = name.toLowerCase().replace(/\s+/g, ' ').trim();
    if (unique.has(key)) continue;
    const id = createHash('sha256').update(source + ':' + key).digest('hex').slice(0, 16);
    unique.set(key, ['ref-' + id, name, specs]);
    if (unique.size === limit) break;
  }
  console.log(source, unique.size);
  return [...unique.values()];
});

writeFileSync(new URL('../lib/builder-reference.json', import.meta.url),
  '[\n' + output.map(rows => '  [\n' + rows.map(row => '    ' + JSON.stringify(row)).join(',\n') + '\n  ]').join(',\n') + '\n]\n');

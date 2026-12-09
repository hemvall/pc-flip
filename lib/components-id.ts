export function identifyHardware(title: string, description = '') {
  const text = (title + '\n' + description).normalize('NFKC').toUpperCase();
  const match = (pattern: RegExp) => text.match(pattern);
  const titleText = title.toUpperCase();
  const gpu = match(/\b(RTX|GTX|RX|ARC)\s*([A-Z]?\d{3,4})(?:[\s-]*(TI(?:\s+SUPER)?|SUPER|XT(?:X)?|GRE))?\b/);
  const cpu = match(/\b(RYZEN\s+[3579]\s+\d{4}[A-Z0-9]*|(?:CORE\s+)?I[3579][ -]\d{4,5}[A-Z]*|CORE\s+ULTRA\s+[579]\s+\d{3}[A-Z]*)\b/);
  const memory = match(/\b(DDR[345])\b/);
  const capacityPattern = /\b(\d{1,4}(?:[.,]\d+)?)\s*(GB|GO|TB|TO)\b/;
  const capacity = titleText.match(capacityPattern) ?? match(capacityPattern);
  const speed = match(/\b(\d{4,5})\s*(?:MHZ|MT\/S)\b/);
  const socket = match(/\b(AM[345]\+?|LGA\s*\d{4,5}|TR4|STRX4)\b/);
  const chipset = match(/\b([ABHXZ]\d{3}[A-Z]?)\b/);
  const drive = match(/\b(NVME|SSD|HDD|SATA)\b/);
  const watts = match(/\b(\d{3,4})\s*W\b/);
  const psu = match(/\b((?:RM|HX|AX|TX|CX|SF|FOCUS|PRIME|PURE POWER|STRAIGHT POWER)[ -]?\d{3,4}[A-Z0-9]*)\b/);
  const size = capacity && capacity[1].replace(',', '.') + (['GO', 'GB'].includes(capacity[2]) ? 'GB' : 'TB');
  if (/\b(?:PC|TOUR)\s+(?:GAMER|GAMING|FIXE|COMPLET)\b/.test(titleText) || gpu && cpu) {
    return { label: 'PC complet', details: [gpu?.[0], cpu?.[0], size].filter(Boolean).join(' · '), key: null };
  }
  if (gpu) {
    const model = gpu.slice(1).filter(Boolean).join(' ');
    const vram = titleText.match(capacityPattern) ?? text.match(/\b(\d{1,3})\s*(GB|GO)\s*(?:DE\s+)?(?:VRAM|GDDR[56]X?)\b/);
    const memorySize = vram && ['GB', 'GO'].includes(vram[2]) ? vram[1] + 'GB' : null;
    return { label: model, details: memorySize ?? 'VRAM à vérifier', key: memorySize ? 'gpu:' + model + ':' + memorySize : null };
  }
  if (cpu) {
    const model = cpu[1].replace(/^CORE\s+(?=I)/, '').replace(/\s+/g, ' ');
    const generation = model.match(/\b(\d{4,5})[A-Z]*$/)?.[1];
    return { label: model, details: generation ? 'Série ' + generation.slice(0, generation.length - 3) + '000' : '', key: 'cpu:' + model };
  }
  if (memory) return { label: [size, memory[0], speed && speed[1] + ' MT/s'].filter(Boolean).join(' '), details: '', key: size && speed ? 'ram:' + size + ':' + memory[0] + ':' + speed[1] : null };
  if (chipset || socket) return { label: [chipset?.[0], socket?.[0]].filter(Boolean).join(' · '), details: 'Référence exacte de carte mère à vérifier', key: null };
  if (drive) return { label: [size, drive[0]].filter(Boolean).join(' '), details: 'Modèle et état SMART à vérifier', key: null };
  if (watts || psu) return { label: [psu?.[0], watts?.[0]].filter(Boolean).join(' · '), details: 'Référence et câbles à vérifier', key: null };
  return { label: '', details: '', key: null };
}

/** Format decimal feet as architectural feet-inches (e.g. 12.75 -> 12'-9"). */
export function formatFeetInches(ft: number): string {
  const sign = ft < 0 ? '-' : '';
  const totalInches = Math.round(Math.abs(ft) * 12);
  const wholeFeet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return `${sign}${wholeFeet}'-${inches}"`;
}

export function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

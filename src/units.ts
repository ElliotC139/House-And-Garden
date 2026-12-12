export type Units = 'metric' | 'imperial';

export function feetInches(m: number): string {
  const totalIn = Math.round(m / 0.0254);
  const ft = Math.floor(totalIn / 12);
  const inch = totalIn - ft * 12;
  return ft ? `${ft}'${inch}"` : `${inch}"`;
}

export function formatLen(m: number, u: Units): string {
  if (u === 'imperial') return feetInches(m);
  return m < 1 ? `${Math.round(m * 100)} cm` : `${m.toFixed(2)} m`;
}

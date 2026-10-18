/** A believable QR code: three finder squares + a scattered data pattern, drawn in row by row. */
export function Qr({ reveal = 1, className = 'block aspect-square w-full' }: { reveal?: number; className?: string }) {
  const N = 21;
  const finder = (r: number, c: number) => {
    for (const [fr, fc] of [[0, 0], [0, N - 7], [N - 7, 0]] as const) {
      const y = r - fr;
      const x = c - fc;
      if (y >= 0 && y < 7 && x >= 0 && x < 7) return y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4) ? 1 : 0;
      if (y >= -1 && y <= 7 && x >= -1 && x <= 7) return 0; // quiet ring around finders
    }
    return -1;
  };
  const cells: [number, number][] = [];
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const f = finder(r, c);
      const on = f === -1 ? ((Math.imul(r * 31 + c * 17 + 7, 2654435761) >>> 0) % 100) < 46 : f === 1;
      if (on && reveal > r / N) cells.push([r, c]);
    }
  return (
    <svg viewBox={`0 0 ${N} ${N}`} className={className} shapeRendering="crispEdges" aria-hidden>
      {cells.map(([r, c]) => <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#16181D" />)}
    </svg>
  );
}


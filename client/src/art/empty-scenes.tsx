import { useMyCar } from './my-car';
import { VehiclePicture } from './scene';

const INK = '#16181D';

/** The barrier is down: no ticket, no entry. The boom wobbles a little, impatiently. */
function Barrier() {
  return (
    <svg viewBox="0 0 240 110" className="w-full" aria-hidden>
      <rect x="0" y="96" width="240" height="14" fill="#2A2D35" rx="3" />
      <rect x="168" y="38" width="30" height="58" rx="4" fill={INK} />
      <rect x="174" y="46" width="18" height="12" rx="2" fill="#FF6B4A" className="sp-glow" />
      <g className="sp-honk">
        <rect x="20" y="62" width="160" height="9" rx="4.5" fill="#F4F2EC" stroke={INK} strokeWidth="2" />
        {[34, 66, 98, 130].map((x) => (
          <rect key={x} x={x} y="63" width="14" height="7" fill="#FF6B4A" />
        ))}
      </g>
      <rect x="16" y="70" width="6" height="26" fill={INK} />
      <text x="183" y="30" textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="9" fontWeight="700" fill={INK} opacity="0.6">
        NO TICKET
      </text>
    </svg>
  );
}

/** An empty bay with a chalk outline where a car should be. */
function EmptyBay() {
  return (
    <svg viewBox="0 0 240 110" className="w-full" aria-hidden>
      <rect x="0" y="0" width="240" height="110" rx="14" fill="#2A2D35" />
      <path d="M50 10 L50 100 M190 10 L190 100" stroke="#F4EFE6" strokeOpacity="0.7" strokeWidth="3" />
      <rect x="78" y="22" width="84" height="66" rx="18" fill="none" stroke="#F4EFE6" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="6 5" />
      <text x="120" y="59" textAnchor="middle" fontFamily="Anton, sans-serif" fontSize="14" fill="#C8E35A" letterSpacing="1">
        YOUR CAR HERE
      </text>
      <g className="sp-honk">
        <ellipse cx="206" cy="86" rx="9" ry="6" fill="#B9BCC6" />
        <circle cx="213" cy="80" r="4.5" fill="#8C8F98" />
        <path d="M217 80 L221 81 L217 82 Z" fill="#E9B949" />
        <circle cx="214" cy="79" r="1" fill={INK} />
      </g>
    </svg>
  );
}

/** A receipt with nothing on it. */
function Receipt() {
  return (
    <svg viewBox="0 0 240 110" className="w-full" aria-hidden>
      <g className="sp-honk">
        <path d="M84 6 L156 6 L156 96 L150 102 L144 96 L138 102 L132 96 L126 102 L120 96 L114 102 L108 96 L102 102 L96 96 L90 102 L84 96 Z" fill="#FFFDF8" stroke={INK} strokeWidth="2" />
        <text x="120" y="26" textAnchor="middle" fontFamily="Anton, sans-serif" fontSize="11" fill={INK}>
          SMARTPARK
        </text>
        {[38, 48, 58].map((y) => (
          <rect key={y} x="94" y={y} width="52" height="3" rx="1.5" fill={INK} opacity="0.12" />
        ))}
        <text x="120" y="84" textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="13" fontWeight="700" fill={INK}>
          ৳0.00
        </text>
      </g>
    </svg>
  );
}

/** Your car (the one you picked), driving on the spot. */
function Drive() {
  const car = useMyCar();
  return (
    <>
      <VehiclePicture spec={car} drive driver />
      <div className="-mt-1 h-1.5 rounded-full bg-[repeating-linear-gradient(90deg,#16181D33_0_18px,transparent_18px_34px)] motion-safe:animate-[sp-road_0.9s_linear_infinite]" />
    </>
  );
}

export type EmptyScene = 'drive' | 'barrier' | 'bay' | 'receipt';

export function EmptyArt({ scene = 'drive' }: { scene?: EmptyScene }) {
  return scene === 'barrier' ? <Barrier /> : scene === 'bay' ? <EmptyBay /> : scene === 'receipt' ? <Receipt /> : <Drive />;
}

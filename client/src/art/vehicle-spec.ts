import type { VehicleType } from '@/api/types';
import type { BodyStyle, CarSpec } from './vehicles';

/**
 * Maps a real vehicle (make, model, colour, type) to a toy-car body style and paint.
 * Body styles evoke each class of vehicle; no manufacturer logos or exact designs are used.
 */
const MODEL_STYLES: [RegExp, BodyStyle][] = [
  [/hilux|ranger|navara|f-?150|triton|tundra|tacoma|amarok|d-?max/i, 'pickup'],
  [/hiace|noah|voxy|alphard|vellfire|sprinter|transit|v-?class|previa|serena|odyssey|carnival|staria|urvan/i, 'van'],
  [/coupe|\b[2468] series\b|\bm[2468]\b|amg gt|911|mustang|camaro|gt86|gr86|brz|supra|\bz4\b|\brc\b|\btt\b|cayman|corvette|clk|cls/i, 'coupe'],
  [
    /x-?trail|outlander|pajero|corolla cross|vezel|hr-?v|cr-?v|rav4|\bx[1-7]\b|\bix\b|gl[abces]|\bq[2-8]\b|tucson|santa ?fe|sportage|sorento|prado|land ?cruiser|fortuner|harrier|rush|atto ?3|creta|seltos|kona|cx-?[3-9]|forester|outback|tiguan|touareg|xc[469]0|range rover|defender|discovery|model [xy]|\beq[bce] suv/i,
    'suv',
  ],
  [/ioniq ?5|ioniq|golf|polo|swift|yaris|vitz|aqua|fit\b|jazz|leaf|i3\b|a-?class|\ba[13]\b|mini|march|note|picanto|i10|i20|zoe|bolt|dolphin|\bid\.?3/i, 'hatch'],
];

const EV_MODELS = /ioniq|leaf|tesla|model [3sxy]|atto|seal|dolphin|\bi[34x]\b|\bix\b|eq[abces]|e-?tron|taycan|bolt|\bid\.|zoe|kona electric|mustang mach/i;

const COLORS: [RegExp, string][] = [
  [/pearl/i, '#f3f1ec'],
  [/white/i, '#f4f5f7'],
  [/silver/i, '#c9ced6'],
  [/grey|gray|graphite/i, '#7a8494'],
  [/black|midnight/i, '#1d2230'],
  [/navy/i, '#1f3566'],
  [/blue/i, '#2f62f0'],
  [/maroon|burgundy/i, '#7b1f2b'],
  [/red/i, '#e0353b'],
  [/orange/i, '#f07a2b'],
  [/yellow/i, '#f5c542'],
  [/green|teal/i, '#14a38b'],
  [/brown|bronze/i, '#8a5a3c'],
  [/gold|sand|beige|champagne/i, '#d9c39a'],
];

export function colorHex(name?: string | null) {
  if (!name) return '#c9ced6';
  return COLORS.find(([re]) => re.test(name))?.[1] ?? '#c9ced6';
}

export function vehicleSpec(v: { vehicleType: VehicleType; make?: string; model?: string; color?: string | null }): CarSpec {
  const color = colorHex(v.color);
  if (v.vehicleType === 'MOTORCYCLE') return { body: 'moto', color };
  const name = `${v.make ?? ''} ${v.model ?? ''}`;
  const ev = v.vehicleType === 'EV' || EV_MODELS.test(name);
  if (v.vehicleType === 'VAN') return { body: 'van', color, ev };
  const body = MODEL_STYLES.find(([re]) => re.test(name))?.[1] ?? 'sedan';
  return { body, color, ev };
}

/** Showcase line-up used where no specific vehicle is involved. */
export const SHOWCASE: { id: string; label: string; spec: CarSpec; blurb: string }[] = [
  { id: 'sedan', label: 'Executive sedan', spec: { body: 'sedan', color: '#e9ecf1' }, blurb: 'Standard and compact bays' },
  { id: 'ev', label: 'Electric', spec: { body: 'hatch', color: '#2f62f0', ev: true }, blurb: 'EV charging bays' },
  { id: 'suv', label: 'SUV', spec: { body: 'suv', color: '#1d2230' }, blurb: 'Large and accessible bays' },
  { id: 'coupe', label: 'Sport coupe', spec: { body: 'coupe', color: '#e0353b' }, blurb: 'Any standard bay' },
  { id: 'van', label: 'Van', spec: { body: 'van', color: '#f4f5f7' }, blurb: 'Large-vehicle bays' },
  { id: 'moto', label: 'Motorcycle', spec: { body: 'moto', color: '#14a38b' }, blurb: 'Motorcycle bays' },
];

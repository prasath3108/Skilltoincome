export interface AccentPreset {
  name: string;
  hex: string;
}

export const DEFAULT_ACCENT_COLOR = '#4f46e5';

export const ACCENT_PRESETS: AccentPreset[] = [
  { name: 'Indigo', hex: '#4f46e5' },
  { name: 'Royal Blue', hex: '#2563eb' },
  { name: 'Teal', hex: '#0d9488' },
  { name: 'Emerald', hex: '#059669' },
  { name: 'Amber', hex: '#d97706' },
  { name: 'Rose', hex: '#e11d48' },
  { name: 'Violet', hex: '#7c3aed' },
  { name: 'Slate', hex: '#334155' },
];

const STORAGE_KEY = 'skill_planner_accent_color';

const INDIGO_CSS_VARS = [
  '--color-indigo-50',
  '--color-indigo-100',
  '--color-indigo-200',
  '--color-indigo-300',
  '--color-indigo-400',
  '--color-indigo-500',
  '--color-indigo-600',
  '--color-indigo-700',
  '--color-indigo-800',
  '--color-indigo-900',
  '--color-indigo-950',
] as const;

export function normalizeHex(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toLowerCase();
    return `#${expanded}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  return null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r * (1 - w) + b.r * w,
    a.g * (1 - w) + b.g * w,
    a.b * (1 - w) + b.b * w
  );
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const linear = [r, g, b].map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function ensureAccessiblePrimary(hex: string): string {
  let candidate = hex;
  // Ensure white text on bg-indigo-600 retains readable contrast even for very bright picks
  for (let i = 0; i < 12; i++) {
    if (relativeLuminance(candidate) <= 0.24) break;
    candidate = mixHex(candidate, '#000000', 0.14);
  }
  return candidate;
}

export function applyAccentColor(hexInput: string): string {
  const normalized = normalizeHex(hexInput) || DEFAULT_ACCENT_COLOR;
  const root = document.documentElement;

  if (normalized === DEFAULT_ACCENT_COLOR) {
    for (const cssVar of INDIGO_CSS_VARS) {
      root.style.removeProperty(cssVar);
    }
    return DEFAULT_ACCENT_COLOR;
  }

  const shade600 = ensureAccessiblePrimary(normalized);
  const palette: Record<(typeof INDIGO_CSS_VARS)[number], string> = {
    '--color-indigo-50': mixHex(normalized, '#ffffff', 0.92),
    '--color-indigo-100': mixHex(normalized, '#ffffff', 0.84),
    '--color-indigo-200': mixHex(normalized, '#ffffff', 0.68),
    '--color-indigo-300': mixHex(normalized, '#ffffff', 0.48),
    '--color-indigo-400': mixHex(normalized, '#ffffff', 0.28),
    '--color-indigo-500': normalized,
    '--color-indigo-600': shade600,
    '--color-indigo-700': mixHex(shade600, '#000000', 0.16),
    '--color-indigo-800': mixHex(shade600, '#000000', 0.30),
    '--color-indigo-900': mixHex(normalized, '#0f172a', 0.68),
    '--color-indigo-950': mixHex(normalized, '#020617', 0.82),
  };

  for (const [cssVar, value] of Object.entries(palette)) {
    root.style.setProperty(cssVar, value);
  }

  return normalized;
}

export function loadSavedAccentColor(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const normalized = normalizeHex(saved);
      if (normalized) return normalized;
    }
  } catch {
    // ignore storage access errors
  }
  return DEFAULT_ACCENT_COLOR;
}

export function saveAndApplyAccentColor(hexInput: string): string {
  const applied = applyAccentColor(hexInput);
  try {
    if (applied === DEFAULT_ACCENT_COLOR) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, applied);
    }
  } catch {
    // ignore storage access errors
  }
  return applied;
}

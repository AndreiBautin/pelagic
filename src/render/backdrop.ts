// The composer tone-maps every pixel, including the clear colour, with the
// same ACES fit Three.js uses. Clearing with the display colour directly
// would crush #030907 to black, so solve for the linear value that the
// output pass turns back into the requested flat backdrop.

export type Rgb = readonly [number, number, number];

// Column-major, as written in Three.js' tonemapping shader chunk.
const INPUT = [
  [0.59719, 0.076, 0.0284],
  [0.35458, 0.90834, 0.13383],
  [0.04823, 0.01566, 0.83777],
] as const;
const OUTPUT = [
  [1.60475, -0.10208, -0.00327],
  [-0.53108, 1.10813, -0.07276],
  [-0.07367, -0.00605, 1.07602],
] as const;

const multiply = (columns: typeof INPUT | typeof OUTPUT, v: Rgb): Rgb => [
  columns[0][0] * v[0] + columns[1][0] * v[1] + columns[2][0] * v[2],
  columns[0][1] * v[0] + columns[1][1] * v[1] + columns[2][1] * v[2],
  columns[0][2] * v[0] + columns[1][2] * v[1] + columns[2][2] * v[2],
];

function invert(columns: typeof INPUT | typeof OUTPUT): number[][] {
  // Row-major copy of the matrix the columns describe, then a 3x3 adjugate.
  const m = [0, 1, 2].map((r) => [0, 1, 2].map((c) => columns[c]![r]!));
  const [a, b, c] = m[0]!,
    [d, e, f] = m[1]!,
    [g, h, i] = m[2]!;
  const det =
    a! * (e! * i! - f! * h!) -
    b! * (d! * i! - f! * g!) +
    c! * (d! * h! - e! * g!);
  return [
    [e! * i! - f! * h!, c! * h! - b! * i!, b! * f! - c! * e!],
    [f! * g! - d! * i!, a! * i! - c! * g!, c! * d! - a! * f!],
    [d! * h! - e! * g!, b! * g! - a! * h!, a! * e! - b! * d!],
  ].map((row) => row.map((value) => value / det));
}
const rows = (m: number[][], v: Rgb): Rgb => [
  m[0]![0]! * v[0] + m[0]![1]! * v[1] + m[0]![2]! * v[2],
  m[1]![0]! * v[0] + m[1]![1]! * v[1] + m[1]![2]! * v[2],
  m[2]![0]! * v[0] + m[2]![1]! * v[1] + m[2]![2]! * v[2],
];

const fit = (v: number): number =>
  (v * (v + 0.0245786) - 0.000090537) /
  (v * (0.983729 * v + 0.432951) + 0.238081);

function unfit(y: number): number {
  // Positive root of (1-0.983729y)v² + (0.0245786-0.432951y)v - (0.000090537+0.238081y) = 0.
  const a = 1 - 0.983729 * y,
    b = 0.0245786 - 0.432951 * y,
    c = -(0.000090537 + 0.238081 * y);
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
}

export const srgbToLinear = (c: number): number =>
  c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

/** Linear output of Three.js' ACESFilmicToneMapping before sRGB encoding. */
export function acesFilmic(linear: Rgb, exposure: number): Rgb {
  const scaled = linear.map((v) => (v * exposure) / 0.6) as unknown as Rgb;
  const fitted = multiply(INPUT, scaled).map(fit) as unknown as Rgb;
  return multiply(OUTPUT, fitted).map((v) =>
    Math.min(1, Math.max(0, v)),
  ) as unknown as Rgb;
}

/**
 * The linear clear colour that the tone-mapped output pass displays as `hex`.
 * Valid for dark, in-gamut colours such as the PELAGIC backdrop.
 */
export function backdropClearColor(hex: number, exposure: number): Rgb {
  if (!Number.isInteger(hex) || hex < 0 || hex > 0xffffff)
    throw new RangeError('Backdrop colour must be a 24-bit hex value');
  if (!Number.isFinite(exposure) || exposure <= 0)
    throw new RangeError('Exposure must be positive');
  const display: Rgb = [
    srgbToLinear(((hex >> 16) & 255) / 255),
    srgbToLinear(((hex >> 8) & 255) / 255),
    srgbToLinear((hex & 255) / 255),
  ];
  const fitted = rows(invert(OUTPUT), display).map(unfit) as unknown as Rgb;
  return rows(invert(INPUT), fitted).map((v) =>
    Math.max(0, (v * 0.6) / exposure),
  ) as unknown as Rgb;
}

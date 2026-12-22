export interface FrequencyPeak {
  periodMinutes: number;
  periodLabel: string;
  rank: number;
}

export interface SpectrumPoint {
  periodMinutes: number;
  power: number; // relative to the strongest point shown, 0-1
  isPeak?: boolean;
}

export interface FrequencyAnalysis {
  /** Statistically significant repeat periods, strongest first. Often empty. */
  dominantPeriods: FrequencyPeak[];
  /** Empty when there are no significant periods. */
  spectrum: SpectrumPoint[];
}

function nextPowerOf2(n: number): number {
  return 1 << Math.ceil(Math.log2(n));
}

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  // Butterfly stages
  for (let len = 2; len <= n; len *= 2) {
    const halfLen = len / 2;
    const angle = (-2 * Math.PI) / len;
    const wRe = Math.cos(angle);
    const wIm = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let curRe = 1;
      let curIm = 0;
      for (let j = 0; j < halfLen; j++) {
        const u = i + j;
        const v = u + halfLen;
        const tRe = curRe * re[v] - curIm * im[v];
        const tIm = curRe * im[v] + curIm * re[v];
        re[v] = re[u] - tRe;
        im[v] = im[u] - tIm;
        re[u] += tRe;
        im[u] += tIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
}

export function formatPeriod(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 1440) return `${(minutes / 60).toFixed(1)} hr`;
  return `${(minutes / 1440).toFixed(1)} days`;
}

const MIN_PERIOD = 5; // minutes
const MIN_CYCLES = 3; // a period must repeat this often within the data
const MIN_ARRIVALS = 5;
const HARMONICS = 8;
const MAX_PERIODS = 5;
const FALSE_ALARM_RATE = 0.01;
const MAX_CHART_POINTS = 500;

/**
 * Power spectrum scaled so that random arrivals average 1. Bursty traffic raises
 * whole stretches of the spectrum, so each stretch is also divided by its own
 * background level (lower quartile, which narrow periodic lines barely move).
 */
function whitenedSpectrum(arrivals: number[], fftSize: number): Float64Array {
  const n = arrivals.length;
  const mean = arrivals.reduce((a, b) => a + b, 0) / n;
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);
  let energy = 0;
  for (let i = 0; i < n; i++) {
    const hann = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
    re[i] = (arrivals[i] - mean) * hann;
    energy += re[i] * re[i];
  }
  const half = fftSize / 2;
  const power = new Float64Array(half + 1);
  if (energy === 0) return power;

  fft(re, im);
  for (let k = 1; k <= half; k++) power[k] = (re[k] * re[k] + im[k] * im[k]) / energy;

  const QUARTILE_OF_NOISE = Math.log(4 / 3); // lower quartile of Exp(1)
  const raw = power.slice();
  // Compare each stretch with its close neighbours only: burst traffic fades
  // with frequency, so a wide window would misjudge the background.
  const cycle = fftSize / n; // bins per independent frequency
  for (let lo = 1; lo <= half; ) {
    const hi = Math.min(half, lo + Math.ceil(Math.max(8 * cycle, lo * 0.05)));
    const margin = Math.ceil(Math.max(20 * cycle, lo * 0.05));
    const from = Math.max(1, lo - margin);
    const around = raw.slice(from, Math.min(half, Math.max(hi, from + 2 * margin)) + 1).sort();
    const background = Math.max(1, around[around.length >> 2] / QUARTILE_OF_NOISE);
    for (let k = lo; k <= hi; k++) power[k] /= background;
    lo = hi + 1;
  }
  return power;
}

/**
 * H-test (de Jager et al. 1989): evidence that arrivals repeat at bin k, pooled
 * over its first harmonics. Pooling is what lets a job that fires briefly once a
 * day score at "1 day" instead of at 12h, 8h, 6h and so on. Bins with little
 * power of their own score 0: they only borrow it from a shorter real period.
 */
function hScore(power: Float64Array, k: number): number {
  let sum = 0;
  let best = 0;
  let strongest = 0;
  for (let m = 1; m <= HARMONICS && m * k < power.length; m++) {
    const p = power[m * k];
    strongest = Math.max(strongest, p);
    sum += 2 * p;
    best = Math.max(best, sum - 4 * m + 4);
  }
  return power[k] >= 0.25 * strongest ? best : 0;
}

/** Find repeating periods in a series of session arrivals per minute. */
export function analyzeFrequency(arrivals: number[]): FrequencyAnalysis | null {
  const n = arrivals.length;
  const total = arrivals.reduce((a, b) => a + b, 0);
  if (n < MIN_PERIOD * MIN_CYCLES * 2 || total < MIN_ARRIVALS) return null;

  // Pad 4x so harmonics land close to whole multiples of the fundamental's bin.
  const fftSize = nextPowerOf2(4 * n);
  const power = whitenedSpectrum(arrivals, fftSize);
  const minBin = Math.ceil((MIN_CYCLES * fftSize) / n);
  const maxBin = Math.floor(fftSize / MIN_PERIOD);
  const lineWidth = Math.ceil((2 * fftSize) / n);
  // P(H > h) = exp(-0.4h) for random arrivals, tested at every bin.
  const threshold = Math.log((maxBin - minBin + 1) / FALSE_ALARM_RATE) / 0.4;

  const residual = power.slice();
  const found: number[] = [];
  while (found.length < MAX_PERIODS) {
    const scores = new Float64Array(maxBin + 2);
    let top = minBin;
    for (let k = minBin; k <= maxBin; k++) {
      scores[k] = hScore(residual, k);
      if (scores[k] > scores[top]) top = k;
    }
    if (scores[top] < threshold) break;

    // A brief job scores about the same at all of its harmonics: prefer the
    // longest period that explains the data nearly as well.
    let fundamental = top;
    for (let ratio = Math.floor(top / minBin); ratio > 1 && fundamental === top; ratio--) {
      const centre = Math.round(top / ratio);
      let best = centre;
      for (let k = Math.max(minBin, centre - 2); k <= centre + 2; k++) {
        if (scores[k] > scores[best]) best = k;
      }
      if (best >= minBin && scores[best] >= 0.7 * scores[top]) fundamental = best;
    }
    found.push(fundamental);

    // Remove this period and its harmonics, then look again. A line much
    // stronger than the family is a separate job, so it stays.
    let familyMax = 0;
    for (let m = 1; m <= HARMONICS && m * fundamental < residual.length; m++) {
      familyMax = Math.max(familyMax, residual[m * fundamental]);
    }
    for (let m = 1; m * fundamental < residual.length; m++) {
      const drift = lineWidth + Math.ceil(m / 2);
      const lo = Math.max(1, m * fundamental - drift);
      const hi = Math.min(residual.length - 1, m * fundamental + drift);
      for (let k = lo; k <= hi; k++) {
        if (residual[k] <= 1.5 * familyMax) residual[k] = 0;
      }
    }
  }

  if (found.length === 0) return { dominantPeriods: [], spectrum: [] };

  let maxPower = 0;
  for (let k = minBin; k <= maxBin; k++) maxPower = Math.max(maxPower, power[k]);

  // Longest period first. Thin out for the chart, keeping each step's maximum.
  const step = Math.ceil((maxBin - minBin + 1) / MAX_CHART_POINTS);
  const spectrum: SpectrumPoint[] = [];
  for (let lo = minBin; lo <= maxBin; lo += step) {
    let best = lo;
    for (let k = lo; k < lo + step && k <= maxBin; k++) if (power[k] > power[best]) best = k;
    spectrum.push({ periodMinutes: fftSize / best, power: power[best] / maxPower });
  }
  for (const k of found) {
    spectrum.push({ periodMinutes: fftSize / k, power: power[k] / maxPower, isPeak: true });
  }
  spectrum.sort((a, b) => b.periodMinutes - a.periodMinutes);

  return {
    dominantPeriods: found.map((k, i) => ({
      periodMinutes: fftSize / k,
      periodLabel: formatPeriod(fftSize / k),
      rank: i + 1,
    })),
    spectrum,
  };
}

import { clamp } from './math';
export class AdaptiveQuality {
  ratio: number;
  private total = 0;
  private samples = 0;
  private warmup = 120;
  readonly ceiling: number;
  constructor(ceiling: number) {
    this.ceiling = ceiling;
    this.ratio = ceiling;
  }
  sample(milliseconds: number): boolean {
    if (
      !Number.isFinite(milliseconds) ||
      milliseconds <= 0 ||
      milliseconds > 120
    )
      return false;
    if (this.warmup-- > 0) return false;
    this.total += milliseconds;
    this.samples++;
    if (this.samples < 180) return false;
    const average = this.total / this.samples;
    this.samples = 0;
    this.total = 0;
    const next = clamp(
      average > 25
        ? this.ratio * 0.8
        : average < 18
          ? this.ratio + 0.1
          : this.ratio,
      0.65,
      this.ceiling,
    );
    if (Math.abs(next - this.ratio) < 0.04) return false;
    this.ratio = next;
    return true;
  }
}

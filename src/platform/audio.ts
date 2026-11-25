export class OceanAudio {
  private context: AudioContext | undefined;
  private master: GainNode | undefined;
  enabled = false;
  async toggle(): Promise<boolean> {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.context.destination);
      for (const frequency of [55, 82.5, 110.12]) {
        const oscillator = this.context.createOscillator(),
          gain = this.context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.value = 0.018;
        oscillator.connect(gain);
        gain.connect(this.master);
        oscillator.start();
      }
    }
    await this.context.resume();
    this.enabled = !this.enabled;
    this.master!.gain.setTargetAtTime(
      this.enabled ? 0.7 : 0,
      this.context.currentTime,
      0.5,
    );
    return this.enabled;
  }
  pulse(): void {
    if (!this.enabled || !this.context || !this.master) return;
    const ctx = this.context,
      oscillator = ctx.createOscillator(),
      gain = ctx.createGain(),
      now = ctx.currentTime;
    oscillator.frequency.setValueAtTime(440, now);
    oscillator.frequency.exponentialRampToValueAtTime(110, now + 1.8);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start();
    oscillator.stop(now + 2.6);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
  }
  suspend(): void {
    if (this.context) void this.context.suspend();
  }
  resume(): void {
    if (this.context && this.enabled) void this.context.resume();
  }
}

export type AudioState =
  | 'off'
  | 'on'
  | 'suspended'
  | 'unavailable'
  | 'disposed';
interface Voice {
  oscillator: OscillatorNode;
  gain: GainNode;
}
const drones = [55, 82.5, 110.12] as const;
const quietly = (action: () => void): void => {
  try {
    action();
  } catch {
    // Released, stopped or lost nodes are already silent.
  }
};

/**
 * Optional ambient sound. Nothing is created until an explicit enable request,
 * which must run inside a user gesture. One context is owned per page; every
 * asynchronous resume/suspend is settled here, and stale results are discarded
 * by request epoch so a late resume can never turn sound on behind a hidden or
 * disposed page.
 */
export class OceanAudio {
  onchange: ((state: AudioState) => void) | undefined;
  private context: AudioContext | undefined;
  private master: GainNode | undefined;
  private drones: Voice[] = [];
  private readonly pending = new Set<Voice>();
  private current: AudioState = 'off';
  private wanted = false;
  private hidden = false;
  private epoch = 0;
  private readonly createContext: () => AudioContext;
  readonly maxPending: number;
  constructor(
    createContext: () => AudioContext = () => new AudioContext(),
    maxPending = 6,
  ) {
    this.createContext = createContext;
    this.maxPending = maxPending;
  }
  get state(): AudioState {
    return this.current;
  }
  get pendingPulses(): number {
    return this.pending.size;
  }
  toggle(): Promise<AudioState> {
    return this.setEnabled(!this.wanted);
  }
  async setEnabled(enabled: boolean): Promise<AudioState> {
    if (this.current === 'disposed') return 'disposed';
    const ticket = ++this.epoch;
    if (!enabled) {
      this.wanted = false;
      this.fade(0);
      return this.set('off');
    }
    if (this.hidden) return this.current;
    this.wanted = true;
    try {
      if (this.context?.state === 'closed') this.discard();
      if (!this.context) this.build();
    } catch {
      this.discard();
      return this.fail();
    }
    return this.activate(ticket);
  }
  /** Visibility only suspends or resumes an existing context; it never creates one. */
  async setHidden(hidden: boolean): Promise<AudioState> {
    if (this.current === 'disposed' || hidden === this.hidden)
      return this.current;
    this.hidden = hidden;
    const ticket = ++this.epoch;
    const context = this.context;
    if (!context) return this.current;
    if (!hidden) return this.wanted ? this.activate(ticket) : this.current;
    if (this.wanted) this.set('suspended');
    await this.suspend(context);
    return this.current;
  }
  pulse(): boolean {
    const context = this.context,
      master = this.master;
    if (
      this.current !== 'on' ||
      this.hidden ||
      !context ||
      !master ||
      context.state !== 'running' ||
      this.pending.size >= this.maxPending
    )
      return false;
    let voice: Voice | undefined;
    try {
      voice = {
        oscillator: context.createOscillator(),
        gain: context.createGain(),
      };
      this.pending.add(voice);
      const { oscillator, gain } = voice,
        owned = voice,
        now = context.currentTime;
      oscillator.frequency.setValueAtTime(440, now);
      oscillator.frequency.exponentialRampToValueAtTime(110, now + 1.8);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.onended = () => this.release(owned);
      oscillator.start();
      oscillator.stop(now + 2.6);
      return true;
    } catch {
      if (voice) this.release(voice);
      return false;
    }
  }
  /** Idempotent: stops and disconnects every owned node, then closes the context. */
  dispose(): void {
    if (this.current === 'disposed') return;
    this.epoch++;
    this.wanted = false;
    this.set('disposed');
    this.discard();
  }
  private build(): void {
    const context = this.createContext();
    this.context = context;
    context.onstatechange = () => this.observe(context);
    const master = context.createGain();
    this.master = master;
    master.gain.value = 0;
    master.connect(context.destination);
    for (const frequency of drones) {
      const oscillator = context.createOscillator(),
        gain = context.createGain();
      this.drones.push({ oscillator, gain });
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.value = 0.018;
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start();
    }
  }
  private async activate(ticket: number): Promise<AudioState> {
    const context = this.context;
    if (!context) return this.fail();
    try {
      await context.resume();
    } catch {
      return ticket === this.epoch ? this.fail() : this.current;
    }
    if (ticket !== this.epoch || context !== this.context) {
      if (this.hidden && context === this.context) await this.suspend(context);
      return this.current;
    }
    if (context.state !== 'running') return this.fail();
    this.fade(0.7);
    return this.set('on');
  }
  private async suspend(context: AudioContext): Promise<void> {
    try {
      await context.suspend();
    } catch {
      // A lost or closed context is already silent; showing again retries.
    }
  }
  private observe(context: AudioContext): void {
    if (context !== this.context || this.current !== 'on' || this.hidden)
      return;
    if (context.state !== 'running') this.fail();
  }
  private fail(): AudioState {
    this.wanted = false;
    this.fade(0);
    return this.set('unavailable');
  }
  private fade(target: number): void {
    const context = this.context,
      master = this.master;
    if (context && master)
      quietly(() =>
        master.gain.setTargetAtTime(target, context.currentTime, 0.5),
      );
  }
  private set(state: AudioState): AudioState {
    if (state !== this.current) {
      this.current = state;
      this.onchange?.(state);
    }
    return state;
  }
  private release(voice: Voice): void {
    if (!this.pending.delete(voice)) return;
    voice.oscillator.onended = null;
    quietly(() => voice.oscillator.disconnect());
    quietly(() => voice.gain.disconnect());
  }
  private discard(): void {
    const context = this.context,
      master = this.master;
    this.context = undefined;
    this.master = undefined;
    for (const voice of [...this.pending]) {
      quietly(() => voice.oscillator.stop());
      this.release(voice);
    }
    for (const { oscillator, gain } of this.drones) {
      quietly(() => oscillator.stop());
      quietly(() => oscillator.disconnect());
      quietly(() => gain.disconnect());
    }
    this.drones = [];
    if (master) quietly(() => master.disconnect());
    if (!context) return;
    context.onstatechange = null;
    if (context.state !== 'closed')
      quietly(() => {
        context.close().catch(() => undefined);
      });
  }
}

interface Visibility extends EventTarget {
  readonly hidden: boolean;
}
/**
 * The page's only audio lifecycle listeners. A persisted pagehide (BFCache)
 * suspends and keeps the context; a final pagehide closes it and runs `close`
 * once. Visibility and pageshow never create a context.
 */
export function bindAudioLifecycle(
  audio: OceanAudio,
  page: EventTarget,
  visibility: Visibility,
  close: () => void,
): void {
  let closed = false;
  const persisted = (event: Event): boolean =>
    (event as PageTransitionEvent).persisted === true;
  visibility.addEventListener('visibilitychange', () => {
    void audio.setHidden(visibility.hidden);
  });
  page.addEventListener('pagehide', (event) => {
    if (persisted(event)) {
      void audio.setHidden(true);
      return;
    }
    if (closed) return;
    closed = true;
    audio.dispose();
    close();
  });
  page.addEventListener('pageshow', (event) => {
    if (persisted(event)) void audio.setHidden(visibility.hidden);
  });
}

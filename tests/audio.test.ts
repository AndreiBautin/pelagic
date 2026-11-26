import { describe, expect, it } from 'vitest';
import {
  OceanAudio,
  bindAudioLifecycle,
  type AudioState,
} from '../src/platform/audio';

const at = <T>(list: T[], index: number): T => {
  const item = list[index];
  if (item === undefined) throw new Error(`missing item ${index}`);
  return item;
};
// Structural fakes of the Web Audio nodes OceanAudio uses. They record the
// real schedule calls; they establish graph shape and lifecycle, not sound.
type Call = [string, ...number[]];
class FakeParam {
  value = 0;
  calls: Call[] = [];
  setValueAtTime(value: number, time: number): void {
    this.calls.push(['set', value, time]);
  }
  linearRampToValueAtTime(value: number, time: number): void {
    this.calls.push(['linear', value, time]);
  }
  exponentialRampToValueAtTime(value: number, time: number): void {
    this.calls.push(['exponential', value, time]);
  }
  setTargetAtTime(value: number, time: number, constant: number): void {
    this.calls.push(['target', value, time, constant]);
  }
}
class FakeNode {
  outputs: FakeNode[] = [];
  disconnects = 0;
  connect(node: FakeNode): FakeNode {
    this.outputs.push(node);
    return node;
  }
  disconnect(): void {
    this.disconnects++;
    this.outputs = [];
  }
}
class FakeGain extends FakeNode {
  gain = new FakeParam();
}
class FakeOscillator extends FakeNode {
  type = 'sine';
  frequency = new FakeParam();
  started = 0;
  stops: (number | undefined)[] = [];
  onended: (() => void) | null = null;
  start(): void {
    this.started++;
  }
  stop(when?: number): void {
    if (!this.started) throw new Error('InvalidStateError');
    this.stops.push(when);
  }
}
interface Deferred {
  resolve: () => void;
  reject: (error: Error) => void;
}
class FakeContext {
  state: string = 'suspended';
  currentTime = 3;
  destination = new FakeNode();
  gains: FakeGain[] = [];
  oscillators: FakeOscillator[] = [];
  onstatechange: (() => void) | null = null;
  resumeMode: 'run' | 'reject' | 'stay' | 'manual' = 'run';
  suspendRejects = false;
  closeRejects = false;
  resumes = 0;
  suspends = 0;
  closes = 0;
  waiting: Deferred[] = [];
  createGain(): FakeGain {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  createOscillator(): FakeOscillator {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }
  resume(): Promise<void> {
    this.resumes++;
    if (this.resumeMode === 'reject')
      return Promise.reject(new Error('NotAllowedError'));
    if (this.resumeMode === 'stay') return Promise.resolve();
    if (this.resumeMode === 'manual')
      return new Promise((resolve, reject) =>
        this.waiting.push({
          resolve: () => {
            this.change('running');
            resolve();
          },
          reject,
        }),
      );
    if (this.state === 'closed')
      return Promise.reject(new Error('InvalidStateError'));
    this.change('running');
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.suspends++;
    if (this.suspendRejects)
      return Promise.reject(new Error('InvalidStateError'));
    if (this.state !== 'closed') this.change('suspended');
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.closes++;
    this.change('closed');
    return this.closeRejects
      ? Promise.reject(new Error('InvalidStateError'))
      : Promise.resolve();
  }
  change(state: string): void {
    if (state === this.state) return;
    this.state = state;
    this.onstatechange?.();
  }
  get master(): FakeGain {
    return at(this.gains, 0);
  }
  get drones(): FakeOscillator[] {
    return this.oscillators.slice(0, 3);
  }
}
const harness = (maxPending?: number) => {
  const contexts: FakeContext[] = [];
  let next: (() => FakeContext) | undefined;
  const audio = new OceanAudio(() => {
    const context = next ? next() : new FakeContext();
    contexts.push(context);
    return context as unknown as AudioContext;
  }, maxPending);
  const changes: AudioState[] = [];
  audio.onchange = (state) => changes.push(state);
  return {
    audio,
    contexts,
    changes,
    use(factory: () => FakeContext) {
      next = factory;
    },
  };
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('OceanAudio graph', () => {
  it('starts silent and only creates a context on an explicit enable', async () => {
    const { audio, contexts } = harness();
    expect(audio.state).toBe('off');
    expect(audio.pulse()).toBe(false);
    await audio.setHidden(true);
    await audio.setHidden(false);
    expect(contexts).toHaveLength(0);
    expect(await audio.toggle()).toBe('on');
    expect(contexts).toHaveLength(1);
  });

  it('builds the original drone graph behind a silent master and fades it', async () => {
    const { audio, contexts } = harness();
    const pending = audio.setEnabled(true);
    const context = at(contexts, 0);
    // Synchronously inside the gesture: graph exists, master is still silent.
    expect(context.master.gain.value).toBe(0);
    expect(context.master.gain.calls).toEqual([]);
    expect(context.master.outputs).toEqual([context.destination]);
    expect(context.drones.map((o) => o.frequency.value)).toEqual([
      55, 82.5, 110.12,
    ]);
    for (const [index, oscillator] of context.drones.entries()) {
      const gain = at(context.gains, index + 1);
      expect(oscillator.type).toBe('sine');
      expect(oscillator.started).toBe(1);
      expect(oscillator.outputs).toEqual([gain]);
      expect(gain.gain.value).toBe(0.018);
      expect(gain.outputs).toEqual([context.master]);
    }
    expect(await pending).toBe('on');
    expect(context.master.gain.calls).toEqual([['target', 0.7, 3, 0.5]]);
    context.currentTime = 9;
    expect(await audio.toggle()).toBe('off');
    expect(context.master.gain.calls.at(-1)).toEqual(['target', 0, 9, 0.5]);
    expect(await audio.toggle()).toBe('on');
    expect(contexts).toHaveLength(1);
    expect(context.oscillators).toHaveLength(3);
  });

  it('schedules the original pulse envelope and releases it once on end', async () => {
    const { audio, contexts } = harness();
    await audio.setEnabled(true);
    const context = at(contexts, 0);
    context.currentTime = 10;
    expect(audio.pulse()).toBe(true);
    const oscillator = at(context.oscillators, 3),
      gain = at(context.gains, 4);
    expect(oscillator.frequency.calls).toEqual([
      ['set', 440, 10],
      ['exponential', 110, 11.8],
    ]);
    expect(gain.gain.calls).toEqual([
      ['set', 0, 10],
      ['linear', 0.055, 10.05],
      ['exponential', 0.0001, 12.5],
    ]);
    expect(oscillator.outputs).toEqual([gain]);
    expect(gain.outputs).toEqual([context.master]);
    expect(oscillator.stops).toEqual([12.6]);
    expect(audio.pendingPulses).toBe(1);
    const ended = oscillator.onended!;
    ended();
    ended();
    expect(audio.pendingPulses).toBe(0);
    expect(oscillator.disconnects).toBe(1);
    expect(gain.disconnects).toBe(1);
  });

  it('bounds pending pulse nodes and frees slots on end', async () => {
    const { audio, contexts } = harness(3);
    await audio.setEnabled(true);
    expect([1, 2, 3, 4].map(() => audio.pulse())).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(at(contexts, 0).oscillators).toHaveLength(6);
    at(at(contexts, 0).oscillators, 3).onended!();
    expect(audio.pulse()).toBe(true);
    expect(audio.pendingPulses).toBe(3);
  });

  it('does not pulse while off', async () => {
    const { audio, contexts } = harness();
    await audio.setEnabled(true);
    await audio.setEnabled(false);
    expect(audio.pulse()).toBe(false);
    expect(at(contexts, 0).oscillators).toHaveLength(3);
  });
});

describe('OceanAudio failures', () => {
  it('reports a throwing constructor as unavailable and retries later', async () => {
    const { audio, contexts, use } = harness();
    use(() => {
      throw new Error('NotSupportedError');
    });
    expect(await audio.toggle()).toBe('unavailable');
    expect(audio.pulse()).toBe(false);
    use(() => new FakeContext());
    expect(await audio.toggle()).toBe('on');
    expect(contexts).toHaveLength(1);
  });

  it('closes a partially built context when graph creation throws', async () => {
    const { audio, use } = harness();
    const broken = new FakeContext();
    broken.createOscillator = () => {
      throw new Error('device lost');
    };
    use(() => broken);
    expect(await audio.toggle()).toBe('unavailable');
    expect(broken.closes).toBe(1);
    expect(broken.master.disconnects).toBe(1);
  });

  it('never claims sound when resume rejects or the context stays suspended', async () => {
    const { audio, contexts, use } = harness();
    use(() => Object.assign(new FakeContext(), { resumeMode: 'reject' }));
    expect(await audio.toggle()).toBe('unavailable');
    expect(at(contexts, 0).master.gain.calls.at(-1)).toEqual([
      'target',
      0,
      3,
      0.5,
    ]);
    expect(audio.pulse()).toBe(false);
    at(contexts, 0).resumeMode = 'stay';
    expect(await audio.toggle()).toBe('unavailable');
    at(contexts, 0).resumeMode = 'run';
    expect(await audio.toggle()).toBe('on');
    expect(contexts).toHaveLength(1);
  });

  it('reports a device interruption and rebuilds after the context closes', async () => {
    const { audio, contexts, changes } = harness();
    await audio.toggle();
    audio.pulse();
    at(contexts, 0).change('interrupted');
    expect(audio.state).toBe('unavailable');
    expect(changes).toEqual(['on', 'unavailable']);
    at(contexts, 0).change('closed');
    expect(await audio.toggle()).toBe('on');
    expect(contexts).toHaveLength(2);
    expect(at(contexts, 0).onstatechange).toBeNull();
    expect(at(contexts, 0).drones.every((o) => o.disconnects === 1)).toBe(true);
    expect(at(contexts, 0).closes).toBe(0);
    at(at(contexts, 0).oscillators, 3).onended?.();
    expect(audio.pendingPulses).toBe(0);
  });
});

describe('OceanAudio visibility and disposal', () => {
  it('suspends while hidden and resumes only when wanted', async () => {
    const { audio, contexts } = harness();
    await audio.toggle();
    const context = at(contexts, 0);
    expect(await audio.setHidden(true)).toBe('suspended');
    expect(context.state).toBe('suspended');
    expect(audio.pulse()).toBe(false);
    expect(await audio.setHidden(false)).toBe('on');
    expect(context.state).toBe('running');
    await audio.toggle();
    await audio.setHidden(true);
    const resumes = context.resumes;
    expect(await audio.setHidden(false)).toBe('off');
    expect(context.resumes).toBe(resumes);
  });

  it('absorbs suspend failures', async () => {
    const { audio, contexts } = harness();
    await audio.toggle();
    at(contexts, 0).suspendRejects = true;
    expect(await audio.setHidden(true)).toBe('suspended');
  });

  it('ignores a resume that settles after the page was hidden', async () => {
    const { audio, contexts, changes } = harness();
    const pending = audio.toggle();
    const context = at(contexts, 0);
    context.resumeMode = 'manual';
    await settle();
    // The enabling resume settled; the next one stays pending across a hide.
    await audio.setHidden(true);
    const late = audio.setHidden(false);
    await audio.setHidden(true);
    at(context.waiting, 0).resolve();
    await pending;
    await late;
    await settle();
    expect(audio.state).toBe('suspended');
    expect(context.state).toBe('suspended');
    expect(changes.at(-1)).toBe('suspended');
    expect(audio.pulse()).toBe(false);
  });

  it('ignores a resume that settles after disposal or toggle-off', async () => {
    const first = harness();
    const pending = first.audio.toggle();
    const context = at(first.contexts, 0);
    expect(await pending).toBe('on');
    await first.audio.toggle();
    context.resumeMode = 'manual';
    const late = first.audio.toggle();
    first.audio.dispose();
    at(context.waiting, 0).resolve();
    expect(await late).toBe('disposed');
    expect(context.master.gain.calls.at(-1)?.[1]).toBe(0);

    const second = harness();
    await second.audio.toggle();
    await second.audio.toggle();
    at(second.contexts, 0).resumeMode = 'manual';
    const enabling = second.audio.toggle();
    expect(await second.audio.toggle()).toBe('off');
    at(at(second.contexts, 0).waiting, 0).resolve();
    expect(await enabling).toBe('off');
    expect(at(second.contexts, 0).master.gain.calls.at(-1)?.[1]).toBe(0);
  });

  it('disposes idempotently, stopping and disconnecting every owned node', async () => {
    const { audio, contexts } = harness();
    await audio.toggle();
    audio.pulse();
    audio.pulse();
    const context = at(contexts, 0);
    context.closeRejects = true;
    audio.dispose();
    audio.dispose();
    await settle();
    expect(context.closes).toBe(1);
    for (const oscillator of context.oscillators) {
      expect(oscillator.stops.length).toBeGreaterThan(0);
      expect(oscillator.disconnects).toBe(1);
    }
    for (const gain of context.gains) expect(gain.disconnects).toBe(1);
    expect(audio.pendingPulses).toBe(0);
    // Late native callbacks after disposal are harmless.
    at(context.oscillators, 3).onended?.();
    context.onstatechange?.();
    expect(audio.pulse()).toBe(false);
    expect(await audio.toggle()).toBe('disposed');
    expect(await audio.setHidden(false)).toBe('disposed');
    expect(contexts).toHaveLength(1);
  });
});

describe('bindAudioLifecycle', () => {
  const pageEvent = (type: string, persisted: boolean): Event =>
    Object.assign(new Event(type), { persisted });
  const setup = async () => {
    const h = harness(),
      page = new EventTarget(),
      visibility = Object.assign(new EventTarget(), { hidden: false });
    let closes = 0;
    bindAudioLifecycle(h.audio, page, visibility, () => closes++);
    return { ...h, page, visibility, closed: () => closes };
  };

  it('never creates a context from visibility or page restoration', async () => {
    const { page, visibility, contexts } = await setup();
    visibility.hidden = true;
    visibility.dispatchEvent(new Event('visibilitychange'));
    page.dispatchEvent(pageEvent('pagehide', true));
    visibility.hidden = false;
    page.dispatchEvent(pageEvent('pageshow', true));
    visibility.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(contexts).toHaveLength(0);
  });

  it('suspends on a BFCache pagehide and resumes the same context on restore', async () => {
    const { audio, page, visibility, contexts, closed } = await setup();
    await audio.toggle();
    page.dispatchEvent(pageEvent('pagehide', true));
    await settle();
    expect(audio.state).toBe('suspended');
    expect(at(contexts, 0).closes).toBe(0);
    expect(closed()).toBe(0);
    visibility.hidden = false;
    page.dispatchEvent(pageEvent('pageshow', true));
    await settle();
    expect(audio.state).toBe('on');
    expect(contexts).toHaveLength(1);
    // A later final pagehide still closes after a restore.
    page.dispatchEvent(pageEvent('pagehide', false));
    page.dispatchEvent(pageEvent('pagehide', false));
    expect(audio.state).toBe('disposed');
    expect(at(contexts, 0).closes).toBe(1);
    expect(closed()).toBe(1);
  });

  it('routes visibility changes to suspend and resume', async () => {
    const { audio, visibility, contexts } = await setup();
    await audio.toggle();
    visibility.hidden = true;
    visibility.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(at(contexts, 0).state).toBe('suspended');
    visibility.hidden = false;
    visibility.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(audio.state).toBe('on');
  });
});

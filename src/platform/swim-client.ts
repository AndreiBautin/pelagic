import {
  cloneSwim,
  parseSwimState,
  stepSwim,
  SWIM_LIMITS,
  type SwimInput,
  type SwimState,
} from '../simulation/swim';

export type SwimLinkStatus = 'idle' | 'live' | 'unavailable';

export interface SwimResponse {
  ok?: boolean;
  seq?: number;
  state?: unknown;
}

interface Tick {
  dt: number;
  input: SwimInput;
}

/**
 * Predicts locally and reconciles with a bounded server batch.
 * A response whose seq is not the one in flight is ignored.
 * Failures leave the last predicted snapshot in place.
 */
export class SwimLink {
  status: SwimLinkStatus = 'idle';
  /** What the scene renders. */
  readonly view: SwimState;
  hidden = false;
  private committed: SwimState;
  private pending: Tick[] = [];
  private inflight: { seq: number; count: number } | null = null;
  private sinceSend = 0;
  private seq = 0;

  private readonly post: (body: string) => Promise<SwimResponse | null>;

  constructor(
    state: SwimState,
    post: (body: string) => Promise<SwimResponse | null>,
  ) {
    this.post = post;
    this.committed = cloneSwim(state);
    this.view = cloneSwim(state);
  }

  advance(dt: number, input: SwimInput): SwimState {
    if (this.hidden || !Number.isFinite(dt) || dt <= 0) return this.view;
    const step = Math.min(dt, SWIM_LIMITS.maxStep);
    stepSwim(this.view, { ...input }, step);
    this.pending.push({ dt: step, input: { ...input } });
    this.sinceSend += step;
    return this.view;
  }

  /** Applies a matching response, then replays ticks the server has not seen. */
  accept(seq: number, raw: unknown): boolean {
    if (!this.inflight || seq !== this.inflight.seq) return false;
    const parsed = parseSwimState(raw);
    const count = this.inflight.count;
    this.inflight = null;
    if (!parsed) {
      this.status = 'unavailable';
      return false;
    }
    this.pending.splice(0, count);
    this.committed = cloneSwim(parsed);
    this.committed.fired = null;
    const replay = cloneSwim(this.committed);
    for (const tick of this.pending)
      stepSwim(replay, { ...tick.input }, tick.dt);
    copyState(this.view, replay);
    this.status = 'live';
    return true;
  }

  fail(): void {
    this.inflight = null;
    this.status = 'unavailable';
  }

  async pump(force = false): Promise<SwimState> {
    if (this.hidden || this.inflight) return this.view;
    if (!force && (this.pending.length === 0 || this.sinceSend < 0.08))
      return this.view;
    let elapsed = 0;
    let count = 0;
    for (const tick of this.pending) {
      if (count >= SWIM_LIMITS.maxSteps) break;
      if (elapsed + tick.dt > SWIM_LIMITS.maxElapsed) break;
      elapsed += tick.dt;
      count++;
    }
    if (count === 0) return this.view;
    this.seq += 1;
    const seq = this.seq;
    this.inflight = { seq, count };
    this.sinceSend = 0;
    const packed = this.pending.slice(0, count);
    const body = JSON.stringify({
      seq,
      steps: packed.map((tick) => tick.dt),
      inputs: packed.map((tick) => tick.input),
      input: packed[packed.length - 1]!.input,
      state: { ...this.committed, fired: null },
    });
    if (body.length > SWIM_LIMITS.maxBody) {
      this.fail();
      return this.view;
    }
    let response: SwimResponse | null;
    try {
      response = await this.post(body);
    } catch {
      this.fail();
      return this.view;
    }
    if (!response || response.ok !== true || response.seq !== seq) {
      if (this.inflight?.seq === seq) this.fail();
      return this.view;
    }
    this.accept(seq, response.state);
    return this.view;
  }
}

function copyState(target: SwimState, source: SwimState): void {
  target.time = source.time;
  target.revision = source.revision;
  target.phase = source.phase;
  target.heightPhase = source.heightPhase;
  target.centerX = source.centerX;
  target.centerY = source.centerY;
  target.centerZ = source.centerZ;
  target.controlled = source.controlled;
  target.blend = source.blend;
  target.freed = source.freed;
  target.fired = source.fired;
  for (let i = 0; i < 3; i++)
    Object.assign(target.animals[i]!, source.animals[i]!);
}

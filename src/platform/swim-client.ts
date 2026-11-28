import {
  cloneSwim,
  idleInput,
  parseSwimState,
  stepSwim,
  SWIM_LIMITS,
  type SwimInput,
  type SwimSpecies,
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

/** Unsent steps kept while a request is slow. Older motion is sealed into the snapshot. */
export const SWIM_BACKLOG = 32;
const LINK_TIMEOUT_MS = 2500;

/**
 * Predicts locally and reconciles with a bounded server batch.
 * A response whose seq, epoch, or visibility does not match is ignored.
 * Failures keep the last predicted snapshot and do not report the link live.
 */
export class SwimLink {
  status: SwimLinkStatus = 'idle';
  /** What the scene renders. */
  readonly view: SwimState;
  hidden = false;
  private committed: SwimState;
  private pending: Tick[] = [];
  private inflight: { seq: number; count: number; epoch: number } | null = null;
  private sinceSend = 0;
  private seq = 0;
  private epoch = 0;
  private closed = false;
  /** Sub-minStep time held until it can be sent as a legal step. */
  private dust = 0;
  private dustInput: SwimInput = idleInput();
  private dustAction = false;
  private dustSelect: SwimSpecies | null = null;
  private dustRelease = false;

  private readonly post: (
    body: string,
    signal: AbortSignal,
  ) => Promise<SwimResponse | null>;

  private readonly timeoutMs: number;

  constructor(
    state: SwimState,
    post: (body: string, signal: AbortSignal) => Promise<SwimResponse | null>,
    timeoutMs = LINK_TIMEOUT_MS,
  ) {
    this.post = post;
    this.timeoutMs = timeoutMs;
    this.committed = cloneSwim(state);
    this.view = cloneSwim(state);
  }

  get backlog(): number {
    return this.pending.length;
  }

  advance(dt: number, input: SwimInput): SwimState {
    if (this.closed || this.hidden || !Number.isFinite(dt) || dt <= 0)
      return this.view;
    const step = Math.min(dt, SWIM_LIMITS.maxStep);
    const command = { ...input };
    stepSwim(this.view, command, step);
    this.dust += step;
    this.dustInput = command;
    if (command.action) this.dustAction = true;
    if (command.select) this.dustSelect = command.select;
    if (command.release) this.dustRelease = true;
    while (this.dust >= SWIM_LIMITS.minStep - 1e-8) {
      const take = Math.min(this.dust, SWIM_LIMITS.maxStep);
      this.pending.push({
        dt: take,
        input: {
          ...this.dustInput,
          action: this.dustAction,
          select: this.dustSelect,
          release: this.dustRelease,
        },
      });
      this.dust -= take;
      this.dustAction = false;
      this.dustSelect = null;
      this.dustRelease = false;
      this.sinceSend += take;
    }
    if (this.pending.length > SWIM_BACKLOG) this.seal('backlog');
    return this.view;
  }

  /** Drops in-flight work after hide. Held swim keys must already be cleared. */
  suspend(): void {
    this.hidden = true;
    this.seal('suspend');
  }

  /** Ignores the response to the command that was in flight before release. */
  abandon(): void {
    this.seal('abandon');
  }

  close(): void {
    this.closed = true;
    this.epoch++;
    this.inflight = null;
    this.pending = [];
    this.dust = 0;
  }

  /** Applies a matching response, then replays ticks the server has not seen. */
  accept(seq: number, raw: unknown): boolean {
    if (
      this.closed ||
      this.hidden ||
      !this.inflight ||
      seq !== this.inflight.seq ||
      this.inflight.epoch !== this.epoch
    )
      return false;
    const parsed = parseSwimState(raw);
    const count = this.inflight.count;
    this.inflight = null;
    if (!parsed) {
      this.status = 'unavailable';
      this.seal('reject');
      return false;
    }
    this.pending.splice(0, count);
    this.committed = cloneSwim(parsed);
    this.committed.fired = null;
    const replay = cloneSwim(this.committed);
    for (const tick of this.pending)
      stepSwim(replay, { ...tick.input }, tick.dt);
    copyState(this.view, replay);
    this.view.fired = parsed.fired;
    this.status = 'live';
    return true;
  }

  fail(): void {
    this.status = 'unavailable';
    this.seal('fail');
  }

  async pump(force = false): Promise<SwimState> {
    if (this.closed || this.hidden || this.inflight) return this.view;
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
    const epoch = this.epoch;
    this.inflight = { seq, count, epoch };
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
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: SwimResponse | null = null;
    try {
      response = await this.post(body, controller.signal);
    } catch {
      response = null;
    } finally {
      clearTimeout(timer);
    }
    if (
      this.closed ||
      this.hidden ||
      this.epoch !== epoch ||
      this.inflight?.seq !== seq
    )
      return this.view;
    if (!response || response.ok !== true || response.seq !== seq) {
      this.fail();
      return this.view;
    }
    this.accept(seq, response.state);
    return this.view;
  }

  /**
   * Keeps the rendered snapshot and drops queued commands so a slow or failed
   * request cannot replay them forever. Bumps the epoch so a late body is ignored.
   */
  private seal(
    reason: 'fail' | 'backlog' | 'suspend' | 'abandon' | 'reject',
  ): void {
    this.epoch++;
    this.inflight = null;
    this.committed = cloneSwim(this.view);
    this.committed.fired = null;
    this.pending = [];
    this.dust = 0;
    this.dustAction = false;
    this.dustSelect = null;
    this.dustRelease = false;
    this.sinceSend = 0;
    if (reason === 'fail' || reason === 'reject') this.status = 'unavailable';
    else if (this.status === 'live') this.status = 'idle';
  }
}

/** Stops reading a response once it passes the swim body cap. */
export async function readBoundedJson(
  response: Response,
  max = SWIM_LIMITS.maxBody,
): Promise<unknown | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total <= max) {
      const piece = await reader.read();
      if (piece.done) break;
      const value = piece.value;
      if (!value || value.byteLength === 0) continue;
      if (total + value.byteLength > max) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } catch {
    return null;
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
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

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CAPTURE_FILENAME,
  requestPngDownload,
  type CaptureDocument,
  type CaptureLink,
} from '../src/platform/capture';
import {
  bindCapture,
  CAPTURE_REQUESTED,
  CAPTURE_UNAVAILABLE,
  type CaptureButton,
} from '../src/ui/capture';
import { Creature } from '../src/simulation/creature';
import { seededRandom } from '../src/simulation/math';

// Structural fakes for the canvas encoder and the anchor element. They
// establish error handling and bookkeeping only; whether a browser actually
// writes the file, and the image quality, need native acceptance.
const PIXELS = 'data:image/png;base64,SECRETPIXELS';

class FakeLink implements CaptureLink {
  download = '';
  href = '';
  readonly clickedWith: { download: string; href: string }[] = [];
  private readonly fail: boolean;
  constructor(fail = false) {
    this.fail = fail;
  }
  click(): void {
    if (this.fail) throw new Error('blocked');
    this.clickedWith.push({ download: this.download, href: this.href });
  }
}
function fakeDocument(fail = false): CaptureDocument & { links: FakeLink[] } {
  const links: FakeLink[] = [];
  return {
    links,
    createElement: () => {
      const link = new FakeLink(fail);
      links.push(link);
      return link;
    },
  };
}
const canvas = (encode: () => string = () => PIXELS) => ({
  calls: 0,
  toDataURL(type: string): string {
    this.calls++;
    expect(type).toBe('image/png');
    return encode();
  },
});
class FakeButton extends EventTarget implements CaptureButton {
  title = 'Save image';
  readonly attributes = new Map<string, string>();
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  click(): void {
    this.dispatchEvent(new Event('click'));
  }
}

afterEach(() => vi.restoreAllMocks());

describe('requestPngDownload', () => {
  it('dispatches one download of the real encoding under the original name', () => {
    const source = canvas();
    const doc = fakeDocument();
    expect(requestPngDownload(source, doc)).toEqual({
      status: 'requested',
      filename: 'pelagic-encounter.png',
    });
    expect(CAPTURE_FILENAME).toBe('pelagic-encounter.png');
    expect(source.calls).toBe(1);
    expect(doc.links).toHaveLength(1);
    expect(doc.links[0]?.clickedWith).toEqual([
      { download: 'pelagic-encounter.png', href: PIXELS },
    ]);
    expect(doc.links[0]?.href).toBe('');
  });

  it('reports encoder exceptions and non-PNG encodings without dispatching', () => {
    for (const encode of [
      () => {
        throw new DOMException('tainted', 'SecurityError');
      },
      () => 'data:,',
    ]) {
      const doc = fakeDocument();
      expect(requestPngDownload(canvas(encode), doc)).toEqual({
        status: 'unavailable',
        reason: 'encode',
      });
      expect(doc.links).toHaveLength(0);
    }
  });

  it('reports dispatch failures and releases the link reference', () => {
    const doc = fakeDocument(true);
    expect(requestPngDownload(canvas(), doc)).toEqual({
      status: 'unavailable',
      reason: 'dispatch',
    });
    expect(doc.links[0]?.href).toBe('');
    const throwing: CaptureDocument = {
      createElement: () => {
        throw new Error('no DOM');
      },
    };
    expect(requestPngDownload(canvas(), throwing).status).toBe('unavailable');
  });
});

describe('bindCapture', () => {
  function setup(encode?: () => string, failDispatch = false) {
    const creature = new Creature(seededRandom(3), 8);
    creature.advance(0.5);
    const camera = { position: { x: 3.2, y: 1, z: 9 }, target: { y: -1.05 } };
    const doc = fakeDocument();
    let failing = failDispatch;
    const scene = {
      camera,
      captures: 0,
      capture() {
        this.captures++;
        return requestPngDownload(
          canvas(encode),
          failing ? fakeDocument(true) : doc,
        );
      },
    };
    const button = new FakeButton();
    const messages: string[] = [];
    bindCapture(button, scene, (message) => messages.push(message));
    return {
      creature,
      camera,
      doc,
      scene,
      button,
      messages,
      recover: () => (failing = false),
    };
  }

  it('announces a requested download, not a confirmed save', () => {
    const { button, messages, doc } = setup();
    button.click();
    expect(messages).toEqual([CAPTURE_REQUESTED]);
    expect(CAPTURE_REQUESTED).not.toMatch(/image saved/i);
    expect(CAPTURE_REQUESTED).toMatch(/requested/i);
    expect(doc.links).toHaveLength(1);
  });

  it('reports encoder failure with retry and never logs pixels', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { button, messages } = setup(() => {
      throw new Error(PIXELS);
    });
    button.click();
    expect(messages).toEqual([CAPTURE_UNAVAILABLE]);
    expect(CAPTURE_UNAVAILABLE).toMatch(/try again/i);
    expect(button.title).toMatch(/retry/);
    const logged = warn.mock.calls.flat().join(' ');
    expect(logged).toContain('capture.unavailable');
    expect(logged).not.toContain('SECRETPIXELS');
    expect(logged).not.toContain('data:');
  });

  it('contains a scene that throws', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const messages: string[] = [];
    const button = new FakeButton();
    bindCapture(
      button,
      {
        capture: () => {
          throw new Error('context lost');
        },
      },
      (message) => messages.push(message),
    );
    expect(() => button.click()).not.toThrow();
    expect(messages).toEqual([CAPTURE_UNAVAILABLE]);
  });

  it('retries after a dispatch failure and handles repeated attempts independently', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { button, messages, doc, scene, recover } = setup(undefined, true);
    button.click();
    button.click();
    expect(messages).toEqual([CAPTURE_UNAVAILABLE, CAPTURE_UNAVAILABLE]);
    recover();
    button.click();
    button.click();
    expect(scene.captures).toBe(4);
    expect(messages.slice(2)).toEqual([CAPTURE_REQUESTED, CAPTURE_REQUESTED]);
    expect(button.title).toBe('Save image');
    expect(doc.links).toHaveLength(2);
    expect(doc.links.every((link) => link.href === '')).toBe(true);
  });

  it('never resets the camera or changes simulation state', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { creature, camera, button } = setup();
    const before = JSON.stringify(creature);
    const cameraBefore = JSON.stringify(camera);
    button.click();
    button.click();
    expect(JSON.stringify(creature)).toBe(before);
    expect(JSON.stringify(camera)).toBe(cameraBefore);
  });
});

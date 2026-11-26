import type { CaptureResult } from '../platform/capture';
import { log } from '../platform/logger';

export interface CaptureTarget {
  capture(): CaptureResult;
}
export interface CaptureButton extends EventTarget {
  title: string;
  setAttribute(name: string, value: string): void;
}

export const CAPTURE_REQUESTED =
  'Image download requested. Check your browser downloads to confirm it saved.';
export const CAPTURE_UNAVAILABLE =
  'Image capture is unavailable right now. Press Save image to try again.';

// Wires the Save image button. It only asks the scene for a capture; it never
// resets the camera or touches simulation state.
export function bindCapture(
  button: CaptureButton,
  target: CaptureTarget,
  announce: (message: string) => void,
): void {
  button.addEventListener('click', () => {
    let result: CaptureResult;
    try {
      result = target.capture();
    } catch {
      result = { status: 'unavailable', reason: 'encode' };
    }
    if (result.status === 'requested') {
      button.title = 'Save image';
      button.setAttribute('aria-label', 'Save image');
      announce(CAPTURE_REQUESTED);
      return;
    }
    log('capture.unavailable', { reason: result.reason });
    button.title = 'Image capture unavailable · press to retry';
    button.setAttribute('aria-label', 'Save image (retry)');
    announce(CAPTURE_UNAVAILABLE);
  });
}

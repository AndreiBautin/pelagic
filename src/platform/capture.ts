// Requests a PNG download of the rendered canvas. Browsers never report
// whether a download was saved, declined or blocked, so success here means
// only that the request was dispatched. Pixels and URLs are never logged.
export const CAPTURE_FILENAME = 'pelagic-encounter.png';

export interface CaptureSource {
  toDataURL(type: string): string;
}
export interface CaptureLink {
  download: string;
  href: string;
  click(): void;
}
export interface CaptureDocument {
  createElement(tag: 'a'): CaptureLink;
}
export type CaptureFailure = 'encode' | 'dispatch';
export type CaptureResult =
  | { status: 'requested'; filename: string }
  | { status: 'unavailable'; reason: CaptureFailure };

export function requestPngDownload(
  source: CaptureSource,
  doc: CaptureDocument,
  filename = CAPTURE_FILENAME,
): CaptureResult {
  let url: string;
  try {
    url = source.toDataURL('image/png');
  } catch {
    return { status: 'unavailable', reason: 'encode' };
  }
  // A zero-sized or lost canvas yields "data:," instead of a PNG.
  if (typeof url !== 'string' || !url.startsWith('data:image/png'))
    return { status: 'unavailable', reason: 'encode' };
  let link: CaptureLink | undefined;
  try {
    link = doc.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
    return { status: 'requested', filename };
  } catch {
    return { status: 'unavailable', reason: 'dispatch' };
  } finally {
    // The link is never attached; drop its reference to the encoded image.
    if (link) {
      try {
        link.href = '';
      } catch {
        // Nothing further is owned.
      }
    }
  }
}

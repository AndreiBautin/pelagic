/** Fixed return destination; no referrer or arbitrary return URL is trusted. */
export function portfolioHref(location: {
  readonly protocol: string;
  readonly hostname: string;
  readonly port: string;
}): string {
  const local =
    location.protocol === 'http:' &&
    location.port === '4392' &&
    (location.hostname === '127.0.0.1' || location.hostname === 'localhost');
  return `${local ? 'http://127.0.0.1:4357/' : 'https://andreibautin.github.io/'}#pelagic`;
}

/** Keep native link gestures; only an ordinary same-tab return fades out. */
export function connectPortfolioReturn(
  link: HTMLAnchorElement,
  page: Window,
  body: HTMLElement,
): void {
  let leaving = false;
  page.addEventListener('pageshow', () => {
    leaving = false;
    body.classList.remove('leaving');
  });
  link.addEventListener('click', (event: MouseEvent) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      (link.target && link.target !== '_self') ||
      link.hasAttribute('download') ||
      page.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    event.preventDefault();
    if (leaving) return;
    leaving = true;
    const destination = link.href;
    body.classList.add('leaving');
    // A bounded timer also works if transitionend never fires or the tab hides.
    page.setTimeout(() => page.location.assign(destination), 240);
  });
}

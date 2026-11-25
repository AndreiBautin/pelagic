export function startFrames(
  frame: (seconds: number, milliseconds: number) => void,
  fail: () => void,
): () => void {
  let last = 0,
    handle = 0,
    running = true;
  const loop = (now: number): void => {
    if (!running) return;
    const elapsed = last === 0 ? 1 / 60 : (now - last) / 1000;
    last = now;
    if (!document.hidden) {
      try {
        frame(elapsed, elapsed * 1000);
      } catch {
        running = false;
        fail();
        return;
      }
    } else last = 0;
    handle = requestAnimationFrame(loop);
  };
  handle = requestAnimationFrame(loop);
  return () => {
    running = false;
    cancelAnimationFrame(handle);
  };
}

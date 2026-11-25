import './style.css';
import { Creature } from './simulation/creature';
import { seededRandom } from './simulation/math';
import { AdaptiveQuality } from './simulation/quality';
import { parseConfig } from './platform/config';
import { log } from './platform/logger';
import { OceanAudio } from './platform/audio';
import { startFrames } from './platform/runtime';
import { OceanScene } from './render/scene';
import { connectControls, element, type Preferences } from './ui/controls';
const config = parseConfig(
  {
    pixelRatio: Math.min(window.devicePixelRatio, 1.5),
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)')
      .matches,
  },
  log,
);
const status = element('status');
let statusTimer: ReturnType<typeof setTimeout> | undefined;
const announce = (message: string): void => {
  status.textContent = message;
  status.classList.remove('quiet');
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => status.classList.add('quiet'), 3200);
};
const fail = (): void => {
  element('error').hidden = false;
  status.classList.add('quiet');
  log('renderer.unavailable', {}, 'error');
};
element('reload').addEventListener('click', () => window.location.reload());
try {
  const creature = new Creature(seededRandom(70421));
  const scene = new OceanScene(
    element<HTMLCanvasElement>('ocean'),
    creature,
    seededRandom(8311),
    config.pixelRatio,
  );
  const audio = new OceanAudio();
  const preferences: Preferences = {
    gentle: config.reducedMotion,
    quality: 'auto',
  };
  const quality = new AdaptiveQuality(config.pixelRatio);
  const resize = (): void =>
    scene.resize(
      window.innerWidth,
      window.innerHeight,
      preferences.quality === 'high'
        ? Math.min(window.devicePixelRatio, 2)
        : preferences.quality === 'eco'
          ? 0.75
          : quality.ratio,
    );
  resize();
  window.addEventListener('resize', resize);
  scene.controls.autoRotate = !preferences.gentle;
  connectControls(scene, creature, audio, preferences, announce, resize);
  scene.canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fail();
  });
  scene.canvas.addEventListener('webglcontextrestored', () =>
    window.location.reload(),
  );
  let started = false,
    frameCount = 0,
    frameTime = 0;
  const stop = startFrames((seconds, milliseconds) => {
    creature.advance(seconds * (preferences.gentle ? 0.3 : 1));
    if (preferences.quality === 'auto' && quality.sample(milliseconds))
      resize();
    scene.render();
    frameCount++;
    frameTime += milliseconds;
    if (frameTime > 1000) {
      element('performance').textContent =
        `${Math.round((frameCount * 1000) / frameTime)} fps · ${Math.round(scene.renderer.getPixelRatio() * 100)}% resolution`;
      frameCount = 0;
      frameTime = 0;
    }
    if (!started) {
      started = true;
      document.body.classList.add('ready');
      status.classList.add('quiet');
      setTimeout(() => element('hint').classList.add('faded'), 18000);
    }
  }, fail);
  window.addEventListener(
    'pagehide',
    (event) => {
      audio.suspend();
      if (event.persisted) return;
      stop();
      scene.dispose();
    },
    { once: true },
  );
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) audio.resume();
  });
} catch {
  fail();
}

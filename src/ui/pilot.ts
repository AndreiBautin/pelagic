import { Creature } from '../simulation/creature';
import { vec } from '../simulation/math';
import { createSwimState, type SwimSpecies } from '../simulation/swim';
import {
  browserStore,
  readSwimSnapshot,
  writeSwimSnapshot,
} from '../platform/persistence';
import { readBoundedJson, SwimLink } from '../platform/swim-client';
import type { OceanScene } from '../render/scene';
import { poseFrom } from './pilot-pose';
import { SwimControls } from './swim-controls';

const LABELS: Record<SwimSpecies, string> = {
  jellyfish: 'Light pulse',
  manta: 'Glide burst',
  hammerhead: 'Dash',
};

export function connectPilot(
  scene: OceanScene,
  creature: Creature,
  announce: (message: string) => void,
  onAction: () => void,
): {
  advance: (seconds: number) => void;
  action: () => void;
  release: () => boolean;
  piloting: () => boolean;
  pick: (clientX: number, clientY: number) => boolean;
  look: (dx: number, dy: number) => void;
  dispose: () => void;
} {
  const seeds = scene.companionSeeds();
  const fresh = createSwimState(
    creature.time,
    seeds.phase,
    seeds.heightPhase,
    vec(creature.position.x, 0, creature.position.z),
    creature.position,
  );
  const store = browserStore();
  const saved = store ? readSwimSnapshot(store) : null;
  if (saved?.freed) {
    fresh.freed = true;
    fresh.revision = saved.revision;
    fresh.animals[0] = { ...saved.animals[0] };
    fresh.animals[1] = { ...saved.animals[1] };
    fresh.animals[2] = { ...saved.animals[2] };
    fresh.time = creature.time;
  }
  const linkLabel = document.getElementById('swim-link');
  const pulseLabel = document.getElementById('pulse-label');
  let reportedDown = false;
  const showLink = (): void => {
    if (linkLabel) {
      const text =
        link.status === 'live'
          ? 'Swim link live'
          : link.status === 'unavailable'
            ? 'Swim link unavailable. Last positions kept.'
            : 'Swim link idle';
      if (linkLabel.textContent !== text) linkLabel.textContent = text;
    }
    if (link.status === 'unavailable') {
      if (!reportedDown) {
        reportedDown = true;
        announce('Swim link unavailable. Last positions kept.');
      }
      return;
    }
    reportedDown = false;
  };
  const link = new SwimLink(fresh, async (body, signal) => {
    const response = await fetch('/api/swim', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      signal,
    });
    const payload = await readBoundedJson(response);
    if (!response.ok || !payload || typeof payload !== 'object') return null;
    return payload as { ok?: boolean; seq?: number; state?: unknown };
  });
  if (saved?.freed) {
    const jelly = link.view.animals[0];
    creature.position.x = jelly.x;
    creature.position.y = jelly.y;
    creature.position.z = jelly.z;
  }
  const controls = new SwimControls();
  const unbind = controls.bind(document);
  let saveDebt = 0;
  let lastChase: {
    x: number;
    y: number;
    z: number;
    hx: number;
    hy: number;
    hz: number;
  } | null = null;
  const remember = (): void => {
    if (!store) return;
    if (!writeSwimSnapshot(store, link.view)) {
      announce('This browser kept the swim in memory, but could not store it.');
    }
  };
  const applyCamera = (): void => {
    const view = link.view;
    const engaged = view.freed || view.blend > 0 || view.controlled !== null;
    if (!engaged) {
      scene.setSwim({
        poses: null,
        jellyYaw: null,
        blend: 0,
        chasePosition: null,
        chaseHeading: null,
      });
      if (pulseLabel) pulseLabel.textContent = LABELS.jellyfish;
      return;
    }
    const jelly = view.animals[0];
    const manta = view.animals[1];
    const shark = view.animals[2];
    creature.position.x = jelly.x;
    creature.position.y = jelly.y;
    creature.position.z = jelly.z;
    const controlled = view.controlled
      ? view.animals.find((item) => item.species === view.controlled)
      : undefined;
    if (controlled) {
      lastChase = {
        x: controlled.x,
        y: controlled.y,
        z: controlled.z,
        hx: controlled.hx,
        hy: controlled.hy,
        hz: controlled.hz,
      };
    }
    scene.setSwim({
      poses: {
        manta: poseFrom('manta', manta, 1.05),
        hammerhead: poseFrom('hammerhead', shark, 1.45),
      },
      jellyYaw:
        view.controlled === 'jellyfish' ? Math.atan2(jelly.hx, jelly.hz) : null,
      blend: view.blend,
      chasePosition:
        view.blend > 0 && lastChase
          ? { x: lastChase.x, y: lastChase.y, z: lastChase.z }
          : null,
      chaseHeading:
        view.blend > 0 && lastChase
          ? { x: lastChase.hx, y: lastChase.hy, z: lastChase.hz }
          : null,
    });
    if (pulseLabel)
      pulseLabel.textContent = LABELS[view.controlled ?? 'jellyfish'];
  };
  const select = (species: SwimSpecies): void => {
    const current = link.view.animals.find((item) => item.species === species);
    if (current) controls.aimAt(current.hx, current.hz);
    controls.choose(species);
    announce(
      species === 'jellyfish'
        ? 'Jellyfish. WASD swims, Q and E change depth, mouse looks.'
        : species === 'manta'
          ? 'Manta ray. WASD swims, Q and E change depth, mouse looks.'
          : 'Hammerhead. WASD swims, Q and E change depth, mouse looks.',
    );
  };
  applyCamera();
  showLink();
  return {
    piloting: () => link.view.controlled !== null,
    look: (dx, dy) => controls.look(dx, dy),
    pick: (clientX, clientY) => {
      const species = scene.pickSpecies(clientX, clientY);
      if (!species) return false;
      select(species);
      return true;
    },
    action: () => {
      if (link.view.controlled) controls.requestAction();
    },
    release: () => {
      if (!link.view.controlled && link.view.blend <= 0) return false;
      link.abandon();
      controls.requestRelease();
      announce('Returning to the overview.');
      return true;
    },
    advance: (seconds) => {
      if (document.hidden) {
        controls.releaseOwnership();
        link.suspend();
        showLink();
        return;
      }
      link.hidden = false;
      const dt = seconds;
      const before = link.view.fired;
      link.advance(dt, controls.read());
      applyCamera();
      if (link.view.fired && link.view.fired !== before) {
        creature.pulse(creature.position);
        onAction();
      }
      saveDebt += dt;
      if (saveDebt > 0.5) {
        saveDebt = 0;
        remember();
      }
      void link.pump().then(
        () => showLink(),
        () => {
          link.fail();
          showLink();
        },
      );
    },
    dispose: () => {
      remember();
      link.close();
      unbind();
    },
  };
}

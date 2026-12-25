import { applyLight, DAYLIGHT } from '../stage.js';
import { buildArena } from './arenas/index.js';
import { buildEnvironment } from './environments/index.js';

const NIGHT_DESERT = Object.freeze({ sun: ['#ffeed2', 1.12], hemi: ['#b2d6f4', '#2e4d31', 0.36], rim: ['#7ec2f4', 0.68], exposure: 0.9 });
export const DEFAULT_LOADOUT = Object.freeze({ board: 'steppe', arena: 'steppe', environment: 'steppe' });

/**
 * Dresses one scene: board skin, arena and environment, plus the light that goes
 * with them. The steppe kingdom stays loaded and is only hidden, so switching
 * back is instant; everything sculpted is disposed when it leaves the scene.
 */
export class CosmeticsManager {
  /** @param {{ scene, board3D, steppeWorld, lightRig, renderer, onChange?: () => void }} deps */
  constructor(deps) {
    Object.assign(this, deps);
    this.loadout = { ...DEFAULT_LOADOUT };
    this.arena = null;
    this.environment = null;
    this.quality = 'balanced';
    this.groundY = 0;
    this.mood = { sun: DAYLIGHT.sun[1], hemi: DAYLIGHT.hemi[2], rim: DAYLIGHT.rim[1], exposure: DAYLIGHT.exposure };
  }

  /**
   * @param {{ board?: string, arena?: string, environment?: string }} change catalog keys; omitted slots stay, arena 'none' leaves the board standing free
   * @returns {boolean} whether anything changed
   */
  apply(change) {
    const next = { ...this.loadout, ...Object.fromEntries(Object.entries(change).filter(([, v]) => v)) };
    const differs = (slot) => next[slot] !== this.loadout[slot];
    if (!['board', 'arena', 'environment'].some(differs)) return false;
    // Build first: if a builder throws, the current scene is untouched.
    const arena = differs('arena') ? (['steppe', 'none'].includes(next.arena) ? null : buildArena(next.arena)) : this.arena;
    const environment = differs('environment') ? (next.environment === 'steppe' ? null : buildEnvironment(next.environment)) : this.environment;
    const dais = this.board3D.setSkin(next.board);
    if (arena !== this.arena) {
      this.arena?.dispose();
      if (arena) this.scene.add(arena.group);
      this.arena = arena;
    }
    if (environment !== this.environment) {
      this.environment?.dispose();
      if (environment) {
        environment.setQuality(this.quality);
        this.scene.add(environment.group);
      }
      this.environment = environment;
    }
    this.loadout = next;
    this.settle(dais);
    this.onChange?.();
    return true;
  }

  /** Levels, clearings, fog and light for the current combination. */
  settle(dais) {
    const { arena, environment, steppeWorld } = this;
    const radius = arena?.radius ?? 0;
    const sink = arena?.sink ?? 0;
    this.groundY = -dais;
    if (arena) arena.group.position.y = -dais;
    if (environment) {
      environment.group.position.y = -dais - sink;
      environment.clear(radius);
    }
    steppeWorld.arenaRoot.position.y = -dais;
    steppeWorld.envRoot.position.y = -dais - sink;
    steppeWorld.configure({ arena: this.loadout.arena === 'steppe', environment: !environment, clearing: radius, hideFences: Boolean(this.board3D.skin?.round) });
    const desertNight = !environment && this.loadout.board === 'dunes';
    steppeWorld.setBoardTheme(desertNight ? 'obsidian-dunes' : 'steppe-royal');
    this.scene.fog = environment ? environment.fog : steppeWorld.fog;
    this.mood = applyLight(this.lightRig, environment?.light ?? (desertNight ? NIGHT_DESERT : DAYLIGHT), arena?.light);
    if (this.renderer) this.renderer.toneMappingExposure = this.mood.exposure;
  }

  setQuality(level) {
    this.quality = level;
    this.environment?.setQuality(level);
  }

  update(time, dt, eye) {
    this.environment?.update(time);
    this.arena?.update(time, dt, eye);
    this.steppeWorld.update(time, dt);
  }
}

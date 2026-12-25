const POLL_MS = 15;
const GIVE_UP_MS = 12000;

/**
 * Compiles every shader a scene needs without blocking the page, so that its
 * first frame does not freeze the interface. Gives up quietly after a while:
 * the frame is then merely slow, as it would have been without this.
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Scene} scene
 * @param {THREE.Camera} camera
 * @returns {Promise<void>}
 */
export async function warmUp(renderer, scene, camera) {
  const waiting = renderer.compile(scene, camera);
  if (!renderer.extensions.has('KHR_parallel_shader_compile')) return;
  const deadline = performance.now() + GIVE_UP_MS;
  while (waiting.size && performance.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    for (const material of waiting) {
      // A material disposed in the meantime has no program any more.
      const program = renderer.properties.get(material).currentProgram;
      if (!program || program.isReady()) waiting.delete(material);
    }
  }
}

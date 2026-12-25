/**
 * Frees the bone texture every skinned instance keeps on the GPU. Geometry and
 * materials are shared with the cached model and stay.
 * @param {THREE.Object3D} root an instance that leaves the scene for good
 */
export function disposeSkeletons(root) {
  root.traverse?.((obj) => {
    if (obj.isSkinnedMesh) obj.skeleton?.dispose();
  });
}

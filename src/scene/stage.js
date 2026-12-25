import * as THREE from 'three';

/** Image-based light shared by the game, the shop preview and the thumbnail studio. */
export function createEnvironmentMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `varying vec3 vP; void main(){
          vec3 d = normalize(vP);
          vec3 ground = vec3(0.28, 0.44, 0.22);
          vec3 horizon = vec3(0.95, 0.88, 0.72);
          vec3 zenith = vec3(0.26, 0.56, 0.88);
          vec3 col = d.y < 0.0 ? mix(horizon, ground, clamp(-d.y * 2.5, 0.0, 1.0))
                               : mix(horizon, zenith, clamp(d.y * 1.5, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }`,
      })
    )
  );
  const envSun = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 12), new THREE.MeshBasicMaterial({ color: '#fff6d6' }));
  envSun.position.set(10, 8, -14);
  envScene.add(envSun);
  const texture = pmrem.fromScene(envScene, 0.04).texture;
  envScene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  pmrem.dispose();
  return texture;
}

/** Key, fill and rim lights every scene starts from; environments recolour them. */
export function createLightRig(scene) {
  const hemiLight = new THREE.HemisphereLight('#b2d6f4', '#2e4d31', 0.48);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#ffeed2', 1.82);
  sunLight.position.set(16, 22, 12);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 56;
  const shadowBound = 11.5;
  sunLight.shadow.camera.left = -shadowBound;
  sunLight.shadow.camera.right = shadowBound;
  sunLight.shadow.camera.top = shadowBound;
  sunLight.shadow.camera.bottom = -shadowBound;
  sunLight.shadow.bias = -0.00045;
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight('#7ec2f4', 0.42);
  rimLight.position.set(-14, 12, -16);
  scene.add(rimLight);
  return { hemi: hemiLight, sun: sunLight, rim: rimLight };
}

/** Look of the original meadow; environments override any part of it. */
export const DAYLIGHT = Object.freeze({ sun: ['#ffeed2', 1.82], hemi: ['#b2d6f4', '#2e4d31', 0.48], rim: ['#7ec2f4', 0.42], exposure: 0.96 });

/**
 * Sets the rig to a mood. `tint` lets an arena scale it (indoor halls are dimmer).
 * @returns {{ sun: number, hemi: number, rim: number, exposure: number }} the resting intensities
 */
export function applyLight(rig, light = DAYLIGHT, tint = {}) {
  const { sun, hemi, rim, exposure } = { ...DAYLIGHT, ...light };
  rig.sun.color.set(sun[0]);
  rig.sun.intensity = sun[1] * (tint.sun ?? 1);
  rig.hemi.color.set(hemi[0]);
  rig.hemi.groundColor.set(hemi[1]);
  rig.hemi.intensity = hemi[2] * (tint.hemi ?? 1);
  rig.rim.color.set(rim[0]);
  rig.rim.intensity = rim[1];
  return { sun: rig.sun.intensity, hemi: rig.hemi.intensity, rim: rig.rim.intensity, exposure };
}

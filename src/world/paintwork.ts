import * as THREE from 'three';

/** Caps the brightest glints, or the low sun on a roof would outshine the movie. */
const calm = (most: number) => `outgoingLight *= min(1.0, ${most.toFixed(2)} / max(max(outgoingLight.r, outgoingLight.g), max(outgoingLight.b, 0.001)));\n#include <opaque_fragment>`;

/** What cars are made of: lacquered paint, trim of every kind, and window glass. */
export function carMaterials(env: THREE.Texture, full: boolean) {
  const shared = { vertexColors: true, envMap: env };
  const paint = full
    ? new THREE.MeshPhysicalMaterial({ ...shared, roughness: 0.42, metalness: 0.5, envMapIntensity: 1.15, clearcoat: 1, clearcoatRoughness: 0.12 })
    : new THREE.MeshStandardMaterial({ ...shared, roughness: 0.3, metalness: 0.3, envMapIntensity: 1.6 });
  // Some lacquers lean towards a second color where the surface turns away from the eye.
  paint.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 second;\nvarying vec3 vSecond;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSecond = second;\n// Lacquer with its own color, such as a cream roof, ignores the color of this car.\nif (color.a < 0.5) { vColor.rgb = color.rgb; vSecond = color.rgb; }');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSecond;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat away = 1.0 - abs(dot(normal, normalize(vViewPosition)));\ndiffuseColor.rgb = mix(diffuseColor.rgb, vSecond, smoothstep(0.15, 0.95, away) * 0.8);').replace('#include <opaque_fragment>', calm(1.05));
  };
  // One material for rubber, leather, chrome and carbon: how rough and how metallic
  // each corner is comes packed in the fourth number of its color.
  const trim = new THREE.MeshStandardMaterial({ ...shared, envMapIntensity: 1, side: THREE.DoubleSide });
  trim.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vColor.a < 0.495 ? vColor.a / 0.49 : (vColor.a - 0.5) / 0.49;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vColor.a < 0.495 ? 1.0 : 0.0;')
      .replace('#include <opaque_fragment>', calm(1.5));
  };
  // Only the outer face is drawn, so from a seat the windows are perfectly clear.
  const glass = new THREE.MeshStandardMaterial({ color: '#11131f', roughness: 0.05, metalness: 0.4, envMap: env, envMapIntensity: 2, transparent: true, opacity: 0.58, depthWrite: false });
  return { paint, trim, glass };
}

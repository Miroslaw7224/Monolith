import * as THREE from "three";

const VERTEX = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float f = pow(1.0 - max(dot(vNormal, vView), 0.0), 7.0);
  gl_FragColor = vec4(uColor, f * uAlpha);
}
`;

/** Bardzo cienka, neutralna poświata brzegu kuli (fresnel), żeby bryła nie dominowała nad punktami; w 2D gaśnie. */
export function createAtmosphere() {
  const geo = new THREE.SphereGeometry(1.06, 64, 48);
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color("#9aa0b4") },
      uAlpha: { value: 0.14 },
    },
  });
  const object = new THREE.Mesh(geo, material);
  return {
    object,
    setAlpha(a: number) {
      material.uniforms.uAlpha.value = 0.14 * a;
      object.visible = a > 0.01;
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}

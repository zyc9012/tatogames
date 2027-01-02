import { MathUtils, Mesh, ShaderMaterial, SphereGeometry, UniformsLib, UniformsUtils, type Group } from 'three'
import { awp } from '../simulation/firearm.ts'
import type { ScopeLevel } from '../simulation/inventory.ts'

// Preserve the two focal-length ratios on this vertical camera,
// independent of the player's aspect ratio. Aim remains a 0..1 pose blend.
export const hipFov = 69
const halfAngle = (angle: number) => Math.tan(MathUtils.degToRad(angle / 2))
const halfView = halfAngle(hipFov)
const vertical = (angle: number) =>
  MathUtils.radToDeg(2 * Math.atan(halfView * halfAngle(angle) / halfAngle(awp.zoomFov[0])))
const fields = [hipFov, vertical(awp.zoomFov[1]), vertical(awp.zoomFov[2])] as const

export function worldFov(aim: number, level: ScopeLevel) {
  return MathUtils.lerp(hipFov, fields[level], aim)
}

// Depth grows coarser with the square of the distance, so details that stand a
// few millimetres off a distant wall flicker once the scope brings them up. A
// near plane that moves out as the lens gets longer keeps them apart. From the
// hip it stays in front of low beams that a jump presses against the eye.
export function nearPlane(fov: number) {
  return Math.min(.15, .066 * halfView / halfAngle(fov))
}

// Non-attenuating sprites still scale with the camera focal length. Keep
// friendly and objective markers the same screen size at either zoom.
export function markerScale(fov: number) {
  return halfAngle(fov) / halfView
}

export function fitScopeGlass(rifle: Group) {
  // Only direct lights can glint on the coating. Shade the vertices in view
  // space so the hands and world rigs need neither sky nor room samples.
  const glass = new ShaderMaterial({
    lights: true,
    uniforms: UniformsUtils.clone(UniformsLib.lights),
    vertexShader: `
      #include <common>
      #include <lights_pars_begin>
      varying vec3 tint;
      vec3 glint(vec3 ray, vec3 direction, vec3 color) {
        return color * (.001 + .0045 * smoothstep(.64, 1.0, dot(ray, direction)));
      }
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vec3 incident = isOrthographic ? vec3(0.0, 0.0, -1.0) : normalize(p.xyz);
        vec3 ray = reflect(incident, normalize(normalMatrix * normal));
        tint = vec3(.018, .0185, .020);
        #if NUM_DIR_LIGHTS > 0
          for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
            tint += glint(ray, directionalLights[i].direction, directionalLights[i].color);
          }
        #endif
        #if NUM_SUN_LIGHTS > 0
          for (int i = 0; i < NUM_SUN_LIGHTS; i++) {
            tint += glint(ray, sunLights[i].direction, sunLights[i].color);
          }
        #endif
        float r = 1.0 - uv.y;
        tint *= 1.0 - .72 * r * r * r;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main() {
        gl_FragColor = vec4(tint, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })

  // The caps sit just above the baked glass, recessed inside the metal lips.
  const arc = .37
  function lens(name: string, aperture: number, z: number) {
    const radius = aperture / Math.sin(arc)
    const cap = new SphereGeometry(radius, 96, 4, 0, Math.PI * 2, 0, arc)
    cap.translate(0, -radius * Math.cos(arc), 0)
    cap.rotateX(Math.sign(z) * Math.PI / 2)
    const mesh = new Mesh(cap, glass)
    mesh.name = name
    mesh.position.set(0, .06072, z)
    rifle.add(mesh)
  }
  lens('Eyepiece', .0162, .06725)
  lens('Objective', .0284, -.2602)
}

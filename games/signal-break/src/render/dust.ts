import { BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial } from 'three'

// Motes drift around fixed anchors, which each map keeps in its own sunlight.
export function floatingDust(anchors: readonly number[]) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(anchors, 3))
  const clock = { value: 0 }
  const height = { value: 0 }
  const points = new Points(geometry, new ShaderMaterial({
    uniforms: { clock, height },
    transparent: true, depthWrite: false,
    vertexShader: `
      uniform float clock, height;
      varying float opacity;
      void main() {
        float seed = dot(position, vec3(3.2, 17.0, 9.1));
        float t = seed + clock * (.7 + .23 * sin(seed));
        vec3 drift = vec3(.22 * sin(t), .14 * cos(t * 1.3), .15 * cos(t * .86));
        vec4 view = modelViewMatrix * vec4(position + drift, 1.0);
        float d = length(view.xyz);
        opacity = smoothstep(1.0, 2.3, d) * (1.0 - smoothstep(6.0, 12.0, d)) * (.29 + .16 * sin(t * 2.7));
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(.007 * height * projectionMatrix[1][1] / max(1., -view.z), 1.0, 5.0);
      }`,
    fragmentShader: `
      varying float opacity;
      void main() {
        vec2 r = gl_PointCoord * 2.0 - 1.0;
        gl_FragColor = vec4(1., .88, .64, opacity * (1.0 - smoothstep(.02, 1.0, dot(r, r))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  return {
    points,
    resize(pixels: number, density: number) {
      height.value = pixels
      geometry.setDrawRange(0, Math.floor(anchors.length / 3 * density))
    },
    animate(time: number, reduced: boolean) {
      points.visible = !reduced && geometry.drawRange.count > 0
      clock.value = time
    },
  }
}

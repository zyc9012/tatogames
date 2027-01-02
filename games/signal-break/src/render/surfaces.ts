import { DoubleSide, Mesh, MeshStandardMaterial, Vector3, type Scene } from 'three'
import type { Point } from '../maps/geometry.ts'

// Fixed loop bounds let the driver schedule neighbouring depth reads together.
// Taps outside the disc carry zero weight instead of branching per fragment.
function shadowKernel(reach: 1 | 2 | 3) {
  return `
    float weight = 0.0;
    float lit = 0.0;
    for (int y = -${reach}; y <= ${reach}; ++y) {
      for (int x = -${reach}; x <= ${reach}; ++x) {
        ivec2 tap = ivec2(x, y);
        vec2 offset = centre + vec2(tap);
        float w = max(0.0, radius * radius - dot(offset, offset));
        float z = texelFetch(atlas, origin + tap, 0).r;
        float gap = (receiver - z) * pixelsPerDepth + dot(slope, offset);
        lit += w * step(gap, 0.0);
        weight += w;
      }
    }
    return lit / weight;
  `
}

// Only the high preset uses a raw-depth sun atlas. The rows of each
// orthographic transform give UV and depth per metre, even while zooming.
const penumbra = `
  #if defined(USE_SHADOWMAP) && NUM_SUN_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_BASIC)
    float sunVisibility(sampler2D atlas, mat4 projection, int tile, vec3 world, SunLightShadow sun) {
      vec3 uv = (projection * vec4(world, 1.0)).xyz;
      vec2 size = sun.shadowMapSize;
      vec2 pos = uv.xy * size;
      vec2 local = pos - vec2(float(tile) * size.y, 0.0);
      if (min(min(local.x, local.y), size.y - max(local.x, local.y)) < 4.0 || uv.z > 1.0) return 1.0;

      mat3 rows = transpose(mat3(projection));
      float pixelsPerDepth = size.y * length(rows[1]) / length(rows[2]);
      vec3 n = vSunShadowWorldNormal;
      vec3 facing = vec3(dot(n, normalize(rows[0])), dot(n, normalize(rows[1])), dot(n, normalize(rows[2])));
      vec2 slope = facing.xy / max(.24, -facing.z);
      ivec2 origin = ivec2(pos);
      vec2 centre = vec2(origin) + .5 - pos;
      float receiver = uv.z + sun.shadowBias;
      // Compare with the tilted receiver plane, not a constant depth.
      // Convert the mean gap to a penumbra using the sun's angular extent.
      float separation = 0.0;
      float blockers = 0.0;
      for (int y = -2; y <= 2; y += 2) {
        for (int x = -2; x <= 2; x += 2) {
          ivec2 tap = ivec2(x, y);
          float z = texelFetch(atlas, origin + tap, 0).r;
          float gap = (receiver - z) * pixelsPerDepth + dot(slope, centre + vec2(tap));
          separation += max(0.0, gap);
          blockers += smoothstep(0.0, 1.0, gap);
        }
      }

      // The sparse search can miss wires. Only use it to choose the radius.
      // With at most half a texel of centre offset, the next ring starts at N + .5.
      float radius = min(sun.shadowRadius, 1.25 + .009 * separation / max(blockers, 1.0));
      if (radius <= 1.5) { ${shadowKernel(1)} }
      if (radius <= 2.5) { ${shadowKernel(2)} }
      ${shadowKernel(3)}
    }

    float filteredSun(sampler2D atlas, SunLightShadow sun, int index, float dotNL) {
      // Use the same perturbed view-space normal as the direct lighting term.
      #if !defined(USE_CLEARCOAT) && !defined(THIN_LEAF)
        if (dotNL <= 0.0) return 1.0;
      #endif
      vec3 world = vSunShadowWorldPosition.xyz + sun.shadowNormalBias * vSunShadowWorldNormal;
      float depth = vSunShadowWorldPosition.w;
      float light = 1.0;
      for (int i = SUN_LIGHT_CASCADES - 1; i >= 0; --i) {
        int slot = index * SUN_LIGHT_CASCADES + i;
        vec4 cascade = sunShadowCascade[slot];
        if (depth >= cascade.x && depth < cascade.y) {
          float visibility = sunVisibility(atlas, sunShadowMatrix[slot], i, world, sun);
          light = mix(visibility, light, smoothstep(cascade.z, cascade.y, depth));
        }
      }
      return mix(1.0, light, sun.shadowIntensity);
    }
    #define getSunShadow(atlas, sun, index) filteredSun(atlas, sun, index, dot(geometryNormal, directLight.direction))
  #endif

  // High keeps the renderer in raw-depth mode for the world cascades.
  // Bilinearly filter comparisons, not depths, on the separate hand map.
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_BASIC)
    float handShadow(sampler2D atlas, vec2 size, float strength, float bias, float radius, vec4 coord) {
      vec2 p = coord.xy * size - .5;
      if (any(lessThan(p, vec2(0.0))) || any(greaterThanEqual(p, size - 1.0))) return 1.0;
      ivec2 base = ivec2(p);
      vec4 depths = vec4(texelFetch(atlas, base, 0).r, texelFetch(atlas, base + ivec2(1,0), 0).r,
        texelFetch(atlas, base + ivec2(0,1), 0).r, texelFetch(atlas, base + ivec2(1,1), 0).r);
      vec4 light = step(coord.z + bias, depths);
      vec2 t = fract(p);
      vec2 rows = mix(light.xz, light.yw, t.x);
      return mix(1.0, mix(rows.x, rows.y, t.y), strength);
    }
    #define getShadow handShadow
  #endif
`

// Three filters the geometric normal. Also broaden highlights when the
// normal map itself varies faster than a fragment can resolve.
const gloss = `
  #if defined(USE_SHADOWMAP) && defined(USE_NORMALMAP)
    vec3 relief = normal - nonPerturbedNormal;
    vec3 dx = dFdx(relief), dy = dFdy(relief);
    float variance = min(.024, .13 * (dot(dx, dx) + dot(dy, dy)));
    roughnessFactor = sqrt(sqrt(pow2(pow2(roughnessFactor)) + variance));
  #endif
  #include <lights_physical_fragment>
`

// Centre the coverage transition on the cutout threshold so distant
// leaves do not disappear when their mipmapped alpha approaches one half.
const foliage = `
  #ifdef ALPHA_TO_COVERAGE
    float width = clamp(.55 * fwidth(diffuseColor.a), .04, .39);
    diffuseColor.a = smoothstep(alphaTest - width, alphaTest + width, diffuseColor.a);
    if (diffuseColor.a == 0.0) discard;
  #else
    #include <alphatest_fragment>
  #endif
`

// Bias the shadow lookup toward the illuminated side of the thin sheet,
// without flipping the normal used to light the face seen by the player.
const leafShadow = `
  vec3 biasNormal = dot(transformedNormal, mat3(viewMatrix) * airSun) < 0.0 ? -transformedNormal : transformedNormal;
  #define transformedNormal biasNormal
  #include <shadowmap_vertex>
  #undef transformedNormal
`

const transmission = `
  #include <lights_fragment_end>
  // The single sun follows the point lights in Three's direct light loop.
  #if NUM_SUN_LIGHTS + NUM_DIR_LIGHTS == 1
    float back = saturate(-dot(geometryNormal, directLight.direction));
    float toward = saturate(-dot(geometryViewDir, directLight.direction));
    vec3 leaf = material.diffuseColor * vec3(1.24, 1.0, .43);
    reflectedLight.directDiffuse += directLight.color * leaf * RECIPROCAL_PI * back * (.19 + .73 * pow(toward, 6.0));
  #endif
`

// Approximate the density along the sightline from its two endpoint
// heights. Close combat stays as clear as before.
const atmosphere = `
  #if defined(USE_FOG) && defined(FOG_EXP2)
    float opticalDepth = fogDensity * vFogDepth;
    vec3 mist = linearFogColor;
    if (vFogDepth > 10.0) {
      float fade = smoothstep(10.0, 36.0, vFogDepth);
      vec3 path = transpose(mat3(viewMatrix)) * geometryPosition;
      vec2 heights = max(vec2(cameraPosition.y, cameraPosition.y + path.y), vec2(0.0));
      vec2 air = exp2(-.18 * heights);
      opticalDepth *= mix(1.0, .52 + .3 * (air.x + air.y), fade);
      float toward = pow(saturate(dot(normalize(path), airSun)), 8.0);
      vec3 tint = linearFogColor * vec3(.83,.936,1.01) + vec3(.61,.35,.12) * toward;
      mist = mix(mist, tint, fade);
    }
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mist, 1.0 - exp(-opticalDepth * opticalDepth));
  #else
    #include <fog_fragment>
  #endif
  #include <tonemapping_fragment>
`

export function filterSurfaces(sunlight: Point, world: Scene, weapon?: Scene) {
  const airSun = { value: new Vector3().copy(sunlight).normalize() }
  const receivers = new Set<MeshStandardMaterial>()
  for (const scene of [world, weapon]) {
    scene?.traverse(object => {
      if (object instanceof Mesh && object.receiveShadow && object.material instanceof MeshStandardMaterial) {
        receivers.add(object.material)
      }
    })
  }
  for (const material of receivers) {
    // Preserve existing map-specific shaders and their distinct program keys.
    const compile = material.onBeforeCompile
    const key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => `${key}/daylight`
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${penumbra}`)
        .replace('#include <lights_physical_fragment>', gloss)

      // Three normally mixes fog in the output colour space, which differs
      // between the fast canvas path and a linear smoke/reflection target.
      if (world.fog) {
        shader.uniforms.airSun = airSun
        shader.uniforms.linearFogColor = { value: world.fog.color }
        shader.fragmentShader = 'uniform vec3 linearFogColor, airSun;\n' + shader.fragmentShader
          .replace('#include <fog_fragment>', '')
          .replace('#include <tonemapping_fragment>', atmosphere)
      }

      if (this.alphaToCoverage) shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', foliage)
      if (this.alphaToCoverage && this.side === DoubleSide) {
        shader.uniforms.airSun = airSun
        shader.vertexShader = 'uniform vec3 airSun;\n' + shader.vertexShader.replace('#include <shadowmap_vertex>', leafShadow)
        shader.fragmentShader = '#define THIN_LEAF\n' + shader.fragmentShader
          .replace('#include <lights_fragment_end>', transmission)
      }
    }
  }
}

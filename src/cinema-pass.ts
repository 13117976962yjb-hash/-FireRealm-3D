import * as THREE from 'three'
import { createSeededRandom } from './seeded-random'

const NOISE_SIZE = 256

/** 云层和水波用的随机纹理。在 CPU 上生成，避免部分显卡用 sin 哈希算出方块状色斑。 */
export function createNoiseTexture() {
  const random = createSeededRandom('fire-realm:noise')
  // The shader samples only .r. Store one channel instead of four RGBA
  // channels to cut this lookup texture's CPU/GPU storage and upload by 75%.
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE)
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(random() * 256)
  const texture = new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE, THREE.RedFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

/** “电影夜景·水面”场景：在辉光之后绘制城市剪影，并让烟花倒映在水面上。 */
export const CINEMA_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uHorizon: { value: 0.22 },
    uTime: { value: 0 },
    uAspect: { value: 1.78 },
    uFlash: { value: 0 },
    uFlashColor: { value: null },
    uLinger: { value: 0 },
    uLingerColor: { value: null },
    uBurst: { value: null },
    uNoise: { value: null },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uHorizon;
    uniform float uTime;
    uniform float uAspect;
    uniform float uFlash;
    uniform vec3 uFlashColor;
    uniform float uLinger;
    uniform vec3 uLingerColor;
    uniform vec2 uBurst;
    uniform sampler2D uNoise;
    varying vec2 vUv;

    // 不用 sin 的哈希：在各种显卡上结果一致。
    float hash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * 0.1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }

    // 平滑噪声直接从随机纹理插值读取，格子之间一定连续。
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return texture2D(uNoise, (i + f + 0.5) / 256.0).r;
    }

    // 低空云层与硝烟：平时几乎看不见，被烟花照亮时染上颜色。
    float clouds(vec2 p) {
      float n = noise(p) * 0.55 + noise(p * 2.3 + 7.1) * 0.3 + noise(p * 5.1 + 3.7) * 0.15;
      return smoothstep(0.38, 0.82, n);
    }

    // 一层楼群：返回遮挡度，并输出窗灯亮度。
    float skyline(vec2 p, float columns, float minHeight, float extra, float seed, out float window) {
      float x = p.x * uAspect * columns + seed;
      float column = floor(x);
      float local = fract(x);
      float roof = minHeight + pow(hash(vec2(column, seed)), 2.0) * extra;
      // 部分楼顶收窄成塔楼，打破整齐的方块轮廓。
      float inset = step(0.62, hash(vec2(column, seed + 1.0))) * 0.24;
      float top = roof + step(inset, local) * step(local, 1.0 - inset) * step(0.001, inset) * extra * 0.3;
      float wallMask = 1.0 - smoothstep(top - 0.0012, top + 0.0012, p.y);
      vec2 grid = vec2(local * 5.0, p.y * 190.0);
      vec2 cell = floor(grid);
      vec2 f = fract(grid);
      float pane = smoothstep(0.2, 0.35, f.x) * (1.0 - smoothstep(0.7, 0.85, f.x))
                 * smoothstep(0.25, 0.4, f.y) * (1.0 - smoothstep(0.7, 0.85, f.y));
      float lit = step(0.84, hash(cell + vec2(column * 13.0, seed)));
      window = pane * lit * step(p.y, roof - 0.004) * (0.5 + 0.5 * hash(cell + 3.0));
      return wallMask;
    }

    // 天空、烟花与城市剪影；height 是离水平线的高度。
    vec3 aboveWater(vec2 uv) {
      float height = uv.y - uHorizon;
      vec3 color = texture2D(tDiffuse, uv).rgb;
      vec3 glow = uFlashColor * uFlash;
      color += vec3(0.006, 0.009, 0.022) * exp(-height * 6.0);
      // 光只照亮爆点周围和低空薄雾，远处的夜空保持深黑。
      vec2 away = vec2((uv.x - uBurst.x) * uAspect, uv.y - uBurst.y);
      float halo = exp(-dot(away, away) * 11.0);
      color += glow * (0.002 + 0.016 * halo + 0.028 * exp(-height * 10.0));
      // 低空常驻的微光，让楼群轮廓分得清。
      color += vec3(0.0016, 0.0030, 0.0052) * exp(-height * 9.0);
      // 云只在被烟花照亮时计算，平时省下这部分开销。
      if (uLinger > 0.005 && height < 0.8) {
        float cloud = clouds(vec2(uv.x * uAspect * 3.4 + uTime * 0.012, height * 7.0 - uTime * 0.004));
        cloud *= smoothstep(0.0, 0.06, height) * (1.0 - smoothstep(0.35, 0.8, height));
        color += cloud * uLingerColor * uLinger * (0.004 + 0.035 * halo);
      }
      // 楼群只占水平线上方一小条，更高处不必计算。
      if (height < 0.14) {
        vec2 p = vec2(uv.x, height);
        float window;
        float far = skyline(p, 34.0, 0.022, 0.06, 11.0, window);
        vec3 farWall = vec3(0.004, 0.006, 0.013) + glow * 0.035;
        color = mix(color, farWall + vec3(0.9, 0.55, 0.22) * window * 0.10 + color * 0.10, far);
        float near = skyline(p, 17.0, 0.008, 0.05, 47.0, window);
        vec3 nearWall = vec3(0.0012, 0.0017, 0.0035) + glow * 0.012;
        vec3 lamp = mix(vec3(0.9, 0.5, 0.18), vec3(0.35, 0.55, 0.9), step(0.8, hash(floor(vec2(uv.x * 90.0, height * 60.0)))));
        color = mix(color, nearWall + lamp * window * 0.28 + color * 0.04, near);
      }
      return color;
    }

    void main() {
      if (vUv.y >= uHorizon) {
        // 加一点抖动，避免深色夜空出现色带。
        gl_FragColor = vec4(aboveWater(vUv) + (hash(gl_FragCoord.xy) - 0.5) * 0.0012, 1.0);
        return;
      }
      float depth = uHorizon - vUv.y;
      // 透视：越靠近水平线，水波越细密；越靠近观察者，越宽、扭曲越大。
      vec2 surface = vec2((vUv.x - 0.5) * uAspect * (9.0 + 3.0 / (depth + 0.06)), 2.6 / (depth + 0.022));
      float swell = noise(surface * vec2(0.55, 0.8) + vec2(uTime * 0.21, -uTime * 0.55));
      float chop = noise(surface * vec2(1.9, 2.3) + vec2(-uTime * 0.4, -uTime * 1.1));
      float ripple = (swell - 0.5 + (chop - 0.5) * 0.6) * (0.004 + depth * 0.11);
      // 倒影主要沿竖直方向拉长。完整场景只算一次，其余几次只读画面，手机上才跑得动。
      float column = vUv.x + ripple;
      float mirrored = uHorizon + depth * 1.15;
      vec3 reflected = aboveWater(vec2(column, clamp(mirrored, uHorizon, 1.0)));
      for (int i = 0; i < 4; i++) {
        float spread = (float(i) - 1.5) * (0.003 + depth * 0.08);
        reflected += texture2D(tDiffuse, vec2(column, clamp(mirrored + spread, uHorizon, 1.0))).rgb
          + vec3(0.002, 0.004, 0.008);
      }
      reflected /= 5.0;
      float fade = 0.8 * (1.0 - smoothstep(0.0, uHorizon * 1.4, depth) * 0.6);
      float glint = smoothstep(0.42, 0.78, chop * 0.6 + swell * 0.4);
      vec3 water = vec3(0.001, 0.003, 0.008) + reflected * fade * (0.55 + 0.9 * glint);
      // 水面波峰反射爆开瞬间的颜色。
      float under = exp(-pow((vUv.x - uBurst.x) * uAspect * 3.0, 2.0));
      water += uFlashColor * uFlash * (0.003 + 0.05 * glint * under) * (1.0 - smoothstep(0.0, uHorizon, depth) * 0.7);
      // 保留水平线以下原有的喷泉与升空尾焰。
      gl_FragColor = vec4(water + texture2D(tDiffuse, vUv).rgb, 1.0);
    }`,
}

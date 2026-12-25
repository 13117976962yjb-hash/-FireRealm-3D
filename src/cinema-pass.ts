/** “电影夜景·水面”场景：在辉光之后绘制城市剪影，并让烟花倒映在水面上。 */
export const CINEMA_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uHorizon: { value: 0.22 },
    uTime: { value: 0 },
    uAspect: { value: 1.78 },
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
    varying vec2 vUv;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

    // 天空、烟花与城市剪影；height 是离水平线的高度。
    vec3 aboveWater(vec2 uv) {
      float height = uv.y - uHorizon;
      vec3 color = texture2D(tDiffuse, uv).rgb;
      color += vec3(0.010, 0.014, 0.030) * exp(-height * 6.0);
      float x = uv.x * uAspect * 26.0;
      float column = floor(x);
      float roof = 0.012 + pow(hash(vec2(column, 3.0)), 2.0) * 0.075;
      if (height < roof) {
        vec3 wall = vec3(0.0015, 0.002, 0.004);
        vec2 cell = vec2(floor(x * 5.0), floor(height * 260.0));
        float lit = step(0.86, hash(cell)) * step(0.25, fract(x * 5.0)) * step(0.35, fract(height * 260.0));
        vec3 window = mix(vec3(0.9, 0.5, 0.18), vec3(0.35, 0.55, 0.9), step(0.8, hash(cell + 7.0)));
        color = wall + window * lit * 0.22 + color * 0.06;
      }
      return color;
    }

    void main() {
      if (vUv.y >= uHorizon) {
        gl_FragColor = vec4(aboveWater(vUv), 1.0);
        return;
      }
      float depth = uHorizon - vUv.y;
      // 越靠近观察者，水波越宽、倒影扭曲越明显。
      float wave = sin(depth * 520.0 / (1.0 + depth * 7.0) - uTime * 1.7 + sin(vUv.x * 41.0 + uTime * 0.4) * 1.8);
      float ripple = wave * (0.0015 + depth * 0.022);
      vec3 reflected = vec3(0.0);
      for (int i = 0; i < 5; i++) {
        float spread = (float(i) - 2.0) * (0.002 + depth * 0.035);
        reflected += aboveWater(vec2(vUv.x + ripple, clamp(uHorizon + depth * 1.15 + spread, uHorizon, 1.0)));
      }
      reflected /= 5.0;
      float fade = 0.75 * (1.0 - smoothstep(0.0, uHorizon * 1.4, depth) * 0.6);
      vec3 water = vec3(0.001, 0.003, 0.008) + reflected * fade * (0.82 + 0.18 * wave);
      // 保留水平线以下原有的喷泉与升空尾焰。
      gl_FragColor = vec4(water + texture2D(tDiffuse, vUv).rgb, 1.0);
    }`,
}

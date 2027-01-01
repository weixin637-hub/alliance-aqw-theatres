import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Glow is worked out at a quarter of the picture's size, then at ever smaller ones for a wider spread. */
const LEVELS: [reach: number, share: number][] = [[10, 0.96], [14, 0.6], [18, 0.68], [22, 0.76]];
const STRENGTH = 0.9;
/** How bright something must be before it glows. */
const BRIGHT = 0.95;

const plain = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;
const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: plain, fragmentShader, depthTest: false, depthWrite: false });

/** A soft blur in one direction. Neighboring dots are read in pairs, which takes half the reads. */
function blur(reach: number) {
  const weight = (i: number) => Math.exp(-0.5 * (i / (reach / 3)) ** 2);
  const pairs: [at: number, weight: number][] = [];
  let sum = weight(0);
  for (let i = 1; i < reach; i += 2) {
    const [a, b] = [weight(i), i + 1 < reach ? weight(i + 1) : 0];
    pairs.push([(i * a + (i + 1) * b) / (a + b), a + b]);
    sum += 2 * (a + b);
  }
  const taps = pairs.map(([at, w]) => `c += (texture2D(uFrom, vUv + uStep * ${at.toFixed(5)}).rgb + texture2D(uFrom, vUv - uStep * ${at.toFixed(5)}).rgb) * ${(w / sum).toFixed(6)};`).join('\n');
  return pass({ uFrom: { value: null }, uStep: { value: new THREE.Vector2() } }, /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uFrom;
    uniform vec2 uStep;
    void main() {
      vec3 c = texture2D(uFrom, vUv).rgb * ${(1 / sum).toFixed(6)};
      ${taps}
      gl_FragColor = vec4(c, 1.0);
    }`);
}

/**
 * Draws the world with smooth edges and a glow around bright lamps. Everything after the
 * world itself is done in as few steps as possible, since each one that covers the whole
 * picture is costly on graphics chips that share the computer's memory.
 */
export class Picture {
  private readonly world: THREE.WebGLRenderTarget;
  private readonly levels: { a: THREE.WebGLRenderTarget; b: THREE.WebGLRenderTarget; blur: THREE.ShaderMaterial }[];
  private readonly quad = new FullScreenQuad();
  private readonly pick = pass({ uFrom: { value: null }, uStep: { value: new THREE.Vector2() } }, /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uFrom;
    uniform vec2 uStep;
    vec3 lit(vec2 at) {
      vec3 c = clamp(texture2D(uFrom, at).rgb, 0.0, 65504.0);
      return c * smoothstep(${BRIGHT.toFixed(3)}, ${(BRIGHT + 0.01).toFixed(3)}, dot(c, vec3(0.2126, 0.7152, 0.0722)));
    }
    void main() {
      gl_FragColor = vec4((lit(vUv + uStep) + lit(vUv - uStep) + lit(vUv + vec2(uStep.x, -uStep.y)) + lit(vUv + vec2(-uStep.x, uStep.y))) * 0.25, 1.0);
    }`);
  private readonly last: THREE.ShaderMaterial;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, private readonly camera: THREE.Camera, samples = 4) {
    this.world = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    const small = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.levels = LEVELS.map(([reach]) => ({ a: small(), b: small(), blur: blur(reach) }));
    this.last = pass(
      Object.fromEntries([['uWorld', { value: this.world.texture }], ...this.levels.map((l, i) => [`uGlow${i}`, { value: l.b.texture }])]),
      /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D uWorld, ${this.levels.map((_, i) => `uGlow${i}`).join(', ')};
      void main() {
        vec3 glow = ${LEVELS.map(([, share], i) => `texture2D(uGlow${i}, vUv).rgb * ${share.toFixed(2)}`).join(' + ')};
        gl_FragColor = vec4(texture2D(uWorld, vUv).rgb + glow * ${STRENGTH.toFixed(2)}, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    );
  }
  /** Size in real dots on the screen. */
  setSize(w: number, h: number) {
    this.world.setSize(w, h);
    this.levels.forEach((l, i) => {
      for (const t of [l.a, l.b]) t.setSize(Math.max(1, Math.round(w / (4 << i))), Math.max(1, Math.round(h / (4 << i))));
    });
  }
  /** Smoother edges cost more. */
  setSamples(samples: number) {
    if (this.world.samples === samples) return;
    this.world.samples = samples;
    this.world.dispose();
  }
  private step(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.quad.render(this.renderer);
  }
  render() {
    const { renderer, pick, levels, world } = this;
    renderer.setRenderTarget(world);
    renderer.render(this.scene, this.camera);
    const clears = renderer.autoClear;
    renderer.autoClear = false;
    pick.uniforms.uFrom.value = world.texture;
    pick.uniforms.uStep.value.set(1 / world.width, 1 / world.height);
    this.step(pick, levels[0].a);
    let from = levels[0].a;
    levels.forEach((l, i) => {
      // Across into the spare one, then down. The first level starts from the bright parts themselves.
      const u = l.blur.uniforms;
      u.uFrom.value = from.texture;
      u.uStep.value.set(1 / l.a.width, 0);
      const across = i ? l.a : this.spare();
      this.step(l.blur, across);
      u.uFrom.value = across.texture;
      u.uStep.value.set(0, 1 / l.a.height);
      this.step(l.blur, l.b);
      from = l.b;
    });
    this.step(this.last, null);
    renderer.autoClear = clears;
  }
  private extra?: THREE.WebGLRenderTarget;
  private spare() {
    const { width, height } = this.levels[0].a;
    this.extra ??= new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: false });
    this.extra.setSize(width, height);
    return this.extra;
  }
}

/**
 * Keeps frames evenly spaced. A fast screen asks for the next frame before a slow graphics
 * chip has finished the last ones; they pile up, and the picture hurries and then stalls.
 * So this learns how long the chip really needs, and hands it frames at that pace.
 */
export class Pacer {
  private readonly waiting: WebGLSync[] = [];
  private readonly gl: WebGL2RenderingContext;
  private last = 0;
  /** Milliseconds to leave between frames; 0 when the chip is faster than the screen. */
  gap = 0;
  constructor(renderer: THREE.WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
  }
  /** True when it is time for another frame. */
  ready(now: number) {
    const { gl, waiting } = this;
    while (waiting.length && gl.clientWaitSync(waiting[0], 0, 0) !== gl.TIMEOUT_EXPIRED) gl.deleteSync(waiting.shift()!);
    // Screens tick at fixed moments, so take the one nearest to the right time.
    if (waiting.length >= 3 || now - this.last < this.gap - 2.2) return false;
    return true;
  }
  /** Call after a frame has been handed over. */
  sent(now: number) {
    const { gl, waiting } = this;
    // Frames still being drawn mean the pace is too quick.
    if (waiting.length >= 2) this.gap = Math.min(34, Math.max(this.gap, 6) * 1.035);
    else if (!waiting.length) this.gap = this.gap < 5 ? 0 : this.gap * 0.992;
    this.last = now;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) waiting.push(sync);
    gl.flush();
  }
}

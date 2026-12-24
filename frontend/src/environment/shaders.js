// World space: y runs from -1 to 1 up the screen, x from -aspect to aspect.
// Every position is a pure function of a seed and the time, so nothing has to be
// uploaded per frame and the CPU stays free for the model.

const HEAD = `#version 300 es
precision highp float;
`

const SHARED = `
const float TAU = 6.2831853;
uniform float uTime;
uniform float uAspect;
uniform float uStrength;  // background intensity
uniform float uDepth;     // 1 while the scene steps back behind something opening
uniform vec2 uPointer;    // smoothed pointer, for parallax
uniform vec4 uRipples[4]; // x, y, radius, strength
`

// Motes in the light. At rest you barely see them; typing draws them to the
// message box and ripples push them away.
export const MOTE_VERTEX = `${HEAD}${SHARED}
layout(location = 0) in vec4 aSeed;
uniform vec4 uInput;      // the message box: centre, half size
uniform float uGather;    // typing
uniform float uQuiet;     // a conversation is open
uniform float uSize;      // pixels per point unit
out float vAlpha;

void main() {
  vec4 s = aSeed;
  float t = uTime;
  float depth = mix(.6, 2.4, s.z);
  vec2 p = (s.xy * 2. - 1.) * vec2(uAspect, 1.) * 1.15;
  p += .09 * vec2(sin(p.y * 2.3 + t * .16 + s.w * TAU) + sin(p.y * 4.1 - t * .11),
                  cos(p.x * 1.9 - t * .13 + s.z * TAU) + sin(p.x * 3.3 + t * .09));
  p += uPointer * .07 / depth;
  p *= 1. - uDepth * .12 / depth;

  float crest = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 d = p - uRipples[i].xy;
    float l = length(d) + 1e-4;
    float w = l - uRipples[i].z;
    float g = uRipples[i].w * exp(-w * w * 50.);
    p += d / l * .07 * g;
    crest += g;
  }
  vec2 near = clamp(p, uInput.xy - uInput.zw, uInput.xy + uInput.zw);
  vec2 away = p - near;
  float l = length(away) + 1e-4;
  float pull = uGather * .7 * exp(-l * 1.9);
  p = mix(p, near + away / l * (.015 + .1 * s.w), pull);

  float twinkle = pow(.5 + .5 * sin(t * (.3 + s.w * .5) + s.x * 40.), 2.);
  float stirred = min(1., pull * 2.5 + crest * 1.6);
  vAlpha = (.1 + .5 * twinkle) / depth * mix(1., .55, uQuiet) * (.16 + 1.5 * stirred) * min(uStrength, 1.4);
  gl_Position = vec4(p.x / uAspect, p.y, 0., 1.);
  gl_PointSize = max(mix(3.4, 1.8, s.z) * uSize, 1.5);
}`

export const MOTE_FRAGMENT = `${HEAD}
uniform vec3 uMote;
in float vAlpha;
out vec4 color;
void main() {
  vec2 c = gl_PointCoord * 2. - 1.;
  float r = dot(c, c);
  if (r > 1.) discard;
  float a = min(vAlpha, 1.) * (1. - r);
  color = vec4(uMote * a, a);
}`

export const SCREEN_VERTEX = `${HEAD}
out vec2 vUv;
void main() {
  vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(vUv * 2. - 1., 0., 1.);
}`

// The mesh: three colours pulled about by slowly moving points. Drawn into a tiny
// texture and scaled up, which costs next to nothing and is perfectly smooth.
export const MESH_FRAGMENT = `${HEAD}${SHARED}
in vec2 vUv;
out vec4 color;
uniform vec3 uMesh1, uMesh2, uMesh3;
uniform float uGlow;      // the model is at work

float pull(vec2 p, vec2 at, float tight) { vec2 d = p - at; return 1. / (.2 + dot(d, d) * tight); }

void main() {
  vec2 p = (vUv * 2. - 1.) * vec2(uAspect, 1.);
  p *= 1. + uDepth * .22; // more of the mesh comes into view, so it moves away
  p += uPointer * .05;
  float t = uTime * (.075);
  p += .16 * vec2(sin(p.y * 1.7 + t * 2.1), cos(p.x * 1.5 - t * 1.7));
  float a = uAspect;
  float sway = .28 + uGlow * .1;
  float w1 = pull(p, vec2(-a * .7 + sway * sin(t * 1.3), .85 + sway * cos(t)), .9)
           + pull(p, vec2(a * .35 + sway * cos(t * .8), -.35 + sway * sin(t * 1.1)), 1.7) * .7;
  float w2 = pull(p, vec2(sway * sin(t * .7 + 2.), .35 + sway * cos(t * 1.2)), 1.1)
           + pull(p, vec2(-a * .85, -.75 + sway * sin(t * .9)), 1.2) * .8;
  float w3 = pull(p, vec2(a * .85 + sway * sin(t * 1.1 + 1.), .75 + sway * cos(t * .7)), 1.)
           + pull(p, vec2(-a * .3 + sway * cos(t * .9 + 3.), -1.05 + sway * sin(t)), 1.1);
  vec3 mesh = (uMesh1 * w1 + uMesh2 * w2 + uMesh3 * w3) / (w1 + w2 + w3);
  color = vec4(mix(uMesh2, mesh, min(uStrength, 1.4)), 1.);
}`

export const COMPOSITE_FRAGMENT = `${HEAD}${SHARED}
in vec2 vUv;
out vec4 color;
uniform sampler2D uMesh;
uniform vec3 uMote, uAlarm;
uniform float uFail;
uniform float uSeed;
float grain(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031 + uSeed); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

void main() {
  vec2 aspect = vec2(uAspect, 1.);
  vec2 p = (vUv * 2. - 1.) * aspect;
  vec2 bend = vec2(0.);
  float crest = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 d = p - uRipples[i].xy;
    float l = length(d) + 1e-4;
    float w = l - uRipples[i].z;
    float g = uRipples[i].w * exp(-w * w * 60.);
    bend -= d / l * g * .12;
    crest += g;
  }
  vec3 c = texture(uMesh, vUv + bend / aspect * .5).rgb;
  c = mix(c, uMote, min(crest * .13, .3));
  c = mix(c, uAlarm, uFail * .28 * smoothstep(.5, 1.5, length(p / aspect)));
  c += (grain(gl_FragCoord.xy) - .5) * .014; // hides banding
  color = vec4(c, 1.);
}`

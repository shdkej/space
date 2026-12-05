// Orthographic rays intersect a sphere and an inclined annulus. Their view-space
// depths determine which portion of the ring crosses the planetary surface.
export const planetVertex = `
attribute vec2 vertex;
varying vec2 screen;
void main() {
  screen = vertex;
  gl_Position = vec4(vertex, 0., 1.);
}
`;

export const planetFragment = `
precision highp float;
varying vec2 screen;
uniform vec2 resolution;
uniform vec2 look;
uniform vec2 rotation;
uniform sampler2D geology;
uniform vec4 focus;
uniform float pulse;
const float PI = 3.141592654;
mat2 turn(float angle) {
  float c = cos(angle), s = sin(angle);
  return mat2(c, s, -s, c);
}
vec3 toPlanet(vec3 p) {
  p.xy = turn(-.24) * p.xy;
  p.yz = turn(rotation.y) * p.yz;
  p.xz = turn(rotation.x) * p.xz;
  return p;
}
vec2 coordinates(vec3 p) {
  return vec2(.5 + atan(p.z, p.x) / (2. * PI), .5 - asin(clamp(p.y, -1., 1.)) / PI);
}
vec3 stone(vec3 n) {
  vec3 local = toPlanet(n);
  vec2 uv = coordinates(local);
  vec3 strata = texture2D(geology, uv).rgb;
  float hx = texture2D(geology, uv + vec2(1. / 2048., 0.)).b - strata.b;
  float hy = texture2D(geology, uv + vec2(0., 1. / 1024.)).b - strata.b;
  vec3 tangent = normalize(vec3(-local.z, .00001, local.x));
  vec3 north = cross(tangent, local);
  vec3 relief = normalize(local - 2.85 * hx * tangent + 2.85 * hy * north);
  vec3 sun = normalize(vec3(-.69, .7, .04));
  vec3 light = toPlanet(sun);
  float diffuse = clamp(dot(relief, light), 0., 1.);
  float copper = smoothstep(.15, .54, strata.g);
  vec3 base = mix(vec3(.19,.206,.208), vec3(.54,.526,.475), smoothstep(.11,.83,strata.r));
  base = mix(base,vec3(.52,.385,.248),copper * .52);
  float reflected = max(0., dot(relief, toPlanet(normalize(sun + vec3(0.,0.,1.)))));
  float spec = pow(reflected, 16.) * (.08 + .19 * copper);
  float bounce = clamp(-n.y * .6 + n.x * .3, 0., 1.);
  vec3 color = base * (.36 + .9 * diffuse) + vec3(.96,.82,.66) * spec;
  color += vec3(.11,.051,.018) * bounce;
  float fresnel = pow(1. - n.z, 3.);
  float ember = smoothstep(-.65,.83,dot(n,normalize(vec3(.44,-.87,-.15))));
  color += fresnel * mix(vec3(.54,.57,.53), vec3(.99,.585,.24), ember);
  // The focus belongs to the rotating material, so its outline wraps around it.
  if (focus.w > .002) {
    float distance = length(local - focus.xyz);
    float halo = exp(-distance * distance * 19.);
    float outline = 1. - smoothstep(.005, .017, abs(distance - (.10 + .038*pulse)));
    float center = 1. - smoothstep(.006,.026,distance);
    color += vec3(1.,.62,.24) * focus.w * (.21*halo + .46*outline + .70*center);
  }
  return color;
}
void main() {
  vec2 scale = resolution / min(resolution.x, resolution.y);
  vec2 p = screen * scale / .76 - look * .035;
  float pixel = 2. / (.76 * min(resolution.x, resolution.y));
  float radial = length(p);
  float sphereAlpha = 1. - smoothstep(1. - pixel, 1. + pixel, radial);
  float nz = sqrt(max(0.,1. - radial * radial));
  vec3 normal = normalize(vec3(p,max(.00001,nz)));
  float outside = max(radial - 1.,0.);
  float ember = smoothstep(-.7,.85,dot(normal.xy,normalize(vec2(.4,-.9))));
  float haze = outside > .32 ? 0. : (.40 * exp(-outside * 51.) + .18 * exp(-outside * 12.)) * (.27 + .73 * ember);
  vec3 hazeColor = mix(vec3(.76,.78,.70),vec3(1.,.63,.30),ember);
  float alpha = haze;
  vec3 premultiplied = haze * hazeColor;
  if (sphereAlpha > 0.) {
    vec3 surface = stone(normal);
    premultiplied = mix(premultiplied,surface,sphereAlpha);
    alpha = mix(alpha,1.,sphereAlpha);
  }

  // Rotate both the orbit's plane and its tilt in response to the camera.
  vec2 orbit = turn(-.23 + look.x*.025) * p;
  float tilt = .27 + .045 * sin(rotation.y);
  vec2 inPlane = vec2(orbit.x,orbit.y/tilt);
  float radius = length(inPlane);
  float z = -inPlane.y * sqrt(1. - tilt*tilt);
  float ringWidth = pixel / max(tilt, length(vec2(inPlane.x, inPlane.y / tilt)) / max(radius,.01) * tilt);
  float edge = max(pixel * 1.2, ringWidth);
  float line = 1. - smoothstep(.0005, .0005 + edge, abs(radius - 1.235));
  float companion = 1. - smoothstep(.0004,.0004 + edge,abs(radius - 1.246));
  float litArc = .28 + .72 * smoothstep(-.6,.9,-orbit.x * .53 - orbit.y);
  float visible = sphereAlpha > 0. && z < nz ? 1. - sphereAlpha : 1.;
  float ring = clamp((line*.52 + companion*.23) * litArc * visible,0.,1.);
  vec3 ringColor = mix(vec3(.55,.48,.37),vec3(1.,.84,.60),litArc);
  premultiplied = mix(premultiplied,ringColor,ring);
  alpha = mix(alpha,1.,ring);
  gl_FragColor = vec4(premultiplied/max(alpha,.00001),alpha);
}
`;

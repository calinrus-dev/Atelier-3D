import { ShaderMaterial } from "three";
import type { WebGLPathTracer } from "three-gpu-pathtracer";
import { dependencies } from "../../package.json";
import type { RadianceGuide } from "./radiance-guide";

// Each material invocation prepares one proposal. Keep that row until both NEE
// branches have evaluated it. The previous vertex already stored its complete
// continuation PDF in ScatterRecord for subsequent emitter/environment hits.
const guideFunctions = /* glsl */ `
uniform sampler2D atelierGuideMap;
uniform vec3 atelierGuideMin;
uniform vec3 atelierGuideSize;
int atelierRow;
const float atelierGuideFraction = 0.5;

int atelierProposalRow(vec3 point, SurfaceRecord surf) {
  if (surf.volumeParticle || surf.roughness < 0.16 || surf.metalness > 0.05 ||
      surf.transmission != 0.0 || surf.clearcoat != 0.0 || surf.sheen != 0.0 ||
      surf.iridescence != 0.0) return -1;
  // 0.0.24 can keep a scaled tangent-space normal after applying a normal map.
  // The world-space guide requires the same solid-angle measure in both bases.
  if (abs(dot(surf.normal,surf.normal)-1.0)>0.001) return -1;
  vec3 p = (point-atelierGuideMin)/atelierGuideSize;
  if (any(lessThan(p,vec3(0))) || any(greaterThan(p,vec3(1)))) return -1;
  ivec3 cell = min(ivec3(p*4.0),ivec3(3));
  vec3 n = surf.normal;
  ivec3 q = ivec3(round(n/max(max(abs(n.x),abs(n.y)),abs(n.z))))+ivec3(1);
  int row = 27*(cell.x+4*cell.y+16*cell.z) + q.x+3*q.y+9*q.z;
  return texelFetch(atelierGuideMap,ivec2(63,row),0).g > 0.0 ? row : -1;
}

int atelierBin(vec3 direction) {
  float azimuth = all(equal(direction.xz,vec2(0))) ? 0.0 : atan(direction.z,direction.x);
  float u = fract(azimuth/(2.0*PI)+1.0);
  return min(15,int(u*16.0)) + 16*clamp(int((direction.y+1.0)*2.0),0,3);
}

float atelierMixPdf(vec3 direction,float nativePdf) {
  if (atelierRow < 0) return nativePdf;
  return mix(nativePdf,texelFetch(atelierGuideMap,ivec2(atelierBin(direction),atelierRow),0).r,atelierGuideFraction);
}

// A disjoint stream from the native stratified or PCG sequence. Using open
// subpixel intervals also avoids choosing a numerically ambiguous pole.
uint atelierHash(uint x) {
  x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; return x ^ (x >> 16u);
}
float atelierRandom(uint stream) {
  uint pixel = uint(gl_FragCoord.x) + 65536u*uint(gl_FragCoord.y);
  uint index = atelierHash(pixel) ^ atelierHash(uint(seed)+0xcb1ab31fu) ^ atelierHash(sobolBounceIndex+0x9e3779b9u);
  return (float(atelierHash(index^stream) >> 9u)+0.5)/8388608.0;
}
float atelierJitter(uint stream) {
  // 17 bits keep the furthest point inside the bin after float32 addition.
  return (floor(atelierRandom(stream)*131072.0)+0.5)/131072.0;
}

vec3 atelierDirection() {
  float u = atelierRandom(2u);
  int low=0, high=63;
  for (int step=0;step<6;step++) {
    int mid = (low+high)/2;
    if (u < texelFetch(atelierGuideMap,ivec2(mid,atelierRow),0).g) high=mid;
    else low=mid+1;
  }
  float phi = 2.0*PI*(float(low%16)+atelierJitter(3u))/16.0;
  float y = (float(low/16)+atelierJitter(4u))*0.5-1.0;
  float radial = sqrt(max(0.0,1.0-y*y));
  return vec3(radial*cos(phi),y,radial*sin(phi));
}

`;

function replaceOnce(source: string, anchor: string, replacement: string) {
  const first = source.indexOf(anchor);
  if (first < 0 || source.indexOf(anchor, first + anchor.length) !== -1)
    throw Error("Incompatible three-gpu-pathtracer shader");
  return (
    source.slice(0, first) + replacement + source.slice(first + anchor.length)
  );
}

export function guidedFragmentShader(source: string) {
  const declaration = "ScatterRecord bsdfSample(";
  source = replaceOnce(
    source,
    declaration,
    guideFunctions + "\n" + declaration,
  );
  // Keep the original material evaluation single-sited. ANGLE may inline
  // every invocation of this large BSDF while translating it to HLSL.
  const nativeDirection = "if ( r <= cdf[0] ) { // diffuse";
  source = replaceOnce(
    source,
    nativeDirection,
    `
    if (atelierRow >= 0 && atelierRandom(1u) < atelierGuideFraction) {
      vec3 guided = atelierDirection();
      wi = normalize(invBasis * guided);
      clearcoatWi = normalize(clearcoatInvBasis * guided);
    } else ` + nativeDirection,
  );
  const nativeScatter = "scatterRec = bsdfSample( - ray.direction, surf );";
  source = replaceOnce(
    source,
    nativeScatter,
    `
    atelierRow = atelierProposalRow(ray.origin + ray.direction * surfaceHit.dist, surf);
    ${nativeScatter}
    scatterRec.pdf = atelierMixPdf(scatterRec.direction,scatterRec.pdf);
  `,
  );
  // A proposal can have support where the integrand is zero. NEE and surface
  // emission have already contributed when we terminate this continuation.
  const termination = "if ( scatterRec.pdf <= 0.0 ||";
  source = replaceOnce(
    source,
    termination,
    "if ( (atelierRow >= 0 && (dot(surf.normal,scatterRec.direction) <= 0.0 || all(equal(scatterRec.color,vec3(0))))) || scatterRec.pdf <= 0.0 ||",
  );
  // For an opaque receiver use its outward-offset NEE origin even if the
  // quantized normal's bin generated a zero-contribution inward direction.
  source = replaceOnce(
    source,
    "bool isBelowSurface = ! surf.volumeParticle &&",
    "bool isBelowSurface = atelierRow < 0 && ! surf.volumeParticle &&",
  );
  for (const dir of ["lightRec.direction", "envDirection"]) {
    const nativePdf = `bsdfResult( worldWo, ${dir}, surf, sampleColor )`;
    source = replaceOnce(
      source,
      nativePdf,
      `atelierMixPdf(${dir},${nativePdf})`,
    );
  }
  for (const pdf of ["lightRec.pdf / lightsDenom", "envPdf"])
    if (!source.includes(`misHeuristic( scatterRec.pdf, ${pdf} )`))
      throw Error("Incompatible three-gpu-pathtracer MIS");
  return source;
}

/** Deliberately narrow adapter to the pinned release. Check shader anchors and
 * the live material instead of writing to a vendored dependency. */
export function configurePhotoSampling(
  tracer: WebGLPathTracer,
  guide?: RadianceGuide,
  seed?: number,
) {
  type Material = ShaderMaterial & {
    setDefine(name: string, value: number): void;
  };
  const material = (
    tracer as unknown as { _pathTracer?: { material?: Material } }
  )._pathTracer?.material;
  if (
    dependencies["three-gpu-pathtracer"] !== "0.0.24" ||
    !(material instanceof ShaderMaterial) ||
    !material.uniforms.bvh ||
    !material.uniforms.seed ||
    typeof material.setDefine !== "function"
  )
    throw Error("Incompatible three-gpu-pathtracer material");
  // In 0.0.24 each setDefine in onBeforeRender immediately queues a full
  // compile. Resolve its three scene-dependent flags before scheduling the
  // final shader so cold drivers need only compile the configuration we draw.
  const { physicalCamera, backgroundMap, materials } = material.uniforms;
  if (
    !physicalCamera ||
    !backgroundMap ||
    typeof materials?.value?.features?.isUsed !== "function"
  )
    throw Error("Incompatible three-gpu-pathtracer uniforms");
  material.defines.FEATURE_DOF = physicalCamera.value.bokehSize === 0 ? 0 : 1;
  material.defines.FEATURE_BACKGROUND_MAP = backgroundMap.value ? 1 : 0;
  material.defines.FEATURE_FOG = materials.value.features.isUsed("FOG") ? 1 : 0;
  if (seed !== undefined) {
    // The dependency starts compileAsync for every needsUpdate event. Batch the
    // benchmark seed and optional guide into one fresh shader compilation.
    material.defines.RANDOM_TYPE = 0;
    material.uniforms.seed.value = seed;
  }
  if (guide) {
    material.fragmentShader = guidedFragmentShader(material.fragmentShader);
    material.uniforms.atelierGuideMap = { value: guide.texture };
    material.uniforms.atelierGuideMin = { value: guide.min };
    material.uniforms.atelierGuideSize = { value: guide.size };
  }
  material.needsUpdate = true;
}

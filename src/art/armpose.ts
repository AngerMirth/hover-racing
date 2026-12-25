/**
 * What the arms do, posed for the new bodies from their own measurements.
 *
 * figure.ts was built round a much squarer figure with a short chest, so its hand positions land in the wrong places on these bodies (crossed arms fell to the
 * hips, hands on hips hung loose). Poses that are about the person are worked out here from the body itself. Poses that are about the furniture (typing, the stove,
 * the sink) keep the hand where figure.ts put it, because the furniture was placed for that.
 */
import * as THREE from 'three';
import { carryAt } from './helmet.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** a standing body's measurements, in the model's own space (+x its left, +z its front) */
export interface Landmarks {
  shoulder: THREE.Vector3; pelvisY: number; eyeY: number; mouthY: number; headTop: number; headZ: number; hipX: number;
  /** how far forward the body comes at a height */
  front: (y: number) => number;
}
export interface ArmWish {
  /** where the wrist goes; 'body' = in the standing body's space (it then turns and leans with the chest), 'root' = in the figure's space */
  wrist: THREE.Vector3; space: 'body' | 'root';
  /** which way the elbow points, the way the fingers go, and the way the palm faces */
  pole: THREE.Vector3; fingers: THREE.Vector3; palm: THREE.Vector3;
}

/** hands that stay on the thing they are using */
const FURNITURE: Record<string, [fingers: number[], palm: number[]]> = {
  type: [[0, -0.12, 1], [0, -1, 0]], keys: [[0, -0.12, 1], [0, -1, 0]], wash: [[0, -0.35, 1], [0, -0.8, 0.3]], stir: [[0, -0.3, 1], [0, -1, 0]],
  paint: [[0, 0.5, 1], [0, -0.4, 1]], warm: [[0, 0.7, 0.8], [0, -0.3, 1]], reach: [[0, 0.1, 1], [0, -1, 0.2]], bar: [[0, 0, 1], [0, -1, 0]], world: [[0, 0.35, 1], [0, -0.6, 0.6]],
  sprawl: [[1, -0.25, 0], [0, -1, 0]],
};

/**
 * `k` is +1 for the body's left arm and -1 for its right, `old` the hand position figure.ts chose (figure space), `thigh` the posed hip and knee on that side.
 * Returns null when the arm should simply hang and swing as it already does.
 */
export function armWish(kind: string, k: number, t: number, L: Landmarks, old: THREE.Vector3, thigh: { hip: THREE.Vector3; knee: THREE.Vector3 }): ArmWish | null {
  const S = L.shoulder, at = (x: number, y: number, z: number) => V(k * x, y, z), P = L.pelvisY, w = Math.sin(t * 2.3 + k);
  const body = (wrist: THREE.Vector3, pole: THREE.Vector3, fingers: THREE.Vector3, palm: THREE.Vector3): ArmWish => ({ wrist, pole, fingers, palm, space: 'body' });
  if (kind === 'rest') return null;
  if (kind === 'helmet') { // the arm bends round the helmet: elbow out beside the crown, forearm down and forward, hand under the front (fitted so that neither passes through it)
    const c = carryAt(S.x, P);
    return body(at(c.x + 0.118, c.y - 0.113, c.z + 0.123), V(k, 0.05, -0.38), V(-k * 0.85, -0.1, 0.45), V(-k * 0.55, 0.7, -0.45));
  }
  if ((kind === 'drink' || kind === 'paint' || kind === 'stir') && k > 0) return null; // one-handed jobs: the other hand hangs
  if (kind in FURNITURE) {
    const [f, p] = FURNITURE[kind];
    return { wrist: old.clone(), space: 'root', pole: kind === 'sprawl' ? V(0, -1, -0.4) : V(k * 0.6, -1, -0.35), fingers: V(k * f[0], f[1], f[2]), palm: V(k * p[0], p[1], p[2]) };
  }
  switch (kind) {
    case 'hip': return body(at(L.hipX + 0.062, P + 0.115, -0.045), V(k, -0.05, -0.55), V(-k * 0.12, -0.55, 0.83), V(-k, 0, 0.05));
    case 'cross': { // the left forearm lies over the right under the chest; each hand curls back round the other arm
      const y = S.y - 0.25 + (k > 0 ? 0.03 : -0.026), z = L.front(S.y - 0.25) + (k > 0 ? 0.052 : 0.024);
      return body(at(-0.045, y, z), V(k * 0.7, -0.7, 0.4), V(-k * 0.8, k > 0 ? 0.12 : 0.25, -0.65), V(k * 0.35, k > 0 ? -0.3 : 0.2, -0.9));
    }
    case 'tablet': return k > 0
      ? body(at(0.095, P + 0.21, L.front(P + 0.21) + 0.15), V(k, -1, -0.15), V(-k * 0.75, 0.1, 0.65), V(0, 0.85, -0.5))
      : body(at(0.05 - w * 0.015, P + 0.285 + Math.cos(t * 2.1) * 0.015, L.front(P + 0.25) + 0.19), V(k, -1, -0.15), V(-k * 0.75, -0.25, 0.6), V(-k * 0.2, -1, 0));
    case 'tool': return body(at(0.1, P + 0.13 + (k < 0 ? w * 0.025 : 0), L.front(P + 0.13) + 0.22), V(k, -0.9, -0.2), V(-k * 0.25, -0.2, 1), V(-k * 0.6, -0.8, 0));
    case 'drink': return body(at(0.055, L.mouthY - 0.085, L.headZ + 0.1), V(k * 0.8, -1, 0.3), V(-k * 0.45, 0.8, -0.15), V(-k * 0.6, 0, -0.8));
    case 'face': return body(at(0.065, L.mouthY - 0.1, L.headZ + 0.11), V(k, -0.8, 0.25), V(-k * 0.15, 1, -0.1), V(-k * 0.2, 0, -1));
    case 'headhand': return body(at(0.085, L.eyeY + 0.05, L.headZ - 0.24), V(k, 0.2, 0.05), V(-k, 0.3, 0), V(0, 0, 1));
    case 'up': return body(at(0.2 + w * 0.02, L.headTop + 0.1, 0.03), V(k, 0, -0.3), V(0, 1, 0), V(0, 0, 1));
    case 'lap': { // on the thighs, part way to the knee
      const q = thigh.hip.clone().lerp(thigh.knee, 0.62); q.y += 0.1; q.x = k * Math.max(0.1, Math.abs(q.x));
      const along = thigh.knee.clone().sub(thigh.hip).normalize();
      return { wrist: q, space: 'root', pole: V(k, -0.2, -0.8), fingers: along.add(V(-k * 0.2, -0.15, 0)), palm: V(0, -1, 0) };
    }
    default: return null;
  }
}

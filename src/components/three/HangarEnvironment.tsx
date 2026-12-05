import { Environment, Grid, Lightformer } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { memo, useEffect, useMemo } from "react";
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from "three";

const floorHeight = -1.35;

function createConcreteTexture() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 17;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const mottling = 7 * Math.sin(x * Math.PI / 16) * Math.cos(y * Math.PI / 32);
      const value = Math.round(228 + mottling + (seed >>> 27) * 0.65);
      const offset = (y * size + x) * 4;
      pixels.set([value, value, value, 255], offset);
    }
  }

  const texture = new DataTexture(pixels, size, size);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(72, 72);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

type FloorMark = [x: number, z: number, width: number, length: number];

function markingGeometry(marks: FloorMark[]) {
  return new Float32Array(marks.flatMap(([x, z, width, length]) => {
    const left = x - width / 2;
    const right = x + width / 2;
    const near = z - length / 2;
    const far = z + length / 2;
    return [left, 0, near, left, 0, far, right, 0, near, right, 0, near, left, 0, far, right, 0, far];
  }));
}

const sides = [-1, 1];
const boundaryMarks = markingGeometry(sides.flatMap((side) => [
  [side * 6.6, 0, 0.045, 12.6],
  [0, side * 6.3, 13.2, 0.045],
]));
const guideMarks = markingGeometry(sides.flatMap((side) => Array.from({ length: 9 }, (_, index): FloorMark => [
  side * 6.22, (index - 4) * 1.35, 0.23, 0.055
])));
const safetyMarks = markingGeometry(sides.flatMap((side) => sides.flatMap((end) => Array.from({ length: 4 }, (_, index): FloorMark => [
  side * (6.55 - index * 0.25), end * 6.32, 0.13, 0.44
]))));

function PaintedMarks({ positions, color }: { positions: Float32Array<ArrayBuffer>; color: string }) {
  return (
    <mesh position={[0, floorHeight + 0.014, 0]}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <meshBasicMaterial color={color} />
    </mesh>
  );
}

function HangarWall({ position, yaw }: { position: [number, number, number]; yaw: number }) {
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <mesh>
        <planeGeometry args={[32, 9]} />
        <meshStandardMaterial color="#223241" roughness={0.88} metalness={0.16} />
      </mesh>
      <mesh position={[0, -3.05, 0.01]}>
        <planeGeometry args={[32, 2.9]} />
        <meshStandardMaterial color="#17232e" roughness={0.83} />
      </mesh>
      {[-13.5, -9, -4.5, 0, 4.5, 9, 13.5].map((x) => (
        <group key={x} position={[x, 0, 0.02]}>
          <mesh>
            <planeGeometry args={[0.34, 9]} />
            <meshStandardMaterial color="#344c5f" roughness={0.58} metalness={0.34} />
          </mesh>
          <mesh position={[0, 1.65, 0.01]}>
            <planeGeometry args={[0.068, 2.8]} />
            <meshBasicMaterial color="#86c9ee" toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export const HangarEnvironment = memo(function HangarEnvironment() {
  const concrete = useMemo(createConcreteTexture, []);
  const supportsReflections = useThree((state) => state.gl.extensions.has("EXT_color_buffer_float"));
  useEffect(() => () => concrete.dispose(), [concrete]);

  return (
    <>
      <color attach="background" args={["#0c161f"]} />
      <fog attach="fog" args={["#15232e", 23, 58]} />

      {/* Capture the studio lights once for rough and metallic surfaces. */}
      {supportsReflections ? (
        <Environment frames={1} resolution={128} environmentIntensity={0.64}>
          <Lightformer intensity={3.5} color="#e3efff" position={[-5, 9, -5]} scale={[13, 5]} />
          <Lightformer intensity={2} color="#77bcff" position={[7, 3, 4]} scale={[8, 3]} />
          <Lightformer intensity={1.5} color="#ffd0a2" position={[-4, 2, 7]} scale={[7, 2.5]} />
        </Environment>
      ) : null}
      <hemisphereLight args={["#dceafa", "#4f6375", 0.9]} />
      <directionalLight color="#fff1dc" position={[-6, 10, -4]} intensity={2.4} castShadow
        shadow-mapSize-width={2048} shadow-mapSize-height={2048} shadow-radius={3}
        shadow-camera-left={-13} shadow-camera-right={13} shadow-camera-top={13} shadow-camera-bottom={-13}
        shadow-camera-far={35} shadow-normalBias={0.035} />
      <directionalLight color="#83caff" position={[8, 4, 6]} intensity={1.3} />

      <mesh position={[0, floorHeight, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[180, 180]} />
        <meshStandardMaterial color="#293a48" map={concrete} metalness={0.16} roughness={0.76} />
      </mesh>
      <Grid args={[80, 80]} position={[0, floorHeight + 0.009, 0]} infiniteGrid
        cellSize={0.5} cellThickness={0.55} cellColor="#40586a" sectionSize={2} sectionThickness={0.85} sectionColor="#55778a"
        fadeDistance={24} fadeStrength={2} />
      <PaintedMarks positions={boundaryMarks} color="#5a899c" />
      <PaintedMarks positions={guideMarks} color="#79aeb9" />
      <PaintedMarks positions={safetyMarks} color="#e5ad59" />
      <HangarWall position={[0, floorHeight + 4.5, -16]} yaw={0} />
      <HangarWall position={[-16, floorHeight + 4.5, 0]} yaw={Math.PI / 2} />
    </>
  );
});

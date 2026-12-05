import { Bounds, GizmoHelper, GizmoViewport, OrbitControls, useBounds } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type ComponentRef, type RefObject } from "react";
import { Euler, Quaternion, Vector3, type Group } from "three";
import type { DesignEdge } from "../../domain/design";
import { attitudeRotation, flightAttitudeBlend, hasLiveFlightAttitude, type FlightDynamicsState } from "../../lib/three/flightDynamics";
import { ComponentMesh } from "./ComponentMesh";
import { ConnectionPath } from "./ConnectionPath";
import { HangarEnvironment } from "./HangarEnvironment";
import type { SceneNode } from "./sceneTypes";

interface ThreeSceneProps {
  sceneNodes: SceneNode[];
  edges: DesignEdge[];
  selectedNodeId: string | null;
  showLabels: boolean;
  showWires: boolean;
  reducedMotion: boolean;
  dynamics?: FlightDynamicsState | null;
  fitToken: number;
  resetToken: number;
  onSelectNode: (nodeId: string) => void;
  onHover: (sceneNode: SceneNode | null) => void;
}

function FitScene({ token, membership, hasNodes }: { token: number; membership: string; hasNodes: boolean }) {
  const bounds = useBounds();
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    if (!hasNodes) return;
    let fitFrame = 0;
    // Allow the canvas to commit new visibility and world matrices before measuring.
    const layoutFrame = requestAnimationFrame(() => {
      invalidate();
      fitFrame = requestAnimationFrame(() => { bounds.refresh().clip().fit(); invalidate(); });
    });
    return () => { cancelAnimationFrame(layoutFrame); cancelAnimationFrame(fitFrame); };
  }, [bounds, invalidate, token, membership, hasNodes]);
  return null;
}

type SceneControls = ComponentRef<typeof OrbitControls>;

function ResetCamera({ token, controls }: { token: number; controls: RefObject<SceneControls | null> }) {
  const { camera, invalidate } = useThree();
  useEffect(() => {
    if (token === 0) return;
    controls.current?.target.set(0, 0, 0);
    camera.position.set(8, 7, 9);
    camera.near = 0.1;
    camera.far = 120;
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    controls.current?.update();
    invalidate();
  }, [camera, controls, invalidate, token]);
  return null;
}

export function ThreeScene({
  sceneNodes,
  edges,
  selectedNodeId,
  showLabels,
  showWires,
  reducedMotion,
  dynamics,
  fitToken,
  resetToken,
  onSelectNode,
  onHover
}: ThreeSceneProps) {
  const controls = useRef<SceneControls>(null);
  const assembly = useRef<Group>(null);
  const invalidate = useThree((state) => state.invalidate);
  const transforms = new Map(sceneNodes.map((entry) => [entry.node.id, entry.transform]));
  const membership = JSON.stringify(sceneNodes.map((entry) => [entry.node.id, entry.node.data.properties.layout]));
  const frame = sceneNodes.find((entry) => entry.node.data.componentType === "frame");
  const center = frame?.transform.position;
  const pivot = useMemo(() => center ? new Vector3(center.x, center.y, center.z) : null, [center]);
  const live = hasLiveFlightAttitude(dynamics);
  const animate = live && !reducedMotion;
  const [pitch, yaw, roll] = live ? attitudeRotation(dynamics) : [0, 0, 0];
  const target = useMemo(() => new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, "YXZ")), [pitch, yaw, roll]);

  useLayoutEffect(() => {
    if (!animate) assembly.current?.quaternion.copy(target);
    invalidate();
  }, [animate, invalidate, target]);

  useFrame((_, delta) => {
    const current = assembly.current?.quaternion;
    if (!animate || !current) return;
    if (current.angleTo(target) <= 0.001) {
      current.copy(target);
    } else {
      current.slerp(target, flightAttitudeBlend(delta));
      invalidate();
    }
  });

  return (
    <>
      <HangarEnvironment />
      <Bounds clip observe margin={1.15} maxDuration={reducedMotion ? 0 : 0.35}>
        <FitScene token={fitToken} membership={membership} hasNodes={sceneNodes.length > 0} />
        <group ref={assembly} pivot={pivot}>
          {showWires
            ? edges.map((edge) => {
                const source = transforms.get(edge.source);
                const target = transforms.get(edge.target);
                return source && target ? <ConnectionPath key={edge.id} edge={edge} source={source} target={target} /> : null;
              })
            : null}
          {sceneNodes.map((sceneNode) => (
            <ComponentMesh
              key={sceneNode.node.id}
              sceneNode={sceneNode}
              selected={sceneNode.node.id === selectedNodeId}
              showLabel={showLabels}
              dynamics={dynamics}
              reducedMotion={reducedMotion}
              onSelect={onSelectNode}
              onHover={onHover}
            />
          ))}
        </group>
      </Bounds>

      <OrbitControls ref={controls} makeDefault enableDamping={!reducedMotion} dampingFactor={0.08} minDistance={0.1} maxDistance={50_000} />
      <ResetCamera token={resetToken} controls={controls} />
      <GizmoHelper alignment="bottom-right" margin={[74, 74]}>
        <GizmoViewport axisColors={["#ef4444", "#22c55e", "#3b82f6"]} labelColor="#e2e8f0" />
      </GizmoHelper>
    </>
  );
}

import { useEffect, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber/native";
import * as THREE from "three";

interface WorkoutSceneProps {
  replayKey: number;
  onReady?: () => void;
}

function easeInOut(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function Athlete({ replayKey }: { replayKey: number }) {
  const root = useRef<THREE.Group>(null);
  const hips = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const leftThigh = useRef<THREE.Group>(null);
  const rightThigh = useRef<THREE.Group>(null);
  const leftShin = useRef<THREE.Group>(null);
  const rightShin = useRef<THREE.Group>(null);
  const leftFoot = useRef<THREE.Group>(null);
  const rightFoot = useRef<THREE.Group>(null);
  const barbell = useRef<THREE.Group>(null);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    startedAt.current = null;
  }, [replayKey]);

  useFrame((state) => {
    if (startedAt.current === null) startedAt.current = state.clock.elapsedTime;
    const elapsed = state.clock.elapsedTime - startedAt.current;
    const cycle = elapsed % 4.15;
    let squat = 0;

    if (cycle < 0.9) {
      squat = easeInOut(cycle / 0.9);
    } else if (cycle < 1.42) {
      squat = 1;
    } else if (cycle < 2.28) {
      squat = 1 - easeInOut((cycle - 1.42) / 0.86);
    }

    if (hips.current) {
      hips.current.position.y = 1.12 - squat * 0.27;
      hips.current.rotation.x = squat * 0.035;
    }
    if (torso.current) {
      torso.current.position.y = -squat * 0.27;
      torso.current.rotation.x = 0.11 + squat * 0.19;
      torso.current.rotation.z = Math.sin(elapsed * 1.1) * 0.012;
    }
    if (leftThigh.current) leftThigh.current.rotation.x = -squat * 0.85;
    if (rightThigh.current) rightThigh.current.rotation.x = -squat * 0.85;
    if (leftShin.current) leftShin.current.rotation.x = squat * 1.55;
    if (leftFoot.current) leftFoot.current.rotation.x = -squat * 0.70;
    if (rightShin.current) rightShin.current.rotation.x = squat * 1.55;
    if (rightFoot.current) rightFoot.current.rotation.x = -squat * 0.70;
    if (barbell.current) {
      barbell.current.position.y = 1.92 - squat * 0.27;
      barbell.current.rotation.x = squat * 0.08;
    }
    if (root.current) {
      root.current.rotation.y = Math.sin(elapsed * 0.28) * 0.035;
    }
  });

  return (
    <group ref={root} position={[0, 0.05, 0]}>
      {/* Torso, neck and head */}
      <group ref={torso}>
        <mesh position={[0, 1.48, 0]} castShadow>
          <capsuleGeometry args={[0.27, 0.43, 7, 14]} />
          <meshStandardMaterial color="#A8F23D" roughness={0.62} metalness={0.02} />
        </mesh>
        <mesh position={[0, 1.91, 0]}>
          <cylinderGeometry args={[0.085, 0.095, 0.17, 16]} />
          <meshStandardMaterial color="#B9784E" roughness={0.8} />
        </mesh>
        <mesh position={[0, 2.13, 0.015]} castShadow>
          <sphereGeometry args={[0.205, 24, 18]} />
          <meshStandardMaterial color="#C98B61" roughness={0.78} />
        </mesh>
        <mesh position={[0, 2.235, -0.018]} scale={[1.02, 0.62, 1.02]}>
          <sphereGeometry args={[0.195, 20, 14]} />
          <meshStandardMaterial color="#30241F" roughness={0.88} />
        </mesh>
        <mesh position={[-0.071, 2.13, 0.194]}>
          <sphereGeometry args={[0.018, 10, 8]} />
          <meshStandardMaterial color="#171A16" />
        </mesh>
        <mesh position={[0.071, 2.13, 0.194]}>
          <sphereGeometry args={[0.018, 10, 8]} />
          <meshStandardMaterial color="#171A16" />
        </mesh>
        <mesh position={[0, 2.075, 0.205]} rotation={[0, 0, Math.PI]}>
          <torusGeometry args={[0.035, 0.005, 6, 18, Math.PI]} />
          <meshStandardMaterial color="#6D3E2D" />
        </mesh>

        {/* Shoulder and arm silhouettes */}
        {([-1, 1] as const).map((side) => (
          <group key={side} position={[side * 0.32, 1.71, -0.005]} rotation={[0.12, 0, side * -0.23]}>
            <mesh position={[side * 0.045, -0.19, 0]}>
              <capsuleGeometry args={[0.09, 0.21, 5, 10]} />
              <meshStandardMaterial color="#B9784E" roughness={0.82} />
            </mesh>
            <mesh position={[side * 0.085, -0.39, 0.035]} rotation={[0, 0, side * 0.13]}>
              <capsuleGeometry args={[0.075, 0.18, 5, 10]} />
              <meshStandardMaterial color="#C98B61" roughness={0.82} />
            </mesh>
            <mesh position={[side * 0.09, -0.51, 0.065]}>
              <sphereGeometry args={[0.075, 12, 10]} />
              <meshStandardMaterial color="#C98B61" roughness={0.82} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Shorts and articulated lower body */}
      <group ref={hips} position={[0, 1.12, 0]}>
        <mesh position={[0, -0.025, 0]}>
          <boxGeometry args={[0.56, 0.29, 0.36]} />
          <meshStandardMaterial color="#17251C" roughness={0.86} />
        </mesh>
        {([-1, 1] as const).map((side) => {
          const thighRef = side < 0 ? leftThigh : rightThigh;
          const shinRef = side < 0 ? leftShin : rightShin;
          const footRef = side < 0 ? leftFoot : rightFoot;
          return (
            <group key={side} ref={thighRef} position={[side * 0.185, -0.105, 0]}>
              <mesh position={[0, -0.255, 0]} castShadow>
                <capsuleGeometry args={[0.125, 0.34, 6, 12]} />
                <meshStandardMaterial color="#B9784E" roughness={0.82} />
              </mesh>
              <group ref={shinRef} position={[0, -0.505, 0]}>
                <mesh position={[0, -0.245, 0]} castShadow>
                  <capsuleGeometry args={[0.105, 0.33, 6, 12]} />
                  <meshStandardMaterial color="#C98B61" roughness={0.82} />
                </mesh>
                <group ref={footRef} position={[0, -0.505, 0]}>
                  <mesh position={[0, -0.02, 0.12]}>
                    <boxGeometry args={[0.255, 0.12, 0.39]} />
                    <meshStandardMaterial color="#E5E9E1" roughness={0.54} />
                  </mesh>
                  <mesh position={[0, 0.045, 0.15]}>
                    <boxGeometry args={[0.26, 0.035, 0.31]} />
                    <meshStandardMaterial color="#A8F23D" roughness={0.5} />
                  </mesh>
                </group>
              </group>
            </group>
          );
        })}
      </group>

      {/* Barbell follows the upper back during both repetitions */}
      <group ref={barbell} position={[0, 1.92, -0.18]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.027, 0.027, 2.12, 18]} />
          <meshStandardMaterial color="#D9E2DC" metalness={0.82} roughness={0.24} />
        </mesh>
        {([-1, 1] as const).map((side) => (
          <group key={side} position={[side * 0.91, 0, 0]}>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.235, 0.235, 0.105, 28]} />
              <meshStandardMaterial color="#17221B" metalness={0.32} roughness={0.48} />
            </mesh>
            <mesh position={[side * 0.08, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.16, 0.16, 0.025, 24]} />
              <meshStandardMaterial color="#A8F23D" metalness={0.48} roughness={0.35} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

function GymStage() {
  const ring = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (ring.current) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 1.45) * 0.018;
      ring.current.scale.set(pulse, 1, pulse);
    }
  });

  return (
    <group>
      <mesh position={[0, -0.105, 0]}>
        <cylinderGeometry args={[1.48, 1.52, 0.13, 64]} />
        <meshStandardMaterial color="#121D16" metalness={0.38} roughness={0.55} />
      </mesh>
      <mesh ref={ring} position={[0, -0.034, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.2, 1.47, 64]} />
        <meshBasicMaterial color="#A8F23D" transparent opacity={0.58} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.8, 64]} />
        <meshBasicMaterial color="#07100B" />
      </mesh>
    </group>
  );
}

export default function WorkoutScene({ replayKey, onReady }: WorkoutSceneProps) {
  return (
    <Canvas
      camera={{ position: [3.35, 2.45, 7.1], fov: 34, near: 0.1, far: 40 }}
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true }}
      onCreated={({ camera, gl }) => {
        camera.lookAt(0, 1.03, 0);
        gl.setClearColor("#07100B", 0);
        onReady?.();
      }}
      style={{ backgroundColor: "transparent" }}
    >
      <ambientLight intensity={1.2} />
      <directionalLight position={[3.2, 5.4, 4]} intensity={2.4} color="#F0FFE7" />
      <pointLight position={[-3, 2.1, 1.4]} intensity={1.3} color="#A8F23D" distance={8} />
      <pointLight position={[2.5, 1.6, -2.5]} intensity={1.1} color="#6CCB8B" distance={8} />
      <GymStage />
      <Athlete replayKey={replayKey} />
    </Canvas>
  );
}

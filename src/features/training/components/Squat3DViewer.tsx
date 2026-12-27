import { useCallback, useEffect, useRef, useState } from "react";
import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "../../../shared/theme/colors";
import { squatPoseAt, type SquatPose } from "../animation/squatPose";

type Vec3 = [number, number, number];
type Quaternion = [number, number, number, number];
type Mat4 = Float32Array;

interface GeometryData {
  positions: number[];
  normals: number[];
  indices: number[];
}

interface GpuGeometry {
  position: WebGLBuffer;
  normal: WebGLBuffer;
  index: WebGLBuffer;
  indexCount: number;
}

interface SceneRenderer {
  draw(pose: SquatPose): void;
  dispose(): void;
}

const BODY = 0x9BAAA0;
const BODY_SHADE = 0x66776C;
const JOINT = 0xB9C4BC;
const ACTIVE = 0xFF4D5A;
const METAL = 0xC7D1CA;
const PLATE = 0x273C30;
const SHOE = 0x17271E;

const VERTEX_SHADER = `#version 300 es
precision highp float;
in vec3 aPosition;
in vec3 aNormal;
uniform mat4 uMvp;
uniform mat4 uModel;
out vec3 vNormal;
void main() {
  gl_Position = uMvp * vec4(aPosition, 1.0);
  vNormal = normalize(mat3(uModel) * aNormal);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec3 vNormal;
uniform vec3 uColor;
uniform vec3 uLightDirection;
out vec4 outColor;
void main() {
  float diffuse = max(dot(normalize(vNormal), normalize(uLightDirection)), 0.0);
  float rim = pow(1.0 - max(dot(normalize(vNormal), vec3(0.0, 0.0, 1.0)), 0.0), 2.0) * 0.12;
  float light = 0.38 + diffuse * 0.72 + rim;
  outColor = vec4(uColor * light, 1.0);
}`;

function normalize(value: Vec3): Vec3 {
  const length = Math.hypot(value[0], value[1], value[2]) || 1;
  return [value[0] / length, value[1] / length, value[2] / length];
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function midpoint(a: Vec3, b: Vec3): Vec3 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function quaternionFromY(direction: Vec3): Quaternion {
  const target = normalize(direction);
  const cosine = Math.max(-1, Math.min(1, target[1]));
  if (cosine < -0.999999) return [1, 0, 0, 0];

  const axis = [target[2], 0, -target[0]];
  const quaternion: Quaternion = [axis[0], axis[1], axis[2], 1 + cosine];
  const length = Math.hypot(...quaternion) || 1;
  return [
    quaternion[0] / length,
    quaternion[1] / length,
    quaternion[2] / length,
    quaternion[3] / length,
  ];
}

function identityQuaternion(): Quaternion {
  return [0, 0, 0, 1];
}

function compose(position: Vec3, rotation: Quaternion, scale: Vec3): Mat4 {
  const [x, y, z, w] = rotation;
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;

  return new Float32Array([
    (1 - (yy + zz)) * scale[0],
    (xy + wz) * scale[0],
    (xz - wy) * scale[0],
    0,
    (xy - wz) * scale[1],
    (1 - (xx + zz)) * scale[1],
    (yz + wx) * scale[1],
    0,
    (xz + wy) * scale[2],
    (yz - wx) * scale[2],
    (1 - (xx + yy)) * scale[2],
    0,
    position[0],
    position[1],
    position[2],
    1,
  ]);
}

function multiplyMat4(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      out[column * 4 + row] =
        a[row] * b[column * 4] +
        a[4 + row] * b[column * 4 + 1] +
        a[8 + row] * b[column * 4 + 2] +
        a[12 + row] * b[column * 4 + 3];
    }
  }
  return out;
}

function perspective(fovRadians: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fovRadians / 2);
  const range = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (near + far) * range, -1,
    0, 0, near * far * 2 * range, 0,
  ]);
}

function lookAt(eye: Vec3, target: Vec3, up: Vec3): Mat4 {
  const z = normalize(subtract(eye, target));
  const x = normalize(cross(up, z));
  const y = cross(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
  ]);
}

function sphereGeometry(latitudeBands = 14, longitudeBands = 20): GeometryData {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let latitude = 0; latitude <= latitudeBands; latitude += 1) {
    const theta = (latitude * Math.PI) / latitudeBands;
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);

    for (let longitude = 0; longitude <= longitudeBands; longitude += 1) {
      const phi = (longitude * Math.PI * 2) / longitudeBands;
      const x = Math.cos(phi) * sinTheta;
      const y = cosTheta;
      const z = Math.sin(phi) * sinTheta;
      positions.push(x, y, z);
      normals.push(x, y, z);
    }
  }

  for (let latitude = 0; latitude < latitudeBands; latitude += 1) {
    for (let longitude = 0; longitude < longitudeBands; longitude += 1) {
      const first = latitude * (longitudeBands + 1) + longitude;
      const second = first + longitudeBands + 1;
      indices.push(first, second, first + 1, second, second + 1, first + 1);
    }
  }

  return { positions, normals, indices };
}

function cylinderGeometry(radialSegments = 16): GeometryData {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let row = 0; row <= 1; row += 1) {
    const y = 0.5 - row;
    for (let segment = 0; segment <= radialSegments; segment += 1) {
      const angle = (segment * Math.PI * 2) / radialSegments;
      const x = Math.cos(angle);
      const z = Math.sin(angle);
      positions.push(x, y, z);
      normals.push(x, 0, z);
    }
  }

  for (let segment = 0; segment < radialSegments; segment += 1) {
    const top = segment;
    const bottom = segment + radialSegments + 1;
    indices.push(top, bottom, top + 1, bottom, bottom + 1, top + 1);
  }

  return { positions, normals, indices };
}

function uploadGeometry(gl: ExpoWebGLRenderingContext, data: GeometryData): GpuGeometry {
  const position = gl.createBuffer();
  const normal = gl.createBuffer();
  const index = gl.createBuffer();
  if (!position || !normal || !index) throw new Error("Não foi possível criar os buffers 3D.");

  gl.bindBuffer(gl.ARRAY_BUFFER, position);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.positions), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, normal);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.normals), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data.indices), gl.STATIC_DRAW);

  return { position, normal, index, indexCount: data.indices.length };
}

function compileShader(gl: ExpoWebGLRenderingContext, kind: number, source: string): WebGLShader {
  const shader = gl.createShader(kind);
  if (!shader) throw new Error("Não foi possível iniciar os shaders 3D.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Falha ao compilar o shader.";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createSceneRenderer(gl: ExpoWebGLRenderingContext): SceneRenderer {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!program) throw new Error("Não foi possível iniciar o renderizador 3D.");

  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) || "Falha ao vincular os shaders 3D.";
    gl.deleteProgram(program);
    throw new Error(message);
  }

  const positionLocation = gl.getAttribLocation(program, "aPosition");
  const normalLocation = gl.getAttribLocation(program, "aNormal");
  const mvpLocation = gl.getUniformLocation(program, "uMvp");
  const modelLocation = gl.getUniformLocation(program, "uModel");
  const colorLocation = gl.getUniformLocation(program, "uColor");
  const lightLocation = gl.getUniformLocation(program, "uLightDirection");
  if (
    positionLocation < 0 ||
    normalLocation < 0 ||
    !mvpLocation ||
    !modelLocation ||
    !colorLocation ||
    !lightLocation
  ) {
    gl.deleteProgram(program);
    throw new Error("Não foi possível localizar os parâmetros da cena 3D.");
  }

  const sphere = uploadGeometry(gl, sphereGeometry());
  const cylinder = uploadGeometry(gl, cylinderGeometry());
  const width = gl.drawingBufferWidth;
  const height = gl.drawingBufferHeight;
  const projection = perspective(Math.PI / 6.2, width / Math.max(height, 1), 0.08, 60);
  const view = lookAt([3.2, 2.55, 5.8], [0, 1.18, 0], [0, 1, 0]);
  const viewProjection = multiplyMat4(projection, view);

  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.disable(gl.CULL_FACE);
  gl.viewport(0, 0, width, height);
  gl.uniform3f(lightLocation, -0.45, 0.85, 0.75);

  const hexColor = (hex: number): Vec3 => [
    ((hex >> 16) & 255) / 255,
    ((hex >> 8) & 255) / 255,
    (hex & 255) / 255,
  ];

  const renderGeometry = (geometry: GpuGeometry, model: Mat4, color: number) => {
    const mvp = multiplyMat4(viewProjection, model);
    gl.bindBuffer(gl.ARRAY_BUFFER, geometry.position);
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, geometry.normal);
    gl.enableVertexAttribArray(normalLocation);
    gl.vertexAttribPointer(normalLocation, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, geometry.index);
    gl.uniformMatrix4fv(modelLocation, false, model);
    gl.uniformMatrix4fv(mvpLocation, false, mvp);
    gl.uniform3fv(colorLocation, hexColor(color));
    gl.drawElements(gl.TRIANGLES, geometry.indexCount, gl.UNSIGNED_SHORT, 0);
  };

  const ellipsoid = (position: Vec3, scale: Vec3, color: number, rotation = identityQuaternion()) => {
    renderGeometry(sphere, compose(position, rotation, scale), color);
  };

  const segment = (start: Vec3, end: Vec3, radius: number, color: number) => {
    const difference = subtract(end, start);
    const length = Math.hypot(difference[0], difference[1], difference[2]);
    if (length < 0.001) return;
    renderGeometry(
      cylinder,
      compose(midpoint(start, end), quaternionFromY(difference), [radius, length, radius]),
      color,
    );
  };

  const draw = (pose: SquatPose) => {
    gl.clearColor(7 / 255, 16 / 255, 11 / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Soft contact shadow and platform keep the figure grounded in the scene.
    ellipsoid([0, 0.005, 0], [1.25, 0.018, 0.74], 0x14231A);

    const hipY = pose.hipHeight;
    const hipZ = -pose.hipShift;
    const hip: Vec3 = [0, hipY, hipZ];
    const shoulder: Vec3 = [0, hipY + 0.84, hipZ + 0.05 + pose.torsoLean * 0.3];
    const head: Vec3 = [0, shoulder[1] + 0.31, shoulder[2] + 0.035];

    // Pelvis, trunk, neck and head.
    ellipsoid([0, hipY - 0.01, hipZ], [0.25, 0.16, 0.18], BODY_SHADE);
    segment(hip, shoulder, 0.205, BODY);
    ellipsoid([0, shoulder[1] - 0.08, shoulder[2] + 0.035], [0.235, 0.18, 0.16], BODY);
    segment([0, shoulder[1] + 0.03, shoulder[2]], [0, head[1] - 0.09, head[2]], 0.065, JOINT);
    ellipsoid(head, [0.125, 0.15, 0.12], JOINT);

    // The bar rests across the upper back. The hands remain fixed to it.
    const barY = shoulder[1] - 0.055;
    const barZ = shoulder[2] - 0.14;
    segment([-0.94, barY, barZ], [0.94, barY, barZ], 0.026, METAL);
    for (const side of [-1, 1]) {
      const outer = side as -1 | 1;
      segment([outer * 0.72, barY - 0.005, barZ], [outer * 0.77, barY - 0.005, barZ], 0.135, PLATE);
      segment([outer * 0.82, barY - 0.005, barZ], [outer * 0.87, barY - 0.005, barZ], 0.105, 0x455B4A);

      const armShoulder: Vec3 = [outer * 0.245, shoulder[1] - 0.08, shoulder[2] + 0.01];
      const elbow: Vec3 = [outer * 0.46, shoulder[1] - 0.28, barZ - 0.04];
      const wrist: Vec3 = [outer * 0.69, barY - 0.01, barZ + 0.015];
      segment(armShoulder, elbow, 0.075, BODY);
      segment(elbow, wrist, 0.06, BODY);
      ellipsoid(elbow, [0.073, 0.073, 0.073], JOINT);
      ellipsoid(wrist, [0.055, 0.05, 0.055], JOINT);
      ellipsoid([outer * 0.72, barY, barZ + 0.01], [0.075, 0.055, 0.055], BODY_SHADE);
    }

    // Legs. Red ellipsoids follow the femur direction to mark the quadriceps.
    for (const side of [-1, 1]) {
      const sign = side as -1 | 1;
      const legHip: Vec3 = [sign * 0.155, hipY - 0.075, hipZ];
      const knee: Vec3 = [sign * 0.18, hipY - 0.45 + pose.depth * 0.055, 0.025 + pose.kneeForward];
      const ankle: Vec3 = [sign * 0.18, 0.13, 0.075];
      const thighVector = subtract(knee, legHip);
      const thighLength = Math.hypot(thighVector[0], thighVector[1], thighVector[2]);
      const thighRotation = quaternionFromY(thighVector);
      const thighMiddle = midpoint(legHip, knee);

      segment(legHip, knee, 0.122, BODY);
      ellipsoid(
        [thighMiddle[0], thighMiddle[1], thighMiddle[2] + 0.086],
        [0.086, Math.max(0.16, thighLength * 0.35), 0.052],
        ACTIVE,
        thighRotation,
      );
      ellipsoid(knee, [0.095, 0.095, 0.095], JOINT);
      segment(knee, ankle, 0.083, BODY_SHADE);
      ellipsoid(ankle, [0.072, 0.075, 0.072], JOINT);
      ellipsoid([sign * 0.18, 0.075, 0.18], [0.105, 0.055, 0.19], SHOE);

      // Lateral glute highlights remain visible in this three-quarter camera view.
      ellipsoid(
        [sign * 0.205, hipY + 0.025, hipZ + 0.025],
        [0.078, 0.105, 0.105],
        ACTIVE,
      );
    }

    // Small shoulder and elbow landmarks make the articulated form readable.
    ellipsoid([-0.25, shoulder[1] - 0.07, shoulder[2]], [0.105, 0.11, 0.11], JOINT);
    ellipsoid([0.25, shoulder[1] - 0.07, shoulder[2]], [0.105, 0.11, 0.11], JOINT);
  };

  return {
    draw,
    dispose() {
      gl.deleteBuffer(sphere.position);
      gl.deleteBuffer(sphere.normal);
      gl.deleteBuffer(sphere.index);
      gl.deleteBuffer(cylinder.position);
      gl.deleteBuffer(cylinder.normal);
      gl.deleteBuffer(cylinder.index);
      gl.deleteProgram(program);
    },
  };
}

export function Squat3DViewer() {
  const [playing, setPlaying] = useState(true);
  const [rendererError, setRendererError] = useState(false);
  const playingRef = useRef(true);
  const resetRef = useRef(false);
  const mountedRef = useRef(true);
  const animationRef = useRef<number | null>(null);
  const disposeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
      disposeRef.current?.();
      disposeRef.current = null;
    };
  }, []);

  const onContextCreate = useCallback((context: ExpoWebGLRenderingContext | WebGLRenderingContext) => {
    const gl = context as ExpoWebGLRenderingContext;
    try {
      const renderer = createSceneRenderer(gl);
      disposeRef.current = renderer.dispose;
      let elapsed = 0;
      let previousFrame = 0;

      const frame = (timestamp: number) => {
        if (!mountedRef.current) return;
        if (resetRef.current) {
          elapsed = 0;
          resetRef.current = false;
        }
        if (previousFrame > 0 && playingRef.current) {
          elapsed += Math.min((timestamp - previousFrame) / 1000, 0.05);
        }
        previousFrame = timestamp;
        renderer.draw(squatPoseAt(elapsed));
        gl.endFrameEXP();
        animationRef.current = requestAnimationFrame(frame);
      };

      animationRef.current = requestAnimationFrame(frame);
    } catch {
      setRendererError(true);
    }
  }, []);

  return (
    <View style={styles.card}>
      <View style={styles.viewerHeader}>
        <View style={styles.liveDot} />
        <Text style={styles.viewerEyebrow}>MODELO ARTICULADO • 3D</Text>
        <View style={styles.viewerSpacer} />
        <Text style={styles.viewerStatus}>{rendererError ? "INDISPONÍVEL" : "MOVIMENTO CÍCLICO"}</Text>
      </View>
      <View style={styles.canvasFrame}>
        <GLView style={styles.canvas} onContextCreate={onContextCreate} />
        {rendererError ? (
          <View style={styles.errorOverlay}>
            <Text style={styles.errorTitle}>Não foi possível iniciar a cena 3D.</Text>
            <Text style={styles.errorText}>Verifique a compatibilidade gráfica do dispositivo e tente abrir novamente.</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.controlRow}>
        <View style={styles.movementLabel}>
          <Text style={styles.movementTitle}>Agachamento livre</Text>
          <Text style={styles.movementSubtitle}>Desça com controle e retorne à posição inicial.</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playing ? "Pausar demonstração" : "Reproduzir demonstração"}
          onPress={() => setPlaying((current) => !current)}
          style={styles.controlButton}
        >
          <Text style={styles.controlButtonText}>{playing ? "PAUSAR" : "REPRODUZIR"}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reiniciar demonstração"
          onPress={() => {
            resetRef.current = true;
            setPlaying(true);
          }}
          style={styles.resetButton}
        >
          <Text style={styles.resetButtonText}>↻</Text>
        </Pressable>
      </View>
      <Text style={styles.viewerFootnote}>Demonstração visual ilustrativa. Ajuste a execução à sua mobilidade e orientação profissional.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  viewerHeader: {
    minHeight: 42,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ACTIVE },
  viewerEyebrow: { color: colors.textSubtle, fontSize: 8, fontWeight: "900", letterSpacing: 1.1 },
  viewerSpacer: { flex: 1 },
  viewerStatus: { color: colors.primary, fontSize: 7, fontWeight: "900", letterSpacing: 0.7 },
  canvasFrame: { height: 300, backgroundColor: colors.background },
  canvas: { width: "100%", height: "100%" },
  errorOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    backgroundColor: "rgba(7,16,11,0.94)",
  },
  errorTitle: { color: colors.text, fontSize: 13, fontWeight: "900", textAlign: "center" },
  errorText: { color: colors.textMuted, fontSize: 10, lineHeight: 15, textAlign: "center", marginTop: 7 },
  controlRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 13, paddingVertical: 12 },
  movementLabel: { flex: 1 },
  movementTitle: { color: colors.text, fontSize: 11, fontWeight: "900" },
  movementSubtitle: { color: colors.textSubtle, fontSize: 8, lineHeight: 12, marginTop: 3 },
  controlButton: { backgroundColor: colors.primaryMuted, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 9 },
  controlButtonText: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 0.6 },
  resetButton: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceRaised },
  resetButtonText: { color: colors.text, fontSize: 20, fontWeight: "700", marginTop: -2 },
  viewerFootnote: { color: colors.textSubtle, fontSize: 8, lineHeight: 12, paddingHorizontal: 14, paddingBottom: 12 },
});

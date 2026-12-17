import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useEdenStore } from "../store";
import {
  GRAVITY,
  JUMP_VELOCITY,
  getGroundHeight,
  resolveHorizontalCollision,
} from "./worldPhysics";

const EYE_HEIGHT = 1.72;
const PLAYER_RADIUS = 0.48;
const WALK_SPEED = 6.8;
const SPRINT_SPEED = 12.8;

/**
 * Physically-Grounded Human First-Person Observer Mode:
 * - True gravity (g = -24 m/s²), Spacebar jump, landing dip, and surface elevation (walk onto Pier, Plaza dais, Beach, Farm beds)
 * - Smooth circle-vs-AABB wall sliding collision against skyscrapers, red barn, pickup truck, custom built 3D houses, and deep ocean
 * - WASD / Arrows to walk, Shift to sprint, Space to jump, mouse drag (or dblclick pointer lock) to look around, V / ESC to exit
 */
export function FirstPersonController() {
  const { camera, gl } = useThree();
  const gamePhase = useEdenStore((s) => s.gamePhase);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const setPointerLocked = useEdenStore((s) => s.setPointerLocked);
  const setPlayerPose = useEdenStore((s) => s.setPlayerPose);
  const setToast = useEdenStore((s) => s.setToast);

  const keys = useRef<Record<string, boolean>>({});
  const poseSyncTimer = useRef(0);
  const bobPhase = useRef(0);
  const verticalVel = useRef(0);
  const grounded = useRef(true);
  const footY = useRef(0);
  const landingDip = useRef(0);
  const dragLook = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  const forward = useRef(new THREE.Vector3());
  const right = useRef(new THREE.Vector3());
  const moveDir = useRef(new THREE.Vector3());
  const velocity = useRef(new THREE.Vector3());
  const targetLook = useRef({ yaw: 0, pitch: 0 });

  useEffect(() => {
    if (gamePhase !== "playing" || cameraMode !== "first_person") {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
      setPointerLocked(false);
      return;
    }

    const state = useEdenStore.getState();
    const pose = state.playerPose;
    const safe = resolveHorizontalCollision(
      pose.x,
      pose.z,
      PLAYER_RADIUS,
      state.snapshot?.builtStructures,
      state.snapshot?.mapSectors
    );
    const ground = getGroundHeight(safe.x, safe.z, state.snapshot?.farmPlots, state.snapshot?.mapSectors);
    footY.current = ground;
    verticalVel.current = 0;
    grounded.current = true;
    landingDip.current = 0;

    camera.position.set(safe.x, ground + EYE_HEIGHT, safe.z);
    camera.rotation.order = "YXZ";
    camera.rotation.set(0, pose.yaw, 0);
    targetLook.current = { yaw: pose.yaw, pitch: 0 };
    velocity.current.set(0, 0, 0);
  }, [gamePhase, cameraMode, camera, setPointerLocked]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (useEdenStore.getState().gamePhase !== "playing") return;

      keys.current[e.code] = true;

      if (e.code === "Space" && useEdenStore.getState().cameraMode === "first_person") {
        e.preventDefault();
        if (grounded.current) {
          verticalVel.current = JUMP_VELOCITY;
          grounded.current = false;
        }
        return;
      }

      if (e.code === "KeyV") {
        const cur = useEdenStore.getState().cameraMode;
        const next = cur === "first_person" ? "orbit" : "first_person";
        useEdenStore.getState().setCameraMode(next);
        setToast(
          next === "first_person"
            ? "👁️ 第一视角物理漫步 · WASD 行走 · Space 跳跃 · Shift 奔跑 · 按 V / ESC 退出"
            : "🎥 已返回全景管理视角",
          "info"
        );
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.current[e.code] = false;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [setToast]);

  useEffect(() => {
    if (gamePhase !== "playing" || cameraMode !== "first_person") return;
    const dom = gl.domElement;

    const onPointerLockChange = () => {
      setPointerLocked(document.pointerLockElement === dom);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.target !== dom) return;
      if (e.button === 0 || e.button === 2) {
        dragLook.current = { active: true, lastX: e.clientX, lastY: e.clientY };
      }
    };

    const onDblClick = (e: MouseEvent) => {
      if (e.target !== dom) return;
      try {
        const res = dom.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === "function") res.catch(() => {});
      } catch {
        // Ignore PointerLock restrictions
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement === dom) {
        targetLook.current.yaw -= e.movementX * 0.0022;
        targetLook.current.pitch = Math.max(
          -Math.PI / 2.2,
          Math.min(Math.PI / 2.2, targetLook.current.pitch - e.movementY * 0.0022)
        );
        return;
      }
      if (!dragLook.current.active) return;
      const dx = e.clientX - dragLook.current.lastX;
      const dy = e.clientY - dragLook.current.lastY;
      dragLook.current.lastX = e.clientX;
      dragLook.current.lastY = e.clientY;
      targetLook.current.yaw -= dx * 0.0045;
      targetLook.current.pitch = Math.max(
        -Math.PI / 2.3,
        Math.min(Math.PI / 2.3, targetLook.current.pitch - dy * 0.0045)
      );
    };

    const onMouseUp = () => {
      dragLook.current.active = false;
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    document.addEventListener("pointerlockchange", onPointerLockChange);
    dom.addEventListener("mousedown", onMouseDown);
    dom.addEventListener("dblclick", onDblClick);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    dom.addEventListener("contextmenu", onContextMenu);
    return () => {
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      dom.removeEventListener("mousedown", onMouseDown);
      dom.removeEventListener("dblclick", onDblClick);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      dom.removeEventListener("contextmenu", onContextMenu);
    };
  }, [gamePhase, cameraMode, camera, gl, setPointerLocked]);

  useFrame((_, delta) => {
    if (gamePhase !== "playing" || cameraMode !== "first_person") return;

    const dt = Math.min(0.05, delta);
    const state = useEdenStore.getState();
    const k = keys.current;
    const fInput = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    const rInput = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    const sprinting = k.ShiftLeft || k.ShiftRight;
    const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;

    camera.rotation.order = "YXZ";
    camera.rotation.y = THREE.MathUtils.damp(camera.rotation.y, targetLook.current.yaw, 18, dt);
    camera.rotation.x = THREE.MathUtils.damp(camera.rotation.x, targetLook.current.pitch, 18, dt);

    camera.getWorldDirection(forward.current);
    forward.current.y = 0;
    forward.current.normalize();
    right.current.crossVectors(forward.current, camera.up).normalize();

    moveDir.current.set(0, 0, 0);
    if (fInput !== 0) moveDir.current.addScaledVector(forward.current, fInput);
    if (rInput !== 0) moveDir.current.addScaledVector(right.current, rInput);
    if (moveDir.current.lengthSq() > 0) moveDir.current.normalize();

    // Ground vs Air friction damping (real momentum feel)
    const damping = grounded.current ? 11 : 3.2;
    velocity.current.x = THREE.MathUtils.damp(velocity.current.x, moveDir.current.x * speed, damping, dt);
    velocity.current.z = THREE.MathUtils.damp(velocity.current.z, moveDir.current.z * speed, damping, dt);

    // Horizontal motion + solid circle-vs-AABB wall sliding collision
    const nextRawX = camera.position.x + velocity.current.x * dt;
    const nextRawZ = camera.position.z + velocity.current.z * dt;
    const resolved = resolveHorizontalCollision(
      nextRawX,
      nextRawZ,
      PLAYER_RADIUS,
      state.snapshot?.builtStructures,
      state.snapshot?.mapSectors
    );
    camera.position.x = resolved.x;
    camera.position.z = resolved.z;

    // Vertical gravity + surface elevation + landing impulse
    const groundY = getGroundHeight(resolved.x, resolved.z, state.snapshot?.farmPlots, state.snapshot?.mapSectors);
    if (!grounded.current || footY.current > groundY + 0.04) {
      verticalVel.current += GRAVITY * dt;
      footY.current += verticalVel.current * dt;
      if (footY.current <= groundY) {
        const impact = Math.min(0.22, Math.abs(verticalVel.current) * 0.022);
        landingDip.current = -impact;
        footY.current = groundY;
        verticalVel.current = 0;
        grounded.current = true;
      }
    } else {
      footY.current = THREE.MathUtils.damp(footY.current, groundY, 16, dt);
      grounded.current = true;
    }

    landingDip.current = THREE.MathUtils.damp(landingDip.current, 0, 12, dt);

    const horizSpeed = Math.hypot(velocity.current.x, velocity.current.z);
    const moving = grounded.current && horizSpeed > 0.25;
    if (moving) {
      bobPhase.current += dt * (sprinting ? 11.2 : 7.8);
    }

    const headBob = moving ? Math.sin(bobPhase.current) * (sprinting ? 0.055 : 0.032) : 0;
    const targetEyeY = footY.current + EYE_HEIGHT + headBob + landingDip.current;
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetEyeY, Math.min(1, dt * 18));

    poseSyncTimer.current += dt;
    if (poseSyncTimer.current >= 0.1) {
      poseSyncTimer.current = 0;
      const yaw = Math.atan2(-forward.current.x, -forward.current.z);
      setPlayerPose({
        x: Number(camera.position.x.toFixed(2)),
        y: Number(camera.position.y.toFixed(2)),
        z: Number(camera.position.z.toFixed(2)),
        yaw,
      });
    }
  });

  return null;
}

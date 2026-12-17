import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useEdenStore } from "../store";

const EYE_HEIGHT = 1.72;
const WALK_SPEED = 7.2;
const SPRINT_SPEED = 13.5;

/**
 * Pure Immersive Human First-Person Observer Mode:
 * - Zero interaction clutter — walk freely across City & Countryside as a quiet spectator
 * - WASD / Arrows to stroll, Shift to move faster, mouse drag (or dblclick pointer lock) to look around
 * - Press V anytime to exit back to the management overview
 */
export function FirstPersonController() {
  const { camera, gl } = useThree();
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const setPointerLocked = useEdenStore((s) => s.setPointerLocked);
  const setPlayerPose = useEdenStore((s) => s.setPlayerPose);
  const setToast = useEdenStore((s) => s.setToast);

  const keys = useRef<Record<string, boolean>>({});
  const poseSyncTimer = useRef(0);
  const bobPhase = useRef(0);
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
    if (cameraMode !== "first_person") {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
      setPointerLocked(false);
      return;
    }

    const pose = useEdenStore.getState().playerPose;
    camera.position.set(pose.x, EYE_HEIGHT, pose.z);
    camera.rotation.order = "YXZ";
    camera.rotation.set(0, pose.yaw, 0);
    targetLook.current = { yaw: pose.yaw, pitch: 0 };
    velocity.current.set(0, 0, 0);
  }, [cameraMode, camera, setPointerLocked]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      keys.current[e.code] = true;

      if (e.code === "KeyV") {
        const cur = useEdenStore.getState().cameraMode;
        const next = cur === "first_person" ? "orbit" : "first_person";
        useEdenStore.getState().setCameraMode(next);
        setToast(next === "first_person" ? "👁️ 已进入纯净第一视角观察模式（WASD 漫步 · 拖拽环顾 · 按 V 退出）" : "🎥 已返回全景管理视角");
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
    if (cameraMode !== "first_person") return;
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
        targetLook.current.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, targetLook.current.pitch - e.movementY * 0.0022));
        return;
      }
      if (!dragLook.current.active) return;
      const dx = e.clientX - dragLook.current.lastX;
      const dy = e.clientY - dragLook.current.lastY;
      dragLook.current.lastX = e.clientX;
      dragLook.current.lastY = e.clientY;
      targetLook.current.yaw -= dx * 0.0045;
      targetLook.current.pitch = Math.max(-Math.PI / 2.3, Math.min(Math.PI / 2.3, targetLook.current.pitch - dy * 0.0045));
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
  }, [cameraMode, camera, gl, setPointerLocked]);

  useFrame((_, delta) => {
    if (cameraMode !== "first_person") return;

    const dt = Math.min(0.05, delta);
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

    velocity.current.x = THREE.MathUtils.damp(velocity.current.x, moveDir.current.x * speed, 10, dt);
    velocity.current.z = THREE.MathUtils.damp(velocity.current.z, moveDir.current.z * speed, 10, dt);
    const moving = velocity.current.lengthSq() > 0.04;
    camera.position.x = Math.max(-44, Math.min(44, camera.position.x + velocity.current.x * dt));
    camera.position.z = Math.max(-37, Math.min(44, camera.position.z + velocity.current.z * dt));
    if (moving) {
      bobPhase.current += dt * (sprinting ? 11 : 8);
    }

    const targetY = EYE_HEIGHT + (moving ? Math.sin(bobPhase.current) * (sprinting ? 0.055 : 0.035) : 0);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, Math.min(1, dt * 10));

    poseSyncTimer.current += dt;
    if (poseSyncTimer.current >= 0.12) {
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

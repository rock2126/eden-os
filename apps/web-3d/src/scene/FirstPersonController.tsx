import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useEdenStore } from "../store";

const EYE_HEIGHT = 1.72;
const WALK_SPEED = 6.5;
const SPRINT_SPEED = 12.0;
const JUMP_VELOCITY = 6.4;
const GRAVITY = 17.5;

/**
 * GTA-style Human First-Person Controller:
 * - WASD / Arrows to walk, Shift to sprint, Space to jump, subtle head-bob
 * - PointerLock mouse look on canvas click + right-click drag fallback when unlocked
 * - Proximity detector highlights nearest AI citizen (< 5m); press E to interact immediately
 */
export function FirstPersonController() {
  const { camera, gl } = useThree();
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const snapshot = useEdenStore((s) => s.snapshot);
  const setPointerLocked = useEdenStore((s) => s.setPointerLocked);
  const setPlayerPose = useEdenStore((s) => s.setPlayerPose);
  const setNearbyAgentId = useEdenStore((s) => s.setNearbyAgentId);
  const selectAgent = useEdenStore((s) => s.selectAgent);
  const setToast = useEdenStore((s) => s.setToast);

  const keys = useRef<Record<string, boolean>>({});
  const velocityY = useRef(0);
  const isGrounded = useRef(true);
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

  // Place player at eye level on Vice City Ocean Boulevard when entering first-person mode
  useEffect(() => {
    if (cameraMode !== "first_person") {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
      setPointerLocked(false);
      setNearbyAgentId(null);
      return;
    }

    const pose = useEdenStore.getState().playerPose;
    camera.position.set(pose.x, EYE_HEIGHT, pose.z);
    camera.rotation.order = "YXZ";
    camera.rotation.set(0, pose.yaw, 0);
    velocityY.current = 0;
    isGrounded.current = true;
  }, [cameraMode, camera, setPointerLocked, setNearbyAgentId]);

  // Keyboard bindings (WASD / Shift / Space / E interact)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      keys.current[e.code] = true;

      if (e.code === "KeyV") {
        const cur = useEdenStore.getState().cameraMode;
        const next = cur === "first_person" ? "orbit" : "first_person";
        useEdenStore.getState().setCameraMode(next);
        setToast(next === "first_person" ? "🎮 已切换人类第一人称视角（点击画面锁鼠标，WASD 漫游）" : "🎥 已切换上帝全景视角");
        return;
      }

      if (useEdenStore.getState().cameraMode !== "first_person") return;

      if (e.code === "Space" && isGrounded.current) {
        velocityY.current = JUMP_VELOCITY;
        isGrounded.current = false;
      }

      if (e.code === "KeyE") {
        const nearId = useEdenStore.getState().nearbyAgentId;
        if (nearId) {
          if (document.pointerLockElement) document.exitPointerLock();
          selectAgent(nearId, false);
          const nearAgent = useEdenStore.getState().snapshot?.agents.find((a) => a.id === nearId);
          setToast(`🤝 正在与 ${nearAgent?.name ?? nearId} 面对面互动（右侧可传音/打赏/雇佣）`);
        }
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
  }, [selectAgent, setToast]);

  // Clean native PointerLock + mouse look + drag-to-look fallback (never fires on HUD button clicks)
  useEffect(() => {
    if (cameraMode !== "first_person") return;
    const dom = gl.domElement;

    const onPointerLockChange = () => {
      setPointerLocked(document.pointerLockElement === dom);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.target !== dom) return;
      if (e.button === 0 && document.pointerLockElement !== dom) {
        dragLook.current = { active: true, lastX: e.clientX, lastY: e.clientY };
      } else if (e.button === 2) {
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
        camera.rotation.order = "YXZ";
        camera.rotation.y -= e.movementX * 0.0022;
        camera.rotation.x = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, camera.rotation.x - e.movementY * 0.0022));
        return;
      }
      if (!dragLook.current.active) return;
      const dx = e.clientX - dragLook.current.lastX;
      const dy = e.clientY - dragLook.current.lastY;
      dragLook.current.lastX = e.clientX;
      dragLook.current.lastY = e.clientY;
      camera.rotation.order = "YXZ";
      camera.rotation.y -= dx * 0.0045;
      camera.rotation.x = Math.max(-Math.PI / 2.3, Math.min(Math.PI / 2.3, camera.rotation.x - dy * 0.0045));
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
    const speed = k.ShiftLeft || k.ShiftRight ? SPRINT_SPEED : WALK_SPEED;

    camera.getWorldDirection(forward.current);
    forward.current.y = 0;
    forward.current.normalize();
    right.current.crossVectors(forward.current, camera.up).normalize();

    moveDir.current.set(0, 0, 0);
    if (fInput !== 0) moveDir.current.addScaledVector(forward.current, fInput);
    if (rInput !== 0) moveDir.current.addScaledVector(right.current, rInput);

    const moving = moveDir.current.lengthSq() > 0;
    if (moving) {
      moveDir.current.normalize();
      camera.position.x = Math.max(-42, Math.min(42, camera.position.x + moveDir.current.x * speed * dt));
      camera.position.z = Math.max(-36, Math.min(46, camera.position.z + moveDir.current.z * speed * dt));
      bobPhase.current += dt * (speed > WALK_SPEED ? 13 : 9);
    }

    // Jump & gravity + subtle walking head-bob
    if (!isGrounded.current) {
      velocityY.current -= GRAVITY * dt;
      camera.position.y += velocityY.current * dt;
      if (camera.position.y <= EYE_HEIGHT) {
        camera.position.y = EYE_HEIGHT;
        velocityY.current = 0;
        isGrounded.current = true;
      }
    } else {
      const targetY = EYE_HEIGHT + (moving ? Math.sin(bobPhase.current) * 0.055 : 0);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, Math.min(1, dt * 12));
    }

    // Sync pose to Minimap & detect nearest AI citizen at 10Hz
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

      let nearestId: string | null = null;
      let minDist = 5.5;
      for (const a of snapshot?.agents ?? []) {
        const dist = Math.hypot(a.position.x - camera.position.x, a.position.z - camera.position.z);
        if (dist < minDist) {
          minDist = dist;
          nearestId = a.id;
        }
      }
      if (useEdenStore.getState().nearbyAgentId !== nearestId) {
        setNearbyAgentId(nearestId);
      }
    }
  });

  return null;
}

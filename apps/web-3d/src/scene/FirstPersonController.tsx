import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { residentLook, type WorldSnapshot } from "@eden/shared";
import { apiRequest, useEdenStore } from "../store";
import { livePedestrians } from "./pedestrians";
import { strideAt } from "./residentMotion";
import {
  GRAVITY,
  JUMP_VELOCITY,
  getGroundHeight,
  resolveHorizontalCollision,
} from "./worldPhysics";
import { mobileTouchInput, resetMobileTouchInput } from "./mobileInput";

const EYE_HEIGHT = 1.72;
const PLAYER_RADIUS = 0.48;
const OBSERVER_SPEED = 8.4;
const OBSERVER_SPRINT = 19.5;

/**
 * Physically-Grounded Human First-Person Observer Mode:
 * - True gravity (g = -9.81 m/s²), Spacebar jump, landing dip, and surface elevation (walk onto Pier, Plaza dais, Beach, Farm beds)
 * - Smooth circle-vs-AABB wall sliding collision against skyscrapers, red barn, pickup truck, custom built 3D houses, and deep ocean
 * - WASD / Arrows to walk, Shift to sprint, Space to jump, mouse drag (or dblclick pointer lock) to look around, V / ESC to exit
 */
export function FirstPersonController() {
  const { camera, gl } = useThree();
  const gamePhase = useEdenStore((s) => s.gamePhase);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const avatarId = useEdenStore(s => s.myAvatarId && s.snapshot?.agents
    .some(a => a.id === s.myAvatarId && a.traits.isHumanAvatar) ? s.myAvatarId : null);
  const setPointerLocked = useEdenStore((s) => s.setPointerLocked);
  const setPlayerPose = useEdenStore((s) => s.setPlayerPose);
  const setToast = useEdenStore((s) => s.setToast);

  const keys = useRef<Record<string, boolean>>({});
  const poseSyncTimer = useRef(0);
  const avatarServerSyncTimer = useRef(0);
  const savePosition = useRef<((final: boolean) => void) | null>(null);
  const pending = useRef(Promise.resolve());
  const pace = useRef(OBSERVER_SPEED);
  const eyeHeight = useRef(EYE_HEIGHT);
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
  const touchLook = useRef<{ id: number | null; lastX: number; lastY: number }>({
    id: null,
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
      resetMobileTouchInput();
      setPointerLocked(false);
      return;
    }

    const state = useEdenStore.getState();
    const myAvatar = avatarId ? state.snapshot?.agents.find(a => a.id === avatarId) : undefined;
    const body = myAvatar && livePedestrians.get(myAvatar.id);
    const look = myAvatar && residentLook(myAvatar);
    pace.current = look?.pace ?? OBSERVER_SPEED;
    eyeHeight.current = body?.eyeY ?? (look ? 1.6 * look.height : EYE_HEIGHT);
    const origin = body ?? myAvatar?.position ?? state.playerPose;
    const safe = resolveHorizontalCollision(
      origin.x,
      origin.z,
      PLAYER_RADIUS,
      state.snapshot?.builtStructures,
      state.snapshot?.mapSectors
    );
    avatarServerSyncTimer.current = 0;
    bobPhase.current = 0;
    const ground = getGroundHeight(safe.x, safe.z, state.snapshot?.farmPlots, state.snapshot?.mapSectors);
    footY.current = ground;
    verticalVel.current = 0;
    grounded.current = true;
    landingDip.current = 0;

    camera.position.set(safe.x, ground + eyeHeight.current, safe.z);
    camera.rotation.order = "YXZ";
    camera.rotation.set(0, state.playerPose.yaw, 0);
    targetLook.current = { yaw: state.playerPose.yaw, pitch: 0 };
    velocity.current.set(0, 0, 0);
    if (!myAvatar || !body) return;
    body.x = safe.x;
    body.z = safe.z;
    // Save the last short step when leaving first person. Read it from the
    // avatar, since the orbit controller may already have moved the camera.
    let last = { x: safe.x, z: safe.z };
    savePosition.current = (final) => {
      const position = { x: Number(body.x.toFixed(2)), z: Number(body.z.toFixed(2)) };
      if (Math.hypot(position.x - last.x, position.z - last.z) < (final ? .08 : .55)) return;
      const prior = last;
      last = position;
      pending.current = pending.current.then(async () => {
        if (useEdenStore.getState().myAvatarId !== myAvatar.id) return;
        const result = await apiRequest<{ snapshot: WorldSnapshot }>("/api/human-avatar/move", {
          method: "POST",
          body: JSON.stringify({ avatarId: myAvatar.id, ...position, actionLabel: "第一视角街头漫步中" }),
        });
        useEdenStore.getState().setSnapshot(result.snapshot);
      }).catch(() => {
        if (last === position) last = prior;
        if (final) setToast("分身位置同步失败，请检查网络", "error");
      });
    };
    return () => {
      savePosition.current?.(true);
      savePosition.current = null;
      body.speed = 0;
    };
  }, [gamePhase, cameraMode, camera, avatarId, setPointerLocked, setToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const state=useEdenStore.getState();
      if (state.gamePhase!=="playing" || state.commandPaletteOpen || state.activeModal || e.ctrlKey||e.altKey||e.metaKey) return;

      keys.current[e.code] = true;

      if (e.code === "Space" && useEdenStore.getState().cameraMode === "first_person") {
        e.preventDefault();
        if (grounded.current) {
          verticalVel.current = JUMP_VELOCITY;
          grounded.current = false;
        }
        return;
      }

      if (!e.repeat && e.code === "KeyV") {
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

    const clearKeys=()=>{keys.current={};};
    window.addEventListener("blur",clearKeys);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("blur",clearKeys);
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

    // Multi-touch look on the 3D canvas (allows simultaneous left-thumb virtual joystick + right-thumb camera swipe)
    const onTouchStart = (e: TouchEvent) => {
      if (e.target !== dom || touchLook.current.id !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      touchLook.current = { id: t.identifier, lastX: t.clientX, lastY: t.clientY };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchLook.current.id === null) return;
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        if (t.identifier === touchLook.current.id) {
          const dx = t.clientX - touchLook.current.lastX;
          const dy = t.clientY - touchLook.current.lastY;
          touchLook.current.lastX = t.clientX;
          touchLook.current.lastY = t.clientY;
          targetLook.current.yaw -= dx * 0.0055;
          targetLook.current.pitch = Math.max(
            -Math.PI / 2.3,
            Math.min(Math.PI / 2.3, targetLook.current.pitch - dy * 0.005)
          );
          break;
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (touchLook.current.id === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === touchLook.current.id) {
          touchLook.current.id = null;
          break;
        }
      }
    };

    document.addEventListener("pointerlockchange", onPointerLockChange);
    dom.addEventListener("mousedown", onMouseDown);
    dom.addEventListener("dblclick", onDblClick);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    dom.addEventListener("contextmenu", onContextMenu);
    dom.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      dom.removeEventListener("mousedown", onMouseDown);
      dom.removeEventListener("dblclick", onDblClick);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      dom.removeEventListener("contextmenu", onContextMenu);
      dom.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [gamePhase, cameraMode, camera, gl, setPointerLocked]);

  useFrame((_, delta) => {
    if (gamePhase !== "playing" || cameraMode !== "first_person") return;

    const dt = Math.min(0.05, delta);
    const state = useEdenStore.getState();
    const k = keys.current;
    const keyForward = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    const keyRight = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    const fInput = Math.max(-1, Math.min(1, keyForward + mobileTouchInput.moveY));
    const rInput = Math.max(-1, Math.min(1, keyRight + mobileTouchInput.moveX));
    const sprinting = Boolean(k.ShiftLeft || k.ShiftRight || mobileTouchInput.sprint);
    const speed = sprinting ? (avatarId ? pace.current * 3.2 : OBSERVER_SPRINT) : pace.current;

    if (mobileTouchInput.jumpQueued) {
      mobileTouchInput.jumpQueued = false;
      if (grounded.current) {
        verticalVel.current = JUMP_VELOCITY;
        grounded.current = false;
      }
    }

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
      state.snapshot?.mapSectors,
      camera.position,footY.current
    );
    const travelled = Math.hypot(resolved.x - camera.position.x, resolved.z - camera.position.z);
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

    const horizSpeed = travelled / Math.max(dt, .001);
    const moving = grounded.current && horizSpeed > 0.25;
    if (moving) {
      // Two contacts per gait cycle. Pushing against a wall produces no bob.
      bobPhase.current += avatarId
        ? travelled * 4 * Math.PI / strideAt(0, horizSpeed, eyeHeight.current * .53).distance
        : dt * (sprinting ? 11.2 : 7.8);
    }

    const headBob = moving ? Math.sin(bobPhase.current) * (sprinting ? 0.055 : 0.032) : 0;
    const targetEyeY = footY.current + eyeHeight.current + headBob + landingDip.current;
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetEyeY, Math.min(1, dt * 18));

    poseSyncTimer.current += dt;
    if (poseSyncTimer.current >= 0.1) {
      poseSyncTimer.current = 0;
      const yaw = Math.atan2(-forward.current.x, -forward.current.z);
      setPlayerPose({
        x: Number(camera.position.x.toFixed(2)),
        y: Number(camera.position.y.toFixed(2)),
        footY: footY.current,
        z: Number(camera.position.z.toFixed(2)),
        yaw,
      });
    }

    const body = avatarId && livePedestrians.get(avatarId);
    if (body) {
      body.x = resolved.x;
      body.z = resolved.z;
      body.y = footY.current;
      body.yaw = Math.atan2(forward.current.x, forward.current.z);
      body.speed = horizSpeed;
      avatarServerSyncTimer.current += dt;
      if (avatarServerSyncTimer.current >= 2.2) {
        avatarServerSyncTimer.current = 0;
        savePosition.current?.(false);
      }
    }
  });

  return null;
}

/**
 * Shared zero-overhead mutable input state for mobile touch dual-stick controls
 * (left virtual joystick + right jump/sprint action buttons) consumed by FirstPersonController at 60fps.
 */
export const mobileTouchInput = {
  /** Horizontal strafe axis: -1 (left) to +1 (right) */
  moveX: 0,
  /** Forward/backward axis: -1 (backward) to +1 (forward) */
  moveY: 0,
  /** Whether sprint is active (either toggled or joystick pushed to outer rim) */
  sprint: false,
  /** One-shot jump impulse consumed on next physics tick */
  jumpQueued: false,
};

export function resetMobileTouchInput() {
  mobileTouchInput.moveX = 0;
  mobileTouchInput.moveY = 0;
  mobileTouchInput.sprint = false;
  mobileTouchInput.jumpQueued = false;
}

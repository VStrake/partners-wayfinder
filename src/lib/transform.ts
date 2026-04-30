const DEG = Math.PI / 180;

export interface Vec2 { x: number; y: number; }

/**
 * Map rotation in heading-up mode.
 *
 * `facingDeg` is the direction (CW from image-up) the user is facing when
 * standing at the anchor and looking at the QR code. Default 0 means the
 * QR is on the wall in the image-up direction from the anchor.
 *
 * northRotationDeg is intentionally NOT used here: in heading-up mode the
 * plan is rotated relative to the user's body, not relative to true north.
 */
export function mapRotationDeg(
  currentHeading: number,
  anchorHeading: number,
  facingDeg = 0
): number {
  return -(facingDeg + (currentHeading - anchorHeading));
}

/** Rotation that makes real-world-north appear at the top of the screen. */
export function northUpRotationDeg(northRotationDeg: number): number {
  return northRotationDeg;
}

export function imageWrapTransform(scale: number, anchorX: number, anchorY: number): string {
  return `scale(${scale}) translate(${-anchorX}px, ${-anchorY}px)`;
}

export function stepDeltaImage(
  currentHeading: number,
  anchorHeading: number,
  strideImagePx: number,
  facingDeg = 0
): Vec2 {
  const rel = ((facingDeg + (currentHeading - anchorHeading)) + 360) % 360;
  const r = rel * DEG;
  return { x: Math.sin(r) * strideImagePx, y: -Math.cos(r) * strideImagePx };
}

export function arrowAngleToTarget(
  posX: number, posY: number,
  targetX: number, targetY: number,
  currentHeading: number, anchorHeading: number,
  facingDeg = 0
): number {
  const dx = targetX - posX;
  const dy = targetY - posY;
  const imgAngle = Math.atan2(dx, -dy) * 180 / Math.PI;
  const rot = mapRotationDeg(currentHeading, anchorHeading, facingDeg);
  return ((imgAngle + rot) % 360 + 360) % 360;
}

export function imageFrameAngleToTarget(
  posX: number, posY: number,
  targetX: number, targetY: number,
  northRotationDeg: number
): number {
  const dx = targetX - posX;
  const dy = targetY - posY;
  const imgAngle = Math.atan2(dx, -dy) * 180 / Math.PI;
  const rotInNorthUp = northUpRotationDeg(northRotationDeg);
  return ((imgAngle + rotInNorthUp) % 360 + 360) % 360;
}

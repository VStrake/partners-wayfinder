const DEG = Math.PI / 180;

export interface Vec2 { x: number; y: number; }

export function mapRotationDeg(currentHeading: number, anchorHeading: number, northRotationDeg: number): number {
  return -(currentHeading - anchorHeading - northRotationDeg);
}

export function imageWrapTransform(scale: number, anchorX: number, anchorY: number): string {
  return `scale(${scale}) translate(${-anchorX}px, ${-anchorY}px)`;
}

export function stepDeltaImage(
  currentHeading: number,
  anchorHeading: number,
  strideImagePx: number
): Vec2 {
  const rel = ((currentHeading - anchorHeading) + 360) % 360;
  const r = rel * DEG;
  return { x: Math.sin(r) * strideImagePx, y: -Math.cos(r) * strideImagePx };
}

export function arrowAngleToTarget(
  posX: number, posY: number,
  targetX: number, targetY: number,
  currentHeading: number, anchorHeading: number, northRotationDeg: number
): number {
  const dx = targetX - posX;
  const dy = targetY - posY;
  const imgAngle = Math.atan2(dx, -dy) * 180 / Math.PI;
  const rot = mapRotationDeg(currentHeading, anchorHeading, northRotationDeg);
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
  return ((imgAngle - northRotationDeg) % 360 + 360) % 360;
}

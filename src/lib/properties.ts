export interface Anchor {
  id: string;
  label: string;
  x: number;
  y: number;
  /**
   * Direction (CW from image-up) the user is facing when standing at the
   * marker on the wall and looking at the QR code. Default 0 means the
   * QR is on the wall in the image-up direction from the anchor.
   * Use 90 for east-facing, 180 for south-facing, 270 for west-facing.
   */
  facingDeg?: number;
}

export interface Property {
  slug: string;
  name: string;
  address: string;
  floorPlanImage: string;
  imageWidth: number;
  imageHeight: number;
  northRotationDeg: number;
  /** Image pixels per real-world foot. Used by the step counter. */
  pixelsPerFoot?: number;
  anchors: Anchor[];
}

const modules = import.meta.glob<Property>('/properties/*.json', {
  eager: true,
  import: 'default'
});

export const properties: Record<string, Property> = {};
for (const path in modules) {
  const file = path.split('/').pop();
  if (!file) continue;
  const slug = file.replace(/\.json$/, '');
  properties[slug] = modules[path];
}

export function getProperty(slug: string): Property | undefined {
  return properties[slug];
}

export function listProperties(): Property[] {
  return Object.values(properties).sort((a, b) => a.name.localeCompare(b.name));
}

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

const PREVIEW_KEY = 'wayfinder:preview-property';
const PREVIEW_IMG_KEY = 'wayfinder:preview-image';

export function getProperty(slug: string): Property | undefined {
  if (slug === 'preview') return getPreviewProperty();
  return properties[slug];
}

export function listProperties(): Property[] {
  return Object.values(properties).sort((a, b) => a.name.localeCompare(b.name));
}

export function getPreviewProperty(): Property | undefined {
  try {
    const raw = sessionStorage.getItem(PREVIEW_KEY);
    const img = sessionStorage.getItem(PREVIEW_IMG_KEY);
    if (!raw || !img) return undefined;
    const parsed = JSON.parse(raw) as Property;
    return { ...parsed, slug: 'preview', floorPlanImage: img };
  } catch {
    return undefined;
  }
}

export function savePreviewProperty(p: Property, imageDataUrl: string): void {
  try {
    sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(p));
    sessionStorage.setItem(PREVIEW_IMG_KEY, imageDataUrl);
  } catch (err) {
    throw new Error('Could not save preview (image too large for browser session storage). Try a smaller floor plan.');
  }
}

export function clearPreviewProperty(): void {
  sessionStorage.removeItem(PREVIEW_KEY);
  sessionStorage.removeItem(PREVIEW_IMG_KEY);
}

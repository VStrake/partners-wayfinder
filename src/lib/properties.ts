export interface Anchor {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface Property {
  slug: string;
  name: string;
  address: string;
  floorPlanImage: string;
  imageWidth: number;
  imageHeight: number;
  northRotationDeg: number;
  pixelsPerMeter?: number;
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

import type { FieldGeoJSON } from '../../types/FieldGeoJSON';

export function downloadFieldGeoJSON(field: FieldGeoJSON): void {
  const blob = new Blob([JSON.stringify(field, null, 2)], {
    type: 'application/geo+json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = 'field.geojson';
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

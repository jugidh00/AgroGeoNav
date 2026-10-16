import type { MissionExport } from '../../types/MissionExport';

export function downloadMissionJson(mission: MissionExport): void {
  const blob = new Blob([JSON.stringify(mission, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = `mission_${mission.id}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

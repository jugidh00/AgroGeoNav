import { shallowRef } from 'vue';
import type Graphic from '@arcgis/core/Graphic';

import { createMissionAreaFromSigpacFeature } from '../services/arcgis/createMissionAreaFromSigpacFeature';
import { missionAreaToGeoJSON } from '../services/arcgis/missionAreaToGeoJSON';
import { createFieldGeoJSON } from '../services/missions/createFieldGeoJSON';
import { createMissionExport } from '../services/missions/createMissionExport';
import { downloadFieldGeoJSON } from '../services/missions/downloadFieldGeoJSON';
import { downloadMissionJson } from '../services/missions/downloadMissionJson';
import {
  clearStoredMission,
  createStoredMission,
  loadStoredMissionAreas,
  saveStoredMission,
} from '../services/missions/missionStorage';
import { calculateNdvi, validateMissionArea } from '../services/ndvi/ndviApi';
import type { MissionArea } from '../types/MissionArea';

export function useMission() {
  const selectedMissionAreas = shallowRef<MissionArea[]>(loadStoredMissionAreas());
  let persistenceGeneration = 0;

  function persistMissionAreas(): void {
    const generation = ++persistenceGeneration;
    const missionAreas = selectedMissionAreas.value;

    void createStoredMission(missionAreas)
      .then((mission) => {
        if (generation === persistenceGeneration) {
          saveStoredMission(mission);
        }
      })
      .catch((error: unknown) => {
        console.warn('No se ha podido preparar la misión para guardarla localmente.', error);
      });
  }

  function updateMissionAreaNdvi(
    id: string,
    ndvi: MissionArea['ndvi'],
  ): MissionArea | null {
    const missionArea = selectedMissionAreas.value.find((area) => area.id === id);

    if (!missionArea) {
      return null;
    }

    const updatedMissionArea = {
      ...missionArea,
      ndvi,
    };

    selectedMissionAreas.value = selectedMissionAreas.value.map((area) =>
      area.id === id ? updatedMissionArea : area,
    );
    persistMissionAreas();

    return updatedMissionArea;
  }

  function addMissionArea(missionArea: MissionArea): MissionArea[] {
    if (!isMissionAreaSelected(missionArea.id)) {
      selectedMissionAreas.value = [...selectedMissionAreas.value, missionArea];
      persistMissionAreas();
      void missionAreaToGeoJSON(missionArea)
        .then((geojson) => {
          console.log('MissionArea GeoJSON:', geojson);
          void validateMissionArea(geojson)
            .then((response) => console.log('MissionArea enviada al backend:', response))
            .catch((error: unknown) =>
              console.error('Error al conectar con el servicio NDVI', error),
            );

          console.log('Calculando NDVI para MissionArea...');
          const loadingMissionArea = updateMissionAreaNdvi(missionArea.id, {
            status: 'loading',
          });

          if (!loadingMissionArea) {
            return;
          }

          void calculateNdvi(geojson)
            .then((result) => {
              const updatedMissionArea = updateMissionAreaNdvi(missionArea.id, {
                status: 'success',
                acquisitionDate: result.acquisitionDate,
                cloudCoverPercent: result.cloudCoverPercent,
                stats: result.ndvi,
                raster: result.raster,
              });

              if (!updatedMissionArea) {
                return;
              }

              console.log('NDVI MissionArea calculado:', result);
              console.log('NDVI medio:', result.ndvi.mean);
              console.log('NDVI mínimo:', result.ndvi.min);
              console.log('NDVI máximo:', result.ndvi.max);
              console.log('Adquisición Sentinel-2:', result.acquisitionDate);
              console.log('Nubosidad de parcela:', result.cloudCoverPercent);
              console.log('NDVI guardado en MissionArea:', updatedMissionArea);
            })
            .catch((error: unknown) => {
              const updatedMissionArea = updateMissionAreaNdvi(missionArea.id, {
                status: 'error',
                error:
                  error instanceof Error
                    ? error.message
                    : 'No se ha podido calcular el NDVI.',
              });

              if (updatedMissionArea) {
                console.error('Error al calcular NDVI:', error);
              }
            });
        })
        .catch((error: unknown) => {
          const updatedMissionArea = updateMissionAreaNdvi(missionArea.id, {
            status: 'error',
            error:
              error instanceof Error
                ? error.message
                : 'No se ha podido generar el GeoJSON de MissionArea.',
          });

          if (updatedMissionArea) {
            console.error('No se ha podido generar el GeoJSON de MissionArea:', error);
          }
        });
    }

    return selectedMissionAreas.value;
  }

  function removeMissionArea(id: string): MissionArea[] {
    selectedMissionAreas.value = selectedMissionAreas.value.filter(
      (missionArea) => missionArea.id !== id,
    );
    persistMissionAreas();

    return selectedMissionAreas.value;
  }

  function clearMissionAreas(): MissionArea[] {
    selectedMissionAreas.value = [];
    persistenceGeneration += 1;
    clearStoredMission();
    return selectedMissionAreas.value;
  }

  async function exportMission(): Promise<void> {
    const mission = await createMissionExport(selectedMissionAreas.value);
    downloadMissionJson(mission);
  }

  async function exportFieldGeoJSON(): Promise<void> {
    const field = await createFieldGeoJSON(selectedMissionAreas.value);
    downloadFieldGeoJSON(field);
  }

  function isMissionAreaSelected(id: string): boolean {
    return selectedMissionAreas.value.some(
      (missionArea) => missionArea.id === id,
    );
  }

  function isSigpacFeatureSelected(feature: Graphic): boolean {
    const missionArea = createMissionAreaFromSigpacFeature(feature);

    return missionArea ? isMissionAreaSelected(missionArea.id) : false;
  }

  function toggleMissionArea(feature: Graphic): MissionArea[] {
    const missionArea = createMissionAreaFromSigpacFeature(feature);

    if (!missionArea) {
      return selectedMissionAreas.value;
    }

    if (isMissionAreaSelected(missionArea.id)) {
      return removeMissionArea(missionArea.id);
    }

    return addMissionArea(missionArea);
  }

  return {
    selectedMissionAreas,
    addMissionArea,
    removeMissionArea,
    clearMissionAreas,
    exportMission,
    exportFieldGeoJSON,
    isMissionAreaSelected,
    isSigpacFeatureSelected,
    toggleMissionArea,
  };
}

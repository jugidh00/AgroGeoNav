import { computed, shallowRef, ref, watch } from 'vue';
import type Map from '@arcgis/core/Map';
import type Polyline from '@arcgis/core/geometry/Polyline';
import type Point from '@arcgis/core/geometry/Point';
import type MapView from '@arcgis/core/views/MapView';

import { createMap } from '../services/arcgis/createMap';
import { useMission } from './useMission';
import type { MissionArea } from '../types/MissionArea';
import { parseGeoZigZagRouteGeoJSON } from '../services/routes/parseGeoZigZagRouteGeoJSON';
import { t } from '../i18n';
import { createMissionAreaFromSigpacFeature } from '../services/arcgis/createMissionAreaFromSigpacFeature';
import { missionAreaToGeoJSON } from '../services/arcgis/missionAreaToGeoJSON';
import {
    AccessRouteApiError,
    calculateAccessRoute,
    calculateCoverageConnection,
    pointToAccessPosition,
    type AccessRoute,
} from '../services/routes/accessRouteApi';
import { createAccessRequestGate } from '../services/routes/accessRequestGate';
import { useManualObstacles } from './useManualObstacles';
import { createManualObstacle, ManualObstacleError } from '../services/obstacles/createManualObstacle';
import type { ManualObstacle } from '../types/ManualObstacle';
import type Graphic from '@arcgis/core/Graphic';
import type Polygon from '@arcgis/core/geometry/Polygon';

const MAX_ROUTE_FILE_SIZE_BYTES = 5 * 1024 * 1024;

function isSupportedRouteFilename(filename: string): boolean {
    return /\.geojson$|\.json$/i.test(filename);
}

export function useArcgisMap() {
    const mapContainer = ref<HTMLDivElement | null>(null);

    const map = shallowRef<Map | null>(null);
    const view = shallowRef<MapView | null>(null);

    const loading = ref(false);
    const error = ref<string | null>(null);
    const basemapWarning = ref<string | null>(null);
    const ndviVisible = ref(true);
    const routeFileName = ref<string | null>(null);
    const routeLoading = ref(false);
    const routeErrorKey = ref<string | null>(null);
    const routeError = computed(() => routeErrorKey.value ? t(routeErrorKey.value) : null);
    const routeContainmentStatus = ref<'legacy' | 'contained' | 'outside'>('legacy');
    const routeHasWorkingPolygon = ref(false);
    const routeVisible = ref(true);
    const routeWaypointsVisible = ref(true);
    const routeWorkingPolygonVisible = ref(true);
    const accessStart = shallowRef<Point | null>(null);
    const accessDestination = shallowRef<MissionArea | null>(null);
    const accessStartPlacementEnabled = ref(false);
    const accessRequestedEntry = shallowRef<Point | null>(null);
    const accessEntryPlacementEnabled = ref(false);
    const accessRoute = shallowRef<AccessRoute | null>(null);
    const accessRouteLoading = ref(false);
    const accessRouteErrorKey = ref<string | null>(null);
    const accessRouteError = computed(() => accessRouteErrorKey.value ? t(accessRouteErrorKey.value) : null);
    const accessRouteNeedsRecalculation = ref(false);
    const coverageConnection = shallowRef<{ coordinates: [number, number][]; distanceM: number; exteriorPending: boolean } | null>(null);
    const coverageConnectionLoading = ref(false);
    const coverageConnectionErrorKey = ref<string | null>(null);
    const coverageConnectionError = computed(() => coverageConnectionErrorKey.value ? t(coverageConnectionErrorKey.value) : null);
    const manualObstacleDrawingEnabled = ref(false);
    const manualObstacleErrorKey = ref<string | null>(null);
    const manualObstacleError = computed(() => manualObstacleErrorKey.value ? t(manualObstacleErrorKey.value) : null);
    const loadedRoute = shallowRef<ReturnType<typeof parseGeoZigZagRouteGeoJSON> | null>(null);
    const {
        selectedMissionAreas,
        removeMissionArea,
        clearMissionAreas,
        exportMission,
        exportFieldGeoJSON,
        isSigpacFeatureSelected,
        toggleMissionArea,
    } = useMission();
    const {
        manualObstacles,
        addManualObstacle: addManualObstacleState,
        removeManualObstacle: removeManualObstacleState,
        clearManualObstacles: clearManualObstaclesState,
    } = useManualObstacles();
    let setMissionAreasOnMap: ((missionAreas: MissionArea[]) => void) | null = null;
    let setNdviLayersVisibleOnMap: ((visible: boolean) => void) | null = null;
    let setRouteOnMap: ((route: ReturnType<typeof parseGeoZigZagRouteGeoJSON> | null) => Polyline | null) | null = null;
    let setRouteVisibleOnMap: ((visible: boolean) => void) | null = null;
    let setWaypointsVisibleOnMap: ((visible: boolean) => void) | null = null;
    let setWorkingPolygonVisibleOnMap: ((visible: boolean) => void) | null = null;
    let setAccessStartOnMap: ((start: Point | null) => void) | null = null;
    let setAccessDestinationOnMap: ((destination: MissionArea | null) => void) | null = null;
    let setAccessStartPlacementEnabledOnMap: ((enabled: boolean) => void) | null = null;
    let setAccessRequestedEntryOnMap: ((entry: Point | null) => void) | null = null;
    let setAccessEntryPlacementEnabledOnMap: ((enabled: boolean) => void) | null = null;
    let setAccessRouteOnMap: ((route: AccessRoute | null) => void) | null = null;
    let setCoverageLinkOnMap: ((coordinates: [number, number][] | null) => void) | null = null;
    let setManualObstaclesOnMap: ((obstacles: ManualObstacle[]) => void) | null = null;
    let setManualObstacleDrawingEnabledOnMap: ((enabled: boolean) => void) | null = null;
    let disposeMap: (() => void) | null = null;
    let routeLoadRequestId = 0;
    let coverageConnectionRequestId = 0;
    const accessRequestGate = createAccessRequestGate();

    watch(selectedMissionAreas, (missionAreas) => {
        setMissionAreasOnMap?.(missionAreas);
    });

    watch(manualObstacles, (obstacles) => {
        setManualObstaclesOnMap?.(obstacles);
    });

    async function handleManualObstacleCompleted(graphic: Graphic) {
        manualObstacleErrorKey.value = null;
        try {
            if (!graphic.geometry || graphic.geometry.type !== 'polygon') {
                throw new ManualObstacleError('obstacles.errors.empty');
            }
            const obstacle = await createManualObstacle(graphic.geometry as Polygon);
            addManualObstacle(obstacle);
        } catch (obstacleError) {
            manualObstacleErrorKey.value = obstacleError instanceof ManualObstacleError
                ? obstacleError.key
                : 'obstacles.errors.invalid';
        }
    }

    async function initialize() {
        if(!mapContainer.value)  {
            error.value = t('map.containerUnavailable')
            return;
        }

        loading.value = true;
        error.value = null;
        basemapWarning.value = null;

        try {
            const result = await createMap(mapContainer.value, {
                onMissionAreaToggled: toggleMissionArea,
                isMissionAreaSelected: isSigpacFeatureSelected,
                onAccessDestinationSelected: (feature) => {
                    const destination = createMissionAreaFromSigpacFeature(feature);
                    accessDestination.value = destination;
                    invalidateAccessRoute(true);
                    return destination;
                },
                onAccessStartSelected: (start) => {
                    accessStart.value = start;
                    accessStartPlacementEnabled.value = false;
                    invalidateAccessRoute(true);
                },
                onAccessRequestedEntrySelected: (entry) => {
                    accessRequestedEntry.value = entry;
                    accessEntryPlacementEnabled.value = false;
                    invalidateAccessRoute(false);
                },
                onSelectionDrawingChanged: (active) => {
                    if (active) {
                        accessStartPlacementEnabled.value = false;
                        accessEntryPlacementEnabled.value = false;
                        setAccessStartPlacementEnabledOnMap?.(false);
                        setAccessEntryPlacementEnabledOnMap?.(false);
                    }
                },
                onManualObstacleDrawingChanged: (active) => {
                    manualObstacleDrawingEnabled.value = active;
                    if (active) {
                        accessStartPlacementEnabled.value = false;
                        accessEntryPlacementEnabled.value = false;
                        setAccessStartPlacementEnabledOnMap?.(false);
                        setAccessEntryPlacementEnabledOnMap?.(false);
                    }
                },
                onManualObstacleCompleted: handleManualObstacleCompleted,
            });

            map.value = result.map;
            view.value = result.view;
            basemapWarning.value = result.basemapWarning;
            setMissionAreasOnMap = result.setMissionAreas;
            setNdviLayersVisibleOnMap = result.setNdviLayersVisible;
            setRouteOnMap = result.setRoute;
            setRouteVisibleOnMap = result.setRouteVisible;
            setWaypointsVisibleOnMap = result.setWaypointsVisible;
            setWorkingPolygonVisibleOnMap = result.setWorkingPolygonVisible;
            setAccessStartOnMap = result.setAccessStart;
            setAccessDestinationOnMap = result.setAccessDestination;
            setAccessStartPlacementEnabledOnMap = result.setAccessStartPlacementEnabled;
            setAccessRequestedEntryOnMap = result.setAccessRequestedEntry;
            setAccessEntryPlacementEnabledOnMap = result.setAccessEntryPlacementEnabled;
            setAccessRouteOnMap = result.setAccessRoute;
            setCoverageLinkOnMap = result.setCoverageLink;
            setManualObstaclesOnMap = result.setManualObstacles;
            setManualObstacleDrawingEnabledOnMap = result.setManualObstacleDrawingEnabled;
            disposeMap = result.dispose;
            setMissionAreasOnMap(selectedMissionAreas.value);
            setNdviLayersVisibleOnMap(ndviVisible.value);
            setAccessStartOnMap(accessStart.value);
            setAccessDestinationOnMap(accessDestination.value);
            setAccessRequestedEntryOnMap(accessRequestedEntry.value);
            setAccessRouteOnMap(accessRoute.value);
            setCoverageLinkOnMap(coverageConnection.value?.coordinates ?? null);
            setManualObstaclesOnMap(manualObstacles.value);

            await view.value.when();

            if (result.basemapLoaded) {
                console.info('El mapa base oficial de ArcGIS se ha cargado correctamente.');
            } 
            else if (result.basemapWarning) {
                console.warn(result.basemapWarning);
            }
        } catch(err) {
            console.error('Map initialization failed:', err);
            error.value = t('map.unavailable');
        } finally {
            loading.value = false;
        }
    }

    function destroy() {
        routeLoadRequestId += 1;
        invalidateAccessRoute(false);
        setMissionAreasOnMap?.([]);
        setManualObstaclesOnMap?.([]);
        setRouteOnMap?.(null);
        disposeMap?.();
        setNdviLayersVisibleOnMap = null;
        setRouteOnMap = null;
        setRouteVisibleOnMap = null;
        setWaypointsVisibleOnMap = null;
        setWorkingPolygonVisibleOnMap = null;
        setAccessStartOnMap = null;
        setAccessDestinationOnMap = null;
        setAccessStartPlacementEnabledOnMap = null;
        setAccessRequestedEntryOnMap = null;
        setAccessEntryPlacementEnabledOnMap = null;
        setAccessRouteOnMap = null;
        setCoverageLinkOnMap = null;
        setManualObstaclesOnMap = null;
        setManualObstacleDrawingEnabledOnMap = null;
        disposeMap = null;

        if(view.value) {
            view.value.destroy();
            view.value = null;
        }

        map.value= null;
        setMissionAreasOnMap = null;
    }

    function removeMissionAreaFromMap(id: string) {
        const missionAreas = removeMissionArea(id);
        setMissionAreasOnMap?.(missionAreas);
    }

    function clearMissionSelection() {
        const missionAreas = clearMissionAreas();
        setMissionAreasOnMap?.(missionAreas);
    }

    function setNdviVisible(visible: boolean) {
        ndviVisible.value = visible;
        setNdviLayersVisibleOnMap?.(visible);
    }

    async function loadRoute(file: File) {
        const requestId = ++routeLoadRequestId;
        routeLoading.value = true;
        routeErrorKey.value = null;

        try {
            if (!isSupportedRouteFilename(file.name)) {
                throw new Error(t('coverage.invalidExtension'));
            }

            if (file.size > MAX_ROUTE_FILE_SIZE_BYTES) {
                throw new Error(t('coverage.fileTooLarge'));
            }

            let source: string;

            try {
                source = await file.text();
            } catch {
                throw new Error(t('coverage.invalidJson'));
            }

            let route: ReturnType<typeof parseGeoZigZagRouteGeoJSON>;
            try {
                route = parseGeoZigZagRouteGeoJSON(JSON.parse(source) as unknown);
            } catch (parseError) {
                console.error('Coverage GeoJSON validation failed:', parseError);
                throw new Error(t('coverage.loadFailed'));
            }

            if (requestId !== routeLoadRequestId) {
                return;
            }

            const geometry = setRouteOnMap?.(route);

            if (!geometry || !view.value) {
                throw new Error(t('coverage.mapUnavailable'));
            }

            routeFileName.value = file.name;
            loadedRoute.value = route;
            invalidateCoverageConnection();
            routeContainmentStatus.value = route.containment?.status ?? 'legacy';
            routeHasWorkingPolygon.value = Boolean(route.workingPolygon);
            routeVisible.value = true;
            routeWaypointsVisible.value = true;
            routeWorkingPolygonVisible.value = Boolean(route.workingPolygon);
            setRouteVisibleOnMap?.(true);
            setWaypointsVisibleOnMap?.(true);
            setWorkingPolygonVisibleOnMap?.(Boolean(route.workingPolygon));
            await view.value.goTo(geometry, { duration: 500 }).catch(() => undefined);
        } catch (loadError) {
            if (requestId !== routeLoadRequestId) {
                return;
            }

            console.error('Coverage load failed:', loadError);
            const knownErrorKeys = [
                'coverage.invalidExtension',
                'coverage.fileTooLarge',
                'coverage.invalidJson',
                'coverage.mapUnavailable',
            ];
            routeErrorKey.value = loadError instanceof Error
                ? knownErrorKeys.find((key) => loadError.message === t(key)) ?? 'coverage.loadFailed'
                : 'coverage.loadFailed';
        } finally {
            if (requestId === routeLoadRequestId) {
                routeLoading.value = false;
            }
        }
    }

    function setRouteVisible(visible: boolean) {
        routeVisible.value = visible;
        setRouteVisibleOnMap?.(visible);
    }

    function setRouteWaypointsVisible(visible: boolean) {
        routeWaypointsVisible.value = visible;
        setWaypointsVisibleOnMap?.(visible);
    }

    function setRouteWorkingPolygonVisible(visible: boolean) {
        routeWorkingPolygonVisible.value = visible;
        setWorkingPolygonVisibleOnMap?.(visible);
    }

    function removeRoute() {
        routeLoadRequestId += 1;
        setRouteOnMap?.(null);
        loadedRoute.value = null;
        routeFileName.value = null;
        routeErrorKey.value = null;
        routeLoading.value = false;
        routeContainmentStatus.value = 'legacy';
        routeHasWorkingPolygon.value = false;
        routeVisible.value = true;
        routeWaypointsVisible.value = true;
        routeWorkingPolygonVisible.value = true;
        invalidateCoverageConnection();
    }

    function setAccessStartPlacementEnabled(enabled: boolean) {
        accessStartPlacementEnabled.value = enabled;
        if (enabled) {
            accessEntryPlacementEnabled.value = false;
            setAccessEntryPlacementEnabledOnMap?.(false);
            setManualObstacleDrawingEnabled(false);
        }
        setAccessStartPlacementEnabledOnMap?.(enabled);
    }

    function setAccessEntryPlacementEnabled(enabled: boolean) {
        accessEntryPlacementEnabled.value = enabled;
        if (enabled) {
            accessStartPlacementEnabled.value = false;
            setAccessStartPlacementEnabledOnMap?.(false);
            setManualObstacleDrawingEnabled(false);
        }
        setAccessEntryPlacementEnabledOnMap?.(enabled);
    }

    function setManualObstacleDrawingEnabled(enabled: boolean) {
        manualObstacleErrorKey.value = null;
        manualObstacleDrawingEnabled.value = enabled;
        if (enabled) {
            accessStartPlacementEnabled.value = false;
            accessEntryPlacementEnabled.value = false;
            setAccessStartPlacementEnabledOnMap?.(false);
            setAccessEntryPlacementEnabledOnMap?.(false);
        }
        setManualObstacleDrawingEnabledOnMap?.(enabled);
    }

    function clearAccessStart() {
        accessStart.value = null;
        setAccessStartPlacementEnabled(false);
        setAccessStartOnMap?.(null);
        invalidateAccessRoute(true);
    }

    function clearAccessDestination() {
        accessDestination.value = null;
        setAccessDestinationOnMap?.(null);
        invalidateAccessRoute(true);
    }

    function clearAccessRequestedEntry() {
        accessRequestedEntry.value = null;
        setAccessEntryPlacementEnabled(false);
        setAccessRequestedEntryOnMap?.(null);
        invalidateAccessRoute(false);
    }

    function removeAccessRoute() {
        invalidateAccessRoute(false);
    }

    function invalidateAccessForObstacleChange() {
        if (accessRoute.value || accessRouteLoading.value || accessRouteErrorKey.value) {
            accessRouteNeedsRecalculation.value = true;
            invalidateAccessRoute(false);
        }
    }

    function addManualObstacle(obstacle: ManualObstacle) {
        addManualObstacleState(obstacle);
        invalidateAccessForObstacleChange();
    }

    function removeManualObstacle(id: string) {
        const obstacles = removeManualObstacleState(id);
        invalidateAccessForObstacleChange();
        return obstacles;
    }

    function clearManualObstacles() {
        const obstacles = clearManualObstaclesState();
        invalidateAccessForObstacleChange();
        return obstacles;
    }

    function invalidateAccessRoute(clearRequestedEntry: boolean) {
        accessRequestGate.invalidate();
        accessRoute.value = null;
        accessRouteLoading.value = false;
        accessRouteErrorKey.value = null;
        setAccessRouteOnMap?.(null);
        invalidateCoverageConnection();
        if (clearRequestedEntry) {
            accessRequestedEntry.value = null;
            accessEntryPlacementEnabled.value = false;
            setAccessRequestedEntryOnMap?.(null);
            setAccessEntryPlacementEnabledOnMap?.(false);
        }
    }

    async function calculateAccess() {
        if (!accessStart.value || !accessDestination.value) return;
        invalidateAccessRoute(false);
        const request = accessRequestGate.begin();
        const obstacles = [...manualObstacles.value];
        accessRouteLoading.value = true;
        accessRouteNeedsRecalculation.value = false;
        try {
            const [start, destination, requestedEntry] = await Promise.all([
                pointToAccessPosition(accessStart.value),
                missionAreaToGeoJSON(accessDestination.value),
                accessRequestedEntry.value ? pointToAccessPosition(accessRequestedEntry.value) : Promise.resolve(null),
            ]);
            const route = await calculateAccessRoute(start, destination, requestedEntry, obstacles, request.signal);
            if (!accessRequestGate.isCurrent(request.id)) return;
            accessRoute.value = route;
            setAccessRouteOnMap?.(route);
        } catch (error) {
            if (!accessRequestGate.isCurrent(request.id) || request.signal.aborted) return;
            console.error('Access route calculation failed:', error);
            const localErrorKeys: Record<string, string> = {
                'local-network-data-unavailable': 'access.localDataUnavailable',
                'local-network-limits-exceeded': 'access.localLimitsExceeded',
                'local-network-disconnected': 'access.localDisconnected',
            };
            accessRouteErrorKey.value = error instanceof AccessRouteApiError && error.code
                ? localErrorKeys[error.code] ?? 'access.noApproach'
                : error instanceof AccessRouteApiError && error.status === 503
                    ? 'access.providerUnavailable'
                    : error instanceof AccessRouteApiError && /obstacle/i.test(error.message)
                        ? 'access.obstacleBlocked'
                        : error instanceof AccessRouteApiError ? 'access.noApproach' : 'access.calculationFailed';
        } finally {
            if (accessRequestGate.isCurrent(request.id)) {
                accessRouteLoading.value = false;
                accessRequestGate.complete(request.id);
            }
        }
    }

    function invalidateCoverageConnection() {
        coverageConnectionRequestId += 1;
        coverageConnection.value = null;
        coverageConnectionLoading.value = false;
        coverageConnectionErrorKey.value = null;
        setCoverageLinkOnMap?.(null);
    }

    async function connectCoverage() {
        const route = loadedRoute.value;
        const access = accessRoute.value;
        const destination = accessDestination.value;
        if (!route || !access || !destination) {
            coverageConnectionErrorKey.value = 'connection.missingData';
            return;
        }
        if (!route.coverageSource) {
            coverageConnectionErrorKey.value = 'connection.missingSource';
            return;
        }
        const requestId = ++coverageConnectionRequestId;
        coverageConnectionLoading.value = true;
        coverageConnectionErrorKey.value = null;
        try {
            const destinationGeometry = await missionAreaToGeoJSON(destination);
            const result = await calculateCoverageConnection(destinationGeometry, route.coverageSource.geometry, access.proposedEntry, route.waypoints[0], destination.id, route.coverageSource.missionAreaId);
            if (requestId !== coverageConnectionRequestId) return;
            coverageConnection.value = { ...result, exteriorPending: true };
            setCoverageLinkOnMap?.(result.coordinates);
        } catch (connectionError) {
            if (requestId !== coverageConnectionRequestId) return;
            console.error('Coverage connection failed:', connectionError);
            coverageConnectionErrorKey.value = connectionError instanceof AccessRouteApiError && connectionError.code === 'coverage-field-mismatch' ? 'connection.fieldMismatch' : 'connection.noPath';
        } finally {
            if (requestId === coverageConnectionRequestId) coverageConnectionLoading.value = false;
        }
    }

    return {
        mapContainer,
        map,
        view,
        loading,
        error,
        basemapWarning,
        ndviVisible,
        routeFileName,
        routeLoading,
        routeError,
        routeContainmentStatus,
        routeHasWorkingPolygon,
        routeVisible,
        routeWaypointsVisible,
        routeWorkingPolygonVisible,
        accessStart,
        accessDestination,
        accessStartPlacementEnabled,
        accessRequestedEntry,
        accessEntryPlacementEnabled,
        accessRoute,
        accessRouteLoading,
        accessRouteError,
        accessRouteNeedsRecalculation,
        coverageConnection,
        coverageConnectionLoading,
        coverageConnectionError,
        manualObstacles,
        manualObstacleDrawingEnabled,
        manualObstacleError,
        routeStatistics: computed(() => loadedRoute.value?.statistics ?? null),
        selectedMissionAreas,
        initialize,
        destroy,
        removeMissionAreaFromMap,
        clearMissionSelection,
        exportMission,
        exportFieldGeoJSON,
        setNdviVisible,
        loadRoute,
        setRouteVisible,
        setRouteWaypointsVisible,
        setRouteWorkingPolygonVisible,
        removeRoute,
        setAccessStartPlacementEnabled,
        clearAccessStart,
        clearAccessDestination,
        setAccessEntryPlacementEnabled,
        clearAccessRequestedEntry,
        calculateAccess,
        connectCoverage,
        removeAccessRoute,
        setManualObstacleDrawingEnabled,
        removeManualObstacle,
        clearManualObstacles,
    };
}

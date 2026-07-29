export type MapCenter = [number, number]

export interface InitialMapViewConfig {
    basemap: string;
    center: MapCenter;
    zoom: number;
}
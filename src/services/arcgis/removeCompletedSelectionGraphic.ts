export interface SelectionGraphicLayer<TGraphic> {
  remove(graphic: TGraphic): void;
}

export function removeCompletedSelectionGraphic<TGraphic>(
  layer: SelectionGraphicLayer<TGraphic>,
  graphic: TGraphic,
  isCurrent: boolean,
): boolean {
  if (!isCurrent) return false;
  layer.remove(graphic);
  return true;
}

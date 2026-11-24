import { describe, expect, it } from 'vitest';

import { NDVI_API_BASE_URL, NDVI_RASTER_BASE_URL } from './ndviApi';

describe('NDVI API configuration', () => {
  it('uses one base URL for API requests and raster files', () => {
    expect(NDVI_API_BASE_URL).not.toMatch(/\/$/);
    expect(NDVI_RASTER_BASE_URL).toBe(`${NDVI_API_BASE_URL}/rasters`);
  });
});

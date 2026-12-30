// Graphics presets (Phase 0B dressing).
// One scene graph; presets scale instanced density, detail LODs, shadows,
// dynamic lights and resolution. Gameplay/race logic never depends on these.

export const PRESET_ORDER = ['low', 'medium', 'high'];
export const DEFAULT_PRESET = 'medium';

export const PRESETS = {
  low: {
    id: 'low',
    label: 'Low',
    blurb: 'Lighter render scale, no sun shadows, sparse trees/city, fewer lamps.',
    renderScale: 0.8,
    pixelRatioCap: 1,
    shadows: false,
    blobShadow: true,
    shadowMapSize: 1024,
    treesPerCluster: 0.34,
    treeLod: 105,
    buildingTier: 0,
    buildingLod: 240,
    heroCrowns: false,
    grandstandLod: 150,
    streetlightStride: 4, // candidates are 11 samples apart -> 44 samples (~84 u)
    poolEvery: 2,
    dynamicLights: 0,
    mountainSegments: 64,
    tunnelSideLights: 0.5,
    farTreeBands: 0,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    blurb: 'Full circuit dressing, 1024 shadows, balanced density.',
    renderScale: 1,
    pixelRatioCap: 1.5,
    shadows: true,
    blobShadow: false,
    shadowMapSize: 1024,
    treesPerCluster: 0.64,
    treeLod: 185,
    buildingTier: 1,
    buildingLod: 380,
    heroCrowns: true,
    grandstandLod: 260,
    streetlightStride: 3, // 33 samples (~63 u)
    poolEvery: 1,
    dynamicLights: 2,
    mountainSegments: 88,
    tunnelSideLights: 1,
    farTreeBands: 1,
  },
  high: {
    id: 'high',
    label: 'High',
    blurb: 'Full 1080p detail, 2048 soft shadows, dense forest/city/skyline.',
    renderScale: 1,
    pixelRatioCap: 2,
    shadows: true,
    blobShadow: false,
    shadowMapSize: 2048,
    treesPerCluster: 1,
    treeLod: 270,
    buildingTier: 2,
    buildingLod: 560,
    heroCrowns: true,
    grandstandLod: 360,
    streetlightStride: 2, // 22 samples (~42 u)
    poolEvery: 1,
    dynamicLights: 3,
    mountainSegments: 112,
    tunnelSideLights: 1,
    farTreeBands: 2,
  },
};

export function getPreset(id) {
  return PRESETS[id] || PRESETS[DEFAULT_PRESET];
}

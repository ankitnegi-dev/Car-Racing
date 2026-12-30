// Phase 0B dressing orchestrator: terrain, signage, city, forest, track
// furniture and bridge/tunnel structures, all driven by graphics presets.

import * as THREE from 'three';
import { buildTerrainDressing } from './dressing-terrain.js';
import { createSignage } from './signage.js';
import { buildCityDressing } from './dressing-city.js';
import { buildForestDressing } from './dressing-forest.js';
import { buildFurnitureDressing } from './dressing-furniture.js';
import { buildStructures } from './dressing-structures.js';

// Generous circles around the three grandstand footprints (x, z, radius) used
// to keep forest clusters off the seating structures.
const STAND_CIRCLES = [
  { x: -14, z: 278, r: 40 },
  { x: 359, z: 264, r: 31 },
  { x: 422, z: -204, r: 37 },
];

export function createDressing({ scene, track, preset }) {
  const terrain = buildTerrainDressing(scene, preset);
  const signage = createSignage(scene, track);
  const city = buildCityDressing({
    scene, track, billboardSites: signage.billboardSites, preset,
  });
  const forest = buildForestDressing({
    scene, track, billboardSites: signage.billboardSites, standCircles: STAND_CIRCLES, preset,
  });
  const furniture = buildFurnitureDressing({ scene, track, preset });
  const structures = buildStructures({ scene, track });

  function applyPreset(p) {
    terrain.setPreset(p);
    city.applyPreset(p);
    forest.applyPreset(p);
    furniture.applyPreset(p);
    structures.applyPreset(p);
  }
  applyPreset(preset);

  const lights = [
    ...furniture.dynamicLights,
  ];
  const lightTotals = {
    lamps: furniture.stats.lightsByPreset,
    pools: furniture.stats.poolsByPreset,
    dynamicLights: furniture.stats.dynamicLights,
  };

  return {
    terrain, signage, city, forest, furniture, structures,
    applyPreset,
    update(time) { terrain.update(time); },
    setAmbient(time) { terrain.update(time); }, // alias for future animated dressing
    stats: {
      brakeBoards: signage.stats.brakeBoards,
      cornerArrows: signage.stats.cornerArrows,
      billboards: signage.stats.billboards,
      oneOffBoards: signage.stats.oneOffBoards,
      buildings: city.stats.buildings,
      buildingTiers: city.stats.tiers,
      heroes: city.stats.heroes,
      grandstands: city.stats.grandstands,
      trees: forest.stats,
      rails: furniture.stats.rails,
      railPosts: furniture.stats.railPosts,
      concreteBlocks: furniture.stats.concreteBlocks,
      tyres: furniture.stats.tires,
      pitPanels: furniture.stats.pitPanels,
      streetlights: furniture.stats.lightsByPreset,
      pools: furniture.stats.poolsByPreset,
      structures: structures.stats,
      lightTotals,
    },
    getSignage() {
      // Exposed only through the debug hook; useful for signage tests.
      return {
        billboards: signage.stats.billboards,
        brakeBoards: signage.stats.brakeBoards,
        cornerArrows: signage.stats.cornerArrows,
      };
    },
  };
}

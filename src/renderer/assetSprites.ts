// Target Path: src/renderer/assetSprites.ts
// Cache pemuat gambar HTML5 Image yang aman untuk lingkungan browser maupun SSR/Node test.

import {
  FACILITY_SPRITE_TIERS,
  resolveAssetUrl,
  TERRAIN_SPRITE_PATHS,
  VALLEY_GATE_SPRITE_PATH,
  VISITOR_SPRITE_PATHS,
} from '../config/assetsConfig';

const imageCache = new Map<string, HTMLImageElement>();
let preloaded = false;

export function getLoadedSprite(relPath: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;

  const url = resolveAssetUrl(relPath);
  let img = imageCache.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    imageCache.set(url, img);
  }

  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}

export function preloadCanvasSprites(): void {
  if (preloaded || typeof Image === 'undefined') return;
  preloaded = true;

  for (const path of Object.values(TERRAIN_SPRITE_PATHS)) {
    getLoadedSprite(path);
  }
  getLoadedSprite(VALLEY_GATE_SPRITE_PATH);
  for (const tiers of Object.values(FACILITY_SPRITE_TIERS)) {
    for (const path of tiers) {
      getLoadedSprite(path);
    }
  }
  for (const path of Object.values(VISITOR_SPRITE_PATHS)) {
    getLoadedSprite(path);
  }
}

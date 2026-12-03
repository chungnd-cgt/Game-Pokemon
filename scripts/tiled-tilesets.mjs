// Vẽ lại ảnh tileset cho Tiled (src/maps/tilesets/<bộ>.png) bằng code vẽ bản đồ của game: npm run tiled:tilesets
// Chạy lại khi sửa hình ô trong gfx/ (world.js, interior.js, decor.js...) hoặc thêm ký tự ô mới vào data/tiles.ts
// (thêm ô mới: thêm một mục vào "tiles" của file .tsj với thuộc tính char + label, tăng tilecount, rồi chạy lệnh này)
import { readFileSync, writeFileSync } from 'node:fs';
import { withGamePage, pngBuffer } from './lib/gamePage.mjs';

const DIR = new URL('../src/maps/tilesets/', import.meta.url);
const SETS = ['outdoor', 'indoor', 'cave'];

await withGamePage(async (page) => {
  for (const set of SETS) {
    const tsj = JSON.parse(readFileSync(new URL(`${set}.tsj`, DIR), 'utf8'));
    const chars = tsj.tiles.map((t) => t.properties.find((p) => p.name === 'char').value);
    const png = await page.evaluate(
      async ({ set, chars, columns }) => (await import('/scripts/tiled/tilesetPreview.js')).tilesetImage(set, chars, columns),
      { set, chars, columns: tsj.columns },
    );
    writeFileSync(new URL(tsj.image, DIR), pngBuffer(png));
    console.log(`${set}: ${chars.length} ô -> src/maps/tilesets/${tsj.image}`);
  }
});

# Bản đồ (Tiled)

Mọi bản đồ vẽ tay của game nằm ở đây, mỗi bản đồ một file `.tmj` (định dạng JSON của [Tiled](https://www.mapeditor.org/), bản 1.10 trở lên).
Tên file là mã bản đồ trong game (`route1.tmj` → `route1`), không được trùng nhau. Thư mục chỉ để chia nhóm theo chương.

Lúc build, plugin `tiledMaps` (vite.config.js) chuyển file Tiled thành dữ liệu bản đồ của game (`src/maps/tiled.ts`):
game không đọc file Tiled lúc chạy, nên vẽ bằng Tiled không làm game tải chậm hơn. Hình bản đồ trong game vẫn do code vẽ
(`src/gfx/world.ts`, `interior.js`...) theo ký tự ô; ảnh tileset chỉ là hình mẫu để nhìn khi vẽ trong Tiled.

Pokémon Center / Poké Mart ở các thị trấn khác (`center2`…, `vmart1`…) là bản sao của `center` / `mart`, còn nội thất nhà
dân do `src/data/npcHouses.ts` dựng. Hai loại này không có file ở đây.

## Mở và sửa

1. Mở `src/maps/monquest.tiled-project` bằng Tiled (File → Open Project).
2. Mở bản đồ trong khung Project, vẽ, rồi lưu (Ctrl+S). Đang chạy `npm run dev` thì game tự tải lại.
3. Chạy `npm test`: test kiểm tra bản đồ (đi tới được mọi nơi, lối ra, Pokémon...) báo ngay nếu có chỗ sai.

## Các lớp

| Lớp | Loại | Nội dung |
|---|---|---|
| `tiles` | Tile layer | Ô của bản đồ. Mỗi ô trong tileset có thuộc tính `char` (ký tự ô của game, xem `src/data/tiles.ts`) và `label` (tên ô) |
| `buildings` | Object (khung) | Toà nhà: khung = vị trí + cỡ (ô). Class = loại (`house`, `lab`, `center`…). Thuộc tính: `door.x`, `door.y`, `to` (bản đồ bên trong), `roof`, `style`… |
| `warps` | Object (1 ô) | Ô chuyển bản đồ: `to`, `tx`, `ty`, `facing`, `cave`, `enter`, `stairs`… |
| `objects` | Object (1 ô) | Vật phẩm / đồ vật: `kind`, `id`, `item`, `qty`… |
| `signs` | Object (1 ô) | Biển báo: thuộc tính `text`, mỗi dòng là một câu hiện ra |
| `areas` | Object (khung) | Khu bụi cỏ có Pokémon hoang dã: tên object = tên khu, thuộc tính `table` (bảng trong `src/data/encounters.ts`) |
| `gates` | Object (khung) | Lối bị chặn khi chưa đủ huy hiệu: `badge` / `badges` / `village` |
| `points` | Object (1 ô) | Điểm lẻ, tên object là loại điểm: `entry` (chỗ vào), `heal` (trước Y tá Joy, thêm `facing`), `emblem`, `center`, `mart` |
| `props`, `pads`, `houses`… | Object (1 ô) | Các danh sách khác của bản đồ, mỗi object là một phần tử |

Toạ độ trong game = toạ độ trong Tiled chia 16 (cỡ một ô). Bật Snap to Grid (View → Snapping) khi kéo object.

## Thuộc tính của bản đồ (Map → Map Properties)

- `fallback`: ký tự ô ngoài mép bản đồ (bắt buộc), vd `T` ngoài trời, `#` trong nhà.
- `name`, `place`, `indoor`, `cave`, `theme`, `snow`… như trước kia trong code.
- `order`: thứ tự bản đồ trong game (theo cốt truyện, cách nhau 10 để chèn bản đồ mới vào giữa). Pokédex liệt kê nơi xuất
  hiện của Pokémon theo thứ tự này.
- `note`, `notes`: ghi chú thiết kế (game không dùng).
- Tên có dấu chấm là trường lồng: `water.surf`, `exit.to`, `wallDecor.1.5`.
- Tên kết thúc bằng `[]` là danh sách, giá trị viết dạng JSON: `rugs[]` = `[[2,4,3,2]]`.

## Thêm bản đồ mới

1. Copy một bản đồ cùng loại (ngoài trời / trong nhà / hang) rồi đổi tên file thành mã bản đồ mới.
2. Sửa cỡ (Map → Resize Map), vẽ lại, đặt `order`, `name`, `place`…
3. Nối lối đi: thêm `warps` ở cả hai bản đồ (hoặc `buildings` có `to` cho toà nhà).

Lưu ý khi lưu: giữ Tile Layer Format = CSV và bỏ chọn Infinite (Map Properties), không thì build báo lỗi.

## Tileset

`tilesets/outdoor.tsj`, `indoor.tsj`, `cave.tsj`: một bản đồ chỉ dùng một tileset. Ảnh `*.png` được vẽ bằng chính code của
game: sửa hình ô trong `src/gfx/` hay thêm ký tự ô mới thì chạy `npm run tiled:tilesets` để vẽ lại.
Thêm ký tự ô mới: khai báo trong `src/data/tiles.ts` + cách vẽ trong `src/gfx/`, thêm một mục vào `tiles` của file `.tsj`
(thuộc tính `char`, `label`), tăng `tilecount`, rồi chạy lệnh trên.

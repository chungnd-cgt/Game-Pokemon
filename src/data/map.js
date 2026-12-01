import { CHAPTER2_MAPS } from './mapsChapter2.js';
import { CHAPTER3_MAPS } from './mapsChapter3.js';
import { CHAPTER4_MAPS } from './mapsChapter4.js';
import { GYM_MAPS } from './mapsGyms.js';
import { VILLAGE_AREAS_A } from './mapsVillageAreasA.js';
import { VILLAGE_AREAS_B } from './mapsVillageAreasB.js';
import { CHAPTER5_MAPS } from './mapsChapter5.js';
import { SAFARI_MAPS } from './mapsSafari.js';
import { VILLAGE_MAPS } from './mapsVillages.js';
import { furnishHouses } from './npcHouses.js';
import { INDOOR_TILES, OUTDOOR_TILES, garlandLights, lanternPoleLights, streetLampLights } from './tiles.js';

// Các bản đồ trong game (ký tự ô: xem data/tiles.js).
// warps: ô chuyển sang bản đồ khác khi bước lên { x, y, to, tx, ty, facing, cave, enter } (cave: hiệu ứng ra vào hang;
//  enter: chỉ bước vào được theo hướng này, vd cầu thang chỉ vào từ phía thảm)
// heal: chỗ đứng trước Y tá Joy (Pokémon Center), thua trận / dùng Escape Rope thì về đây
// place: khu vực trên bản đồ vùng (data/region.js); trong nhà thì lấy theo bản đồ ngoài cửa

// Cầu thang trong nhà 2 tầng (nhà bạn, nhà Gary): cầu thang 2 ô ở góc trên bên phải (x 13-14, y 2), thảm đỏ ngay bên trái
// (x 12). Chỉ ô cầu thang sát thảm (x 13) là ô chuyển tầng, và chỉ bước vào được từ thảm (đi sang phải, enter), ô còn lại
// là thân cầu thang (cản). Lên / xuống tới nơi thì đứng trên thảm đỏ của tầng kia, quay mặt ra phòng (sang trái)
// Đi cầu thang có hiệu ứng leo lên / bước xuống (WorldScene.stairWalk), lên / xuống theo ký tự ô cầu thang (S / s)
const STAIRS = (to) => ({ x: 13, y: 2, to, tx: 12, ty: 2, facing: 'left', enter: 'right', stairs: true });

const MAP_DEFS = {
  // Thị trấn Pallet: thị trấn nhỏ chỉ có 3 toà nhà (nhà bạn, nhà Gary, phòng thí nghiệm); bà Tư và bé Na ở vườn bên hồ.
  // Không có Pokémon Center / Poké Mart (ở Thị trấn Lục Bình): chỗ hồi phục duy nhất là nhà bạn (mẹ).
  // Lối ra phía bắc sang Tuyến đường 2 phải băng qua bụi cỏ duy nhất của thị trấn.
  // Hồ nước phía nam chảy ra Sông Lục Bình (lướt nước mới đi được, xem river1).
  route1: {
    name: 'Thị trấn Pallet',
    place: 'pallet',
    tiles: OUTDOOR_TILES,
    fallback: 'T',
    rows: [
      'TTTTTTTTTTTT==TTTTTTTTTTTTTTTT',
      'TTTTTTTTTTTT==TTTTTTTTTTTTTTTT',
      'TTTTTTTTggggggggggTTTTTTTTTTTT',
      'TTTTTTTTggggggggggTTTTTTTTTTTT',
      'TTTTTTTTggggggggggTTTTTTTTTTTT',
      'TTTTTTTTggggggggggTTTTTTTTTTTT',
      'TTHHHHHHHHHs.=.HHHHHHHHHHHHHTT',
      'TT...........=..............TT',
      'TT.......f...=...f..........TT',
      'TT...........=..............TT',
      'TTM..........=.....s......Y.TT',
      'TT.========================.TT',
      'TT.OO...eeee.=Q.............TT',
      'TT.OO.f.ffff.=...........OO.TT',
      'TT...ff.ffff.=...........OO.TT',
      'TT.f....h..h.=..............TT',
      'TT....EEu....=...s.......f.kTT',
      'TT.========================.TT',
      'TT....wwwwwwwwwwwwwwwwww....TT',
      'TT...wwwwwwwwwwwwwwwwwwww...TT',
      'TT...wwwwwwwwwwwwwwwwwwww...TT',
      'TT....wwwwwwwwwwwwwwwwww....TT',
      'TTTTTTTTTTTTTTwwwwTTTTTTTTTTTT',
      'TTTTTTTTTTTTTTwwwwTTTTTTTTTTTT',
    ],
    // Bụi cỏ: mỗi khu một bảng Pokémon hoang dã (data/encounters.js). rect: [x1, y1, x2, y2] (tính cả hai đầu)
    areas: [{ name: 'Bụi cỏ phía bắc', rect: [8, 2, 17, 5], table: 'pallet-grass' }],
    // Mặt nước: bảng khi lướt nước và khi câu bằng từng loại cần
    water: { name: 'Hồ nước', surf: 'pallet-lake-surf', oldRod: 'pallet-lake-old', goodRod: 'pallet-lake-good', superRod: 'pallet-lake-super' },
    // Lối phía bắc sang Tuyến đường 2 (mở khi xong nhiệm vụ của Giáo sư Oak, xem stepBlocker);
    // dòng sông phía nam hồ sang Sông Lục Bình (phải lướt nước)
    warps: [
      { x: 12, y: 0, to: 'route2', tx: 6, ty: 30, facing: 'up' },
      { x: 13, y: 0, to: 'route2', tx: 7, ty: 30, facing: 'up' },
      ...[14, 15, 16, 17].map((x) => ({ x, y: 23, to: 'river1', tx: x - 10, ty: 1, facing: 'down' })),
    ],
    // Đi vào cửa (đi lên) thì sang bản đồ `to`
    buildings: [
      // Bên trái đường: nhà bạn (phía dưới là vườn nhỏ của bà Tư) • bên phải đường: nhà Gary, phòng thí nghiệm
      // Nhà của bạn: kiểu nhà gỗ mái ngói đỏ có ống khói (style 'cottage', gfx/world.js: drawCottage)
      { type: 'house', x: 3, y: 7, w: 4, h: 4, door: { x: 4, y: 10 }, to: 'home', floors: 2, style: 'cottage' },
      // Nhà Gary: cùng kiểu nhà gỗ nhưng mái ngói xanh dương, cửa xanh
      { type: 'house', x: 20, y: 7, w: 4, h: 4, door: { x: 21, y: 10 }, to: 'garyHome', roof: 'blue', floors: 2, style: 'cottage' },
      // Phòng thí nghiệm to hơn nhà dân (7x5 ô), cửa ở giữa nhìn thẳng ra đường
      { type: 'lab', x: 18, y: 12, w: 7, h: 5, door: { x: 21, y: 16 }, to: 'lab' },
    ],
    // Vật phẩm rơi trên đường: đi tới bấm Enter để nhặt (mỗi món chỉ nhặt được một lần)
    objects: [
      // Vật phẩm ở hai góc dưới thị trấn (bãi cỏ phía bắc không có đồ): góc trái 2 thuốc giải độc, góc phải 2 thuốc giải tê liệt
      { x: 26, y: 20, kind: 'item', id: 'r1-paralyze-heal', item: 'paralyzeHeal', qty: 2 },
      { x: 3, y: 20, kind: 'item', id: 'r1-antidote', item: 'antidote', qty: 2 },
    ],
    signs: {
      '2,10': ['NHÀ CỦA BẠN', 'Về nhà nghỉ một lát là mẹ chăm Pokémon cho khoẻ lại.'],
      '19,10': ['NHÀ GARY'],
      '11,6': ['THỊ TRẤN PALLET', '↑ Bụi cỏ phía bắc, Tuyến đường 2 và Thị trấn Lục Bình', '↓ Hồ nước chảy ra Sông Lục Bình'],
      '17,16': ['PHÒNG THÍ NGHIỆM POKéMON', 'Giáo sư Oak, chuyên gia hàng đầu về Pokémon.'],
    },
  },

  // Nhà của bạn, tầng 1 (15x11): sàn gạch xám, sát tường sau từ trái sang phải là tủ lạnh, bếp (bồn rửa + bếp nấu), tủ ngăn
  // kéo, TV trên kệ trắng, lò sưởi gạch, thảm đỏ và cầu thang lên tầng 2 (2 ô, góc trên bên phải). Hai cửa sổ có mái hiên.
  // Giữa phòng: thảm bát giác đỏ, bàn ăn trải khăn caro với 4 ghế đẩu ở bốn góc (ô [ ]: ghế quay mặt vào bàn), mẹ ngồi ghế
  // trên bên phải. Đồ đạc vẽ theo props (gfx/props.js), ô bên dưới vẫn giữ ký tự riêng (F c k V S [ ] t)
  home: {
    name: 'Nhà của bạn – Tầng 1',
    indoor: true,
    theme: 'playerHome',
    tiles: INDOOR_TILES,
    fallback: '#',
    foyer: true, // hàng cửa ra lát gạch xám
    rows: [
      '###############',
      '###############',
      'Fcck.VV.ggg..Sg',
      '...............',
      '...............',
      '....[tt].......',
      '....[tt].......',
      '...............',
      '...............',
      '...............',
      '....EE.........',
    ],
    props: [
      { kind: 'tallFridge', x: 0, y: 2 },
      { kind: 'kitchen', x: 1, y: 2 },
      { kind: 'drawers', x: 3, y: 2 },
      { kind: 'tvStand', x: 5, y: 2 },
      { kind: 'fireplace', x: 8, y: 2 },
      { kind: 'stairMat', x: 12, y: 2 },
      { kind: 'stairsUp', x: 13, y: 2 },
      { kind: 'clothTable', x: 5, y: 5 },
      ...[[4, 5], [4, 6], [7, 5], [7, 6]].map(([x, y]) => ({ kind: 'diningStool', x, y })),
    ],
    // Thảm trải sàn: [x1, y1, x2, y2, màu nền, màu viền, kiểu] (tính cả hai đầu). Thảm bát giác đỏ hoa văn gấm dưới bàn ăn
    rugs: [[3, 4, 8, 7, '#b82c2c', '#7a1418', 'octagon']],
    // Đồ treo tường sau (gfx/interior.js: drawWallDecor): { cột x: loại }, cột lẻ (1.5) là giữa hai cột
    wallDecor: { 1.5: 'awning', 11.75: 'awning' },
    warps: [STAIRS('home2f')],
    // Đứng trước đồ đạc bấm Enter: lời mô tả (cùng cơ chế với biển báo)
    signs: {
      '0,2': ['Tủ lạnh đầy ắp đồ ăn mẹ vừa đi chợ về.'],
      '1,2': ['Bồn rửa bát sạch bong, cửa sổ phía trên nhìn ra vườn.'],
      '2,2': ['Nồi canh trên bếp đang sôi lăn tăn, thơm phức.'],
      '3,2': ['Tủ ngăn kéo của mẹ: khăn trải bàn, kim chỉ và mấy cuốn sổ công thức nấu ăn.'],
      ...Object.fromEntries([5, 6].map((x) => [`${x},2`, ['TV đang chiếu bản tin thời tiết vùng Sơn Thủy.', 'Hôm nay trời đẹp, rất hợp để lên đường!']])),
      ...Object.fromEntries([8, 9, 10].map((x) => [`${x},2`, ['Lò sưởi tí tách, cả phòng khách ấm áp.']])),
      ...Object.fromEntries([5, 6].flatMap((x) => [5, 6].map((y) => [`${x},${y}`, ['Bàn ăn trải khăn caro. Tách trà của mẹ vẫn còn nóng.']]))),
    },
    entry: { x: 4, y: 9 }, // chỗ đứng khi vừa vào nhà
    exit: { to: 'route1', x: 3, y: 15 }, // bước lên thảm E thì ra chỗ này
  },

  // Tầng 2 (15x11): phòng ngủ của bạn (chơi mới thì thức dậy cạnh giường). Sát tường sau: kệ sách thấp, tủ ngăn kéo, máy chơi
  // game, bàn máy tính; TV lớn treo tường, hai gối ngồi bệt bên dưới. Ghế tập tạ bên trái, giường đôi nằm ngang góc dưới bên
  // trái, thảm lượn sóng tím vàng giữa phòng. Cầu thang xuống 2 ô ở góc trên bên phải (thẳng chỗ cầu thang lên ở tầng 1)
  home2f: {
    name: 'Nhà của bạn – Phòng ngủ',
    place: 'pallet',
    indoor: true,
    theme: 'playerRoom',
    tiles: INDOOR_TILES,
    fallback: '#',
    rows: [
      '###############',
      '###############',
      'kgggg........sg',
      '.......gg......',
      'ggg............',
      'ggg............',
      '...............',
      '...............',
      'BBB............',
      'BBB............',
      '...............',
    ],
    props: [
      { kind: 'lowBookshelf', x: 0, y: 2 },
      { kind: 'drawers', x: 1, y: 2 },
      { kind: 'gameConsole', x: 2, y: 2 },
      { kind: 'pcDesk', x: 3, y: 2 },
      { kind: 'stairMat', x: 12, y: 2 },
      { kind: 'stairsDown', x: 13, y: 2 },
      { kind: 'cushion', x: 7, y: 3, color: '#a868b8' },
      { kind: 'cushion', x: 8, y: 3, color: '#5a8ac8' },
      { kind: 'weightBench', x: 0, y: 4 },
      { kind: 'bigBed', x: 0, y: 8 },
    ],
    rugs: [[5, 5, 10, 8, '#9a58a8', '#e8d070', 'wavy']],
    wallDecor: { 7.5: 'wallTv' },
    warps: [STAIRS('home')],
    signs: {
      '0,2': ['Kệ sách đầy truyện tranh và sách về Pokémon. Cuốn trên nóc là "Cẩm nang Huấn luyện viên".'],
      '1,2': ['Tủ quần áo của bạn. Bộ đồ đi đường mẹ đã gấp sẵn.'],
      '2,2': ['Máy chơi game đang cắm vào TV.', 'Hôm nay là ngày quan trọng, chơi sau nhé!'],
      ...Object.fromEntries([3, 4].map((x) => [`${x},2`, ['Máy tính của bạn. Hộp thư có lời nhắn của Giáo sư Oak: "Ghé phòng thí nghiệm nhé!"']])),
      ...Object.fromEntries([6, 7, 8, 9].map((x) => [`${x},1`, ['TV lớn treo tường. Màn hình đang chờ máy chơi game khởi động.']])),
      ...Object.fromEntries([7, 8].map((x) => [`${x},3`, ['Gối ngồi bệt êm ái, chỗ quen thuộc mỗi lần chơi game.']])),
      ...Object.fromEntries([0, 1, 2].flatMap((x) => [4, 5].map((y) => [`${x},${y}`, ['Ghế tập tạ. Muốn làm Huấn luyện viên thì phải khoẻ đã!']]))),
      ...Object.fromEntries([0, 1, 2].flatMap((x) => [8, 9].map((y) => [`${x},${y}`, ['Giường của bạn. Chăn gối vẫn còn ấm.']]))),
    },
  },

  // Nhà Gary 2 tầng, tầng 1 (15x11): bố trí như nhà bạn nhưng sàn gỗ ván, TV kệ đen, lò sưởi đá xám, thảm bát giác vàng rêu.
  // Chị Đào (chị gái Gary, biết tin Gary đang ở đâu) ngồi ghế đẩu dưới bên trái bàn ăn. Tầng 2 là phòng của Gary
  garyHome: {
    name: 'Nhà Gary – Tầng 1',
    indoor: true,
    theme: 'garyHome',
    tiles: INDOOR_TILES,
    fallback: '#',
    foyer: true, // hàng cửa ra lát gạch xám
    rows: [
      '###############',
      '###############',
      'Fcck.VV.ggg..Sg',
      '...............',
      '...............',
      '....[tt].......',
      '....[tt].......',
      '...............',
      '...............',
      '...............',
      '....EE.........',
    ],
    props: [
      { kind: 'tallFridge', x: 0, y: 2 },
      { kind: 'kitchen', x: 1, y: 2 },
      { kind: 'drawers', x: 3, y: 2 },
      { kind: 'tvStand', x: 5, y: 2, alt: true },
      { kind: 'fireplace', x: 8, y: 2, alt: true },
      { kind: 'stairMat', x: 12, y: 2 },
      { kind: 'stairsUp', x: 13, y: 2 },
      { kind: 'clothTable', x: 5, y: 5 },
      ...[[4, 5], [4, 6], [7, 5], [7, 6]].map(([x, y]) => ({ kind: 'diningStool', x, y })),
    ],
    rugs: [[3, 4, 8, 7, '#a8a030', '#6a6418', 'octagon']],
    wallDecor: { 1.5: 'awning', 11.75: 'awning' },
    warps: [STAIRS('garyHome2f')],
    signs: {
      '0,2': ['Tủ lạnh dán đầy ảnh Gary chụp với Pokémon.'],
      '1,2': ['Bồn rửa bát. Cốc của Gary in hình Pokémon hệ Rồng.'],
      '2,2': ['Chị Đào đang hầm món gì đó, thơm cả nhà.'],
      '3,2': ['Tủ ngăn kéo: "Cẩm nang trở thành Nhà vô địch", "Bí kíp luyện Pokémon"... đều của Gary.'],
      ...Object.fromEntries([5, 6].map((x) => [`${x},2`, ['TV đang chiếu trận đấu Liên minh Pokémon.']])),
      ...Object.fromEntries([8, 9, 10].map((x) => [`${x},2`, ['Lò sưởi ốp đá xám, lửa cháy đều. Trên bệ có cúp nhỏ Gary thắng hồi bé.']])),
      ...Object.fromEntries([5, 6].flatMap((x) => [5, 6].map((y) => [`${x},${y}`, ['Bàn ăn trải khăn caro. Tách trà của chị Đào còn bốc khói.']]))),
    },
    entry: { x: 4, y: 9 },
  },

  // Tầng 2 nhà Gary (15x11): phòng riêng của Gary (Gary ở đây cho tới khi bạn nhận Pokémon), tường xanh dương, sàn gỗ.
  // Sát tường sau: tủ ngăn kéo, bàn máy tính, thùng rác, kệ sách rộng xanh ngọc; TV lớn treo tường, hai gối ngồi bệt bên dưới.
  // Giường chăn xanh nằm ngang góc dưới bên trái, bàn gỗ hai ghế đẩu góc dưới bên phải (mỗi bên một tấm thảm lượn sóng),
  // hai chậu cây cảnh ở góc. Cầu thang xuống 2 ô ở góc trên bên phải (thẳng chỗ cầu thang lên ở tầng 1)
  garyHome2f: {
    name: 'Nhà Gary – Phòng của Gary',
    place: 'pallet',
    indoor: true,
    theme: 'garyRoom',
    tiles: INDOOR_TILES,
    fallback: '#',
    rows: [
      '###############',
      '###############',
      'ggggkk.......sg',
      '.......gg......',
      '...............',
      '...............',
      '...............',
      'BBB........ttg.',
      'BBB.......gtt..',
      '...............',
      '.............gg',
    ],
    props: [
      { kind: 'drawers', x: 0, y: 2 },
      { kind: 'pcDesk', x: 1, y: 2 },
      { kind: 'trashBin', x: 3, y: 2 },
      { kind: 'wideBookshelf', x: 4, y: 2 },
      { kind: 'stairMat', x: 12, y: 2 },
      { kind: 'stairsDown', x: 13, y: 2 },
      { kind: 'cushion', x: 7, y: 3, color: '#a868b8' },
      { kind: 'cushion', x: 8, y: 3, color: '#7a98c0' },
      { kind: 'bigBed', x: 0, y: 7, color: '#2a7ab0' },
      { kind: 'woodTable', x: 11, y: 7 },
      { kind: 'boxStool', x: 13, y: 7 },
      { kind: 'boxStool', x: 10, y: 8 },
      { kind: 'topiary', x: 13, y: 10 },
      { kind: 'topiary', x: 14, y: 10 },
    ],
    rugs: [[0, 6, 4, 9, '#9a58a8', '#e8d070', 'wavy'], [10, 6, 14, 9, '#9a58a8', '#e8d070', 'wavy']],
    wallDecor: { 7.5: 'wallTv' },
    warps: [STAIRS('garyHome')],
    signs: {
      '0,2': ['Tủ quần áo của Gary. Cửa tủ không đóng nổi vì nhét quá nhiều đồ.'],
      ...Object.fromEntries([1, 2].map((x) => [`${x},2`, ['Bàn học của Gary. Trên bàn có tờ giấy ghi: "Mục tiêu: Nhà vô địch vùng Sơn Thủy!"']])),
      '3,2': ['Thùng rác đầy giấy nháp vẽ sơ đồ chiến thuật.'],
      ...Object.fromEntries([4, 5].map((x) => [`${x},2`, ['Kệ đầy sách chiến thuật đấu Pokémon. Cuốn nào cũng gạch chân chi chít.']])),
      ...Object.fromEntries([6, 7, 8, 9].map((x) => [`${x},1`, ['TV đang chiếu lại trận chung kết Liên minh Pokémon.', 'Gary xem đi xem lại cả chục lần rồi.']])),
      ...Object.fromEntries([7, 8].map((x) => [`${x},3`, ['Gối ngồi bệt. Gary hay ngồi đây xem đấu Pokémon.']])),
      ...Object.fromEntries([0, 1, 2].flatMap((x) => [7, 8].map((y) => [`${x},${y}`, ['Giường của Gary. Chăn gối vứt bừa bộn, chắc sáng nay dậy vội.']]))),
      ...Object.fromEntries([11, 12].flatMap((x) => [7, 8].map((y) => [`${x},${y}`, ['Bàn gỗ bày đầy thẻ bài Pokémon xếp theo hệ.']]))),
      '13,10': ['Chậu cây cảnh chị Đào chăm, lá cắt tỉa tròn xoe.'],
      '14,10': ['Chậu cây cảnh chị Đào chăm, lá cắt tỉa tròn xoe.'],
    },
  },

  // Phòng thí nghiệm của Giáo sư Oak (14x12): sát tường sau là kệ sách, tủ máy in, máy chủ, bàn máy tính, tủ kính trưng bày,
  // bục nhỏ đặt quả bóng Pikachu, máy tính lớn và tủ mẫu vật. Máy hồi phục lục giác lớn bên trái, bàn gỗ mặt vàng đặt ba
  // Poké Ball khởi đầu trên thảm xanh bên phải, bốn buồng chăm sóc ở cuối phòng, thảm cửa ra ở giữa.
  // Đồ đạc lớn vẽ theo props (gfx/props.js), ô 'g' là chân đồ đạc
  lab: {
    name: 'Phòng thí nghiệm Pokémon',
    indoor: true,
    theme: 'oakLab',
    tiles: INDOOR_TILES,
    fallback: '#',
    rows: [
      '##############',
      '##############',
      'kgggggggjggkgg',
      '.gggq....q....',
      '.ggg..........',
      '.ggg.....nnn..',
      '..............',
      '..............',
      'gggg......gggg',
      'gggg......gggg',
      '..............',
      '......EE......',
    ],
    props: [
      { kind: 'cabinet', x: 1, y: 2 },
      { kind: 'server', x: 2, y: 2 },
      { kind: 'desk', x: 3, y: 2 },
      { kind: 'displayCase', x: 5, y: 2 },
      { kind: 'bigComputer', x: 9, y: 2 },
      { kind: 'locker', x: 12, y: 2 },
      { kind: 'locker', x: 13, y: 2, alt: true },
      { kind: 'healPod', x: 1, y: 3 },
      { kind: 'scanBed', x: 0, y: 8 },
      { kind: 'scanBed', x: 2, y: 8 },
      { kind: 'scanBed', x: 10, y: 8 },
      { kind: 'scanBed', x: 12, y: 8 },
    ],
    rugs: [[8, 4, 12, 6, '#4a9a40', '#7ac868', 'round']],
    // Ba Poké Ball đựng Pokémon khởi đầu trên bàn. Quả thứ tư đựng Pikachu nằm trên bục nhỏ
    // sau lưng Giáo sư Oak, bên phải (chỉ chọn được sau khi đã xem và từ chối cả ba con kia)
    objects: [
      { x: 9, y: 5, kind: 'starter', species: 'bulbasaur' },
      { x: 10, y: 5, kind: 'starter', species: 'charmander' },
      { x: 11, y: 5, kind: 'starter', species: 'squirtle' },
      { x: 8, y: 2, kind: 'starter', species: 'pikachu', mark: 'bolt' },
      // Pokédex Giáo sư Oak để trong tủ kính, trao cho người chơi rồi thì không còn
      { x: 6, y: 2, kind: 'decor', look: 'pokedex', dy: -12, until: 'gotPokedex', lines: ['Trong tủ kính là một chiếc Pokédex đời mới. Giáo sư Oak đang chuẩn bị nó cho ai đó.'] },
    ],
    signs: {
      '0,2': ['Kệ đầy sách nghiên cứu về Pokémon. Cuốn nào cũng dày cộp.'],
      '11,2': ['"Sự tiến hoá của Pokémon" — tác giả: Giáo sư Oak.'],
      '1,2': ['Máy in đang in dở một xấp dữ liệu Pokédex.'],
      '2,2': ['Máy chủ lưu dữ liệu Pokédex. Đèn xanh nhấp nháy liên tục.'],
      ...Object.fromEntries([3, 4].map((x) => [`${x},2`, ['Màn hình máy tính hiện bảng chỉ số của rất nhiều Pokémon.']])),
      ...Object.fromEntries([5, 6, 7].map((x) => [`${x},2`, ['Tủ kính trưng bày, giá đỡ ở giữa dành cho những thiết bị quý của Giáo sư Oak.']])),
      ...Object.fromEntries([9, 10].map((x) => [`${x},2`, ['Máy tính lớn đang phân tích sóng năng lượng của Pokémon.']])),
      ...Object.fromEntries([12, 13].map((x) => [`${x},2`, ['Tủ bảo quản mẫu vật. Lạnh buốt!']])),
      ...Object.fromEntries([1, 2, 3].map((x) => [`${x},5`, ['Máy hồi phục của phòng thí nghiệm. Buồng kính phát sáng xanh dịu.']])),
      ...Object.fromEntries([0, 1, 2, 3, 10, 11, 12, 13].map((x) => [`${x},9`, ['Buồng chăm sóc Pokémon. Bên trong ấm áp và yên tĩnh.']])),
    },
    entry: { x: 6, y: 10 },
  },

  // Pokémon Center (16x12): quầy chữ U đỏ ở giữa, bên trong có máy hồi phục, Y tá Joy (x 7) và Chansey (x 8, data/npcs.js),
  // tủ phụ; TV treo trên tường sau quầy, bản đồ vùng treo bên trái. Máy PC dạng trụ cạnh góc quầy bên phải, logo tròn trên sàn
  // trước quầy, hai góc sau có chậu cây, hai bộ bàn tròn kèm ghế đẩu hai bên phía dưới (chỗ ngồi chờ), hai góc dưới vát chéo,
  // thảm cửa ra 2 ô ở giữa. Một tầng duy nhất: không có thang cuốn hay tầng hầm. Đồ đạc lớn vẽ theo props (gfx/props.js)
  center: {
    name: 'Pokémon Center',
    indoor: true,
    theme: 'center',
    tiles: INDOOR_TILES,
    fallback: '#',
    rows: [
      '################',
      '################',
      'p...cmm..ggc...p',
      '....cccccccc....',
      '............P...',
      '................',
      '................',
      '................',
      '.qggq......qggq.',
      '................',
      'g..............g',
      'gg.....EE.....gg',
    ],
    props: [
      { kind: 'mapPoster', x: 2, y: 1 },
      { kind: 'tv', x: 7, y: 1 },
      { kind: 'sideDesk', x: 9, y: 2 },
      { kind: 'roundTable', x: 2, y: 8 },
      { kind: 'roundTable', x: 12, y: 8 },
    ],
    emblem: { x: 8, y: 6 },
    chamfer: 2,
    signs: {
      ...Object.fromEntries([2, 3, 12, 13].map((x) => [`${x},8`, ['Bàn kính tròn. Có ai bỏ quên tờ tạp chí Pokémon trên bàn.']])),
    },
    entry: { x: 7, y: 10 },
    heal: { x: 7, y: 4, facing: 'up' },
  },

  // Poké Mart (14x10): quầy thu ngân chữ L bên trái có máy tính tiền, nhân viên đứng sau quầy (x 1, y 4, data/npcs.js),
  // thùng hàng chất trong góc; dọc tường sau là kệ hàng và tủ mát cửa kính, giữa phòng trải thảm xanh có hai quầy kệ trưng bày,
  // phía dưới bàn kính vuông kèm bốn ghế đẩu, chậu cây ở các góc, thảm cửa ra bên trái. Đồ đạc lớn vẽ theo props (gfx/props.js)
  mart: {
    name: 'Poké Mart',
    indoor: true,
    theme: 'pokeMart',
    tiles: INDOOR_TILES,
    fallback: '#',
    rows: [
      '##############',
      '##############',
      'gg..gggg.ggggp',
      '..c...........',
      '..c...........',
      'ccc...gg..gg..',
      '..............',
      '.......qggq...',
      '.......qggq...',
      'p..EE........p',
    ],
    props: [
      { kind: 'crates', x: 0, y: 2 },
      { kind: 'goodsShelf', x: 4, y: 2 },
      { kind: 'goodsShelf', x: 6, y: 2, alt: true },
      { kind: 'cooler', x: 9, y: 2 },
      { kind: 'cooler', x: 11, y: 2, alt: true },
      { kind: 'register', x: 2, y: 3 },
      { kind: 'displayRack', x: 6, y: 5 },
      { kind: 'displayRack', x: 10, y: 5, alt: true },
      { kind: 'glassTable', x: 8, y: 7 },
    ],
    carpet: { y1: 3, y2: 6 },
    signs: {
      ...Object.fromEntries([0, 1].map((x) => [`${x},2`, ['Thùng hàng mới nhập, chưa kịp xếp lên kệ.']])),
      ...Object.fromEntries([4, 5, 6, 7].map((x) => [`${x},2`, ['Kệ bày Poké Ball, thuốc hồi phục và đủ thứ đồ dùng cho chuyến đi.']])),
      ...Object.fromEntries([9, 10, 11, 12].map((x) => [`${x},2`, ['Tủ mát đầy nước uống: nước lọc, soda, nước chanh...']])),
      ...Object.fromEntries([6, 7, 10, 11].map((x) => [`${x},5`, ['Quầy trưng bày hàng mới về. Món nào cũng được bọc gọn gàng.']])),
      ...Object.fromEntries([7, 8].flatMap((y) => [8, 9].map((x) => [`${x},${y}`, ['Bàn kính cho khách ngồi nghỉ chân.']]))),
    },
    entry: { x: 3, y: 8 },
    exit: { to: 'route1', x: 12, y: 7 },
  },
};

// Pokémon Center / Poké Mart ở thị trấn khác: cùng nội thất, cửa ra dẫn về thị trấn đó
// (Thành phố Sông Nước có Trung tâm thương mại thay cho Poké Mart)
for (const n of [2, 3, 4, 5, 6, 7, 8, 9]) {
  MAP_DEFS[`center${n}`] = { ...MAP_DEFS.center };
  if (n !== 5) MAP_DEFS[`mart${n}`] = { ...MAP_DEFS.mart };
}
// Pokémon Center / Poké Mart trong 8 làng nhỏ trước các thành phố có gym (data/mapsVillages.js)
for (let n = 1; n <= 8; n++) {
  MAP_DEFS[`vcenter${n}`] = { ...MAP_DEFS.center };
  MAP_DEFS[`vmart${n}`] = { ...MAP_DEFS.mart };
}
Object.assign(MAP_DEFS, CHAPTER2_MAPS, CHAPTER3_MAPS, CHAPTER4_MAPS, CHAPTER5_MAPS, VILLAGE_MAPS, VILLAGE_AREAS_A, VILLAGE_AREAS_B, GYM_MAPS, SAFARI_MAPS);
// Nhà dân chưa có nội thất: dựng phòng và người ở (data/npcHouses.js), vài nhà vẫn khoá cửa
furnishHouses(MAP_DEFS);

// Cửa ra của mọi toà nhà: thảm trong nhà dẫn về ô ngay trước cửa ngoài thị trấn
for (const [id, def] of Object.entries(MAP_DEFS)) {
  for (const b of def.buildings ?? []) {
    if (b.to) MAP_DEFS[b.to].exit = { to: id, x: b.door.x, y: b.door.y + 1 };
  }
}

// Hoa lá trang trí: rải lác đác hoa (f) và bụi lá (h) trên ô cỏ thường của bản đồ ngoài trời, cố định theo toạ độ
// (lần nào chơi cũng như nhau). Chừa lối chuyển bản đồ, trước cửa nhà, quanh biển báo và đồ vật; bản đồ tuyết chỉ có bụi lá
// thưa. Bản đồ nào không muốn thì khai báo noDecor: true.
const decoHash = (x, y, seed) => {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function decorate(id, def) {
  if (def.indoor || def.cave || def.noDecor) return;
  const seed = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
  const keep = new Set();
  const around = (x, y, r) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) keep.add(`${x + dx},${y + dy}`);
  };
  for (const w of def.warps ?? []) around(w.x, w.y, 2);
  for (const b of def.buildings ?? []) around(b.door.x, b.door.y + 1, 1);
  for (const o of def.objects ?? []) around(o.x, o.y, 1);
  for (const key of Object.keys(def.signs ?? {})) around(...key.split(',').map(Number), 1);
  const [flowers, shrubs] = def.snow ? [0, 0.02] : [0.035, 0.06];
  def.rows = def.rows.map((row, y) => [...row].map((ch, x) => {
    if (ch !== '.' || keep.has(`${x},${y}`)) return ch;
    const h = decoHash(x, y, seed);
    return h < flowers ? 'f' : h < shrubs ? 'h' : ch;
  }).join(''));
}
for (const [id, def] of Object.entries(MAP_DEFS)) decorate(id, def);

class GameMap {
  constructor(id, def) {
    // areas / water: khu có Pokémon hoang dã
    Object.assign(this, { buildings: [], signs: {}, objects: [], areas: [], water: null, indoor: false }, def);
    // Vùng khí hậu quyết định thời tiết (gfx/ambience.js: CLIMATES): bản đồ tuyết là vùng tuyết, mặc định bình thường
    this.climate = def.climate ?? (def.snow ? 'snow' : 'normal');
    this.id = id;
    this.width = Math.max(...def.rows.map((r) => r.length));
    this.height = def.rows.length;
    // Cột đèn lồng và đèn đường đôi (Q): thắp sáng ban đêm (gfx/ambience.js)
    // Cột đèn lồng (l): hai đèn treo trên xà; trong nhà / hang thì chỉ là một ô đèn
    this.lanterns = def.indoor || def.cave
      ? def.rows.flatMap((r, y) => [...r].flatMap((ch, x) => (ch === 'l' ? [{ x, y }] : [])))
      : lanternPoleLights(def.rows);
    if (def.lanternGarlands) this.lanterns.push(...garlandLights(def.rows, def.buildings ?? []));
    if (!def.indoor && !def.cave) this.lanterns.push(...streetLampLights(def.rows));
  }

  // Ngoài bản đồ hoặc ký tự lạ thì coi như ô cản (cây / tường)
  tileAt(x, y) {
    const ch = this.rows[y]?.[x];
    return ch && this.tiles[ch] ? ch : this.fallback;
  }

  info(x, y) {
    const ch = this.tileAt(x, y);
    return this.cleared ? this.calmTiles()[ch] : this.tiles[ch];
  }

  // Gym đã có huy hiệu (cleared, WorldScene đặt khi vào gym / thắng thủ lĩnh): câu đố ngừng hoạt động.
  // Than hồng / xoáy nước thành ô cản, miệng lò tắt, hố coi như đã lấp, băng hết trơn, gió tắt (windy)
  calmTiles() {
    this.calm ??= Object.fromEntries(Object.entries(this.tiles).map(([ch, t]) => {
      const { trap, vent, hole, ice, push, ...rest } = t;
      if (trap) return [ch, { ...rest, solid: true }];
      if (hole) return [ch, { ...rest, solid: false }];
      if (push && !this.windy) return [ch, t];
      return [ch, rest];
    }));
    return this.calm;
  }

  buildingAt(x, y) {
    return this.buildings.find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) ?? null;
  }

  warpAt(x, y) {
    return this.warps?.find((w) => w.x === x && w.y === y) ?? null;
  }

  doorAt(x, y) {
    return this.buildings.find((b) => b.door.x === x && b.door.y === y) ?? null;
  }

  isSolid(x, y) {
    return Boolean(this.info(x, y).solid || this.buildingAt(x, y));
  }

  signAt(x, y) {
    return this.signs[`${x},${y}`] ?? null;
  }

  // Khu bụi cỏ chứa ô (x, y), hoặc null
  areaAt(x, y) {
    return this.areas.find(({ rect: [x1, y1, x2, y2] }) => x >= x1 && x <= x2 && y >= y1 && y <= y2) ?? null;
  }

  // Lối ra bị chặn khi chưa có huy hiệu (gates: [{ rect, badge }])
  gateAt(x, y) {
    return this.gates?.find(({ rect: [x1, y1, x2, y2] }) => x >= x1 && x <= x2 && y >= y1 && y <= y2) ?? null;
  }

  objectAt(x, y) {
    return this.objects.find((o) => o.x === x && o.y === y) ?? null;
  }

  // Ô dịch chuyển trong gym (pads: [{ x, y, tx, ty }])
  // clearedPads: ô dịch chuyển đổi đích khi gym đã có huy hiệu
  padAt(x, y) {
    const at = (p) => p.x === x && p.y === y;
    return (this.cleared && this.clearedPads?.find(at)) || this.pads?.find(at) || null;
  }
}

export const MAPS = Object.fromEntries(Object.entries(MAP_DEFS).map(([id, def]) => [id, new GameMap(id, def)]));

// Chơi mới: thức dậy cạnh giường trong phòng ngủ trên tầng 2
export const SPAWN = { map: 'home2f', x: 3, y: 8, facing: 'down' };
// Chỗ đứng khi tải bản lưu (Tiếp tục). Bản đồ trong bản lưu không còn (bản cũ): về điểm bắt đầu.
// Bản đồ trong nhà đã sửa (nhà cũ 1 tầng thành 2 tầng) mà chỗ đứng giờ là đồ đạc: về chỗ đứng ở cửa vào.
// Chỉ xét trong nhà: ngoài trời ô "cản" có thể là mặt nước khi đang lướt nước (WorldScene tự đặt lại khối nước / thú cưỡi)
// Bản đồ đã bỏ: bản lưu đang đứng trong đó thì ra chỗ cũ ngoài trời (nhà bà Tư ở Pallet giờ là vườn nhỏ bên hồ)
const REMOVED_MAPS = { palletHouse: { map: 'route1', x: 4, y: 16, facing: 'down' } };

export function resumePosition(position) {
  if (REMOVED_MAPS[position.map]) return { ...REMOVED_MAPS[position.map] };
  const map = MAPS[position.map];
  if (!map) return SPAWN;
  if (map.indoor && map.isSolid(position.x, position.y)) return map.entry ? { ...position, ...map.entry } : SPAWN;
  // Ngoài trời: bản đồ đã vẽ lại (vd Pallet thu nhỏ) mà chỗ đứng cũ giờ là cây / ngoài bản đồ thì về ô đi được gần nhất.
  // Đang lướt nước trên ô nước thì giữ nguyên.
  const swimming = ['surf', 'waterRide'].includes(position.vehicle) && map.tileAt(position.x, position.y) === 'w';
  if (!map.indoor && !swimming && map.isSolid(position.x, position.y)) {
    return { ...position, ...nearestOpen(map, position), vehicle: null, mount: null };
  }
  return position;
}

// Ô đi được (không cản, không phải lối chuyển bản đồ / bụi cỏ) gần (x, y) nhất
function nearestOpen(map, { x, y }) {
  let best = null;
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      if (map.isSolid(tx, ty) || map.warpAt(tx, ty) || map.info(tx, ty).encounter) continue;
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (!best || d < best.d) best = { x: tx, y: ty, d };
    }
  }
  return { x: best.x, y: best.y };
}

// Thua trận thì tỉnh dậy trong Pokémon Center, trước mặt Y tá Joy
export const HEAL_RESPAWN = { map: 'center', ...MAP_DEFS.center.heal, healer: 'Y tá Joy' };
// Chưa ghé Pokémon Center nào thì thua trận tỉnh dậy ở nhà, đứng trước sofa mẹ đang ngồi (story/chapter1.js: mom)
export const HOME_RESPAWN = { map: 'home', x: 7, y: 4, facing: 'down', healer: 'Mẹ' };

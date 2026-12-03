// 8 huy hiệu gym của vùng Sơn Thủy. Gym chưa mở thì chưa có thông tin (hiện ô trống trên bản đồ vùng).
// Đủ 8 huy hiệu mới được vào Liên minh thách đấu Tứ Thiên Vương.
import type { TypeId } from '../types/domain.ts';

export interface Badge {
  id: string;
  name: string;
  /** Tên thủ lĩnh gym */
  leader: string;
  type: TypeId;
  town: string;
  color: number;
}

export const BADGES: Badge[] = [
  { id: 'wind', name: 'Huy hiệu Cánh Gió', leader: 'Phong', type: 'flying', town: 'Thành phố Đồi Gió', color: 0x5ac8e8 },
  { id: 'grass', name: 'Huy hiệu Lá Mạ', leader: 'Thảo', type: 'grass', town: 'Thành phố Lúa Vàng', color: 0x68c040 },
  { id: 'electric', name: 'Huy hiệu Đèn Lồng', leader: 'Quang', type: 'electric', town: 'Thành phố Đèn Lồng', color: 0xf0c030 },
  { id: 'water', name: 'Huy hiệu Sóng Bạc', leader: 'Thủy', type: 'water', town: 'Thành phố Sông Nước', color: 0x3a8ae8 },
  { id: 'fire', name: 'Huy hiệu Lò Gốm', leader: 'Nung', type: 'fire', town: 'Thành phố Lò Gốm', color: 0xe8603a },
  { id: 'rock', name: 'Huy hiệu Thạch Sơn', leader: 'Sơn', type: 'rock', town: 'Thành phố Núi Đá', color: 0xa08860 },
  { id: 'psychic', name: 'Huy hiệu Liên Hoa', leader: 'Tâm', type: 'psychic', town: 'Thành phố Chùa Cổ', color: 0xe868b0 },
  { id: 'ice', name: 'Huy hiệu Băng Tuyết', leader: 'Tuyết', type: 'ice', town: 'Thành phố Sương Mù', color: 0x98d8f0 },
];

export const BADGE_COUNT = BADGES.length;

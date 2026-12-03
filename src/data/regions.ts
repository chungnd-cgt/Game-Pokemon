// Vùng (bản đồ lớn) của game. Pokémon nhớ vùng nơi được bắt (mon.region, ghi lúc bắt: game/state.ts addCaught); sau này
// mở thêm vùng mới thì thêm vào đây và đổi CURRENT_REGION theo nơi người chơi đang đứng
export interface Region {
  name: string;
}

export const REGIONS: Record<string, Region> = {
  sonthuy: { name: 'Sơn Thủy' },
};
export const CURRENT_REGION = 'sonthuy';
export const regionName = (id?: string | null): string => REGIONS[id ?? CURRENT_REGION]?.name ?? REGIONS[CURRENT_REGION].name;

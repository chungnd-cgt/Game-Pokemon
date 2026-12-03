// Nhật ký thông báo hệ thống (tab "Hệ thống" của khung góc phải dưới, ui/InfoPanel.ts): thời gian còn ở Khu Safari, giao
// dịch xong / bị từ chối, lời mời giao dịch, người chơi vào / rời bản đồ, tự dùng Repel... Chỉ giữ trong phiên chơi (không
// lưu), tối đa MAX dòng gần nhất. kind: 'info' | 'good' | 'warn' | 'trade' | 'player' (màu chữ)
export type SystemLogKind = 'info' | 'good' | 'warn' | 'trade' | 'player';
export interface SystemLogEntry {
  text: string;
  kind: SystemLogKind;
  /** Thời điểm (ms) */
  at: number;
}

const MAX = 50;
const entries: SystemLogEntry[] = [];
const listeners = new Set<(entry: SystemLogEntry) => void>();

export function logSystem(text: string, kind: SystemLogKind = 'info', at = Date.now()) {
  const entry: SystemLogEntry = { text, kind, at };
  entries.push(entry);
  if (entries.length > MAX) entries.shift();
  for (const fn of listeners) fn(entry);
  return entry;
}

export const systemLog = () => entries;
export const clearSystemLog = () => {
  entries.length = 0;
};

// Nghe dòng mới. Trả về hàm thôi nghe
export function onSystemLog(fn: (entry: SystemLogEntry) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// "11:07:16" theo giờ máy
export function timeLabel(at: number) {
  const d = new Date(at);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}

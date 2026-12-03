import { createClient } from '@supabase/supabase-js';
import type { StoredSave } from '../game/save.ts';
import type { PartnerOffer, TradeOffer } from '../game/trade.ts';

// Kiểu bảng / hàm SQL game dùng (supabase/*.sql). Chỉ khai báo phần game đọc / ghi; phải là type (không phải interface)
// để khớp ràng buộc của supabase-js
/** Giá trị cột jsonb */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
type NoRelations = [];
/** Lỗi supabase-js (AuthError, PostgrestError) hoặc lỗi ném ra lúc gọi (mất mạng...) */
export interface ErrorLike {
  code?: string;
  status?: number;
  message?: string;
}
type Fn<A, R> = { Args: A; Returns: R };

/** Dòng bảng saves (supabase/schema.sql). data: bản lưu (game/save.ts) kèm claim (mã phiên chơi: online/session.ts) */
export type SaveRow = {
  user_id: string;
  data: StoredSave & { claim?: string };
  version: number;
  play_time: number;
  updated_at: string;
};
/** Dòng bảng trades (supabase/trades.sql). Đề nghị (offer_a / offer_b) là jsonb: có thể thiếu mục */
export type TradeRow = {
  id: string;
  a: string;
  b: string;
  a_name: string;
  b_name: string;
  offer_a: PartnerOffer;
  offer_b: PartnerOffer;
  confirm_a: boolean;
  confirm_b: boolean;
  status: 'open' | 'done' | 'cancelled';
  applied_a: boolean;
  applied_b: boolean;
  created_at: string;
  updated_at: string;
  accepted: boolean;
  ready_a: boolean;
  ready_b: boolean;
  cancel_reason: string | null;
};
export type ProfileRow = { user_id: string; username: string; created_at: string };
export type PlayerSessionRow = { user_id: string; session_id: string; device: string; claimed_at: string };

export type Database = {
  public: {
    Tables: {
      saves: {
        Row: SaveRow;
        Insert: Partial<SaveRow> & { user_id: string; data: SaveRow['data'] };
        Update: Partial<SaveRow>;
        Relationships: NoRelations;
      };
      trades: { Row: TradeRow; Insert: Partial<TradeRow>; Update: Partial<TradeRow>; Relationships: NoRelations };
      profiles: { Row: ProfileRow; Insert: Partial<ProfileRow>; Update: Partial<ProfileRow>; Relationships: NoRelations };
      player_sessions: {
        Row: PlayerSessionRow;
        Insert: Partial<PlayerSessionRow>;
        Update: Partial<PlayerSessionRow>;
        Relationships: NoRelations;
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      device_check: Fn<{ p_device_token: string | null; p_device: string }, string>;
      claim_session: Fn<{ p_session: string; p_previous: string | null; p_device: string }, string>;
      server_now: Fn<Record<string, never>, string>;
      log_client_error: Fn<{ p_kind: string; p_message: string; p_stack: string | null; p_context: Record<string, unknown> }, undefined>;
      player_names: Fn<{ p_ids: string[] }, { user_id: string; username: string | null }[]>;
      username_available: Fn<{ p_name: string }, 'ok' | 'taken' | 'invalid'>;
      login_email: Fn<{ p_name: string; p_password: string }, string | null>;
      email_allowed: Fn<{ p_email: string }, boolean>;
      trade_open: Fn<{ p_partner: string; p_name: string }, string>;
      trade_accept: Fn<{ p_id: string; p_name: string }, undefined>;
      trade_cancel: Fn<{ p_id: string; p_reason?: string | null }, undefined>;
      trade_set_offer: Fn<{ p_id: string; p_offer: TradeOffer }, undefined>;
      trade_ready: Fn<{ p_id: string; p_seen: PartnerOffer | undefined }, string>;
      trade_confirm: Fn<{ p_id: string }, string>;
      trade_mark_applied: Fn<{ p_id: string }, undefined>;
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
export type DbFunctions = Database['public']['Functions'];

// Kết nối Supabase (đăng nhập + bản lưu trên mạng). URL và khoá công khai lấy từ .env.local (xem .env.example)
const URL: string | undefined = import.meta.env.VITE_SUPABASE_URL;
const KEY: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Link trong email (xác nhận đăng ký, đặt lại mật khẩu) mở game kèm thông tin sau dấu # (hoặc ?). Đọc trước khi supabase-js
// xử lý và xoá khỏi thanh địa chỉ: biết là đang đặt lại mật khẩu, hoặc link đã hết hạn / dùng rồi
function readLink() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const [k, v] of new URLSearchParams(location.search)) if (!params.has(k)) params.set(k, v);
  return {
    recovery: params.get('type') === 'recovery',
    errorCode: params.get('error_code') ?? (params.get('error') ? 'unknown' : null),
  };
}
export const emailLink = readLink();

// Bỏ thông tin lỗi của link khỏi thanh địa chỉ (đã đọc rồi), để tải lại trang không báo lại
export function clearLinkError() {
  if (!emailLink.errorCode) return;
  history.replaceState(null, '', location.pathname);
}

// Phiên đăng nhập chỉ cất trong sessionStorage: đóng tab / trình duyệt rồi mở lại game là phải đăng nhập lại (tải lại trang
// trong cùng tab thì vẫn còn, văng game bấm F5 không phải đăng nhập). Chỉ nhớ tên đăng nhập lần trước để điền sẵn
const LOGIN_KEY = 'pokemon-demo-last-login';
const safe = <T, F = null>(fn: () => T, fallback: F = null as F): T | F => {
  try {
    return fn();
  } catch {
    return fallback; // trình duyệt chặn localStorage / sessionStorage
  }
};
export const lastLogin = () => safe(() => localStorage.getItem(LOGIN_KEY) ?? '', '');
export function setLastLogin(name: string | null | undefined) {
  safe(() => (name ? localStorage.setItem(LOGIN_KEY, name) : localStorage.removeItem(LOGIN_KEY)));
}

// Bản cũ có "Ghi nhớ đăng nhập" cất phiên trong localStorage: xoá đi để lần mở này cũng phải đăng nhập lại
safe(() => {
  localStorage.removeItem('pokemon-demo-remember');
  localStorage.removeItem('pokemon-demo-last-email'); // bản cũ nhớ email (giờ nhớ tên đăng nhập)
  for (const k of Object.keys(localStorage)) if (/^sb-.*-auth-token/.test(k)) localStorage.removeItem(k);
});

// Kiểu Storage: setItem / removeItem bị chặn thì trả null, supabase-js bỏ qua giá trị trả về
const sessionStore: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = {
  getItem: (k: string) => safe(() => sessionStorage.getItem(k)),
  setItem: (k: string, v: string) => safe(() => sessionStorage.setItem(k, v)),
  removeItem: (k: string) => safe(() => sessionStorage.removeItem(k)),
};

export const supabase = URL && KEY
  ? createClient<Database>(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: sessionStore },
  })
  : null;

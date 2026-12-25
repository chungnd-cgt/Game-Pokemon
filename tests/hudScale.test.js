import { test } from 'vitest';
import assert from 'node:assert/strict';
import { HUD_MIN_WIDTH, hudScaleFor, windowScaleFor } from '../src/game/display.ts';

// Cỡ giao diện trên bản đồ (Cài đặt → Chung): game cao 720 rồi thu cho vừa màn hình
test('cỡ giao diện Tự động: màn hình càng thấp giao diện càng to, tối đa 150%; màn hình cao thì giữ cỡ điểm ảnh thật', () => {
  assert.equal(hudScaleFor(1600, 900, 0), 0.7, 'máy tính 900px: thu lại, không phình theo bản đồ');
  assert.equal(hudScaleFor(1920, 1080, 0), 0.55, 'máy tính 1080px');
  assert.equal(hudScaleFor(1680, 2160, 0), 0.45, 'màn hình 4K: nhỏ nhất 45%');
  assert.equal(hudScaleFor(1600, 720, 0), 0.85);
  assert.equal(hudScaleFor(1600, 612, 0), 1, 'hai nhánh gặp nhau ở 85%');
  assert.equal(hudScaleFor(1558, 390, 0), 1.3, 'điện thoại ngang ~390px');
  assert.equal(hudScaleFor(1680, 300, 0), 1.5, 'màn hình rất thấp: tối đa 150%');
});

test('cỡ giao diện chọn tay; bề ngang hẹp thì giảm cho thanh phím tắt và khung nhiệm vụ không chồng nhau', () => {
  assert.equal(hudScaleFor(1600, 900, 1.3), 1.3);
  assert.equal(hudScaleFor(1600, 390, 1), 1, 'chọn 100% thì giữ 100% dù màn hình thấp');
  assert.equal(hudScaleFor(960, 400, 1.5), 960 / HUD_MIN_WIDTH, 'khung 4:3 / điện thoại dọc');
  assert.equal(hudScaleFor(1600, 900, 7), 1, 'giá trị lạ: 100%');
});

test('cửa sổ nổi: màn hình cao thì thu về cỡ điểm ảnh thật, thấp thì giữ nguyên', () => {
  assert.equal(windowScaleFor(1080), 0.65);
  assert.equal(windowScaleFor(900), 0.8);
  assert.equal(windowScaleFor(720), 1);
  assert.equal(windowScaleFor(390), 1);
});

test('máy tính có phóng to màn hình (Windows 125%, Retina): cỡ theo điểm ảnh thật, chữ không nhỏ quá', () => {
  // Màn hình 1920x1080 phóng to 125%: game hiện cao ~860px CSS = 1075 điểm ảnh thật -> gọn như màn hình 1080 không phóng to
  assert.equal(windowScaleFor(860, 1.25), 0.65);
  assert.equal(windowScaleFor(860, 1), 0.85, 'không phóng to: như cũ');
  assert.equal(hudScaleFor(1600, 860, 0, 1.25), 0.55);
  assert.equal(hudScaleFor(1600, 860, 0, 1), 0.7);
  // Retina cửa sổ thấp: không thu quá MIN_CSS (chữ ~9px CSS)
  assert.equal(windowScaleFor(600, 2), 0.7);
  assert.equal(hudScaleFor(1600, 600, 0, 2), 0.7);
});

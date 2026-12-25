import type Phaser from 'phaser';

// Nền ô tròn chứa hình Pokémon: hình Poké Ball mờ (nửa trên sáng hơn, vạch ngang giữa, nút tròn ở tâm), như ô đội hình
// trong game gốc. Dùng chung cho cột đội hình (ui/PartyPanel.ts) và cửa sổ chọn Pokémon (WorldScene.pickMonBar).
// Vẽ vào Graphics g đã tô nền tối, tâm (x, y), bán kính r; alpha: độ đậm của nét
export function drawBallBack(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, alpha = 0.1): Phaser.GameObjects.Graphics {
  const band = Math.max(2, r * 0.09);
  const button = r * 0.3;
  // Nửa trên sáng hơn
  g.fillStyle(0xffffff, alpha * 0.55);
  g.slice(x, y, r * 0.92, Math.PI, 0, false);
  g.fillPath();
  // Vạch ngang giữa
  g.fillStyle(0xffffff, alpha * 1.1);
  g.fillRect(x - r * 0.92, y - band / 2, r * 0.92 - button, band);
  g.fillRect(x + button, y - band / 2, r * 0.92 - button, band);
  // Nút ở tâm: vòng ngoài + chấm trong
  g.lineStyle(band, 0xffffff, alpha * 1.1);
  g.strokeCircle(x, y, button);
  g.fillStyle(0xffffff, alpha * 0.7);
  g.fillCircle(x, y, button * 0.45);
  return g;
}

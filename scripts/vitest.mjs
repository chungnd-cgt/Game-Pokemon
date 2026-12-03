// Chạy Vitest (npm test). Trên Windows, mở thư mục bằng ổ đĩa chữ thường (c:\FE\... như VS Code hay làm) thì Vitest nạp
// module 'vitest' hai lần (c:/ và C:/) và mọi test báo "failed to find the current suite". Chạy Vitest trong tiến trình
// con với thư mục làm việc viết hoa ký tự ổ đĩa là hết. Tham số dòng lệnh chuyển nguyên cho Vitest: npm test -- tests/pallet.test.js
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const cli = fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url)).replace(/^[a-z]:/, (d) => d.toUpperCase());
const args = process.argv.slice(2);
const { status } = spawnSync(process.execPath, [cli, ...(args.length && !args[0].startsWith('-') && args[0] !== 'run' ? ['run', ...args] : args.length ? args : ['run'])], {
  cwd,
  stdio: 'inherit',
});
process.exit(status ?? 1);

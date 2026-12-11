# Pokémon Aurora Online

Bản demo game Pokémon 2D chạy trên trình duyệt (chạy local), lấy cảm hứng từ Pokémon Revolution Online.
Viết bằng [Phaser 3](https://phaser.io) + [Vite](https://vite.dev).

## Chạy game

Cần cài [Node.js](https://nodejs.org) 20.19 trở lên (hoặc 22.12 trở lên).

```bash
npm install      # chỉ cần chạy lần đầu
npm run dev      # mở http://localhost:5173 trên trình duyệt
```

Sửa code xong, trình duyệt tự tải lại.

## Tài khoản & bản lưu trên mạng (Supabase)

Phải đăng nhập mới chơi được. Mỗi tài khoản đúng **1 bản lưu**, nằm trên [Supabase](https://supabase.com) nên đổi máy /
trình duyệt vẫn chơi tiếp được.

**Cài đặt lần đầu** (người làm game, một lần cho mỗi project Supabase):

1. Tạo project Supabase. Authentication → Sign In / Providers → **Email**: bật. "Confirm email" bật thì người chơi phải nhập
   mã 6 số trong email mới đăng nhập được. Dịch vụ gửi mail có sẵn của Supabase chỉ gửi được rất ít mail (và chỉ tới email thành
   viên project); cho người khác chơi thì cấu hình **SMTP riêng** (xem mục *Gửi email (SMTP)* bên dưới).
2. Authentication → URL Configuration: **Site URL** = địa chỉ game (chạy dev: `http://localhost:5173`); thêm địa chỉ thật vào
   **Redirect URLs** khi deploy. Link trong email (xác nhận, đặt lại mật khẩu) mở lại đúng địa chỉ này.
3. SQL Editor: lần lượt dán toàn bộ từng file rồi **Run** (theo đúng thứ tự; chạy lại nhiều lần không sao, sửa file thì chạy lại):
   1. [`supabase/schema.sql`](supabase/schema.sql): bảng `saves` (bản lưu), RLS: mỗi người chỉ đọc / ghi được bản lưu của mình.
   2. [`supabase/trades.sql`](supabase/trades.sql): giao dịch giữa người chơi.
   3. [`supabase/anticheat.sql`](supabase/anticheat.sql): chống gian lận bản lưu (tự sinh: `npm run gen:anticheat`).
   4. [`supabase/realtime.sql`](supabase/realtime.sql): kênh Realtime riêng tư, rồi Project Settings → Realtime → Realtime
      Settings: **tắt "Allow public access"**. Game mở kênh ở chế độ riêng tư nên thiếu bước này thì không thấy nhau / giao dịch.
   5. [`supabase/errors.sql`](supabase/errors.sql): nhật ký lỗi JavaScript của người chơi (xem *Nhật ký lỗi* bên dưới).
   6. [`supabase/sessions.sql`](supabase/sessions.sql): mỗi tài khoản chỉ chơi ở một nơi cùng lúc (xem *Một nơi chơi* bên dưới).
   7. [`supabase/usernames.sql`](supabase/usernames.sql): tên đăng nhập (xem *Tên đăng nhập* bên dưới). Thiếu file này thì
      không đăng ký / đăng nhập được.
   8. [`supabase/safari.sql`](supabase/safari.sql): giờ máy chủ cho vé Khu Safari (xem *Khu Safari* bên dưới). Thiếu file này
      thì không mua được vé Safari.
4. Chép `.env.example` thành `.env.local`, điền **Project URL** và khoá **anon / publishable** (Project Settings → API Keys).
   Không bao giờ dùng khoá secret / service_role trong game. `.env.local` không được đưa lên git.

**Luồng chơi:** mở game → **màn đăng nhập riêng** (`src/ui/AuthPanel.ts`, HTML che kín game): logo + ảnh minh hoạ +
nền lấy từ [`src/assets/login/`](src/assets/login/README.md) (thiếu ảnh thì dùng mặc định), khung nhập, nút Đăng nhập /
Đăng ký ngay dưới, nút Cài đặt ở góc (mở đúng bảng Cài đặt trong game, bỏ nút Đổi diện mạo vì chưa có nhân vật). Đăng ký
nhập **tên đăng nhập + email + mật khẩu** (2 lần); đăng nhập bằng **tên đăng nhập + mật khẩu** (gõ email thay cho tên cũng được); quên mật khẩu thì nhập email.
Đăng nhập xong vào game luôn: tài khoản có bản lưu thì chơi tiếp, chưa có thì chọn diện mạo nhân vật rồi chơi mới (không còn menu Tiếp tục / Chơi
mới / Xoá dữ liệu). **Đăng ký** khi bật "Confirm email": email gửi **mã 6 số**, nhập ngay trên màn đăng ký (ô tự sang ô sau, dán / điện thoại tự
điền mã được, đủ 6 số tự gửi) → vào game luôn. **Quên mật khẩu**: nhập email → nhập mã 6 số trong email → đặt mật khẩu mới → vào
game. Tất cả trong cùng tab, không mở tab mới. Nút "Gửi lại mã" chờ 60 giây giữa hai lần gửi (giới hạn của Supabase). Đăng
nhập mà email chưa xác nhận thì có nút gửi mã xác nhận. (Email kiểu cũ có link, gửi trước khi đổi mẫu, vẫn dùng được: bấm
link thì game mở ở tab mới.) Bản lưu cũ trên máy từ
trước khi có tài khoản (khoá chung `pokemon-demo-save-v1`) không dùng nữa: đăng nhập xong là tự xoá. **Đăng xuất**: Cài đặt → Chung.
Mỗi lần mở game (đóng tab / trình duyệt rồi mở lại) đều phải **đăng nhập lại**; tên đăng nhập lần trước được điền sẵn. Phiên
đăng nhập chỉ cất trong sessionStorage (`src/online/supabase.ts`) nên tải lại trang trong cùng tab (vd văng game bấm F5) thì
vẫn còn.

**Tên đăng nhập** (`src/online/username.ts`, [`supabase/usernames.sql`](supabase/usernames.sql)): bỏ khoảng trắng 2 đầu; 1-18
ký tự; chỉ chữ cái không dấu và số (khoảng trắng, chữ có dấu, biểu tượng... tính là ký tự đặc biệt; sai thì báo chung "Tên đăng
nhập chứa 1-18 ký tự (không ký tự đặc biệt)"; biểu tượng / emoji gõ hay dán vào ô thì bị bỏ, không hiện); chữ cái đầu tự viết
hoa (gõ `chung` thành `Chung`). Chuyển giữa Đăng nhập / Đăng ký / Quên mật khẩu thì form được làm mới. Không trùng tên, không phân biệt hoa thường (`Chung` và `chung` là một; đăng nhập gõ hoa thường thế nào cũng được);
email cũng không trùng (Supabase chặn). Tên lưu ở bảng `profiles` khi tạo tài khoản (trigger trên `auth.users`, trùng / sai
quy tắc thì huỷ đăng ký); tài khoản không xác nhận email sau 1 ngày thì tên được nhả ra. Supabase chỉ đăng nhập được bằng
email, nên game gọi `login_email(tên, mật khẩu)`: hàm kiểm tra mật khẩu ngay trong database, đúng thì trả về email để đăng nhập
Supabase như thường, sai tên hay sai mật khẩu đều chỉ báo chung "sai tên đăng nhập hoặc mật khẩu" (người lạ không lấy được email
từ tên). Chống dò mật khẩu mà người lạ không khoá được tài khoản người khác: sai 10 lần / 15 phút với một tên từ một IP thì
khoá tên đó với IP đó (kẻ dò tự khoá mình); một IP sai 30 lần / 15 phút (nhiều tên) thì khoá IP đó; một tên bị sai 30 lần / giờ
từ mọi IP thì khoá tên đó (lưới cuối, vì IP trong header `x-forwarded-for` giả được). Khi tên bị khoá, chủ tài khoản vẫn vào được
bằng **email + mật khẩu** (đi thẳng qua Supabase Auth, giới hạn theo IP thật) hoặc Quên mật khẩu. Tên đăng nhập cũng là **tên nhân vật** trong game (không có màn đặt tên;
đọc từ bảng `profiles` nên người chơi không tự đổi được; bản lưu có tên khác thì đổi theo tên đăng nhập).
Tài khoản tạo trước khi có tên đăng nhập (hoặc tạo trong Dashboard) không có tên nên không đăng nhập được: xoá đi rồi đăng ký lại.

**Lưu game** vẫn như cũ (tự lưu vào máy mỗi 30 giây, sau mỗi sự kiện, mỗi lượt đánh, khi rời tab...), rồi
`src/online/cloudSave.ts` gửi bản mới nhất lên Supabase 30 giây sau lần lưu (các lần lưu trong lúc chờ gộp làm một; lỗi mạng
thì 60 giây sau thử lại), và gửi ngay khi ẩn / đóng tab hoặc khi game lưu lúc tab đang ẩn. **Thoát game** (ẩn / đóng tab, đăng
xuất) mà gửi lên xong thì **bản trên máy bị xoá** (trên mạng đã đủ); gửi chưa được (mất mạng, trình duyệt tắt trước khi gửi
xong) thì giữ lại, lần mở game sau thấy còn thay đổi chưa gửi thì dùng bản trên máy và gửi lên. Bảng `saves` có cột `version`
tự tăng, ghi lên kèm điều kiện đúng version: không bao giờ ghi đè bản mới hơn.

**Một nơi chơi** (`src/online/session.ts`, [`supabase/sessions.sql`](supabase/sessions.sql)): mỗi tài khoản chỉ chơi ở một
thiết bị, một tab cùng lúc; nơi **vào sau** được chơi. Đăng nhập ở thiết bị khác thì thiết bị cũ (trong vòng 20 giây, hoặc ngay
khi quay lại tab) dừng game, hiện bảng "Đã dừng game" với nút Đăng nhập lại; phiên đăng nhập ở thiết bị cũ bị thu hồi. Nhân bản
tab (tab mới mang theo phiên đăng nhập) thì tab cũ dừng ngay. Tải lại trang chỉ vào lại được khi tab đó vẫn đang giữ quyền, không
thì phải đăng nhập lại. Máy chủ chỉ nhận bản lưu mang mã phiên đang giữ quyền, nên nơi bị dừng không ghi đè được tiến độ;
phần chơi ở nơi bị dừng mà chưa kịp gửi lên (tối đa ~30 giây) bị bỏ.

### Gửi email (SMTP)

Authentication → Emails → **SMTP Settings** → Enable custom SMTP:

- **Thử nhanh, chưa có tên miền: Gmail** (khoảng 500 mail/ngày). Bật xác minh 2 bước cho tài khoản Google → tạo
  **Mật khẩu ứng dụng** (myaccount.google.com → Bảo mật → Mật khẩu ứng dụng). Host `smtp.gmail.com`, Port `465`,
  Username = địa chỉ Gmail, Password = mật khẩu ứng dụng 16 ký tự, Sender email = địa chỉ Gmail đó, Sender name tuỳ ý.
- **Chạy thật: Resend** (gói miễn phí 3.000 mail/tháng), cần tên miền riêng (không dùng được `*.vercel.app`): xác minh tên
  miền trong Resend → tạo API key. Host `smtp.resend.com`, Port `465`, Username `resend`, Password = API key, Sender email
  `noreply@<tên miền>`.

Sau đó: Authentication → **Rate Limits** → tăng "Rate limit for sending emails" (mặc định 30 mail/giờ khi dùng SMTP riêng).
Mẫu email tiếng Việt (gửi **mã 6 số** `{{ .Token }}`, không có link): Authentication → Emails → Templates, dán
[`confirm-signup.html`](supabase/email-templates/confirm-signup.html) (Confirm signup),
[`reset-password.html`](supabase/email-templates/reset-password.html) (Reset Password) và
[`device-code.html`](supabase/email-templates/device-code.html) (Magic Link). **Bắt buộc**: mẫu mặc định của Supabase chỉ có
link, không có mã, game không có ô nào để dùng link đó. Chỉ sửa được mẫu khi đã bật SMTP riêng. Độ dài mã: Authentication →
Providers → Email → "Email OTP Length" phải là **6** (game có 6 ô).

### Chặn email rác

Đăng ký bằng email tạm thời / dùng một lần (mailinator, 10minutemail, yopmail, temp-mail...) thì game báo **"Email không hợp
lệ."** Danh sách tên miền nằm trong bảng `blocked_email_domains` (`supabase/usernames.sql`, có sẵn khoảng 100 tên miền phổ
biến), chặn cả tên miền con. Máy chủ chặn ngay khi tạo tài khoản (trigger trên `auth.users`, gọi thẳng Supabase Auth cũng không
lách được); game hỏi trước (`email_allowed`) để báo đúng câu. Tài khoản đã có từ trước không bị ảnh hưởng. Thêm / bỏ trong SQL
Editor, không cần build lại game:

```sql
insert into public.blocked_email_domains (domain) values ('ten-mien-rac.com') on conflict do nothing;
delete from public.blocked_email_domains where domain = 'ten-mien-rac.com';
```

### Xác nhận thiết bị mới (mã qua email)

Lần đầu đăng nhập trên một thiết bị (trình duyệt), game gửi **mã 6 số** tới email của tài khoản; nhập đúng thì thiết bị đó
được nhớ, lần sau không hỏi nữa. Máy chủ chặn theo phiên đăng nhập (`supabase/schema.sql`: `session_trusted`): phiên chưa xác
nhận thì không đọc / ghi bản lưu, không giao dịch, không giành quyền chơi, không vào kênh Realtime. Nên người biết mật khẩu
(kể cả biết email) mà không vào được hộp thư thì cũng không làm gì được; chủ tài khoản nhận mã lạ là biết có người dò được mật
khẩu. Nhập mã xác nhận đăng ký / đặt lại mật khẩu cũng tính là đã xác nhận thiết bị (không phải nhập mã thêm).

**Mặc định TẮT.** Cần gửi được mail tới mọi người chơi (dịch vụ có sẵn của Supabase chỉ gửi tới thành viên project), nên bật
theo thứ tự:
1. SMTP riêng: **Gmail là đủ, không cần tên miền** (mục *Gửi email (SMTP)* ở trên).
2. Authentication → Emails → Templates → **Magic Link**: dán [`device-code.html`](supabase/email-templates/device-code.html)
   (mẫu có mã `{{ .Token }}`; mẫu mặc định chỉ có link, game không dùng được).
3. Authentication → URL Configuration: **Site URL** = `https://pokemonaurora.vercel.app`, thêm vào **Redirect URLs**.
4. Thử: đăng ký một tài khoản bằng email ngoài project, nhận được mail.
5. SQL Editor: `update public.app_settings set value = 'true' where key = 'require_device_verification';`
   (SMTP hỏng, người chơi không nhận được mã thì đổi lại `'false'` để mở cho mọi người vào tạm).

Xem thiết bị đã nhớ: bảng `trusted_devices` (chỉ giữ SHA-256 của mã thiết bị). Xoá dòng của một tài khoản = bắt xác nhận lại
trên mọi thiết bị (vd sau khi đổi mật khẩu vì bị lộ). Xoá dữ liệu trình duyệt thì thiết bị đó phải xác nhận lại.

### Bảo mật, chống gian lận, giữ project hoạt động

- **Khoá:** khoá anon / publishable nằm trong code game là bình thường (ai mở trang cũng thấy), an toàn nhờ RLS: mỗi người chỉ
  đọc / ghi được dữ liệu của mình, mọi thay đổi giao dịch đi qua hàm SQL tự kiểm tra. Mật khẩu do Supabase băm (bcrypt), game
  không giữ. Khoá secret / service_role không bao giờ có trong game; `.env.local` không lên git.
- **Content-Security-Policy** (bản build, thẻ meta do `vite.config.js` chèn): chỉ chạy script của game, chỉ kết nối tới
  Supabase của dự án. Lỡ có chỗ chèn được HTML / script lạ thì cũng không chạy được script ngoài, không gửi phiên đăng nhập đi
  nơi khác. Bản dev không gắn; thử khi chạy dev: `CSP_DEV=1 npm run dev` (vi phạm hiện trong Console của trình duyệt).
- **Chống gian lận** (`supabase/anticheat.sql`): mỗi lần bản lưu được gửi lên, máy chủ kiểm tra. Dữ liệu không thể có (loài lạ,
  cấp ngoài 1–100, thiếu IV / IV / EV quá giới hạn, thiếu HP, đồ quá 999, đội quá 6, Pokémon cầm đồ game không có / vật phẩm
  quan trọng / TM...) thì **không ghi** (giữ bản cũ trên mạng). Đáng ngờ (chỉ số thiếu / không khớp công thức của game, tài sản —
  tiền + giá mua của đồ trong túi và đồ Pokémon đang cầm — / số Pokémon / cấp
  / shiny / Master Ball tăng vọt so với thời gian chơi thêm; đã nhận giao dịch mà vẫn giữ Pokémon / tiền / đồ đã đưa đi) thì
  vẫn ghi nhưng **khoá giao dịch** tài khoản. Tiền và đồ tính chung nên mua / bán ở Poké Mart không bị tính là tăng vọt.
  "Tăng vọt" so với một mốc giữ 10 phút (bảng
  `save_baseline`), thời gian chơi thêm tính theo đồng hồ máy chủ. Thêm **mốc ngày** dời mỗi 24 giờ: tài sản tăng quá **1.000.000₽ trong
  một mốc ngày** cũng là đáng ngờ (`wealth_day`), nên cộng lén từng chút mỗi 10 phút không lọt quá 1 triệu một ngày (người chơi thật
  kiếm nhiều nhất khoảng 660.000₽ / ngày; tiền nhận qua giao dịch không tính); người chơi không xoá được bản lưu, bản lưu đầu tiên so với
  bản rỗng. Nhật ký: bảng `save_flags`; mở khoá:
  `update public.player_status set trade_blocked = false where user_id = '<uuid>';`. Tài khoản dùng cheat "Chung" sẽ bị khoá giao dịch
  (lần lưu nào cũng bị khoá lại): tài khoản test thì thêm vào bảng `trade_exempt` (`supabase/trades.sql`) để giao dịch được dù bị khoá.
  Không chặn được 100%: muốn chặn hẳn thì trận đấu / bắt Pokémon phải chạy trên máy chủ.
- **Realtime riêng tư** (`supabase/realtime.sql`): chỉ người đã đăng nhập vào được kênh bản đồ, chỉ hai người trong giao dịch
  vào được kênh giao dịch. Tin nhắn Realtime được gom: đứng một mình trên bản đồ thì không gửi tin bước đi, có người khác thì
  mỗi người đang đi gửi tối đa ~2 tin / giây, mỗi tin kèm các ô vừa đi qua để bên nhận đi lại đúng đường (người khác thấy mình
  đi chậm hơn thực tế khoảng nửa giây). Gói miễn phí giới hạn số tin mỗi tháng / mỗi giây, và mỗi người nhận tính một tin.
  Supabase Realtime không cho máy chủ kiểm tra từng tin, nên những gì người khác gửi đều coi là giả được: **tên** người khác
  lấy từ máy chủ (`player_names`, `src/online/playerNames.ts`), **lời mời giao dịch** chỉ hiện khi đối chiếu đúng dòng giao
  dịch trên máy chủ (`verifyInvite`), tin bước đi / Pokémon đi theo được làm sạch trước khi dùng (`src/game/remotePlayer.ts`).
  Còn lại: người gian lận vẫn làm nhân vật của người khác "nhảy chỗ" trên màn hình người thứ ba (chỉ là hình, không ảnh hưởng
  dữ liệu); chặn hẳn phải chuyển tin bước đi sang gửi qua máy chủ.
- **Giữ project không bị tạm dừng** (gói miễn phí tạm dừng sau 7 ngày không hoạt động): GitHub Action
  [`.github/workflows/supabase-keepalive.yml`](.github/workflows/supabase-keepalive.yml) cứ 3 ngày gọi Supabase một lần. Cần thêm
  2 secret trong GitHub (Settings → Secrets and variables → Actions): `SUPABASE_URL`, `SUPABASE_ANON_KEY`.

### Nhật ký lỗi

Bản build (không phải lúc chạy dev) gửi lỗi JavaScript của người chơi lên bảng `client_errors` (`src/online/errorLog.ts`,
[`supabase/errors.sql`](supabase/errors.sql)): lỗi không ai bắt, promise bị từ chối và các lỗi game tự bắt rồi ghi
`console.error` (lỗi sự kiện, lỗi trận đấu...), kèm cảnh / bản đồ đang chơi, trình duyệt, cỡ màn hình. Email, token và tham số
trên đường dẫn bị xoá khỏi nội dung trước khi gửi.

- **Xem lỗi:** Dashboard → Table Editor → `client_errors`, hoặc SQL Editor: `select * from public.client_errors_summary;`
  (gộp theo nội dung: số lần, số người gặp, lần cuối, stack). Người chơi chỉ gửi được, không ai đọc được qua API.
- **Chống spam:** mỗi phiên chơi gửi tối đa 10 lỗi khác nhau; máy chủ gộp lỗi lặp lại (cùng người, cùng nội dung trong 1 giờ chỉ
  tăng số lần), mỗi người tối đa 30 dòng / giờ, người đã đăng nhập chung nhau 2.000 dòng / giờ; người chưa đăng nhập mỗi IP 10
  dòng / giờ, chung nhau 200 dòng / giờ (tính riêng nên khách spam không chặn được lỗi của người đang chơi; IP chỉ lưu dạng băm,
  chỉ cho khách); lỗi cũ hơn 30 ngày tự xoá.

### Kiểm thử

- `npm test`: luật game, bản lưu, giao dịch... và cả các file SQL chạy trên Postgres thật (PGlite chạy trong Node,
  `tests/sql.test.js`: giao dịch, giới hạn lời mời, chống gian lận, Realtime riêng tư, nhật ký lỗi, một nơi chơi).
  Chạy bằng Vitest (dùng chung cấu hình Vite nên đọc được file `.ts`, bản đồ Tiled); một file: `npm test -- tests/pallet.test.js`.
- `npm run typecheck`: kiểm tra kiểu TypeScript (`npm run build` chạy bước này trước, có lỗi kiểu thì không build).
- `npm run e2e`: mở game trong trình duyệt thật (Playwright, Chromium; lần đầu: `npx playwright install chromium`) ở 3 cỡ màn hình
  (máy tính, điện thoại ngang / dọc), vào bản đồ bằng chế độ test (`?e2e=<bản đồ>`, chỉ có khi chạy dev: không đăng nhập, không
  mạng, đội hình mẫu), mở các bảng (túi đồ, chọn Pokémon, Cài đặt, Thẻ HLV, tiến hoá, nhà dân, trận đấu, cần gạt, cỡ giao diện
  100% / 150%) và chụp ảnh vào `test-results/screens/`; trang có lỗi JavaScript thì test hỏng.

## Người chơi khác trên bản đồ

Người chơi cùng đứng ở một bản đồ thấy nhau (`src/scenes/worldPlayers.ts`, kênh Supabase Realtime `map-<id>` trong
`src/online/presence.ts`): đúng diện mạo, tên hiện trên đầu, thấy nhau đi lại (mỗi bước gửi một tin, đứng yên thì cập nhật
chỗ đứng cho người vào sau), thấy cả **Pokémon đi theo** (con đầu đội) của người đó bước sau lưng. Trên đầu có tag
**⚔ Đang đấu** khi người đó đang trong trận, **z z Z** khi AFK (không bấm phím / chạm gì 1 phút, hoặc đang ở tab khác).
Người chơi khác không chặn đường. Chọn một người: **chuột phải** (máy tính) hoặc **chạm đúp**
(điện thoại; nhấn đúp chuột trái cũng được) → menu nhỏ:

- **Xem chi tiết:** thẻ Huấn luyện viên rút gọn của người đó: tên, thời gian chơi, ngày bắt đầu và hình nhân vật. Không hiện
  huy hiệu, tiền, Pokédex, số Pokémon (người khác xem thẻ của mình cũng vậy).
- **Giao dịch:** gửi lời mời (xem mục dưới).

## Giao dịch giữa người chơi

Trao đổi **Pokémon, vật phẩm (kể cả quả mọng) và tiền** với người chơi khác. Cài đặt: chạy
[`supabase/trades.sql`](supabase/trades.sql) trong SQL Editor (sau `schema.sql`; đã chạy bản cũ thì chạy lại, file tự nâng cấp).

- **Điều kiện:** tạm thời **không cần huy hiệu** (`TRADE_MIN_BADGES` trong `src/game/trade.ts` và `trade_min_badges()` trong
  `supabase/trades.sql`, đang là 0), và chỉ giao dịch được **trong Pokémon Center** (chọn người chơi trong cùng
  Pokémon Center → Giao dịch). NPC **Quầy giao dịch** cạnh y tá Joy hướng dẫn cách làm.
- **Lời mời:** người được mời thấy popup **Đồng ý / Từ chối** trên cùng màn hình (30 giây không trả lời thì hết hạn). Nhiều
  lời mời thì xếp chồng; đồng ý lời nào trước thì giao dịch với người đó (máy chủ huỷ các lời mời còn lại). Đang giao dịch /
  đang chờ người khác mà bấm Đồng ý lời mời khác: báo "Không thể thực hiện khi đang giao dịch với người chơi khác". Người mời
  thấy "Đang chờ … đồng ý" kèm nút Huỷ lời mời. **Mỗi người chỉ gửi được 1 lời mời / 30 giây** (máy chủ chặn trong
  `trade_open`, game báo còn chờ bao nhiêu giây).
- **Bảng giao dịch** (`src/ui/TradePanel.ts`, HTML nổi lên trên game, không phủ tối màn hình: cột đội hình, cột nút, đồng hồ,
  bảng Pokémon trong khu, thanh phím tắt vẫn hiện): cột trái là đồ mình đưa, cột phải là đồ bên kia đưa.
  **Mỗi bên tối đa 6 dòng mỗi lượt**: mỗi Pokémon một dòng, mỗi loại vật phẩm một dòng, tiền không tính dòng (vd 5 Pokémon + 1 loại
  vật phẩm, hoặc 6 loại vật phẩm); mỗi loại vật phẩm đưa tối đa 999. Chỉ đưa tiền (mua đồ / Pokémon của người khác), một bên không
  đưa gì, hay cả hai cùng đưa tiền đều hợp lệ; **cả hai không đưa gì** mà bấm Giao dịch thì không có giao dịch nào (báo "Hai bên
  đều không đưa gì nên không có giao dịch."). Máy chủ chặn y như vậy (`supabase/trades.sql`).
  Bấm Pokémon trong đội để đưa / bỏ: **tối đa 5 con mỗi lần, luôn chừa lại ít nhất 1 con trong đội**; Pokémon huyền thoại /
  huyền ảo (Articuno, Zapdos, Moltres, Mewtwo, Mew) và vật phẩm quan trọng không đưa được; Pokémon cầm đồ không hợp lệ (đồ game không có / vật phẩm quan trọng / TM, chỉ có
  khi bản lưu bị sửa) cũng không đưa được, báo "…: đồ đang cầm không được phép giao dịch." (máy chủ chặn theo bản lưu). Vật phẩm: **kéo từ ô Túi đồ
  vào ô Vật phẩm** (máy tính) hoặc bấm / chạm để thêm (mỗi lần thêm số lượng trong ô bên cạnh); vật phẩm quan trọng hiện mờ, kéo /
  bấm vào thì báo "…: vật phẩm không được phép giao dịch." (máy chủ cũng chặn, cùng câu báo). Tiền gõ số. Thấy được tên, cấp, loài, tính cách, đồ cầm của Pokémon bên kia đưa, và báo nếu nó sẽ tiến hoá.
- **Chốt hai bước:** mỗi bên bấm **Đồng ý** → cột của bên đó chuyển **xanh lá**; cả hai đã Đồng ý thì nút đổi thành
  **Giao dịch**; cả hai bấm Giao dịch thì giao dịch thành công. Ai đổi đề nghị thì cả hai phải Đồng ý lại; Đồng ý luôn kèm
  đúng đề nghị của bên kia đang thấy (không bị lừa đổi đồ phút cuối). **Huỷ giữa chừng không ai mất gì.** Máy chủ kiểm tra
  lại cả hai bên theo bản lưu trên mạng (huy hiệu, Pokémon còn trong đội, đủ đồ, đủ tiền) rồi mới chốt; Pokémon nhận được
  lấy đúng từ bản lưu bên kia.
- **Không nhận hết được thì tự huỷ:** túi mỗi loại chỉ chứa 999 (tiền tối đa 999.999.999₽). Một bên mà nhận thêm sẽ vượt
  (vd đang có 999 Oran Berry, bên kia đưa 20 Oran Berry) thì lúc bấm Đồng ý giao dịch **tự huỷ**, cả hai bên thấy lý do
  ("An không nhận thêm được 20 Oran Berry: túi chỉ chứa tối đa 999 mỗi loại (đang có 999). Giao dịch đã huỷ, không ai mất
  gì."). Máy chủ cũng kiểm tra lúc Đồng ý và lúc chốt (`trade_receive_problem`), nên không bao giờ chốt một giao dịch làm mất đồ.
- **Nhận đồ:** Pokémon nhận được vào đội (đầy thì vào hộp PC), ghi vào Pokédex. Văng game / mất mạng sau khi đã chốt: lần sau
  vào game nhận nốt; mỗi giao dịch chỉ nhận một lần (`tradesDone` trong bản lưu).
- **Tiến hoá khi trao đổi:** Kadabra → Alakazam, Machoke → Machamp, Graveler → Golem, Haunter → Gengar: nhận được qua giao
  dịch thì hỏi có cho tiến hoá không (cầm Everstone thì không tiến hoá); không tiến hoá theo cấp. Nhà huấn luyện đấu lại vẫn
  có sẵn dạng tiến hoá ở cấp cao (`npcLevel` trong `src/data/monsters.ts`).
- Code: luật `src/game/trade.ts` (test: `tests/trade.test.js`), mạng `src/online/trade.ts`, trên bản đồ `src/scenes/worldTrade.ts`.

## Nhà dân

Nhà trên bản đồ phần lớn **vào được** (`src/data/npcHouses.ts` dựng sẵn phòng một tầng cho mọi nhà chưa có nội thất, 3 kiểu phòng,
màu thảm / chăn / TV chọn cố định theo vị trí nhà); lác đác vài nhà vẫn khoá cửa, nhà gắn với nhiệm vụ làng giữ nguyên. Mỗi nhà
có một chủ nhà; có nhà thêm 1–2 người nhà (nói chuyện), hoặc có một Pokémon nuôi đi lại trong nhà (Meowth, Eevee, Clefairy...;
không đi tới cửa ra). Chủ nhà (`src/story/residents.ts`):

- **Nói chuyện** (nhiều nhất): mẹo chơi, chuyện vặt.
- **Tặng quà** (vừa): thuốc, bóng, quả mọng, Repel, Revive... mỗi nhà một lần.
- **Thách đấu** (ít): hỏi có đấu không; đội 1–2 Pokémon theo cấp Pokémon mạnh nhất của bạn (kém 3 cấp), thắng được tiền.
- **Đổi Pokémon** (ít, mỗi nhà một lần), kiểu đổi Pokémon trong game gốc: họ muốn một loài **hay gặp ngay quanh khu đó** (bụi
  cỏ / hang / mặt nước của bản đồ ngoài cửa và các bản đồ cạnh bên), đưa lại một loài **hiếm mà khu đó không có** (Farfetch'd,
  Mr. Mime, Scyther, Eevee, Electabuzz...) cùng cấp, có **biệt danh** và **cầm sẵn đồ tốt** (Leftovers, Lucky Egg, Sitrus / Lum
  Berry...). Ví dụ ở Thành phố Đồi Gió: "Đổi Growlithe lấy Electabuzz "Bánh Bao" (cầm Lum Berry)?" → Có → chọn trong danh sách
  đội hình (dọc) → đúng loài họ muốn thì xác nhận → Pokémon của họ vào ngay chỗ đó trong đội (khác giao dịch giữa người chơi).
  Pokémon tiến hoá khi trao đổi thì hỏi có cho tiến hoá không.
- **Lão Ma Mãnh** (nhà dân ở Bản Vách Đá, nơi có Machoke): khoe Haunter "Bóng Ma" đổi đi là tiến hoá thành Gengar, xin đổi lấy
  Machoke của bạn. Đổi xong Machoke về tay lão tiến hoá thành Machamp ngay, còn Haunter của bạn... đang cầm **Everstone** nên
  không tiến hoá. Một màn "lừa" kinh điển.

## Tiến hoá và độ thân thiết

- **Hỏi trước khi tiến hoá:** Pokémon đủ điều kiện (lên cấp trong trận, Rare Candy, được trao đổi) thì hiện bảng "Pokémon của
  bạn đang tiến hoá": Pokémon đứng trên bệ sáng, nhấp nháy phát sáng, đổi qua lại giữa dạng hiện tại và dạng tiến hoá, hỏi **Có / Không** (bấm / chạm, hoặc ← → và phím xác
  nhận; phím quay lại = Không). Có: hình trắng đổi qua lại giữa dạng cũ / mới rồi hiện dạng mới, học chiêu mới. Không: giữ
  nguyên, lần lên cấp sau hỏi lại. Mỗi lần chỉ lên một bậc (đang dạng 1 ở Lv 99 lên Lv 100 thì cao nhất là dạng 2, hoặc
  không tiến hoá; Lv 100 không còn lên cấp nên không tiến hoá theo cấp nữa). Đá tiến hoá và trao đổi không cần lên cấp nên
  Lv 100 vẫn tiến hoá được; dùng đá thì không hỏi lại.
- **Độ thân thiết** (`happiness`, 0–255, Pokémon mới có 70 như game gốc): hạ gục một Pokémon (hoang dã hoặc của nhà huấn
  luyện) +1 cho Pokémon đang trên sân, bị gục −5. Hiện chỉ lưu lại cho tính năng sau này, chưa ảnh hưởng gì tới Pokémon và
  game (`changeHappiness` trong `src/game/monster.ts`).

## Build ra web

```bash
npm run build
```

Toàn bộ game nằm trong thư mục `dist/`, upload lên hosting tĩnh nào cũng chạy được.

Lúc build, hình vẽ bằng code (icon, nhân vật, NPC, hiệu ứng... ~260 hình) được **vẽ sẵn thành ảnh atlas** (xem mục Tải game
nhanh). Bước này mở Chromium headless của Playwright (lần đầu: `npx playwright install chromium`); thiếu trình duyệt thì
build vẫn xong, game vẽ hình bằng code lúc mở như cũ. Bỏ qua bước này: `NO_BAKE=1 npm run build`.

## Code TypeScript

Toàn bộ mã nguồn game (`src/`) là TypeScript, kiểm tra kiểu chặt (`strict`, không dùng `any` / `@ts-ignore`). Kiểu dùng
chung (Pokémon, chiêu, vật phẩm...) ở `src/types/domain.ts`; kiểu riêng của từng phần khai báo ngay trong module đó (vd
`GameState` ở `src/game/state.ts`, `GameMap` ở `src/data/map.ts`, `BattleMon` ở `src/battle/status.ts`). Import ghi rõ đuôi
file (`import { MAPS } from '../data/map.ts'`), import chỉ lấy kiểu dùng `import type`. Field của class khai báo bằng `declare`
(xem chú thích trong `tsconfig.json`). Script Node cần dữ liệu game thì nạp qua Vite (`scripts/lib/loadSource.mjs`, vd
`npm run gen:anticheat`). Test vẫn viết bằng JS (file test mới có thể viết `.ts`, kiểm tra theo `tests/tsconfig.json`).

## Bản đồ (Tiled)

Bản đồ vẽ bằng [Tiled](https://www.mapeditor.org/): mở `src/maps/monquest.tiled-project`, mỗi bản đồ một file
`src/maps/<nhóm>/<mã bản đồ>.tmj`. Lúc build file Tiled được chuyển sẵn thành dữ liệu bản đồ, nên game không tải chậm hơn.
Cách vẽ, các lớp, thuộc tính, thêm bản đồ mới: [`src/maps/README.md`](src/maps/README.md).

## Cốt truyện – Chương 1: Khởi hành

**Thị trấn Pallet** là thị trấn nhỏ chỉ có 4 ngôi nhà: nhà bạn (2 tầng), nhà Gary (2 tầng: chị Đào ở tầng 1, Gary ở phòng
mình trên tầng 2), nhà bà Tư hàng xóm (Pidgey của bà lang thang quanh luống hoa giữa thị trấn)
và phòng thí nghiệm của Giáo sư Oak. Pallet **không có Pokémon Center hay Poké Mart**: Pokémon mệt thì về nhà nói chuyện với mẹ
để hồi phục. Phía bắc là **bụi cỏ duy nhất** chắn lối ra sang Tuyến đường 2; phía nam là hồ nước (câu cá; nước hồ chảy ra
Sông Lục Bình). Bãi cỏ không có vật phẩm; hai góc dưới thị trấn có 2 thuốc giải độc (trái) và 2 thuốc giải tê liệt (phải).
Không có cây quả mọng.

0. Đăng nhập tài khoản chưa có bản lưu: tạo nhân vật (giới tính, kiểu tóc, màu tóc, màu da, trang phục, màu mắt), rồi gõ tên (tối đa 12 ký tự, gõ được tiếng Việt;
   để trống thì tên là Khang / Linh). Tên xuất hiện trong lời chào, lời Gary và Nhà vô địch.
1. Thức dậy ở **phòng ngủ tầng 2**, đi cầu thang (góc trên bên phải) xuống phòng khách tầng 1 nói chuyện với **mẹ**
   (mẹ ngồi trên bộ sofa đặt đối xứng hai bên bàn nước): mẹ cho **2 Potion**.
2. Định đi vào bụi cỏ phía bắc thì **Giáo sư Oak** chặn lại và dẫn về phòng thí nghiệm.
3. Chọn **Bulbasaur, Charmander hoặc Squirtle** (từ chối cả ba thì được chọn quả bóng bí mật: **Pikachu**).
   **Gary** (cháu của Giáo sư) lúc này vẫn ở trên phòng mình (tầng 2 nhà mái đỏ). Chọn xong thì Gary mới chạy vào phòng thí nghiệm,
   thấy bạn đã chọn thì lấy con khắc hệ rồi về đứng cạnh bạn.
   Giáo sư dặn dò cả hai, sau đó Gary thách đấu (Lv 5). Lúc chia tay, Gary **hẹn đấu lại** ở Thị trấn Lục Bình trước khi lên đường.
4. Đấu xong với Gary, Giáo sư Oak tặng **Pokédex** (biểu tượng Pokédex hiện trên đầu nhân vật) và **5 Poké Ball**.
   Nhiệm vụ: **bắt Pokémon hoang dã đầu tiên** rồi báo cho Giáo sư Oak (Pokémon khởi đầu không tính; bắt ở bụi cỏ phía bắc).
   Chưa xong nhiệm vụ thì chưa ra khỏi thị trấn được.
5. Báo cho Giáo sư Oak: nhận **3 Potion**, nghe tin Team Rocket gây rối ở **Thị trấn Lục Bình**.
   Còn một ô nữa là bước sang Tuyến đường 2 thì **tiếng mẹ gọi với theo**: mẹ chạy ra tặng **Bản đồ vùng** (có nó mới bấm N xem bản đồ được)
   và **Hộp huy hiệu** rồi mới đi tiếp.
6. Băng qua bụi cỏ phía bắc, theo **Tuyến đường 2** (tuyến làm quen: 1 dãy cây quả mọng, chỉ 2 nhà huấn luyện, mọi Pokémon tối đa Lv 7, chủ yếu là sâu bọ: dòng Caterpie, dòng Weedle, Oddish, Pikachu hiếm) tới **Thị trấn Lục Bình**:
   thị trấn đầu tiên có Pokémon Center, Poké Mart. Từ lối vào phía tây đi theo đường lớn thì **gặp cửa Hang Thạch Nhũ trước**
   (phía bắc, cạnh bác thợ mỏ), Pokémon Center và Poké Mart ở **khu phía đông** thị trấn; góc tây bắc và chỗ cạnh ao là nhà dân.
   **Nhân viên Poké Mart** đứng chặn ngay trước cửa hang (không cho Team Rocket trốn vào hang) cho tới khi bạn đuổi được
   Team Rocket **và** trả gói hàng; nói chuyện với anh ấy thì được chỉ đường xuống Poké Mart.
   Trước cửa hang là **gò đất 2 tầng viền gờ đá** (màu đá như vách núi) như game gốc: tầng dưới viền gờ chữ L,
   tầng trên viền gờ chữ L ngược. Lên tầng dưới từ phía đông (cạnh lối vào hang), men theo gờ sang tây rồi qua khe lên tầng trên
   (dãy 3 cây quả mọng Oran / Pecha / Cheri dời từ Tuyến đường 2 sang, 2 Repel). Nhảy gờ xuống phía tây / nam / đông là về đường lớn; gờ chỉ nhảy xuống được, không leo ngược lên. Gò nằm sát vách núi, chừa đúng một ô làm lối đi bên cạnh.
   Nhảy gờ thì người nhảy trước, Pokémon đi theo bước tới mép gờ rồi mới nhảy theo sau.
   Bộ đôi **Team Rocket** (Hùng, Mai và Meowth) đứng hàng ngang chặn cửa Poké Mart. Bước tới trước mặt hoặc nói chuyện là bị gây sự.
   Hùng và Mai mỗi người một trận: thắng người này thì người kia ra đấu tiếp. Thua thì về chỗ hồi phục, quay lại đấu tiếp người còn lại.
   Thắng cả hai thì cả bọn bỏ lại gói hàng, chuồn bằng khinh khí cầu Meowth.
7. Nhặt **gói hàng**, mang vào trả nhân viên Poké Mart. Đi lên cửa hang: nhân viên Poké Mart đứng chặn cảm ơn bạn rồi về lại
   cửa hàng (đuổi được Team Rocket mà chưa trả gói hàng thì anh vẫn chặn).
8. Đi tiếp tới **Hang Thạch Nhũ** (dưới vách đá phía bắc Lục Bình) thì **Gary** gọi giật lại, bước ra từ Pokémon Center,
   đấu lại như đã hẹn (Pidgey và Pokémon khởi đầu, **Lv 8**). Thua thì về Pokémon Center, lần sau tới cửa hang lại gặp;
   thắng thì Gary vào hang trước, hết chương 1, cửa hang mở.

Mục tiêu hiện tại luôn hiện ở góc phải dưới màn hình (bấm vào khung để thu gọn / mở ra).
Cốt truyện viết trong `src/story/chapter1.ts` (nhân vật, hội thoại, cảnh cắt, mục tiêu).
Bản lưu cũ đang dở chương 1 vẫn chơi tiếp được: Team Rocket và gói hàng giờ ở Lục Bình (giữ nguyên cờ tiến độ);
đã đấu Gary ở cổng Pallet (bản trước) thì trả gói hàng là hết chương, đã trả gói hàng mà chưa đấu Gary thì thắng Gary ở Lục Bình
là hết chương; chỗ đứng cũ ngoài Pallet mới được dời về ô đi được gần nhất.

## Chương 2: Hành trình 8 gym vùng Sơn Thủy

Xong chương 1 thì từ Lục Bình vào Hang Thạch Nhũ và lần lượt thách đấu 8 gym. **Gym nằm trong 8 thành phố**; ngay trước mỗi thành phố
là **một làng nhỏ**. Ở làng bạn hồi phục, mua đồ, nghe mẹo về gym sắp tới và làm **nhiệm vụ cốt truyện của làng**.
Làm xong nhiệm vụ thì đường từ làng vào thành phố mới mở. Lối ra phía bên kia thành phố chỉ mở khi đã có huy hiệu của gym đó.

**Team Rocket** (Hùng, Mai và Meowth, biểu tượng của cả bọn) còn quay lại gây chuyện, mỗi lần một mạnh hơn,
Pokémon trong đội tiến hoá theo khu vực. Cách đấu như ở Lục Bình: Hùng và Mai mỗi người một trận, thắng cả hai thì cả bọn chuồn
và đánh rơi đồ. Viết trong `src/story/rocket.ts`.

| Nơi | Khi nào | Chuyện | Đội Hùng / Đội Mai | Đánh rơi |
| --- | --- | --- | --- | --- |
| Thị trấn Lục Bình (chương 1) | Xong nhiệm vụ của Oak | Cướp gói hàng, chặn cửa Poké Mart | Koffing / Ekans (Lv 7) | Gói hàng |
| Hang Thạch Nhũ | Sau chương 1 | Đào trộm đá quý, chặn lối hẹp (chuồn bằng bom khói) | Koffing, Bellsprout / Ekans, Zubat (Lv 12-13) | Thunder Stone |
| Thành phố Đèn Lồng | Sau huy hiệu 2 | Định trộm điện, chặn cửa gym | Koffing, Weepinbell / Arbok, Golbat (Lv 24-25) | 3 Ultra Ball |
| Thành phố Lò Gốm | Sau huy hiệu 4 | Cướp gốm quý, chặn cửa Poké Mart | Weezing, Victreebel / Arbok, Golbat (Lv 35-36) | Fire Stone |
| Thành phố Sương Mù | Sau huy hiệu 7 | Định bắt trộm Pokémon băng, chặn cửa gym | Weezing, Victreebel, Arcanine / Arbok, Golbat, Lickitung (Lv 46-47) | Max Revive |

Bấm **N** để xem bản đồ vùng (thành phố là ô vuông lớn, làng là ô vuông nhỏ; thành phố đã thắng gym có chấm vàng). Huy hiệu đã có
xem ở **Thẻ Huấn luyện viên** (phím **T**).

| # | Làng trước thành phố | Thành phố | Thủ lĩnh | Hệ | Câu đố trong gym |
|---|----------------------|-----------|----------|----|------------------|
| 1 | Làng Chân Đồi | Đồi Gió | Phong | Bay | Sân thượng lộng gió nhiều tầng: hàng gió thổi rơi xuống tầng dưới, chỉ vài ô gió ngược đưa lên, luồng gió ngang cuốn đi; phải chọn đúng luồng gió |
| 2 | Xóm Cối Xay | Lúa Vàng | Thảo | Cỏ | Mê cung hàng rào tre 3 phòng, **cổng liên kết**: mỗi công tắc mở cổng này nhưng đóng cổng kia, phải dẫm đúng thứ tự |
| 3 | Xóm Trạm Điện | Đèn Lồng | Quang | Điện | **Gym tối om**: thắp đèn lồng (bấm vào cột đèn) để soi sáng cả vùng; hàng rào điện đổi chỗ khi bật / tắt điện ở từng phòng. Tường điện là khối thép đen viền xanh, viền và hàng rào điện phát sáng xuyên bóng tối nên vẫn nhìn ra lối đi |
| 4 | Làng Bến Đò | Sông Nước | Thủy | Nước | Các đảo đá giữa hồ sâu: dòng nước cuốn từ đảo này sang đảo khác, **xoáy nước** cuốn về lối vào, 2 **cửa cống** có công tắc ở 2 đảo khác nhau; dòng nước sát mép tây chảy thẳng từ chỗ thủ lĩnh về lối vào |
| 5 | Làng Đất Sét | Lò Gốm | Nung | Lửa | 4 hàng **miệng lò phun lửa thay phiên theo nhịp**, than hồng hai bên: đi zíc zắc và canh lúc lửa tắt |
| 6 | Bản Vách Đá | Núi Đá | Sơn | Đá | **Đẩy tảng đá** (khối đá màu cát) lăn xuống lấp hố để làm đường; đẩy hỏng thì ra ngoài vào lại |
| 7 | Xóm Hương Khói | Chùa Cổ | Tâm | Siêu linh | 7 phòng chỉ nối nhau bằng ô dịch chuyển, có ô dẫn vào ngõ cụt hoặc về phòng đầu; phải đi đúng 4 lần dịch chuyển; phòng thủ lĩnh có ô đưa về phòng đầu |
| 8 | Làng Đèo Tuyết | Sương Mù | Tuyết | Băng | Hai sân băng: trượt tới khi đụng tảng băng, tìm điểm dừng ngay dưới khe để lên bục giữa rồi qua sân trên |

Mỗi gym rộng 17 ô, cao 17-20 ô (cuộn theo người chơi), thủ lĩnh đứng giữa phía trên, hướng dẫn viên ở cạnh lối vào giải thích
câu đố, 2-3 học trò đứng ở chỗ không chắn lối duy nhất. Bố cục gym ở `src/data/mapsGyms.js`, người trong gym ở `src/data/gymPeople.ts`;
test (`tests/region.test.js`) giải từng gym bằng tìm đường và kiểm tra bỏ cơ chế của gym đi thì không tới được thủ lĩnh,
và từ chỗ thủ lĩnh luôn có đường về lối vào (chưa đấu mà muốn ra hồi máu cũng không bị kẹt).

**Thắng thủ lĩnh rồi thì câu đố trong gym ngừng hoạt động** (ngay sau trận và mỗi lần vào lại): cổng tre / hàng rào điện / cửa
cống biến mất, Gym Đèn Lồng sáng đèn, Gym Đồi Gió tắt gió, miệng lò tắt lửa, hố ở Gym Núi Đá đã lấp, sân băng hết trơn,
than hồng / xoáy nước chỉ còn là ô cản, ô dịch chuyển ở phòng đầu Gym Chùa Cổ đưa thẳng lên phòng thủ lĩnh. Gym Sông Nước giữ
dòng nước (đường duy nhất giữa các đảo). Sàn cũng vẽ lại theo (mũi tên gió, sàn băng, miệng lò thành sàn thường: bản vẽ
`<gym>-ground-cleared` dựng sẵn trong `src/gfx/world.ts`). Hướng dẫn viên thôi giảng giải câu đố, chuyển sang chúc mừng.
Cài đặt ở cuối `src/data/mapsGyms.js` (AFTER_BADGE), xử lý ô ở `GameMap.calmTiles`.

8 huy hiệu mỗi cái một hình riêng (`src/gfx/badges.ts`): Cánh Gió là đôi cánh quanh vòng xoáy gió, Lá Mạ là chồi lúa trên giọt
sương, Đèn Lồng là đèn lồng đỏ có tia sét, Sóng Bạc là ngọn sóng cuộn trong vòng bạc, Lò Gốm là chum gốm có ngọn lửa,
Thạch Sơn là núi đá khảm trong viên đá bát giác, Liên Hoa là hoa sen, Băng Tuyết là bông tuyết sáu cánh.

### Lộ trình

Hành trình vẫn là **một đường thẳng, không rẽ nhánh**, nhưng mỗi chặng giờ có 3 bước:
**tuyến đường → làng nhỏ (nhiệm vụ cốt truyện) → thành phố có gym**. Đoạn Pallet → Đồi Gió có thêm Thị trấn Lục Bình
(thị trấn đầu tiên, có Pokémon Center / Poké Mart) và Hang Thạch Nhũ,
đoạn Núi Đá → Chùa Cổ đi xuyên Hang Sơn Động (ra khỏi hang là tới Xóm Hương Khói).

```
Pallet ─ Tuyến 2 ─ Lục Bình ─ Hang Thạch Nhũ ─ Tuyến 3 ─ Làng Chân Đồi ─ Đồi Gió [1]
  └─ (lướt nước, từ hồ phía nam Pallet) Sông Lục Bình ─ ao Lục Bình
  ─ Tuyến 4 ─ Xóm Cối Xay ─ Lúa Vàng [2] ─ Tuyến 5 ─ Xóm Trạm Điện ─ Đèn Lồng [3]
  ─ Tuyến 6 ─ Làng Bến Đò ─ Sông Nước [4] ─ Tuyến 7 ─ Làng Đất Sét ─ Lò Gốm [5]
  ─ Tuyến 8 ─ Bản Vách Đá ─ Núi Đá [6] ─ Tuyến 9 ─ Hang Sơn Động ─ Xóm Hương Khói ─ Chùa Cổ [7]
  ─ Tuyến 10 ─ Làng Đèo Tuyết ─ Sương Mù [8] ─ Đường Chiến Thắng ─ Hang Vân Sơn ─ Cao nguyên Liên Minh
```

| Đoạn đường | Hướng đi | Có gì | Cần để đi tiếp |
|------------|----------|-------|----------------|
| Pallet → Tuyến đường 2 → Thị trấn Lục Bình | Bắc rồi đông | Tuyến làm quen 40×32 quanh co: bụi cỏ, ao có cồn cát, dốc phía tây, ngách cụt có đồ, gờ đất trước lối ra là đường tắt về Pallet; 2 nhà huấn luyện + người đi đường chỉ dẫn, Pokémon tối đa Lv 7 (Caterpie, Metapod, Weedle, Kakuna, Oddish; Pikachu hiếm), dãy cây quả mọng, bụi cỏ rậm; Lục Bình có Pokémon Center, Poké Mart, Team Rocket, ao đầy lục bình tím, gò đất 2 tầng có dãy quả mọng | Xong nhiệm vụ của Oak (bắt Pokémon đầu tiên) để ra khỏi Pallet |
| Sông Lục Bình | Từ hồ phía nam Pallet, xuôi về ao phía tây nam Lục Bình | Bãi bồi có Rare Candy, Mystic Water, Water Stone, 2 Revive, 3 Ultra Ball; ông câu cá; Pokémon nước Lv 30-37, câu được Dratini (cần câu siêu) | Pokémon biết Surf (sau Gym Sông Nước) hoặc cưỡi Lapras |
| Hang Thạch Nhũ (2 tầng) | Vào cửa hang dưới vách đá phía đông bắc Lục Bình, ra phía bắc | Tầng 1 bị vách đá chia đôi: xuống tầng hầm bằng thang phía đông nam, băng qua tầng hầm (đá chắn lối, Onix, Machop) rồi leo thang tây bắc lên nửa bắc. 4 nhà huấn luyện, 10 vật phẩm ở các ngách, Team Rocket chặn ngay trước lối ra | Xong chương 1 (trả gói hàng cho Poké Mart Lục Bình, thắng Gary trước cửa hang) |
| Tuyến đường 3 → Làng Chân Đồi → Đồi Gió | Đông | Tuyến núi 44×32 từ cửa hang: thung lũng, đường mòn giữa các mỏm đá, hồ trên núi (lướt nước, câu cá, Water Stone trên cồn), sườn đông có gờ tắt xuống làng; 4 nhà huấn luyện (1 kình ngư dưới hồ) | Nhiệm vụ làng để vào thành phố; huy hiệu Bay để ra lối đông |
| Tuyến đường 4 "Đồng Gió Lúa" → Xóm Cối Xay → Lúa Vàng | Đông | 48×28, các dải đồng hình chữ S, bờ ruộng bậc thang ngoằn ngoèo, bãi chăn Ponyta có rào; 4 nhà huấn luyện, 3 ngách cụt có đồ | Nhiệm vụ làng; huy hiệu Cỏ để ra lối bắc |
| Tuyến đường 5 "Bãi Đá Trạm Điện" → Xóm Trạm Điện → Đèn Lồng | Bắc rồi tây | 40×30, ba bậc đá viền gờ (nhảy gờ về nhanh), trạm biến áp có rào, bãi đá cao có Geodude / Onix; 4 nhà huấn luyện | Nhiệm vụ làng (có trận với Gary); huy hiệu Điện để ra lối tây |
| Tuyến đường 6 "Ven Hồ Gương" → Làng Bến Đò → Sông Nước | Tây | 48×28, vòng quanh hồ lớn và vịnh nhỏ, cầu gỗ qua suối, bến câu nhô ra hồ, cồn cát giữa hồ chỉ lướt nước tới được; 4 nhà huấn luyện | Nhiệm vụ làng; huy hiệu Nước để ra lối tây nam |
| Tuyến đường 7 "Đồi Đất Sét" → Làng Đất Sét → Lò Gốm | Tây | 44×28, vách đất sét buộc xuống chân đồi rồi leo 4 bậc ruộng bậc thang (gờ so le), sân lò gốm, hố đất sét cỏ rậm; 4 nhà huấn luyện | Nhiệm vụ làng; huy hiệu Lửa để ra lối tây |
| Tuyến đường 8 "Hẻm Núi Đá" → Bản Vách Đá → Núi Đá | Tây | 40×32, khe đông xuống đáy hẻm (người leo núi chặn), leo khe giữa lên hành lang đá, cao nguyên nhiều bậc gờ là đường tắt về; bão cát; 4 nhà huấn luyện | Nhiệm vụ làng; huy hiệu Đá để ra lối nam |
| Tuyến đường 9 "Rừng Tre ven suối" → Hang Sơn Động → Xóm Hương Khói → Chùa Cổ | Nam, vào hang ở bờ suối phía đông | 40×32, đường mòn rừng tre, 2 cầu gỗ qua suối (câu cá được), cồn cát giữa suối; 4 nhà huấn luyện. Hang Sơn Động 2 tầng (tầng 1 bị vách chia đôi, xuống hầm rồi leo lên mới tới cửa ra), thang thứ 3 lên phòng kín có Golem, Ditto và **Old Amber** (hoá thạch Aerodactyl) | Nhiệm vụ làng (có trận với Gary); huy hiệu Siêu linh để ra lối đông |
| Tuyến đường 10 → Làng Đèo Tuyết → Sương Mù | Đông | 44×30 đường núi tuyết dần: sườn cỏ cao, xuống vách đá theo bậc gờ, leo dọc bờ Hồ Lạnh lên đỉnh đèo (gờ một chiều về Chùa Cổ); 4 nhà huấn luyện | Nhiệm vụ làng; huy hiệu Băng để ra lối đông |
| Đường Chiến Thắng → Hang Vân Sơn → Liên Minh | Đông rồi bắc | 36×34: lính gác 8 huy hiệu, thung lũng, sườn núi 3 bậc viền gờ lối lên so le, 4 tinh anh Lv 47-52 chặn từng chặng, Leftovers / Rare Candy trong ngách. Hang Vân Sơn hang băng 3 tầng (tầng 1 bị chia đôi), hầm băng sâu nhất có Lapras, Dragonair, Never-Melt Ice, Lucky Egg | Đủ 8 huy hiệu (lính gác) |

- Tuyến đường rộng 40-48 ô, cao 28-34 ô, mỗi tuyến một kiểu địa hình riêng, đường chính quanh co (60-130 bước), có nhánh và
  ngách cụt giấu vật phẩm, gờ đất một chiều làm đường tắt khi quay về, 3-4 nhà huấn luyện, nhiều khu bụi cỏ (có khu cỏ rậm).
  Hang có 2-3 tầng nối bằng thang (ô `L` hố có thang xuống, ô `U` thang lên).
- Làng rộng 26×20 ô: Pokémon Center, Poké Mart (bán như thành phố ngay sau nó nhưng không có Max Revive), vài nhà dân,
  dân làng chỉ cách khắc chế gym sắp tới. **Thị trấn, thành phố, làng không có bụi cỏ có Pokémon hoang dã** (trừ Pallet);
  nhiệm vụ của làng diễn ra ở một **khu phụ** bên cạnh làng (rừng, mỏ đá, nghĩa trang, đèo tuyết...).
- Thành phố rộng 32×22 ô, có Pokémon Center, Poké Mart (Sông Nước là Trung tâm thương mại) và gym.
- Đường đi đã qua thì luôn quay lại được (trừ các phòng Tứ Thiên Vương), nên muốn luyện cấp thì quay về tuyến đường cũ
  hoặc đấu lại nhà huấn luyện sau 3-4 ngày.
- Trong code, Thị trấn Pallet có id bản đồ là `route1`, Thị trấn Lục Bình là `town1`, Sông Lục Bình là `river1`,
  thành phố có gym là `town2`-`town9`, làng là `village1`-`village8`. Pokémon Center / Poké Mart của Lục Bình là `center` / `mart`.
  Dòng sông nối hai bản đồ bằng `warps` trên ô nước: đang lướt nước đi qua thì sang bên kia vẫn ở dưới nước.
  Các bản đồ nối nhau bằng `warps` (lối đi ở mép bản đồ), lối bị chặn bằng `gates`:
  `{ badge }` cần huy hiệu, `{ badges }` cần đủ số huy hiệu, `{ village }` cần xong nhiệm vụ làng (kiểm tra ở `badgeGate` trong `src/story/chapter2.ts`).
  Bản đồ vùng (phím N) vẽ theo `src/data/region.ts`.

### Nhiệm vụ cốt truyện ở các làng

Tới làng mà đường vào thành phố bị chặn: đi tới cổng hoặc hỏi dân làng để biết chuyện, rồi nói chuyện với người nhờ để nhận nhiệm vụ.
Mục tiêu ở góc phải dưới màn hình đổi theo từng bước. Pokémon hoang dã trong nhiệm vụ hạ gục hay bắt được đều tính là xong.

| Làng | Chuyện | Việc cần làm | Phần thưởng |
|------|--------|--------------|-------------|
| Làng Chân Đồi | Bé Tí đi lạc trong **Rừng Thông sau làng**; bố bé là người dẫn đường lên dốc gió bỏ đi tìm con nên trưởng làng đóng đường | Hỏi mẹ bé Tí, theo lối mòn sau bụi cỏ phía bắc làng vào rừng. Bố bé Tí ở bãi đầu rừng chỉ hướng; bé ở bãi hoa góc tây bắc, phải vòng qua bãi đông bắc và hành lang phía bắc (2 nhà huấn luyện) mới tới. Đánh con Pidgeotto (Lv 16) đang dồn bé, dắt bé về làng: bé chạy ùa tới mẹ, mẹ cảm ơn rồi hai mẹ con vào nhà. Từ bãi hoa nhảy gờ đất xuống là đường tắt về | 3 Super Potion |
| Xóm Cối Xay | Gloom đầu đàn rải phấn ngủ, anh Cốm (con bác thợ xay) ngủ mê ngoài đồng; dân xóm rào đường sang Lúa Vàng | Lối mòn phía bắc xóm ra **Đồng Cối Xay**: bờ ruộng ngoằn ngoèo, suối có 2 cầu gỗ (cầu tây là đường cụt). Oddish chắn cầu đông, Bellsprout chắn lối xuống sân kho thóc cũ, Gloom (Lv 21) ở góc tây bắc. Anh Cốm tỉnh dậy, bầy Pokémon cỏ vào sống ở kho thóc cũ; về xóm bác thợ xay dỡ rào. Gờ đất ở sân kho là đường tắt về | 3 Awakening, 3 Antidote |
| Xóm Trạm Điện | Trạm biến áp cháy cầu chì, cổng điện tử sang Đèn Lồng tắt; cậu học việc Tín đi tìm cầu chì chưa về | Góc tây nam xóm lên **Đồi Cột Điện**: 4 bậc đồi ngăn bằng vách đá, khe xuống ở đầu bên kia. Nhặt 3 cầu chì (cái cuối trong hõm trạm phát cũ, Magneton chắn), tìm cậu Tín ở bậc cuối; Tín dẫn về xóm, kỹ sư lắp cầu chì. Có điện thì **Gary** chặn ở cổng phía tây | 3 Paralyze Heal |
| Làng Bến Đò | Cầu gỗ trong làng hỏng, chú thợ mộc chờ bè gỗ; Gyarados (Lv 30) chặn bè gỗ trên đầm | Lối phía bắc làng ra **Đầm Lau**: sông chia hai bờ, lối lau sậy ngoằn ngoèo, một cầu ván qua sông, vòng mé tây qua lau sậy rậm lên bờ đầm. Đuổi / bắt Gyarados trên cầu ván, theo bè gỗ về làng: sửa xong cầu, thợ mộc về nhà, ông lái đò tặng quà | 2 Hyper Potion |
| Làng Đất Sét | Hai tay buôn đất lậu bắt giữ chú Sét trong mỏ, xe chở đất chắn cổng làng | Cửa mỏ ở vách đá tây bắc làng vào **Mỏ Đất Sét** (hang): sảnh, hầm dưới, hầm đông (tay buôn Lực canh, không lén qua được), hầm trên rồi xuống hầm chính (Tài giữ chú Sét). Thắng cả hai, chú Sét dẫn về làng; người đánh xe đánh xe ra lối sang Lò Gốm. Đường hầm buôn lậu là lối leo thẳng lên làng | 3 Burn Heal |
| Bản Vách Đá | Đá lở chắn đường sang Núi Đá; Machoke của võ sư Hổ hoảng sợ chạy lên mỏ, võ sư đi tìm chưa về | Lối phía bắc bản lên **Mỏ Đá Vách Núi**: đá lở chặn lối giữa, vòng hành lang vách núi phía đông lên hố mỏ cũ. Đuổi Golbat đầu đàn (Lv 40) đang dồn Machoke, rồi thắng võ sư Hổ (Machop, Machoke, Hitmonchan Lv 37-39); thầy trò xuống bản, Machoke dọn đá. Gờ đá từ hố mỏ là đường tắt về | 2 Revive |
| Xóm Hương Khói | Haunter cuỗm chuông đồng của miếu, chú tiểu Minh đuổi theo mất tích; không có chuông thì cổng Chùa Cổ không mở | Lối đông nam xóm xuống **Nghĩa Trang Rừng Trúc**: rừng trúc mê cung, nghĩa trang cổ (Haunter trêu rồi bay đi), cầu gỗ qua suối, miếu hoang góc tây nam. Đánh Haunter (Lv 41) chặn cửa miếu, đưa chú tiểu về; sư thầy gióng chuông, chú tiểu vào miếu. Chuông ngân thì **Gary** chặn ở cổng phía đông | 2 Full Heal |
| Làng Đèo Tuyết | Anh Đông, người dẫn đường qua đèo, mắc kẹt trên đèo | Lối đông bắc làng lên **Đèo Tuyết**: đường đèo 4 tầng, lối lên so le hai đầu, hồ băng. Anh Đông trú trong hốc đá trên đỉnh, đánh Jynx (Lv 44) chặn cửa; về làng anh chạy tới mẹ rồi ra cổng đèo đứng chờ dẫn đường. 2 gờ tuyết là đường tắt xuống | 3 Ice Heal |

Mỗi khu phụ (`src/data/mapsVillageAreasA.js`, `mapsVillageAreasB.js`) có bảng Pokémon hoang dã riêng, 2 nhà huấn luyện chắn lối,
người chỉ đường và vật phẩm ở các ngách cụt. Xong nhiệm vụ thì người trong cảnh đi về đúng chỗ của mình (vào nhà, ra lối,
về chỗ làm việc); Pokémon phá hoại bay đi hoặc bỏ chạy, không biến mất giữa đường.

### Gary: đối thủ suốt hành trình

Gary dùng Pokémon khởi đầu khắc hệ với bạn và gặp lại **7 lần**. Đội hình mạnh dần, Pokémon khởi đầu tiến hoá theo hành trình
(như Team Rocket), cấp ngang gym sắp tới. Viết trong `src/story/rival.ts` (`RIVAL_TEAMS`, `RIVAL_EVENTS`).

| # | Nơi | Khi nào | Đội hình |
|---|-----|---------|----------|
| 1 | Phòng thí nghiệm | Vừa chọn Pokémon | Pokémon khởi đầu Lv 5 |
| 2 | Thị trấn Lục Bình, trước cửa Hang Thạch Nhũ (Gary bước ra từ Pokémon Center) | Trả gói hàng xong, lên đường (lời hẹn lúc chia tay) | Pidgey, Pokémon khởi đầu (Lv 8) |
| 3 | Thành phố Đồi Gió, lối ra phía đông | Sau huy hiệu 1 | Pidgeotto, Rattata, Abra, dạng giữa (Lv 15-18) |
| 4 | Xóm Trạm Điện, cổng sang Đèn Lồng | Nhiệm vụ làng | Pidgeotto, Raticate, Kadabra, dạng giữa (Lv 24-27) |
| 5 | Thành phố Sông Nước, lối ra phía tây | Sau huy hiệu 4 | Pidgeotto, Raticate, Kadabra, Growlithe, dạng cuối (Lv 33-36) |
| 6 | Xóm Hương Khói, cổng sang Chùa Cổ | Nhiệm vụ làng | Pidgeot, Alakazam, Rhydon, Arcanine, dạng cuối (Lv 41-45) |
| 7 | Thành phố Sương Mù, lối ra Đường Chiến Thắng | Sau huy hiệu 8 | Pidgeot, Alakazam, Rhydon, Arcanine, Gyarados, dạng cuối (Lv 50-53) |

Ở thành phố, Gary đứng đợi cạnh lối ra; bước tới lối ra (hoặc nói chuyện) là Gary chạy tới thách đấu.
Thua thì tỉnh dậy ở chỗ hồi phục, Gary vẫn đứng chờ; quay lại là đấu tiếp. Thắng thì Gary đi trước: đi ra đúng lối ra
thành phố sang tuyến đường kế tiếp (ở làng thì đi qua cổng sang thành phố), không biến mất giữa đường.
Gary ở thành phố chỉ xuất hiện từ khi có huy hiệu của thành phố đó tới khi có huy hiệu tiếp theo (bản lưu cũ đã đi quá thì không gặp nữa).
Chị Đào ở nhà Gary kể Gary đang ở đâu, gặp lần đầu sau khi thắng Gary ở Lục Bình thì tặng 3 Repel.

Bản lưu cũ đã từng tới một thành phố từ trước khi có làng thì nhiệm vụ của làng trước thành phố đó được tính là xong.

Bản đồ ở `src/data/mapsChapter2.js`-`mapsChapter5.js` (tuyến đường, thành phố, hang), `src/data/mapsGyms.js` (8 gym),
`src/data/mapsVillages.js` (8 làng, Rừng Thông) và `mapsVillageAreasA.js` / `mapsVillageAreasB.js` (khu phụ của các làng);
nhà huấn luyện / NPC / bảng Pokémon của các khu mở rộng ở `src/data/extra/`;
thủ lĩnh và mục tiêu ở `src/story/chapter2.ts`, nhiệm vụ các làng ở `src/story/villages.ts`, Gary ở `src/story/rival.ts`.

## Cửa hàng, nhiệm vụ phụ, máy tính PC

- **Poké Mart** mở hàng dần theo thành phố: Revive từ bậc 1, Max Revive chỉ có ở Thành phố Chùa Cổ, Thành phố Sương Mù và sảnh Liên minh.
  Poké Mart ở làng bán như thành phố ngay sau nó, trừ Max Revive.
  Trên đường: Revive rải từ Tuyến đường 3, Max Revive chỉ có ở Tuyến đường 10 và Hang Vân Sơn.
- **Trung tâm thương mại** (Thành phố Sông Nước, thay Poké Mart): quầy tạp hoá và quầy đá tiến hoá, mua lại mọi vật phẩm.
- **Rare Candy**: mỗi viên lên 1 cấp (học chiêu, tiến hoá như lên cấp thường; Pokémon đã gục cũng ăn được, chỉ dùng ngoài trận).
  Chỉ bán ở quầy tạp hoá trung tâm thương mại, 15.000₽/viên. Có 5 chỗ nhặt ở góc khuất Tuyến đường 3, 5, 6, 8, 10:
  nhặt xong 3 ngày thật sau quay lại lại có.
  Cô gái trong tiệm tặng một Eevee: Water Stone thành Vaporeon, Thunder Stone thành Jolteon, Fire Stone thành Flareon.
- **Đồ cầm trong trận** (tăng sức mạnh theo hệ, Leftovers, Lucky Egg) không bán ở đâu, chỉ nhận từ thủ lĩnh gym và nhiệm vụ phụ (cửa hàng vẫn mua lại):

| Nơi | Người nhờ | Việc cần làm | Phần thưởng |
|-----|-----------|--------------|-------------|
| Đồi Gió | Nhóc Bin | Cho xem Pokémon hệ Độc | Poison Barb |
| Lúa Vàng | Bác nông dân | Mang 3 quả Oran | Leftovers |
| Lúa Vàng | Cô thợ dệt | Cho xem Pokémon hệ Thường cấp 20+ | Silk Scarf |
| Đèn Lồng | Ông đồ | Thắng 2 nhà huấn luyện ở Tuyến đường 5 | Black Glasses |
| Sông Nước | Nhà nghiên cứu | Pokédex bắt được 15 loài | Lucky Egg |
| Đèn Lồng | Ông chủ tiệm xe đạp | Nhặt xích (Tuyến 4), bánh xe (Tuyến 5), yên (Tuyến 6) | Xe đạp (bán giá 999.999.999₽) |
| Lò Gốm | Người nuôi Arcanine | Có huy hiệu Lò Gốm, cho xem Pokémon hệ Lửa cấp 35+ | Thú cưỡi Arcanine (phím R) |
| Sương Mù | Cô gái chăm Lapras | Mang 3 quả Aspear | Thú cưỡi Lapras (Enter ở bờ nước) |

- **Pokémon hiếm chỉ nhận qua nhiệm vụ** (không có trong bảng Pokémon hoang dã, không có trong các nhà đổi Pokémon;
  `QUEST_ONLY_SPECIES` trong `src/story/quests.ts`). Đội đủ 6 con thì Pokémon vào hộp PC:

| Nơi | Người nhờ | Việc cần làm | Pokémon |
|-----|-----------|--------------|---------|
| Xóm Cối Xay | Ông chủ cối xay | Mang 1 quả Chesto (đánh thức) + 5 quả Sitrus | Snorlax Lv 30 |
| Xóm Trạm Điện | Kỹ sư Trạm Điện | Pokédex bắt được 40 loài | Porygon Lv 25 |
| Núi Đá | Võ sư Thạch Quyền | Có huy hiệu Núi Đá, cho xem Pokémon hệ Giác đấu cấp 35+ | Chọn Hitmonlee hoặc Hitmonchan Lv 35; con còn lại khi Pokédex bắt được 80 loài |

- **Thú cưỡi** là vật phẩm quan trọng, không cần Pokémon đó trong đội. Trên bản đồ có hình cưỡi riêng (`src/gfx/mounts.ts`):
  dài khoảng 2 ô (to hơn nhân vật một chút, vẽ trên lưới 56×44 rồi thu nhỏ còn ~34×27 điểm ảnh giữ nét pixel), 3 hướng, Arcanine phi nước đại / Lapras quạt vây khi di chuyển; nhân vật **ngồi trên lưng**
  (giấu chân, đầu và bờm Arcanine / cổ Lapras che phía trước khi quay xuống, mông và đuôi / mai che khi quay lưng; nhìn ngang thì
  thấy cả nửa người trên). Khi cưỡi nhân vật ngồi yên (không vung tay như lúc đi bộ). Pokémon biết chiêu Surf vẫn đưa bạn xuống nước
  được: bạn ngồi trên một khối nước pixel art có mắt, vây và bọt sóng (3 hướng, 2 nhịp), bơi chậm hơn cưỡi Lapras.
  - **Lên / xuống nước:** thú cưỡi trồi lên giữa mặt nước rồi nhân vật nhảy lên; lên bờ thì nhân vật nhảy lên bờ, thú cưỡi lặn xuống
    kèm bọt nước. Đang cưỡi Arcanine / đạp xe mà đi ra nước thì tự xuống trước. Đổi Surf ⇄ Lapras bằng R có bọt nước.
  - **Arcanine:** phi nước đại tung bụi, nhảy gờ đất thì bóng vẫn nằm dưới đất, đáp xuống tung bụi; lên / xuống cũng có bụi.
    Bụi cỏ cao che chân Arcanine và chân Pokémon đi theo (loài bay / lơ lửng thì không). Lapras và khối nước vẫn nhấp nhô khi đứng yên.
  - Thoát game rồi vào lại lúc đang đạp xe / cưỡi Arcanine thì vào lại là **đi bộ**; vị trí lưu nằm trên mặt nước thì luôn vào lại
    trên thú cưỡi nước (không bị kẹt giữa nước).
  Như FireRed/LeafGreen, Surf không học theo cấp mà qua **HM03 Surf** (thủ lĩnh Gym Nước tặng): dùng trong túi đồ để dạy cho
  Pokémon hệ Nước (và Snorlax, Rhydon, dòng Dratini), không mất khi dùng; đã đủ 4 chiêu thì chọn chiêu để quên.
- **Máy tính PC** trong Pokémon Center: bật máy là vào thẳng **Hộp Pokémon** dạng lưới như game gốc. Bên trái là thông tin con đang
  chọn (hình to, cấp, hệ, máu, đồ cầm), giữa là lưới hộp 6 x 5 ô (đầy thì có thêm hộp, đổi bằng ◀ ▶, con lăn chuột hoặc Q / E;
  đang kéo mà giữ trên ◀ ▶ một lúc cũng lật hộp), bên phải là cột đội hình 6 ô và **thùng rác**.
  - **Kéo thả** giữa hộp và đội: thả lên con khác là đổi chỗ, thả vào ô trống là gửi vào hộp / rút về đội (đội tối đa 6, luôn phải
    còn ít nhất một con chiến đấu được). Đổi chỗ trong hộp / trong đội cũng kéo thả như vậy.
  - **Kéo vào thùng rác** là thả Pokémon: hỏi lại một lần, con trỏ mặc định ở "Không" (mất vĩnh viễn, đồ đang cầm được cất vào túi).
  - Bàn phím: phím hướng di con trỏ, phím xác nhận nhấc / đặt Pokémon, phím quay lại huỷ nhấc hoặc tắt máy.
  - Có sẵn **5 hộp** (150 ô), đầy thì tự mở thêm hộp. Pokémon nằm đúng ô đã thả (giữa các con có thể để ô trống).
  - Pokémon đang cầm đồ có icon nhỏ ở góc trên phải ô. Khung thông tin bên trái có hình, cấp, hệ, máu, đồ cầm,
    **tính cách, đặc tính và 4 chiêu thức** (kèm PP).
  Bắt Pokémon khi đội đã đủ 6 con thì Pokémon tự vào ô trống đầu tiên của hộp.
  Nhiệm vụ phụ viết trong `src/story/quests.ts` (nhiệm vụ cốt truyện ở các làng: xem mục Chương 2).

## Khu Safari (Thành phố Lò Gốm)

Nhà Safari (mái vàng, giữa Poké Mart và Gym Lò Gốm) dẫn vào hai khu. Bản đồ và bảng Pokémon: `src/data/mapsSafari.js`; vé /
gói: `src/game/safari.ts`; nhân viên, chặn cửa, hết giờ: `src/story/safari.ts`. Cài đặt: chạy
[`supabase/safari.sql`](supabase/safari.sql) (giờ máy chủ).

- **Giờ máy chủ:** vé / gói tính theo giờ Supabase (`src/online/serverClock.ts`, hỏi lúc mua vé và mỗi phút khi đang ở nhà /
  khu Safari), chỉnh đồng hồ máy không kéo dài được. Thời gian vẫn trôi khi thoát game. Không kết nối được máy chủ thì không
  bán vé.
- **Nhà Safari:** quầy trái bán vé, quầy phải bán gói 24 giờ, bảo vệ đứng giữa hai cửa lớn phía bắc (trái: khu Safari, phải:
  khu Safari Effort). Chưa có vé mà bước vào cửa thì bảo vệ chặn lại.
- **Vé Safari** ₽10.000 / 30 phút, ra vào thoải mái khi còn giờ. Vé còn hạn thì không mua thêm được (không cộng dồn). Trong
  khu ném được mọi loại bóng người chơi có; nhân viên ngay cổng trong khu bán bóng (cùng hàng với Poké Mart Lò Gốm) và cho ra
  ngoài.
- **Khu Safari** (56x44): 4 khu quanh đường giữa: Rừng Già (cỏ rậm), Đồi Đá, Đồng Cỏ Lớn, Hồ Ngọc (lướt nước, câu cá). Cấp
  30-40. Tỉ lệ gặp: 1% Bulbasaur, Charmander, Squirtle, Eevee • 5% Kangaskhan, Scyther, Dratini, Lapras • 10% Exeggutor,
  Arcanine, Ninetales, Vileplume, Victreebel, Starmie, Chansey.
- **Vé Safari Effort** ₽10.000 / 20 phút (có gói 24 giờ: ₽2.000): khu luyện EV, 3 khu x 2 bãi cỏ, mỗi bãi đúng một loài cấp
  10-12 cho +3 EV một chỉ số (Wigglytuff HP, Poliwrath Phòng thủ, Victreebel Tấn công, Alakazam Tấn công đặc biệt, Blastoise
  Phòng thủ đặc biệt, Pidgeot Tốc độ). Mỗi chỉ số có một luống 2 cây quả giảm EV đúng chỉ số đó. Pokémon ở đây không bắt
  được. Võ sư Thể lực ở sân tặng **Macho Brace** khi mang tới một Pokémon đã luyện từ 100 EV trở lên.
- **Gói Safari 24 giờ** ₽55.000: ra vào khu Safari tự do 24 giờ, vé Safari Effort còn ₽2.000. Mỗi ngày (giờ Việt Nam) chỉ
  mua được một lần, còn hạn thì không mua thêm.
- Hết giờ khi đang trong khu: loa thông báo rồi đưa ra nhà Safari. Tab **Hệ thống** (khung góc phải dưới) báo lúc vào khu
  (còn bao lâu) rồi nhắc theo mốc (`TICKET_MARKS` / `PASS_MARKS` trong `src/game/safari.ts`): vé mỗi 5 phút, còn 5 phút thì
  mỗi 2 phút (5, 3, 1), còn 1 phút thì mỗi 30 giây; gói 24 giờ mỗi 15 phút, 15 phút cuối như vé. Chỉ báo khi đang ở trong khu.
  Thoát game / tab ẩn / mất mạng thì không báo gì; quay lại (mở game, mở lại tab, máy ngủ dậy) thì hỏi giờ máy chủ trước rồi
  mới báo "Quay lại Khu Safari: còn …" đúng giờ. Thoát / văng game khi đang trong khu thì vào lại vẫn đứng ở chỗ cũ trong
  khu; nếu đã hết giờ trong lúc vắng mặt thì được đưa thẳng về Pokémon Center đã vào gần nhất (chưa vào Center nào thì về
  nhà), tab Hệ thống báo hết thời gian (không có loa). Hết giờ khi đang chơi trong khu thì loa báo rồi đưa ra nhà Safari.
- Giờ máy chủ chỉ hỏi lúc mua vé, khi vừa mở lại tab / máy vừa ngủ dậy và mỗi 10 phút khi đang ở nhà / khu Safari; giữa các lần
  hỏi thì tự đếm bằng đồng hồ đơn điệu của trình duyệt (không đổi theo giờ hệ thống), nên không tốn lượt gọi máy chủ.

**Macho Brace / Exp. Share** (đồ cầm, `battle/formulas.ts`: `evYieldFor`, `expShares`, `effectiveSpeed`):
- **Macho Brace:** EV nhận được gấp đôi, Tốc độ trong trận giảm một nửa. Quà Võ sư Thể lực (khu Safari Effort).
- **Exp. Share:** con cầm không ra trận (còn chiến đấu được) vẫn nhận 50% EXP và đủ EV khi đồng đội hạ Pokémon; con ra trận
  vẫn nhận đủ phần của mình. Quà trợ lý Giáo sư Oak ở Pokémon Center Lò Gốm khi Pokédex đã bắt đủ 30 loài.

## Liên minh Sơn Thủy

Đủ 8 huy hiệu thì từ Thành phố Sương Mù đi về phía đông: **Đường Chiến Thắng** (lính gác kiểm tra 8 huy hiệu) → **Hang Vân Sơn** → **Cao nguyên Liên Minh**.
Trong sảnh Liên minh có Y tá Joy và cửa hàng. Qua cánh cửa lớn là 5 trận liên tiếp, không quay lại được
(Escape Rope cũng không dùng được trong các phòng Tứ Thiên Vương / Nhà vô địch):

| Phòng | Đối thủ | Hệ |
|-------|---------|----|
| 1 | Thiên Vương Lan | Độc |
| 2 | Thiên Vương Võ | Giác đấu |
| 3 | Thiên Vương Huyền | Ma (phòng tối) |
| 4 | Thiên Vương Long | Rồng |
| 5 | Nhà vô địch Khôi | Nhiều hệ, 6 Pokémon |

Thắng mỗi trận thì cửa phong ấn phía sau mở ra. Thua là tỉnh dậy ở sảnh và phải đấu lại từ phòng đầu.
Thắng Nhà vô địch thì đội hình được ghi vào **Điện vinh danh**. **Đã vô địch thì không thách đấu lại được nữa**: bước vào cửa ở sảnh thì người gác cửa chặn lại (`leagueBlocker`).
Bản đồ ở `src/data/mapsChapter5.js`, nhân vật và mục tiêu ở `src/story/league.ts`.

## Hậu truyện: sau khi thành Nhà vô địch

1. Về nhà nói chuyện với **mẹ**: mẹ chúc mừng, dặn sang phòng thí nghiệm vì Giáo sư Oak muốn xem Pokédex.
2. **Giáo sư Oak** xem Pokédex (số loài đã gặp / đã bắt, nhận xét), tặng các Pokémon khởi đầu bạn chưa có,
   tặng **Master Ball** (bắt chắc chắn mọi Pokémon hoang dã, chỉ có một quả, không bán được) rồi kể tin đồn về Pokémon huyền thoại.
3. **Pokémon huyền thoại / huyền ảo** (chỉ có sau bước 2, vẫn có thể là shiny). Nói chuyện với Pokémon trên bản đồ để đấu. Bắt được
   thì mất hẳn; hạ gục thì nó bay đi, ra khỏi bản đồ rồi quay lại là nó lại ở chỗ cũ; thua / bỏ chạy thì nó vẫn đứng đó.

| Pokémon | Nơi | Điều kiện | Cấp |
|---------|-----|-----------|-----|
| Zapdos | Trạm phát cũ góc tây nam Đồi Cột Điện (Xóm Trạm Điện); thợ điện ở đầu đồi kể chuyện | Gọi mưa giông, đấu dưới mưa | 50 |
| Articuno | Hốc đá trên đỉnh Đèo Tuyết; người leo núi ở chân đèo kể chuyện | | 50 |
| Moltres | Cạnh lò nung bỏ hoang ở sân lò gốm, Tuyến đường 7; cụ thợ lò kể chuyện | | 50 |
| Mewtwo | Cuối Hầm băng, Hang Vân Sơn; nhà nghiên cứu ở chân thang kể chuyện | Pokédex đã gặp cả ba chim huyền thoại | 70 |
| Mew | Bãi hoa góc tây bắc Rừng Thông | Nghe cô bé hái hoa ở bãi đầu rừng kể chuyện, mang theo quả Pecha (mỗi lần ló ra ăn một quả) | 40 |

Mục tiêu ở góc màn hình dẫn lần lượt tới từng con (Huyền thoại x/5), xong thì về hoàn thành Pokédex.

### Hoá thạch

Pokémon hoá thạch chỉ có được bằng cách hồi sinh (không cần vô địch, vẫn có thể là shiny):
- **Helix Fossil / Dome Fossil**: trong hốc đá Machoke từng trốn ở hố mỏ cũ, Mỏ Đá Vách Núi (xong nhiệm vụ Bản Vách Đá mới vào được).
  Chỉ lấy được một, cái còn lại bị đá vụn vùi mất.
- **Old Amber**: phòng kín Hang Sơn Động (thang thứ 3 từ tầng hầm).
- **Viện Hoá thạch Núi Đá** (nhà phía đông nam Thành phố Núi Đá, có biển tên): Tiến sĩ Thạch hồi sinh Helix Fossil → Omanyte,
  Dome Fossil → Kabuto, Old Amber → Aerodactyl, Lv 30, vào đội hoặc hộp PC.

Viết trong `src/story/postgame.ts`; Viện Hoá thạch ở `src/data/mapsChapter4.js` (`fossilLab`).

### Đủ 151 loài

Cả 151 loài thế hệ 1 đều có trong game và đều có cách có được: bắt ngoài tự nhiên, Pokémon khởi đầu, quà, hồi sinh hoá thạch,
nhiệm vụ (huyền thoại, Pokémon hiếm) hoặc tiến hoá (`tests/species-151.test.js` kiểm tra). Các loài mới thêm ngoài tự nhiên, ví dụ:
Caterpie / Metapod / Weedle / Kakuna ở Tuyến đường 2 và Rừng Thông, Nidoran ở Tuyến đường 3, Clefairy / Paras / Diglett trong Hang Thạch Nhũ,
Sandshrew / Jigglypuff ở Tuyến 3, Doduo / Exeggcute ở Tuyến 4, Farfetch'd ở Đồng Cối Xay, Electabuzz ở Đồi Cột Điện,
Krabby / Horsea dưới Hồ Gương, Tauros / Kangaskhan / Chansey / Cubone / Magmar ở Tuyến 7, Scyther / Pinsir / Mr. Mime ở Tuyến 9,
Ditto ở Đường Chiến Thắng và Hang Vân Sơn (bảng đầy đủ: `src/data/encounters.ts`, `src/data/extra/`).
- **Moon Stone** (Đá Mặt Trăng): tiến hoá Nidorina → Nidoqueen, Nidorino → Nidoking, Clefairy → Clefable, Jigglypuff → Wigglytuff;
  có một viên trong tầng hầm Hang Thạch Nhũ và bán ở quầy đá tiến hoá. Exeggcute tiến hoá bằng Leaf Stone.
- **Transform / Ditto:** Ditto dùng chiêu gốc **Transform**: biến thành bản sao của đối thủ tới khi rời sân hoặc hết trận, mang loài
  và hình của đối thủ (kể cả màu shiny), chép hệ, các chỉ số trừ HP, bậc chỉ số, đặc tính và bộ chiêu (mỗi chiêu 5 PP); HP, cấp,
  trạng thái, đồ cầm giữ nguyên. Ditto có đặc tính ẩn **Imposter** thì vừa ra sân đã tự biến hình. Hết biến hình là trở lại nguyên
  trạng, lưu game giữa trận luôn ghi dạng gốc (`src/battle/transform.ts`). Mew học Transform ở Lv 10.
- **Đủ mọi đặc tính của 151 loài** theo Gen 5, không loài nào dùng đặc tính tạm thay, ví dụ: Defiant, Competitive, Sniper,
  Tinted Lens, Filter, Sheer Force, Adaptability, Mold Breaker, Unaware, Trace, Download, Frisk, Anticipation, Arena Trap,
  Sand Rush, Sand Force, Snow Cloak, Cute Charm, Poison Point, Early Bird, Harvest, Pickup (hết trận 10% nhặt được đồ theo cấp)
  (`src/battle/abilityEffects.ts`). Friend Guard và Healer chỉ có tác dụng trong trận đấu đôi (game chỉ có trận đơn); các tác dụng
  ngoài trận của Arena Trap / Compound Eyes / Cute Charm (đổi tỉ lệ gặp Pokémon hoang dã) chưa làm. Bản lưu cũ có Pokémon mang
  đặc tính tạm thay được tự đổi sang đặc tính thật của loài khi tải.

## Lưu game

Game **luôn tự động lưu** (âm thầm, không hiện chữ "Đã lưu game"): sau mỗi sự kiện (hội thoại, vào/ra nhà...), mỗi 30 giây và khi ẩn / đóng tab lúc đang đứng yên,
sau mỗi lần mua / bán ở cửa hàng, dùng đồ trong túi, đổi Pokémon ở PC, sau mỗi lượt và ngay khi có kết quả trong trận đấu.
Tắt game giữa một cảnh cốt truyện thì tải lại sẽ xem lại cảnh đó từ đầu.
Mở game ở hai tab cùng lúc: tab nào lưu sau thì tab còn lại thôi lưu (có báo đỏ ở góc màn hình) để không ghi đè tiến độ của nhau.

**Tắt game giữa trận** (đóng tab, mất điện, lỗi...) rồi vào lại: Pokémon giữ nguyên máu, PP, trạng thái lúc đó, bạn đứng tại chỗ cũ.
- Đang đánh Pokémon hoang dã: coi như đã chạy thoát.
- Đang đánh nhà huấn luyện thường: tính là thua, 3-4 ngày sau họ mới chịu đấu lại.
- Thủ lĩnh gym, Tứ Thiên Vương, Nhà vô địch, trận trong cốt truyện: thách đấu lại được ngay (trận cốt truyện thì xem lại cảnh từ đầu).
- Nếu lúc tắt cả đội đã gục thì như thua trận bình thường.

Mở **Cài đặt** bằng phím **Esc** / **X**, nút tròn bánh răng ở cột nút bên trái, hoặc nút **B** cảm ứng trên bản đồ
(`src/ui/SettingsPanel.ts`). Bảng kiểu game PC: cột thẻ bên trái, nội dung bên phải, đáy là **Huỷ / Áp dụng / OK**. Đổi gì cũng
chỉ là nháp, bấm Áp dụng / OK mới có tác dụng; Huỷ, phím quay lại hoặc bấm ra ngoài khung là bỏ nháp. Chuột / cảm ứng: bấm thẻ,
bấm nút, kéo thanh trượt; bàn phím: ↑ / ↓ chọn dòng, ← / → đổi giá trị, xác nhận để bật / tắt, Tab đổi thẻ.

- **Đồ hoạ**: **Chế độ hiển thị** Cửa sổ / Toàn màn hình (điện thoại: khoá màn hình ngang; iPhone Safari không hỗ trợ, dùng
  "Thêm vào Màn hình chính"), **Độ phân giải** (danh sách xổ xuống): **Theo màn hình** (mặc định, game lấp kín màn hình, không viền đen) hoặc
  một cỡ cố định 16:9 / 16:10 / 21:9 / 4:3 (1280×720 … 3840×2160, cửa sổ nhỏ hơn thì thu nhỏ cho vừa). Game luôn cao 720 (chữ,
  nút giữ nguyên cỡ), rộng theo tỉ lệ màn hình từ 960 (4:3) tới 1680 (21:9): bản đồ thấy rộng hơn, nút trên bản đồ bám mép màn
  hình, còn trận đấu / menu / Pokédex vẽ theo khung 960×720 đặt giữa với nền tràn ra hai bên (`uiX`, `centerStage` trong
  `src/ui/helpers.ts`). Đổi cỡ cửa sổ, xoay máy, bật / tắt toàn màn hình thì game tự bố trí lại,
  **Giới hạn FPS** 30 / 60 / Theo màn hình (30 đỡ tốn pin, `src/game/display.ts`),
  **Ánh sáng ngày đêm** và **Hiệu ứng thời tiết** (mưa, tuyết, mưa đá, bão cát) bật / tắt riêng.
- **Chung**: **Cỡ giao diện** (Tự động / 100% / 115% / 130% / 150%): phóng to cột đội hình, cột nút, thanh phím tắt, ô tiền,
  đồng hồ, bảng Pokémon trong khu và khung nhiệm vụ trên bản đồ (cột nút Túi đồ / Pokédex / Thẻ HLV / Cài đặt giữ cỡ 100% để
  không đè lên cột đội hình). Game luôn cao 720 rồi thu cho vừa màn hình, nên trên điện thoại
  nằm ngang (cao ~390 px) mọi thứ nhỏ đi một nửa; **Tự động** (mặc định) phóng to theo chiều cao màn hình (máy tính 100%, điện
  thoại ngang ~130%, tối đa 150%). Màn hình hẹp (khung 4:3, điện thoại dọc) thì tự giảm cho thanh phím tắt và khung nhiệm vụ không
  chồng nhau (`hudScaleFor` trong
  `src/game/display.ts`, `hudScale` / `hudSize` trong `src/ui/helpers.ts`).
  Các ô tích xếp 2 cột:
  - **Tự dùng lại Repel** (mặc định bật): Repel hết hiệu lực thì tự dùng thêm một cái cùng loại nếu túi còn (không dừng lại,
    chỉ hiện dòng báo nhỏ); túi hết thì chỉ báo hết như thường.
  - **Hỏi khi Repel hết** (mặc định tắt): Repel hết hiệu lực thì dừng lại hỏi có dùng thêm không (Có / Không). Bật thì hỏi thay
    cho tự dùng.
  - **Xem nhanh khi gửi PC** (mặc định bật): đội đã đủ 6 mà bắt thêm thì Pokémon tự vào hộp PC; khi bật, về bản đồ hiện khung
    nhỏ bên phải ngay trên khung nhiệm vụ (`src/ui/CatchPreview.ts`, cùng tông túi đồ): cấp, giới tính, hệ, tính cách, đặc
    tính (đặc tính ẩn tô tím) và IV từng chỉ số; đóng bằng ✕, phím xác nhận / quay lại hoặc bấm ra ngoài.
  - **Tên NPC** / **Tên người chơi** (mặc định bật): tên trên đầu NPC (trừ NPC là Pokémon) / người chơi khác.
  - **Hiện D-Pad** (mặc định tắt): nút điều hướng tròn cố định bên trái, cạnh cột nút menu (`src/ui/DPad.ts`).
  - **Cần gạt tương đối** (mặc định tắt): kéo quá vòng cần gạt thì tâm cần gạt dời theo ngón tay (xem Chơi trên điện thoại).

  Các nút: **Bản đồ vùng** (khi đã có bản đồ), **Đổi diện mạo** (mở lại bảng tạo nhân vật, đổi xong nhân vật trên bản đồ đổi
  ngay), tên tài khoản đang đăng nhập và **Đăng xuất**.
- **Điều khiển**: bảng phím ngay trong thẻ (xem mục Phím tắt bên dưới). Không còn cài đặt riêng cho điện thoại hay máy tính:
  chuột và cảm ứng dùng chung một cách.

### Chơi trên điện thoại

Mở game bằng trình duyệt điện thoại (chạy dev cho máy khác trong mạng LAN: `npm run dev -- --host`), nên xoay ngang.
Không có phím chữ thập hay nút A / B: mọi thứ chạm trực tiếp trên màn hình (chuột trên máy tính cũng vậy).

- **Di chuyển — cần gạt tròn** (`src/ui/Joystick.ts`): chạm vào chỗ trống trên bản đồ rồi kéo, cần gạt hiện ngay dưới ngón
  tay; kéo về hướng nào thì đi hướng đó (4 hướng, theo trục kéo nhiều hơn), giữ là đi liên tục, thả tay là dừng. Chạm bắt đầu
  trên nút / ô giao diện (cột nút, ô phím tắt, khung nhiệm vụ...) thì không thành cần gạt. **Cần gạt tương đối** (Cài đặt →
  Chung): kéo ngón tay ra quá vòng thì tâm cần gạt dời theo, đổi hướng chỉ cần kéo ngược một đoạn ngắn.
- **D-Pad** (Cài đặt → Chung → Hiện D-Pad): nút tròn cố định bên trái (cạnh cột nút menu, trên thanh phím tắt), trông như
  cần gạt; chạm / kéo trong vòng về hướng nào thì đi hướng đó, núm chạy theo ngón tay, thả tay là dừng. Dùng song song với
  cần gạt kéo-thả.
- **Thao tác — chạm thẳng:** chạm vào người / đồ vật / bảng hiệu / Pokémon đi theo ngay cạnh nhân vật (hoặc cách 2 ô thẳng
  hàng, vd y tá sau quầy) là quay về phía đó rồi nói chuyện / nhặt / xem; chạm vào chính nhân vật là thao tác với ô phía
  trước. Lời thoại chạm để đọc tiếp, menu / trận đấu / túi đồ chạm vào nút và ô; mở Cài đặt bằng nút bánh răng trên màn hình.
- Trang không cuộn / phóng to khi chạm.

Bản lưu gắn với tài khoản (xem mục Tài khoản & bản lưu trên mạng), đổi máy / trình duyệt chỉ cần đăng nhập lại.

### Tải game nhanh

Mở link là có ngay màn hình **Đang tải** (Poké Ball quay + thanh tiến độ, `#loading` trong `index.html`) thay vì màn đen.
453 hình SVG Pokémon được **gộp thành một file** lúc build (`vite.config.js`: monSvgPack, ~237 KB khi nén): tải một lần thay vì
453 lượt (đã thử atlas ảnh điểm nhưng nặng gấp ~20 lần vì hình là vector). Màn hình chính hiện sau khi nạp đúng vài hình nó cần (3 Pokémon trên màn hình chính, loài làm icon thú cưỡi); 453 hình SVG
Pokémon còn lại nạp ngầm trong lúc người chơi ở màn hình chính (`src/gfx/monImages.ts`, mặt trước trước, rồi lưng, rồi
nghiêng). Hình chỉ giữ dạng ảnh trong bộ nhớ, không đẩy lên GPU, tới lúc cần mới thu thành sprite GBA. Vào game khi chưa
nạp xong thì hiện "Đang tải hình Pokémon… %" chờ nốt. Bản đồ chỉ được vẽ khi bước vào (`ensureMapTextures` trong
`src/gfx/world.ts`), giữ 6 bản đồ gần nhất, bản đồ cũ hơn được giải phóng (trước kia vẽ sẵn cả 101 bản đồ lúc khởi động,
~300MB bộ nhớ).

Hình vẽ bằng code dùng chung (icon vật phẩm, nhân vật, NPC, cây quả, hiệu ứng chiêu...) được **vẽ sẵn lúc build** thành một
ảnh atlas (~580 KB) + bảng vị trí (`scripts/bake-textures.mjs`, plugin `bakedTextures` trong `vite.config.js`, tự vẽ lại khi
code trong `src/` đổi). Bản build tải ảnh đó rồi cắt lại thành từng texture (`src/gfx/bakedTextures.ts`), không chạy code vẽ
lúc mở game: màn hình chính hiện nhanh hơn ~30% (máy tính) / ~25% (điện thoại). Chạy dev vẫn vẽ bằng code để sửa hình thấy
ngay; thử đường tải atlas khi chạy dev: thêm `?baked` vào địa chỉ (cần chạy `npm run bake` trước).
Canvas vẽ hình dùng `willReadFrequently` (nằm ở bộ nhớ thường) và texture tạo bằng `textures.create` thay vì `addCanvas`
(`src/gfx/pixel.ts`): tránh đọc ngược điểm ảnh từ GPU, trước kia chiếm phần lớn thời gian khởi động và chuyển bản đồ.

## Cách chơi

Phím mặc định (mỗi hành động có **phím chính** và **phím phụ**, đổi được trong **Cài đặt → Điều khiển**):

| Phím mặc định | Tác dụng |
| --- | --- |
| Mũi tên / WASD | Di chuyển (chạm nhẹ để xoay người, giữ để đi), chọn trong menu |
| Enter / Space | Nói chuyện, đọc biển báo, xác nhận, đọc tiếp hội thoại (Enter ở bàn phím số cũng như Enter) |
| Esc / X | Quay lại / huỷ; trên bản đồ: mở Cài đặt |
| M | Đội hình (Shift + ↑/↓ trong bảng đội hình: đổi chỗ Pokémon) |
| B | Túi đồ |
| P | Pokédex |
| T | Thẻ Huấn luyện viên |
| N | Bản đồ vùng |
| C | Lên / xuống xe đạp |
| R | Cưỡi Arcanine / đổi cách bơi (cần thú cưỡi) |
| 1 - 6 (cả bàn phím số) | Dùng vật phẩm ở ô phím tắt (trong túi đồ: bấm phím của ô để gán vật phẩm đang chọn) |

Đi tới gờ đất theo chiều dốc xuống là tự nhảy qua (chỉ một chiều).

### Phím tắt (Cài đặt → Điều khiển)

Thẻ Điều khiển trong Cài đặt (`src/ui/SettingsPanel.ts`) là bảng phím **Hành động | Phím chính | Phím phụ**, liệt kê mọi hành động: Đi lên / xuống / sang trái / sang phải, Xác nhận / nói chuyện,
Quay lại / huỷ, Đội hình, Túi đồ, Pokédex, Thẻ HLV, Bản đồ vùng, Cài đặt, Xe đạp, Cưỡi thú, Ô phím tắt 1-6. Mỗi dòng có hai ô
**Phím chính** / **Phím phụ** ghi tên phím ("M", "Enter", "Space", "↑", "Esc", "1", "Numpad 1"...).
- Bấm vào ô (hoặc chọn ô bằng phím hướng rồi bấm phím xác nhận): ô nhấp nháy vàng "…", phím bấm tiếp theo được gán cho ô đó
  (Esc, Enter, Backspace... đều gán được; Tab không gán được). Bấm lại đúng phím cũ hoặc bấm chuột ra chỗ khác là thôi.
- Delete bỏ phím của ô đang chọn (hoặc đang chờ). Không bỏ được phím cuối cùng của di chuyển / xác nhận / quay lại
  (dòng sáng đỏ), nên không bao giờ bị kẹt trong menu.
- Phím mới đang thuộc hành động khác thì **hai bên đổi phím cho nhau** (dòng bị đổi sáng vàng một lúc). Riêng **Quay lại** và
  **Cài đặt** được dùng chung phím (mặc định cùng Esc / X).
- Danh sách dài thì cuộn bằng con lăn chuột / phím hướng. Đổi phím có tác dụng ngay, không cần bấm Áp dụng.
- Phím nhận theo vị trí trên bàn phím (`KeyboardEvent.code`) nên vẫn dùng được khi đang bật bộ gõ tiếng Việt. Bảng phím lưu trong
  cài đặt của trình duyệt (`src/game/settings.ts`, mục `keybinds`), thiếu / hỏng thì dùng phím mặc định. Code: `src/game/keybinds.ts`
  (bảng hành động, đổi phím, tên phím), `src/ui/input.ts` (xác nhận / quay lại / hướng theo bảng phím).
- Lời thoại nhắc phím (vd cậu bé "Bấm P để mở Pokédex") luôn ghi đúng phím đang dùng. Số ở góc ô phím tắt dưới đáy màn hình là
  phím của ô đó.
- Giao diện không có dòng chữ hướng dẫn phím: mọi màn hình (tạo nhân vật, màn hình chính, túi đồ, Pokédex, thông tin Pokémon,
  hộp PC, cửa hàng, bản đồ vùng, trận đấu) chỉ còn nội dung, đóng bằng ✕ / phím quay lại.

Bố cục màn hình trên bản đồ:
- **Góc trái trên:** **cột đội hình** kiểu game MMO: mỗi Pokémon một hàng dạng viên thuốc tối, chân dung tròn bên trái có **vòng HP
  bọc quanh** (xanh / vàng / đỏ, tụt dần theo máu), ký hiệu giới tính + cấp dưới chân dung; bên phải là tên (chữ **S** vàng nếu
  shiny), thanh HP và thanh EXP mảnh, **dấu đồ cầm** (ô vàng có vạch đỏ ở giữa, `src/ui/heldMark.ts`) ở góc trên phải nếu
  Pokémon đang cầm đồ, viên trạng thái xấu cạnh tên; kiệt sức thì cả hàng xám. Rê chuột hiện
  % HP và đồ đang cầm; **bấm vào là mở thẳng màn chi tiết** Pokémon đó; **kéo thả** một hàng lên hàng khác để đổi chỗ trong đội
  (`src/ui/PartyPanel.ts`).
- **Góc phải trên:** giờ, buổi trong ngày, tên bản đồ; ngay dưới là bảng **"Pokémon ở <bản đồ>"** (`src/ui/AreaNav.ts`): mọi
  Pokémon hoang dã của bản đồ, 5 con một hàng, mỗi con đứng trên một bục bầu dục (xanh lá: bãi cỏ, nâu: hang, xanh dương: lướt
  nước / câu cá). Chưa gặp thì biển "?" xám, đã gặp thì hiện hình, đã bắt thì thêm Poké Ball nhỏ ở góc dưới trái bục; loài có
  thể **cầm đồ khi gặp ngoài tự nhiên** thì có dấu đồ cầm ở góc dưới phải. Rê chuột vào một Pokémon thì hiện tên, khoảng cấp
  và buổi xuất hiện ("???" nếu chưa gặp). Ô **Tên bản đồ** ở đáy bảng: gõ tên (không cần dấu) để xem trước Pokémon của bản đồ
  khác, ✕ để quay lại bản đồ đang đứng. Thu gọn bằng nút ▶ ở mép trái.
- **Bên trái, trên thanh phím tắt:** cột nút tròn có nhãn Túi đồ / Pokédex / **Thẻ HLV** / Cài đặt (Đội hình mở bằng cột
  Pokémon góc trái trên hoặc phím M; Bản đồ vùng và Phím tắt nằm trong Cài đặt). Nút **≡** ở góc dưới trái ẩn / hiện cột nút
  (nhớ cho lần sau).
- **Đáy màn hình:** nút ≡, **ô tiền** (đồng ₽ + số tiền), rồi **6 ô phím tắt**, góc mỗi ô ghi phím của ô (mặc định 1-6).
  **Chỗ đi qua được** có ngôi sao vàng nhỏ lóe lên định kỳ (`WorldScene.findPassSpots` / `twinklePassSpots`): cửa các toà
  nhà, mọi ô chuyển bản đồ (lối ra ở mép bản đồ, khúc sông nối hai bản đồ, cửa hang, cầu thang, cửa lớn trong nhà), ô dịch
  chuyển trong gym, thảm cửa ra trong nhà. Lối ra rộng nhiều ô gộp thành một vùng.
  **Góc phải dưới:** khung 2 tab **Hệ thống** / **Nhiệm vụ** (`src/ui/InfoPanel.ts`). Nhiệm vụ: mục tiêu hiện tại. Hệ thống:
  nhật ký thông báo có giờ [HH:MM:SS] (`src/game/systemLog.ts`, giữ 50 dòng gần nhất trong phiên chơi): thời gian còn ở Khu
  Safari, mua vé, giao dịch thành công / không thành, tự dùng Repel, không lưu được (chữ xanh lá); con lăn chuột để
  xem dòng cũ, có dòng mới khi đang xem tab khác thì tab Hệ thống hiện số chưa đọc. Bấm tab đang chọn để thu gọn chỉ còn hàng
  tab.
- **Thẻ Huấn luyện viên** (phím **T** hoặc nút Thẻ HLV, `src/ui/TrainerCard.ts`): tên, thời gian chơi, ngày bắt đầu (bản lưu cũ không
  có thì "—"), tổng số Pokémon (đội + PC), Pokédex đã bắt / đã gặp, số lần vô địch Liên minh, hình nhân vật trên bục, tiền,
  **khung 8 huy hiệu** (chưa có thì bóng đen; rê chuột xem tên huy hiệu và thành phố). Đóng: phím quay lại / phím Thẻ HLV / ✕
  hoặc bấm ra ngoài.
- **Cửa sổ nổi** (túi đồ, Pokédex, hộp PC, thẻ HLV, chi tiết Pokémon; `src/ui/Windows.ts`): mở lần đầu nằm **giữa màn hình**;
  kéo thanh trên cùng để dời, đóng rồi mở lại vẫn **đúng chỗ lần trước** (nhớ cả khi tải lại trang). Các cửa sổ có thể đè lên
  nhau, không bao giờ tự dời / đẩy cửa sổ khác. Bấm vào bất cứ đâu trong một cửa sổ (kể cả nút, ô tìm kiếm) là cửa sổ đó **nổi
  lên trên cùng**. Riêng khung **xem nhanh khi bắt** luôn nằm cố định ngay trên khung nhiệm vụ (khung nhiệm vụ thu gọn hay mở
  thì vẫn ở chỗ đó), không kéo được.
- **Chi tiết Pokémon** (`src/ui/MonDetail.ts`): rê chuột lên một chiêu (điện thoại: chạm) hiện khung chi tiết bên cạnh: tên,
  hệ, PP, hiệu ứng, loại, độ chính xác, sức mạnh. **Kéo một chiêu thả lên chiêu khác** là hai chiêu đổi chỗ (chiêu ở chỗ thả
  trượt sang xem trước); thứ tự mới dùng luôn trong trận. Đang đấu thì không đổi được.
- Rê chuột vào ô phím tắt thì hiện tên vật phẩm. Báo "Đã gán..." (gán phím tắt) nằm giữa đáy màn hình (giữa thanh phím tắt và khung
  nhiệm vụ), dài thì xuống dòng. Mở Pokédex / cửa hàng thì giao diện bản đồ ẩn đi.
- Tên Pokémon dài ở mọi màn hình (đội hình, thông tin, PC, trận đấu, xem nhanh khi bắt) tự thu nhỏ rồi cắt bằng "…", không đè lên
  cấp / thanh HP. Pokémon kiệt sức không có nhãn, chỉ mờ đi và thanh HP trống. Màn thông tin Pokémon có nút ◀ 1/6 ▶ để đổi con bằng chuột.
  Lên cấp trong trận thì hiện chỉ số mới kèm mức tăng (+2 Atk...).

Túi đồ (B) là khung bên phải, một khung lớn bọc cả dải tab các ngăn (ở **bên trái**) lẫn danh sách vật phẩm, ô tìm kiếm (**bấm vào
ô mới gõ**, mở túi không tự vào ô; lọc không cần dấu: "xe dap" ra "Xe đạp", tìm cả mọi ngăn), vật phẩm xếp lưới 2 cột, mô tả hiện
cạnh khung. Trong trận đấu túi đồ cũng dùng khung này. Túi **nổi lên trên**, giao diện bản đồ (cột đội hình, cột nút, đồng hồ,
bảng Pokémon trong khu, thanh phím tắt) vẫn hiện.
- **Bấm vào vật phẩm là dùng luôn** (không còn bảng Dùng / Cho cầm / Gán phím tắt): cần chọn Pokémon thì hiện **thanh ngang giữa
  màn hình** liệt kê đội hình (hình, tên, cấp, máu), bấm / chạm Pokémon là dùng. Đồ chỉ để cầm (Leftovers...) thì chọn Pokémon cho cầm.
- **Cho cầm**: kéo vật phẩm thả thẳng vào Pokémon ở cột đội hình (góc trái trên; ô dưới con trỏ sáng lên).
- **Gán phím tắt** (xe đạp, thú cưỡi, cần câu, thuốc, quả mọng, bóng...): kéo icon thả vào ô dưới đáy (ô dưới con trỏ sáng viền
  vàng), hoặc chọn vật phẩm rồi bấm phím của ô (mặc định 1-6).

**Kéo icon từ ô này thả sang ô khác** trên thanh phím tắt là đổi chỗ hai ô (thả vào ô trống thì chuyển sang). Bấm vào ô còn trống
thì không có gì xảy ra.

Mỗi vật phẩm chỉ nằm một ô (gán sang ô khác thì ô cũ trống), gán lại đúng ô đang có là bỏ gán.
Trên bản đồ bấm phím của ô hoặc bấm chuột vào ô để dùng. Xe / thú cưỡi đang dùng thì ô sáng viền.
Thanh phím tắt ẩn khi đang đánh trận, hội thoại hay mở menu.
Khung nhiệm vụ hẹp, nhiệm vụ dài thì xuống dòng. Khung giờ góc phải trên: **Giờ máy** (trên), **Giờ game** (dưới, 00:00-23:59),
icon buổi trong ngày (mặt trời / mặt trời lặn / trăng) trong vòng tròn viền màu theo buổi; **tên bản đồ đang đứng** in ngay dưới
khung. Bảng Pokémon trong khu thu gọn thì chỉ còn một tab mảnh ◀ sát mép phải. Cột đội hình: ô chưa có Pokémon hiện chấm tròn
xám. Góc trái dưới có khung nền bao cột nút tròn và hàng nút ≡ / tiền / phím tắt, chỗ nối uốn cong (`WorldHud.drawFrame`).

**Câu cá:** không có phím riêng. Đứng quay mặt ra mặt nước rồi **bấm vào cần câu trong túi đồ** (bấm là dùng ngay, không hỏi
Dùng / Gán phím tắt; xe đạp và thú cưỡi cũng vậy) hoặc dùng **ô phím tắt** đã gán cần câu. Không quay mặt ra mặt nước thì báo
"Hãy đến nơi có hồ nước hoặc đứng quay mặt về phía mặt nước để sử dụng". Cần câu tặng dọc đường để Pokémon câu được không mạnh
vượt đội:
| Cần | Ai tặng | Câu chuyện |
|-----|---------|------------|
| Cần câu cũ | Ông lão bến câu Hồ Gương (Tuyến đường 6) | Tặng nhà huấn luyện trẻ đi ngang (ngư dân hồ Pallet chỉ đường tới ông) |
| Cần câu tốt | Ông Câu Suối, bờ suối Tuyến đường 9 | Tặng người đi được tới rừng tre |
| Cần câu siêu | Lão Ngư Hồ Lạnh, bờ tây Hồ Lạnh (Tuyến đường 10) | Có cần câu tốt thì lão kể chuyện Gyarados chúa giật đứt dây, kéo lão ngã xuống hồ băng; nhờ hạ nó (Gyarados Lv 46, bắt được). Thắng hoặc bắt được thì lão tặng cần câu siêu; thua / bỏ chạy thì thử lại sau |

- **Túi đồ** (B, `src/ui/BagPanel.ts`): khung màu than chì, đầu khung có icon ba lô + tên ngăn đang mở, ô tìm kiếm nhỏ (nút ✕
  xoá sạch chữ, kể cả khi đang gõ: gõ tiếp là gõ lại từ đầu) và nút ✕ đóng túi. Dải tab dọc **bên trái chỉ có icon** (rê chuột hiện tên ngăn, Tab / PageUp / PageDown để đổi ngăn),
  vật phẩm xếp thành lưới ô nhỏ (icon, tên, "x5"), danh sách dài thì **cuộn bằng con lăn chuột**. Mô tả vật phẩm chỉ hiện khi rê
  chuột (hoặc di phím) tới vật phẩm.
- **Pokémon hoang dã cầm đồ** (`src/data/wildHeld.ts`): một số loài khi gặp ngoài tự nhiên (bãi cỏ, lướt nước, câu cá) có tỉ lệ
  đang cầm sẵn một món đồ (vd Farfetch'd 20% Sharp Beak, nhiều loài 5% đồ tăng sức hệ). Bắt được thì
  Pokémon giữ nguyên món đồ đó.

- **Pokémon đầu đội đi theo bạn** trên bản đồ, quay mặt trước / lưng / nghiêng theo hướng đi. Nhân vật hiện ở cỡ 0.85 (cao ~1.3 ô) và Pokémon đi theo nhỏ
  bằng 3/4 cỡ cũ (`src/gfx/player.ts`: `CHAR_SCALE`, `FOLLOWER_SCALE`), rồi **to nhỏ theo chiều cao thật của loài** trong
  Pokédex (`src/data/followStyle.ts`: `followSize`, thang log, từ 0,85 tới 1,7 lần): Pikachu nhỏ, Charizard to hơn hẳn,
  Snorlax / Onix cao gần bằng nhân vật; bóng dưới chân cũng to theo.
- **Phòng thí nghiệm Pallet** to hơn nhà dân (7x5 ô, mái ngói vàng đất khung kim loại, tường đá, cửa gỗ ô kính; `gfx/world.ts`:
  `drawLab`). Bên trong (14x12): máy hồi phục lục giác lớn, kệ máy móc sát tường, bàn mặt vàng đặt 3 Poké Ball trên thảm xanh,
  bục nhỏ đặt bóng Pikachu sau lưng Giáo sư Oak, 4 buồng chăm sóc ở cuối phòng.
- **Pokémon Center** (16x12): quầy chữ U đỏ, máy hồi phục đứng sau quầy, TV, thang cuốn hai bên (trang trí), máy PC, logo tròn
  trên sàn, hai góc dưới vát chéo. Đồ đạc lớn nhiều ô vẽ theo `props` của bản đồ (`src/gfx/props.ts`, ô chân đồ đạc là `g`).
- **Đội hình** (M): bấm (hoặc Enter) vào một Pokémon là mở thẳng **màn chi tiết**. **Kéo thả** một Pokémon lên Pokémon khác
  (chuột / cảm ứng; con được kéo nổi theo con trỏ, con sắp bị đổi sáng viền xanh) là đổi chỗ. Con đứng đầu là con đi theo bạn
  và ra trận trước (nếu đã gục thì con còn đứng đầu tiên ra trận). Đóng màn chi tiết / đổi chỗ xong thì bảng mở lại ở đúng con đó.
- **Cho Pokémon cầm đồ**: màn chi tiết có ô **Đồ cầm** ở góc trên trái. Bấm vào ô (hoặc phím B) mở túi đồ ngay bên cạnh
  (đè lên cột chỉ số, chỉ có đồ cầm được, cuộn chuột, rê chuột xem mô tả). Kéo icon vật phẩm thả vào ô là cho cầm (món đang cầm
  tự cất vào túi); kéo món đang cầm thả vào túi là cất đi. Túi vẫn mở khi bấm ← → sang Pokémon khác, tiện cho cả đội cầm đồ.
  Trong túi đồ ngoài bản đồ: kéo vật phẩm thả vào Pokémon ở cột đội hình là cho cầm.
  Loài đi bộ thì bước mượt, hơi lắc lư; loài không có chân (cá, Poliwag, Geodude, Voltorb...) thì nhảy;
  loài có cánh (Pidgey, Zubat, Charizard...) bay lơ lửng và vỗ cánh; Gastly, Koffing, Magnemite... thì bồng bềnh (`src/data/followStyle.ts`).
  Quay mặt vào nó và bấm Enter thì nó nhảy lên và kêu tiếng của loài mình (vd: "Pika pika!"). Đã gục vẫn đi theo như bình thường.
- **Ngày đêm**: 1 ngày thật = 3 ngày trong game (1 giờ game = 20 phút thật). Mỗi ngày game chia đều 3 buổi
  **ban ngày 06:00-14:00 → chạng vạng 14:00-22:00 → ban đêm 22:00-06:00**, mỗi buổi 2 giờ 40 phút thật (0 giờ thật là 06:00 giờ game),
  nên buổi nào cũng gặp được vào nhiều khung giờ thật khác nhau. Buổi chiều và ban đêm thì cửa sổ nhà sáng đèn.
  Không chỉnh buổi được trong Cài đặt, vì **có Pokémon chỉ xuất hiện vào một buổi** (vd: Oddish, Meowth, Drowzee ban đêm;
  Pikachu, Ponyta, Slowpoke ban ngày; Growlithe chạng vạng). Cùng một loài có thể khu này cả ngày, khu khác chỉ một buổi. Bảng khu vực góc phải đánh dấu ☀ / ◐ / ☾ cho các loài này,
  ngoài buổi đó thì hình mờ đi. Loài không có dấu xuất hiện cả ngày. Bụi cỏ và lướt nước chia theo buổi; trong hang và khi câu cá thì loài nào cũng có cả ngày.
  **Thời tiết theo vùng** (`src/game/weather.ts`, 3-7 phút đổi một lần): vùng thường 15% **mưa**; vùng tuyết (Làng Đèo Tuyết, Thành phố Sương Mù)
  80% **tuyết rơi**, 20% **mưa đá**; vùng núi đá (Tuyến đường 8, Bản Vách Đá, Thành phố Núi Đá) 80% **bão cát**.
  Gặp trận đấu ngoài trời thì thời tiết theo vào trận và kéo dài suốt trận: mưa (tăng chiêu hệ Nước, giảm hệ Lửa),
  mưa đá và bão cát (cuối mỗi lượt gây sát thương Pokémon không chịu được). Tuyết rơi chỉ là cảnh, không ảnh hưởng trận đấu.
  Tắt "Ánh sáng ngày đêm" / "Hiệu ứng thời tiết" trong Cài đặt chỉ tắt phần hình ảnh, thời tiết vẫn có tác dụng trong trận.
  Vào nhà / hang là thời tiết tắt ngay (hạt mưa, tuyết đang rơi biến mất luôn); ra ngoài trời đang mưa thì mưa phủ kín màn hình
  ngay, không rơi dần từ trên xuống (`src/gfx/ambience.ts`: `setPrecip`).
- **Vật phẩm rơi** (quả Poké Ball nằm trên đất): đứng cạnh, quay mặt vào và bấm Enter để nhặt. Mỗi món chỉ nhặt được một lần
  (Rare Candy thì 3 ngày sau có lại). Vật phẩm giấu ở chỗ khuất để đi khám phá: **sau ngọn cây thông** (chỉ ló ra một nửa),
  trong hốc giữa các hàng cây / vách đá, cuối ngõ cụt, xa đường chính; có món nằm **giữa bụi cỏ** (Pallet, tuyến 2, 4, 7, 9)
  và có món **trên cồn cát giữa hồ / sông** (hồ Tuyến 3, Hồ Gương Tuyến 6, Hồ Lạnh Tuyến 10, bãi bồi Sông Lục Bình): phải lướt nước tới
  mới nhặt được.
- **Sông, hồ** (lướt nước, sau Gym Sông Nước): có **cồn cát** (ô cát `d`) để lên bờ nhặt đồ, **kình ngư bơi dưới nước** (thấy bạn là
  bơi tới thách đấu, như nhà huấn luyện trên bờ) và ngư dân thách đấu trên cồn cát Sông Lục Bình. Cấp ngang Pokémon lướt nước của khu.
- **Nước trong hang:** như game gốc, một số hang có hồ / suối ngầm (ô `w` trong `CAVE_TILES`). Đi bộ thì nước chắn đường, đường chính
  qua hang vẫn đi bộ được; có Pokémon biết Surf (HM03, sau Gym Sông Nước) hoặc thú cưỡi Lapras thì xuống nước, gặp Pokémon khi lướt
  nước, câu cá bằng cả 3 loại cần (nhóm "Dưới nước" ở bảng góc phải). Trận dưới nước trong hang có nền trần đá, mặt nước ngầm tối
  gợn sóng (trận dưới nước ngoài trời cũng vẽ gợn sóng thay cho khóm cỏ).
  | Hang | Nước | Đồ chỉ lướt nước mới tới |
  |------|------|--------------------------|
  | Hang Thạch Nhũ – Tầng hầm | Hồ ngầm giữa hai hành lang | Leftovers trên cồn đá giữa hồ |
  | Hang Sơn Động – Tầng hầm | Suối ngầm chảy ngang | Black Glasses, 3 Ultra Ball trong hang nhỏ bờ nam |
  | Hang Vân Sơn – Tầng hầm | Hồ băng ngầm | 2 Max Revive trên cồn băng, 5 Ultra Ball trong hốc đá |
  | Hang Vân Sơn – Hầm băng | Vũng nước băng (lướt nước, câu Seel / Dewgong / Cloyster) | (chỗ Mewtwo vẫn đi bộ tới được) |
  | Mỏ Đất Sét | Hố ngập nước | Water Stone trên mỏm đá cuối hố |

  Pokémon dưới nước trong hang: Psyduck / Golduck, Slowpoke / Slowbro, Krabby / Kingler, Golbat; câu: Magikarp (cần cũ), Goldeen /
  Poliwag / Krabby / Shellder (cần tốt), Kingler / Seaking / Seadra / Gyarados / Cloyster / Dewgong (cần siêu); hang băng có Seel,
  Dewgong, Lapras. Cấp cao hơn Pokémon trên cạn của hang một chút vì phải có Surf mới tới. Mặt nước xanh lục thẫm gợn sóng, bờ đá lởm
  chởm (hang băng: nước xanh lạnh, viền băng trắng, mảnh băng trôi). Test: `tests/cave-water.test.js`.
- **Hàng rào gỗ** (ô `H`, cản đường, tự nối với ô hàng rào bên cạnh): rào ngăn Pallet với bụi cỏ phía bắc, rào quanh vườn
  quả mọng Lò Gốm, ruộng lúa Xóm Cối Xay và Thành phố Lúa Vàng (luôn chừa lối đi).
- **Nói chuyện với NPC**: đứng phía nào bắt chuyện thì NPC quay về phía đó (kể cả người đứng yên, nói qua quầy, nhà huấn luyện),
  người đang ngồi (mẹ trên sofa) cũng quay người nhưng vẫn ngồi, nói xong quay lại nhìn vào bàn; NPC đang đi thì bước nốt rồi mới quay lại nói.
- **Hoa lá**: ngoài hoa và bụi lá vẽ tay, mỗi bản đồ ngoài trời được rải thêm lác đác hoa (`f`) và bụi lá (`h`, đi qua được) trên ô cỏ
  thường, cố định theo toạ độ, chừa đường đi, cửa, lối ra và đồ vật (`decorate` trong `src/data/map.ts`; bản đồ nào không muốn thì
  `noDecor: true`).
- **Đồ trang trí ngoài trời** (vẽ trong `src/gfx/decor.ts`, ký tự ô trong `src/data/tiles.ts`): sân đất nện `a` (đi được, mép lượn
  mềm vào cỏ, liền mạch với đường; đồ đặt giữa sân tự có nền đất) trước Pokémon Center / Poké Mart / gym và quanh nhà,
  ghế công viên `EE` (2 ô), thùng rác `u`, đèn đường đôi `Q` (thắp sáng ban đêm như cột đèn lồng), bồn hoa `P` (các ô liền nhau
  nối thành một bồn dài, đặt hai bên cửa gym), bờ cây xén thấp `e`, gốc cây `k`, khúc gỗ đổ `XX`, cây tán tròn `OO/OO`
  (khối 2x2, có cây lá thu cam) và **cây hoa anh đào lớn** `Y` (ký tự đặt ở gốc, chỉ gốc là ô cản; tán hồng rộng 3x3 phủ các ô
  phía trên, đi bên dưới tán được). Mọi thị trấn, thành phố, làng và tuyến đường đều có; phần nhô cao (lưng ghế, đầu đèn, tán cây)
  vẽ đè lên nhân vật đứng phía sau. Không đặt đồ cản ngay trên khối cây thông (ngọn thông che mất), trên lối đi, trước cửa,
  trước biển báo, chỗ hái quả, chỗ đứng / tầm nhìn NPC; `tests/decor.test.js` kiểm tra đủ khối và bản đồ vẫn liền mạch như cũ.
- **Cột đèn lồng** `l`: cột gỗ sơn son cao ~2.5 ô trên đế đá, xà mái cong vểnh hai đầu, hai đèn lồng đỏ treo hai bên (chóp và tua
  vàng); ban đêm hai chiếc đèn sáng đỏ cam. **Thành phố Đèn Lồng** (`lanternGarlands: true`) có dây đèn lồng nhỏ đỏ / vàng giăng
  võng giữa các cột cùng hàng (cách nhau 2-8 ô) như phố đèn lồng ngày hội, ban đêm đèn trên dây cũng sáng (`src/gfx/decor.ts`,
  `lanternGarlands` trong `src/data/tiles.ts`).
- **Cây quả mọng** trồng thành **dãy 2-3 cây liền nhau trên một luống đất cày**, rải đều dọc hành trình (tuyến đường, làng,
  thành phố; vài nơi có 2 dãy), từ Tuyến đường 2 trở đi. Đứng trước cây bấm Enter để hái 1-3 quả (chỉ báo số quả hái được), 2-3 ngày sau cây ra quả lại;
  bấm lại cây vừa hái thì chỉ nhắc "Bạn vừa mới thu hoạch. Hãy chờ vài ngày nữa để cây ra hoa và kết quả nhé!";
  cây đang ra hoa / quả đang lớn thì báo giai đoạn và còn bao lâu nữa chín.
  Đang đạp xe hay cưỡi Arcanine vẫn hái thẳng được, không phải xuống.
  **Vườn quả mọng Lò Gốm** (phía nam Thành phố Lò Gốm, giữa / cuối hành trình) có 8 dãy x 3 cây: đủ mọi loại quả hồi phục
  và mỗi loại quả giảm EV (Pomeg, Kelpsy, Qualot, Hondew, Grepa, Tamato) 2 cây. Sitrus / Figy chỉ mọc sau khi trả gói hàng
  cho Poké Mart Lục Bình, Lum sau khi xong chương 1. Vị trí các dãy khai báo bằng `berryRow` (`src/data/berryRows.js`).
- Đi vào **bụi cỏ cao** ở Pallet sẽ gặp Pokémon hoang dã: Rattata, Pidgey, thỉnh thoảng mới gặp Poliwag (hiếm).
- Bụi cỏ **sẫm màu** (từ Tuyến đường 2 trở đi) có Pokémon mạnh hơn, và có cả Pikachu, Growlithe.
- **Pokémon Center** (mái đỏ, cái đầu tiên ở Thị trấn Lục Bình): vào trong, nói chuyện với **Y tá Joy** qua quầy để hồi đầy máu cho cả đội (Chansey đứng phụ bên cạnh Joy ở mọi Pokémon Center).
  Joy đặt Poké Ball lên máy hồi phục, máy nháy sáng rồi xong (không có bảng "Đang hồi phục..." che màn hình).
  Ở Pallet thì về nhà nói chuyện với mẹ để hồi phục.
- **Poké Mart** (mái xanh): vào trong, nói chuyện với **nhân viên** qua quầy để **mua** bóng, thuốc, Repel...
  hoặc **bán** đồ với giá bằng nửa giá mua. Hàng mở dần: Lục Bình lúc đầu chỉ có đồ cơ bản, càng về sau càng nhiều hàng tốt.
  Bắt đầu với 10.000₽.
- Trong nhà, đi xuống thảm ở cửa để ra ngoài.
- **Nhà huấn luyện** đứng gác đường: đi vào tầm nhìn của họ là bị thách đấu.
  Đấu với nhà huấn luyện thì không chạy được, không bắt được Pokémon của họ.
  Thắng thì được tiền thưởng và thêm 50% EXP. Nhà huấn luyện dọc đường và trong hang đấu lại được sau 3-4 ngày thật
  (tiện luyện cấp và kiếm tiền): đã thua thì không chặn đường nữa, nói chuyện với họ để được hỏi đấu lại. Đội hình lúc đấu lại
  mạnh lên theo Pokémon mạnh nhất của bạn (kém 3 cấp) và tiến hoá đúng cấp.
  Người trong gym, thủ lĩnh, Tứ Thiên Vương và nhân vật cốt truyện thì không đấu lại.
  Vừa gặp Pokémon hoang dã vừa bị nhà huấn luyện nhìn thấy cùng lúc thì đánh Pokémon hoang dã trước, xong họ mới tới.
- Thua trận thì mất 5% số tiền (tối đa 25.000₽) và tỉnh dậy ở Pokémon Center đã vào gần nhất (chưa vào thì ở nhà).
- Nói chuyện với dân làng và đọc biển báo để nghe mẹo chơi.
- Đánh cho Pokémon hoang dã yếu đi rồi mới ném Poké Ball thì dễ bắt hơn.
- Hạ gục hay **bắt được** Pokémon hoang dã đều nhận EXP và EV như nhau (như từ Gen 5), chia cho các Pokémon đã ra sân và còn đứng.
- **EXP theo chuẩn Gen 5**: EXP nhận = (EXP gốc × cấp đối thủ) / (5 × số Pokémon chia nhau) × ((2 × cấp đối thủ + 10) / (cấp đối thủ + cấp mình + 10))^2.5 + 1,
  Pokémon của nhà huấn luyện x1.5, cầm Lucky Egg x1.5. Hạ Pokémon cấp cao hơn mình được nhiều EXP hơn, hạ Pokémon yếu hơn hẳn thì được ít đi.
  **EXP cần để lên cấp theo nhóm tăng trưởng của loài** (Fast / Medium Fast / Medium Slow / Slow, như game gốc): vd Charmander, Pidgey
  thuộc Medium Slow, Snorlax thuộc Slow. Bản lưu cũ tự đổi sang đường cong mới, giữ nguyên cấp và phần trăm thanh EXP.
- Tên chỉ số dùng tiếng Anh viết tắt ở mọi nơi: **HP, Atk, Def, Sp.Atk, SpD, Spe** (Accuracy / Evasion cho độ chính xác / né tránh).
  Bậc chỉ số trong trận hiện bằng thẻ (Atk, Def, Sp.Atk, SpD, Spe; Accuracy / Evasion không hiện thẻ): của đối thủ nằm ngay dưới thanh HP,
  của mình nằm trên khung tên; thông báo dạng "Squirtle của đối thủ bị giảm Atk!".
- Ném Poké Ball: nắp bóng bật lên theo bản lề (vẫn dính với thân), luồng sáng đỏ hút Pokémon vào, đóng nắp rồi lắc.

## Pokédex

Pokédex có đủ 151 Pokémon thế hệ 1, mở dạng cửa sổ nổi trên bản đồ (phím P, hoặc bấm vào Pokémon trong bảng Pokémon hoang dã):

- **Bên trái:** lưới Pokémon 5 cột (số, hình nhỏ, dấu Poké Ball nếu đã bắt, bóng đen nếu chưa gặp), ô **Ẩn chưa gặp**, số đã
  bắt / đã gặp, ô **tìm kiếm** theo tên hoặc số (tên chỉ tìm ra loài đã gặp).
- **Bên phải:** số, tên, loài, hệ, hình, chiều cao, cân nặng, **biểu đồ lục giác chỉ số gốc**, mô tả, đặc tính (đặc tính ẩn ghi
  "(ẩn)"), danh sách **chiêu thức** học theo cấp (tab **Khắc hệ** bên cạnh), danh sách **nơi xuất hiện** (bản đồ, cách gặp: bụi
  cỏ / hang / lướt nước / từng loại cần câu, khoảng cấp, buổi trong ngày).
- Phím: phím hướng chọn, PgUp / PgDn sang trang, F hoặc / để tìm, H ẩn chưa gặp, Tab đổi Chiêu thức / Khắc hệ, phím quay lại /
  phím Pokédex đóng. Ô tìm kiếm chỉ ghi "Tên hoặc số", không có dòng hướng dẫn phím.
- Code: `src/scenes/PokedexScene.js`, các phần trong `src/ui/dex/`.

Thông tin hiện theo mức độ:

- **Chưa gặp:** bóng đen, không có thông tin.
- **Đã gặp** (vào trận với nó): hiện ảnh, tên, loài, hệ.
- **Đã bắt:** hiện đầy đủ chiều cao, cân nặng, đặc tính, chỉ số gốc, khắc chế hệ, mô tả Pokédex, tỉ lệ bắt…

Dữ liệu nằm trong `src/data/pokedex.json`, được lấy từ [pokemondb.net](https://pokemondb.net/pokedex/stats/gen1) bằng script:

```bash
node scripts/import-pokedex.mjs
```

Trang đã tải được lưu ở `.cache/pokemondb/`. Muốn tải lại từ đầu thì xoá thư mục đó.
Phần "khắc chế hệ" lấy theo pokemondb nên đã tính cả đặc tính (ví dụ Levitate miễn hệ Đất).

## Hình ảnh

Phong cách pixel art kiểu Gen 5 (giống PRO), toàn bộ vẽ bằng code:

- **Bản đồ** (`src/gfx/world.ts`): ô 16×16, bụi cỏ cao dạng khóm lá, cây thông cao 3 ô (ngọn cây che nhân vật đi phía sau),
  nhà mái ngói, cửa sổ có rèm, biển báo gỗ, hồ nước có sóng. Sông chảy ra tận mép bản đồ và luồn dưới cầu; cầu ngang (đông - tây)
  có ván dọc và lan can hai bên mặt nước; góc ao bo tròn; cồn cát tự vẽ mép bờ, cồn 2×2 trông như đảo tròn; cụm đá nhỏ là tảng đá
  tròn (bản đồ tuyết có tuyết phủ, nghĩa trang giữ bia mộ vuông); trong hang vách đá có mép sáng và bóng đổ. Cửa hàng xe đạp bày
  xe trên giá; sảnh Liên minh và các phòng Tứ Thiên Vương có thảm theo màu từng phòng. Mặt nước nông không có cá (câu thì báo nước
  nông). Test `tests/map-polish.test.js` giữ các quy tắc: nhà đứng trên nền trống, ngọn thông không che đồ / biển báo, ghế quay ra
  chỗ trống, gờ đất không đáp lên đồ trang trí, cầu nối đất hai đầu.
- **Nhân vật** (`src/gfx/player.ts`): dáng chibi đầu to, viền tối theo màu kề bên.
- **Pokémon:** vẽ từ hình SVG trong `src/assets/pokemon-svg/` (mặt trước, lưng `-back`, nghiêng `-side`; **cả 151 loài của Pokédex
  đều có đủ 3 hướng**, kể cả các loài chỉ xuất hiện trong Pokédex như dòng Caterpie / Weedle / Nidoran, Clefairy, Scyther, ba chim
  huyền thoại, Mewtwo, Mew; mỗi dòng tiến hoá chung bảng màu, bóng đen "chưa gặp" của mỗi loài đều nhận ra được; hình tạm vẽ bằng
  code chỉ còn là dự phòng khi thiếu file) rồi tự chuyển thành sprite kiểu GBA (`spriteFromImage` trong
  `src/gfx/pixel.ts`): tối đa 15 màu như bảng màu 16 ô của GBA, màu 15-bit, viền tối theo màu kề bên.
  Trận đấu / Pokédex / thông tin Pokémon dùng sprite 64×64, Pokémon đi theo 20×20 (Pokémon đứng cạnh NPC như Meowth của
  Team Rocket 16×16), thu nhỏ kiểu lấy màu đa số cho mảng màu sạch, không đục; tất cả phóng to ×3
  để mỗi pixel to bằng pixel của bản đồ và nhân vật. Sửa SVG bằng Inkscape hoặc Figma.
  Toàn bộ 151 loài đã được rà soát lại bằng cách so với hình tham khảo (artwork + sprite trước / sau / shiny) ở cỡ 64px: phần lớn
  vẽ lại cho đúng dáng (Nidoran / Nidorina / Nidorino đi bốn chân, Growlithe / Arcanine / Persian / Ponyta / Rhyhorn bốn chân,
  Machamp đủ 4 tay, Graveler 4 tay, Kabutops mũ nhọn, Magmar, Golduck, Gloom, Victreebel, Sandshrew, Geodude xám...),
  Chansey có thêm mặt sau và mặt nghiêng; màu shiny cập nhật theo bảng màu mới. Hình là vector tự vẽ, không dùng ảnh gốc.
  **Aerodactyl** dùng sprite pixel vẽ tay 64×64 (`src/assets/pokemon/aerodactyl.png`, `aerodactyl-back.png`): tư thế như sprite
  Gen 5 (đầu cúi há miệng, cánh giơ cao, đuôi cong qua lưng), viền 1px, dải 3–5 sắc độ mỗi phần, không bị nhoè như hình vector
  thu nhỏ; mặt nghiêng (Pokémon đi theo) vẫn dùng SVG cùng bảng màu. Shiny đổi thân hồng, cánh xanh.
- **Pokémon shiny** (`src/data/shiny.ts`): mỗi loài có bảng màu shiny riêng theo game gốc (Charizard đen cánh đỏ,
  Gyarados đỏ, Pikachu vàng cam, Magikarp vàng kim, Ponyta lửa xanh...), chỉ đổi phần thân / bụng / cánh / mai / hoa,
  mắt và lửa đuôi giữ nguyên. Hình vẽ bằng code thì vẽ lại bằng màu shiny; hình SVG / PNG thì đổi màu theo vùng sắc độ
  (`recolorHues` trong `src/gfx/pixel.ts`; thân xám như Onix, Geodude, Rhyhorn thì đổi theo độ sáng). Áp dụng cho trận đấu, Pokémon đi theo, menu đội hình, thông tin Pokémon.
  Tên Pokémon shiny có chữ **S** vàng đứng trước ở mọi nơi (trận đấu, cột đội hình, menu đội hình, thông tin, PC;
  `src/ui/shinyMark.ts`). Vào trận thì bùng một vòng
  sao lấp lánh rồi thỉnh thoảng lấp lánh lại; Pokémon đi theo / thú cưỡi là shiny thì lấp lánh trên bản đồ (`src/gfx/shinyFx.ts`).
- **Màn trận đấu:** 4 nút lớn có biểu tượng (Chiến đấu, Pokémon, Túi, Chạy) ở góc phải dưới; chiêu là nút màu theo hệ kèm PP.
  Thanh HP không hiện số: rê chuột vào thanh HP (của mình hay đối thủ) thì hiện % HP còn lại, bấm vào thì ghim % một lúc.
  Code: `src/ui/BattleMenus.ts`, `src/ui/MonsterInfo.ts`.
- **Tạo nhân vật** (Chơi mới): giới tính (Nam / Nữ), kiểu tóc (8), màu tóc (8), màu da (5), trang phục (8), màu mắt (5),
  nút Ngẫu nhiên, xem trước nhân vật đi vòng quanh cạnh Giáo sư Oak. Mặc định là **áo ba lỗ trắng, quần short**, không mũ,
  không ba lô. Lưu trong bản lưu (bản lưu cũ giữ diện mạo cũ); `src/ui/CharacterCreator.ts`, lựa chọn ở `src/data/playerCustom.ts`.
- **Trong nhà:** giường đơn có đầu giường gỗ, gối, chăn kẻ ô; chậu cây cảnh lá (2 loại: cây lá rộng chậu đất nung, cây lưỡi hổ
  chậu sứ); tủ sách, bàn học, tủ lạnh, tủ bếp dựng sát tường; TV, bàn, thảm xếp thẳng hàng; tranh, đồng hồ, lịch treo tường.
- **Cây quả mọng** mọc trên luống đất cày (nâu sẫm, bo tròn, các cây cạnh nhau chung một luống); bụi cây có quả / hoa rõ màu.
- **Thú cưỡi** (Arcanine trên cạn, Lapras dưới nước) dài khoảng 2 ô, đủ hướng xuống / lên / ngang với 2 nhịp bước;
  người ngồi kẹp giữa thân và đầu / mông thú (`src/gfx/mounts.ts`).
- **Hiệu ứng chiêu** (`src/gfx/moveFx.ts`): pixel art kiểu GBA, mỗi chiêu một kiểu: cào (Scratch, Slash), cắn (Bite, Crunch),
  đấm / đá / tát (Mega Punch, Fire Punch, Mega Kick, Pound), roi mây (Vine Whip), lá dao, tia nước (Water Gun, Hydro Pump),
  bong bóng, lướt sóng, thác nước, lửa phun, Fire Blast hình sao, sét (Thunderbolt, Thunder từ trời), tia băng / tia siêu linh,
  sóng siêu linh, đá ném / đá lở / mũi đá, động đất, lốc xoáy, kim độc, khói độc, hút máu, tự nổ...
  Chiêu trạng thái cũng có hiệu ứng riêng (sóng âm, phấn, ánh mắt, tim, lửa ma, sóng điện). Bảng gán chiêu ở `MOVE_FX`;
  chiêu chưa gán tự chọn kiểu theo hệ và loại chiêu.
- **Chọn chiêu trong trận**: khung thông tin hiện hệ, loại chiêu (vật lý / đặc biệt / trạng thái), sức mạnh, độ chính xác,
  hiệu ứng phụ (vd "10% gây bỏng", "Luôn ra đòn trước"), thanh PP đổi màu khi sắp hết và gợi ý khắc chế đối thủ
  (`src/battle/moveInfo.ts`).

### Dùng sprite thật

Thả file PNG vào `src/assets/pokemon/`, tên file trùng với id của Pokémon:

- `pikachu.png`: mặt trước
- `pikachu-back.png`: mặt sau (không bắt buộc), dùng khi là Pokémon của mình trong trận và khi đi theo

PNG được ưu tiên hơn SVG. Ảnh tự co giãn cho vừa khung.
Thêm file xong thì khởi động lại `npm run dev`.

## Cấu trúc code

```
src/
  main.js              Khởi tạo game
  config.js            Kích thước màn hình, ô bản đồ, font
  data/                Dữ liệu game, sửa ở đây để cân bằng
    pokedex.json       Dữ liệu 151 Pokémon (tạo bởi scripts/import-pokedex.mjs)
    monsters.js        Pokémon chơi được trong game: tiến hoá, hình tạm (chiêu học lấy từ learnsets.json)
    learnsets.json     Chiêu học theo cấp (FireRed/LeafGreen) và khi tiến hoá (tạo bởi scripts/import-learnsets.mjs)
    moves.js           Chiêu thức
    types.js           Hệ và bảng tương khắc
    encounters.js      Pokémon xuất hiện ở từng khu bụi cỏ, mặt nước, hang
    map.js             Bản đồ Pallet (4 ngôi nhà), trong nhà, lớp GameMap
    mapsChapter2.js    Tuyến đường 2, Thị trấn Lục Bình, Sông Lục Bình, Hang Thạch Nhũ, Đồi Gió...
    berryRows.js       Dãy cây quả mọng (berryRow) dùng chung cho mọi bản đồ
    mapsChapter3-5.js  Bản đồ hành trình các gym còn lại và Liên minh
    mapsVillages.js    8 làng nhỏ trước các thành phố có gym
    tiles.js           Ký tự ô trên bản đồ, đồ trang trí ngoài trời (ghế, đèn đường, cây hoa...)
    region.js          Bản đồ vùng Sơn Thủy (phím N)
    badges.js          8 huy hiệu
    abilities.js       Đặc tính
    npcs.js            Dân làng, nhà huấn luyện (đội hình, tiền thưởng, câu thoại)
    items.js           Vật phẩm, giá bán, hàng trong Poké Mart
    natures.js         Tính cách
    shiny.js           Màu shiny của từng loài
    stats.js           Tên chỉ số
    pokedex.js         Tra cứu Pokédex (đọc pokedex.json)
    followStyle.js     Pokémon đi theo: kiểu di chuyển, tiếng kêu
  assets/
    pokemon-svg/       Hình Pokémon (SVG)
    pokemon/           Sprite PNG thật (tuỳ chọn, ưu tiên hơn SVG)
    ui/                Poké Ball
  game/                Pokémon (tạo, lên cấp, tiến hoá), trạng thái người chơi, lưu game, cài đặt, đồng hồ trong game,
                       dùng vật phẩm, đồ cầm, quả mọng, Repel, lịch đấu lại của nhà huấn luyện
  battle/formulas.ts   Công thức sát thương, bắt Pokémon, EXP, bỏ chạy
  battle/status.ts     Trạng thái (độc, bỏng...), hiệu ứng tạm thời trong trận
  gfx/                 Pixel art bản đồ (đồ trang trí ngoài trời: decor.js), nhân vật, hiệu ứng
  ui/                  Hộp thoại, menu, thanh máu, Cài đặt (SettingsPanel.js, cả bảng phím), input.js (phím theo bảng phím)
  story/chapter1.ts    Cốt truyện chương 1
  story/chapter2.ts    Thủ lĩnh gym, mục tiêu hành trình, cổng huy hiệu
  story/league.ts      Tứ Thiên Vương, Nhà vô địch, Điện vinh danh
  story/quests.ts      Nhiệm vụ phụ (đồ cầm, xe đạp, thú cưỡi)
  story/villages.ts    Nhiệm vụ cốt truyện ở 8 làng
  story/rival.ts       Gary: đội hình 7 lần gặp, Gary đợi ở lối ra 3 thành phố
  story/rocket.ts      Team Rocket xuất hiện theo hành trình
  scenes/              Các màn: Boot → màn hình chính → bản đồ ⇄ trận đấu / Pokédex / Poké Mart / thông tin Pokémon / bản đồ vùng
tests/                 Test cho phần logic (npm test)
scripts/               Script tải dữ liệu từ pokemondb.net: Pokédex (import-pokedex.mjs), chiêu học (import-learnsets.mjs)
```

### Thêm Pokémon mới

1. Thêm vào `PLAYABLE` trong `src/data/monsters.ts` với id trùng tên trong Pokédex (vd: `caterpie`).
   Tên, hệ, chỉ số, tỉ lệ bắt được tự lấy từ Pokédex.
2. Chiêu học được lấy tự động từ bộ chiêu gốc trong `src/data/learnsets.json` (đủ 151 loài, không khai báo tay).
   File này tạo bằng `node scripts/import-learnsets.mjs` từ trang pokemondb.net lưu ở `.cache/pokemondb/`
   (thiếu trang thì script tự tải). Game là bản làm lại vùng Kanto kiểu GBA nên dùng quy tắc kết hợp, chỉ lấy dạng Kanto:
   - Chiêu học khi lên cấp (`learnset`): **FireRed/LeafGreen** (không lấy Ruby/Sapphire/Emerald).
   - Chiêu học ngay khi tiến hoá (`evolutionMoves`): Gen 3 chưa có cơ chế này nên lấy từ **Scarlet/Violet**,
     loài không có ở đó thì **Brilliant Diamond/Shining Pearl** (bỏ qua Legends: Z-A / Legends: Arceus).
   - Pokémon mới tạo (hoang dã, nhà huấn luyện, quà) biết 4 chiêu học gần nhất ở cấp hiện tại trở xuống, như game gốc.
     Chiêu cùng cấp xếp chiêu trạng thái trước; 4 chiêu đó toàn chiêu trạng thái thì thay chiêu cũ nhất bằng chiêu
     gây sát thương gần nhất (Oddish / Gloom cấp 18-23).
   - Tiến hoá (lên cấp hoặc đá): học chiêu tiến hoá của loài mới và chiêu loài mới học đúng ở cấp đó (như từ Gen 7).
   - Chiêu chưa có trong `src/data/moves.ts` (cơ chế game chưa có: Protect, Leech Seed, chiêu nạp lượt...)
     được bỏ qua; thêm chiêu đó vào `moves.js` là các loài tự học được. Riêng Abra (gốc chỉ biết Teleport) tạm học
     Confusion, xem `EXTRA_LEARNSET` trong `monsters.js`.
3. Nếu cần chiêu mới thì thêm vào `src/data/moves.ts` với số liệu gốc (Gen 9; chiêu đã bị bỏ thì theo Gen 7),
   chỉ khi các trường hiệu ứng có sẵn diễn tả đúng chiêu đó.
4. Thêm vào bảng gặp Pokémon trong `src/data/encounters.ts`.
5. Thêm hình `src/assets/pokemon-svg/<id>.svg` hoặc `src/assets/pokemon/<id>.png`.
   Nếu chưa có hình, game vẽ tạm theo `color` và `features`.
6. Thêm màu shiny vào `src/data/shiny.ts` (test báo thiếu nếu quên): loài vẽ bằng code khai báo `color` / `belly`...,
   loài có hình SVG / PNG khai báo `rules` (màu trong hình → màu shiny).

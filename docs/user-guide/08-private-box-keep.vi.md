---
title: Private Box và Keep
---

Private Box là nơi lưu tệp được mã hóa trong một thư mục trên máy bạn. Keep là ứng dụng ghi chú, lưu ghi chú vào một Private Box có sẵn tên **Default Secret Box**. Cả hai chạy trên máy, không có máy chủ và không có tài khoản.

Hãy đọc kỹ trang này trước khi cất dữ liệu quan trọng vào hộp. Có những thứ DevFusion không thể khôi phục giúp bạn.

## Cần nhớ trước hết

- **Quên mật khẩu hoặc khóa là mất dữ liệu.** Không có cách đặt lại, không có "quên mật khẩu", không có khóa dự phòng do nhà phát hành giữ. Bản sao lưu mã hóa không khôi phục được mật khẩu đã quên.
- **Xóa là xóa vĩnh viễn.** Không có thùng rác. Tệp bị xóa không thể lấy lại từ DevFusion.
- **Xuất ra ổ đĩa là xuất bản rõ (không mã hóa).** Tệp xuất ra nằm trên đĩa dưới dạng bình thường, ai cũng đọc được.
- **Hộp "Chỉ máy tính này" gắn với máy.** Sao chép thư mục sang máy khác sẽ không mở được. Thay đổi phần cứng, hệ điều hành hoặc tài khoản người dùng có thể làm bạn không mở được hộp.
- **Hãy tự sao lưu toàn bộ thư mục hộp**, kể cả thư mục ẩn `.privatebox` bên trong nó, và giữ riêng các khóa gốc.

## Tạo một hộp

Vào công cụ **Private Box**. Ở lần đầu bạn thấy màn hình thiết lập (Thiết lập Private Box). Có ba bước: Vị trí, Chế độ, Khóa.

1. **Vị trí**: nhấn **Chọn thư mục trống…** và chọn một thư mục trống đã có sẵn. Nếu thư mục có tệp, ứng dụng từ chối ("Folder must be empty"); riêng `.DS_Store`, `Thumbs.db`, `desktop.ini` và `.gitkeep` được bỏ qua. Bạn có thể đặt tên hộp (không bắt buộc).
2. **Chế độ**: xem bảng dưới.
3. **Khóa**: nhập mật khẩu hoặc khóa, mỗi giá trị ít nhất 8 ký tự, và nhập lại để xác nhận.
4. Nhấn **Tạo Private Box**.

Để thêm hộp khác, dùng **Hộp mới**. Để dùng lại một hộp đã tạo trước đó (ví dụ thư mục chép từ máy khác), dùng **Thêm thư mục hiện có…** hoặc **Thêm thư mục**; thư mục đó phải là một Private Box hợp lệ, nếu không ứng dụng báo "Not a Private Box folder".

### Hai chế độ

| | Chỉ máy tính này | Mọi máy tính (di động) |
| --- | --- | --- |
| Bạn nhập | Một mật khẩu | Hai khóa: Khóa A và Khóa B |
| Khóa còn lại | Do ứng dụng tự sinh từ máy này (khóa thiết bị) | Không có, bạn tự giữ cả hai |
| Mở trên máy khác | Không. Tệp không mở được trên máy khác | Có. Sao chép thư mục sang Windows, Mac hoặc Linux và mở bằng cùng hai khóa |
| Khi hỏng hoặc đổi máy | Cần cùng máy, cùng định danh phần cứng | Không phụ thuộc máy |
| Khi mất khóa | Mất dữ liệu | Mất dữ liệu. Ứng dụng cảnh báo "Giữ an toàn cả hai khóa. Không thể khôi phục nếu bạn làm mất." |

Chế độ mặc định được chọn sẵn trong màn hình thiết lập là chế độ di động. Hãy chọn chế độ phù hợp trước khi tạo hộp.

**Chế độ thiết bị** lấy khóa thiết bị từ định danh phần cứng của máy (trên Windows: mã sản phẩm, số sê-ri bo mạch chủ và BIOS, mã bộ xử lý) và từ lưu trữ khóa của hệ điều hành khi có. Nếu máy không cho đọc định danh phần cứng, ứng dụng báo rằng không có khóa thiết bị và gợi ý dùng chế độ di động hoặc khôi phục tệp `privatebox-device.secret` từ bản sao lưu. Ứng dụng cảnh báo rằng nếu không đọc được định danh phần cứng, các hộp thiết bị cũ có thể không khôi phục được. Nếu thấy tệp `privatebox-device.secret` trong `%APPDATA%\DevUtils`, đừng xóa nó.

## Mở khóa và đăng xuất

Mở **Private Box**, chọn hộp (mỗi hộp hiện nhãn "Máy tính này" hoặc "Di động"), nhập Mật khẩu (chế độ thiết bị) hoặc Khóa A và Khóa B (chế độ di động), rồi nhấn **Đăng nhập**. Khóa chỉ nằm trong bộ nhớ.

Nếu nhập sai khóa, ứng dụng báo "Wrong password / keys" và không bắt đầu phiên. Dữ liệu trên đĩa không bị sửa. Sau 5 lần sai liên tiếp, ứng dụng khóa việc thử trong 5 phút. Trạng thái này được lưu cả trong hộp và trong dữ liệu người dùng.

Chỉ một hộp được mở tại một thời điểm.

**Đăng xuất** xóa khóa khỏi bộ nhớ. Hộp cũng tự khóa trong các trường hợp ở mục "Tự khóa".

### Tăng cường bảo vệ hộp cũ

Hộp tạo mới dùng định dạng mới, khiến mỗi lần thử mật khẩu trên một bản sao bị đánh cắp tốn công hơn khoảng 8 lần, và phải thử đúng cả hai khóa cùng lúc. Hộp tạo bằng phiên bản cũ vẫn mở bình thường. Màn hình đăng nhập của Private Box và Keep hiện ô **Tăng cường bảo vệ kho này (khuyên dùng)** cho những hộp đó. Ứng dụng chỉ nâng cấp khi bạn đánh dấu ô này rồi nhấn **Nâng cấp và mở**.

- Mật khẩu hoặc khóa của bạn không đổi. Mật khẩu ngắn hoặc dễ đoán vẫn là điểm yếu, kể cả sau khi nâng cấp.
- Ổ đĩa cần chỗ trống bằng tổng dung lượng tệp trong hộp, cộng thêm 64 MiB.
- Ứng dụng mã hóa lại từng tệp thành bản mới và kiểm tra trước khi thay. Tệp gốc chỉ bị xóa sau khi mọi tệp mới đã được kiểm tra.
- Bạn có thể nhấn **Hủy nâng cấp** cho đến khi ứng dụng bắt đầu chuyển sang tệp mới.
- Nếu máy tắt giữa chừng, hãy đăng nhập lại. Ứng dụng sẽ bỏ phần dở dang hoặc làm nốt.
- Nếu một tệp không đọc được, ứng dụng nêu tên tệp và không thay đổi hộp.
- Sau khi nâng cấp, các bản DevFusion cũ không mở được hộp.
- Bản sao lưu tạo trước khi nâng cấp vẫn được bảo vệ yếu hơn. Hãy sao lưu lại, rồi cân nhắc xóa bản cũ.

## Default Secret Box

Khi mở ứng dụng, DevFusion tự tạo một hộp tên **Default Secret Box** trong thư mục `%APPDATA%\DevUtils\data\default-secret-box` (chế độ thiết bị, có sẵn hai thư mục `keep` và `saves`). Hộp này dành cho Keep và nút **Lưu vào kho** của các công cụ.

**Hộp này chưa có mật khẩu cho đến khi bạn tạo.** Ở lần dùng đầu tiên, Keep, nút **Lưu vào kho** và Private Box hiện màn hình **Tạo mật khẩu cho kho này**. Nhập mật khẩu ít nhất 8 ký tự và nhập lại để xác nhận. Cả ba nơi dùng chung mật khẩu này. Hãy ghi lại ngay, vì quên mật khẩu là mất dữ liệu.

Giống mọi hộp ở chế độ thiết bị, nó chỉ mở được trên máy này.

Nếu thư mục của hộp đã có dữ liệu nhưng thiếu tệp `vault.json`, ứng dụng từ chối tạo lại hộp (vì một "salt" mới sẽ khiến các tài liệu cũ không đọc được nữa) và yêu cầu bạn khôi phục tệp `vault.json` gốc.

## Tệp trong hộp

Tạo hoặc nhập tệp bằng menu: **Tạo tệp văn bản**, **Markdown mới**, **JSON mới**, **Thư mục mới**, **Nhập tệp / đa phương tiện…**. Các loại tệp:

| Loại | Phần mở rộng |
| --- | --- |
| Văn bản | .txt .text .log .csv .tsv |
| Markdown | .md .markdown |
| JSON | .json |
| Ghi chú Keep | .keep.json (trong thư mục `keep`) |
| Ảnh | .png .jpg .jpeg .gif .webp .bmp .svg .ico .avif |
| Video | .mp4 .webm .mov .mkv .avi .m4v |
| Âm thanh | .mp3 .wav .ogg .m4a .flac .aac .opus |
| Tệp khác ("File") | .bin .pdf .zip .gz .7z .rar .wasm .dat |

Văn bản, Markdown và JSON chỉnh sửa được ngay trong ứng dụng. Ảnh, video, âm thanh và tệp khác chỉ xem được (hoặc không xem được với tệp nhị phân); muốn thay thì nhập lại tệp. Tệp nhập vào phải là UTF-8 hợp lệ với tệp văn bản.

Giới hạn khi nhập: tệp văn bản tối đa 8 MiB; ảnh, video, âm thanh và tệp khác tối đa 40 MiB.

Trên đĩa, mỗi tài liệu là một tệp `.putl` có tên là dãy ký tự ngẫu nhiên. Tên thật và loại tệp nằm bên trong phần được mã hóa, nên nhìn vào thư mục bạn không biết tệp nào là tệp nào. Đừng đổi tên, xóa hay chép lẻ các tệp này bằng File Explorer.

Các phím tắt trong màn hình hộp: xem trang **Giao diện và cách tìm công cụ**. Menu chuột phải có Mở, Đổi tên, **Xóa**, Làm mới, **Xuất…**, và các mục tạo mới.

### Xóa

**Xóa** trong Private Box hỏi "Xóa “{tên}”?" và, khi bạn đồng ý, xóa vĩnh viễn. Xóa một thư mục xóa tất cả bên trong. Không có thùng rác và không hoàn tác được. 

## Keep

Keep là ứng dụng ghi chú. Ghi chú được lưu dưới dạng `.keep.json` trong thư mục `keep` của Default Secret Box, mã hóa như mọi tệp trong hộp.

Mở **Keep**, nhập **Mật khẩu Keep** (là khóa B của hộp; khóa thiết bị tự có), nhấn **Mở Keep**. Màn hình ghi: ghi chú được niêm phong trong Default Secret Box cục bộ.

- **Viết ghi chú…** tạo ghi chú mới. Mỗi ghi chú có tiêu đề, nội dung, trạng thái ghim và một màu (mặc định, coral, peach, sand, mint, sage, fog, dusk, blossom, clay).
- **Ghim** đưa ghi chú lên đầu.
- Thay đổi chỉ được lưu khi bạn nhấn **Lưu thay đổi**. Nếu bạn đóng mà chưa lưu, ứng dụng hỏi "Tiếp tục chỉnh sửa" hoặc "Bỏ thay đổi".
- **Xóa ghi chú** xóa vĩnh viễn ghi chú đã lưu và bỏ luôn các thay đổi chưa lưu. Ứng dụng báo rõ là không hoàn tác được.
- **Tìm ghi chú theo tiêu đề hoặc nội dung** chỉ tìm trong các ghi chú đã nạp. Dùng **Tải thêm ghi chú** để nạp tiếp (mỗi trang tối đa 200 ghi chú, khoảng 8 MiB); ứng dụng báo khi còn ghi chú chưa nạp.
- Ghi chú lớn hơn 8 MiB không mở trong Keep ("Note exceeds 8 MiB. Open it in Private Box.") mà phải mở trong Private Box.
- Ghi chú không đọc được được báo là không đọc được và tệp được giữ lại, không bị xóa.
- **Đăng xuất khỏi hộp** khóa Keep và xóa khóa khỏi bộ nhớ.

Nút **Lưu vào kho** ở các công cụ khác (JSON, YAML, HTML, XML, SQL, Base64, Convert File Ext, DNS, HTTP Client, Hash, Cron, Mã QR, Regex) lưu kết quả vào thư mục `saves` của Default Secret Box sau khi bạn nhấn **Mở khóa và lưu** (nhập mật khẩu Keep). Nút này chỉ lưu văn bản, Markdown và JSON.

## Tự khóa

Khi hộp bị khóa, khóa bị xóa khỏi bộ nhớ và bạn phải mở lại. Hộp tự khóa khi:

- máy không hoạt động đủ lâu: 5, 15, 30 hoặc 60 phút, mặc định 15 phút, chọn ở **Cài đặt > Bảo mật & riêng tư > Khóa kho khi máy không hoạt động**. Thời gian không hoạt động do hệ điều hành báo, kiểm tra mỗi 10 giây;
- màn hình bị khóa, hoặc máy chuyển sang ngủ;
- bạn nhấn **Đăng xuất**, nhấn `Ctrl+Shift+X` ("Khóa tất cả kho"), hoặc chọn **Khóa Private Box** ở menu khay;
- bạn đóng cửa sổ chính, hoặc cửa sổ bị lỗi và phải tải lại.

### Thay đổi chưa lưu khi bị khóa

Nếu hộp bị khóa trong lúc bạn đang chỉnh sửa, ứng dụng cố giữ lại phần chưa lưu: nội dung được mã hóa (AES-256-GCM) và cất trong bộ nhớ RAM. Không có gì ghi ra đĩa. Sau khi bạn mở khóa **đúng hộp đó** trong cùng cửa sổ, ứng dụng hiện "Khôi phục thay đổi chưa lưu". Nhấn **Khôi phục vào trình soạn thảo**, kiểm tra, rồi lưu. Có thể **Bỏ bản nháp được bảo vệ**.

Giới hạn: một bản nháp tối đa 72 MiB (lớn hơn: "Unsaved draft exceeds the 72 MiB recovery limit."), và tối đa 16 bản nháp đang chờ.

Bản sao này **mất** khi bạn đóng cửa sổ, thoát ứng dụng hoặc ứng dụng bị lỗi. Hãy lưu trước khi khóa hoặc đóng.

## Nhập và xuất

- **Nhập**: bạn chọn một tệp trên đĩa, ứng dụng tạo một bản mã hóa trong hộp. Tệp gốc trên đĩa **không bị xóa**; nếu nó nhạy cảm, bạn tự xóa nó sau khi nhập.
- **Xuất**: **Xuất…** (hoặc **Xuất ra ổ đĩa…** với tệp nhị phân) hiện hộp thoại Lưu và ghi **bản rõ, không mã hóa** vào đường dẫn bạn chọn. Tệp ghi ra không còn được bảo vệ. Chỉ xuất khi bạn thật sự cần, và xóa bản xuất khi xong.
- Xuất tệp không phải là sao lưu hộp. Muốn sao lưu, hãy chép cả thư mục hộp (xem bên dưới).

## Sao lưu

Một bản sao lưu hợp lệ gồm:

1. toàn bộ thư mục hộp, **gồm cả thư mục ẩn `.privatebox`** (chứa `vault.json`, thông tin cần để mở hộp);
2. các khóa hoặc mật khẩu gốc của bạn, cất riêng.

Chép thư mục lúc hộp đang khóa hoặc đã đóng. Hãy thử khôi phục bản sao lưu vào một thư mục riêng và mở nó bằng khóa gốc trước khi tin vào nó.

Với hộp "Chỉ máy tính này", bản sao lưu chỉ mở được trên máy cũ (hoặc máy có cùng định danh phần cứng). Nếu bạn cần mở dữ liệu trên máy khác, hãy dùng chế độ di động ngay từ đầu.

## Khôi phục siêu dữ liệu hỏng

Trường hợp duy nhất ứng dụng giúp khôi phục là khi tệp `vault.json` bị mất hoặc hỏng **và** còn một tệp `vault.json.bak` hợp lệ. Khi đó màn hình đăng nhập hiện hộp chọn "Khôi phục từ bản sao này sau khi xác minh khóa gốc và mọi tài liệu mã hóa của tôi." và nút **Xác minh bản sao lưu và khôi phục**. Ứng dụng:

- cần khóa hoặc mật khẩu gốc của bạn;
- xác minh bản sao lưu với **từng** tài liệu mã hóa trong hộp (tối đa 1.000 tệp, 256 MiB tổng, 96 MiB mỗi tệp, 10.000 mục, 64 cấp thư mục; hộp lớn hơn bị từ chối chứ không bỏ qua tệp);
- giữ lại tệp metadata hỏng dưới tên `vault.json.before-recovery-<mã>`.

Ứng dụng tự tạo `vault.json.bak` khi bạn tạo hộp hoặc tạo mật khẩu. Hộp cũ chưa có bản sao sẽ được bổ sung ở lần mở khóa thành công tiếp theo. Bản sao này nằm cùng thư mục với `vault.json`, nên không giúp được nếu bạn mất cả thư mục hoặc ổ đĩa. Bạn vẫn cần tự sao lưu toàn bộ hộp như đã nói ở mục Sao lưu.

Nếu không có `vault.json.bak`, ứng dụng báo: khôi phục lại metadata gốc từ bản sao lưu của bạn; một salt mới không khôi phục được tài liệu cũ. Nếu bạn cũng không có bản sao lưu `vault.json`, dữ liệu trong hộp không thể giải mã được nữa.

## Những gì không thể khôi phục

- Hộp có mật khẩu hoặc khóa bị quên.
- Hộp thiết bị khi mất khóa thiết bị, đổi sang máy khác, hoặc khi định danh phần cứng thay đổi và không còn bản sao lưu.
- Hộp mà `vault.json` đã mất và bạn không có bản sao lưu nào của nó.
- Tệp hoặc ghi chú đã bị xóa.
- Các thay đổi chưa lưu sau khi cửa sổ đóng, ứng dụng thoát hoặc bị lỗi.
- Một hộp ở phiên bản định dạng mà ứng dụng này không hỗ trợ: ứng dụng từ chối mở thay vì ghi đè.

Ngoài ra, ứng dụng không bao giờ tự tạo lại salt hoặc khóa trên một hộp đang tồn tại. Đây là cố ý: nếu nó làm vậy, mọi tài liệu cũ sẽ mất.

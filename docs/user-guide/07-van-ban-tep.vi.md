---
title: Văn bản, tệp và tiện ích
---

Trang này gồm các công cụ ở nhóm **Văn bản / Lập trình**, **Tệp**, **Base64**, **Chuyển đổi**, **Thời gian / Ngày** và **Thiết kế**. Tất cả xử lý trên máy.

## Kiểm tra biểu thức chính quy (Regex Tester)

Thử biểu thức chính quy trên một chuỗi. Bộ máy là JavaScript RegExp (ECMAScript), giống Chrome và Node. Đây không phải PCRE hay .NET, nên một số cú pháp của ngôn ngữ khác sẽ không chạy.

Bốn chế độ: **Kiểm tra**, **Thay thế**, **Tách** và **Giải thích**. Có công tắc cho các cờ, danh sách ví dụ, và **Bảng tra nhanh**. Trong chế độ Thay thế bạn dùng `$&`, `$1`, `$<name>`. Trong chế độ Tách, ô "Giới hạn" cho số phần tối đa (0 là tối đa 1000 phần).

Công cụ chạy trong một worker và có giới hạn thời gian chọn được: 1,5 giây, 3 giây hoặc 5 giây. Nút **Hủy** dừng khi đang chạy. Kết quả xem trước hiện tối đa 20.000 kết quả khớp. Phần "Giải thích" là phân tích token theo kinh nghiệm (heuristic), không phải bảo đảm chính xác.

## Tính lịch cron (Cron Calculator)

Cho biết các lần chạy tiếp theo của một biểu thức cron.

- Hỗ trợ 5 trường (phút, giờ, ngày trong tháng, tháng, ngày trong tuần) hoặc thêm trường giây ở đầu (6 trường);
- chọn múi giờ của lịch (múi giờ máy hoặc UTC), số lần chạy muốn xem và thời điểm bắt đầu (ISO, có `Z` hoặc độ lệch UTC);
- có các lịch mẫu để bắt đầu nhanh.

Công cụ không hỗ trợ ký hiệu Quartz `L`, `W`, `#`, không có trường năm, không có lệnh và `@macro`. Nó chỉ xem trước, không tạo tác vụ theo lịch. Quy tắc ngày trong tháng và ngày trong tuần, cùng cách xử lý giờ mùa hè (DST), có thể khác bộ lập lịch thật của bạn, nên hãy kiểm tra lại với bộ lập lịch đó.

## Lorem Text

Tạo văn bản mẫu theo số từ, câu hoặc đoạn, tối đa 10.000 từ. Có tùy chọn bắt đầu bằng "Lorem ipsum…". **Tạo lại** sinh một bản mới. **Lưu .txt** lưu thành tệp.

## Tra cứu nhật ký có cấu trúc (Structured Log Explorer)

Phân tích nhật ký dạng JSONL, mỗi dòng một đối tượng JSON, ví dụ `{"level":"info","service":"orders","durationMs":25}`. Bạn ánh xạ các trường nhật ký bằng JSON Pointer, lọc theo mức độ, khoảng thời gian (cần múi giờ) và dịch vụ, rồi nhấn **Phân tích nhật ký**.

Công cụ cho ra số lượng theo mức độ và theo dịch vụ, và thống kê độ trễ. Phân vị tính theo hạng gần nhất trên các mẫu khớp bộ lọc, nên không phải số liệu toàn hệ thống.

Giới hạn: tối đa 2 MiB và 20.000 dòng. Dòng sai định dạng bị loại và được báo số dòng (hiện 100 dòng đầu). Bảng chỉ hiện siêu dữ liệu (500 dòng khớp đầu tiên), không hiện nội dung thông điệp. Báo cáo sao chép ra chỉ có số lượng tổng hợp và độ trễ.

## OCR · Ảnh / PDF

Nhận dạng văn bản trong ảnh hoặc PDF, hoặc trong một vùng màn hình. Mọi thứ chạy trên máy, không cần mạng.

1. Chọn **Chọn ảnh hoặc PDF**, hoặc dùng **Chọn vùng màn hình…** / **Chụp màn hình hiện tại**.
2. Chọn ngôn ngữ: Tiếng Anh + tiếng Việt (mặc định), Tiếng Anh, hoặc Tiếng Việt.
3. Với PDF, nếu lớp văn bản của PDF bị thiếu hoặc sai, bật **Nhận dạng từng trang PDF bằng OCR**. Mặc định, PDF có lớp văn bản sẽ dùng thẳng lớp đó.
4. Đợi kết quả, kiểm tra và sửa văn bản, rồi **Sao chép** hoặc **Lưu thành tệp .txt**.

Định dạng: PNG, JPEG, WebP, GIF, BMP, PDF. Giới hạn: tệp tối đa 32 MB, PDF tối đa 50 trang, ảnh tối đa 16 triệu điểm ảnh, văn bản kết quả tối đa 2.000.000 ký tự, mỗi tác vụ tối đa 5 phút. Chữ nhỏ, mờ hoặc viết tay có thể sai; công cụ hiện độ tin cậy nhận dạng để bạn biết khi nào cần xem lại. Ảnh và văn bản nhận dạng không được lưu vào lịch sử. Kết quả bị xóa khi bạn rời công cụ.

Muốn nhận dạng nhanh một vùng màn hình, dùng khay hệ thống hoặc phím tắt. Xem trang **Khay hệ thống và công cụ nhanh**.

## Mã QR

Hai chiều:

- **Văn bản → QR**: nhập URL, văn bản, JSON, chuỗi Wi-Fi… để tạo mã. Chọn mức sửa lỗi (L, M, Q, H), kích thước và lề. Lề dưới 4 mô-đun có thể khiến mã không quét được; mức sửa lỗi cao hơn làm giảm sức chứa. Sao chép dưới dạng data URL hoặc tải PNG;
- **QR → Văn bản**: mở một ảnh chứa mã QR để đọc nội dung.

Ảnh tối đa 32 MiB và 16 megapixel. Khi giải mã, ảnh được thu nhỏ về 1600 px, nên nếu quét thất bại hãy cắt riêng mã QR nhỏ. URL trong dữ liệu mã QR không bao giờ tự mở.

## Quản lý bộ nhớ tạm (Clipboard Manager)

Lưu lịch sử những gì bạn sao chép để dán lại sau.

Điều cần biết trước tiên:

- Việc ghi nhận được **bật theo mặc định**: ứng dụng kiểm tra bộ nhớ tạm định kỳ và ghi văn bản và ảnh PNG mới. Nếu bạn không muốn, tắt ở "Lưu nội dung mới sao chép" hoặc chọn "Tạm dừng lưu lịch sử bộ nhớ tạm" ở menu khay. Hãy tạm dừng trước khi sao chép thứ nhạy cảm.
- Mặc định lịch sử chỉ nằm trong RAM. Nó mất khi bạn thoát ứng dụng. Chỉ khi bạn bật "Giữ lịch sử mã hóa sau khi khởi động lại" (tùy chọn riêng) thì lịch sử mới được lưu mã hóa bằng khóa của hệ điều hành.
- Ứng dụng cố bỏ qua nội dung trông giống bí mật (khóa riêng, `password=`, token, JWT, khóa AWS, URL chứa thông tin đăng nhập, chuỗi trông giống mật khẩu). Việc nhận diện chỉ mang tính phỏng đoán, không đảm bảo bắt hết.
- Việc ghi nhận tạm dừng khi có hộp Private Box đang mở khóa hoặc màn hình bị khóa.

Giới hạn: văn bản tối đa 256 KiB, ảnh tối đa 4 MiB (PNG), tổng bộ nhớ 24 MiB. Có thể chọn **Thời hạn lưu** (1, 7 hoặc 30 ngày) và **Số mục tối đa** (từ 20 đến 300). Mặc định 1 ngày và 200 mục. Mục đã ghim cũng hết hạn. Ô "Bỏ qua nội dung chứa" nhận danh sách cụm từ cần bỏ qua (mỗi dòng một cụm); đừng đưa bí mật vào ô này. Nhấn **Lưu cài đặt** để áp dụng các thay đổi.

Biến đổi nhanh trước khi dán: văn bản thuần, cắt khoảng trắng, định dạng hoặc thu gọn JSON, mã hóa hoặc giải mã Base64, mã hóa hoặc giải mã URL, bỏ dòng trùng, sắp xếp dòng. **Xóa lịch sử** xóa mọi mục, kể cả mục đã ghim và lịch sử mã hóa; nội dung hiện có trong bộ nhớ tạm của hệ thống được giữ nguyên. Xóa lịch sử phiên (trong Cài đặt) không xóa lịch sử bộ nhớ tạm.

Phím tắt toàn hệ thống `Ctrl+Shift+Space` mở cửa sổ nhỏ để chọn mục và dán vào ứng dụng bạn đang dùng. Xem trang **Khay hệ thống và công cụ nhanh**.

## Base64

### Base64 Encode / Decode

Mã hóa hoặc giải mã Base64. Đầu vào văn bản UTF-8 hoặc byte thập lục phân; kiểu Chuẩn hoặc An toàn cho URL. Nút **Đảo chiều** dùng đầu ra làm đầu vào và đổi thao tác. Byte thập lục phân không đảo ngược thành văn bản UTF-8 được. Base64 chỉ là cách biểu diễn dữ liệu, không phải mã hóa bảo mật.

### Base64 Image

- **Ảnh → Base64**: chọn một ảnh để lấy chuỗi Base64 hoặc data URL;
- **Base64 → Ảnh**: dán `data:image/…;base64,…` hoặc Base64 thuần để xem trước và tải ảnh xuống.

Định dạng: PNG, JPEG, GIF, WebP, SVG, AVIF, BMP, ICO. Tệp tối đa 8 MB.

## Giá trị băm của tệp (File Hash)

Tính SHA-256, SHA-512, SHA-1 hoặc MD5 của một tệp trên máy. Tệp được đọc theo khối nhỏ nên tệp lớn cũng được; không tải gì lên. Có thanh tiến độ và nút **Hủy**. Dán giá trị đã công bố vào ô "Giá trị kiểm tra mong đợi" để so sánh; dùng cùng thuật toán với giá trị đó. Một kết quả khớp không chứng minh nguồn của tệp đáng tin. Công cụ cần bản ứng dụng cài trên máy.

## Ký tự xuống dòng (Line Endings)

Đổi ký tự xuống dòng giữa LF, CRLF và CR. Công cụ nhận diện kiểu hiện có và đếm số dòng. Mở hoặc tải một tệp UTF-8 giữ nguyên BOM và dòng trống cuối; chỉ kiểu xuống dòng bị đổi. Khi bạn chỉnh sửa trực tiếp trong khung soạn thảo, các xuống dòng được chuẩn hóa về LF. Dùng nút **Áp dụng vào đầu vào** để đưa kết quả về lại ô nhập.

## Chuyển đổi ảnh (Image Convert)

Chuyển ảnh sang PNG, JPEG hoặc WebP, với chất lượng và kích thước chọn được. Có các cách đổi kích thước: theo Phần trăm, theo Khung tối đa, hoặc Kích thước chính xác; với kích thước chính xác có ba cách vừa khung: Vừa toàn bộ (giữ tỷ lệ), Cắt để lấp đầy, Kéo giãn. JPEG không có độ trong suốt nên có tùy chọn Nền JPEG.

Ảnh động trở thành ảnh tĩnh. Siêu dữ liệu của ảnh (ví dụ EXIF) bị xóa. Giới hạn: tối đa 32 MiB, tối đa 16 triệu điểm ảnh, cạnh dài tối đa 8192 điểm ảnh. Nhấn **Chuyển đổi** rồi **Tải xuống**. Sau khi đổi thiết lập phải chuyển đổi lại để cập nhật kết quả.

## Chuyển đổi dấu thời gian (Timestamp Converter)

Đổi giữa dấu thời gian Unix và ngày giờ ISO.

- Unix: chọn Giây (cho phép đến 3 chữ số thập phân) hoặc Mili giây (số nguyên). Giá trị âm là trước năm 1970;
- ISO: ngày giờ cần có `Z` hoặc độ lệch rõ ràng, ví dụ `2026-10-05T09:30:00+07:00`. Chỉ có ngày thì hiểu là nửa đêm UTC. Ngày giờ địa phương không có độ lệch bị từ chối để tránh nhập nhằng khi đổi giờ.

Chọn múi giờ hiển thị (Địa phương hoặc UTC). Nút **Hiện tại** lấy thời điểm hiện tại. Giá trị lớn nhất là `9999-12-31T23:59:59.999Z`.

## Tính ngày tháng (Date Calculator)

Hai chế độ:

- **Ngày theo lịch**: cộng hoặc trừ ngày, tuần, tháng, năm; hoặc đếm số ngày giữa hai ngày. Cộng tháng hoặc năm bị giới hạn về ngày hợp lệ cuối cùng (31/1 + 1 tháng ra 28 hoặc 29/2). Số ngày giữa hai ngày không tính ngày kết thúc, và bao gồm cuối tuần và ngày lễ;
- **Thời gian đã trôi qua**: cộng hoặc trừ một thời lượng, hoặc tính khoảng cách giữa hai thời điểm có độ lệch UTC rõ ràng. Một ngày trôi qua luôn là 24 giờ, nên qua lúc đổi giờ mùa hè một khoảng có thể là 23 hoặc 25 giờ.

## Chọn màu (Color Picker)

Lấy màu của bất kỳ điểm ảnh nào trên màn hình, hoặc nhập màu thủ công, rồi chuyển giữa HEX, RGB, HSL và HSV. Mỗi định dạng có nút **Sao chép** riêng. Công cụ cũng hiện độ tương phản của màu với chữ đen và chữ trắng. Màu gần đây lưu tối đa 12 màu trong chế độ xem này và bị xóa khi bạn đóng nó.

Để lấy màu từ màn hình, nhấn **Lấy màu trên màn hình** (hoặc `Ctrl+Shift+C` trong công cụ này). Ứng dụng chụp ảnh màn hình hiện tại vào RAM, hiện lớp phủ có kính lúp, bạn nhấn vào điểm ảnh muốn lấy; `Esc` để hủy. Sau khi chọn, một cửa sổ nhỏ hiện màu với các nút Sao chép theo từng định dạng và **Chọn lại**. Bản chụp chỉ nằm trong RAM trong lúc chọn rồi được giải phóng. Nó không được lưu hay tải lên. Việc chọn màu không tự sao chép gì vào bộ nhớ tạm.

Một số bề mặt được hệ điều hành bảo vệ (ví dụ nội dung DRM) có thể không chụp được. Nếu việc chụp lỗi, bạn vẫn nhập màu thủ công được.

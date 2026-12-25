---
title: Bảo mật và kiểm thử bảo mật
---

Trang này nói về nhóm **Bảo mật** và nhóm **Kiểm thử bảo mật**. Các công cụ nhóm Bảo mật xử lý hoàn toàn trên máy và không ghi dữ liệu nhập vào lịch sử hay bản nháp. Nhóm Kiểm thử bảo mật có công cụ gửi yêu cầu mạng thật, nên có thêm quy tắc sử dụng ở cuối trang.

## Số ngẫu nhiên an toàn (Secure Random)

Tạo giá trị ngẫu nhiên bằng bộ sinh số ngẫu nhiên an toàn về mật mã của Web Crypto. Có ba tab:

- **Mật khẩu**: độ dài 8 đến 64; bật hoặc tắt a–z, A–Z, 0–9 và Ký hiệu. Công cụ hiện ước tính entropy theo tập ký tự (đây là giới hạn trên) và nhắc nếu quá yếu cho mục đích nhạy cảm;
- **Byte ngẫu nhiên**: 8 đến 128 byte, hiển thị dạng Thập lục phân hoặc Base64;
- **UUID v4**.

## Tạo khóa (Key Generator)

Tạo cặp khóa bất đối xứng. Thuật toán: Ed25519, RSA (2048, 3072 hoặc 4096 bit; mặc định 2048), ECDSA P-256, P-384, P-521, và X25519 (chỉ để trao đổi khóa, không để ký).

Đầu ra: khóa riêng dạng PKCS#8 PEM (ẩn cho đến khi bạn nhấn **Hiện khóa riêng**), khóa công khai dạng SPKI PEM, và khóa công khai dạng OpenSSH (trừ X25519). Khóa chỉ nằm trong bộ nhớ cho đến khi bạn nhấn **Xóa khóa** hoặc rời công cụ. Nếu cần giữ khóa, hãy sao chép và cất ở nơi an toàn trước khi xóa. Để tạo khóa SSH và lưu thành tệp trong thư mục SSH, dùng **Khóa và máy chủ SSH** trong nhóm Mạng.

## Hash

Tính MD5, SHA-1, SHA-256 hoặc SHA-512 của một đoạn văn bản UTF-8. MD5 và SHA-1 được đánh dấu "Không khuyến nghị cho mục đích nhạy cảm về bảo mật": đừng dùng chúng để lưu mật khẩu hay xác thực. Để băm một tệp, dùng **Giá trị băm của tệp** (xem trang **Văn bản, tệp và tiện ích**).

## HMAC

Tính HMAC bằng SHA-256, SHA-512 hoặc SHA-1. Khóa và thông điệp được hiểu là UTF-8. Đầu ra là Hex hoặc Base64. Khóa không được lưu.

## JWT

Ba chế độ: **Giải mã**, **Xác minh** và **Ký (HS)**.

- **Giải mã** đọc phần header và payload, không kiểm tra chữ ký và không dùng khóa. Các giá trị đã giải mã chưa đáng tin cậy.
- **Xác minh** kiểm tra chữ ký bằng giá trị bí mật HMAC (HS256/384/512) hoặc khóa công khai PEM (RS, ES), bằng Web Crypto trên máy. Nó không kiểm tra issuer, audience hay quyền truy cập của ứng dụng, và không tải khóa từ URL ngoài. Một chữ ký đúng không có nghĩa token được phép dùng.
- **Ký (HS)** tạo token từ payload và giá trị bí mật. Payload phải là một đối tượng JSON, không phải mảng, `null` hay giá trị đơn.

Có thể dán token kèm tiền tố `Bearer`. Giá trị bí mật không được lưu.

## AES-GCM

Mã hóa và giải mã văn bản bằng một mật khẩu. Công cụ dùng PBKDF2-SHA256 với 100.000 vòng lặp để tạo khóa, rồi AES-256-GCM để mã hóa. Đầu ra là Base64 theo định dạng riêng của DevFusion (gồm salt, IV và bản mã).

Chú ý:

- chỉ giải mã được bằng đúng mật khẩu đã dùng khi mã hóa;
- mật khẩu không được lưu và không thể khôi phục;
- định dạng đầu ra là của DevFusion, nên các công cụ AES khác không đọc được trực tiếp.

## So sánh môi trường (Environment Compare)

So sánh hai nội dung dạng `KEY=value` (ví dụ tệp `.env`) để biết khóa nào khác nhau hoặc thiếu. Giá trị được hiểu theo nghĩa đen. Nếu một khóa xuất hiện nhiều lần, lần gán cuối thắng và khóa trùng được đánh dấu. Mỗi vế tối đa 256 Ki ký tự và 5.000 dòng.

Báo cáo không chứa giá trị, nên sao chép ra ngoài tương đối an toàn. Có bộ lọc **Chỉ hiện khác biệt**.

## Kiểm thử bảo mật

Nhóm **Kiểm thử bảo mật** gồm: **Kiểm thử tải API** (API Stress Test), **Công cụ hàm băm** (Hash Lab), **Tiêu đề bảo mật HTTP**, **Kiểm tra chính sách CORS** và **Kiểm tra bảo mật JWT**.

### Quy tắc sử dụng

Trước khi dùng mỗi công cụ, bạn thấy hộp "Cảnh báo sử dụng công cụ bảo mật" và phải nhấn **Đồng ý**. Nội dung cảnh báo: chỉ kiểm thử hệ thống bạn sở hữu hoặc được phép kiểm thử; không tấn công, không truy cập khi chưa được phép, không dò mật khẩu của người khác và không làm gián đoạn dịch vụ.

Hãy tuân theo điều đó. Chỉ dùng các công cụ này với hệ thống của bạn hoặc hệ thống bạn có văn bản cho phép kiểm thử. Sự đồng ý của bạn chỉ có hiệu lực đến khi bạn thoát hẳn DevFusion, và được hỏi lại cho từng công cụ.

Không công cụ nào trong nhóm này ghi dữ liệu nhập vào lịch sử hay bản nháp.

### Kiểm thử tải API

Gửi nhiều yêu cầu HTTP tới một API của bạn để đo thời gian phản hồi và tỷ lệ lỗi. Có sẵn ba cấu hình: **Kiểm tra nhanh**, **Tải cơ bản** và **Tải duy trì**. Nhấn **Bắt đầu kiểm thử tải**.

Giới hạn cố định:

- 1 đến 10.000 yêu cầu;
- tối đa 50 yêu cầu bắt đầu mỗi giây;
- tối đa 20 yêu cầu đồng thời;
- tối đa 600 giây;
- thời gian chờ mỗi yêu cầu tối đa 30 giây;
- nội dung tối đa 64 KiB, tiêu đề tối đa 16 KiB;
- mỗi phản hồi chỉ đọc tối đa 256 KiB, tổng ngân sách phản hồi 128 MiB;
- không theo chuyển hướng;
- ứng dụng chỉ chạy một bài kiểm thử tải tại một thời điểm.

Công cụ này không phải công cụ tạo tải lớn. Đừng chỉ nó vào hệ thống của người khác.

### Công cụ hàm băm (Hash Lab)

Hai chế độ:

- **Văn bản → giá trị băm**: **Tạo giá trị băm** (MD5, SHA-1, SHA-256, SHA-512);
- **Giá trị băm → tìm chuỗi khớp**: nhập một giá trị băm thập lục phân và công cụ thử từng chuỗi ứng viên từ danh sách của bạn (mỗi dòng một chuỗi) hoặc sinh từ một tập ký tự, để xem có chuỗi nào cho ra đúng giá trị băm đó không.

Công cụ này không giải mã ngược. Nó chỉ thử, và chỉ dùng cho giá trị băm trần, không có salt, của hệ thống bạn có quyền kiểm thử (ví dụ kiểm tra xem mật khẩu của chính bạn có yếu không). Nó không hỗ trợ bcrypt hay Argon2.

Giới hạn: danh sách tối đa 1 Mi ký tự, 100.000 dòng, mỗi dòng 1.024 ký tự; tối đa 10.000.000 lần thử; tối đa 600 giây. Có nút **Dừng**. Chuỗi khớp bị ẩn cho đến khi bạn nhấn **Hiện kết quả khớp**.

### Tiêu đề bảo mật HTTP

Kiểm tra các header bảo mật mà một API hoặc trang trả về. Hai nguồn: **Gọi endpoint trực tiếp** (một yêu cầu GET hoặc HEAD, không theo chuyển hướng, kiểm tra TLS bình thường, chờ tối đa 30 giây, đọc tối đa 256 KiB), hoặc **Dán response header** để kiểm tra mà không gửi yêu cầu nào. Báo cáo chứa kết quả kiểm tra và tên header, không chứa giá trị header gốc.

### Kiểm tra chính sách CORS

Gửi hai yêu cầu có chủ đích tới một URL, OPTIONS (preflight) và GET, với một origin bạn chọn. Mỗi yêu cầu tối đa 10 giây và 256 KiB. Công cụ không gửi cookie, giá trị Authorization hay chuyển hướng. Tùy chọn "truy cập có xác thực" chỉ là cách phân tích, không gửi thông tin xác thực. Kết quả là quan sát chính sách cho một origin, không phải thử nghiệm khai thác trong trình duyệt thật.

### Kiểm tra bảo mật JWT

Kiểm tra chính sách của một token: thuật toán, issuer, audience và thời hạn tối đa. Công cụ không xác minh chữ ký (khác với tab **Xác minh** của JWT ở trên). Token tối đa 64 Ki ký tự. Báo cáo bỏ qua giá trị claim đã giải mã.

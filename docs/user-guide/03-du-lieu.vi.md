---
title: Công cụ dữ liệu
---

Các công cụ trong trang này xử lý văn bản có cấu trúc: JSON, YAML, HTML, XML, SQL và chuyển đổi giữa JSON và YAML. Tất cả chạy trên máy, không gửi dữ liệu đi.

## Nhập và xuất tệp

Hầu hết trình soạn thảo có nút để mở một tệp UTF-8 từ máy (tối đa 8 MB), tải kết quả xuống và xóa nội dung. Nếu tệp lớn hơn 8 MB, ứng dụng báo lỗi và không đọc tệp. Nhiều công cụ có nút **Lưu vào kho** để lưu kết quả vào Default Secret Box. Nút này chỉ lưu được văn bản, Markdown và JSON, xem trang **Private Box và Keep**.

## JSON

### Trình soạn thảo JSON (JSON Studio)

Dùng để định dạng, thu gọn và xem JSON.

- **Định dạng** hoặc **Thu gọn** nội dung.
- Chọn thụt lề 2 hoặc 4 khoảng trắng.
- Bật "Sắp xếp khóa" để sắp các khóa theo thứ tự.
- Chuyển giữa chế độ xem **Cây** và **Dữ liệu gốc**. Nhấn một khóa trong cây để sao chép đường dẫn của nó.
- Nút **Mẫu** nạp dữ liệu ví dụ. Nút **Hoàn tác** khôi phục dữ liệu trước thao tác vừa rồi.

Giới hạn: đầu vào tối đa 8.388.608 ký tự, độ sâu lồng tối đa 128 cấp, tối đa 250.000 giá trị trong chế độ cây.

### JSON Diff

So sánh hai đoạn JSON, A và B. Có hai kiểu xem: theo dòng hoặc theo cây. Bạn chọn so sánh:

- "So sánh JSON đã định dạng": bỏ qua khác biệt về khoảng trắng;
- "So sánh văn bản gốc": so từng ký tự như bạn đã nhập;
- "So sánh giá trị theo JSONPath": chỉ so các giá trị mà một biểu thức JSONPath chọn ra.

Nút "Hoán đổi A / B" đổi chỗ hai vế, "Sao chép khác biệt" sao chép kết quả. Với đầu vào lớn, phần đầu và phần cuối giống nhau được gom lại, chỉ phần khác nhau ở giữa được hiện đầy đủ.

### JSONPath

Chạy một biểu thức JSONPath trên JSON và hiện kết quả. Hỗ trợ: `$`, `.key`, `[n]`, `[-n]`, `[*]`, `["key"]` và `..key`. Không hỗ trợ bộ lọc như `[?(@.x > 1)]`. Có ba kiểu đầu ra: đường dẫn kèm giá trị, chỉ giá trị, hoặc chỉ đường dẫn.

### Kiểm tra JSON Schema

Kiểm tra một JSON theo một schema. Hỗ trợ Draft 7 và 2020-12. Nhấn **Kiểm tra dữ liệu**.

Giới hạn quan trọng:

- dừng ở lỗi đầu tiên, không liệt kê tất cả;
- hiện tối đa 200 phát hiện;
- từ chối các schema dùng `$ref` ra ngoài tệp, `$id` lồng nhau, từ khóa tham chiếu động hoặc đệ quy, từ khóa nội dung (content) và từ vựng tùy biến.

### Đối soát dữ liệu

So sánh hai danh sách bản ghi JSON và chỉ ra bản ghi thêm, mất hoặc đổi. Bạn nhập trường định danh dưới dạng JSON pointer, ví dụ `/id`, và có thể nhập danh sách trường bỏ qua. Nhấn **Đối chiếu bản ghi**.

Giới hạn: tối đa 20.000 đối tượng mỗi bên; hiện 1.000 dòng đầu; mỗi dòng báo tối đa 100 trường thay đổi. Báo cáo chỉ chứa số dòng và pointer, không chứa giá trị, nên sao chép ra ngoài tương đối an toàn.

## YAML

### Trình soạn thảo YAML (YAML Studio)

Định dạng, kiểm tra và chuyển YAML sang JSON, kèm chế độ xem cây. Hai kiểu định dạng:

- **Định dạng**: giữ nguyên chú thích và alias (neo `&` và tham chiếu `*`);
- **Chuẩn hóa qua JSON**: đi qua JSON nên xóa chú thích và alias.

Nếu cần giữ chú thích, đừng dùng kiểu thứ hai.

### YAML Diff

Giống JSON Diff nhưng cho YAML. Tùy chọn so sánh văn bản gốc sẽ tính cả chú thích.

## HTML và XML

### Trình soạn thảo HTML (HTML Studio)

Định dạng và thu gọn HTML, chọn thụt lề, kiểm tra cấu trúc, và xem trước tĩnh. Bản xem trước tắt script và tài nguyên từ xa, nên trang trong xem trước không chạy mã và không tải ảnh từ mạng.

### Trình soạn thảo XML (XML Studio)

Định dạng và thu gọn XML, chọn thụt lề, và kiểm tra XML có đúng cú pháp (well-formed) hay không.

## SQL

### SQL Studio

Định dạng hoặc thu gọn câu lệnh SQL. Các phương ngữ: Generic SQL, MySQL, MariaDB, PostgreSQL, SQL Server (T-SQL), SQLite, Oracle (PL/SQL), BigQuery, Snowflake. Có tùy chọn thụt lề và viết hoa từ khóa.

Chú ý: công cụ chủ yếu để định dạng. Với "Generic SQL", phần kiểm tra cú pháp gần với MySQL. Với Oracle (PL/SQL), cú pháp không được kiểm tra đầy đủ. Đừng xem kết quả "hợp lệ" là bằng chứng câu lệnh chạy được trên cơ sở dữ liệu thật. Công cụ không kết nối cơ sở dữ liệu.

Giới hạn: tối đa 1 MiB, 50.000 token, 1.000 câu lệnh, độ sâu 100. Mỗi lần xử lý có thời hạn 5 giây. Nếu quá hạn, bạn có nút Hủy và Thử lại.

## Chuyển đổi

### Chuyển đổi định dạng tệp (Convert File Ext)

Chuyển giữa JSON và YAML, theo hai chiều. Chọn "Từ" và "Sang" (hoặc dùng "Hoán đổi"), và chọn thụt lề. Công cụ này không chuyển sang CSV, XML hay định dạng khác.

Để chuyển ảnh, dùng **Chuyển đổi ảnh** (xem trang **Văn bản, tệp và tiện ích**).

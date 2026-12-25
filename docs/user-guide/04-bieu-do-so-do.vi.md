---
title: Biểu đồ và sơ đồ
---

Hai công cụ này vẽ biểu đồ từ bảng dữ liệu và vẽ sơ đồ trên bảng vẽ hoặc từ mã Mermaid. Cả hai chạy trên máy. Dữ liệu chỉ nằm trong bộ nhớ, nên hãy xuất dự án nếu muốn làm tiếp sau này.

## Trình vẽ biểu đồ (Chart Studio)

### Mục đích

Biến một bảng số liệu thành biểu đồ và xuất ra tệp.

### Các loại biểu đồ

Biểu đồ đường, miền, cột, cột chồng, tròn, vành khuyên, phân tán, bong bóng, tần suất, hộp, nhiệt và mạng nhện.

### Cách dùng

1. Nhập dữ liệu vào bảng, hoặc nhập tệp `.csv` hoặc `.json`. Bạn cũng có thể chỉnh nguồn dữ liệu dạng văn bản ở khu "JSON / CSV source" (tên khu này hiện bằng tiếng Anh), rồi nhấn **Áp dụng dữ liệu** (hoặc **Khôi phục nguồn** để hủy thay đổi).
2. Chọn loại biểu đồ.
3. Ánh xạ cột, tùy loại biểu đồ: Cột danh mục / X, Nhóm / danh mục Y, Cột kích thước bong bóng, Số khoảng của biểu đồ tần suất, Các cột giá trị, và Tiêu đề biểu đồ.
4. Nhấn **Vẽ biểu đồ**.
5. Xuất kết quả.

Ô trống chỉ được hiểu là khoảng trống (đứt đoạn) trong biểu đồ đường và biểu đồ miền. Có Hoàn tác và Làm lại.

### Xuất

- **Xuất dự án**: tệp `.chart.json`, tên mặc định `Untitled.chart.json`. Dùng để mở lại sau.
- **Xuất CSV**: có tùy chọn "Bảo vệ khỏi công thức bảng tính". Khi bật, các ô có thể bị bảng tính hiểu là công thức sẽ được thêm dấu nháy đơn ở đầu để không bị chạy.
- **Xuất SVG**.
- **Xuất PNG**: nền trong suốt hoặc trắng. Kích thước ảnh tối đa 4096 điểm ảnh ở cạnh dài nhất, và tối đa 8 Mi điểm ảnh (8 × 1.048.576) tổng cộng.

### Giới hạn

| Mục | Giới hạn |
| --- | --- |
| Dữ liệu đầu vào | 1 MiB ký tự |
| Số dòng | 5.000 |
| Số cột | 24 |
| Độ dài một ô | 200 ký tự |
| Độ dài tên cột | 80 ký tự |
| Độ lớn của giá trị | 1e12 |
| Số chuỗi giá trị | 8 |
| Số điểm được vẽ | 12.000 |
| Số nhóm | 32 |
| Số lát (tròn, vành khuyên) | 200 |
| Số trục (mạng nhện) | 32 |

Chart Studio không lưu dữ liệu vào lịch sử phiên.

## Trình vẽ sơ đồ (Diagram Studio)

### Mục đích

Vẽ sơ đồ theo hai cách: kéo thả hình trên **Bảng vẽ**, hoặc viết **Mã Mermaid**.

### Bảng vẽ

Hình có sẵn: Hình chữ nhật, Chữ nhật bo góc, Hình elip, Điều kiện, Cơ sở dữ liệu và Ghi chú. Các công cụ: Chọn, Nối, Di chuyển bảng vẽ. Ngoài ra có Nhân bản hình, Xóa mục đã chọn, Bám lưới, thu phóng, Vừa khung xem, căn chỉnh và phân phối đều, và bảng Thuộc tính.

Thao tác:

| Thao tác | Cách làm |
| --- | --- |
| Thu phóng | `Ctrl` (hoặc `Cmd`) + lăn chuột; hoặc chụm hai ngón trên touchpad |
| Kéo bảng vẽ | Giữ `Space` rồi kéo; hoặc hai ngón trượt trên touchpad |
| Chọn thêm | `Shift` + nhấn |
| Chọn tất cả | `Ctrl+A` |
| Nhân đôi | `Ctrl+D` |
| Xóa | `Delete` |
| Thu phóng bằng phím | `+` và `-` |
| Vừa khung xem | `0` |
| Di chuyển hình | Phím mũi tên |

### Mã Mermaid

Hỗ trợ sáu loại: Lưu đồ (Flowchart), Sơ đồ tuần tự (Sequence), Sơ đồ lớp (Class), Sơ đồ ER, Sơ đồ trạng thái (State), Biểu đồ Gantt.

Đây là một tập con của Mermaid, xử lý hoàn toàn trên máy. Liên kết, ảnh, HTML và cấu hình nhúng bị tắt. Vì vậy một số cú pháp Mermaid bạn quen dùng trên các nền tảng khác có thể không chạy ở đây.

### Lưu và xuất

- Lưu và mở dự án dưới dạng tệp `.diagram.json`.
- Xuất SVG, xuất PNG, và **Xuất văn bản nguồn**.

### Giới hạn

| Mục | Giới hạn |
| --- | --- |
| Số hình | 150 |
| Số đường nối | 200 |
| Dung lượng dự án | 1 MiB |
| Dung lượng SVG | 2 MiB |
| Mã Mermaid | tối đa 16 KiB, 200 dòng, 150 câu lệnh, độ sâu 20 |

Trình vẽ sơ đồ cũng không lưu dữ liệu vào lịch sử phiên.

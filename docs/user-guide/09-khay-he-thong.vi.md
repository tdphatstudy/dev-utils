---
title: Khay hệ thống và công cụ nhanh
---

DevFusion có một biểu tượng ở khay hệ thống của Windows (vùng biểu tượng cạnh đồng hồ). Từ đây bạn mở lại cửa sổ chính, chạy các thao tác nhanh mà không cần mở cửa sổ chính, và thoát hẳn ứng dụng.

## Khay hệ thống

- Nhấp biểu tượng để mở menu. Nhấp đúp để mở cửa sổ chính.
- Đóng cửa sổ chính không thoát ứng dụng, chỉ ẩn nó xuống khay. Xem trang **Cài đặt và khởi động lần đầu**.
- Nếu khay hệ thống không khả dụng trên máy bạn, đóng cửa sổ cuối cùng sẽ thoát ứng dụng.
- Muốn thoát hẳn, chọn **Thoát DevFusion** ở menu khay.

### Menu khay

| Mục | Tác dụng |
| --- | --- |
| **Mở DevFusion** | Mở hoặc đưa cửa sổ chính lên trước |
| Trạng thái (Sẵn sàng / Đang xử lý) | Chỉ hiển thị, cho biết ứng dụng đang rảnh hay bận |
| **Quản lý bộ nhớ tạm** | Mở cửa sổ nhỏ của Clipboard Manager. Menu hiện số mục trong lịch sử |
| **Thao tác nhanh** | Xem bên dưới |
| **Mock API** | Hiện cổng đang chạy hoặc "Đã dừng"; có **Sao chép URL gốc** và **Dừng máy chủ** |
| **Mở công cụ** | Mở một trong 9 công cụ nhanh, xem bên dưới |
| Tạm dừng hoặc tiếp tục lưu lịch sử bộ nhớ tạm | Bật, tắt việc ghi nhận bộ nhớ tạm |
| **Cài đặt** | Mở trang Cài đặt |
| **Ngôn ngữ** | Chọn "Theo hệ thống" hoặc một ngôn ngữ |
| **Khóa Private Box** | Khóa hộp đang mở |
| **Thoát DevFusion** | Thoát hẳn |

Menu **Thao tác nhanh** có:

- **Lấy màu trên màn hình…**: chọn một điểm ảnh trên màn hình, rồi hiện cửa sổ nhỏ để sao chép màu theo định dạng bạn muốn;
- **Sao chép màu gần nhất**;
- **Sao chép UUID mới**: tạo một UUID và đặt vào bộ nhớ tạm;
- **Tạo UUID nhanh** và **Chuyển đổi thời gian nhanh**: mở cửa sổ nhỏ tương ứng;
- **Chuyển đổi văn bản nhanh**: mở cửa sổ biến đổi văn bản;
- **Nhận dạng văn bản (OCR)**, với **Chọn vùng màn hình…**, **Chụp màn hình hiện tại** và **OCR · Ảnh / PDF**.

## Công cụ nhanh là một cửa sổ nhỏ riêng

Chín công cụ trong menu **Mở công cụ** là: Chọn màu (Color Picker), OCR · Ảnh / PDF, Quản lý bộ nhớ tạm, Mock API, Chuyển đổi dấu thời gian, Trình soạn thảo JSON (JSON Studio), Base64 Encode / Decode, Số ngẫu nhiên / UUID và Mã QR.

Chúng không mở cửa sổ chính. Mỗi công cụ mở một cửa sổ nhỏ riêng, tên "DevFusion · Quick tools", không viền, luôn nằm trên các cửa sổ khác và không hiện ở thanh tác vụ. Riêng Chọn màu bắt đầu chọn màu ngay.

Cửa sổ nhỏ tự đóng khi bạn bấm ra ngoài nó, trừ khi bạn đã ghim nó. Cửa sổ Clipboard Manager rộng hơn và có thể dán mục đã chọn vào ứng dụng bạn đang dùng trước đó.

Công cụ nhanh khác với trang đầy đủ của công cụ trong cửa sổ chính. Nếu bạn cần đầy đủ chức năng, mở công cụ đó trong cửa sổ chính.

## Phím tắt toàn hệ thống

Phím tắt toàn hệ thống hoạt động ngay cả khi cửa sổ chính đang đóng (ứng dụng chạy ở khay). Có bốn thao tác:

| Thao tác | Phím mặc định |
| --- | --- |
| Quản lý bộ nhớ tạm | `Ctrl+Shift+Space` |
| Lấy màu trên màn hình | Chưa gán |
| Nhận dạng văn bản trong vùng màn hình | Chưa gán |
| Chuyển đổi văn bản nhanh | Chưa gán |

Đặt hoặc đổi chúng ở **Cài đặt > Phím tắt nhanh toàn hệ thống**. Nút **Kiểm tra khả năng đăng ký** cho biết hệ điều hành có cho đăng ký tổ hợp phím đó không; nếu một ứng dụng khác đã chiếm nó, tổ hợp sẽ không hoạt động. Phím tắt cần có Ctrl, Alt hoặc Command, và hai thao tác không được dùng chung một tổ hợp.

Khi bạn thoát hẳn DevFusion, các phím tắt toàn hệ thống dừng.

## Điều gì tiếp tục chạy khi cửa sổ chính đóng

| Thứ | Hành vi |
| --- | --- |
| Phím tắt toàn hệ thống | Vẫn hoạt động |
| Ghi nhận bộ nhớ tạm | Vẫn chạy nếu bạn chưa tạm dừng |
| Mock API đã khởi động | Chạy tiếp đến khi bạn Dừng hoặc Thoát |
| Ánh xạ Local Domains | Vẫn hoạt động; Thoát cố gỡ các dòng hosts |
| Dữ liệu nhập tạm và lịch sử phiên | Bị xóa |
| Hộp Private Box | Bị khóa |

DevFusion không tự khởi động cùng Windows. Sau khi khởi động máy, bạn phải tự mở ứng dụng thì biểu tượng khay và các phím tắt toàn hệ thống mới hoạt động.

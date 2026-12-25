---
title: Cài đặt và khởi động lần đầu
---

## Yêu cầu

DevFusion 0.1.0 Beta là ứng dụng máy tính. Bản cài đặt dành cho Windows 11 64-bit (x64). Tên tệp cài đặt có dạng `DevFusion-0.1.0-win-x64.exe`. Ứng dụng không cần tài khoản và không cần đăng nhập.

## Tải về và kiểm tra tệp

1. Tải tệp cài đặt từ trang sản phẩm của DevFusion.
2. Mở PowerShell và tính giá trị SHA-256 của tệp vừa tải:

```powershell
Get-FileHash .\DevFusion-0.1.0-win-x64.exe -Algorithm SHA256
```

3. So sánh giá trị ở cột `Hash` với giá trị SHA-256 ghi trong tab **Phiên bản** của trang sản phẩm. Hai giá trị phải giống hệt nhau.

Nếu hai giá trị khác nhau, đừng chạy tệp. Hãy tải lại. Nếu vẫn khác, hãy liên hệ nhà phát hành.

Bạn cũng có thể dùng công cụ **Giá trị băm của tệp** (File Hash) ngay trong DevFusion để kiểm tra các tệp khác về sau. Công cụ này chỉ cần bạn chọn tệp và thuật toán, rồi dán giá trị công bố vào ô "Giá trị kiểm tra mong đợi".

## Cảnh báo SmartScreen

Bản cài đặt 0.1.0 Beta chưa được ký số. Windows SmartScreen hoặc phần mềm diệt virus có thể cảnh báo về nhà phát hành không xác định khi bạn chạy tệp. Cảnh báo này xuất hiện vì tệp không có chữ ký, không phải vì tệp bị phát hiện có hại.

Vì tệp không có chữ ký, giá trị SHA-256 ở bước trên là cách duy nhất để bạn biết tệp tải về đúng là tệp đã được công bố. Chỉ tiếp tục chạy khi hai giá trị khớp nhau.

## Các bước cài đặt

Trình cài đặt không cài tự động bằng một cú nhấn. Bạn đi qua từng bước và có thể:

- chọn thư mục cài đặt;
- tạo lối tắt trên màn hình nền (mặc định có);
- tạo lối tắt trong Start Menu (mặc định có).

Lối tắt có tên **DevFusion**. Sau khi cài xong, mở DevFusion từ lối tắt này.

## Lần khởi động đầu tiên

Cửa sổ chính mở ở **Trang chủ** (Home). Từ đây bạn tìm công cụ bằng ô "Tìm công cụ", bằng thanh bên, hoặc bằng phím tắt `Ctrl+K`. Xem trang **Giao diện và cách tìm công cụ** để biết chi tiết.

Ứng dụng chỉ cho chạy một cửa sổ chính. Nếu bạn mở DevFusion lần nữa khi nó đang chạy (kể cả khi chỉ còn ở khay hệ thống), ứng dụng đang chạy sẽ được đưa lên phía trước thay vì mở bản thứ hai.

Khi cửa sổ mở, ứng dụng tự tạo một hộp mã hóa mặc định tên **Default Secret Box** trong thư mục dữ liệu của ứng dụng. Hộp này dùng cho Keep và nút "Lưu vào kho". Nó chưa có mật khẩu cho đến khi bạn tạo ở lần dùng đầu tiên. Xem trang **Private Box và Keep** trước khi dùng.

## Đóng cửa sổ không thoát ứng dụng

Khi bạn bấm nút đóng của cửa sổ chính, DevFusion không thoát. Nó tiếp tục chạy ở khay hệ thống (vùng biểu tượng cạnh đồng hồ). Điều này xảy ra khi khay hệ thống khả dụng.

Khi đóng cửa sổ chính:

- dữ liệu nhập tạm của các công cụ và lịch sử phiên bị xóa;
- các hộp Private Box được khóa;
- phím tắt toàn hệ thống đã đăng ký vẫn hoạt động;
- Mock API, nếu đang chạy, vẫn chạy cho đến khi bạn dừng nó hoặc thoát ứng dụng;
- các ánh xạ của Local Domains vẫn hoạt động.

Nếu khay hệ thống không khả dụng, đóng cửa sổ cuối cùng sẽ thoát ứng dụng.

Nếu cửa sổ đang có thay đổi chưa lưu, ứng dụng hỏi bạn chọn "Tiếp tục chỉnh sửa" hoặc "Đóng mà không lưu".

Để mở lại cửa sổ: nhấp đúp biểu tượng ở khay, hoặc nhấp biểu tượng và chọn "Mở DevFusion".

## Thoát hẳn ứng dụng

Có hai cách:

- nhấp biểu tượng ở khay và chọn **Thoát DevFusion**;
- vào **Cài đặt** và bấm nút Thoát DevFusion.

Trên Windows, menu ứng dụng cũng có mục "Quit DevFusion" với phím `Ctrl+Q`.

Khi thoát hẳn, phím tắt toàn hệ thống dừng, Mock API dừng, và ứng dụng cố gỡ các dòng hosts mà Local Domains đã thêm. Nếu không gỡ được, ứng dụng hiện hộp thoại cho bạn chọn "Keep DevFusion open" (giữ ứng dụng mở để thử lại) hoặc "Quit with overrides remaining" (thoát và để lại các dòng hosts còn sót). Xem trang **Mạng và API** để biết cách dọn thủ công.

DevFusion không tự khởi động cùng Windows và không có bộ cập nhật tự động. Muốn nâng cấp, bạn tải bản cài đặt mới từ trang sản phẩm và kiểm tra SHA-256 như trên.

## Gỡ cài đặt

Gỡ DevFusion qua **Cài đặt Windows > Ứng dụng** như mọi ứng dụng khác. Trình gỡ cài đặt không xóa dữ liệu người dùng. Các dữ liệu sau vẫn còn trong `%APPDATA%\DevUtils` (tên thư mục dùng từ các bản trước, chưa đổi theo tên DevFusion):

- cài đặt ứng dụng;
- Default Secret Box và các hộp bạn đã tạo (nếu hộp nằm trong thư mục dữ liệu của ứng dụng);
- cấu hình đã lưu của các công cụ.

Các hộp Private Box mà bạn tạo ở thư mục khác thì không bị đụng đến.

Nếu bạn muốn xóa sạch, hãy tự xóa các thư mục dữ liệu sau khi đã sao lưu những gì cần giữ. Trước khi xóa, nhớ rằng nội dung trong hộp mã hóa không thể mở lại nếu bạn mất khóa hoặc mật khẩu. Xem trang **Private Box và Keep**.

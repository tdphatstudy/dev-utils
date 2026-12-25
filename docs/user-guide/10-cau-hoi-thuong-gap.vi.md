---
title: Câu hỏi thường gặp và xử lý sự cố
---

## Quyền riêng tư

### DevFusion có gửi dữ liệu của tôi đi đâu không?

Không có đo lường ngầm, không cần tài khoản, và không có bộ cập nhật tự động. Dữ liệu bạn nhập vào các công cụ được xử lý trên máy. OCR dùng mô hình đi kèm ứng dụng nên không cần mạng.

Chỉ một số thao tác dùng mạng, và chỉ khi bạn chủ động chạy chúng:

| Công cụ | Dùng mạng như thế nào |
| --- | --- |
| HTTP Client | Gửi yêu cầu tới URL bạn nhập |
| Tra cứu DNS | Hỏi các máy chủ DNS đã cấu hình trên máy |
| Khóa và máy chủ SSH, **Kiểm tra kết nối (TCP)** | Thử mở kết nối TCP tới máy chủ và cổng bạn chỉ định |
| Kiểm thử tải API | Gửi nhiều yêu cầu tới API bạn chỉ định |
| Tiêu đề bảo mật HTTP (chế độ gọi trực tiếp), Kiểm tra chính sách CORS | Gửi yêu cầu tới URL bạn chỉ định |

Mock API và Local Domains chỉ dùng địa chỉ loopback của chính máy bạn. Mock API chỉ lắng nghe `127.0.0.1`.

### DevFusion lưu những gì lên ổ đĩa?

- **Cài đặt giao diện**: chủ đề, ngôn ngữ, công cụ yêu thích và gần đây, thanh bên, cách khởi động. Chỉ có mã công cụ, không có dữ liệu bạn nhập.
- **Các hộp Private Box**, gồm Default Secret Box và Keep: tệp được mã hóa.
- **Thiết lập tự khóa** của hộp và trạng thái đếm số lần nhập sai.
- **Tệp bạn chủ động tạo ra**: tệp xuất, khóa SSH, `config` SSH và tệp sao lưu `config.bak`, bản sao khôi phục khóa SSH, tệp YAML, SVG, PNG, CSV bạn xuất.
- **Lịch sử Clipboard Manager**, chỉ khi bạn bật "Giữ lịch sử mã hóa sau khi khởi động lại".
- **CA của Local Domains**, nếu bạn dùng "Thiết lập HTTPS".
- **Các dòng trong tệp hosts** của hệ thống, nếu bạn dùng Local Domains.

### Dữ liệu nào chỉ nằm trong bộ nhớ (RAM)?

Dữ liệu nhập tạm của các công cụ và lịch sử phiên (đến khi đóng cửa sổ), khóa của hộp đã mở khóa, cấu hình và nhật ký Mock API, lịch sử Clipboard Manager (nếu chưa bật lưu mã hóa), kết quả OCR, ảnh chụp màn hình khi chọn màu, khóa vừa tạo trong Tạo khóa, và bản nháp được bảo vệ khi hộp bị khóa. Ghi nhớ rằng RAM có thể bị hệ điều hành ghi ra tệp hoán đổi (swap) hoặc tệp lỗi, nên việc dữ liệu "chỉ nằm trong RAM" không phải bảo đảm tuyệt đối.

### Cách xóa dữ liệu tạm?

Vào **Cài đặt > Bảo mật & riêng tư**, chọn "Tắt" ở "Lưu tạm dữ liệu nhập", hoặc dùng "Xóa dữ liệu nhập tạm" và "Xóa lịch sử phiên". Đóng cửa sổ chính cũng xóa chúng. Lịch sử Clipboard Manager được xóa riêng bằng **Xóa lịch sử** trong công cụ đó.

## Cài đặt và khởi động

### Windows báo "không xác định nhà phát hành" khi chạy bản cài đặt.

Bản 0.1.0 Beta chưa được ký số, nên SmartScreen có thể cảnh báo. So sánh SHA-256 của tệp bạn tải với giá trị ở tab **Phiên bản** của trang sản phẩm. Xem trang **Cài đặt và khởi động lần đầu**.

### Tôi bấm đóng cửa sổ nhưng ứng dụng vẫn chạy.

Đó là cách hoạt động bình thường: DevFusion ở lại khay hệ thống. Nhấp đúp biểu tượng để mở lại, hoặc chọn **Thoát DevFusion** để thoát hẳn. Nếu không thấy biểu tượng, nó có thể nằm trong vùng biểu tượng ẩn của Windows.

### Tôi mở ứng dụng lần nữa nhưng không thấy cửa sổ thứ hai.

Ứng dụng chỉ cho một bản chạy. Lần mở thứ hai đưa cửa sổ đang chạy lên trước.

### Cửa sổ bị lỗi và hiện hộp thoại tải lại.

Chọn **Tải lại giao diện** hoặc **Đóng**. Dữ liệu chưa lưu trong cửa sổ có thể mất. Các tệp mã hóa trong hộp vẫn còn trên đĩa. Hộp bị khóa khi cửa sổ lỗi.

## Private Box và Keep

### Tôi quên mật khẩu.

Không thể khôi phục. Xem mục "Những gì không thể khôi phục" ở trang **Private Box và Keep**.

### Tôi gõ sai mật khẩu ở lần mở Keep đầu tiên.

Bản hiện tại yêu cầu nhập lại mật khẩu để xác nhận khi tạo. Các bản trước không hỏi lại: mật khẩu đầu tiên bạn nhập được gắn vào Default Secret Box, kể cả khi gõ sai. Với hộp tạo từ bản cũ, hãy dùng đúng chuỗi đó. Nếu bạn không nhớ chính xác nó, hộp không thể mở.

### Tôi nhập sai nhiều lần và bị chặn.

Sau 5 lần sai liên tiếp, ứng dụng chặn việc thử trong 5 phút. Đợi hết thời gian rồi thử lại với mật khẩu đúng.

### Tôi chép thư mục hộp sang máy khác nhưng không mở được.

Nếu hộp ở chế độ "Chỉ máy tính này", nó chỉ mở được trên máy tạo ra nó. Chỉ chế độ "Mọi máy tính (di động)" mở được ở máy khác, bằng cùng hai khóa.

### Ứng dụng báo "Not a Private Box folder" hoặc báo thiếu metadata.

Thư mục đó không có `vault.json` hợp lệ. Nếu bạn có bản sao lưu của `.privatebox\vault.json`, chép nó lại. Đừng tạo hộp mới trên thư mục đó: với dữ liệu cũ, một hộp mới không giải mã được tài liệu cũ.

### Tôi lỡ xóa một tệp hoặc ghi chú.

Việc xóa là vĩnh viễn và DevFusion không có thùng rác. Chỉ có thể lấy lại từ bản sao lưu thư mục hộp mà bạn tự tạo trước đó.

### Thay đổi chưa lưu của tôi biến mất sau khi hộp khóa.

Khi hộp khóa, ứng dụng giữ bản chưa lưu trong RAM và cho khôi phục sau khi bạn mở khóa lại đúng hộp trong cùng cửa sổ. Bản này mất nếu bạn đóng cửa sổ, thoát ứng dụng hoặc ứng dụng lỗi. Xem trang **Private Box và Keep**.

## Công cụ

### Một ô nhập báo lỗi vì tệp quá lớn.

Các trình soạn thảo mở được tệp UTF-8 tối đa 8 MB. Mỗi công cụ còn có giới hạn riêng (ví dụ JSON tối đa 8.388.608 ký tự). Xem trang tương ứng của công cụ.

### Tôi nhập giá trị nhạy cảm, có bị lưu lại không?

Với phần lớn công cụ, dữ liệu nhập chỉ nằm trong RAM của cửa sổ hiện tại. Các công cụ liên quan đến bí mật (Số ngẫu nhiên, Tạo khóa, Hash, HMAC, JWT, AES-GCM, Private Box, Keep, SSH, HTTP Client, Mock API, Local Domains, Công cụ URL, Mã QR, OCR, và nhóm Kiểm thử bảo mật) không bao giờ đưa dữ liệu nhập vào lịch sử hay bản nháp, kể cả trong RAM.

### HTTP Client báo lỗi chứng chỉ.

Yêu cầu bị thất bại khi chứng chỉ TLS của máy chủ không hợp lệ. Kiểm tra URL, kết nối mạng và chứng chỉ của máy chủ.

### HTTP Client không đi theo chuyển hướng.

Đúng như thiết kế. Bạn nhận chính phản hồi chuyển hướng (ví dụ 301 hoặc 302). Lấy địa chỉ trong tiêu đề `Location` và gửi yêu cầu mới.

### Tra cứu DNS cho kết quả khác với trình duyệt của tôi.

Công cụ chỉ hỏi máy chủ DNS và không đọc tệp hosts. Nếu bạn có ánh xạ trong hosts (ví dụ từ Local Domains), trình duyệt thấy nó còn Tra cứu DNS thì không.

### Mock API không khởi động hoặc không gọi được.

Cổng phải từ 1024 đến 65535 và chưa bị dùng. Dùng **Quản lý cổng mạng** để xem tiến trình nào đang giữ cổng. Máy chủ chỉ nhận yêu cầu tới `127.0.0.1`; thiết bị khác trong mạng không gọi được. Sau khi sửa cấu hình khi máy chủ đang chạy, nhớ nhấn **Áp dụng thay đổi**. Đổi cổng cần Dừng rồi Khởi động lại.

### Local Domains: tên miền không mở được hoặc ứng dụng báo còn ghi đè cục bộ.

Local Domains cần quyền quản trị để sửa tệp hosts, nên bạn phải đồng ý hộp UAC. Với HTTPS cần có `mkcert` trong PATH. Nếu thoát ứng dụng bị gián đoạn và còn dòng hosts, mở Local Domains và dùng **Xóa ghi đè cục bộ** hoặc **Khôi phục mục trong hosts**.

### Phím tắt toàn hệ thống không hoạt động.

Có thể một ứng dụng khác đã dùng tổ hợp đó. Vào **Cài đặt > Phím tắt nhanh toàn hệ thống**, dùng **Kiểm tra khả năng đăng ký** và đổi sang tổ hợp khác. Phím tắt chỉ hoạt động khi DevFusion đang chạy.

### Clipboard Manager không ghi lại mục tôi vừa sao chép.

Có thể do: ghi nhận đang tạm dừng; một hộp Private Box đang mở khóa hoặc màn hình đang khóa (ghi nhận tạm dừng trong các trường hợp này); mục đó quá lớn (văn bản trên 256 KiB, ảnh trên 4 MiB); hoặc nội dung trông giống bí mật (khóa riêng, token, mật khẩu) nên bị bỏ qua cố ý.

### OCR chậm hoặc hết thời gian.

Mỗi tác vụ OCR tối đa 5 phút. Dùng ảnh nhỏ hơn hoặc ít trang hơn. Với PDF, chỉ bật "Nhận dạng từng trang PDF bằng OCR" khi lớp văn bản của PDF bị thiếu hoặc sai.

### Chọn màu trên màn hình không chụp được.

Bề mặt được hệ điều hành bảo vệ (ví dụ nội dung DRM) có thể không chụp được. Bạn vẫn nhập màu thủ công được.

## Giới hạn của phiên bản này

- Chỉ hỗ trợ Windows 11 64-bit trong bản phát hành này.
- Bản 0.1.0 Beta chưa được ký số.
- Không có bản web hay bản di động.
- Không có bộ cập nhật tự động. Nâng cấp bằng cách tải bản cài đặt mới.

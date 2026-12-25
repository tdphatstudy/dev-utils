---
title: Mạng và API
---

Nhóm **Mạng** gồm các công cụ làm việc với API, DNS, địa chỉ IP, máy chủ giả lập, tên miền cục bộ, cổng mạng và khóa SSH. Chỉ **HTTP Client**, **Tra cứu DNS** và **Kiểm tra kết nối (TCP)** của SSH gửi dữ liệu ra mạng, và chỉ khi bạn bấm chạy. Các công cụ khác chạy trên máy.

## HTTP Client

Gửi một yêu cầu HTTP và xem phản hồi.

1. Chọn phương thức: GET, POST, PUT, PATCH, DELETE, HEAD hoặc OPTIONS.
2. Nhập URL. Chỉ chấp nhận `http://` và `https://`, dài tối đa 8.192 ký tự, và không được chứa tên đăng nhập hay mật khẩu trong URL.
3. Điền **Tham số**, **Tiêu đề** (Headers) và **Nội dung** (Body). Nội dung có các kiểu: Không có, JSON, Dữ liệu gốc, `x-www-form-urlencoded`, và Dữ liệu biểu mẫu (multipart, chỉ trường văn bản, không tải tệp lên).
4. Chọn **Thời gian chờ**: 5, 15, 30 hoặc 60 giây (mặc định 30 giây).
5. Nhấn **Gửi**, hoặc `Ctrl+Enter`. Có nút Hủy khi đang gửi.

Phản hồi có phần **Phản hồi** và phần **Mã**. Phần Mã tạo đoạn mã tương đương cho cURL (Bash), PowerShell 7, JavaScript fetch, Axios (Node.js), Python requests, HTTPie, Go net/http và Java HttpClient. Dùng "Sao chép đoạn mã" để sao chép.

Giới hạn:

- tối đa 200 tiêu đề, tổng tối đa 64 KB;
- nội dung yêu cầu tối đa 5 MB văn bản; GET và HEAD không có nội dung;
- Host, Content-Length và Transfer-Encoding do ứng dụng tự quản lý;
- chuyển hướng (redirect) không được theo: bạn nhận chính phản hồi chuyển hướng;
- phản hồi lớn hơn 5 MB bị báo lỗi;
- phản hồi nhị phân hoặc không phải UTF-8 hiện dưới dạng Base64 ("Sao chép Base64");
- mỗi lần chỉ chạy một yêu cầu;
- chứng chỉ TLS không hợp lệ làm yêu cầu thất bại.

HTTP Client không lưu dữ liệu bạn nhập vào lịch sử phiên.

## Tra cứu DNS

Tra cứu bản ghi DNS của một tên miền. Các loại bản ghi: A, AAAA, MX, TXT, CNAME, NS, SRV, SOA và PTR. Nhập một địa chỉ IP để tra cứu ngược. Nhấn **Tra cứu**.

Công cụ dùng các máy chủ DNS đã cấu hình trên máy bạn, không đọc tệp hosts, nên kết quả có thể khác với những gì trình duyệt thấy khi bạn có ánh xạ trong hosts. Thời hạn mỗi lần tra cứu là 5 giây. Mỗi lần chỉ chạy một lần tra cứu.

## Công cụ URL

Phân tích, mã hóa và giải mã URL. Ba chế độ mã hóa: thành phần URI (URI component), toàn bộ URL (Whole URL), và giá trị biểu mẫu / truy vấn (dấu cách thành `+`). Nút "Chuyển đổi ngược từ kết quả" đưa kết quả về làm đầu vào và đảo thao tác.

## IP / CIDR

Hai việc:

- **Thông tin IP**: nhập IPv4 hoặc IPv6 để biết đó là địa chỉ riêng tư, loopback, link-local hay multicast;
- **CIDR IPv4**: nhập một khối CIDR để xem địa chỉ mạng, độ dài tiền tố, netmask, broadcast, host đầu, host cuối và số host dùng được. Với /31 có ghi chú riêng.

## Kiểm tra đặc tả API (API Contract Review)

Đọc đặc tả OpenAPI 3.0.x hoặc 3.1.x ở dạng JSON hoặc YAML và liệt kê các vấn đề. Nếu bạn dán thêm một đặc tả vào ô "OpenAPI mới (không bắt buộc)", công cụ so hai bản và báo thay đổi theo ba mức: **Không tương thích**, **Cần xem xét**, **Thông tin**.

Giới hạn: chỉ hiểu tham chiếu `$ref` cục bộ (JSON Pointer trong cùng tài liệu); hiện tối đa 1.000 phát hiện; đầu vào tối đa 2 MiB. Công cụ không gọi API và không tải tệp từ xa.

## Mock API

Chạy một máy chủ HTTP giả lập ngay trên máy bạn để frontend gọi thử. Máy chủ chỉ lắng nghe `127.0.0.1` (không mở ra mạng LAN), cổng từ 1024 đến 65535, ví dụ mặc định 4010.

Các nút chính: **Khởi động máy chủ**, **Dừng máy chủ**, **Áp dụng thay đổi**, **Nhập YAML**, **Xuất YAML**, **Sao chép YAML**, **Sao chép URL gốc**, **Thêm điểm cuối**, **Lưu điểm cuối**, **Lưu phản hồi**, **Tải cấu hình mẫu**, và tab **Try rules** (nhãn tab hiện bằng tiếng Anh) để thử một yêu cầu với các quy tắc hiện tại.

### Ví dụ YAML

Ví dụ sau tạo một endpoint `GET /api/users/:id`. Nếu yêu cầu không có header `Authorization` thì trả 401. Còn lại trả 200.

```yaml
version: 1
name: User detail API
port: 4010
cors:
  enabled: true
  origins:
    - http://localhost:*
    - http://127.0.0.1:*
endpoints:
  - id: user-detail
    name: User detail
    method: GET
    path: /api/users/:id
    responses:
      - id: unauthorized
        name: Missing token
        when:
          all:
            - source: header
              key: authorization
              operator: missing
        status: 401
        body: {error: Token is required}
      - id: default
        name: User (fallback)
        status: 200
        bodyType: json
        body: {id: 1, name: Sam, active: true}
```

Dán YAML này vào công cụ (hoặc nhấn **Nhập YAML**), chọn **Khởi động máy chủ**, rồi gọi thử:

```powershell
curl.exe -i http://127.0.0.1:4010/api/users/42
curl.exe -i -H "Authorization: Bearer x" http://127.0.0.1:4010/api/users/42
```

Lần đầu trả 401, lần hai trả 200.

### Quy tắc cần nhớ

- Mỗi endpoint có danh sách phản hồi. Phản hồi đầu tiên có điều kiện (`when`) khớp sẽ được dùng.
- Phản hồi cuối cùng phải là phản hồi dự phòng, không có `when`. Các phản hồi trước nó phải có `when`.
- Nguồn điều kiện: `header`, `query`, `path`, `body`. Toán tử: `exists`, `missing`, `equals`, `notEquals`, `contains`, `gt`, `gte`, `lt`, `lte`.
- `status` từ 200 đến 599. `delayMs` từ 0 đến 10000 (0 đến 10 giây).
- Đường dẫn khớp theo thứ tự endpoint. Đặt `/users/me` trước `/users/:id`.
- Không tìm thấy đường dẫn trả 404. Đường dẫn có nhưng khác phương thức trả 405.
- Khi bật CORS phải có ít nhất một origin. Nếu tắt CORS, yêu cầu có header Origin bị từ chối.
- Alias YAML, tag tùy biến và khóa trùng bị từ chối. Các tiêu đề điều khiển CORS (bắt đầu bằng `access-control-`) và `Set-Cookie` không được đặt.
- Giới hạn: YAML và nội dung 1 MiB; 100 endpoint; 20 phản hồi mỗi endpoint; 50 tiêu đề phản hồi.

### Vòng đời

- Khi máy chủ đang chạy, sửa endpoint chỉ đổi bản nháp. Nhấn **Áp dụng thay đổi** để máy chủ dùng cấu hình mới.
- Đổi cổng cần **Dừng máy chủ** rồi **Khởi động máy chủ**. "Áp dụng thay đổi" từ chối cổng mới.
- Đóng cửa sổ chính không dừng máy chủ. Nó chạy tiếp ở khay hệ thống đến khi bạn Dừng hoặc Thoát DevFusion, và không tự chạy lại ở lần mở ứng dụng sau.
- Cấu hình và nhật ký hoạt động nằm trong RAM, không ghi ra đĩa. Nhật ký chỉ có phương thức, mẫu đường dẫn, tên quy tắc, mã trạng thái và thời gian, không có URL, tiêu đề hay nội dung yêu cầu. Chỉ giữ tối đa 100 mục.
- Dừng máy chủ xóa cấu hình và nhật ký. Hãy **Xuất YAML** trước nếu bạn muốn giữ cấu hình.
- Tệp YAML xuất ra là văn bản thường. Đừng đặt dữ liệu thật hoặc bí mật vào phản hồi mẫu.

## Local Domains

Gán một tên miền (ví dụ `app.test`) về máy bạn để mở dịch vụ đang chạy ở một cổng loopback bằng tên dễ nhớ. Công cụ làm hai việc: thêm dòng vào tệp hosts của hệ thống và chạy một reverse proxy cục bộ tới cổng HTTP loopback mà bạn chỉ định.

Điều cần biết:

- Cần quyền quản trị. Trên Windows, ứng dụng dùng PowerShell và hộp UAC để sửa tệp hosts.
- Tối đa 16 ánh xạ.
- Proxy mặc định dùng cổng 80 và 443; cổng thay thế là 8080 và 8443. Đổi bằng **Áp dụng cổng**.
- Đích phải là HTTP loopback. WebSocket được chuyển tiếp.
- Giới hạn: yêu cầu 8 MiB, 64 kết nối đồng thời, đích phản hồi trong 30 giây, WebSocket rảnh 120 giây.
- HTTPS cần `mkcert` đã được cài sẵn trong PATH. Ứng dụng không cài `mkcert`. Nhấn **Thiết lập HTTPS** để tạo CA riêng của ứng dụng. **Xóa tin cậy HTTPS** gỡ CA đó.
- Các tên miền `.app`, `.dev`, `.page` luôn cần HTTPS.
- Nếu bạn ánh xạ một tên miền thật, nó bị ghi đè trên máy bạn cho đến khi bạn tắt ánh xạ.

Nút chính: **Lưu ánh xạ**, **Bật ánh xạ**, **Tắt**, **Tắt tất cả**, **Mở**, **Sao chép URL cho {tên miền}**, **Xóa ánh xạ**, **Kiểm tra địa chỉ**.

Các ánh xạ vẫn hoạt động khi ứng dụng ở khay. Khi bạn Thoát DevFusion, ứng dụng cố gỡ các dòng hosts. Nếu bị gián đoạn (ví dụ treo máy), công cụ báo "Cần xử lý các ghi đè cục bộ". Dùng **Xóa ghi đè cục bộ**, **Tiếp tục ánh xạ** hoặc **Khôi phục mục trong hosts** để dọn.

## Quản lý cổng mạng (Port Manager)

Liệt kê các tiến trình đang lắng nghe cổng TCP (chỉ trạng thái LISTEN). Lọc theo cổng, PID hoặc tên tiến trình. Mỗi tiến trình thuộc một trong hai mức:

- **Ứng dụng** (xanh): xác nhận đơn giản;
- **Hệ thống** (vàng): bạn phải gõ một cụm xác nhận.

Nút **Dừng** (Kill) kết thúc tiến trình. Việc này đóng mọi cổng mà tiến trình đó đang lắng nghe, không chỉ một cổng. DevFusion không dừng chính nó, các PID được bảo vệ và các tiến trình hệ thống quan trọng đã biết.

Đây là thao tác thật trên máy: dừng nhầm tiến trình có thể làm mất công việc chưa lưu của ứng dụng đó.

## Khóa và máy chủ SSH

Quản lý tệp cấu hình SSH và khóa của bạn. Thư mục mặc định là `~/.ssh`. Có thể đổi bằng "Chọn thư mục SSH…" và "Chọn cấu hình…". Hai tab: **Máy chủ** và **Khóa**.

### Máy chủ

Thêm hoặc sửa một mục: Bí danh (Host), HostName, Người dùng, Cổng, IdentityFile. Khi ghi, ứng dụng tạo `config.bak` và giữ nguyên các chỉ thị khác, chú thích và thứ tự. `Include` và `Match` không được phân giải.

### Khóa

Tạo cặp khóa Ed25519 hoặc RSA (2048, 3072 hoặc 4096 bit; mặc định 4096), định dạng OpenSSH, không có passphrase. Nếu bạn chọn "Thay cặp khóa hiện có (giữ bản sao khôi phục)" hoặc xóa khóa, ứng dụng giữ một bản sao khôi phục trong thư mục SSH, trong thư mục con có tên bắt đầu bằng `.devutils-key-backup-`. **Khôi phục khóa** không bao giờ ghi đè khóa đang có. **Đổi tên khóa** không cập nhật IdentityFile trong cấu hình, bạn tự sửa.

Nội dung khóa riêng không được nạp vào giao diện.

### Kiểm tra kết nối (TCP)

Thử mở kết nối TCP tới máy chủ và cổng (1 đến 65535). Thời gian chờ mặc định 5 giây (500 đến 30.000 ms). Công cụ chỉ cho biết cổng có mở hay không. Nó không xác thực SSH và không kiểm tra khóa máy chủ.

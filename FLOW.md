# 🗺️ HƯỚNG DẪN MẠCH NGHIỆP VỤ & BẢN ĐỒ MẠNG NGUỒN (FLOW)

Tài liệu này hệ thống hóa toàn bộ luồng hoạt động, cấu trúc lưu trữ và vị trí các hàm cốt lõi của ứng dụng **StockManagerApp** nhằm giúp lập trình viên dễ dàng định vị, chỉnh sửa và mở rộng hệ thống.

---

## 🧭 1. TỔNG QUAN HỆ THỐNG VÀ PHÂN CHIA VIEWS

Ứng dụng hoạt động theo cơ chế **Single Page (SPA)** hoặc chuyển tiếp giữa các trang tĩnh độc lập. Các module nghiệp vụ được tách biệt rõ ràng để tối ưu hóa hiệu năng tải và bảo trì.

```mermaid
graph TD
    A[index.html <br>Trang chủ & Dashboard] -->|Xem/Quản lý giá| B(prices.html <br>Lịch sử giá & RRG)
    A -->|Xuất/Nhập file| C(import-export.html <br>Backup/Restore)
    A -->|Cài đặt tham số| D(calculations.html <br>Quản lý cấu hình & Công thức)
    
    subgraph Cơ sở dữ liệu (Trình duyệt)
        DB1[(IndexedDB: StockMasterDB)]
        DB2[(IndexedDB: StockMasterHistPricesDB)]
        LS[(LocalStorage: Cài đặt & Sổ lệnh cũ)]
    end

    B -.-> DB2
    C -.-> DB1
    C -.-> DB2
    A -.-> DB1
    D -.-> LS
```

### Bản đồ File & Vai trò:
*   [index.html](index.html): Giao diện Dashboard chính (Hiển thị các card thống kê, biểu đồ tài sản/tỷ trọng, bảng nhật ký lệnh, và định giá xếp hạng mã cổ phiếu).
*   [prices.html](prices.html): Giao diện lưu trữ & phân tích giá (Được chia làm 2 Tab khoa học: Tab Phân tích & Dự báo RRG và Tab Quản lý Dữ liệu Giá).
*   [calculations.html](calculations.html): Giao diện quản lý & cấu hình tham số chỉ báo kỹ thuật, trọng số đánh giá lệnh và thiết lập Backtest.
*   [import-export.html](import-export.html): Giao diện cấu trúc xuất/nhập Excel và JSON để backup toàn bộ dữ liệu.
*   [js/db.js](js/db.js): Wrapper dùng chung để kết nối và thao tác với IndexedDB của sổ lệnh (`trades`), giá (`historical_prices`), và bản sao lưu tự động (`backups`).
*   [css/style.css](css/style.css): Hệ thống CSS variables định hình giao diện Dark/Light theme sang trọng (Glassmorphism).
*   [js/app.js](js/app.js): Điểm khởi chạy (Entry Point) chịu trách nhiệm lắng nghe sự kiện DOMContentLoaded, phối hợp điều hướng view, và quản lý sự kiện tương tác của người dùng.

### Các Modules bổ trợ:
*   [js/modules/config.js](js/modules/config.js): Quản lý cấu hình mặc định, trọng số chấm điểm lệnh, điểm kỷ luật và lưu trữ các biến trạng thái toàn cục.
*   [js/modules/utils.js](js/modules/utils.js): Các hàm tiện ích định dạng tiền tệ, số liệu, định dạng ngày tháng và bộ đổi màu theme sáng/tối.
*   [js/modules/indicators.js](js/modules/indicators.js): Thuật toán cốt lõi tính toán các chỉ báo kỹ thuật tài chính (RSI, SMA, EMA, MACD, Bollinger Bands, ADX, Stochastic).
*   [js/modules/db-price-cache.js](js/modules/db-price-cache.js): Giao tiếp IndexedDB phụ trợ lưu lịch sử giá và parser file Excel/StockHistoryUpdate (Đồng thời hỗ trợ tách biệt cột đóng cửa điều chỉnh để tự động phát hiện sự kiện điều chỉnh giá lịch sử).
*   [js/modules/chart-controller.js](js/modules/chart-controller.js): Quản lý vòng đời và vẽ các biểu đồ tài sản ròng (Equity) và phân bổ tài sản danh mục (Allocation).
*   [js/modules/rrg-controller.js](js/modules/rrg-controller.js): Xử lý toàn bộ logic liên quan đến biểu đồ Relative Rotation Graph, dự báo xu hướng, quét transition vùng, backtesting hiệu suất và tự động chấm điểm lệnh.
*   [js/modules/dashboard-controller.js](js/modules/dashboard-controller.js): Xử lý các phép toán danh mục FIFO, tính giá vốn, lãi lỗ, hiển thị và phân trang các bảng Dashboard chính, bảng Thuế phí, Cổ tức, Rủi ro Danh mục, và **Bộ chỉ số Kỷ luật giao dịch DCI (`renderDisciplineAnalytics`)**.
*   [js/modules/calculations-controller.js](js/modules/calculations-controller.js): Đồng bộ và khởi tạo giao diện tùy chỉnh thông số chỉ báo, trọng số chấm điểm và tham số Backtest.
*   [js/modules/help-controller.js](js/modules/help-controller.js): Quản lý nội dung hướng dẫn sử dụng, giải thích chi tiết phương thức tính toán và ý nghĩa của các chỉ số tài chính, kích hoạt thông qua các nút "?" (Help) đầu mỗi tính năng.

---

## 🗄️ 2. CƠ SỞ DỮ LIỆU VÀ CƠ CHẾ LƯU TRỮ

Hệ thống lưu trữ song song trên 2 Cơ sở dữ liệu IndexedDB độc lập và LocalStorage của trình duyệt:

### A. IndexedDB `StockMasterDB` (Định nghĩa trong `js/db.js`)
*   **Object Store `historical_prices`**: Lưu lịch sử giá của các mã chứng khoán.
    *   *Keypath*: `ticker` (Ví dụ: `HPG`, `VNINDEX`)
    *   *Value*: `{ ticker: String, data: Array, San: String, updatedAt: ISOString }`
*   **Object Store `trades`**: Lưu danh sách lệnh giao dịch theo từng sổ.
    *   *Keypath*: `bookId` (Ví dụ: `default`, `portfolio_2026`)
*   **Object Store `backups`**: Lưu trữ các bản sao lưu tự động cục bộ ngầm (tối đa 5 bản gần nhất).

### B. IndexedDB `StockMasterHistPricesDB` (Định nghĩa trong `js/modules/db-price-cache.js` dòng 7)
*   **Object Store `prices`**: Bộ nhớ đệm tạm thời cho giá lịch sử để tăng tốc độ load RRG và tính toán đánh giá mã chứng khoán.

### C. LocalStorage
*   `scoringWeights` / `disciplineWeights`: Cấu hình điểm số và điểm kỷ luật.
*   `stockMasterBooks`: Danh sách sổ lệnh giao dịch đang hoạt động.
*   `stockMasterTheme`: Trạng thái theme (`light` hoặc `dark`).

---

## 🔄 3. LUỒNG KHỞI TẠO HỆ THỐNG (INITIALIZATION FLOW)

Khi người dùng truy cập trang, trình duyệt thực hiện các bước tuần tự để đồng bộ và hiển thị dữ liệu:

```mermaid
sequenceDiagram
    autonumber
    Browser->>db.js: Tải StockDB (IndexedDB wrapper)
    Browser->>config.js: Tải cấu hình & các biến toàn cục
    Browser->>utils.js: Tải các hàm định dạng & Theme
    Browser->>indicators.js: Tải công thức kỹ thuật
    Browser->>db-price-cache.js: Khởi tạo database lưu trữ giá
    Browser->>chart-controller.js: Đăng ký biểu đồ Chart.js
    Browser->>rrg-controller.js: Đăng ký logic RRG & Backtest
    Browser->>dashboard-controller.js: Tải logic FIFO & Bảng biểu
    Browser->>app.js: Kích hoạt DOMContentLoaded Event
```

---

## 🎯 4. BẢN ĐỒ ĐỊNH VỊ NHANH (CODE POINTERS MAP)

Để chỉnh sửa nhanh các tính năng, hãy tìm tới các file tương ứng:

| Tính năng / Logic | File nguồn | Vai trò chính |
| :--- | :--- | :--- |
| **Cấu hình Trọng số & State** | [js/modules/config.js](js/modules/config.js) | Chứa trọng số mặc định `SCORING_WEIGHTS_DEFAULT`, `DISCIPLINE_WEIGHTS_DEFAULT` và biến điều hướng. |
| **Định dạng Tiền/Ngày/Theme** | [js/modules/utils.js](js/modules/utils.js) | Định dạng tiền tệ VND, ngày tháng, và logic đổi màu theme. |
| **Công thức RSI/MACD/BB/ADX** | [js/modules/indicators.js](js/modules/indicators.js) | Công thức chỉ báo số liệu gốc tăng dần phục vụ tính toán. |
| **IndexedDB Price & Excel Parser** | [js/modules/db-price-cache.js](js/modules/db-price-cache.js) | Parser file excel, đồng bộ lưu trữ IndexedDB của giá, render giao diện chi tiết giá, và điều chỉnh giá (cổ tức/pha loãng). |
| **Tài sản Equity & Allocation Chart**| [js/modules/chart-controller.js](js/modules/chart-controller.js) | Dựng biểu đồ tài sản ròng và cơ cấu cổ phiếu bằng Chart.js. |
| **Biểu đồ RRG & Backtest & Chấm điểm**| [js/modules/rrg-controller.js](js/modules/rrg-controller.js) | Vẽ biểu đồ RRG, Backtesting hiệu suất, Transition Scan và hàm chấm điểm lệnh `generateOrderEvaluationNote`. Tự động đổi mã chuẩn VNINDEX/HNX-INDEX theo sàn giao dịch của mã được nhập. |
| **Logic FIFO Lãi/Lỗ & Phân trang** | [js/modules/dashboard-controller.js](js/modules/dashboard-controller.js) | Tính toán lãi lỗ, kết xuất bảng giao dịch chính, cổ tức, rủi ro và đánh giá xếp hạng `calculateStockRatings` (hiện tại đã tích hợp thêm hệ số điểm Backtest 15đ và Tên chiến thuật khuyến nghị tối ưu nhất). Hệ thống nhận định vị thế tự động được đồng nhất toàn cục qua hàm `analyzeTickerToday`. |
| **Chỉ số Kỷ luật Giao dịch DCI** | [js/modules/dashboard-controller.js](js/modules/dashboard-controller.js) | Phân tích tuân thủ kỷ luật lệnh giao dịch DCI, lãi lỗ kỷ luật vs phá kỷ luật, cảnh báo lỗi cảm xúc thường gặp `renderDisciplineAnalytics`. |
| **Khởi tạo & Event Coordinator** | [js/app.js](js/app.js) | Entry point chính, xử lý submit form, modal popup, các lệnh backup phục hồi và sidebar update. |
| **Phân tích Tâm lý AI Coach** | [js/modules/ai-coach-controller.js](js/modules/ai-coach-controller.js) | [NEW] Phân tích điểm kỷ luật và suy luận lượng hóa các lỗi tâm lý (FOMO, gồng lỗ, chốt non, sai quy mô vốn). |
| **Backtest Chiến thuật Lịch sử**| [js/modules/backtest-controller.js](js/modules/backtest-controller.js) | [NEW] Giả lập kiểm thử 12 chiến thuật kỹ thuật trên dữ liệu giá IndexedDB (đã bổ sung chiến thuật Radar & Đề Xuất Confluence mô phỏng hệ thống khuyến nghị, RRG Leading -> Weakening, RRG Leading -> Lagging, và RRG Improving -> Weakening), hỗ trợ nhập tìm kiếm gợi ý thông minh, quét/khuyến nghị tối ưu toàn danh mục có kèm sắp xếp động, và xuất file báo cáo kết quả quét Excel (.xlsx). |
| **Tương quan Rủi ro danh mục** | [js/modules/risk-controller.js](js/modules/risk-controller.js) | [NEW] Tính ma trận tương quan Pearson giữa các cổ phiếu đang giữ và mã giả định, tính Beta danh mục, Stress-Test giả lập, và ma trận tương quan chéo toàn bộ 130+ mã (hỗ trợ lọc đa mã bằng thẻ chip và tối ưu hóa cỡ chữ hiển thị siêu nén dạng số nguyên). |
| **Điều chỉnh giá (Giá & Sổ)**  | [js/app.js](js/app.js) & [js/modules/db-price-cache.js](js/modules/db-price-cache.js) | Tách biệt hai luồng điều chỉnh giá: `adjustPriceDatabase` cho cơ sở dữ liệu giá lịch sử, và `adjustTradesLog` cho sổ lệnh mua/bán. |
| **Tìm kiếm, Thêm & Sửa giá** | [js/app.js](js/app.js), [js/modules/db-price-cache.js](js/modules/db-price-cache.js) & [prices.html](prices.html) | Bổ sung nút "Thêm giá thủ công", thanh tìm kiếm nhanh, gợi ý autocomplete (datalist) và nút Edit để đổi tên mã/sàn hoặc thêm mới bản ghi giá thủ công trực tiếp vào IndexedDB. |
| **Sắp xếp bảng (Native Sort)** | [js/modules/dashboard-controller.js](js/modules/dashboard-controller.js) | Đồng bộ các biểu tượng chỉ hướng ($\blacktriangle$/$\blacktriangledown$) vào các hàm dựng bảng gốc (Sổ lệnh, Vị thế, Cổ tức, Thuế phí) giúp sắp xếp toán học trên toàn bộ tập dữ liệu gốc trong bộ nhớ thay vì can thiệp DOM tĩnh. |
| **Sao lưu tự động (Auto Backup)** | [js/modules/dashboard-controller.js](js/modules/dashboard-controller.js) | Đã loại bỏ hoàn toàn tính năng tự động sao lưu dự phòng cũng như nút bấm khôi phục tương ứng trên giao diện theo yêu cầu. |

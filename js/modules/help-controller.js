// ===== HELP CONTROLLER MODULE =====
const HELP_CONTENTS = {
    "kpi-summary": {
        title: "Giải thích Bộ Chỉ Số KPI Chính",
        body: `
            <div class="help-section">
                <h4>1. Vốn Đang Đầu Tư (Current Invested)</h4>
                <p>Tổng số vốn thực tế đang giải ngân vào các cổ phiếu trong danh mục hiện tại.</p>
                <p class="formula">Công thức: Vốn đầu tư = ∑ (Khối lượng nắm giữ × Giá vốn trung bình × 1000)</p>
                <p><i>Lưu ý: Nhân với 1000 do giá khớp trên thị trường Việt Nam được tính theo đơn vị nghìn đồng.</i></p>
                
                <h4>2. Tổng Lợi Nhuận & RoC % (Return on Capital)</h4>
                <p>Tổng hiệu suất sinh lời của sổ lệnh, bao gồm cả lợi nhuận đã chốt thực tế (Realized) và lợi nhuận tạm tính trên giấy (Unrealized PnL).</p>
                <p class="formula">RoC % = (Tổng Lợi Nhuận / Vốn nạp vào đầu tư của sổ) × 100%</p>
                <p><b>Lý thuyết hiệu quả sử dụng vốn:</b> Đo lường tỷ suất sinh lời thực tế trên số vốn bạn nạp vào tài khoản, thay vì tính trên giá trị tài sản ròng dao động.</p>
                
                <h4>3. Hệ Số Lợi Nhuận (Profit Factor)</h4>
                <p>Chỉ số tối thượng đo lường chất lượng hệ thống giao dịch theo lý thuyết thống kê của Van Tharp.</p>
                <p class="formula">Profit Factor = Tổng Lãi (lệnh thắng) / |Tổng Lỗ (lệnh thua)|</p>
                <ul>
                    <li><b>PF &ge; 2.0 (Xuất sắc):</b> Hệ thống có lợi thế cạnh tranh cực mạnh.</li>
                    <li><b>PF 1.5 - 2.0 (Tốt):</b> Hệ thống sinh lời bền vững.</li>
                    <li><b>PF 1.0 - 1.5 (Hợp lý):</b> Hệ thống đang cận biên hòa vốn.</li>
                    <li><b>PF &lt; 1.0 (Yếu):</b> Hệ thống đang bào mòn vốn, cần cơ cấu lại.</li>
                </ul>

                <h4>4. Lãi / Lỗ Lớn Nhất (Single Max Win/Loss)</h4>
                <p>Khoản lợi nhuận hoặc thua lỗ lớn nhất trên <b>một lệnh bán đơn lẻ</b> đã chốt hoàn tất (đo lường bằng giá trị tiền tệ thực tế).</p>
                
                <h4>5. Tỷ Lệ Thắng (Win Rate)</h4>
                <p>Tỷ lệ phần trăm số thương vụ đóng vị thế hoàn toàn (Round-trip Deal) mang lại lợi nhuận dương.</p>
                <p class="formula">Công thức: (Số vòng đời giao dịch có lãi / Tổng số vòng đời giao dịch) × 100%</p>
            </div>
        `
    },
    "intel-kpis": {
        title: "Bộ Chỉ Số Trí Tuệ & Chiến Thuật Giao Dịch",
        body: `
            <div class="help-section">
                <h4>1. Chỉ Số Tuân Thủ Kỷ Luật (DCI - Discipline Compliance Index)</h4>
                <p>Chỉ số đánh giá mức độ tuân thủ kế hoạch giao dịch dựa trên điểm số chấm điểm các lệnh.</p>
                <p class="formula">Công thức: DCI % = (Số lệnh đạt kỷ luật / Tổng số lệnh đã chấm điểm) × 100%</p>
                <ul>
                    <li><b>Lệnh kỷ luật:</b> Là lệnh có phần Ghi chú chứa chuỗi <i>"Chấm điểm lệnh: [Điểm] / 100"</i> với số điểm <b>đạt từ 70 trở lên</b>.</li>
                    <li><b>Lỗi tâm lý (tự động nhận diện):</b> Quét trường Ghi chú tìm các từ khóa:
                        <br>- <b>FOMO:</b> <i>fomo, hưng phấn, mua đuổi</i>.
                        <br>- <b>Trễ Stoploss:</b> <i>cắt lỗ muộn, trễ stoploss, gồng lỗ</i>.
                        <br>- <b>Chốt non:</b> <i>chốt non, bán quá sớm, tiếc nuối</i>.
                        <br>- <b>Sai quy mô:</b> <i>quá quy mô, margin quá cao, tỷ trọng lớn</i>.
                    </li>
                </ul>
                
                <h4>2. Hệ Số Lợi Nhuận (Profit Factor)</h4>
                <p>Đo lường tính hiệu quả tổng thể của chiến thuật: mỗi đồng vốn mất đi do cắt lỗ mang lại bao nhiêu đồng lợi nhuận.</p>
                <p class="formula">Profit Factor = Tổng lợi nhuận các lệnh thắng / |Tổng thua lỗ các lệnh thua|</p>
                <ul>
                    <li><b>&ge; 2.0 (Xuất sắc):</b> Lợi thế giao dịch vượt trội.</li>
                    <li><b>1.5 - 2.0 (Tốt):</b> Hệ thống sinh lời ổn định lâu dài.</li>
                    <li><b>1.0 - 1.5 (Cận biên):</b> Cần cải thiện điểm vào hoặc phương pháp quản trị rủi ro.</li>
                    <li><b>&lt; 1.0 (Yếu):</b> Đang thua lỗ ròng, cần cơ cấu lại chiến thuật ngay lập tức.</li>
                </ul>

                <h4>3. Tỷ Lệ Win/Loss Ratio</h4>
                <p>Tỷ lệ tương quan giữa quy mô trung bình của lệnh thắng so với lệnh thua.</p>
                <p class="formula">Win/Loss Ratio = Lợi nhuận trung bình lệnh thắng / Thua lỗ trung bình lệnh thua</p>
                <p><i>Ví dụ: Tỷ lệ 2.0 nghĩa là trung bình mỗi lệnh thắng bạn lãi gấp đôi số tiền trung bình bị mất ở mỗi lệnh thua. Tỷ lệ này kết hợp với tỷ lệ thắng (Win Rate) để tạo ra Lợi thế kỳ vọng dương (Positive Expectancy).</i></p>

                <h4>4. Tốc Độ Tăng Trưởng Kelly Đề Xuất</h4>
                <p>Tỷ trọng đi vốn tối ưu của danh mục giải ngân nhằm mục tiêu tối đa hóa tốc độ tăng trưởng kép dài hạn của tài sản dựa trên số liệu hiệu quả giao dịch lịch sử của riêng bạn.</p>
                <p><b>Lưu ý:</b> Hệ thống tự động áp dụng Half-Kelly và trần an toàn khống chế tối đa vị thế ở mức 25% để triệt tiêu các rủi ro sụt giảm tài sản cực đoan.</p>
            </div>
        `
    },
    "asset-charts": {
        title: "Biểu Đồ Tài Sản (Equity Curve) & Đi Tiền",
        body: `
            <div class="help-section">
                <h4>1. Đường Tài Sản Ròng (Equity Curve)</h4>
                <p>Biểu thị đường cong tăng trưởng lợi nhuận cộng dồn của tài khoản qua từng mốc thời gian.</p>
                <p><b>Lý thuyết:</b> Một nhà giao dịch chuyên nghiệp hướng tới một đường Equity Curve đi lên mượt mà từ góc dưới bên trái lên góc trên bên phải với các nhịp sụt giảm tài sản (drawdowns) nông và ngắn.</p>
                
                <h4>2. Đường Vốn Giải Ngân (Invested Capital Curve)</h4>
                <p>Biểu thị số tiền mặt thực tế đang nằm trong cổ phiếu tại từng thời điểm.</p>
                <p><b>Ý nghĩa thực chiến:</b> Giúp đối chiếu mức độ tích cực giao dịch của bạn với xu hướng thị trường. Bạn nên nâng đường giải ngân lên cao khi thị trường Uptrend và hạ thấp về sát 0 khi thị trường Downtrend.</p>
            </div>
        `
    },
    "asset-allocation": {
        title: "Cơ Cấu Danh Mục & Phân Bổ Tỷ Trọng",
        body: `
            <div class="help-section">
                <h4>1. Tỷ Trọng Phân Bổ Tối Ưu</h4>
                <p>Biểu đồ tròn thể hiện phân bổ vốn thực tế của bạn trên từng mã cổ phiếu.</p>
                <p><b>Nguyên tắc đa dạng hóa danh mục:</b> Theo lý thuyết quản trị danh mục hiện đại:</p>
                <ul>
                    <li>Không nên nắm giữ quá 5-6 mã cổ phiếu cùng lúc đối với tài khoản cá nhân thông thường.</li>
                    <li>Mỗi vị thế mua mới tối ưu chỉ nên chiếm từ <b>10% - 20%</b> tổng quy mô tài sản để cân bằng giữa đà tăng trưởng và rủi ro sụt giảm đột ngột.</li>
                </ul>
            </div>
        `
    },
    "dci-discipline": {
        title: "Chỉ Số Kỷ Luật DCI & Phân Tích Hành Vi",
        body: `
            <div class="help-section">
                <h4>1. Chỉ Số Tuân Thủ Kỷ Luật DCI (Discipline Compliance Index)</h4>
                <p>Đo lường mức độ tuân thủ kỷ luật dừng lỗ, chốt lời và kiểm soát cảm xúc của bạn dựa trên điểm số chấm điểm các lệnh.</p>
                <p class="formula">Công thức: DCI % = (Số lệnh đạt kỷ luật (&ge; 70 điểm) / Tổng số lệnh đã chấm điểm) × 100%</p>
                <ul>
                    <li><b>Lệnh đạt kỷ luật:</b> Là lệnh đã được chấm điểm từ <b>70/100 trở lên</b> trong phần Ghi chú.</li>
                    <li><b>DCI &ge; 80%:</b> Kỷ luật Thép. Giao dịch nhất quán.</li>
                    <li><b>DCI 50% - 80%:</b> Khá. Vẫn còn vài lệnh vi phạm nhỏ.</li>
                    <li><b>DCI &lt; 50%:</b> Giao dịch theo cảm xúc, rủi ro cao.</li>
                </ul>

                <h4>2. Thời Gian Nắm Giữ Trung Bình (Avg Holding Days)</h4>
                <p>Thời gian giữ trung bình của lệnh thắng (Gồng Lãi) so với lệnh thua (Gồng Lỗ).</p>
                <p><b>Thuyết Tâm Lý Tài Chính (Loss Aversion):</b> Nếu ngày gồng lỗ lớn hơn nhiều ngày gồng lãi, bạn đang bị mắc bẫy tâm lý "Ghét thua lỗ", ôm chặt cổ phiếu giảm giá với hy vọng về bờ nhưng lại chốt non siêu cổ phiếu quá nhanh.</p>
            </div>
        `
    },
    "open-positions": {
        title: "Bảng Vị Thế Đang Mở (Open Positions)",
        body: `
            <div class="help-section">
                <h4>1. Giá Vốn Trung Bình (FIFO Cost Basis)</h4>
                <p>Giá vốn trung bình của lượng cổ phiếu còn lại được tính chính xác bằng phương pháp FIFO (First In, First Out). Các lô mua trước đó đã bị bán bớt sẽ hoàn toàn bị loại bỏ khỏi trung bình giá.</p>
                
                <h4>2. Lãi / Lỗ Tạm Tính (Unrealized PnL)</h4>
                <p>Lợi nhuận hoặc thua lỗ tạm tính trên giấy dựa trên giá thị trường hiện tại.</p>
                <p class="formula">PnL = (Giá hiện tại - Giá vốn FIFO) × Khối lượng × 1000</p>
            </div>
        `
    },
    "trade-history": {
        title: "Nhật Ký Giao Dịch & Chấm Điểm Lệnh",
        body: `
            <div class="help-section">
                <h4>1. Lợi Nhuận Thực Tế (Realized PnL)</h4>
                <p>Số tiền lãi/lỗ thực tế đã khóa lại sau khi thực hiện lệnh Bán khớp hoàn toàn hoặc một phần với các lô mua trước đó.</p>
                
                <h4>2. Chấm điểm lệnh trong ghi chú</h4>
                <p>Cú pháp để AI đọc hiểu và phân tích kỷ luật trong ghi chú lệnh:</p>
                <p class="formula">[Chấm điểm lệnh: X/100đ (Các lỗi phạt/thưởng)]</p>
            </div>
        `
    },
    "scoring-weights": {
        title: "Cấu hình Chấm Điểm Lệnh & Kỷ Luật",
        body: `
            <div class="help-section">
                <h4>1. Điểm kỹ thuật (Tối đa 100đ)</h4>
                <p>Đánh giá độ tin cậy của điểm mua dựa trên 5 tiêu chuẩn kỹ thuật phân tích xu hướng:</p>
                <ul>
                    <li><b>Xu hướng VN-Index (10đ):</b> Thuận gió xu hướng chung khi VN-Index trên MA20 và MA50.</li>
                    <li><b>RRG & Sức mạnh RS (25đ):</b> Cổ phiếu dẫn dắt thuộc vùng Leading (Dẫn dắt) hoặc Improving (Tích lũy tăng mạnh).</li>
                    <li><b>Đột phá khối lượng (20đ):</b> Dòng tiền lớn tham gia xác nhận (Vol > 1.5x trung bình 20 phiên).</li>
                    <li><b>Vị trí so với nền MA (20đ):</b> Điểm mua an toàn gần EMA9/21, tránh mua đuổi (pullback tốt).</li>
                    <li><b>Biên độ R:R và ATR (25đ):</b> Tỷ lệ lợi nhuận/rủi ro tối ưu (khoảng cách Stop-loss theo ATR < 7%).</li>
                </ul>

                <h4>2. Điểm Thưởng / Phạt Kỷ Luật (DCI Modifiers)</h4>
                <p>Tác động trực tiếp vào tổng điểm của lệnh để đo lường độ kỷ luật giao dịch thực tế:</p>
                <ul>
                    <li><b>Cắt lỗ tuyệt đối (+20đ):</b> Thưởng khi tuân thủ cắt lỗ đúng kỷ luật để bảo vệ tài khoản.</li>
                    <li><b>Quản trị vốn (+15đ):</b> Giải ngân chia làm nhiều phần (Kim tự tháp) để tối ưu vị thế.</li>
                    <li><b>Chốt lời chủ động (+10đ):</b> Thực hiện chia nhỏ chốt lời từng phần (Scaling out) khi đạt kỳ vọng.</li>
                    <li><b>Gồng lỗ / Xóa Stop-loss (-40đ):</b> Phạt cực nặng khi cố chấp gục lệnh âm hoặc hủy dừng lỗ tự động.</li>
                    <li><b>FOMO / Mua đuổi (-20đ):</b> Phạt khi mua đuổi giá quá cao (> 5% từ nền hoặc đu trần).</li>
                    <li><b>Nhồi trung bình giá xuống (-30đ):</b> Phạt nặng khi cố trung bình giá giảm (nhồi thêm vị thế thua lỗ).</li>
                </ul>
            </div>
        `
    },
    "risk-analysis": {
        title: "Phân Tích Tương Quan & Stress-Test Rủi Ro Danh Mục",
        body: `
            <div class="help-section">
                <h4>1. Ma Trận Tương Quan Pearson (Pearson Correlation Matrix)</h4>
                <p>Đo lường mức độ đồng biến động giá giữa các cổ phiếu đang nắm giữ thực tế trong danh mục của bạn dựa trên <b>30 phiên giao dịch gần nhất</b>.</p>
                <p class="formula">Hệ số tương quan (r) dao động từ -1.00 đến +1.00</p>
                <ul>
                    <li><b>r &ge; 0.70 (Vùng Màu Đỏ):</b> Tương quan đồng biến rất mạnh. Hai cổ phiếu gần như luôn tăng/giảm cùng nhau. Việc giữ quá nhiều mã thuộc nhóm này sẽ mất đi tác dụng phân tán rủi ro (đa dạng hóa).</li>
                    <li><b>0.30 &le; r &lt; 0.70 (Vùng Màu Cam/Vàng):</b> Tương quan trung bình đến tương đối mạnh. Thường thấy ở các mã trong cùng một nhóm ngành.</li>
                    <li><b>-0.30 &lt; r &lt; 0.30 (Vùng Màu Trắng/Đen):</b> Không tương quan. Đây là vùng đa dạng hóa lý tưởng để bảo vệ tài khoản khi thị trường có biến động mạnh.</li>
                    <li><b>r &le; -0.30:</b> Tương quan nghịch biến. Một mã tăng thì mã kia thường giảm, có thể dùng để phòng vệ danh mục (Hedging).</li>
                </ul>

                <h4>2. Hệ Số Beta Danh Mục (Portfolio Beta)</h4>
                <p>Hệ số đo lường độ nhạy cảm và mức độ biến động của toàn bộ danh mục của bạn so với chỉ số thị trường chung (VNINDEX).</p>
                <ul>
                    <li><b>Beta &gt; 1.0 (Tấn công):</b> Danh mục biến động mạnh hơn VNINDEX (VNINDEX tăng 1% thì danh mục tăng > 1%, và ngược lại).</li>
                    <li><b>Beta = 1.0 (Cân bằng):</b> Biến động đồng pha và cùng biên độ với thị trường chung.</li>
                    <li><b>0 &lt; Beta &lt; 1.0 (Phòng thủ):</b> Danh mục ít nhạy cảm và biến động nhẹ nhàng hơn VNINDEX.</li>
                </ul>

                <h4>3. Khuyến Nghị Stress-Test</h4>
                <p>Giả định các kịch bản thị trường sụt giảm mạnh (Stress-test) để ước tính mức độ tổn thất giả lập dựa trên tích số của tỷ trọng đi vốn thực tế và hệ số Beta của từng mã cổ phiếu.</p>
            </div>
        `
    },
    "rrg-concept": {
        title: "Biểu đồ Relative Rotation Graph (RRG)",
        body: `
            <div class="help-section">
                <h4>1. Lý thuyết Xoay Chiều Sức Mạnh RRG</h4>
                <p>RRG được phát triển bởi Julius de Kempenaer, sử dụng 2 trục số liệu chính so với Benchmark (VNINDEX):</p>
                <ul>
                    <li><b>Trục X (RS-Ratio):</b> Đo lường sức mạnh tương đối dài hạn của cổ phiếu.</li>
                    <li><b>Trục Y (RS-Momentum):</b> Đo lường đà tăng trưởng (momentum) ngắn hạn của sức mạnh tương đối đó.</li>
                </ul>

                <h4>2. Ý nghĩa 4 Vùng Xoay Chiều</h4>
                <ul>
                    <li><b style="color: #10b981;">Leading (Dẫn dắt):</b> RS-Ratio &ge; 100, RS-Momentum &ge; 100. Cổ phiếu mạnh nhất thị trường.</li>
                    <li><b style="color: #06b6d4;">Weakening (Suy yếu):</b> RS-Ratio &ge; 100, RS-Momentum < 100. Sức mạnh giữ được nhưng đà tăng yếu dần.</li>
                    <li><b style="color: #ef4444;">Lagging (Tụt hậu):</b> RS-Ratio < 100, RS-Momentum < 100. Cổ phiếu yếu nhất, dòng tiền rút ra.</li>
                    <li><b style="color: #f59e0b;">Improving (Cải thiện):</b> RS-Ratio < 100, RS-Momentum &ge; 100. Cổ phiếu đang tạo đáy và phục hồi đà tăng sớm.</li>
                </ul>
            </div>
        `
    },
    "rrg-backtest": {
        title: "Backtest Chiến Thuật RRG",
        body: `
            <div class="help-section">
                <h4>1. Quy Tắc Giao Dịch Mô Phỏng</h4>
                <p>Chiến thuật RRG tự động kiểm thử lịch sử dựa trên nguyên tắc dòng tiền xoay vòng:</p>
                <ul>
                    <li><b>Điểm Mua (Buy Trigger):</b> Khi cổ phiếu dịch chuyển từ vùng Lagging sang vùng <b>Improving</b> hoặc dịch chuyển trực tiếp vào vùng <b>Leading</b>.</li>
                    <li><b>Điểm Bán (Sell Trigger):</b> Khi cổ phiếu suy yếu rơi xuống vùng <b>Lagging</b>.</li>
                </ul>
                
                <h4>2. Các Chỉ Số Backtest</h4>
                <ul>
                    <li><b>Net Profit:</b> Tổng phần trăm lợi nhuận thu được sau khi kết thúc chuỗi lệnh backtest.</li>
                    <li><b>Win Rate:</b> Số thương vụ mô phỏng có lãi chia cho tổng số thương vụ.</li>
                    <li><b>Outperformance:</b> Mức chênh lệch lợi nhuận của chiến thuật so với việc chỉ nắm giữ Benchmark (Buy & Hold VNINDEX).</li>
                </ul>
            </div>
        `
    },
    "rrg-scanning": {
        title: "Quét Hội Tụ Dòng Tiền RRG",
        body: `
            <div class="help-section">
                <h4>1. Nguyên Lý Quét Hội Tụ (RRG Convergence Scan)</h4>
                <p>Hệ thống tự động lọc tìm các mã cổ phiếu đang chuẩn bị có nhịp xoay chiều tích cực nhất trên biểu đồ RRG:</p>
                <ul>
                    <li>Góc xoay hướng lên góc 1 giờ hoặc 2 giờ (hướng về vùng Leading).</li>
                    <li>Gia tăng mạnh mẽ ở trục RS-Momentum trong khi RS-Ratio bắt đầu co cụm siết chặt.</li>
                </ul>
            </div>
        `
    },
    "price-db": {
        title: "Quản Lý Dữ Liệu Giá & Tự Động Điều Chỉnh Giá",
        body: `
            <div class="help-section">
                <h4>1. Tự Động Phát Hiện Điều Chỉnh Giá (Price Adjustments)</h4>
                <p>Khi import dữ liệu giá mới, thuật toán tự động quét đối chiếu giá lịch sử của CSDL hiện có với tệp import để tìm độ lệch tỷ lệ &gt; 1%:</p>
                <p class="formula">Tỷ lệ thay đổi = (Giá đóng cửa tệp import / Giá đóng cửa CSDL cũ)</p>
                <p>Nếu tỷ lệ này lệch đồng loạt trước một ngày cụ thể, hệ thống tự động xác nhận mã này vừa trải qua sự kiện chia tách cổ phiếu hoặc cổ tức tiền mặt.</p>

                <h4>2. Tính Toán Điều Chỉnh Giá Hồi Tố</h4>
                <ul>
                    <li><b>Cổ tức tiền mặt:</b> Giá điều chỉnh = Giá cũ - Số tiền cổ tức.</li>
                    <li><b>Cổ tức cổ phiếu/Tách thưởng:</b> Giá điều chỉnh = Giá cũ / (1 + Tỷ lệ nhận); Khối lượng điều chỉnh = Khối lượng cũ × (1 + Tỷ lệ nhận).</li>
                </ul>
            </div>
        `
    },
    "ai-coach": {
        title: "AI Trading Coach & Chẩn Đoán Hành Vi",
        body: `
            <div class="help-section">
                <h4>1. Radar Tâm Lý Giao Dịch</h4>
                <p>Phân tích dữ liệu nhật ký lệnh của bạn để phát hiện 4 sai lệch hành vi phổ biến trong tài chính học:</p>
                <ul>
                    <li><b>FOMO Index:</b> Đo mức độ mua đuổi giá xa nền EMA.</li>
                    <li><b>Loss Aversion (Ghét thua lỗ):</b> Đo mức độ gồng lỗ sâu hoặc hủy bỏ lệnh dừng lỗ.</li>
                    <li><b>Early Exit (Chốt non):</b> Đo mức độ bán non cổ phiếu vừa bứt phá khi chưa đạt mục tiêu tối thiểu.</li>
                    <li><b>Size Bias (Sai quy mô):</b> Đo mức độ đi lệnh sai lệch so với chỉ định an toàn vốn Kelly.</li>
                </ul>
            </div>
        `
    },
    "technical-convergence": {
        title: "Radar Hội Tụ Kỹ Thuật (Convergence Radar)",
        body: `
            <div class="help-section">
                <h4>1. Chỉ Số Hội Tụ Kỹ Thuật TIR (Technical Indicator Rating)</h4>
                <p>Chấm điểm sức mạnh kỹ thuật của cổ phiếu dựa trên sự hội tụ đồng thời của các bộ lọc xu hướng:</p>
                <ul>
                    <li><b>RSI ở vùng hỗ trợ:</b> RSI nằm trong khoảng 40 - 60 (không quá bán, không quá mua, đang tích lũy lực tăng).</li>
                    <li><b>Đường xu hướng MA:</b> Giá đóng cửa nằm trên EMA50 (xác nhận xu hướng tăng trung hạn).</li>
                    <li><b>Bollinger Bands Squeeze (Nút cổ chai):</b> BB Width hẹp (thể hiện biến động co thắt tối đa, báo hiệu sắp có biến động giá cực mạnh tiếp theo).</li>
                </ul>
            </div>
        `
    },
    "kelly-sizing": {
        title: "Quản Lý Vốn & Công Thức Kelly Sizing",
        body: `
            <div class="help-section">
                <h4>1. Công thức Kelly Sizing nguyên bản</h4>
                <p>Tính toán quy mô đi vốn tối ưu dựa trên xác suất thắng và tỷ lệ lãi/lỗ lịch sử để cực đại hóa tài sản dài hạn.</p>
                <p class="formula">Công thức: K% = W - (1 - W) / R</p>
                <p>Trong đó: <b>W</b> là Tỷ lệ thắng (Win Rate), <b>R</b> là Tỷ lệ Lãi TB / Lỗ TB (Risk/Reward Ratio).</p>

                <h4>2. Half-Kelly & Trần An Toàn 25%</h4>
                <p>Để bảo toàn vốn thực chiến trước các biến động cực đoan của thị trường, hệ thống áp dụng các quy chuẩn quản lý rủi ro nâng cao:</p>
                <ul>
                    <li><b>Half-Kelly (50% Kelly):</b> Chỉ giải ngân một nửa quy mô tính toán của Kelly để giảm thiểu tối đa biến động sụt giảm tài sản (drawdown).</li>
                    <li><b>Trần khống chế 25%:</b> Tuyệt đối không đề xuất quy mô quá 25% tài sản cho một vị thế đơn lẻ, đảm bảo an toàn tuyệt đối trước các sự kiện bất khả kháng (Black Swan).</li>
                </ul>
            </div>
        `
    },
    "today-recommendations": {
        title: "Top Đề Xuất Hôm Nay - Cơ Chế Hoạt Động",
        body: `
            <div class="help-section">
                <h4>1. Điểm Sức Mạnh Kỹ Thuật (TIR Score)</h4>
                <p>Điểm số sức mạnh kỹ thuật (từ 0 đến 100) được tính toán tự động dựa trên mức độ hội tụ của các chỉ báo chính:</p>
                <ul>
                    <li><b>Đồ thị RRG (Relative Rotation Graph):</b> Trạng thái góc xoay dòng tiền (Leading, Improving, Weakening, Lagging).</li>
                    <li><b>Động lượng RSI & MACD:</b> Xác nhận vị thế mua tích lũy tốt và động lượng xu hướng tăng.</li>
                    <li><b>Độ dốc EMA:</b> Xu hướng đường trung bình động ngắn và trung hạn.</li>
                </ul>

                <h4>2. Cơ Chế Quét & Chọn Chiến Thuật Tối Ưu</h4>
                <p>Hệ thống tự động chạy thử nghiệm (Backtest) trên toàn bộ dữ liệu lịch sử giá của từng mã cổ phiếu để đối chiếu hiệu quả của 8 chiến thuật giao dịch:</p>
                <ul>
                    <li><b>Hiệu suất lịch sử tốt nhất:</b> Hệ thống so sánh mức tỷ suất sinh lời (%) của từng chiến thuật trên mã đó.</li>
                    <li><b>Số lượng lệnh tin cậy:</b> Đảm bảo số lệnh đã thực hiện trong quá khứ đủ lớn để chiến thuật đạt độ ổn định về mặt thống kê.</li>
                    <li><b>Ánh xạ Chiến thuật:</b> Chọn ra chiến thuật có <i>Chỉ số Hiệu quả (Efficiency Score)</i> cao nhất làm chiến thuật khuyến nghị mặc định cho mã đó.</li>
                </ul>

                <h4>3. Hướng Dẫn Nút "Áp dụng & Vẽ biểu đồ"</h4>
                <ul>
                    <li>Nhấp nút này để đồng bộ hóa nhanh cấu hình bộ lọc lên biểu đồ kỹ thuật chính.</li>
                    <li>Hệ thống sẽ tự động chuyển sang chiến thuật đề xuất tương ứng trong Trình Backtester bên dưới để bạn quan sát trực quan lịch sử điểm mua/bán và các chỉ số chi tiết.</li>
                </ul>
            </div>
        `
    },
    "holdings-recommendations": {
        title: "Khuyến Nghị Vị Thế Đang Giữ",
        body: `
            <div class="help-section">
                <h4>1. Tối Ưu Hóa Riêng Biệt Cho Từng Vị Thế</h4>
                <p>Hệ thống quét trực tiếp danh sách các cổ phiếu bạn đang nắm giữ thực tế trong Danh mục sổ lệnh hiện hành và tìm kiếm chiến thuật có lịch sử chiến thắng tối ưu nhất cho riêng từng mã đó.</p>

                <h4>2. Mục Tiêu Khuyến Nghị</h4>
                <ul>
                    <li><b>Quản lý rủi ro thực chiến:</b> Đưa ra cảnh báo chốt lời hoặc cắt lỗ chủ động tương ứng với đặc tính biến động của mã cổ phiếu đó trong lịch sử (Ví dụ: chốt lời +15% đối với các mã Vol Surge đầu cơ hoặc nắm giữ dài hơn theo xu hướng EMA).</li>
                    <li><b>Tối ưu hóa thời điểm ra quyết định:</b> Giúp nhà đầu tư tránh tình trạng bán non hoặc giữ quá lâu một cổ phiếu khi đặc tính của nó phù hợp với một chiến thuật khác.</li>
                </ul>
            </div>
        `
    },
    "backtest-strategies": {
        title: "Điều Kiện Vào/Ra Lệnh 9 Chiến Thuật Backtest",
        body: `
            <div class="help-section">
                <h4>1. Radar & Đề Xuất Confluence (Hệ thống khuyến nghị)</h4>
                <p style="font-size:0.75rem; color:var(--text-secondary); margin-bottom: 10px;">
                    Chiến thuật này mô phỏng cơ chế của bộ công cụ **Radar Chiến Thuật** trên trang chính. Hệ thống kết hợp phân tích <b>Sức mạnh tương đối (RRG)</b> đại diện cho vĩ mô/ngành với <b>Các tín hiệu động lượng tuyệt đối (RSI, MACD, Bollinger Bands)</b> của cổ phiếu để tối ưu hóa xác suất chiến thắng và giảm thiểu rủi ro mua đuổi đỉnh.
                </p>
                <div style="background: rgba(255,255,255,0.02); padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border-color); margin-bottom: 10px; font-size: 0.72rem;">
                    <strong style="color:var(--accent-color);">Các Chỉ Số Cấu Thành:</strong>
                    <ul style="margin: 4px 0 0; padding-left: 14px;">
                        <li><b>RSI (Relative Strength Index):</b> Xác định trạng thái quá mua/quá bán ngắn hạn.</li>
                        <li><b>MACD (Moving Average Convergence Divergence):</b> \(MACD = EMA(12) - EMA(26)\) so sánh với \(Signal = EMA(MACD, 9)\) để lọc xu hướng động lượng.</li>
                        <li><b>Bollinger Bands (BB):</b> Kênh giá độ lệch chuẩn. Tỷ lệ vị trí tương đối:
                            \[PosRatio = \frac{Price - Band_{Lower}}{Band_{Upper} - Band_{Lower}}\]
                            \(PosRatio \le 0.30\) nghĩa là giá tiệm cận dải dưới (vùng mua), và \(PosRatio \ge 0.75\) tiệm cận dải trên (vùng bán).
                        </li>
                        <li><b>RRG (Relative Rotation Graph):</b> Phân tích dựa trên 2 trục RS-Ratio (sức mạnh giá tương đối) và RS-Momentum (động lượng thay đổi sức mạnh).</li>
                    </ul>
                </div>
                <ul>
                    <li><b>Mua (Long):</b> Kích hoạt lệnh mua khi thỏa mãn 1 trong 3 điều kiện sau:
                        <ul style="margin-top: 4px; padding-left: 14px; list-style-type: square;">
                            <li><b>Kịch bản 1 (Quá bán cực đại):</b> Chỉ số \(RSI < 30\). Cơ hội gom cổ phiếu giá chiết khấu mạnh.</li>
                            <li><b>Kịch bản 2 (Thu hút dòng tiền vĩ mô + Kỹ thuật bổ trợ):</b> Cổ phiếu nằm trong vùng RRG <b>Leading</b> (Dẫn dắt) hoặc <b>Improving</b> (Tích lũy tăng trưởng) VÀ có ít nhất 1 tín hiệu kỹ thuật ủng hộ:
                                <ul style="margin: 2px 0; padding-left: 12px;">
                                    <li>MACD đang nằm trên đường Tín hiệu (\(MACD > Signal\)).</li>
                                    <li>Hoặc vị trí giá nằm sát biên dưới Bollinger Bands (\(PosRatio \le 0.30\)).</li>
                                </ul>
                            </li>
                            <li><b>Kịch bản 3 (Đồng thuận kỹ thuật mạnh mẽ):</b> Có từ 2 tín hiệu kỹ thuật trở lên cùng xác nhận xu hướng tăng (\(bullConfirm \ge 2\)) độc lập với vị thế RRG.</li>
                        </ul>
                    </li>
                    <li><b>Bán (Exit):</b> Kích hoạt lệnh bán để chốt lời hoặc cắt lỗ khi xảy ra 1 trong các kịch bản sau:
                        <ul style="margin-top: 4px; padding-left: 14px; list-style-type: square;">
                            <li><b>Kịch bản 1 (Quá mua cực đại):</b> Chỉ số \(RSI > 70\). Chủ động chốt lời bảo vệ thành quả.</li>
                            <li><b>Kịch bản 2 (Dòng tiền suy thoái):</b> Cổ phiếu rơi vào vùng RRG <b>Lagging</b> (Tụt hậu yếu nhất thị trường).</li>
                            <li><b>Kịch bản 3 (Đồng thuận đảo chiều giảm):</b> Hội tụ từ 2 tín hiệu kỹ thuật báo bán cùng lúc (\(bearConfirm \ge 2\)):
                                <ul style="margin: 2px 0; padding-left: 12px;">
                                    <li>MACD cắt dưới đường Tín hiệu (\(MACD < Signal\)).</li>
                                    <li>Và vị trí giá tiệm cận biên trên Bollinger Bands (\(PosRatio \ge 0.75\)).</li>
                                </ul>
                            </li>
                            <li><b>Kịch bản 4 (Cắt lỗ kỷ luật):</b> Giá giảm xuống dưới biên độ an toàn \(\le -7\%\) kể từ điểm mua gốc (Tối ưu hóa quản trị rủi ro vốn trong mọi tình huống).</li>
                        </ul>
                    </li>
                </ul>

                <h4>2. RSI Pullback (Hỗ trợ động)</h4>
                <ul>
                    <li><b>Mua (Long):</b> Khi chỉ báo RSI(14) rơi xuống vùng quá bán $\\le 40$ (vùng hỗ trợ động).</li>
                    <li><b>Bán (Exit):</b> Khi chỉ báo RSI(14) phục hồi và chạm ngưỡng quá mua $\\ge 65$.</li>
                </ul>

                <h4>3. Volume Surge (Điểm nổ Vol)</h4>
                <ul>
                    <li><b>Mua (Long):</b> Khối lượng giao dịch bùng nổ đột biến gấp $\\ge 1.5$ lần so với trung bình 20 phiên trước đó.</li>
                    <li><b>Bán (Exit):</b> Nắm giữ tối đa 10 ngày hoặc tự động cắt lỗ khi giá giảm quá $-7\\%$ so với giá mua.</li>
                </ul>

                <h4>4. MACD Golden Cross (Động lượng)</h4>
                <ul>
                    <li><b>Mua (Long):</b> Khi đường MACD cắt lên trên đường Tín hiệu (Signal Line) - Giao cắt vàng báo hiệu đà tăng trở lại.</li>
                    <li><b>Bán (Exit):</b> Khi đường MACD cắt xuống dưới đường Tín hiệu - Báo hiệu đà giảm bắt đầu.</li>
                </ul>

                <h4>5. EMA9/EMA21 Cross (Xu hướng)</h4>
                <ul>
                    <li><b>Mua (Long):</b> Đường EMA9 (ngắn hạn) cắt lên trên đường EMA21 (trung hạn) - Xu hướng tăng được xác lập.</li>
                    <li><b>Bán (Exit):</b> Đường EMA9 cắt xuống dưới đường EMA21 - Xu hướng tăng kết thúc.</li>
                </ul>

                <h4>6. RRG+RSI+Vol Confluence (Chiến thuật Tự chọn)</h4>
                <ul>
                    <li><b>Mua (Long):</b> Hội tụ 3 điều kiện: Cổ phiếu nằm trong vùng <b>Leading/Improving</b> của đồ thị RRG + RSI nằm trong vùng tích lũy tốt (45 đến 65) + Khối lượng bùng nổ gấp $\\ge 1.3$ lần trung bình 20 phiên.</li>
                    <li><b>Bán (Exit):</b> Cổ phiếu rơi vào vùng <b>Lagging</b> của đồ thị RRG hoặc RSI gãy xuống dưới 40.</li>
                </ul>

                <h4>7. Bollinger Bands Mean Reversion (Đảo chiều BB)</h4>
                <ul>
                    <li><b>Mua (Long):</b> Khi giá đóng cửa chạm hoặc đâm xuống dưới dải băng dưới (Lower Bollinger Band 20, 2) - Dự báo vùng giá quá bán hồi quy kỹ thuật.</li>
                    <li><b>Bán (Exit):</b> Khi giá đóng cửa chạm hoặc vượt lên trên dải băng trên (Upper Bollinger Band 20, 2).</li>
                </ul>

                <h4>8. RSI Trend Follower (Động lượng RSI > 50)</h4>
                <ul>
                    <li><b>Mua (Long):</b> Khi chỉ số RSI(14) bứt phá cắt lên trên ngưỡng trung vị 50 (bước vào pha xu hướng tăng mạnh).</li>
                    <li><b>Bán (Exit):</b> Khi chỉ số RSI(14) suy yếu cắt xuống dưới ngưỡng 45.</li>
                </ul>

                <h4>9. Donchian Breakout (Phá vỡ đỉnh 20 phiên)</h4>
                <ul>
                    <li><b>Mua (Long):</b> Khi giá đóng cửa phá vỡ đỉnh cao nhất của **20 phiên** giao dịch trước đó (Chiến thuật vượt đỉnh của nhóm Turtle Traders).</li>
                    <li><b>Bán (Exit):</b> Khi giá đóng cửa giảm thấp hơn đáy thấp nhất của **10 phiên** giao dịch gần nhất hoặc tự động cắt lỗ khi giảm quá $-7\\%$ so với giá mua.</li>
                </ul>
            </div>
        `
    }
};

// Initialize help modal elements dynamically
function initHelpModal() {
    // Create help modal markup if not present
    if (!document.getElementById('universal-help-modal')) {
        const modalHtml = `
            <div id="universal-help-modal" class="modal-overlay hidden" style="z-index: 9999;">
                <div class="modal-content glass" style="max-width: 800px; width: 90%; border: 1px solid var(--border-color);">
                    <div class="modal-header" style="border-bottom: 1px solid var(--border-color); padding-bottom: 12px;">
                        <h2 id="help-modal-title" style="font-size: 1.1rem; display: flex; align-items: center; gap: 8px;"><i class="fa-solid fa-circle-info" style="color: var(--accent-color);"></i> Hướng Dẫn</h2>
                        <button id="close-help-modal" class="icon-btn"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                    <div id="help-modal-body" class="modal-body" style="padding-top: 16px; max-height: 80vh; overflow-y: auto; font-size: 0.85rem; line-height: 1.5; color: var(--text-primary);">
                        <!-- Loaded dynamically -->
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);

        // Bind close events
        const modal = document.getElementById('universal-help-modal');
        document.getElementById('close-help-modal')?.addEventListener('click', () => modal.classList.add('hidden'));
        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.classList.add('hidden');
        });
    }

    // Attach click listeners to all help trigger buttons (event delegation)
    document.body.addEventListener('click', (e) => {
        const btn = e.target.closest('.help-trigger-btn');
        if (btn) {
            e.preventDefault();
            const sectionKey = btn.getAttribute('data-help-section');
            const data = HELP_CONTENTS[sectionKey];
            if (data) {
                document.getElementById('help-modal-title').innerHTML = `<i class="fa-solid fa-circle-question" style="color: var(--accent-color);"></i> ${data.title}`;
                document.getElementById('help-modal-body').innerHTML = data.body;
                document.getElementById('universal-help-modal').classList.remove('hidden');
            }
        }
    });
}

// Add CSS styling dynamically
(function addHelpStyles() {
    const styleId = 'help-controller-styles';
    if (!document.getElementById(styleId)) {
        const styles = `
            .help-section h4 {
                font-weight: 600;
                margin-top: 16px;
                margin-bottom: 6px;
                color: var(--accent-color);
                font-size: 0.9rem;
            }
            .help-section p {
                margin: 0 0 10px 0;
            }
            .help-section ul {
                margin: 0 0 12px 0;
                padding-left: 20px;
            }
            .help-section li {
                margin-bottom: 4px;
            }
            .help-section .formula {
                background: rgba(15, 23, 42, 0.4);
                border: 1px solid var(--border-color);
                padding: 6px 10px;
                border-radius: 6px;
                font-family: monospace;
                font-size: 0.78rem;
                color: #a5b4fc;
            }
            .help-trigger-btn {
                background: none !important;
                border: none !important;
                padding: 0 !important;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                margin-left: 6px;
                vertical-align: middle;
            }
            .help-trigger-btn:hover i {
                opacity: 1 !important;
                color: var(--accent-color) !important;
            }
        `;
        const styleSheet = document.createElement("style");
        styleSheet.id = styleId;
        styleSheet.innerText = styles;
        document.head.appendChild(styleSheet);
    }
})();

// Auto-init on script load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHelpModal);
} else {
    initHelpModal();
}

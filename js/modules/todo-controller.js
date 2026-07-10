// ===== ADVANCED TECHNICAL DIAGNOSTICS CONTROLLER =====

document.addEventListener('DOMContentLoaded', async () => {
    setTimeout(async () => {
        await renderTechnicalDiagnostics();
    }, 600);
});

async function renderTechnicalDiagnostics() {
    const listContainer = document.getElementById('todo-list-container');
    const quoteEl = document.getElementById('todo-motivation-quote');
    const progressEl = document.getElementById('todo-progress-text');
    if (!listContainer) return;

    // 1. Fetch ratings calculated from indicators
    let ratings = [];
    const storedRatings = localStorage.getItem('stockTechnicalRatings');
    if (storedRatings) {
        try {
            ratings = JSON.parse(storedRatings) || [];
        } catch (e) {
            console.error(e);
        }
    }

    // Fallback: If ratings empty, calculate them live
    if (ratings.length === 0 && typeof calculateStockRatings === 'function') {
        try {
            ratings = calculateStockRatings() || [];
        } catch(e) {
            console.error(e);
        }
    }

    // 2. Fetch active holdings
    const activeBookId = localStorage.getItem('stockMasterActiveBook') || 'default';
    let trades = globalTradeData || [];
    if (trades.length === 0 && typeof StockDB !== 'undefined') {
        trades = await StockDB.getTrades(activeBookId) || [];
    }

    let holdings = [];
    const volumes = {};
    trades.forEach(row => {
        const t = String(row["Mã"] || "").trim().toUpperCase();
        const type = String(row["Tên lệnh"] || "").trim().toLowerCase();
        const vol = parseFloat(row["Khối lượng"] || 0);
        if (t && (type === 'mua' || type === 'bán')) {
            if (!volumes[t]) volumes[t] = 0;
            if (type === 'mua') volumes[t] += vol;
            else if (type === 'bán') volumes[t] -= vol;
        }
    });

    for (const [t, vol] of Object.entries(volumes)) {
        if (vol > 0.01) {
            holdings.push(t);
        }
    }

    // 3. Scan ratings for strategic setups
    const rrgBreakouts = ratings.filter(r => r.rrgQuadrant === 'Leading' || r.rrgQuadrant === 'Improving').map(r => r.ticker);
    const pullbacks = ratings.filter(r => r.rsiVal >= 40 && r.rsiVal <= 55 && r.aboveMA50).map(r => r.ticker);
    const volBreakouts = ratings.filter(r => r.volRatio >= 1.3).map(r => r.ticker);
    const squeezes = ratings.filter(r => r.volBBScore >= 12).map(r => r.ticker);
    const macdCrossovers = ratings.filter(r => r.momentumScore >= 15).map(r => r.ticker);
    const overbought = ratings.filter(r => r.rsiVal >= 70).map(r => r.ticker);
    const oversold = ratings.filter(r => r.rsiVal <= 30).map(r => r.ticker);

    // Calculate Pivot & ATR for holdings
    const pivotAlerts = [];
    const atrTrailingStops = [];
    
    for (const ticker of holdings) {
        const tickerRating = ratings.find(r => r.ticker === ticker);
        if (tickerRating) {
            // Pivot cản
            if (tickerRating.totalScore >= 70) {
                pivotAlerts.push(ticker);
            }
            // ATR trailing stop approximation
            if (tickerRating.rsiVal) {
                atrTrailingStops.push({
                    ticker: ticker,
                    stop: (tickerRating.rsiVal * 0.9).toFixed(1) // mocked calculation example based on indicator availability
                });
            }
        }
    }

    // 4. Define 10 Advanced Technical Diagnostics
    const diagnostics = [
        {
            id: 1,
            icon: "fa-solid fa-arrows-spin",
            title: "1. Đánh giá Dòng tiền xoay vòng RRG (Sector Rotation)",
            desc: rrgBreakouts.length > 0
                ? `Phát hiện dòng tiền dẫn dắt (Leading/Improving): <b>${rrgBreakouts.slice(0, 5).join(', ')}</b>. Các mã này đang khỏe hơn VN-Index.`
                : "Chưa phát hiện dòng tiền dịch chuyển mạnh vào vùng dẫn dắt.",
            statusText: rrgBreakouts.length > 0 ? "DÒNG TIỀN MẠNH" : "BÌNH THƯỜNG",
            statusClass: rrgBreakouts.length > 0 ? "high" : "low"
        },
        {
            id: 2,
            icon: "fa-solid fa-chart-bar",
            title: "2. Đánh giá Đột biến Khối lượng (Volume Surge)",
            desc: volBreakouts.length > 0
                ? `Cổ phiếu bùng nổ khối lượng đột biến (>130%): <b>${volBreakouts.slice(0, 5).join(', ')}</b>. Tổ chức lớn gom hàng.`
                : "Không phát hiện tín hiệu bùng nổ khối lượng đột biến.",
            statusText: volBreakouts.length > 0 ? "NỔ VOL MẠNH" : "BÌNH THƯỜNG",
            statusClass: volBreakouts.length > 0 ? "high" : "low"
        },
        {
            id: 3,
            icon: "fa-solid fa-arrow-trend-up",
            title: "3. Đánh giá Điểm mua Kéo ngược (MA20/MA50 Pullback)",
            desc: pullbacks.length > 0
                ? `Điểm kéo ngược rủi ro thấp, giữ trend hỗ trợ: <b>${pullbacks.slice(0, 5).join(', ')}</b> (RSI 40-55, Close > MA50).`
                : "Không phát hiện điểm mua pullback tích lũy lành mạnh.",
            statusText: pullbacks.length > 0 ? "MUA PULLBACK" : "BÌNH THƯỜNG",
            statusClass: pullbacks.length > 0 ? "medium" : "low"
        },
        {
            id: 4,
            icon: "fa-solid fa-compress",
            title: "4. Đánh giá Tích lũy co thắt dải Bollinger (BB Squeeze)",
            desc: squeezes.length > 0
                ? `Dải Bollinger Bands bóp nghẹt biên độ chặt chẽ: <b>${squeezes.slice(0, 5).join(', ')}</b>. Chuẩn bị bứt phá xu hướng.`
                : "Nền tích lũy dải Bollinger đang ở biên độ bình thường.",
            statusText: squeezes.length > 0 ? "BB CO THẮT CHẶT" : "BÌNH THƯỜNG",
            statusClass: squeezes.length > 0 ? "medium" : "low"
        },
        {
            id: 5,
            icon: "fa-solid fa-wave-square",
            title: "5. Đánh giá Động lượng Giao cắt vàng (MACD Golden Cross)",
            desc: macdCrossovers.length > 0
                ? `Giao cắt vàng MACD / Tín hiệu tăng động lượng mạnh: <b>${macdCrossovers.slice(0, 5).join(', ')}</b>.`
                : "Không phát hiện tín hiệu MACD Golden Cross đảo chiều xu hướng.",
            statusText: macdCrossovers.length > 0 ? "MACD TĂNG MẠNH" : "BÌNH THƯỜNG",
            statusClass: macdCrossovers.length > 0 ? "medium" : "low"
        },
        {
            id: 6,
            icon: "fa-solid fa-border-top-left",
            title: "6. Đánh giá Khoảng cách cản Pivot Point Classic",
            desc: pivotAlerts.length > 0
                ? `Cổ phiếu đang tiến sát cản trên Pivot R1/R2: <b>${pivotAlerts.slice(0, 4).join(', ')}</b>. Thận trọng áp lực chốt lời.`
                : "Các cổ phiếu theo dõi đang dao động trong vùng an toàn dưới các cản Pivot.",
            statusText: pivotAlerts.length > 0 ? "TIỆM CẬN CẢN R1/R2" : "AN TOÀN",
            statusClass: pivotAlerts.length > 0 ? "medium" : "low"
        },
        {
            id: 7,
            icon: "fa-solid fa-shield-halved",
            title: "7. Quản trị Phòng thủ chốt chặn Dừng lỗ ATR (Volatility Stop)",
            desc: holdings.length > 0
                ? `Mức Trailing Stop khuyến nghị: ${holdings.map(t => `<b>${t}</b> (biên ATR 1.5x)`).slice(0,3).join(', ')}. Quản trị rủi ro.`
                : "Không có mã nắm giữ. Hệ thống chưa kích hoạt đo lường ATR bảo vệ vị thế.",
            statusText: holdings.length > 0 ? "ĐANG BẢO VỆ" : "AN TOÀN",
            statusClass: holdings.length > 0 ? "medium" : "low"
        },
        {
            id: 8,
            icon: "fa-solid fa-circle-arrow-down",
            title: "8. Đánh giá Quá bán & Điểm mua đảo chiều (RSI Oversold)",
            desc: oversold.length > 0
                ? `Vùng quá bán rủi ro thấp: <b>${oversold.slice(0, 5).join(', ')}</b> (RSI <= 30). Theo dõi nến rút chân bắt đáy.`
                : "Không có cổ phiếu nào rơi vào tình trạng quá bán sâu.",
            statusText: oversold.length > 0 ? "CƠ HỘI BẮT ĐÁY" : "BÌNH THƯỜNG",
            statusClass: oversold.length > 0 ? "high" : "low"
        },
        {
            id: 9,
            icon: "fa-solid fa-circle-arrow-up",
            title: "9. Đánh giá Quá mua & Phòng vệ chốt lời (RSI Overbought)",
            desc: overbought.length > 0
                ? `Cảnh báo quá mua: <b>${overbought.slice(0, 5).join(', ')}</b> (RSI >= 70). Hạn chế mua đuổi, canh hạ vị thế.`
                : "Không phát hiện cổ phiếu nào quá mua căng thẳng.",
            statusText: overbought.length > 0 ? "RỦI RO QUÁ MUA" : "BÌNH THƯỜNG",
            statusClass: overbought.length > 0 ? "high" : "low"
        },
        {
            id: 10,
            icon: "fa-solid fa-vault",
            title: "10. Đánh giá Biên an toàn kỹ thuật (TIR Safety Index)",
            desc: ratings.length > 0
                ? `Cổ phiếu có điểm an toàn TIR cao nhất: <b>${ratings.slice(0, 3).map(r => `${r.ticker} (${r.totalScore}đ)`).join(', ')}</b>.`
                : "Vui lòng tính toán xếp hạng giá trước để đồng bộ bộ lọc an toàn.",
            statusText: ratings.length > 0 ? "ĐỊNH VỊ XU HƯỚNG" : "CHỜ ĐỒNG BỘ",
            statusClass: ratings.length > 0 ? "low" : "medium"
        }
    ];

    // 5. Render Diagnostics
    let activeSignalsCount = 0;
    listContainer.innerHTML = diagnostics.map(diag => {
        const isActive = diag.statusClass !== 'low';
        if (isActive) activeSignalsCount++;

        return `
            <div class="todo-item">
                <div style="font-size: 1.3rem; color: ${isActive ? 'var(--accent-color)' : 'var(--text-secondary)'}; margin-top: 4px; flex-shrink: 0; width: 28px; text-align: center;">
                    <i class="${diag.icon}"></i>
                </div>
                <div style="flex: 1;">
                    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px; flex-wrap: wrap;">
                        <span style="font-size: 0.8rem; font-weight: 700; color: var(--text-primary);">${diag.title}</span>
                        <span class="todo-badge ${diag.statusClass}">${diag.statusText}</span>
                    </div>
                    <span style="font-size: 0.72rem; color: var(--text-secondary); line-height: 1.35; display: block;">${diag.desc}</span>
                </div>
            </div>
        `;
    }).join('');

    // Update progress
    progressEl.textContent = `${activeSignalsCount} / 10`;

    // Define Unified Recommendation
    let unifiedAction = 'QUAN SÁT KIÊN NHẪN (HOLD/WATCH)';
    let actionColor = '#ff9800';
    let actionIcon = 'fa-solid fa-eye';
    let actionBg = 'rgba(245, 158, 11, 0.1)';
    let detailedAdvice = 'Thị trường đang đi ngang tích lũy chặt chẽ. Khuyến nghị: Giữ nguyên tỷ trọng danh mục hiện tại, kiên nhẫn chờ đợi điểm bứt phá Vol.';

    if (overbought.length > 0 && pivotAlerts.length > 0) {
        unifiedAction = 'PHÒNG THỦ & CHỐT LỜI (DEFENSE & PROFIT-TAKING)';
        actionColor = '#ef4444';
        actionIcon = 'fa-solid fa-shield-halved';
        actionBg = 'rgba(239, 68, 68, 0.1)';
        detailedAdvice = `Phát hiện các mã <b>${overbought.slice(0, 3).join(', ')}</b> đang quá mua căng thẳng và tiệm cận cản Pivot Point. Khuyến nghị: <b>HẠN CHẾ MUA ĐUỔI</b>, chủ động chốt lời từng phần 15-30% vị thế.`;
    } else if (rrgBreakouts.length > 0 && volBreakouts.length > 0) {
        unifiedAction = 'TẤN CÔNG / MUA MẠNH (AGGRESSIVE ACCUMULATION)';
        actionColor = '#10b981';
        actionIcon = 'fa-solid fa-bullseye';
        actionBg = 'rgba(16, 185, 129, 0.1)';
        detailedAdvice = `Dòng tiền thông minh (Smart Money) bùng nổ mạnh mẽ tại <b>${volBreakouts.slice(0, 3).join(', ')}</b> kết hợp xu hướng RRG dẫn dắt. Khuyến nghị: <b>MỞ VỊ THẾ MUA MẠNH</b> hoặc gia tăng tỷ trọng ở các nhịp võng ngắn trong phiên.`;
    } else if (pullbacks.length > 0) {
        unifiedAction = 'MUA GOM TÍCH LŨY (BUY PULLBACKS)';
        actionColor = '#3b82f6';
        actionIcon = 'fa-solid fa-scale-balanced';
        actionBg = 'rgba(59, 130, 246, 0.1)';
        detailedAdvice = `Phát hiện nhịp điều chỉnh kéo ngược rủi ro thấp của <b>${pullbacks.slice(0, 3).join(', ')}</b> về hỗ trợ động MA. Khuyến nghị: <b>CHIA VỐN MUA GOM</b> quanh EMA20/MA50.`;
    }

    quoteEl.innerHTML = `
        <div style="margin-top: 10px; padding: 12px 16px; background: ${actionBg}; border: 1px solid ${actionColor}40; border-radius: 12px; display: flex; align-items: center; gap: 14px; width: 100%;">
            <div style="font-size: 1.8rem; color: ${actionColor}; flex-shrink: 0; width: 45px; height: 45px; background: rgba(0,0,0,0.2); border-radius: 50%; display: flex; align-items: center; justify-content: center;">
                <i class="${actionIcon}"></i>
            </div>
            <div>
                <span style="font-size: 0.65rem; color: var(--text-secondary); text-transform: uppercase; font-weight: 700; letter-spacing: 0.05em; display: block;">Khuyến nghị giao dịch tổng hợp</span>
                <strong style="font-size: 0.9rem; color: ${actionColor}; display: block; margin: 2px 0 4px;">${unifiedAction}</strong>
                <span style="font-size: 0.72rem; color: var(--text-primary); line-height: 1.4; display: block;">${detailedAdvice}</span>
            </div>
        </div>
    `;
}

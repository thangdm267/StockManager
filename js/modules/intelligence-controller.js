// ===== TRADING INTELLIGENCE & TACTICAL CONTROLLER =====

let dayPnlChartInstance = null;
let scatterChartInstance = null;

document.addEventListener('DOMContentLoaded', async () => {
    // 1. Wait a bit for other modules to load database
    setTimeout(async () => {
        await initIntelligenceCenter();
    }, 500);

    // 2. Setup Kelly Calculator events
    const kellyInputs = ['kelly-capital', 'kelly-winrate', 'kelly-ratio', 'kelly-fraction'];
    kellyInputs.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', (e) => {
                e.target.dataset.userModified = 'true';
                calculateKelly();
            });
            el.addEventListener('change', (e) => {
                e.target.dataset.userModified = 'true';
                calculateKelly();
            });
        }
    });

    // 3. Setup Tactical Radar calculation
    document.getElementById('intel-btn-calc-radar')?.addEventListener('click', calculateTacticalRadar);
});

async function initIntelligenceCenter() {
    console.log("Initializing Trading Intelligence Hub...");
    
    // Fetch trades from globalTradeData or IndexedDB
    let trades = [];
    if (typeof globalTradeData !== 'undefined' && globalTradeData && globalTradeData.length > 0) {
        trades = globalTradeData;
    } else {
        const activeBookId = localStorage.getItem('stockMasterActiveBook') || 'default';
        if (typeof StockDB !== 'undefined') {
            trades = await StockDB.getTrades(activeBookId) || [];
        } else {
            const rawTrades = localStorage.getItem(`stockMasterData_${activeBookId}`);
            if (rawTrades) {
                try {
                    trades = JSON.parse(rawTrades) || [];
                } catch (e) {
                    console.error(e);
                }
            }
        }
    }

    // Process trades to construct charts and statistics
    processPerformanceStats(trades);
    calculateKelly();
    if (typeof renderStockRatingsTable === 'function') {
        renderStockRatingsTable();
    }
}

function processPerformanceStats(trades) {
    const currentBookObj = typeof booksList !== 'undefined' ? booksList.find(b => b.id === currentBookId) : null;
    const bookCapital = currentBookObj ? (currentBookObj.capital || 100000000) : 100000000;
    const capitalInput = document.getElementById('kelly-capital');
    if (capitalInput) {
        capitalInput.value = bookCapital;
    }

    // We only analyze Realized PnL from "Bán" (Sell) trades
    const sellTrades = trades.filter(t => String(t["Tên lệnh"] || "").trim().toLowerCase() === 'bán');

    // DCI Calculation
    let totalEvaluated = 0;
    let disciplinedCount = 0;
    trades.forEach(row => {
        const note = row['Ghi chú'] || '';
        const scoreMatch = note.match(/Chấm điểm lệnh:\s*([\d.]+)\s*\/100/);
        if (scoreMatch) {
            totalEvaluated++;
            if (parseFloat(scoreMatch[1]) >= 70) disciplinedCount++;
        }
    });
    const dciVal = totalEvaluated > 0 ? (disciplinedCount / totalEvaluated * 100) : 100;

    // Gross profits & losses
    let grossProfit = 0;
    let grossLoss = 0;
    let winsCount = 0;
    let lossesCount = 0;

    sellTrades.forEach(row => {
        const pnl = parseFloat(row._pnl || 0);
        if (pnl > 0) {
            grossProfit += pnl;
            winsCount++;
        } else if (pnl < 0) {
            grossLoss += pnl;
            lossesCount++;
        }
    });

    const avgWin = winsCount > 0 ? (grossProfit / winsCount) : 0;
    const avgLoss = lossesCount > 0 ? (grossLoss / lossesCount) : 0;
    const winLossRatio = avgLoss !== 0 ? (avgWin / Math.abs(avgLoss)) : 2.0;
    const profitFactor = grossLoss !== 0 ? (grossProfit / Math.abs(grossLoss)) : grossProfit;
    const winRate = sellTrades.length > 0 ? (winsCount / sellTrades.length) : 0.5;

    // Prepopulate manual Kelly calculator inputs if not modified by user yet
    const manualWinrateInput = document.getElementById('kelly-winrate');
    const manualRatioInput = document.getElementById('kelly-ratio');
    if (manualWinrateInput && !manualWinrateInput.dataset.userModified) {
        manualWinrateInput.value = Math.round(winRate * 100);
    }
    if (manualRatioInput && !manualRatioInput.dataset.userModified) {
        manualRatioInput.value = winLossRatio.toFixed(2);
    }

    // Kelly
    let kellyPct = winRate - (1 - winRate) / (winLossRatio || 1);
    let fractionalKelly = Math.min(0.25, Math.max(0, kellyPct * 0.5));

    // Update HTML elements
    const dciEl = document.getElementById('intel-kpi-dci');
    if (dciEl) {
        dciEl.textContent = `${dciVal.toFixed(0)}%`;
        dciEl.style.color = dciVal >= 80 ? '#10b981' : (dciVal >= 50 ? '#f59e0b' : '#ef4444');
    }
    const pfEl = document.getElementById('intel-kpi-profit-factor');
    if (pfEl) {
        pfEl.textContent = profitFactor.toFixed(2);
        pfEl.style.color = profitFactor >= 1.5 ? '#10b981' : (profitFactor >= 1.0 ? '#818cf8' : '#ef4444');
    }
    const wlEl = document.getElementById('intel-kpi-winloss-ratio');
    if (wlEl) {
        wlEl.textContent = winLossRatio.toFixed(2);
        wlEl.style.color = winLossRatio >= 1.5 ? '#10b981' : (winLossRatio >= 1.0 ? '#ff9800' : '#ef4444');
    }
    const kEl = document.getElementById('intel-kpi-kelly');
    if (kEl) {
        kEl.textContent = `${(fractionalKelly * 100).toFixed(1)}%`;
        kEl.style.color = fractionalKelly > 0 ? '#a5b4fc' : '#ef4444';
    }

    // 1. Day of the Week PnL
    const dayPnl = {
        'Thứ 2': { pnl: 0, count: 0 },
        'Thứ 3': { pnl: 0, count: 0 },
        'Thứ 4': { pnl: 0, count: 0 },
        'Thứ 5': { pnl: 0, count: 0 },
        'Thứ 6': { pnl: 0, count: 0 }
    };

    // 2. Industry/Ticker efficiency
    const tickerStats = {};

    // 3. Position Sizing Scatter Data
    const scatterData = [];

    sellTrades.forEach(row => {
        const date = parseDate(row["Ngày"]);
        const pnl = parseFloat(row._pnl || 0);
        const soldCost = parseFloat(row._soldCost || 0);
        const yieldPct = soldCost > 0 ? (pnl / soldCost * 100) : 0;
        
        // Day of week grouping
        const dayIdx = date.getDay(); // 0 = Sun, 1 = Mon...
        let dayName = '';
        if (dayIdx === 1) dayName = 'Thứ 2';
        else if (dayIdx === 2) dayName = 'Thứ 3';
        else if (dayIdx === 3) dayName = 'Thứ 4';
        else if (dayIdx === 4) dayName = 'Thứ 5';
        else if (dayIdx === 5) dayName = 'Thứ 6';

        if (dayName) {
            dayPnl[dayName].pnl += pnl;
            dayPnl[dayName].count++;
        }

        // Ticker grouping
        const ticker = String(row["Mã"] || "").trim().toUpperCase();
        if (ticker) {
            if (!tickerStats[ticker]) {
                tickerStats[ticker] = { pnl: 0, count: 0, gainPctSum: 0 };
            }
            tickerStats[ticker].pnl += pnl;
            tickerStats[ticker].count++;
            tickerStats[ticker].gainPctSum += yieldPct;
        }

        // Scatter plot dataset: X = Position Size (Vol * Price * 1000), Y = Return Pct (%)
        const vol = parseFloat(String(row["Khối lượng"] || 0).replace(/,/g, '')) || 0;
        const price = parseFloat(row["Giá khớp"]) || 0;
        const size = vol * price * 1000;

        if (size > 0) {
            scatterData.push({ x: size, y: yieldPct });
        }
    });

    // Render Day of Week Chart
    renderDayPnlChart(dayPnl);

    // Render Sector/Ticker Table
    renderSectorTable(tickerStats);

    // Render Scatter Chart
    renderScatterChart(scatterData);
}

function renderDayPnlChart(dayPnl) {
    const ctx = document.getElementById('intel-day-pnl-chart');
    if (!ctx) return;

    const labels = Object.keys(dayPnl);
    const dataVals = labels.map(day => dayPnl[day].pnl);
    const colors = dataVals.map(val => val >= 0 ? '#10b981' : '#ef4444');

    if (dayPnlChartInstance) dayPnlChartInstance.destroy();

    dayPnlChartInstance = new Chart(ctx.getContext('2d'), {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Lợi Nhuận Thực Tế (đ)',
                data: dataVals,
                backgroundColor: colors,
                borderWidth: 0,
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                y: {
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { color: '#94a3b8', font: { size: 10 } }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8', font: { size: 10 } }
                }
            }
        }
    });
}

function renderSectorTable(tickerStats) {
    const tbody = document.getElementById('intel-sector-table-body');
    if (!tbody) return;

    const entries = Object.entries(tickerStats);
    if (entries.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align: center; padding: 20px; color: var(--text-secondary);">Chưa có dữ liệu giao dịch bán để thống kê.</td></tr>`;
        return;
    }

    // Sort by profit descending
    entries.sort((a, b) => b[1].pnl - a[1].pnl);

    tbody.innerHTML = entries.map(([ticker, stats]) => {
        const pnlStr = new Intl.NumberFormat('vi-VN').format(Math.round(stats.pnl)) + 'đ';
        const pnlColor = stats.pnl >= 0 ? 'var(--profit-color)' : 'var(--loss-color)';
        const avgYield = stats.count > 0 ? (stats.gainPctSum / stats.count).toFixed(2) + '%' : '0%';
        const yieldColor = (stats.gainPctSum / stats.count) >= 0 ? 'var(--profit-color)' : 'var(--loss-color)';
        
        return `
            <tr style="border-bottom: 1px solid rgba(255,255,255,0.05);">
                <td style="padding: 8px; font-weight: bold; color: var(--text-primary);">${ticker}</td>
                <td style="padding: 8px; text-align: center; color: var(--text-secondary);">${stats.count} lệnh</td>
                <td style="padding: 8px; text-align: right; font-weight: bold; color: ${pnlColor};">${pnlStr}</td>
                <td style="padding: 8px; text-align: right; font-weight: bold; color: ${yieldColor};">${avgYield}</td>
            </tr>
        `;
    }).join('');
}

function renderScatterChart(scatterData) {
    const ctx = document.getElementById('intel-scatter-chart');
    if (!ctx) return;

    if (scatterChartInstance) scatterChartInstance.destroy();

    scatterChartInstance = new Chart(ctx.getContext('2d'), {
        type: 'scatter',
        data: {
            datasets: [{
                label: 'Giao Dịch Bán',
                data: scatterData,
                backgroundColor: 'rgba(99,102,241,0.6)',
                borderColor: '#6366f1',
                pointRadius: 6,
                pointHoverRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const sizeStr = new Intl.NumberFormat('vi-VN').format(Math.round(context.raw.x)) + 'đ';
                            return `Vốn: ${sizeStr} | Hiệu suất: ${context.raw.y.toFixed(2)}%`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    title: { display: true, text: 'Vốn giải ngân (VND)', color: '#94a3b8', font: { size: 10 } },
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { color: '#94a3b8', font: { size: 10 } }
                },
                y: {
                    title: { display: true, text: 'Lợi nhuận (%)', color: '#94a3b8', font: { size: 10 } },
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { color: '#94a3b8', font: { size: 10 } }
                }
            }
        }
    });
}

// System Tactical Radar Calculation
async function calculateTacticalRadar() {
    const tickerInput = document.getElementById('intel-radar-ticker');
    const resultsPanel = document.getElementById('intel-radar-results');
    if (!tickerInput || !resultsPanel) return;

    const ticker = tickerInput.value.trim().toUpperCase();
    if (!ticker) {
        alert("Vui lòng nhập mã cổ phiếu!");
        return;
    }

    if (typeof StockDB === 'undefined') {
        alert("Database giá chưa sẵn sàng!");
        return;
    }

    const prices = await StockDB.getPrices(ticker) || [];
    if (prices.length < 15) {
        alert("Không đủ dữ liệu giá lịch sử cho mã " + ticker + " (Cần tối thiểu 15 phiên gần nhất).");
        return;
    }

    // Sort ascending by date
    prices.sort((a, b) => parseDate(a.dateStr || a.date) - parseDate(b.dateStr || b.date));

    // Get last session
    const lastSession = prices[prices.length - 1];
    const prevSession = prices[prices.length - 2];
    
    const close = parseFloat(lastSession.close) || 0;
    const high = parseFloat(lastSession.high) || close;
    const low = parseFloat(lastSession.low) || close;

    // 1. Calculate Classic Pivot Points
    const p = (high + low + close) / 3;
    const r1 = (2 * p) - low;
    const s1 = (2 * p) - high;
    const r2 = p + (high - low);
    const s2 = p - (high - low);

    // 2. Calculate ATR (14)
    let trSum = 0;
    for (let i = prices.length - 14; i < prices.length; i++) {
        const curr = prices[i];
        const prev = prices[i - 1] || curr;
        
        const currClose = parseFloat(curr.close) || 0;
        const currHigh = parseFloat(curr.high) || currClose;
        const currLow = parseFloat(curr.low) || currClose;
        const prevClose = parseFloat(prev.close) || currClose;

        const tr = Math.max(
            currHigh - currLow,
            Math.abs(currHigh - prevClose),
            Math.abs(currLow - prevClose)
        );
        trSum += tr;
    }
    const atr = trSum / 14;

    const upper = close + (1.5 * atr);
    const lower = close - (1.5 * atr);

    // Populate Pivot values
    document.getElementById('pivot-r2').textContent = formatVndPrice(r2);
    document.getElementById('pivot-r1').textContent = formatVndPrice(r1);
    document.getElementById('pivot-p').textContent = formatVndPrice(p);
    document.getElementById('pivot-s1').textContent = formatVndPrice(s1);
    document.getElementById('pivot-s2').textContent = formatVndPrice(s2);

    // Populate ATR values
    document.getElementById('atr-close').textContent = formatVndPrice(close);
    document.getElementById('atr-val').textContent = formatVndPrice(atr);
    document.getElementById('atr-upper').textContent = formatVndPrice(upper);
    document.getElementById('atr-lower').textContent = formatVndPrice(lower);

    // 3. Query dynamic rating for TIR card
    let ratings = [];
    if (typeof calculateStockRatings === 'function') {
        try {
            ratings = calculateStockRatings() || [];
        } catch (e) {
            console.error(e);
        }
    }

    const tickerRating = ratings.find(r => r.ticker === ticker);
    const scoreVal = tickerRating ? tickerRating.totalScore : 50; 
    const rrgScore = tickerRating ? (tickerRating.rrgScore || 0) : 0;
    const trendScore = tickerRating ? (tickerRating.trendScore || 0) : 0;
    const rsiScoreVal = tickerRating ? (tickerRating.rsiScore || 0) : 0;
    const momentumScoreVal = tickerRating ? (tickerRating.momentumScore || 0) : 0;
    const momScore = rsiScoreVal + momentumScoreVal;
    const volScore = tickerRating ? (tickerRating.volBBScore || 0) : 0;

    // Determine Label and recommendation using analyzeTickerToday
    const advice = typeof analyzeTickerToday === 'function' ? analyzeTickerToday(ticker) : null;
    let label = 'QUAN SÁT (HOLD)';
    let color = '#f59e0b';
    let briefRec = 'Tạm thời quan sát, không mở vị thế mua mới. Chờ đợi tín hiệu bùng nổ khối lượng.';

    if (advice) {
        label = advice.action;
        color = advice.actionColor;
        briefRec = `${advice.strategyText} (Lý do: ${advice.reasonText})`;
    } else {
        if (scoreVal >= 80) {
            label = 'MUA MẠNH (STRONG BUY)';
            color = '#10b981';
            briefRec = `Khuyến nghị MUA MẠNH cho mã ${ticker}. Cổ phiếu hội tụ đầy đủ dòng tiền dẫn dắt (RRG Leading), khối lượng bùng nổ và giữ vững xu hướng tăng trung hạn.`;
        } else if (scoreVal >= 65) {
            label = 'MUA TÍCH LŨY (BUY)';
            color = '#3b82f6';
            briefRec = `Khuyến nghị MUA TÍCH LŨY cho mã ${ticker}. Cổ phiếu đang tích lũy kéo ngược (pullback) lành mạnh quanh các hỗ trợ động MA, rủi ro thấp.`;
        } else if (scoreVal >= 45) {
            label = 'THEO DÕI (WATCH/HOLD)';
            color = '#ff9800';
            briefRec = `Khuyến nghị THEO DÕI cho mã ${ticker}. Cổ phiếu đang tích lũy đi ngang, cần chờ đợi tín hiệu khối lượng đột phá để kích hoạt điểm giải ngân.`;
        }
    }

    // Populate TIR elements
    const scoreEl = document.getElementById('tir-badge-score');
    const labelEl = document.getElementById('tir-badge-label');
    const recEl = document.getElementById('tir-brief-recommendation');
    
    if (scoreEl) scoreEl.textContent = `${scoreVal} / 100`;
    if (labelEl) {
        labelEl.textContent = label;
        labelEl.style.color = color;
    }
    if (recEl) recEl.textContent = briefRec;

    // Subscores
    const rrgEl = document.getElementById('tir-sub-rrg');
    const trendEl = document.getElementById('tir-sub-trend');
    const momEl = document.getElementById('tir-sub-mom');
    const volEl = document.getElementById('tir-sub-vol');

    if (rrgEl) rrgEl.textContent = `${rrgScore}/30đ`;
    if (trendEl) trendEl.textContent = `${trendScore}/20đ`;
    if (momEl) momEl.textContent = `${momScore}/33đ`;
    if (volEl) volEl.textContent = `${volScore}/17đ`;

    // Show panel
    resultsPanel.style.display = 'block';
}

function formatVndPrice(val) {
    return new Intl.NumberFormat('vi-VN').format(Math.round(val * 1000)) + 'đ';
}

// Kelly Position Sizing Calculator
function calculateKelly() {
    const capitalInput = document.getElementById('kelly-capital');
    const winrateInput = document.getElementById('kelly-winrate');
    const ratioInput = document.getElementById('kelly-ratio');
    const fractionSelect = document.getElementById('kelly-fraction');

    const resultPctEl = document.getElementById('kelly-result-pct');
    const resultCashEl = document.getElementById('kelly-result-cash');
    const recommendationEl = document.getElementById('kelly-recommendation');

    if (!capitalInput || !winrateInput || !ratioInput || !fractionSelect || !resultPctEl || !resultCashEl) return;

    const capital = parseFloat(capitalInput.value) || 0;
    const w = (parseFloat(winrateInput.value) || 0) / 100; // winrate in decimal
    const r = parseFloat(ratioInput.value) || 0; // Risk-reward ratio
    const fraction = parseFloat(fractionSelect.value) || 0.5;

    if (capital <= 0 || w <= 0 || r <= 0) {
        resultPctEl.textContent = '0.0%';
        resultCashEl.textContent = '0đ';
        recommendationEl.textContent = 'Vui lòng nhập các thông số đầu vào hợp lệ để chạy mô phỏng.';
        return;
    }

    // Kelly Formula: K% = W - (1 - W) / R
    let kellyPct = w - (1 - w) / r;

    // Fractional Kelly
    let finalPct = kellyPct * fraction;
    
    // Bounds check with 25% safety ceiling
    if (finalPct < 0) finalPct = 0;
    if (finalPct > 0.25) finalPct = 0.25;

    const finalCash = capital * finalPct;

    resultPctEl.textContent = (finalPct * 100).toFixed(1) + '%';
    resultCashEl.textContent = new Intl.NumberFormat('vi-VN').format(Math.round(finalCash)) + 'đ';

    // Set recommendation statement
    let rec = '';
    if (kellyPct <= 0) {
        rec = 'Cảnh báo: Mô hình Kelly cho thấy Kỳ vọng Toán học của chiến thuật này đang bị âm. Không nên giải ngân vốn!';
        resultPctEl.style.color = '#ef4444';
    } else {
        rec = `Kỳ vọng toán học dương. Đề xuất đi vốn ${ (finalPct*100).toFixed(1) }% tổng tài sản (${ new Intl.NumberFormat('vi-VN').format(Math.round(finalCash)) }đ) cho mỗi thương vụ tiếp theo để duy trì tối ưu rủi ro phá sản.`;
        resultPctEl.style.color = '#10b981';
    }
    recommendationEl.textContent = rec;
}


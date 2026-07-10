// ===== AI TRADING COACH CONTROLLER =====

async function renderAICoach() {
    const metricsContainer = document.getElementById('ai-bias-metrics-container');
    const tableBody = document.getElementById('ai-mistakes-table-body');
    const diagnosticText = document.getElementById('ai-coach-text-diagnostic');
    if (!metricsContainer || !tableBody || !diagnosticText) return;

    const activeBookId = localStorage.getItem('stockMasterActiveBook') || 'default';
    let trades = globalTradeData || [];
    if (trades.length === 0 && typeof StockDB !== 'undefined') {
        trades = await StockDB.getTrades(activeBookId) || [];
    }

    // 1. Calculate mistakes from Notes
    let totalEvaluated = 0;
    const mistakeCounts = {
        'FOMO': { count: 0, pnl: 0, desc: 'Mua đuổi theo cảm xúc, hưng phấn quá đà' },
        'Trễ Stoploss': { count: 0, pnl: 0, desc: 'Không cắt lỗ dứt khoát theo ATR dừng thế' },
        'Chốt non': { count: 0, pnl: 0, desc: 'Bán quá sớm trước cản Pivot Point' },
        'Sai quy mô': { count: 0, pnl: 0, desc: 'Vượt quy mô phân bổ tối ưu của Kelly' }
    };

    // Calculate average trade value for size bias detection
    let totalValueSum = 0;
    let validTradesCount = 0;
    trades.forEach(row => {
        const vol = parseFloat(row['Khối lượng'] || 0);
        const price = parseFloat(row['Giá khớp'] || 0);
        if (vol > 0 && price > 0) {
            totalValueSum += vol * price;
            validTradesCount++;
        }
    });
    const avgTradeValue = validTradesCount > 0 ? (totalValueSum / validTradesCount) : 0;

    trades.forEach(row => {
        const note = String(row['Ghi chú'] || '').toUpperCase();
        const pnl = parseFloat(row._pnl || 0);
        const vol = parseFloat(row['Khối lượng'] || 0);
        const price = parseFloat(row['Giá khớp'] || 0);
        const tradeVal = vol * price;
        const type = String(row['Tên lệnh'] || '').trim().toLowerCase();

        const scoreMatch = note.match(/CHẤM ĐIỂM LỆNH:\s*([\d.]+)/);
        if (!scoreMatch) return; // skip trades without score

        const score = parseFloat(scoreMatch[1]);
        totalEvaluated++;

        // 1. Keyword check (Direct match)
        let isFomo = note.includes('FOMO') || note.includes('MUA ĐUỔI') || note.includes('HƯNG PHẤN');
        let isLossAversion = note.includes('TRỄ STOPLOSS') || note.includes('STOPLOSS') || note.includes('GỒNG LỖ');
        let isEarlyExit = note.includes('CHỐT NON') || note.includes('BÁN SỚM');
        let isSizeBias = note.includes('QUY MÔ') || note.includes('SAI QUY MÔ') || note.includes('ĐI VỐN LỚN');

        // 2. Quantitative inference (If no keyword matches but score is low)
        if (score < 70) {
            if (!isFomo && !isLossAversion && !isEarlyExit && !isSizeBias) {
                if (type === 'mua') {
                    isFomo = true; // Low score on buy -> FOMO / chasing
                } else if (type === 'bán') {
                    if (pnl < 0) {
                        isLossAversion = true; // Low score on loss sell -> Loss aversion / holding too long
                    } else {
                        isEarlyExit = true; // Low score on win sell -> Chốt non
                    }
                }
            }
        }

        // 3. Quantitative size check
        if (avgTradeValue > 0 && tradeVal > avgTradeValue * 1.5) {
            isSizeBias = true;
        }

        // Increment stats
        if (isFomo) {
            mistakeCounts['FOMO'].count++;
            mistakeCounts['FOMO'].pnl += pnl;
        }
        if (isLossAversion) {
            mistakeCounts['Trễ Stoploss'].count++;
            mistakeCounts['Trễ Stoploss'].pnl += pnl;
        }
        if (isEarlyExit) {
            mistakeCounts['Chốt non'].count++;
            mistakeCounts['Chốt non'].pnl += pnl;
        }
        if (isSizeBias) {
            mistakeCounts['Sai quy mô'].count++;
            mistakeCounts['Sai quy mô'].pnl += pnl;
        }
    });

    // 2. Render Mistakes Table
    tableBody.innerHTML = Object.entries(mistakeCounts).map(([name, data]) => {
        const pnlColor = data.pnl >= 0 ? 'var(--profit-color)' : 'var(--loss-color)';
        const pnlStr = new Intl.NumberFormat('vi-VN').format(Math.round(data.pnl)) + 'đ';
        return `
            <tr style="border-bottom: 1px solid rgba(255,255,255,0.04);">
                <td style="padding: 10px; font-weight: 600; color: var(--text-primary);">
                    ${name}
                    <span style="font-size:0.65rem; color:var(--text-secondary); display:block; font-weight:normal; margin-top:2px;">${data.desc}</span>
                </td>
                <td style="padding: 10px; text-align: center; font-weight: 700; color: #a5b4fc;">${data.count} lần</td>
                <td style="padding: 10px; text-align: right; font-weight: 700; color: ${pnlColor};">${pnlStr}</td>
            </tr>
        `;
    }).join('');

    // 3. Compute Psychological Bias Profiles (0 - 100%)
    const fomoIndex = totalEvaluated > 0 ? Math.min(100, Math.round((mistakeCounts['FOMO'].count / totalEvaluated) * 100)) : 0;
    const lossAversionIndex = totalEvaluated > 0 ? Math.min(100, Math.round((mistakeCounts['Trễ Stoploss'].count / totalEvaluated) * 100)) : 0;
    const earlyExitIndex = totalEvaluated > 0 ? Math.min(100, Math.round((mistakeCounts['Chốt non'].count / totalEvaluated) * 100)) : 0;
    const sizeBiasIndex = totalEvaluated > 0 ? Math.min(100, Math.round((mistakeCounts['Sai quy mô'].count / totalEvaluated) * 100)) : 0;

    metricsContainer.innerHTML = `
        <!-- FOMO Progress -->
        <div style="background: rgba(0,0,0,0.15); border: var(--glass-border); padding: 12px; border-radius: 8px;">
            <div style="display:flex; justify-content:space-between; font-size:0.72rem; margin-bottom:4px;">
                <span style="font-weight:600; color:var(--text-primary);">Chỉ số FOMO (Fear Of Missing Out)</span>
                <strong style="color: #ef4444;">${fomoIndex}%</strong>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 4px; height: 8px; overflow:hidden;">
                <div style="width: ${fomoIndex}%; background: #ef4444; height: 100%; border-radius:4px;"></div>
            </div>
        </div>

        <!-- Loss Aversion Progress -->
        <div style="background: rgba(0,0,0,0.15); border: var(--glass-border); padding: 12px; border-radius: 8px;">
            <div style="display:flex; justify-content:space-between; font-size:0.72rem; margin-bottom:4px;">
                <span style="font-weight:600; color:var(--text-primary);">Chỉ số Gồng Lỗ (Loss Aversion)</span>
                <strong style="color: #ff9800;">${lossAversionIndex}%</strong>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 4px; height: 8px; overflow:hidden;">
                <div style="width: ${lossAversionIndex}%; background: #ff9800; height: 100%; border-radius:4px;"></div>
            </div>
        </div>

        <!-- Early Exit Progress -->
        <div style="background: rgba(0,0,0,0.15); border: var(--glass-border); padding: 12px; border-radius: 8px;">
            <div style="display:flex; justify-content:space-between; font-size:0.72rem; margin-bottom:4px;">
                <span style="font-weight:600; color:var(--text-primary);">Chỉ số Chốt Non (Regret Aversion)</span>
                <strong style="color: #3b82f6;">${earlyExitIndex}%</strong>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 4px; height: 8px; overflow:hidden;">
                <div style="width: ${earlyExitIndex}%; background: #3b82f6; height: 100%; border-radius:4px;"></div>
            </div>
        </div>

        <!-- Size Bias Progress -->
        <div style="background: rgba(0,0,0,0.15); border: var(--glass-border); padding: 12px; border-radius: 8px;">
            <div style="display:flex; justify-content:space-between; font-size:0.72rem; margin-bottom:4px;">
                <span style="font-weight:600; color:var(--text-primary);">Độ lệch Quy Mô Đi Vốn (Size Bias)</span>
                <strong style="color: #a5b4fc;">${sizeBiasIndex}%</strong>
            </div>
            <div style="background: rgba(255,255,255,0.05); border-radius: 4px; height: 8px; overflow:hidden;">
                <div style="width: ${sizeBiasIndex}%; background: #a5b4fc; height: 100%; border-radius:4px;"></div>
            </div>
        </div>
    `;

    // 4. Generate AI Coach textual diagnostics
    let coachAdvice = 'Chưa phát hiện lỗi tâm lý đáng báo động nào. Bạn đang giữ kỷ luật đi vốn rất tốt. Kiên trì tuân thủ hệ thống!';
    
    const worstBias = Object.entries({
        'FOMO': fomoIndex,
        'Gồng Lỗ': lossAversionIndex,
        'Chốt Non': earlyExitIndex,
        'Sai Quy Mô': sizeBiasIndex
    }).sort((a,b) => b[1] - a[1])[0];

    if (worstBias && worstBias[1] > 0) {
        if (worstBias[0] === 'FOMO') {
            coachAdvice = `⚠️ <b>CẢNH BÁO TÂM LÝ FOMO:</b> Điểm thiên vị FOMO của bạn lên tới <b>${worstBias[1]}%</b>. Hành vi mua đuổi giá xanh ở các điểm nổ cao đang gây thiệt hại nhiều nhất. Khuyến nghị: Bắt buộc dừng giao dịch đu đuổi, thiết lập quy tắc chỉ mua ở các điểm kéo ngược pullback hỗ trợ động.`;
        } else if (worstBias[0] === 'Gồng Lỗ') {
            coachAdvice = `⚠️ <b>CẢNH BÁO LOSS AVERSION (GỒNG LỖ):</b> Điểm gồng lỗ của bạn là <b>${worstBias[1]}%</b>. Hành vi chậm trễ cắt lỗ ATR đang bào mòn nguồn vốn lớn. Khuyến nghị: Bật cảnh báo đẩy thông báo ATR và tự động hạ tỷ trọng ngay khi giá cắt xuống dưới 1.5x ATR.`;
        } else if (worstBias[0] === 'Chốt Non') {
            coachAdvice = `⚠️ <b>CẢNH BÁO CHỐT NON:</b> Điểm chốt non của bạn là <b>${worstBias[1]}%</b>. Bạn hay bán quá sớm trước khi chạm mục tiêu R1/R2 Pivot. Khuyến nghị: Chia vị thế chốt lời thành 3 phần, chỉ bán phần tiếp theo khi xu hướng MA thực sự đảo chiều.`;
        } else if (worstBias[0] === 'Sai Quy Mô') {
            coachAdvice = `⚠️ <b>CẢNH BÁO ĐI VỐN SAI QUY MÔ:</b> Chỉ số lệch quy mô Kelly đạt <b>${worstBias[1]}%</b>. Bạn có xu hướng dồn quá nhiều vốn vào một lệnh duy nhất. Khuyến nghị: Tuyệt đối tuân thủ chỉ định quy mô giải ngân Kelly tối ưu.`;
        }
    }

    diagnosticText.innerHTML = coachAdvice;

    // 5. Compute chronological DCI Trend (Last 15 trades with scores)
    const dciHistory = [];
    const dciLabels = [];
    let count = 0;
    
    const chronologicalTrades = [...trades]
        .filter(t => t['Ngày'])
        .sort((a, b) => parseDate(a['Ngày']) - parseDate(b['Ngày']));
    
    chronologicalTrades.forEach(row => {
        const note = String(row['Ghi chú'] || '');
        const scoreMatch = note.match(/\[CHẤM ĐIỂM LỆNH:\s*([\d.]+)/i) || note.match(/CHẤM ĐIỂM LỆNH:\s*([\d.]+)/i);
        if (scoreMatch) {
            const score = parseFloat(scoreMatch[1]);
            dciHistory.push(score);
            count++;
            dciLabels.push(`#${count}`);
        }
    });

    const last15Dci = dciHistory.slice(-15);
    const last15Labels = dciLabels.slice(-15);

    // 6. Determine AI Trading Persona
    let personaTitle = "Thợ săn kỷ luật 🎯";
    let personaDesc = "Chỉ số kỷ luật xuất sắc, kiểm soát tâm lý giao dịch cực tốt. Bạn đang vận hành tài khoản một cách nhất quán như một cỗ máy!";
    
    const avgDci = last15Dci.length > 0 ? (last15Dci.reduce((sum, v) => sum + v, 0) / last15Dci.length) : 100;
    
    if (avgDci < 80) {
        const biases = [
            { name: "Chiến binh FOMO ⚔️", val: fomoIndex, desc: "Bạn hay hưng phấn quá đà, thích mua đuổi ở các nhịp tăng sốc ngắn hạn. Hãy kiên nhẫn đợi nhịp kéo ngược (pullback) về MA hỗ trợ." },
            { name: "Hộ vệ gồng lỗ 🛡️", val: lossAversionIndex, desc: "Bạn ngại cắt lỗ và có xu hướng gồng lỗ sâu vượt mức an toàn của ATR. Hãy cài lệnh bán tự động cứng để kỷ luật hơn." },
            { name: "Khắc tinh chốt non 💸", val: earlyExitIndex, desc: "Bạn hay bán quá sớm do sợ mất khoản lãi tạm tính ngắn hạn. Hãy áp dụng phương án chia nhỏ vị thế chốt lời 3 phần." },
            { name: "Gã khổng lồ đi vốn 🐘", val: sizeBiasIndex, desc: "Bạn thường đi lệnh quá to so với an toàn vốn tối ưu. Hãy tuân thủ quy tắc đi vốn khuyến nghị của Kelly." }
        ];
        biases.sort((a, b) => b.val - a.val);
        if (biases[0].val > 20) {
            personaTitle = biases[0].name;
            personaDesc = biases[0].desc;
        } else {
            personaTitle = "Nhà giao dịch thận trọng ⚖️";
            personaDesc = "Kỷ luật tầm trung, các chỉ số thiên vị ở mức an toàn. Hãy tập trung cải thiện R:R để tối ưu lợi nhuận.";
        }
    }

    const personaTitleEl = document.getElementById('ai-persona-title');
    const personaDescEl = document.getElementById('ai-persona-desc');
    if (personaTitleEl) personaTitleEl.textContent = personaTitle;
    if (personaDescEl) personaDescEl.textContent = personaDesc;

    // 7. Kelly Calculator
    let totalSells = 0;
    let winningSells = 0;
    let winSum = 0;
    let winCount = 0;
    let lossSum = 0;
    let lossCount = 0;

    trades.forEach(row => {
        const type = String(row['Tên lệnh'] || '').trim().toLowerCase();
        if (type === 'bán') {
            totalSells++;
            const pnl = parseFloat(row._pnl || 0);
            if (pnl > 0) {
                winningSells++;
                winSum += pnl;
                winCount++;
            } else if (pnl < 0) {
                lossSum += Math.abs(pnl);
                lossCount++;
            }
        }
    });

    const winRate = totalSells > 0 ? (winningSells / totalSells) : 0.50;
    const avgWin = winCount > 0 ? (winSum / winCount) : 1;
    const avgLoss = lossCount > 0 ? (lossSum / lossCount) : 1;
    const rrRatio = avgLoss > 0 ? parseFloat((avgWin / avgLoss).toFixed(2)) : 2.0;

    const kelly = rrRatio > 0 ? (winRate - (1 - winRate) / rrRatio) : 0;
    // Use Half-Kelly with a safety ceiling of 25%
    const kellyPct = Math.min(25, Math.max(0, Math.round(kelly * 0.5 * 100)));

    const winRateEl = document.getElementById('kelly-win-rate');
    const rrEl = document.getElementById('kelly-rr');
    const resultEl = document.getElementById('ai-coach-kelly-result-pct');
    const statusMsgEl = document.getElementById('kelly-status-msg');

    const currentBookObj = typeof booksList !== 'undefined' ? booksList.find(b => b.id === currentBookId) : null;
    const bookCapital = currentBookObj ? (currentBookObj.capital || 100000000) : 100000000;
    const kellyCash = (bookCapital * kellyPct) / 100;

    if (winRateEl) winRateEl.textContent = `${Math.round(winRate * 100)}%`;
    if (rrEl) rrEl.textContent = `${rrRatio.toFixed(2)}`;
    if (resultEl) resultEl.textContent = `${kellyPct}%`;
    if (statusMsgEl) {
        if (kellyPct > 0) {
            statusMsgEl.textContent = `Giải ngân đề xuất tối đa ${kellyPct}% quy mô tài sản (tương đương ${formatCurrency(kellyCash)}) cho lệnh tiếp theo dựa trên lịch sử lợi thế.`;
            statusMsgEl.style.color = '#10b981';
        } else {
            statusMsgEl.textContent = `Lợi thế Kelly âm. Hãy hạ quy mô vốn tối thiểu (1-2%) để bảo vệ tài khoản cho tới khi tăng được R:R.`;
            statusMsgEl.style.color = '#ef4444';
        }
    }

    // 8. Render Charts using Chart.js
    renderPsychologyCharts(fomoIndex, lossAversionIndex, earlyExitIndex, sizeBiasIndex, last15Dci, last15Labels);
}

function renderPsychologyCharts(fomo, loss, early, size, dciHistory, dciLabels) {
    // 8.1 Radar Chart
    const radarCtx = document.getElementById('psychologyRadarChart');
    if (radarCtx) {
        if (window.psychologyRadarChartInstance) {
            window.psychologyRadarChartInstance.destroy();
        }
        window.psychologyRadarChartInstance = new Chart(radarCtx, {
            type: 'radar',
            data: {
                labels: ['FOMO', 'Gồng Lỗ', 'Chốt Non', 'Sai Quy Mô'],
                datasets: [{
                    label: 'Độ lệch Thiên vị (%)',
                    data: [fomo, loss, early, size],
                    backgroundColor: 'rgba(99, 102, 241, 0.2)',
                    borderColor: 'rgba(99, 102, 241, 0.8)',
                    borderWidth: 2,
                    pointBackgroundColor: 'rgba(99, 102, 241, 1)'
                }]
            },
            options: {
                plugins: { legend: { display: false } },
                scales: {
                    r: {
                        angleLines: { color: 'rgba(255,255,255,0.08)' },
                        grid: { color: 'rgba(255,255,255,0.08)' },
                        pointLabels: { color: 'rgba(255,255,255,0.6)', font: { size: 9 } },
                        ticks: { display: false },
                        min: 0,
                        max: 100
                    }
                }
            }
        });
    }

    // 8.2 DCI Timeline Line Chart
    const timelineCtx = document.getElementById('dciTimelineChart');
    if (timelineCtx) {
        if (window.dciTimelineChartInstance) {
            window.dciTimelineChartInstance.destroy();
        }
        
        // Default values if empty
        const dataHist = dciHistory.length > 0 ? dciHistory : [100, 100];
        const labelsHist = dciLabels.length > 0 ? dciLabels : ['#1', '#2'];

        window.dciTimelineChartInstance = new Chart(timelineCtx, {
            type: 'line',
            data: {
                labels: labelsHist,
                datasets: [{
                    label: 'Điểm DCI',
                    data: dataHist,
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    tension: 0.3,
                    pointRadius: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { grid: { display: false }, ticks: { color: 'rgba(255,255,255,0.4)', font: { size: 8 } } },
                    y: { 
                        grid: { color: 'rgba(255,255,255,0.05)' }, 
                        ticks: { color: 'rgba(255,255,255,0.4)', font: { size: 8 } },
                        min: 0,
                        max: 100
                    }
                }
            }
        });
    }
}

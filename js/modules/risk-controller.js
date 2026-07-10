// ===== PORTFOLIO RISK & CORRELATION CONTROLLER =====

async function renderRiskAnalytics() {
    const tableContainer = document.getElementById('risk-matrix-table-container');
    const betaEl = document.getElementById('risk-portfolio-beta');
    const ratingEl = document.getElementById('risk-portfolio-rating');
    const stressTextEl = document.getElementById('risk-stress-test-text');
    if (!tableContainer || !betaEl || !ratingEl || !stressTextEl) return;

    if (typeof StockDB === 'undefined') return;

    // 1. Fetch active holdings
    const activeBookId = localStorage.getItem('stockMasterActiveBook') || 'default';
    let trades = globalTradeData || [];
    if (trades.length === 0) {
        trades = await StockDB.getTrades(activeBookId) || [];
    }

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

    let holdings = Object.entries(volumes)
        .filter(([t, vol]) => vol > 0.01 && t !== 'VNINDEX' && t !== 'HNX-INDEX')
        .map(([t]) => t);

    // Load hypothetical tickers
    let hypoStr = localStorage.getItem('stockMasterHypoRiskTickers');
    let hypoTickers = [];
    if (hypoStr) {
        try {
            hypoTickers = JSON.parse(hypoStr) || [];
        } catch(e){}
    }

    // Bind hypothetical ticker control events
    const hypoAddBtn = document.getElementById('risk-hypo-add-btn');
    const hypoInput = document.getElementById('risk-hypo-ticker');
    const hypoListEl = document.getElementById('risk-hypo-list');

    if (hypoAddBtn && !hypoAddBtn.dataset.listenerBound) {
        hypoAddBtn.dataset.listenerBound = 'true';
        hypoAddBtn.addEventListener('click', () => {
            if (!hypoInput) return;
            const tk = hypoInput.value.trim().toUpperCase();
            if (!tk) return;

            if (typeof historicalPricesCache !== 'undefined' && !historicalPricesCache[tk]) {
                alert(`Không tìm thấy dữ liệu giá của mã [${tk}]. Vui lòng nạp hoặc thêm giá trước!`);
                return;
            }

            // Always read the latest list from localStorage inside the listener to prevent stale closures
            let list = [];
            try {
                list = JSON.parse(localStorage.getItem('stockMasterHypoRiskTickers') || '[]');
            } catch(e){}

            if (!list.includes(tk)) {
                list.push(tk);
                localStorage.setItem('stockMasterHypoRiskTickers', JSON.stringify(list));
                renderRiskAnalytics();
            }
            hypoInput.value = '';
        });
    }

    if (hypoInput && !hypoInput.dataset.listenerBound) {
        hypoInput.dataset.listenerBound = 'true';
        hypoInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                if (hypoAddBtn) hypoAddBtn.click();
            }
        });
    }

    // Render chips
    if (hypoListEl) {
        hypoListEl.innerHTML = hypoTickers.map(t => `
            <span class="hypo-chip" style="display: inline-flex; align-items: center; gap: 6px; background: rgba(59, 130, 246, 0.15); border: 1px solid rgba(59, 130, 246, 0.3); color: #60a5fa; padding: 3px 8px; border-radius: 12px; font-size: 0.72rem; font-weight: 600; cursor: default;">
                ${t} (Giả định)
                <i class="fa-solid fa-xmark remove-hypo-btn" data-ticker="${t}" style="cursor: pointer; opacity: 0.7;" onmouseover="this.style.opacity=1" onmouseout="this.style.opacity=0.7"></i>
            </span>
        `).join('');

        if (!hypoListEl.dataset.listenerBound) {
            hypoListEl.dataset.listenerBound = 'true';
            hypoListEl.addEventListener('click', (e) => {
                const btn = e.target.closest('.remove-hypo-btn');
                if (btn) {
                    e.stopPropagation();
                    const tk = btn.dataset.ticker;
                    let list = [];
                    try {
                        list = JSON.parse(localStorage.getItem('stockMasterHypoRiskTickers') || '[]');
                    } catch(err){}
                    const updatedList = list.filter(x => x !== tk);
                    localStorage.setItem('stockMasterHypoRiskTickers', JSON.stringify(updatedList));
                    renderRiskAnalytics();
                }
            });
        }
    }

    // Merge hypothetical tickers into holdings for calculations
    hypoTickers.forEach(t => {
        if (!holdings.includes(t)) {
            holdings.push(t);
        }
    });

    if (holdings.length < 2) {
        tableContainer.innerHTML = `<div style="text-align:center; padding:20px; color:var(--text-secondary);">Cần tối thiểu 2 mã (đang nắm giữ hoặc giả định) để vẽ ma trận tương quan rủi ro.</div>`;
        betaEl.textContent = '1.00';
        ratingEl.textContent = 'An toàn (Cash)';
        ratingEl.style.color = '#10b981';
        stressTextEl.textContent = 'Hãy mở thêm vị thế hoặc nhập mã giả định để kích hoạt đo lường ma trận tương quan chéo.';
        return;
    }

    // 2. Fetch price series for each holding & VNINDEX for last 30 sessions
    const historicalData = {};
    const vnindexPrices = await StockDB.getPrices('VNINDEX') || [];
    
    if (vnindexPrices.length < 10) {
        tableContainer.innerHTML = `<div style="text-align:center; padding:20px; color:var(--text-secondary);">Thiếu dữ liệu lịch sử giá của chỉ số VNINDEX để tính toán hệ số biến động Beta.</div>`;
        return;
    }
    
    vnindexPrices.sort((a,b) => parseDate(a.dateStr || a.date) - parseDate(b.dateStr || b.date));
    const vnindexReturns = calculateDailyReturns(vnindexPrices);

    for (const t of holdings) {
        const prices = await StockDB.getPrices(t) || [];
        if (prices.length > 5) {
            prices.sort((a,b) => parseDate(a.dateStr || a.date) - parseDate(b.dateStr || b.date));
            historicalData[t] = calculateDailyReturns(prices);
        }
    }

    // Filter holdings that actually have return data
    const validHoldings = holdings.filter(t => historicalData[t] && historicalData[t].length >= 5);
    
    // 3. Compute Pearson correlation matrix
    const matrix = {};
    validHoldings.forEach(t1 => {
        matrix[t1] = {};
        validHoldings.forEach(t2 => {
            if (t1 === t2) {
                matrix[t1][t2] = 1.0;
            } else {
                matrix[t1][t2] = calculatePearson(historicalData[t1], historicalData[t2]);
            }
        });
    });

    // 4. Render Heatmap Table
    let tableHtml = `<table style="width: 100%; border-collapse: collapse; font-size: 0.7rem; text-align: center;">`;
    tableHtml += `<thead><tr style="border-bottom:1px solid rgba(255,255,255,0.08);"><th style="padding:6px; text-align:left;">Mã</th>`;
    validHoldings.forEach(t => {
        tableHtml += `<th style="padding:6px; font-weight:700;">${t}</th>`;
    });
    tableHtml += `</tr></thead><tbody>`;

    validHoldings.forEach(t1 => {
        tableHtml += `<tr style="border-bottom:1px solid rgba(255,255,255,0.04);"><td style="padding:6px; font-weight:700; text-align:left; color:#a5b4fc;">${t1}</td>`;
        validHoldings.forEach(t2 => {
            const val = matrix[t1][t2];
            let cellBg = 'rgba(0,0,0,0.1)';
            let cellColor = '#fff';
            if (val > 0.7) { cellBg = `rgba(239, 68, 68, ${val * 0.3})`; cellColor = '#ef4444'; }
            else if (val > 0.4) { cellBg = `rgba(245, 158, 11, ${val * 0.25})`; cellColor = '#f59e0b'; }
            else if (val < 0) { cellBg = `rgba(16, 185, 129, ${Math.abs(val) * 0.2})`; cellColor = '#10b981'; }
            
            tableHtml += `<td style="padding:8px; background:${cellBg}; color:${cellColor}; font-weight:bold; border:1px solid rgba(255,255,255,0.02);">${val.toFixed(2)}</td>`;
        });
        tableHtml += `</tr>`;
    });
    tableHtml += `</tbody></table>`;
    tableContainer.innerHTML = tableHtml;

    // 5. Compute Betas and average portfolio Beta
    let betaSum = 0;
    let validBetaCount = 0;
    validHoldings.forEach(t => {
        const beta = calculateBeta(historicalData[t], vnindexReturns);
        if (!isNaN(beta)) {
            betaSum += beta;
            validBetaCount++;
        }
    });

    const portfolioBeta = validBetaCount > 0 ? (betaSum / validBetaCount) : 1.0;
    betaEl.textContent = portfolioBeta.toFixed(2);

    // Determine Portfolio Rating
    let rating = 'An toàn trung tính';
    let ratingColor = '#10b981';
    let stressText = '';

    if (portfolioBeta > 1.25) {
        rating = 'RỦI RO ĐỘNG LỰC CAO (BETA > 1.25)';
        ratingColor = '#ef4444';
        stressText = `⚠️ <b>Stress-Test:</b> Beta danh mục đạt <b>${portfolioBeta.toFixed(2)}</b>. Danh mục nhạy cảm hơn VNINDEX rất nhiều. Nếu thị trường chung giảm 3%, danh mục dự kiến sụt giảm tới <b>${(3 * portfolioBeta).toFixed(1)}%</b>. Khuyến nghị: Cân nhắc nâng tỷ trọng tiền mặt, cơ cấu bớt các mã ngân hàng biến động lớn.`;
    } else if (portfolioBeta < 0.75) {
        rating = 'PHÒNG THỦ THẤP (BETA < 0.75)';
        ratingColor = '#3b82f6';
        stressText = `🛡️ <b>Stress-Test:</b> Beta danh mục là <b>${portfolioBeta.toFixed(2)}</b>. Danh mục mang tính phòng thủ cao, biến động trễ hơn thị trường chung. Nếu VNINDEX chỉnh mạnh, danh mục chỉ giảm nhẹ. Phù hợp nắm giữ phòng vệ trong downtrend.`;
    } else {
        rating = 'CÂN BẰNG THỊ TRƯỜNG (BETA CẬN KỀ 1.0)';
        ratingColor = '#ff9800';
        stressText = `💡 <b>Stress-Test:</b> Beta danh mục đạt mức cân bằng <b>${portfolioBeta.toFixed(2)}</b>. Danh mục biến động đồng nhịp với VNINDEX. Phân bổ rủi ro ở mức trung bình.`;
    }

    ratingEl.textContent = rating;
    ratingEl.style.color = ratingColor;
    stressTextEl.innerHTML = stressText;
}

function calculateDailyReturns(priceList) {
    const returns = [];
    for (let i = 1; i < priceList.length; i++) {
        const prev = parseFloat(priceList[i - 1].close) || 1;
        const curr = parseFloat(priceList[i].close) || 1;
        returns.push((curr - prev) / prev);
    }
    return returns;
}

function calculatePearson(arr1, arr2) {
    const len = Math.min(arr1.length, arr2.length);
    if (len < 3) return 0;
    
    const slice1 = arr1.slice(-len);
    const slice2 = arr2.slice(-len);

    const mean1 = slice1.reduce((s, x) => s + x, 0) / len;
    const mean2 = slice2.reduce((s, x) => s + x, 0) / len;

    let num = 0;
    let den1 = 0;
    let den2 = 0;

    for (let i = 0; i < len; i++) {
        const d1 = slice1[i] - mean1;
        const d2 = slice2[i] - mean2;
        num += d1 * d2;
        den1 += d1 * d1;
        den2 += d2 * d2;
    }

    if (den1 === 0 || den2 === 0) return 0;
    return num / Math.sqrt(den1 * den2);
}

function calculateBeta(tickerReturns, indexReturns) {
    const len = Math.min(tickerReturns.length, indexReturns.length);
    if (len < 5) return 1.0;

    const tSlice = tickerReturns.slice(-len);
    const idxSlice = indexReturns.slice(-len);

    const tMean = tSlice.reduce((s,x) => s + x, 0) / len;
    const idxMean = idxSlice.reduce((s,x) => s + x, 0) / len;

    let covariance = 0;
    let idxVariance = 0;

    for (let i = 0; i < len; i++) {
        const tDiff = tSlice[i] - tMean;
        const idxDiff = idxSlice[i] - idxMean;
        covariance += tDiff * idxDiff;
        idxVariance += idxDiff * idxDiff;
    }

    if (idxVariance === 0) return 1.0;
    return (covariance / len) / (idxVariance / len);
}

// ===== ALL TICKERS CORRELATION MATRIX COMPONENT =====
(function() {
    const calcBtn = document.getElementById('risk-calc-all-matrix-btn');
    const container = document.getElementById('risk-all-matrix-container');
    const filterInput = document.getElementById('risk-all-matrix-search');
    const chipsContainer = document.getElementById('risk-all-matrix-selected-chips');
    const datalist = document.getElementById('risk-all-matrix-tickers-list');
    
    let selectedTickers = [];
    
    if (calcBtn) {
        calcBtn.addEventListener('click', async () => {
            if (!container) return;
            
            calcBtn.disabled = true;
            calcBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Đang tính...`;
            container.innerHTML = `<div style="text-align:center; padding:50px; color:var(--text-secondary);"><i class="fa-solid fa-spinner fa-spin" style="font-size: 1.5rem; margin-bottom: 10px; display: block; color: var(--accent-color);"></i> Đang tính toán tương quan chéo cho toàn bộ cơ sở dữ liệu (30 phiên gần nhất)... Vui lòng đợi trong giây lát.</div>`;
            
            // Allow DOM to update
            await new Promise(resolve => setTimeout(resolve, 100));
            
            try {
                if (typeof StockDB === 'undefined' || typeof historicalPricesCache === 'undefined') {
                    throw new Error("Không tìm thấy dữ liệu giá hoặc database.");
                }
                
                const allTickers = Object.keys(historicalPricesCache).filter(tk => tk !== 'VNINDEX' && tk !== 'HNX-INDEX' && tk !== 'HN-INDEX' && tk !== 'HNX-INDEX');
                if (allTickers.length === 0) {
                    container.innerHTML = `<div style="text-align:center; padding:20px; color:var(--text-secondary);">Không có mã cổ phiếu nào trong cơ sở dữ liệu để tính toán.</div>`;
                    calcBtn.disabled = false;
                    calcBtn.innerHTML = `<i class="fa-solid fa-calculator"></i> Tính toán Ma trận`;
                    return;
                }
                
                // Fetch daily returns for all tickers (last 30 sessions)
                const historicalData = {};
                const parseDateStr = (d) => {
                    if (!d) return 0;
                    if (typeof d.dateVal === 'number' && d.dateVal > 0) return d.dateVal;
                    if (d.dateVal instanceof Date) return d.dateVal.getTime();
                    if (d.dateStr) {
                        const p = d.dateStr.trim().split('/');
                        if (p.length === 3) return new Date(p[2], p[1]-1, p[0]).getTime();
                    }
                    return 0;
                };
                
                allTickers.forEach(t => {
                    let prices = historicalPricesCache[t] || [];
                    if (prices.length > 5) {
                        const sorted = [...prices].sort((a,b) => parseDateStr(a) - parseDateStr(b));
                        const dailyReturns = [];
                        for (let i = 1; i < sorted.length; i++) {
                            const prev = parseFloat(sorted[i - 1].close) || 1;
                            const curr = parseFloat(sorted[i].close) || 1;
                            dailyReturns.push((curr - prev) / prev);
                        }
                        historicalData[t] = dailyReturns;
                    }
                });
                
                const validTickers = allTickers.filter(t => historicalData[t] && historicalData[t].length >= 5);
                validTickers.sort(); // Alphabetical sort
                
                // Cache valid tickers globally for filtering
                window.allMatrixValidTickers = validTickers;
                window.allMatrixHistoricalData = historicalData;
                
                // Populate datalist options
                if (datalist) {
                    datalist.innerHTML = validTickers.map(t => `<option value="${t}"></option>`).join('');
                }
                
                // Bind filter input
                if (filterInput) {
                    if (!filterInput.dataset.listenerBound) {
                        filterInput.dataset.listenerBound = 'true';
                        
                        // Listen for input (triggers on datalist selection too)
                        filterInput.addEventListener('input', () => {
                            const val = filterInput.value.trim().toUpperCase();
                            if (window.allMatrixValidTickers && window.allMatrixValidTickers.includes(val)) {
                                if (!selectedTickers.includes(val)) {
                                    selectedTickers.push(val);
                                    renderChips();
                                    renderMatrixFiltered();
                                }
                                filterInput.value = ''; // Clear input
                            }
                        });
                        
                        // Enter key trigger
                        filterInput.addEventListener('keydown', (e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                const val = filterInput.value.trim().toUpperCase();
                                if (val && window.allMatrixValidTickers && window.allMatrixValidTickers.includes(val)) {
                                    if (!selectedTickers.includes(val)) {
                                        selectedTickers.push(val);
                                        renderChips();
                                        renderMatrixFiltered();
                                    }
                                    filterInput.value = '';
                                }
                            }
                        });
                    }
                }
                
                renderChips();
                renderMatrixFiltered();
                
            } catch (err) {
                console.error(err);
                container.innerHTML = `<div style="text-align:center; padding:20px; color:#ef4444;">Lỗi khi tính toán: ${err.message}</div>`;
            }
            
            calcBtn.disabled = false;
            calcBtn.innerHTML = `<i class="fa-solid fa-calculator"></i> Tính toán Ma trận`;
        });
    }
    
    function renderChips() {
        if (!chipsContainer) return;
        if (selectedTickers.length === 0) {
            chipsContainer.innerHTML = `<span style="font-size: 0.7rem; color: var(--text-secondary); line-height: 24px;">Chưa chọn mã lọc (đang xem toàn bộ ma trận)</span>`;
            return;
        }
        
        chipsContainer.innerHTML = selectedTickers.map(t => `
            <span class="matrix-filter-chip" style="display: inline-flex; align-items: center; gap: 6px; background: rgba(99, 102, 241, 0.15); border: 1px solid rgba(99, 102, 241, 0.3); color: #818cf8; padding: 4px 10px; border-radius: 12px; font-size: 0.72rem; font-weight: 600; cursor: default;">
                ${t}
                <i class="fa-solid fa-xmark remove-filter-chip-btn" data-ticker="${t}" style="cursor: pointer; opacity: 0.7;" onmouseover="this.style.opacity=1" onmouseout="this.style.opacity=0.7"></i>
            </span>
        `).join('') + `
            <button id="clear-all-matrix-filters-btn" style="background: none; border: none; color: var(--loss-color); font-size: 0.72rem; cursor: pointer; padding: 4px 8px; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; outline: none;">
                <i class="fa-solid fa-trash-can"></i> Xóa hết lọc
            </button>
        `;
        
        // Add click listener to remove single chip
        chipsContainer.querySelectorAll('.remove-filter-chip-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const tk = btn.dataset.ticker;
                selectedTickers = selectedTickers.filter(x => x !== tk);
                renderChips();
                renderMatrixFiltered();
            });
        });
        
        // Add clear all button
        const clearBtn = document.getElementById('clear-all-matrix-filters-btn');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                selectedTickers = [];
                renderChips();
                renderMatrixFiltered();
            });
        }
    }
    
    function renderMatrixFiltered() {
        const container = document.getElementById('risk-all-matrix-container');
        if (!container || !window.allMatrixValidTickers) return;
        
        const allTickers = window.allMatrixValidTickers;
        const data = window.allMatrixHistoricalData;
        
        let rowTickers = [];
        let colTickers = allTickers;
        
        if (selectedTickers.length > 0) {
            rowTickers = selectedTickers;
        } else {
            // No filter: symmetric full matrix
            rowTickers = allTickers;
        }
        
        // Compute correlation matrix subset (rows: rowTickers, cols: colTickers)
        const matrix = {};
        rowTickers.forEach(t1 => {
            matrix[t1] = {};
            colTickers.forEach(t2 => {
                if (t1 === t2) {
                    matrix[t1][t2] = 1.0;
                } else {
                    matrix[t1][t2] = calculatePearson(data[t1], data[t2]);
                }
            });
        });
        
        // Build table html with smaller text size
        let html = `<table class="all-risk-matrix-table" style="border-collapse: collapse; font-size: 0.45rem; text-align: center; width: auto; min-width: 100%;">`;
        
        // Sticky Header Row
        html += `<thead><tr style="border-bottom: 1px solid rgba(255,255,255,0.1); background: #0f172a; position: sticky; top: 0; z-index: 10;">`;
        html += `<th style="padding: 2px 4px; text-align: left; background: #0f172a; position: sticky; left: 0; z-index: 11; min-width: 32px;">Mã</th>`;
        colTickers.forEach(t => {
            html += `<th style="padding: 1px; font-weight: 700; min-width: 20px; user-select: none; cursor: pointer;" class="col-header-${t}">${t}</th>`;
        });
        html += `</tr></thead><tbody>`;
        
        // Table body
        rowTickers.forEach(t1 => {
            html += `<tr style="border-bottom: 1px solid rgba(255,255,255,0.03);" class="row-${t1}">`;
            html += `<td style="padding: 2px 4px; font-weight: 700; text-align: left; color: #a5b4fc; background: #0f172a; position: sticky; left: 0; z-index: 9; user-select: none; cursor: pointer;" class="row-header-${t1}">${t1}</td>`;
            
            colTickers.forEach(t2 => {
                const val = matrix[t1][t2];
                let cellBg = 'rgba(0,0,0,0.1)';
                let cellColor = '#94a3b8';
                if (val > 0.7) { 
                    cellBg = `rgba(239, 68, 68, ${val * 0.35})`; 
                    cellColor = '#ef4444'; 
                } else if (val > 0.4) { 
                    cellBg = `rgba(245, 158, 11, ${val * 0.28})`; 
                    cellColor = '#f59e0b'; 
                } else if (val < 0) { 
                    cellBg = `rgba(16, 185, 129, ${Math.abs(val) * 0.25})`; 
                    cellColor = '#10b981'; 
                } else if (t1 === t2) {
                    cellBg = 'rgba(255,255,255,0.05)';
                    cellColor = '#fff';
                }
                
                // Format space-saving numbers without dots: 0.72 -> 72, -0.12 -> -12, 1.00 -> 100, 0.00 -> 0
                const rounded = Math.round(val * 100);
                const valStr = rounded.toString();
                
                html += `<td style="padding: 1px; background: ${cellBg}; color: ${cellColor}; font-weight: bold; border: 1px solid rgba(255,255,255,0.02); min-width: 20px; user-select: none;" title="${t1} vs ${t2}: ${val.toFixed(2)}">${valStr}</td>`;
            });
            html += `</tr>`;
        });
        
        html += `</tbody></table>`;
        container.innerHTML = html;
        
        // Add row/col highlights on click
        const table = container.querySelector('table');
        if (table) {
            rowTickers.forEach(t => {
                const rHeader = table.querySelector(`.row-header-${t}`);
                if (rHeader) {
                    rHeader.addEventListener('click', () => {
                        // Reset all highlights
                        table.querySelectorAll('tr').forEach(tr => tr.style.background = '');
                        table.querySelectorAll('th, td').forEach(cell => cell.style.outline = '');
                        
                        // Highlight row
                        const tr = table.querySelector(`.row-${t}`);
                        if (tr) tr.style.background = 'rgba(99, 102, 241, 0.15)';
                    });
                }
            });
        }
    }
})();

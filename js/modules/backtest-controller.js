// ===== QUANTITATIVE STRATEGY BACKTEST CONTROLLER =====

let backtestChartInstance = null;

async function initBacktestDropdowns() {
    const tickerInput = document.getElementById('backtest-ticker-input');
    const tickersList = document.getElementById('backtest-tickers-list');
    if (!tickerInput || !tickersList) return;

    if (typeof StockDB === 'undefined') return;
    const tickers = await StockDB.getAllTickers() || [];
    
    // Sort tickers
    tickers.sort();
    
    tickersList.innerHTML = tickers.map(t => `<option value="${t}"></option>`).join('');
    
    // Default value
    if (!tickerInput.value && tickers.length > 0) {
        tickerInput.value = tickers[0];
    }

    // Set default date range: 01/01/2024 to today
    const startDateInput = document.getElementById('backtest-scan-start-date');
    const endDateInput = document.getElementById('backtest-scan-end-date');
    if (startDateInput) {
        startDateInput.value = '2024-01-01';
    }
    if (endDateInput) {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        endDateInput.value = `${yyyy}-${mm}-${dd}`;
    }
    
    // Bind single run
    const runBtn = document.getElementById('backtest-run-btn');
    if (runBtn) {
        runBtn.onclick = async () => {
            await runStrategyBacktest();
        };
    }

    // Bind sweep run
    const compareBtn = document.getElementById('backtest-compare-all-btn');
    if (compareBtn) {
        compareBtn.onclick = async () => {
            await runAllStrategiesSweep();
        };
    }

    // Bind market scan run
    const scanMarketBtn = document.getElementById('backtest-scan-market-btn');
    if (scanMarketBtn) {
        scanMarketBtn.onclick = async () => {
            await runMarketBacktestScan();
        };
    }

    // Bind market scan export
    const exportMarketBtn = document.getElementById('backtest-export-market-btn');
    if (exportMarketBtn) {
        exportMarketBtn.onclick = () => {
            exportMarketScanToExcel();
        };
    }

    // Bind details panel toggle
    const detailsBtn = document.getElementById('backtest-details-btn');
    if (detailsBtn) {
        detailsBtn.onclick = () => {
            renderBacktestDetails();
        };
    }
    const detailsCloseBtn = document.getElementById('backtest-details-close-btn');
    if (detailsCloseBtn) {
        detailsCloseBtn.onclick = () => {
            document.getElementById('backtest-details-panel')?.classList.add('hidden');
        };
    }

    // Populate recommendations panel
    setTimeout(() => {
        populateTodayBacktestRecommendations();
        if (typeof populateHoldingsBacktestRecommendations === 'function') {
            populateHoldingsBacktestRecommendations();
        }
    }, 100);

    initScanStrategyCheckboxes();
}

function initScanStrategyCheckboxes() {
    const popover = document.getElementById('backtest-scan-strategy-popover');
    const toggleBtn = document.getElementById('backtest-scan-strategy-toggle');
    if (!popover || !toggleBtn) return;

    const strategies = [
        { key: 'radar-recommendation', name: 'Radar & Đề Xuất Confluence' },
        { key: 'rsi-pullback', name: 'RSI Pullback' },
        { key: 'vol-breakout', name: 'Volume Surge' },
        { key: 'macd-cross', name: 'MACD Golden Cross' },
        { key: 'ma-cross', name: 'EMA9/EMA21 Cross' },
        { key: 'custom-confluence', name: 'RRG+RSI+Vol Confluence' },
        { key: 'bb-reversion', name: 'BB Reversion' },
        { key: 'rsi-trend', name: 'RSI Trend Follower' },
        { key: 'donchian-breakout', name: 'Donchian Breakout' },
        { key: 'rrg-leading-weakening', name: 'RRG Leading -> Weakening' },
        { key: 'rrg-leading-lagging', name: 'RRG Leading -> Lagging' },
        { key: 'rrg-improving-weakening', name: 'RRG Improving -> Weakening' }
    ];

    popover.innerHTML = `
        <div style="border-bottom: 1px solid var(--border-color); padding-bottom: 6px; margin-bottom: 6px; display: flex; justify-content: space-between; align-items: center;">
            <button id="scan-strat-select-all" style="background: transparent; border: none; color: #10b981; font-size: 0.7rem; cursor: pointer; font-weight: 600;">Chọn tất cả</button>
            <button id="scan-strat-clear-all" style="background: transparent; border: none; color: var(--text-secondary); font-size: 0.7rem; cursor: pointer; font-weight: 600;">Bỏ chọn</button>
        </div>
        ` + strategies.map(s => `
        <label style="display: flex; align-items: center; gap: 8px; font-size: 0.72rem; color: var(--text-primary); cursor: pointer; user-select: none; padding: 2px 4px; border-radius: 4px; transition: background 0.15s;">
            <input type="checkbox" class="scan-strat-checkbox" value="${s.key}" checked style="accent-color: #10b981; cursor: pointer;">
            <span>${s.name}</span>
        </label>
    `).join('');

    // Toggle popover
    toggleBtn.onclick = (e) => {
        e.stopPropagation();
        const isOpen = popover.style.display === 'flex';
        popover.style.display = isOpen ? 'none' : 'flex';
    };

    // Close popover when clicking outside
    document.addEventListener('click', (e) => {
        if (!popover.contains(e.target) && e.target !== toggleBtn && !toggleBtn.contains(e.target)) {
            popover.style.display = 'none';
        }
    });

    // Select all / Clear all
    document.getElementById('scan-strat-select-all').onclick = (e) => {
        e.stopPropagation();
        popover.querySelectorAll('.scan-strat-checkbox').forEach(cb => cb.checked = true);
        updateToggleBtnText();
    };
    document.getElementById('scan-strat-clear-all').onclick = (e) => {
        e.stopPropagation();
        popover.querySelectorAll('.scan-strat-checkbox').forEach(cb => cb.checked = false);
        updateToggleBtnText();
    };

    // Update text on change
    popover.querySelectorAll('.scan-strat-checkbox').forEach(cb => {
        cb.onchange = () => updateToggleBtnText();
    });

    function updateToggleBtnText() {
        const checked = popover.querySelectorAll('.scan-strat-checkbox:checked');
        const textSpan = toggleBtn.querySelector('span');
        if (textSpan) {
            if (checked.length === strategies.length) {
                textSpan.textContent = 'Chiến thuật (Tất cả)';
            } else if (checked.length === 0) {
                textSpan.textContent = 'Chọn chiến thuật';
            } else {
                textSpan.textContent = `Chiến thuật (${checked.length}/${strategies.length})`;
            }
        }
    }
}

// Reusable Core Simulator Function
function simulateStrategy(closes, volumes, rsi, macdLine, signalLine, ema9, ema21, rrgPoints, strategy, prices, extraData = {}) {
    let cash = typeof BACKTEST_PARAMS !== 'undefined' && BACKTEST_PARAMS.initial_capital ? BACKTEST_PARAMS.initial_capital : 100000000; // 100M VND initial cash
    let initialEquity = cash;
    const feeRate = typeof BACKTEST_PARAMS !== 'undefined' && BACKTEST_PARAMS.transaction_fee !== undefined ? BACKTEST_PARAMS.transaction_fee / 100 : 0.0015;
    const slPct = typeof BACKTEST_PARAMS !== 'undefined' && BACKTEST_PARAMS.stop_loss_pct !== undefined ? BACKTEST_PARAMS.stop_loss_pct / 100 : 0.07;
    const tpPct = typeof BACKTEST_PARAMS !== 'undefined' && BACKTEST_PARAMS.take_profit_pct !== undefined ? BACKTEST_PARAMS.take_profit_pct / 100 : 0.15;

    let position = 0;
    let buyPrice = 0;
    let tradesCount = 0;
    let winsCount = 0;
    let grossProfit = 0;
    let grossLoss = 0;
    let equityHistory = [];
    let dates = [];
    let maxEquity = cash;
    let maxDrawdown = 0;
    let ordersCount = 0;

    // Track signals for each point to display buy/sell entry/exit markers on chart
    const signals = [];
    
    // Detailed log of orders/trades for reporting
    const ordersLog = [];
    let lastBuyDate = null;
    let maxInvestedCap = 0;

    for (let i = 20; i < closes.length; i++) {
        const price = closes[i];
        const date = prices[i].dateStr || prices[i].date;

        // Date range filtering
        if (extraData && (extraData.startDateStr || extraData.endDateStr)) {
            const currentTs = parseDate(date).getTime();
            if (extraData.startDateStr) {
                const startTs = parseDate(extraData.startDateStr).getTime();
                if (currentTs < startTs) continue;
            }
            if (extraData.endDateStr) {
                const endTs = parseDate(extraData.endDateStr).getTime();
                if (currentTs > endTs) continue;
            }
        }

        let signal = 'hold';
        let triggerCond = '';

        // 1. RSI Pullback Strategy
        if (strategy === 'rsi-pullback') {
            const rsiOversold = typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.rsi_oversold ? INDICATOR_PARAMS.rsi_oversold : 40;
            const rsiOverbought = typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.rsi_overbought ? INDICATOR_PARAMS.rsi_overbought : 65;
            if (position === 0 && rsi[i] <= rsiOversold) {
                signal = 'buy';
                triggerCond = `RSI ≤ ${rsiOversold} (Quá bán: ${rsi[i].toFixed(1)})`;
            } else if (position > 0 && rsi[i] >= rsiOverbought) {
                signal = 'sell';
                triggerCond = `RSI ≥ ${rsiOverbought} (Chốt lời: ${rsi[i].toFixed(1)})`;
            }
        } 
        // 2. Volume Surge Strategy
        else if (strategy === 'vol-breakout') {
            const volAvg20 = calculateSMAForRating(volumes.slice(0, i + 1), 20)[i];
            if (position === 0 && volumes[i] > 0 && volAvg20 > 0 && volumes[i] >= volAvg20 * 1.5) {
                signal = 'buy';
                triggerCond = `Vol Surge (TB 20 phiên: ${(volumes[i]/volAvg20).toFixed(1)}x)`;
            } else if (position > 0 && (price <= buyPrice * (1 - slPct) || price >= buyPrice * (1 + tpPct))) { // Exit on stoploss or profit target
                signal = 'sell';
                triggerCond = (price <= buyPrice * (1 - slPct)) ? `Cắt lỗ (-${(slPct * 100).toFixed(1)}%)` : `Chốt lời (+${(tpPct * 100).toFixed(1)}%)`;
            }
        } 
        // 3. MACD Golden Cross Strategy
        else if (strategy === 'macd-cross') {
            const prevMacd = macdLine[i - 1];
            const prevSig = signalLine[i - 1];
            if (position === 0 && prevMacd < prevSig && macdLine[i] >= signalLine[i]) {
                signal = 'buy';
                triggerCond = 'MACD Golden Cross';
            } else if (position > 0 && prevMacd > prevSig && macdLine[i] <= signalLine[i]) {
                signal = 'sell';
                triggerCond = 'MACD Dead Cross';
            }
        } 
        // 4. EMA Cross Strategy (EMA9/EMA21 Crossover)
        else if (strategy === 'ma-cross') {
            const prevEma9 = ema9[i - 1];
            const prevEma21 = ema21[i - 1];
            if (position === 0 && prevEma9 < prevEma21 && ema9[i] >= ema21[i]) {
                signal = 'buy';
                triggerCond = 'EMA9 cắt lên EMA21';
            } else if (position > 0 && prevEma9 > prevEma21 && ema9[i] <= ema21[i]) {
                signal = 'sell';
                triggerCond = 'EMA9 cắt xuống EMA21';
            }
        } 
        // 5. Confluence (RRG + RSI + Vol)
        else if (strategy === 'custom-confluence') {
            const rrgPt = rrgPoints[date] || {};
            const isLeadingOrImproving = rrgPt.quadrant === 'Leading' || rrgPt.quadrant === 'Improving';
            const rsiOk = rsi[i] >= 40 && rsi[i] <= 70;
            const volAvg20 = calculateSMAForRating(volumes.slice(0, i + 1), 20)[i];
            if (position === 0 && isLeadingOrImproving && rsiOk && volumes[i] >= volAvg20 * 1.0) {
                signal = 'buy';
                triggerCond = `RRG ${rrgPt.quadrant} + RSI ok + Vol TB`;
            } else if (position > 0 && (rrgPt.quadrant === 'Lagging' || rsi[i] < 38)) {
                signal = 'sell';
                triggerCond = (rsi[i] < 38) ? `RSI suy yếu (< 38: ${rsi[i].toFixed(1)})` : 'RRG Lagging';
            }
        } 
        // 6. Bollinger Bands Mean Reversion
        else if (strategy === 'bb-reversion') {
            const bbl = extraData.bbLower ? extraData.bbLower[i] : 0;
            const bbu = extraData.bbUpper ? extraData.bbUpper[i] : 0;
            if (position === 0 && price <= bbl && bbl > 0) {
                signal = 'buy';
                triggerCond = `Giá ≤ BB Dưới (Chạm biên: ${bbl.toFixed(2)})`;
            } else if (position > 0 && price >= bbu && bbu > 0) {
                signal = 'sell';
                triggerCond = `Giá ≥ BB Trên (Chạm biên: ${bbu.toFixed(2)})`;
            }
        }
        // 7. RSI Trend Follower Strategy (RSI > 50 Momentum)
        else if (strategy === 'rsi-trend') {
            const prevRsi = rsi[i - 1] || 50;
            if (position === 0 && prevRsi < 50 && rsi[i] >= 50) {
                signal = 'buy';
                triggerCond = 'RSI vượt lên 50 (Có xu hướng)';
            } else if (position > 0 && rsi[i] < 45) {
                signal = 'sell';
                triggerCond = `RSI suy yếu dưới 45 (${rsi[i].toFixed(1)})`;
            }
        }
        // 8. Donchian Channel Breakout Strategy (20-day high)
        else if (strategy === 'donchian-breakout') {
            const high20 = extraData.donchianHigh20 ? extraData.donchianHigh20[i] : 0;
            const low10 = extraData.donchianLow10 ? extraData.donchianLow10[i] : 0;
            if (position === 0 && price > high20 && i >= 20) {
                signal = 'buy';
                triggerCond = 'Giá vượt đỉnh 20 phiên (Breakout)';
            } else if (position > 0 && (price < low10 || price <= buyPrice * (1 - slPct))) { // Exit below low10 or stoploss
                signal = 'sell';
                triggerCond = (price <= buyPrice * (1 - slPct)) ? `Cắt lỗ (-${(slPct * 100).toFixed(1)}%)` : 'Giá thủng đáy 10 phiên';
            }
        }
        // 9. Radar & Đề Xuất Confluence Strategy (Systems recommendation engine)
        else if (strategy === 'radar-recommendation') {
            const rrgPt = rrgPoints[date] || {};
            const isLeadingOrImproving = rrgPt.quadrant === 'Leading' || rrgPt.quadrant === 'Improving';
            
            // Confirmations
            let bullConfirm = 0;
            let bearConfirm = 0;
            
            const hasMacdGoldCross = macdLine[i] > signalLine[i];
            const hasMacdDeadCross = macdLine[i] < signalLine[i];
            if (hasMacdGoldCross) bullConfirm++;
            if (hasMacdDeadCross) bearConfirm++;
            
            const bbl = extraData.bbLower ? extraData.bbLower[i] : 0;
            const bbu = extraData.bbUpper ? extraData.bbUpper[i] : 0;
            const bbRng = bbu - bbl;
            let bbPosRatio = 0.5;
            if (bbRng > 0) {
                bbPosRatio = (price - bbl) / bbRng;
            }
            if (bbPosRatio < 0.3) bullConfirm++;
            if (bbPosRatio > 0.7) bearConfirm++;
            
            // Buy Trigger
            if (position === 0) {
                const buyCond = (rsi[i] < 30) || (isLeadingOrImproving && bullConfirm >= 1) || (bullConfirm >= 2);
                if (buyCond) {
                    signal = 'buy';
                    triggerCond = `Radar: RRG ${rrgPt.quadrant || 'N/A'} + ${bullConfirm} Bull confirm (RSI: ${rsi[i].toFixed(1)})`;
                }
            } 
            // Sell Trigger
            else if (position > 0) {
                const sellCond = (rsi[i] > 70) || (rrgPt.quadrant === 'Lagging') || (bearConfirm >= 2) || (price <= buyPrice * (1 - slPct));
                if (sellCond) {
                    signal = 'sell';
                    triggerCond = (price <= buyPrice * (1 - slPct)) ? `Cắt lỗ (-${(slPct * 100).toFixed(1)}%)` : `Radar Sell: RSI ${rsi[i].toFixed(1)} / RRG ${rrgPt.quadrant || 'N/A'} / ${bearConfirm} Bear confirm`;
                }
            }
        }
        // 10. RRG Leading -> Weakening
        else if (strategy === 'rrg-leading-weakening') {
            const rrgPt = rrgPoints[date] || {};
            if (position === 0 && rrgPt.quadrant === 'Leading') {
                signal = 'buy';
                triggerCond = 'RRG Leading';
            } else if (position > 0 && rrgPt.quadrant === 'Weakening') {
                signal = 'sell';
                triggerCond = 'RRG Weakening';
            }
        }
        // 11. RRG Leading -> Lagging
        else if (strategy === 'rrg-leading-lagging') {
            const rrgPt = rrgPoints[date] || {};
            if (position === 0 && rrgPt.quadrant === 'Leading') {
                signal = 'buy';
                triggerCond = 'RRG Leading';
            } else if (position > 0 && rrgPt.quadrant === 'Lagging') {
                signal = 'sell';
                triggerCond = 'RRG Lagging';
            }
        }
        // 12. RRG Improving -> Weakening
        else if (strategy === 'rrg-improving-weakening') {
            const rrgPt = rrgPoints[date] || {};
            if (position === 0 && rrgPt.quadrant === 'Improving') {
                signal = 'buy';
                triggerCond = 'RRG Improving';
            } else if (position > 0 && rrgPt.quadrant === 'Weakening') {
                signal = 'sell';
                triggerCond = 'RRG Weakening';
            }
        }

        // Execute orders
        let executedSignal = 'hold';
        if (signal === 'buy' && position === 0) {
            const buyQty = 100;
            const buyVal = buyQty * price * 1000;
            if (buyVal > maxInvestedCap) {
                maxInvestedCap = buyVal;
            }
            const buyFee = buyVal * feeRate;
            position = buyQty;
            buyPrice = price;
            cash = cash - (buyVal + buyFee);
            ordersCount++;
            executedSignal = 'buy';
            lastBuyDate = date;
            
            ordersLog.push({
                num: ordersCount,
                date: date,
                type: 'Mua',
                price: price,
                vol: buyQty,
                val: buyVal,
                pnl: 0,
                pnlPct: 0,
                days: 0,
                condition: triggerCond
            });
        } else if (signal === 'sell' && position > 0) {
            let holdingDays = 0;
            if (lastBuyDate) {
                const diffTime = Math.abs(parseDate(date) - parseDate(lastBuyDate));
                holdingDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
            }

            if (holdingDays < 3) {
                // Ignore sell signal because of T+3 rule (cannot sell if held < 3 days)
                executedSignal = 'hold';
            } else {
                const sellVal = position * price * 1000;
                const sellFee = sellVal * feeRate;
                const netSellVal = sellVal - sellFee;
                const pnl = netSellVal - (position * buyPrice * 1000);
                tradesCount++;
                if (pnl > 0) {
                    winsCount++;
                    grossProfit += pnl;
                } else {
                    grossLoss += Math.abs(pnl);
                }
                cash = cash + netSellVal;
                ordersCount++;
                executedSignal = 'sell';

                ordersLog.push({
                    num: ordersCount,
                    date: date,
                    type: 'Bán',
                    price: price,
                    vol: Math.round(position),
                    val: sellVal,
                    pnl: pnl,
                    pnlPct: buyPrice > 0 ? ((price - buyPrice) / buyPrice * 100) : 0,
                    days: holdingDays,
                    condition: triggerCond
                });
                position = 0;
            }
        }
        signals.push(executedSignal);

        const currentEquity = cash + (position * price * 1000);
        equityHistory.push(currentEquity);
        dates.push(date);

        if (currentEquity > maxEquity) maxEquity = currentEquity;
        const dd = (maxEquity - currentEquity) / maxEquity * 100;
        if (dd > maxDrawdown) maxDrawdown = dd;
    }

    // Sell remaining shares at last price
    if (position > 0) {
        const lastPrice = closes[closes.length - 1];
        let holdingDays = 0;
        if (lastBuyDate) {
            const lastDate = prices[prices.length - 1].dateStr || prices[prices.length - 1].date;
            const diffTime = Math.abs(parseDate(lastDate) - parseDate(lastBuyDate));
            holdingDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
        }

        if (holdingDays >= 3) {
            const sellVal = position * lastPrice * 1000;
            const sellFee = sellVal * feeRate;
            const netSellVal = sellVal - sellFee;
            const pnl = netSellVal - (position * buyPrice * 1000);
            tradesCount++;
            if (pnl > 0) {
                winsCount++;
                grossProfit += pnl;
            } else {
                grossLoss += Math.abs(pnl);
            }
            cash = cash + netSellVal;
            if (equityHistory.length > 0) {
                equityHistory[equityHistory.length - 1] = cash;
            }
            ordersCount++;
            if (signals.length > 0) {
                signals[signals.length - 1] = 'sell';
            }

            ordersLog.push({
                num: ordersCount,
                date: prices[prices.length - 1].dateStr || prices[prices.length - 1].date,
                type: 'Bán (Tất toán)',
                price: lastPrice,
                vol: Math.round(position),
                val: sellVal,
                pnl: pnl,
                pnlPct: buyPrice > 0 ? ((lastPrice - buyPrice) / buyPrice * 100) : 0,
                days: holdingDays,
                condition: 'Hết thời kỳ kiểm thử (Tất toán bắt buộc)'
            });
            position = 0;
        }
    }

    const finalEquity = cash + (position * closes[closes.length - 1] * 1000);
    const totalPnL = finalEquity - initialEquity;
    const finalProfitPct = maxInvestedCap > 0 ? (totalPnL / maxInvestedCap * 100) : 0;
    const winrate = tradesCount > 0 ? (winsCount / tradesCount * 100) : 0;
    const pf = grossLoss > 0 ? (grossProfit / grossLoss) : (grossProfit > 0 ? 99.99 : 1.00);

    const totalHoldingDays = ordersLog.reduce((sum, o) => sum + (o.days || 0), 0);
    const totalDays = Math.max(1, closes.length - 20);
    const avgHoldingDays = tradesCount > 0 ? (totalHoldingDays / tradesCount) : 0;
    const timeInMarketRatio = totalHoldingDays / totalDays;

    return {
        tradesCount,
        ordersCount,
        winrate,
        netProfit: finalProfitPct,
        maxDrawdown,
        profitFactor: pf,
        equityHistory,
        dates,
        signals,
        ordersLog,
        avgHoldingDays,
        timeInMarketRatio,
        totalPnL,
        maxInvestedCap
    };
}

// Pre-compute indicators helper
async function prepareIndicators(prices) {
    const closes = prices.map(p => parseFloat(p.close) || 0);
    const volumes = prices.map(p => parseFloat(p.volume) || 0);
    
    // EMA/SMA
    const ema9 = calculateEMAForRating(closes, 9);
    const ema12 = calculateEMAForRating(closes, 12);
    const ema21 = calculateEMAForRating(closes, 21);
    const ema26 = calculateEMAForRating(closes, 26);
    
    const macdLine = closes.map((c, i) => ema12[i] - ema26[i]);
    const signalLine = calculateEMAForRating(macdLine, 9);
    
    // RSI 14
    const rsi = [];
    for (let i = 0; i < closes.length; i++) {
        rsi.push(calculateRSIForRating(closes.slice(0, i + 1), 14));
    }

    // Bollinger Bands
    const bbLower = [];
    const bbUpper = [];
    for (let i = 0; i < closes.length; i++) {
        if (typeof calculateBollingerBandsForRating === 'function') {
            const bb = calculateBollingerBandsForRating(closes.slice(0, i + 1), 20);
            bbLower.push(bb.lower);
            bbUpper.push(bb.upper);
        } else {
            bbLower.push(0);
            bbUpper.push(0);
        }
    }

    // Donchian Channels (20-day high and 10-day low)
    const donchianHigh20 = [];
    const donchianLow10 = [];
    for (let i = 0; i < closes.length; i++) {
        const slice20 = closes.slice(Math.max(0, i - 20), i);
        const slice10 = closes.slice(Math.max(0, i - 10), i);
        donchianHigh20.push(slice20.length > 0 ? Math.max(...slice20) : closes[i]);
        donchianLow10.push(slice10.length > 0 ? Math.min(...slice10) : closes[i]);
    }

    // RRG points mapping
    const rrgPoints = {};
    const benchmark = 'VNINDEX';
    const benchPrices = await StockDB.getPrices(benchmark) || [];
    if (benchPrices.length > 50) {
        benchPrices.sort((a, b) => parseDate(a.dateStr || a.date) - parseDate(b.dateStr || b.date));
        if (typeof computeRRGPoints === 'function') {
            const rrgList = computeRRGPoints([...prices].reverse(), [...benchPrices].reverse(), 'daily', prices.length) || [];
            rrgList.forEach(pt => {
                rrgPoints[pt.dateStr || pt.date] = pt;
            });
        }
    }

    return { closes, volumes, rsi, macdLine, signalLine, ema9, ema21, rrgPoints, extraData: { bbLower, bbUpper, donchianHigh20, donchianLow10 } };
}

// Global utility helper to calculate Efficiency Score factoring in sample size (orders count)
function calculateEfficiencyScore(netProfit, winrate, pf, mdd, ordersCount, avgHoldingDays = 0, timeInMarketRatio = 0) {
    // 1. Lợi nhuận ròng (Tối đa 40 điểm - Đạt tối đa khi lợi nhuận đạt từ 25% trở lên)
    const netProfitScore = Math.min(40, Math.max(0, netProfit * 1.6));

    // 2. Tỷ lệ thắng (Tối đa 15 điểm)
    const winrateScore = winrate * 0.15; 

    // 3. Hệ số lợi nhuận Profit Factor (Tối đa 15 điểm)
    let pfScore = 3;
    if (pf > 3.0) pfScore = 15;
    else if (pf > 1.8) pfScore = 10;
    else if (pf > 1.2) pfScore = 6;

    // 4. Mức sụt giảm lớn nhất - Drawdown (Phạt tối đa -15 điểm)
    const mddPenalty = Math.min(15, mdd * 0.4);

    // 5. Hiệu quả vòng quay vốn & Ngày nắm giữ (Tối đa 15 điểm)
    let capitalEfficiencyScore = 10; 
    if (avgHoldingDays > 0) {
        if (avgHoldingDays <= 10) {
            capitalEfficiencyScore = 15; // Rất nhanh, quay vòng vốn cực tốt
        } else if (avgHoldingDays <= 25) {
            capitalEfficiencyScore = 12; // Trung bình ngắn
        } else if (avgHoldingDays <= 60) {
            capitalEfficiencyScore = 8;  // Trung bình dài
        } else {
            capitalEfficiencyScore = 4;  // Găm vốn lâu
        }
    }

    // 6. Điểm thưởng Cơ hội tối ưu (Time In Market Ratio) - Tối đa 15 điểm
    let opportunityScore = 5;
    if (timeInMarketRatio > 0) {
        if (timeInMarketRatio < 0.25 && netProfit > 15) {
            opportunityScore = 15; // Giữ vị thế ít nhưng ăn đậm -> Hiệu suất vốn siêu việt!
        } else if (timeInMarketRatio < 0.5) {
            opportunityScore = 10;
        } else {
            opportunityScore = 5;
        }
    }

    let baseScore = Math.round(netProfitScore + winrateScore + pfScore + capitalEfficiencyScore + opportunityScore - mddPenalty);

    // Phạt trực tiếp nếu tài khoản/chiến thuật bị lỗ ròng
    if (netProfit < 0) {
        baseScore -= 30;
    }

    baseScore = Math.max(0, Math.min(100, baseScore));

    // Hệ số phạt số lượng lệnh (giảm nhẹ hình phạt cho chiến thuật nắm giữ trung-dài hạn)
    let multiplier = 1.0;
    if (ordersCount >= 8) {
        multiplier = 1.0;
    } else {
        if (avgHoldingDays > 45) {
            // Chiến thuật trung và dài hạn: số lượng lệnh ít là bình thường
            if (ordersCount >= 4) multiplier = 1.0;      // Tối thiểu 2 giao dịch hoàn chỉnh
            else if (ordersCount >= 2) multiplier = 0.8; // Chỉ 1 giao dịch hoàn chỉnh
            else multiplier = 0.0;
        } else {
            // Chiến thuật ngắn hạn: cần số mẫu giao dịch đủ lớn để tin cậy
            if (ordersCount >= 6) multiplier = 0.8;
            else if (ordersCount >= 4) multiplier = 0.6;
            else if (ordersCount >= 2) multiplier = 0.3;
            else multiplier = 0.0;
        }
    }

    let finalScore = Math.round(baseScore * multiplier);

    // Chiến thuật bị lỗ ròng thì giới hạn điểm tối đa không quá 15 (Hạng Yếu)
    if (netProfit < 0) {
        finalScore = Math.min(15, finalScore);
    }

    return finalScore;
}

async function runStrategyBacktest() {
    const tickerInput = document.getElementById('backtest-ticker-input');
    const strategySelect = document.getElementById('backtest-strategy-select');
    if (!tickerInput || !strategySelect) return;

    const ticker = tickerInput.value.toUpperCase().trim();
    const strategy = strategySelect.value;
    if (!ticker) return;

    const prices = await StockDB.getPrices(ticker) || [];
    if (prices.length < 50) {
        alert("Mã cổ phiếu " + ticker + " không đủ dữ liệu giá (cần tối thiểu 50 phiên gần nhất).");
        return;
    }

    // Sort ascending by date
    prices.sort((a, b) => parseDate(a.dateStr || a.date) - parseDate(b.dateStr || b.date));

    const data = await prepareIndicators(prices);
    const result = simulateStrategy(data.closes, data.volumes, data.rsi, data.macdLine, data.signalLine, data.ema9, data.ema21, data.rrgPoints, strategy, prices, data.extraData);

    // Populate Statistics
    document.getElementById('backtest-total-trades').textContent = result.tradesCount;
    document.getElementById('backtest-winrate').textContent = `${result.winrate.toFixed(0)}%`;
    document.getElementById('backtest-net-profit').textContent = `${result.netProfit.toFixed(1)}%`;
    document.getElementById('backtest-mdd').textContent = `${result.maxDrawdown.toFixed(1)}%`;
    document.getElementById('backtest-pf').textContent = result.profitFactor.toFixed(2);

    // Draw Equity Chart
    const ctx = document.getElementById('intel-backtest-chart');
    if (!ctx) return;

    if (backtestChartInstance) backtestChartInstance.destroy();
    
    // Standardize equity curves to percentage gains (100% basis)
    const normalizedEquity = result.equityHistory.map(eq => (eq / 100000000 * 100).toFixed(2));

    const pRadius = result.signals ? result.signals.map(s => (s === 'buy' || s === 'sell') ? 5 : 0) : 0;
    const pHoverRadius = result.signals ? result.signals.map(s => (s === 'buy' || s === 'sell') ? 7 : 0) : 0;
    const pBgColor = result.signals ? result.signals.map(s => s === 'buy' ? '#10b981' : (s === 'sell' ? '#ef4444' : 'transparent')) : 'transparent';
    const pBorderColor = result.signals ? result.signals.map(s => s === 'buy' ? '#fff' : (s === 'sell' ? '#fff' : 'transparent')) : 'transparent';
    const pBorderWidth = result.signals ? result.signals.map(s => (s === 'buy' || s === 'sell') ? 1.5 : 0) : 0;

    backtestChartInstance = new Chart(ctx.getContext('2d'), {
        type: 'line',
        data: {
            labels: result.dates,
            datasets: [{
                label: 'Equity Curve (%)',
                data: normalizedEquity,
                borderColor: '#10b981',
                backgroundColor: 'rgba(16, 185, 129, 0.05)',
                borderWidth: 2,
                fill: true,
                pointRadius: pRadius,
                pointHoverRadius: pHoverRadius,
                pointBackgroundColor: pBgColor,
                pointBorderColor: pBorderColor,
                pointBorderWidth: pBorderWidth
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8', font: { size: 9 }, maxTicksLimit: 12 }
                },
                y: {
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { color: '#94a3b8', font: { size: 9 } }
                }
            }
        }
    });

    // Save logs globally for the Details button
    window.currentBacktestOrdersLog = result.ordersLog;
    window.currentBacktestTicker = ticker;
    window.currentBacktestStrategy = strategySelect.options[strategySelect.selectedIndex].text;

    // Reset and hide details panel on a fresh backtest run
    document.getElementById('backtest-details-panel')?.classList.add('hidden');
}

function renderBacktestDetails() {
    const panel = document.getElementById('backtest-details-panel');
    const tbody = document.getElementById('backtest-details-tbody');
    if (!panel || !tbody) return;

    const logs = window.currentBacktestOrdersLog || [];
    if (logs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:15px; color:var(--text-secondary);">Không có giao dịch nào được thực hiện trong thời kỳ kiểm thử của mã này.</td></tr>`;
    } else {
        tbody.innerHTML = logs.map(l => {
            const isBuy = l.type === 'Mua';
            const typeColor = isBuy ? 'var(--profit-color)' : 'var(--loss-color)';
            
            const pnlText = !isBuy ? (l.pnl >= 0 ? `+${new Intl.NumberFormat('vi-VN').format(Math.round(l.pnl))}đ` : `${new Intl.NumberFormat('vi-VN').format(Math.round(l.pnl))}đ`) : '-';
            const pnlColor = !isBuy ? (l.pnl >= 0 ? 'var(--profit-color)' : 'var(--loss-color)') : 'var(--text-secondary)';
            
            const pctText = !isBuy ? (l.pnlPct >= 0 ? `+${l.pnlPct.toFixed(1)}%` : `${l.pnlPct.toFixed(1)}%`) : '-';
            const pctColor = !isBuy ? (l.pnlPct >= 0 ? 'var(--profit-color)' : 'var(--loss-color)') : 'var(--text-secondary)';

            const daysText = !isBuy ? `${l.days} ngày` : '-';
            const conditionText = l.condition || '-';
            
            return `
                <tr style="border-bottom: 1px solid rgba(255,255,255,0.05);">
                    <td style="padding: 8px; font-weight: 500;">${l.num}</td>
                    <td style="padding: 8px;">${l.date}</td>
                    <td style="padding: 8px; color: ${typeColor}; font-weight:700;">${l.type}</td>
                    <td style="padding: 8px; text-align: right;">${l.price.toFixed(2)}</td>
                    <td style="padding: 8px; text-align: right;">${new Intl.NumberFormat('vi-VN').format(Math.round(l.vol))}</td>
                    <td style="padding: 8px; text-align: right;">${new Intl.NumberFormat('vi-VN').format(Math.round(l.val))}đ</td>
                    <td style="padding: 8px; text-align: right; color: ${pnlColor}; font-weight:600;">${pnlText}</td>
                    <td style="padding: 8px; text-align: right; color: ${pctColor}; font-weight:600;">${pctText}</td>
                    <td style="padding: 8px; text-align: right;">${daysText}</td>
                    <td style="padding: 8px; text-align: left; padding-left: 16px; color: var(--text-secondary); font-style: italic;">${conditionText}</td>
                </tr>
            `;
        }).join('');
    }

    panel.classList.remove('hidden');
}

// Run Sweep Simulation for all strategies
async function runAllStrategiesSweep() {
    const tickerInput = document.getElementById('backtest-ticker-input');
    const tbody = document.getElementById('backtest-comparison-tbody');
    if (!tickerInput || !tbody) return;

    const ticker = tickerInput.value.toUpperCase().trim();
    if (!ticker) {
        alert("Vui lòng nhập mã cổ phiếu trước.");
        return;
    }

    const prices = await StockDB.getPrices(ticker) || [];
    if (prices.length < 50) {
        alert("Mã cổ phiếu " + ticker + " không đủ dữ liệu giá (cần tối thiểu 50 phiên gần nhất).");
        return;
    }

    tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; padding: 12px; color: var(--accent-color);">Đang chạy rà soát toàn bộ hệ thống backtest...</td></tr>';

    // Sort ascending by date
    prices.sort((a, b) => parseDate(a.dateStr || a.date) - parseDate(b.dateStr || b.date));

    const data = await prepareIndicators(prices);

    const strategies = [
        { key: 'radar-recommendation', name: 'Radar & Đề Xuất Confluence' },
        { key: 'rsi-pullback', name: 'RSI Pullback' },
        { key: 'vol-breakout', name: 'Volume Surge' },
        { key: 'macd-cross', name: 'MACD Golden Cross' },
        { key: 'ma-cross', name: 'EMA9/EMA21 Crossover' },
        { key: 'custom-confluence', name: 'RRG+RSI+Vol Confluence (Tự chọn)' },
        { key: 'bb-reversion', name: 'Bollinger Bands Mean Reversion' },
        { key: 'rsi-trend', name: 'RSI Trend Follower' },
        { key: 'donchian-breakout', name: 'Donchian Channel Breakout' },
        { key: 'rrg-leading-weakening', name: 'RRG Leading -> Weakening' },
        { key: 'rrg-leading-lagging', name: 'RRG Leading -> Lagging' },
        { key: 'rrg-improving-weakening', name: 'RRG Improving -> Weakening' }
    ];

    const results = [];
    for (const strat of strategies) {
        const result = simulateStrategy(data.closes, data.volumes, data.rsi, data.macdLine, data.signalLine, data.ema9, data.ema21, data.rrgPoints, strat.key, prices, data.extraData);
        const score = calculateEfficiencyScore(result.netProfit, result.winrate, result.profitFactor, result.maxDrawdown, result.ordersCount, result.avgHoldingDays, result.timeInMarketRatio);
        results.push({
            name: strat.name,
            trades: result.tradesCount,
            orders: result.ordersCount,
            winrate: result.winrate,
            netProfit: result.netProfit,
            mdd: result.maxDrawdown,
            pf: result.profitFactor,
            score: score
        });
    }

    // Sort results by score descending, and break ties with Net Profit descending
    results.sort((a, b) => {
        if (b.score !== a.score) {
            return b.score - a.score;
        }
        return b.netProfit - a.netProfit;
    });

    // Build Table Rows
    tbody.innerHTML = results.map((r, idx) => {
        const profitColor = r.netProfit >= 0 ? '#10b981' : '#ef4444';
        const sign = r.netProfit >= 0 ? '+' : '';
        const pfText = r.pf >= 90 ? 'Infinity' : r.pf.toFixed(2);
        
        let ratingText = 'Yếu (Cần tối ưu)';
        let ratingColor = '#ef4444';
        if (idx === 0 && r.score > 0) {
            ratingText = '🥇 Tối ưu nhất';
            ratingColor = '#fb923c';
        } else if (r.score >= 65) {
            ratingText = 'Khá tốt';
            ratingColor = '#10b981';
        } else if (r.score >= 50) {
            ratingText = 'Trung bình';
            ratingColor = '#818cf8';
        }

        // Show orders count for transparency in single ticker sweep too
        return `
            <tr style="border-bottom: 1px solid var(--border-color); font-weight: ${idx === 0 ? '700' : 'normal'}; background: ${idx === 0 ? 'rgba(251,146,60,0.04)' : 'transparent'};">
                <td style="padding: 10px; color: ${idx === 0 ? '#fb923c' : 'var(--text-primary)'};">${r.name}</td>
                <td style="padding: 10px; text-align: center;">${r.trades} <span style="font-size:0.68rem; color:var(--text-secondary);">(${r.orders} lệnh)</span></td>
                <td style="padding: 10px; text-align: center;">${r.winrate.toFixed(0)}%</td>
                <td style="padding: 10px; text-align: right; color: ${profitColor};">${sign}${r.netProfit.toFixed(1)}%</td>
                <td style="padding: 10px; text-align: center; color: #ef4444;">${r.mdd.toFixed(1)}%</td>
                <td style="padding: 10px; text-align: center;">${pfText}</td>
                <td style="padding: 10px; text-align: center; color: ${ratingColor}; font-size: 0.7rem; font-weight: 700;">${ratingText} (${r.score}đ)</td>
            </tr>
        `;
    }).join('');
}

let marketScanSort = { col: 'score', asc: false };
let lastMarketScanResults = [];

function isIndexTicker(ticker) {
    if (!ticker) return false;
    const t = ticker.toUpperCase().trim();
    if (t.includes('INDEX')) return true;
    if (t === 'VN30' || t === 'VN100' || t === 'HNX30' || t === 'HNX' || t === 'UPCOM' || t === 'VN-INDEX' || t === 'HNX-INDEX' || t === 'HN-INDEX') return true;
    return false;
}

// Render scanner results using current sorting configurations
function renderMarketScanTable() {
    const tbody = document.getElementById('backtest-market-scanner-tbody');
    if (!tbody || lastMarketScanResults.length === 0) return;

    const col = marketScanSort.col;
    const asc = marketScanSort.asc;

    // Sort last results
    lastMarketScanResults.sort((a, b) => {
        let valA = a[col];
        let valB = b[col];

        if (typeof valA === 'string') {
            return asc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        } else {
            return asc ? (valA - valB) : (valB - valA);
        }
    });

    tbody.innerHTML = lastMarketScanResults.map(r => {
        const profitColor = r.netProfit >= 0 ? '#10b981' : '#ef4444';
        const sign = r.netProfit >= 0 ? '+' : '';
        const pfText = r.pf >= 90 ? 'Infinity' : r.pf.toFixed(2);
        
        let scoreColor = '#ef4444';
        let scoreRating = 'Yếu';
        if (r.score >= 80) {
            scoreColor = '#10b981';
            scoreRating = 'Xuất sắc';
        } else if (r.score >= 65) {
            scoreColor = '#3b82f6';
            scoreRating = 'Tốt';
        } else if (r.score >= 50) {
            scoreColor = '#f59e0b';
            scoreRating = 'Trung bình';
        }

        const pnlColor = (r.totalPnL || 0) >= 0 ? '#10b981' : '#ef4444';
        const pnlSign = (r.totalPnL || 0) > 0 ? '+' : '';
        const pnlText = `${pnlSign}${Math.round(r.totalPnL || 0).toLocaleString('vi-VN')} đ`;

        return `
            <tr style="border-bottom: 1px solid var(--border-color);">
                <td style="padding: 10px; font-weight: bold; color: var(--accent-color);">${r.ticker}</td>
                <td style="padding: 10px; color: var(--text-primary);">${r.bestStrategy}</td>
                <td style="padding: 10px; text-align: center;">${r.orders}</td>
                <td style="padding: 10px; text-align: center;">${r.winrate.toFixed(0)}%</td>
                <td style="padding: 10px; text-align: right; color: ${profitColor}; font-weight: bold;">${sign}${r.netProfit.toFixed(1)}%</td>
                <td style="padding: 10px; text-align: right; color: ${pnlColor}; font-weight: bold;">${pnlText}</td>
                <td style="padding: 10px; text-align: center; color: #ef4444;">${r.mdd.toFixed(1)}%</td>
                <td style="padding: 10px; text-align: center;">${pfText}</td>
                <td style="padding: 10px; text-align: center; color: ${scoreColor}; font-weight: bold;">${r.score}đ (${scoreRating})</td>
            </tr>
        `;
    }).join('');
}

// Run Sweep Simulation for all strategies on all tickers
async function runMarketBacktestScan() {
    const tbody = document.getElementById('backtest-market-scanner-tbody');
    const progressEl = document.getElementById('backtest-market-scan-progress');
    if (!tbody || !progressEl) return;

    if (typeof StockDB === 'undefined') return;
    const tickers = await StockDB.getAllTickers() || [];
    
    // Universe filter
    const universe = document.getElementById('backtest-scan-universe-select')?.value || 'ALL';
    const vn30List = ['ACB', 'BCM', 'BID', 'BVH', 'CTG', 'FPT', 'GAS', 'GVR', 'HDB', 'HPG', 'MBB', 'MSN', 'MWG', 'PLX', 'POW', 'SAB', 'SHB', 'SSB', 'SSI', 'STB', 'TCB', 'TPB', 'VCB', 'VHM', 'VIB', 'VIC', 'VJC', 'VNM', 'VPB', 'VRE'];
    
    let cleanTickers = tickers.filter(t => !isIndexTicker(t));
    if (universe === 'VN30') {
        cleanTickers = cleanTickers.filter(t => vn30List.includes(t.toUpperCase()));
    }

    if (cleanTickers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 12px; color: var(--text-secondary);">Không tìm thấy mã cổ phiếu nào trong dữ liệu giá.</td></tr>';
        return;
    }

    // Date range inputs
    const startDateStr = document.getElementById('backtest-scan-start-date')?.value || '';
    const endDateStr = document.getElementById('backtest-scan-end-date')?.value || '';
    const summaryElStart = document.getElementById('backtest-market-scan-summary');
    if (summaryElStart) summaryElStart.style.display = 'none';

    // Get selected strategies via checkboxes
    const checkedBoxes = document.querySelectorAll('.scan-strat-checkbox:checked');
    const selectedStrategyKeys = Array.from(checkedBoxes).map(cb => cb.value);

    if (selectedStrategyKeys.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 12px; color: #ef4444; font-weight: bold;">Vui lòng chọn ít nhất 1 chiến thuật để quét!</td></tr>';
        return;
    }

    const strategies = [
        { key: 'radar-recommendation', name: 'Radar & Đề Xuất Confluence' },
        { key: 'rsi-pullback', name: 'RSI Pullback' },
        { key: 'vol-breakout', name: 'Volume Surge' },
        { key: 'macd-cross', name: 'MACD Golden Cross' },
        { key: 'ma-cross', name: 'EMA9/EMA21 Cross' },
        { key: 'custom-confluence', name: 'RRG+RSI+Vol Confluence' },
        { key: 'bb-reversion', name: 'BB Reversion' },
        { key: 'rsi-trend', name: 'RSI Trend Follower' },
        { key: 'donchian-breakout', name: 'Donchian Breakout' },
        { key: 'rrg-leading-weakening', name: 'RRG Leading -> Weakening' },
        { key: 'rrg-leading-lagging', name: 'RRG Leading -> Lagging' },
        { key: 'rrg-improving-weakening', name: 'RRG Improving -> Weakening' }
    ];

    let loadingMsg = `Đang tiến hành mô phỏng ${selectedStrategyKeys.length} chiến thuật đã chọn trên toàn bộ các mã...`;
    tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; padding: 12px; color: var(--accent-color);">${loadingMsg}</td></tr>`;
    progressEl.textContent = `Bắt đầu quét 0 / ${cleanTickers.length}...`;

    lastMarketScanResults = [];

    for (let index = 0; index < cleanTickers.length; index++) {
        const tk = cleanTickers[index];
        progressEl.textContent = `Đang phân tích: ${tk} (${index + 1} / ${cleanTickers.length})...`;

        const prices = await StockDB.getPrices(tk) || [];
        if (prices.length < 50) continue;

        prices.sort((a, b) => parseDate(a.dateStr || a.date) - parseDate(b.dateStr || b.date));

        try {
            const data = await prepareIndicators(prices);
            const allStratResults = [];
            const scanExtraData = { ...data.extraData, startDateStr, endDateStr };

            for (const stratKey of selectedStrategyKeys) {
                const strat = strategies.find(s => s.key === stratKey);
                if (!strat) continue;

                const res = simulateStrategy(data.closes, data.volumes, data.rsi, data.macdLine, data.signalLine, data.ema9, data.ema21, data.rrgPoints, strat.key, prices, scanExtraData);
                const score = calculateEfficiencyScore(res.netProfit, res.winrate, res.profitFactor, res.maxDrawdown, res.ordersCount, res.avgHoldingDays, res.timeInMarketRatio);
                allStratResults.push({ strat, res, score });
            }

            // Sort by strategy score descending
            allStratResults.sort((a, b) => {
                if (b.score !== a.score) return b.score - a.score;
                return b.res.netProfit - a.res.netProfit;
            });

            if (allStratResults.length > 0) {
                const best = allStratResults[0];
                const top3 = allStratResults.slice(0, 3);
                const avgScore = Math.round(top3.reduce((sum, r) => sum + r.score, 0) / Math.max(1, top3.length));

                lastMarketScanResults.push({
                    ticker: tk,
                    bestStrategy: best.strat.name,
                    orders: best.res.ordersCount,
                    winrate: best.res.winrate,
                    netProfit: best.res.netProfit,
                    mdd: best.res.maxDrawdown,
                    pf: best.res.profitFactor,
                    score: avgScore,
                    totalPnL: best.res.totalPnL,
                    maxInvestedCap: best.res.maxInvestedCap
                });
            }
        } catch (e) {
            console.error(`Lỗi phân tích mã ${tk}:`, e);
        }
    }

    progressEl.textContent = `Hoàn thành quét ${cleanTickers.length} mã.`;

    // Calculate and show portfolio average net profit: sum(totalPnL) / sum(maxInvestedCap) * 100
    const summaryEl = document.getElementById('backtest-market-scan-summary');
    const avgProfitEl = document.getElementById('backtest-market-scan-avg-profit');
    const totalVndEl = document.getElementById('backtest-market-scan-total-vnd');
    if (summaryEl && avgProfitEl && lastMarketScanResults.length > 0) {
        const sumPnL = lastMarketScanResults.reduce((sum, r) => sum + (r.totalPnL || 0), 0);
        const sumMaxInvested = lastMarketScanResults.reduce((sum, r) => sum + (r.maxInvestedCap || 0), 0);
        const avgProfit = sumMaxInvested > 0 ? (sumPnL / sumMaxInvested * 100) : 0;
        
        const color = avgProfit >= 0 ? '#10b981' : '#ef4444';
        const sign = avgProfit > 0 ? '+' : '';
        avgProfitEl.style.color = color;
        avgProfitEl.innerHTML = `${sign}${avgProfit.toFixed(2)}%`;
        
        if (totalVndEl) {
            totalVndEl.style.color = color;
            totalVndEl.innerHTML = `${sign}${Math.round(sumPnL).toLocaleString('vi-VN')} đ`;
        }
        
        summaryEl.style.display = 'inline-flex';
    } else if (summaryEl) {
        summaryEl.style.display = 'none';
    }

    if (lastMarketScanResults.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 12px; color: var(--text-secondary);">Không có mã nào đủ dữ liệu (tối thiểu 50 phiên) để lập bảng quét.</td></tr>';
        return;
    }

    // Sort and render
    renderMarketScanTable();

    // Bind header clicks for dynamic sorting (once scan is done)
    const sortHeaders = document.querySelectorAll('#market-scan-header-row th[data-sort]');
    sortHeaders.forEach(th => {
        // Remove existing listener if any, by replacing element
        const newTh = th.cloneNode(true);
        th.parentNode.replaceChild(newTh, th);
        
        newTh.addEventListener('click', () => {
            const col = newTh.getAttribute('data-sort');
            if (marketScanSort.col === col) {
                marketScanSort.asc = !marketScanSort.asc;
            } else {
                marketScanSort.col = col;
                marketScanSort.asc = (col === 'ticker' || col === 'bestStrategy') ? true : false;
            }
            
            // Update icons in headers
            const allHeaders = document.querySelectorAll('#market-scan-header-row th[data-sort]');
            allHeaders.forEach(h => {
                const icon = h.querySelector('i');
                if (icon) {
                    icon.className = 'fa-solid fa-sort';
                    icon.style.opacity = '0.5';
                }
            });
            const activeIcon = newTh.querySelector('i');
            if (activeIcon) {
                activeIcon.className = marketScanSort.asc ? 'fa-solid fa-sort-up' : 'fa-solid fa-sort-down';
                activeIcon.style.opacity = '1';
            }
            
            renderMarketScanTable();
        });
    });
}

// Populate today's top stock recommendations & strategies
async function populateTodayBacktestRecommendations() {
    const container = document.getElementById('backtest-today-recommendations');
    if (!container) return;

    if (typeof calculateStockRatings !== 'function') {
        container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 20px; color: var(--text-secondary); font-size: 0.75rem;">Không tìm thấy thư viện tính toán sức mạnh.</div>`;
        return;
    }

    const ratings = calculateStockRatings() || [];
    if (ratings.length === 0) {
        container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 20px; color: var(--text-secondary); font-size: 0.75rem;">Chưa có dữ liệu giá. Hãy nạp file Excel hoặc chạy Tính toán xếp hạng tại tab Radar Chiến thuật để cập nhật đề xuất.</div>`;
        return;
    }

    // Filter valid recommendations (must have valid backtest results)
    const validRecs = ratings.filter(r => r.backtestName && r.backtestName !== 'N/A');
    
    // Sort by totalScore descending to always select the top performing stocks
    validRecs.sort((a, b) => b.totalScore - a.totalScore);

    // Take top 3 recommendations
    const topRecs = validRecs.slice(0, 3);

    if (topRecs.length === 0) {
        container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 20px; color: var(--text-secondary); font-size: 0.75rem;">Không tìm thấy mã nào đủ dữ liệu kỹ thuật để đề xuất hôm nay.</div>`;
        return;
    }

    container.innerHTML = topRecs.map(r => {
        const profitColor = r.backtestProfit >= 0 ? '#10b981' : '#ef4444';
        return `
            <div class="recommendation-card" style="background: rgba(15, 23, 42, 0.45); border: 1px solid var(--border-color); border-radius: 8px; padding: 12px 14px; display: flex; flex-direction: column; justify-content: space-between; transition: all 0.2s;" onmouseover="this.style.background='rgba(99,102,241,0.08)'" onmouseout="this.style.background='rgba(15, 23, 42, 0.45)'">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
                    <div>
                        <span style="font-size: 0.95rem; font-weight: 700; color: var(--accent-color);">${r.ticker}</span>
                        <span style="font-size: 0.65rem; color: #10b981; background: rgba(16,185,129,0.1); padding: 2px 6px; border-radius: 4px; margin-left: 6px; font-weight: 600;">Sức mạnh: ${r.totalScore}đ</span>
                    </div>
                    <span style="font-size: 0.68rem; color: var(--text-secondary);">${r.rrgQuadrant}</span>
                </div>
                <div style="margin-bottom: 10px;">
                    <div style="font-size: 0.7rem; color: var(--text-secondary); margin-bottom: 2px;">Chiến thuật khuyến nghị:</div>
                    <div style="font-size: 0.78rem; font-weight: 700; color: var(--text-primary);">${r.backtestName}</div>
                    <div style="font-size: 0.72rem; color: ${profitColor}; font-weight: 600; margin-top: 2px;">
                        Hiệu suất: ${r.backtestProfit >= 0 ? '+' : ''}${r.backtestProfit.toFixed(1)}% <span style="font-size:0.68rem; color:var(--text-secondary);">(${r.backtestOrders} lệnh)</span>
                    </div>
                </div>
                <button onclick="applyTodayRecommendation('${r.ticker}', '${r.backtestName}')" class="date-filter-btn" style="width: 100%; font-size: 0.7rem; padding: 5px; cursor: pointer; text-align: center; font-weight: 600;">
                    <i class="fa-solid fa-play" style="margin-right: 4px;"></i> Áp dụng &amp; Vẽ biểu đồ
                </button>
            </div>
        `;
    }).join('');
}

// Populate holdings recommendations & strategies
async function populateHoldingsBacktestRecommendations() {
    const container = document.getElementById('backtest-holdings-recommendations');
    if (!container) return;

    if (typeof calculateStockRatings !== 'function') {
        container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 20px; color: var(--text-secondary); font-size: 0.75rem;">Không tìm thấy thư viện tính toán sức mạnh.</div>`;
        return;
    }

    // Get active holdings from globalTradeData
    let holdings = [];
    if (typeof globalTradeData !== 'undefined' && globalTradeData && globalTradeData.length > 0) {
        const tickerStats = {};
        
        // Sort trades chronologically to ensure FIFO logic matches the actual order of execution
        const sortedTrades = [...globalTradeData].sort((a, b) => {
            const dateA = typeof parseDate === 'function' ? parseDate(a["Ngày"]) : new Date(a["Ngày"]);
            const dateB = typeof parseDate === 'function' ? parseDate(b["Ngày"]) : new Date(b["Ngày"]);
            return dateA - dateB;
        });

        sortedTrades.forEach(row => {
            const type = row["Tên lệnh"] ? row["Tên lệnh"].toLowerCase().trim() : "";
            const ticker = row["Mã"] ? row["Mã"].toUpperCase().trim() : '';
            const vol = parseFloat(row["Khối lượng"]) || 0;
            if (!ticker || !vol) return;

            if (!tickerStats[ticker]) {
                tickerStats[ticker] = { buyLots: [] };
            }

            if (type === 'mua') {
                tickerStats[ticker].buyLots.push({ vol });
            } else if (type === 'bán') {
                let remainingSellVol = vol;
                while (remainingSellVol > 0.001 && tickerStats[ticker].buyLots.length > 0) {
                    const lot = tickerStats[ticker].buyLots[0];
                    if (lot.vol <= remainingSellVol) {
                        remainingSellVol -= lot.vol;
                        tickerStats[ticker].buyLots.shift();
                    } else {
                        lot.vol -= remainingSellVol;
                        remainingSellVol = 0;
                    }
                }
            }
        });

        for (const [ticker, stats] of Object.entries(tickerStats)) {
            const remaining = stats.buyLots.reduce((sum, lot) => sum + lot.vol, 0);
            if (remaining > 0.01) {
                holdings.push(ticker);
            }
        }
    }

    if (holdings.length === 0) {
        container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 15px; color: var(--text-secondary); font-size: 0.72rem;">Không phát hiện cổ phiếu nào đang giữ vị thế trong sổ lệnh hiện hành.</div>`;
        return;
    }

    const ratings = calculateStockRatings() || [];
    if (ratings.length === 0) {
        container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 15px; color: var(--text-secondary); font-size: 0.72rem;">Chưa có dữ liệu xếp hạng. Vui lòng nạp giá hoặc chạy Radar.</div>`;
        return;
    }

    // Filter ratings for tickers that are in holdings
    const holdingsRatings = ratings.filter(r => holdings.includes(r.ticker) && r.backtestName && r.backtestName !== 'N/A');

    if (holdingsRatings.length === 0) {
        container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 15px; color: var(--text-secondary); font-size: 0.72rem;">Không tìm thấy dữ liệu giả lập chiến thuật cho các mã đang nắm giữ.</div>`;
        return;
    }

    // Sort by totalScore descending
    holdingsRatings.sort((a, b) => b.totalScore - a.totalScore);

    container.innerHTML = holdingsRatings.map(r => {
        // Run analyzeTickerToday to get real-time trading advice!
        const advice = typeof analyzeTickerToday === 'function' ? analyzeTickerToday(r.ticker) : null;
        
        let adviceBadge = '';
        let adviceText = '';
        if (advice) {
            adviceBadge = `<span style="font-size: 0.65rem; color: #fff; background: ${advice.actionColor}; padding: 2px 6px; border-radius: 4px; font-weight: 700; text-transform: uppercase; margin-left: 6px;">${advice.action}</span>`;
            adviceText = `
                <div style="margin-top: 8px; border-top: 1px dashed var(--border-color); padding-top: 8px;">
                    <div style="font-size: 0.68rem; color: var(--text-secondary);"><i class="fa-solid fa-lightbulb" style="color: #f59e0b; margin-right: 4px;"></i> Lời khuyên giao dịch:</div>
                    <div style="font-size: 0.72rem; color: var(--text-primary); font-weight: 500; margin-top: 2px; line-height: 1.3;">${advice.strategyText}</div>
                    <div style="font-size: 0.65rem; color: var(--text-secondary); margin-top: 3px; font-style: italic; line-height: 1.2;">Lý do: ${advice.reasonText}</div>
                    <div style="display: flex; gap: 10px; font-size: 0.65rem; font-weight: 600; margin-top: 6px; color: var(--text-secondary);">
                        <span>Mục tiêu: <b style="color:#10b981;">${advice.targetProfit ? advice.targetProfit.toFixed(1) : ''}</b></span>
                        <span>Cắt lỗ: <b style="color:#ef4444;">${advice.stopLoss ? advice.stopLoss.toFixed(1) : ''}</b></span>
                    </div>
                </div>
            `;
        }

        const profitColor = r.backtestProfit >= 0 ? '#10b981' : '#ef4444';
        return `
            <div class="recommendation-card" style="background: rgba(15, 23, 42, 0.45); border: 1px solid var(--border-color); border-radius: 8px; padding: 12px 14px; display: flex; flex-direction: column; justify-content: space-between; transition: all 0.2s;" onmouseover="this.style.background='rgba(59,130,246,0.08)'" onmouseout="this.style.background='rgba(15, 23, 42, 0.45)'">
                <div>
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; flex-wrap: wrap; gap: 4px;">
                        <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 4px;">
                            <span style="font-size: 0.95rem; font-weight: 700; color: #3b82f6;">${r.ticker}</span>
                            <span style="font-size: 0.65rem; color: #3b82f6; background: rgba(59,130,246,0.1); padding: 2px 6px; border-radius: 4px; font-weight: 600;">Sức mạnh: ${r.totalScore}đ</span>
                        </div>
                        <div style="display: flex; align-items: center; gap: 4px;">
                            <span style="font-size: 0.68rem; color: var(--text-secondary);">${r.rrgQuadrant}</span>
                            ${adviceBadge}
                        </div>
                    </div>
                    <div style="margin-bottom: 10px;">
                        <div style="font-size: 0.7rem; color: var(--text-secondary); margin-bottom: 2px;">Chiến thuật tốt nhất:</div>
                        <div style="font-size: 0.78rem; font-weight: 700; color: var(--text-primary);">${r.backtestName}</div>
                        <div style="font-size: 0.72rem; color: ${profitColor}; font-weight: 600; margin-top: 2px;">
                            Hiệu suất: ${r.backtestProfit >= 0 ? '+' : ''}${r.backtestProfit.toFixed(1)}% <span style="font-size:0.68rem; color:var(--text-secondary);">(${r.backtestOrders} lệnh)</span>
                        </div>
                    </div>
                    ${adviceText}
                </div>
                <button onclick="applyTodayRecommendation('${r.ticker}', '${r.backtestName}')" class="date-filter-btn" style="width: 100%; font-size: 0.7rem; padding: 5px; cursor: pointer; text-align: center; font-weight: 600; margin-top: 10px;">
                    <i class="fa-solid fa-play" style="margin-right: 4px;"></i> Áp dụng &amp; Vẽ biểu đồ
                </button>
            </div>
        `;
    }).join('');
}
window.populateHoldingsBacktestRecommendations = populateHoldingsBacktestRecommendations;

// Apply selected recommendation to backtester form
function applyTodayRecommendation(ticker, strategyName) {
    const tickerInput = document.getElementById('backtest-ticker-input');
    const strategySelect = document.getElementById('backtest-strategy-select');
    if (!tickerInput || !strategySelect) return;

    tickerInput.value = ticker;

    const stratMap = {
        'Radar & Đề Xuất Confluence': 'radar-recommendation',
        'RSI Pullback': 'rsi-pullback',
        'Volume Surge': 'vol-breakout',
        'MACD Golden Cross': 'macd-cross',
        'EMA9/EMA21 Crossover': 'ma-cross',
        'RRG+RSI+Vol Confluence (Tự chọn)': 'custom-confluence',
        'Bollinger Bands Mean Reversion': 'bb-reversion',
        'RSI Trend Follower': 'rsi-trend',
        'Donchian Breakout': 'donchian-breakout',
        'RRG Leading -> Weakening': 'rrg-leading-weakening',
        'RRG Leading -> Lagging': 'rrg-leading-lagging',
        'RRG Improving -> Weakening': 'rrg-improving-weakening'
    };

    const val = stratMap[strategyName] || 'rsi-pullback';
    strategySelect.value = val;

    // Run the backtest automatically!
    runStrategyBacktest();
}

// Export Market Scan Results to Excel
function exportMarketScanToExcel() {
    if (!lastMarketScanResults || lastMarketScanResults.length === 0) {
        alert("Chưa có dữ liệu quét. Vui lòng chạy 'Quét & Đánh giá toàn bộ mã' trước khi xuất Excel!");
        return;
    }
    
    // Prepare rows for Excel
    const rows = lastMarketScanResults.map(r => ({
        "Mã CP": r.ticker,
        "Chiến thuật tối ưu nhất": r.bestStrategy,
        "Số lệnh": r.orders,
        "Tỷ lệ thắng": (r.winrate || 0).toFixed(1) + "%",
        "Lợi nhuận ròng": (r.netProfit || 0).toFixed(1) + "%",
        "Max Drawdown": (r.mdd || 0).toFixed(1) + "%",
        "Profit Factor": r.pf >= 90 ? "Infinity" : (r.pf || 0).toFixed(2),
        "Điểm Hiệu Quả": Math.round(r.score) + "đ"
    }));
    
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "KhuyenNghi_Backtest");
    XLSX.writeFile(wb, "Quet_Khuyen_Nghi_Chien_Thuat.xlsx");
}

// Bind load to DOM
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBacktestDropdowns);
} else {
    initBacktestDropdowns();
}

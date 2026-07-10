// ===== INDICATORS MODULE =====
function calculateRSIForRating(prices, period = (typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.rsi_period ? INDICATOR_PARAMS.rsi_period : 14)) {
    if (prices.length <= period) return 50;
    let gains = [];
    let losses = [];
    for (let i = 1; i < prices.length; i++) {
        const diff = prices[i] - prices[i - 1];
        gains.push(diff > 0 ? diff : 0);
        losses.push(diff < 0 ? -diff : 0);
    }
    
    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 0; i < period; i++) {
        avgGain += gains[i];
        avgLoss += losses[i];
    }
    avgGain /= period;
    avgLoss /= period;
    
    for (let i = period; i < gains.length; i++) {
        avgGain = (avgGain * (period - 1) + gains[i]) / period;
        avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
    }
    
    if (avgLoss === 0) return 100;
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
}

function calculateSMAForRating(data, period) {
    const sma = [];
    for (let i = 0; i < data.length; i++) {
        if (i < period - 1) {
            let sum = 0;
            for (let j = 0; j <= i; j++) sum += data[j];
            sma.push(sum / (i + 1));
        } else {
            let sum = 0;
            for (let j = 0; j < period; j++) sum += data[i - j];
            sma.push(sum / period);
        }
    }
    return sma;
}

function calculateEMAForRating(prices, period) {
    const ema = [];
    if (prices.length === 0) return ema;
    const k = 2 / (period + 1);
    ema.push(prices[0]);
    for (let i = 1; i < prices.length; i++) {
        ema.push(prices[i] * k + ema[i - 1] * (1 - k));
    }
    return ema;
}

function calculateMACDForRating(closes) {
    const fast = typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.macd_fast ? INDICATOR_PARAMS.macd_fast : 12;
    const slow = typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.macd_slow ? INDICATOR_PARAMS.macd_slow : 26;
    const signal = typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.macd_signal ? INDICATOR_PARAMS.macd_signal : 9;
    
    if (closes.length < slow) return { macd: 0, signal: 0 };
    const emaFast = calculateEMAForRating(closes, fast);
    const emaSlow = calculateEMAForRating(closes, slow);
    const macdLine = [];
    for (let i = 0; i < closes.length; i++) {
        macdLine.push(emaFast[i] - emaSlow[i]);
    }
    const signalLine = calculateEMAForRating(macdLine, signal);
    return {
        macd: macdLine[macdLine.length - 1] || 0,
        signal: signalLine[signalLine.length - 1] || 0
    };
}

function calculateBollingerBandsForRating(closes, period = (typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.bollinger_period ? INDICATOR_PARAMS.bollinger_period : 20)) {
    if (closes.length < period) return { middle: 0, lower: 0 };
    const slice = closes.slice(closes.length - period);
    const middle = slice.reduce((sum, v) => sum + v, 0) / period;
    const variance = slice.reduce((sum, v) => sum + Math.pow(v - middle, 2), 0) / period;
    const sd = Math.sqrt(variance);
    const stdDev = typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.bollinger_stddev !== undefined ? INDICATOR_PARAMS.bollinger_stddev : 2.0;
    return {
        middle: middle,
        lower: middle - stdDev * sd
    };
}

function calculateADXForRating(history, period = 14) {
    if (history.length <= period * 2) return { adx: 0, diPlus: 0, diMinus: 0 };
    let trs = [];
    let dmPlus = [];
    let dmMinus = [];
    for (let i = 1; i < history.length; i++) {
        const curr = history[i];
        const prev = history[i - 1];
        
        const currClose = curr.close || curr.adjusted || 0;
        const prevClose = prev.close || prev.adjusted || 0;
        const currHigh  = curr.high  > 0 ? curr.high  : currClose;
        const currLow   = curr.low   > 0 ? curr.low   : currClose;
        const prevHigh  = prev.high  > 0 ? prev.high  : prevClose;
        const prevLow   = prev.low   > 0 ? prev.low   : prevClose;

        // True Range (TR)
        const tr = Math.max(
            currHigh - currLow,
            Math.abs(currHigh - prevClose),
            Math.abs(currLow - prevClose)
        );
        trs.push(tr);

        // Directional Movement
        const upMove = currHigh - prevHigh;
        const downMove = prevLow - currLow;

        let dp = 0;
        let dm = 0;
        if (upMove > 0 && upMove > downMove) {
            dp = upMove;
        }
        if (downMove > 0 && downMove > upMove) {
            dm = downMove;
        }
        dmPlus.push(dp);
        dmMinus.push(dm);
    }
    
    const trSmooth = calculateEMAForRating(trs, period);
    const dmPlusSmooth = calculateEMAForRating(dmPlus, period);
    const dmMinusSmooth = calculateEMAForRating(dmMinus, period);
    
    const dx = [];
    const len = trSmooth.length;
    for (let i = 0; i < len; i++) {
        const tr = trSmooth[i];
        const dp = dmPlusSmooth[i];
        const dm = dmMinusSmooth[i];
        if (tr === 0) {
            dx.push(0);
            continue;
        }
        const diP = 100 * (dp / tr);
        const diM = 100 * (dm / tr);
        const sum = diP + diM;
        const diff = Math.abs(diP - diM);
        dx.push(sum === 0 ? 0 : 100 * (diff / sum));
    }
    
    const adxList = calculateEMAForRating(dx, period);
    const lastIdx = adxList.length - 1;
    const trLast = trSmooth[lastIdx] || 1;
    return {
        adx: adxList[lastIdx] || 0,
        diPlus: 100 * ((dmPlusSmooth[lastIdx] || 0) / trLast),
        diMinus: 100 * ((dmMinusSmooth[lastIdx] || 0) / trLast)
    };
}

function calculateStochasticForRating(history, period = 14) {
    if (history.length <= period) return { k: 50, d: 50 };
    const rawK = [];
    for (let i = period - 1; i < history.length; i++) {
        const slice = history.slice(i - period + 1, i + 1);
        
        // Find highest high and lowest low
        let max = -Infinity;
        let min = Infinity;
        slice.forEach(p => {
            const c = p.close || p.adjusted || 0;
            const h = p.high > 0 ? p.high : c;
            const l = p.low > 0 ? p.low : c;
            if (h > max) max = h;
            if (l < min) min = l;
        });

        const range = max - min;
        const currentItem = history[i];
        const currentClose = currentItem.close || currentItem.adjusted || 0;
        rawK.push(range === 0 ? 50 : 100 * ((currentClose - min) / range));
    }
    const kList = calculateSMAForRating(rawK, 3);
    const dList = calculateSMAForRating(kList, 3);
    return {
        k: kList[kList.length - 1] || 50,
        d: dList[dList.length - 1] || 50
    };
}

let globalRatingsCache = null;
let globalRatingsCacheBenchmark = "";

function clearRatingsCache() {
    globalRatingsCache = null;
    globalRatingsCacheBenchmark = "";
    const benchmark = localStorage.getItem('rrgBenchmark') || 'VNINDEX';
    localStorage.removeItem(`stockMasterRatingsCache_${benchmark}`);
    localStorage.removeItem('stockMasterRatingsCache_VNINDEX');
    localStorage.removeItem('stockMasterRatingsCache_HNX-INDEX');
}

function calculateStockRatings() {
    const benchmarkSelect = document.getElementById('rrg-benchmark-select');
    let benchmark = benchmarkSelect ? benchmarkSelect.value.toUpperCase().trim() : '';
    if (!benchmark) {
        benchmark = localStorage.getItem('rrgBenchmark') || 'VNINDEX';
    }

    if (globalRatingsCache && globalRatingsCache.length > 0 && globalRatingsCacheBenchmark === benchmark) {
        return globalRatingsCache;
    }

    // Try loading from localStorage cache
    const cachedStr = localStorage.getItem(`stockMasterRatingsCache_${benchmark}`);
    if (cachedStr) {
        try {
            const cachedRatings = JSON.parse(cachedStr);
            if (cachedRatings && cachedRatings.length > 0) {
                globalRatingsCache = cachedRatings;
                globalRatingsCacheBenchmark = benchmark;
                return cachedRatings;
            }
        } catch (e) {
            console.error("Lỗi parse cache xếp hạng từ localStorage:", e);
        }
    }

    const ratings = [];
    let benchmarkData = historicalPricesCache[benchmark] || [];
    
    // Robust date standardization helper (returns YYYY-MM-DD)
    const getStandardDateStr = (d) => {
        if (!d) return '';
        let dateObj = null;
        if (typeof d.dateVal === 'number' && d.dateVal > 0) {
            dateObj = new Date(d.dateVal);
        } else if (d.dateVal instanceof Date) {
            dateObj = d.dateVal;
        }
        if (dateObj) {
            const y = dateObj.getFullYear();
            const m = String(dateObj.getMonth() + 1).padStart(2, '0');
            const day = String(dateObj.getDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        }
        if (d.dateStr) {
            const p = d.dateStr.trim().split('/');
            if (p.length === 3) return `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
            const p2 = d.dateStr.trim().split('-');
            if (p2.length === 3) return `${p2[0].padStart(4, '20')}-${p2[1].padStart(2, '0')}-${p2[2].padStart(2, '0')}`;
        }
        return '';
    };

    const getTimestamp = (d) => {
        if (!d) return 0;
        if (typeof d.dateVal === 'number' && d.dateVal > 0) return d.dateVal;
        if (d.dateVal instanceof Date) return d.dateVal.getTime();
        const std = getStandardDateStr(d);
        return std ? new Date(std).getTime() : 0;
    };

    // Sort benchmark ascending for aligned dates
    benchmarkData = [...benchmarkData].sort((a, b) => getTimestamp(a) - getTimestamp(b));
    
    // Build standardized benchMap
    const benchMap = {};
    benchmarkData.forEach(p => {
        const std = getStandardDateStr(p);
        if (std) {
            benchMap[std] = parseFloat(p.close) || 0;
        }
    });

    const allStoredTickers = Object.keys(historicalPricesCache).filter(tk => tk !== benchmark);

    allStoredTickers.forEach(tk => {
        try {
            let tkData = historicalPricesCache[tk] || [];
            if (tkData.length === 0) return;

        // Sort ascending
        tkData = [...tkData].sort((a, b) => getTimestamp(a) - getTimestamp(b));

        // Slice to last 150 sessions for high performance indicators calculation (Wilder's EMA stabilizes after 100+ periods)
        const analysisData = tkData.slice(-150);

        const closes = analysisData.map(p => p.close);
        const volumes = analysisData.map(p => p.volume || 0);
        
        const latestPrice = closes[closes.length - 1];
        const latestVol = volumes[volumes.length - 1];

        // 1. RRG (15%)
        const alignedDates = [];
        const rsValues = [];
        analysisData.forEach(p => {
            const std = getStandardDateStr(p);
            const benchClose = benchMap[std] || 0;
            if (benchClose > 0) {
                alignedDates.push(p.dateStr || p.date);
                rsValues.push((p.adjusted || p.close) / benchClose);
            }
        });

        let rrgQuadrant = 'Lagging';
        let rrgRatio = 100;
        let rrgMomentum = 100;
        let rrgScore = 0;

        if (rsValues.length >= 26) {
            const rs1 = calculateSMAForRating(rsValues, 12);
            const rs2 = calculateSMAForRating(rsValues, 26);
            const rsRatioList = [];
            for (let i = 0; i < rsValues.length; i++) {
                const r2 = rs2[i];
                rsRatioList.push(r2 === 0 ? 100 : 100 * (rs1[i] / r2));
            }
            const rm2 = calculateSMAForRating(rsRatioList, 9);
            const rsMomentumList = [];
            for (let i = 0; i < rsRatioList.length; i++) {
                const m2 = rm2[i];
                rsMomentumList.push(m2 === 0 ? 100 : 100 * (rsRatioList[i] / m2));
            }
            const len = rsRatioList.length;
            rrgRatio = rsRatioList[len - 1];
            rrgMomentum = rsMomentumList[len - 1];

            if (rrgRatio >= 100 && rrgMomentum >= 100) {
                rrgQuadrant = 'Leading';
                rrgScore = 15;
            } else if (rrgRatio < 100 && rrgMomentum >= 100) {
                rrgQuadrant = 'Improving';
                rrgScore = 10;
            } else if (rrgRatio >= 100 && rrgMomentum < 100) {
                rrgQuadrant = 'Weakening';
                rrgScore = 7;
            } else {
                rrgQuadrant = 'Lagging';
                rrgScore = 2;
            }
        }

        // 2. RSI (15%)
        const rsiVal = calculateRSIForRating(closes, 14);
        let rsiScore = 0;
        if (rsiVal >= 45 && rsiVal <= 55) {
            rsiScore = 15;
        } else if (rsiVal < 45) {
            rsiScore = Math.max(0, 15 * (rsiVal - 30) / 15);
        } else {
            rsiScore = Math.max(0, 15 * (70 - rsiVal) / 15);
        }
        rsiScore = Math.round(rsiScore);

        // 3. Xu hướng (30%) - MA Trend (15đ) & ADX (15đ)
        let maScore = 0;
        let aboveMA50 = false;
        let aboveMA200 = false;
        if (closes.length >= 50) {
            const last50 = closes.slice(closes.length - 50);
            const ma50 = last50.reduce((sum, v) => sum + v, 0) / 50;
            if (latestPrice > ma50) {
                aboveMA50 = true;
                maScore += 7.5;
            }
        }
        if (closes.length >= 200) {
            const last200 = closes.slice(closes.length - 200);
            const ma200 = last200.reduce((sum, v) => sum + v, 0) / 200;
            if (latestPrice > ma200) {
                aboveMA200 = true;
                maScore += 7.5;
            }
        } else if (tkData.length >= 200) { // Check original length if sliced closes is under 200
            const origCloses = tkData.map(p => p.close);
            const ma200 = origCloses.slice(-200).reduce((sum, v) => sum + v, 0) / 200;
            if (latestPrice > ma200) {
                aboveMA200 = true;
                maScore += 7.5;
            }
        }
        maScore = Math.round(maScore);

        let adxScore = 0;
        const adxResult = calculateADXForRating(analysisData, 14);
        if (adxResult.diPlus > adxResult.diMinus) {
            if (adxResult.adx > 25) {
                adxScore = 15;
            } else {
                adxScore = 5;
            }
        }

        const trendScore = maScore + adxScore;

        // 4. Động lượng (25%) - MACD (15đ) & Stochastic (10đ)
        let macdScore = 0;
        const macdResult = calculateMACDForRating(closes);
        if (macdResult.macd > macdResult.signal) macdScore += 8;
        if (macdResult.macd > 0) macdScore += 7;

        let stochScore = 0;
        const stochResult = calculateStochasticForRating(analysisData, 14);
        if (stochResult.k > stochResult.d) {
            if (stochResult.k < 30) {
                stochScore = 10;
            } else {
                stochScore = 5;
            }
        }

        const momentumScore = macdScore + stochScore;

        // 5. Vol & BB (20%) - Vol Breakout (10đ) & Bollinger Bands (10đ)
        let volScore = 0;
        let volRatio = 0;
        if (volumes.length >= 21) {
            const last20Vol = volumes.slice(volumes.length - 21, volumes.length - 1);
            const volSma20 = last20Vol.reduce((sum, v) => sum + v, 0) / 20;
            volRatio = volSma20 > 0 ? latestVol / volSma20 : 0;
            if (volRatio > 2.0) volScore = 10;
            else if (volRatio > 1.5) volScore = 7;
            else if (volRatio > 1.0) volScore = 3;
        }

        let bbScore = 0;
        const bbResult = calculateBollingerBandsForRating(closes, 20);
        if (bbResult.middle > 0) {
            if (latestPrice > bbResult.middle) bbScore += 5;
            if (latestPrice >= bbResult.lower && latestPrice <= bbResult.lower * 1.02) bbScore += 5;
        }

        const volBBScore = volScore + bbScore;

        // Run backtest evaluation (15%)
        let backtestRes = { name: 'N/A', profit: 0, score: 0, orders: 0 };
        try {
            backtestRes = getBestBacktestForRating(tkData, benchmarkData);
        } catch (e) {
            console.error(`Lỗi chạy backtest rating cho mã ${tk}:`, e);
        }

        const totalScore = Math.round(rrgScore + rsiScore + trendScore + momentumScore + volBBScore + backtestRes.score);

        ratings.push({
            ticker: tk,
            rrgQuadrant,
            rrgScore,
            rsiVal,
            rsiScore,
            aboveMA50,
            aboveMA200,
            maScore,
            adxScore,
            adxVal: adxResult.adx,
            trendScore,
            macdScore,
            macdVal: macdResult.macd,
            macdSignal: macdResult.signal,
            stochScore,
            stochK: stochResult.k,
            stochD: stochResult.d,
            momentumScore,
            volRatio,
            volScore,
            bbScore,
            volBBScore,
            backtestName: backtestRes.name,
            backtestProfit: backtestRes.profit,
            backtestScore: backtestRes.score,
            backtestOrders: backtestRes.orders,
            totalScore
        });
        } catch (err) {
            console.error(`Lỗi phân tích chỉ báo xếp hạng cho mã ${tk}:`, err);
        }
    });

    globalRatingsCache = ratings;
    globalRatingsCacheBenchmark = benchmark;
    try {
        localStorage.setItem(`stockMasterRatingsCache_${benchmark}`, JSON.stringify(ratings));
    } catch (e) {
        console.error("Lỗi lưu cache xếp hạng vào localStorage:", e);
    }
    return ratings;
}

function analyzeTickerToday(ticker) {
    if (!ticker) return null;
    ticker = ticker.toUpperCase().trim();
    const histData = historicalPricesCache[ticker] || [];
    if (histData.length === 0) return null;

    const sortedHist = [...histData].sort((a, b) => (a.dateVal || 0) - (b.dateVal || 0));
    if (sortedHist.length < 50) return null;

    const closes = sortedHist.map(p => p.close);
    const pCurr = closes[closes.length - 1];

    let ma50 = 0, ma200 = 0;
    if (closes.length >= 50) {
        ma50 = closes.slice(-50).reduce((sum, v) => sum + v, 0) / 50;
    }
    if (closes.length >= 200) {
        ma200 = closes.slice(-200).reduce((sum, v) => sum + v, 0) / 200;
    }

    // Valuation / position logic (loại bỏ phiên hiện tại khi tính đỉnh/đáy lịch sử)
    const historicalCloses = closes.slice(0, -1);
    
    // Đỉnh yếu / Đáy yếu: 20 phiên
    const shortTermCloses = historicalCloses.slice(-20);
    const weakHigh = shortTermCloses.length > 0 ? Math.max(...shortTermCloses) : 0;
    const weakLow = shortTermCloses.length > 0 ? Math.min(...shortTermCloses) : 0;

    // Đỉnh mạnh / Đáy mạnh: 250 phiên
    const strongHigh = historicalCloses.length > 0 ? Math.max(...historicalCloses.slice(-250)) : 0;
    const strongLow = historicalCloses.length > 0 ? Math.min(...historicalCloses.slice(-250)) : 0;

    let valuation = "Trung bình";
    if (strongHigh > 0 && pCurr >= strongHigh * 0.98) {
        valuation = "Vượt đỉnh 1 năm (Breakout)";
    } else if (strongLow > 0 && pCurr <= strongLow * 1.03) {
        valuation = "Rẻ (Gần đáy mạnh)";
    } else if (weakHigh > 0 && pCurr >= weakHigh * 0.97) {
        valuation = "Đắt (Gần đỉnh yếu)";
    } else if (weakLow > 0 && pCurr <= weakLow * 1.03) {
        valuation = "Rẻ (Gần đáy yếu)";
    }

    const rsiVal = calculateRSIForRating(closes, 14);

    // Calculate Volume Ratio
    const volumes = sortedHist.map(p => p.volume || 0);
    const latestVol = volumes[volumes.length - 1];
    const prevVolAvg = volumes.slice(-21, -1).reduce((sum, v) => sum + v, 0) / 20;
    const volRatio = prevVolAvg > 0 ? latestVol / prevVolAvg : 1;

    // RRG status today
    const benchmark = 'VNINDEX';
    const benchData = historicalPricesCache[benchmark] || [];
    const benchMap = rrgBuildBenchMap(benchData);
    let rrgQuadrant = "Lagging";
    const alignedDates = [];
    const rsValues = [];
    sortedHist.forEach(p => {
        const benchClose = rrgGetBenchClose(p, benchMap);
        if (benchClose > 0) {
            alignedDates.push(p.dateStr);
            rsValues.push((p.adjusted || p.close) / benchClose);
        }
    });

    if (rsValues.length >= 26) {
        const rs1 = typeof calculateSMAForRating === 'function' ? calculateSMAForRating(rsValues, 12) : calcSMA(rsValues, 12);
        const rs2 = typeof calculateSMAForRating === 'function' ? calculateSMAForRating(rsValues, 26) : calcSMA(rsValues, 26);
        const rsRatioList = [];
        for (let i = 0; i < rsValues.length; i++) {
            const r2 = rs2[i];
            rsRatioList.push(r2 === 0 ? 100 : 100 * (rs1[i] / r2));
        }
        const rm2 = typeof calculateSMAForRating === 'function' ? calculateSMAForRating(rsRatioList, 9) : calcSMA(rsRatioList, 9);
        const rsMomentumList = [];
        for (let i = 0; i < rsRatioList.length; i++) {
            const m2 = rm2[i];
            rsMomentumList.push(m2 === 0 ? 100 : 100 * (rsRatioList[i] / m2));
        }
        const rCurr = rsRatioList[rsRatioList.length - 1];
        const mCurr = rsMomentumList[rsMomentumList.length - 1];

        if (rCurr >= 100 && mCurr >= 100) rrgQuadrant = "Leading";
        else if (rCurr < 100 && mCurr >= 100) rrgQuadrant = "Improving";
        else if (rCurr >= 100 && mCurr < 100) rrgQuadrant = "Weakening";
        else rrgQuadrant = "Lagging";
    }

    // Compute MACD, Bollinger Bands, ADX for richer recommendation
    let macdBullish = null; // null = not enough data
    let macdHistVal = 0;
    if (closes.length >= 35) {
        const macdR = calculateMACDForRating(closes);
        macdHistVal = macdR.macd - macdR.signal;
        macdBullish = (macdR.macd > macdR.signal);
    }

    let bbPosRatio = 0.5; // 0 = lower band, 1 = upper band
    let bbAvailable = false;
    if (closes.length >= 20) {
        const bbR = calculateBollingerBandsForRating(closes, 20);
        const bbMid = bbR.middle;
        const bbLow = bbR.lower;
        const bbUp = bbMid + (bbMid - bbLow);
        const bbRng = bbUp - bbLow;
        if (bbRng > 0) {
            bbPosRatio = Math.max(0, Math.min(1, (pCurr - bbLow) / bbRng));
            bbAvailable = true;
        }
    }

    let adxStrong = false;
    let adxBullish = null; // null = not enough data
    let adxVal = 0;
    if (sortedHist.length >= 40) {
        const adxR = calculateADXForRating(sortedHist, 14);
        adxVal = adxR.adx;
        adxStrong = (adxR.adx >= 25);
        adxBullish = (adxR.diPlus > adxR.diMinus);
    }

    // Score confirmations for action decision
    let bullConfirm = 0, bearConfirm = 0;
    if (macdBullish === true) bullConfirm++;
    if (macdBullish === false) bearConfirm++;
    if (bbAvailable && bbPosRatio < 0.3) bullConfirm++; // near lower band = buy zone
    if (bbAvailable && bbPosRatio > 0.7) bearConfirm++; // near upper band = sell zone
    if (adxBullish === true && adxStrong) bullConfirm++;
    if (adxBullish === false && adxStrong) bearConfirm++;

    // Determine Action and strategy recommendation
    let action = "QUAN SÁT";
    let actionColor = "#f59e0b"; // Warning amber
    let strategyText = "";
    let reasonText = "";

    // Trend description
    let trendDesc = "Sideways";
    if (ma50 > 0 && ma200 > 0) {
        if (pCurr > ma50 && pCurr > ma200) {
            trendDesc = "Uptrend mạnh (trên MA50 & MA200)";
        } else if (pCurr > ma50) {
            trendDesc = "Uptrend ngắn hạn (trên MA50, dưới MA200)";
        } else if (pCurr > ma200) {
            trendDesc = "Downtrend ngắn hạn nhưng giữ được MA200 dài hạn";
        } else {
            trendDesc = "Downtrend (dưới MA50 & MA200)";
        }
    }

    const macdLabel = macdBullish === null ? '' : (macdBullish ? `MACD bullish` : `MACD bearish`);
    const bbLabel = bbAvailable ? (bbPosRatio < 0.3 ? `BB gần đáy dải` : bbPosRatio > 0.7 ? `BB gần đỉnh dải` : `BB giữa dải`) : '';
    const adxLabel = adxBullish === null ? '' : (adxStrong ? (adxBullish ? `ADX ${adxVal.toFixed(0)} Uptrend` : `ADX ${adxVal.toFixed(0)} Downtrend`) : `ADX ${adxVal.toFixed(0)} (xu hướng yếu)`);

    // Scoring for recommendation — combine old signals + new confirmations
    if (valuation.includes("Rẻ (Gần đáy mạnh)") || valuation.includes("Rẻ (Gần đáy yếu)") || valuation.includes("Vượt đỉnh") || rsiVal < 30 || rrgQuadrant === "Improving") {
        if (rsiVal < 30 || (bullConfirm >= 2 && bbAvailable && bbPosRatio < 0.25)) {
            action = "MUA MẠNH (Quá bán)";
            actionColor = "#10b981"; // Success green
            strategyText = "Vùng giá quá bán cực kỳ hấp dẫn. Mua gom tích sản cho mục tiêu trung và dài hạn.";
            reasonText = `RSI=${rsiVal.toFixed(0)} quá bán${macdLabel ? ', ' + macdLabel : ''}${bbLabel ? ', ' + bbLabel : ''}. ${bullConfirm}/${3} chỉ báo xác nhận vùng mua.`;
        } else if (valuation.includes("Vượt đỉnh")) {
            action = "MUA BREAKOUT (Đua lệnh)";
            actionColor = "#3b82f6"; // Info blue
            strategyText = "Mua breakout theo đà tăng trưởng. Phù hợp giao dịch ngắn hạn theo xu hướng dòng tiền mạnh.";
            reasonText = `Giá vượt đỉnh lịch sử 1 năm (${strongHigh.toFixed(2)})${adxLabel ? '. ' + adxLabel : ''}. Xu hướng ${trendDesc}.`;
        } else {
            action = "MUA TÍCH LŨY";
            actionColor = "#10b981";
            strategyText = "Mua gom từng phần khi rung lắc. Tập trung tích lũy tại các vùng hỗ trợ gần nhất.";
            reasonText = `Định giá '${valuation}', RRG '${rrgQuadrant}'${macdLabel ? ', ' + macdLabel : ''}. ${bullConfirm} tín hiệu xác nhận xu hướng tăng.`;
        }
    } else if (valuation.includes("Đắt (Gần đỉnh yếu)") || rsiVal > 70 || rrgQuadrant === "Weakening") {
        if (rsiVal > 70 || (bearConfirm >= 2 && bbAvailable && bbPosRatio > 0.75)) {
            action = "BÁN CHỐT LỜI (Quá mua)";
            actionColor = "#ef4444"; // Danger red
            strategyText = "Chủ động chốt lời từng phần (30-50% vị thế) để bảo toàn lợi nhuận. Tránh mua đuổi giá.";
            reasonText = `RSI=${rsiVal.toFixed(0)} quá mua${macdLabel ? ', ' + macdLabel : ''}${bbLabel ? ', ' + bbLabel : ''}. ${bearConfirm}/${3} chỉ báo xác nhận vùng bán.`;
        } else {
            action = "BÁN GIẢM TỶ TRỌNG";
            actionColor = "#ef4444";
            strategyText = "Hạ tỷ trọng margin, bán cơ cấu danh mục sang các mã khỏe hơn. Phòng thủ tài khoản.";
            reasonText = `Giá gặp kháng cự đỉnh hoặc RRG '${rrgQuadrant}'${adxLabel ? '. ' + adxLabel : ''}. ${bearConfirm} tín hiệu xác nhận áp lực bán.`;
        }
    } else {
        // Sideways / Hold — use confirmations to tilt
        if (pCurr > ma50 && rrgQuadrant === "Leading" && bullConfirm >= 2) {
            action = "NẮM GIỮ";
            actionColor = "#10b981";
            strategyText = "Tiếp tục nắm giữ vị thế hiện tại, nâng chặn lãi (trailing stop) theo đường MA50.";
            reasonText = `RRG Leading, ${bullConfirm} chỉ báo xác nhận uptrend (${[macdLabel, bbLabel, adxLabel].filter(Boolean).join(', ')}).`;
        } else if (bearConfirm >= 2) {
            action = "THẬN TRỌNG";
            actionColor = "#f97316";
            strategyText = "Có dấu hiệu suy yếu từ nhiều chỉ báo. Không mở vị thế mới, cân nhắc chốt lãi một phần.";
            reasonText = `${bearConfirm} chỉ báo xác nhận áp lực bán (${[macdLabel, bbLabel, adxLabel].filter(Boolean).join(', ')}).`;
        } else {
            action = "QUAN SÁT";
            actionColor = "#f59e0b";
            strategyText = "Tạm thời quan sát, không mở vị thế mua mới. Chờ đợi tín hiệu bùng nổ khối lượng hoặc phản ứng tại hỗ trợ.";
            reasonText = `Giá đang lơ lửng ở vùng định giá trung bình. Vol ratio x${volRatio.toFixed(1)}, ${adxLabel || 'xu hướng chưa rõ ràng'}.`;
        }
    }

    // Calculate levels
    const stopLoss = (pCurr * 0.93);
    const targetProfit = (pCurr * 1.15);

    return {
        ticker,
        pCurr,
        rsiVal,
        trendDesc,
        valuation,
        rrgQuadrant,
        volRatio,
        macdBullish,
        macdHistVal,
        bbPosRatio,
        bbAvailable,
        adxVal,
        adxStrong,
        adxBullish,
        bullConfirm,
        bearConfirm,
        action,
        actionColor,
        strategyText,
        reasonText,
        stopLoss,
        targetProfit
    };
}

function generateOrderEvaluationNote(tradeRowOrTicker, tickerOrDateStr, dateStrOrType, typeOrPrice, priceIfFive) {
    let tradeRow = null;
    let ticker, dateStr, type, price;
    if (priceIfFive !== undefined) {
        tradeRow = tradeRowOrTicker;
        ticker = tickerOrDateStr;
        dateStr = dateStrOrType;
        type = typeOrPrice;
        price = priceIfFive;
    } else {
        ticker = tradeRowOrTicker;
        dateStr = tickerOrDateStr;
        type = dateStrOrType;
        price = typeOrPrice;
    }

    if (!ticker || !dateStr || !price) return "";
    
    ticker = ticker.toUpperCase().trim();
    const histData = historicalPricesCache[ticker] || [];
    if (histData.length === 0) return "";

    let targetTime = 0;
    try {
        let parts;
        if (dateStr.includes('-')) {
            parts = dateStr.split('-');
            targetTime = new Date(parts[0], parts[1]-1, parts[2]).getTime();
        } else if (dateStr.includes('/')) {
            parts = dateStr.split('/');
            targetTime = new Date(parts[2], parts[1]-1, parts[0]).getTime();
        } else {
            targetTime = new Date(dateStr).getTime();
        }
    } catch(e) {
        return "";
    }

    const sortedHist = [...histData].sort((a, b) => (a.dateVal || 0) - (b.dateVal || 0));
    
    let recordIndex = -1;
    for (let i = 0; i < sortedHist.length; i++) {
        if (sortedHist[i].dateVal === targetTime || sortedHist[i].dateStr === dateStr) {
            recordIndex = i;
            break;
        }
    }
    
    if (recordIndex === -1) {
        for (let i = sortedHist.length - 1; i >= 0; i--) {
            if (sortedHist[i].dateVal <= targetTime) {
                recordIndex = i;
                break;
            }
        }
    }

    if (recordIndex === -1) return "";

    const sliceData = sortedHist.slice(0, recordIndex + 1);
    if (sliceData.length < 26) return "";

    const closes = sliceData.map(p => p.close);
    const pCurr = closes[closes.length - 1];

    // Lấy thông tin RRG
    const benchmark = 'VNINDEX';
    const benchData = historicalPricesCache[benchmark] || [];
    const sortedBench = [...benchData]
        .sort((a, b) => (a.dateVal || 0) - (b.dateVal || 0))
        .filter(b => b.dateVal <= targetTime);
    const benchMap = rrgBuildBenchMap(sortedBench);

    let rrgQuadrant = "";
    let rCurr = 100, mCurr = 100;
    const alignedDates = [];
    const rsValues = [];
    sliceData.forEach(p => {
        const benchClose = rrgGetBenchClose(p, benchMap);
        if (benchClose > 0) {
            alignedDates.push(p.dateStr);
            rsValues.push(p.close / benchClose);
        }
    });

    if (rsValues.length >= 26) {
        const rs1 = typeof calculateSMAForRating === 'function' ? calculateSMAForRating(rsValues, 12) : calcSMA(rsValues, 12);
        const rs2 = typeof calculateSMAForRating === 'function' ? calculateSMAForRating(rsValues, 26) : calcSMA(rsValues, 26);
        const rsRatioList = [];
        for (let i = 0; i < rsValues.length; i++) {
            const r2 = rs2[i];
            rsRatioList.push(r2 === 0 ? 100 : 100 * (rs1[i] / r2));
        }
        const rm2 = typeof calculateSMAForRating === 'function' ? calculateSMAForRating(rsRatioList, 9) : calcSMA(rsRatioList, 9);
        const rsMomentumList = [];
        for (let i = 0; i < rsRatioList.length; i++) {
            const m2 = rm2[i];
            rsMomentumList.push(m2 === 0 ? 100 : 100 * (rsRatioList[i] / m2));
        }
        rCurr = rsRatioList[rsRatioList.length - 1];
        mCurr = rsMomentumList[rsMomentumList.length - 1];

        if (rCurr >= 100 && mCurr >= 100) rrgQuadrant = "Leading";
        else if (rCurr < 100 && mCurr >= 100) rrgQuadrant = "Improving";
        else if (rCurr >= 100 && mCurr < 100) rrgQuadrant = "Weakening";
        else rrgQuadrant = "Lagging";
    }

    const isBuy = (type === 'buy' || type === 'Mua');

    // === CÁC TIÊU CHÍ CHẤM ĐIỂM THEO THANG ĐIỂM MỚI ===
    const wVnindex     = (SCORING_WEIGHTS.vnindex || SCORING_WEIGHTS_DEFAULT.vnindex).max;
    const wRrg         = (SCORING_WEIGHTS.rrg || SCORING_WEIGHTS_DEFAULT.rrg).max;
    const wVol         = (SCORING_WEIGHTS.volume || SCORING_WEIGHTS_DEFAULT.volume).max;
    const wMaPullback  = (SCORING_WEIGHTS.ma_pullback || SCORING_WEIGHTS_DEFAULT.ma_pullback).max;
    const wRrAtr       = (SCORING_WEIGHTS.rr_atr || SCORING_WEIGHTS_DEFAULT.rr_atr).max;

    // 1. Chấm điểm Trạng thái VN-Index (Xu hướng thị trường chung)
    let vnindexScore = 0;
    const shortSmaPeriod = typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.sma_short_period ? INDICATOR_PARAMS.sma_short_period : 20;
    const longSmaPeriod = typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.sma_long_period ? INDICATOR_PARAMS.sma_long_period : 50;
    let vnindexText = `Dưới MA${shortSmaPeriod}/MA${longSmaPeriod}`;
    
    // Đọc dữ liệu VN-Index tại mốc thời gian của lệnh
    const vniHist = historicalPricesCache['VNINDEX'] || [];
    const vniSlice = vniHist
        .sort((a,b) => (a.dateVal || 0) - (b.dateVal || 0))
        .filter(b => b.dateVal <= targetTime);

    if (vniSlice.length >= longSmaPeriod) {
        const vniCloses = vniSlice.map(p => p.close);
        const vniCurr = vniCloses[vniCloses.length - 1];
        const vniMa20 = vniCloses.slice(-shortSmaPeriod).reduce((sum, v) => sum + v, 0) / shortSmaPeriod;
        const vniMa50 = vniCloses.slice(-longSmaPeriod).reduce((sum, v) => sum + v, 0) / longSmaPeriod;
        if (vniCurr >= vniMa20 && vniCurr >= vniMa50) {
            vnindexScore = wVnindex;
            vnindexText = `Trên MA${shortSmaPeriod} & MA${longSmaPeriod} (Đánh thuận gió)`;
        }
    } else {
        // Fallback sang closes của mã hiện tại nếu VNINDEX rỗng
        const ma20 = closes.slice(-shortSmaPeriod).reduce((sum, v) => sum + v, 0) / shortSmaPeriod;
        const ma50 = closes.slice(-longSmaPeriod).reduce((sum, v) => sum + v, 0) / longSmaPeriod;
        if (pCurr >= ma20 && pCurr >= ma50) {
            vnindexScore = wVnindex;
            vnindexText = `Trên MA${shortSmaPeriod} & MA${longSmaPeriod} (Thuận xu hướng)`;
        }
    }

    // 2. Điểm RRG & Sức mạnh RS
    let rrgScore = 0;
    if (rrgQuadrant === "Leading" || rrgQuadrant === "Improving") {
        rrgScore = wRrg;
    } else if (rrgQuadrant === "Weakening") {
        rrgScore = Math.round(wRrg * 0.5);
    } else {
        rrgScore = Math.round(wRrg * 0.1);
    }

    // 3. Đột phá Khối lượng / Vol
    const vCurr = sliceData[sliceData.length - 1].volume || 0;
    const prevVolumes = sliceData.slice(0, -1).map(p => p.volume || 0);
    const avgVol20 = prevVolumes.length > 0 ? (prevVolumes.slice(-20).reduce((sum, v) => sum + v, 0) / Math.min(20, prevVolumes.length)) : 0;
    const histVolRatio = avgVol20 > 0 ? vCurr / avgVol20 : 1;
    let volumeScore = 0;
    let volText = `Vol x${volRatio.toFixed(1)}`;
    if (histVolRatio >= 1.5) {
        volumeScore = wVol;
        volText += " (Bùng nổ dòng tiền)";
    } else if (histVolRatio >= 1.0) {
        volumeScore = Math.round(wVol * 0.4);
    }

    // 4. Vị thế giá so với nền MA (EMA9 / EMA21)
    let maPullbackScore = 0;
    let pullbackText = "Lơ lửng";
    const shortEmaPeriod = typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.sma_short_period ? INDICATOR_PARAMS.sma_short_period : 9;
    const longEmaPeriod = typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.ema_short_period ? INDICATOR_PARAMS.ema_short_period : 21;
    const ema9List = calculateEMAForRating(closes, shortEmaPeriod);
    const ema21List = calculateEMAForRating(closes, longEmaPeriod);
    const ema9 = ema9List[ema9List.length - 1] || 0;
    const ema21 = ema21List[ema21List.length - 1] || 0;
    if (ema9 > 0 && ema21 > 0) {
        const dist9 = Math.abs(pCurr - ema9) / ema9;
        const dist21 = Math.abs(pCurr - ema21) / ema21;
        if (dist9 <= 0.015 || dist21 <= 0.015) {
            maPullbackScore = wMaPullback;
            pullbackText = `Gần EMA${shortEmaPeriod}/EMA${longEmaPeriod} (Mua Pullback)`;
        }
    }

    // 5. Biên độ R:R và ATR (Tỷ lệ kỳ vọng/rủi ro)
    let trs = [];
    for (let i = 1; i < sliceData.length; i++) {
        const curr = sliceData[i];
        const prev = sliceData[i - 1];
        const currClose = curr.close || 0;
        const prevClose = prev.close || 0;
        const currHigh  = curr.high  > 0 ? curr.high  : currClose;
        const currLow   = curr.low   > 0 ? curr.low   : currClose;
        const tr = Math.max(currHigh - currLow, Math.abs(currHigh - prevClose), Math.abs(currLow - prevClose));
        trs.push(tr);
    }
    const atrPeriod = typeof INDICATOR_PARAMS !== 'undefined' && INDICATOR_PARAMS.atr_period ? INDICATOR_PARAMS.atr_period : 14;
    const atrList = calculateSMAForRating(trs, atrPeriod);
    const atr = atrList[atrList.length - 1] || (pCurr * 0.03);
    
    const stopLossDist = 2 * atr;
    const stopLossPct = (stopLossDist / pCurr) * 100;
    
    let rrScore = 0;
    let rrText = `SL-ATR: ${stopLossPct.toFixed(1)}%`;
    if (stopLossPct < 7.0) {
        rrScore = wRrAtr;
        rrText += " (R:R tốt)";
    }

    let score = vnindexScore + rrgScore + volumeScore + maPullbackScore + rrScore;

    // === HỆ THỐNG THƯỞNG PHẠT KỶ LUẬT QUẢN TRỊ ===
    let disciplineText = "";
    let disciplineMod = 0;
    if (tradeRow) {
        const noteText = String(tradeRow["Ghi chú"] || "").toLowerCase();
        
        if (noteText.includes("cắt lỗ tuyệt đối") || noteText.includes("cắt lỗ atr") || noteText.includes("đúng điểm dừng lỗ")) {
            disciplineMod += (DISCIPLINE_WEIGHTS.stop_loss_discipline || DISCIPLINE_WEIGHTS_DEFAULT.stop_loss_discipline).val;
            disciplineText += (disciplineText ? ", " : "") + "+20đ Cắt lỗ tuyệt đối";
        }
        if (noteText.includes("rải đinh") || noteText.includes("đi tiền chuẩn") || noteText.includes("giải ngân từng phần")) {
            disciplineMod += (DISCIPLINE_WEIGHTS.capital_allocation || DISCIPLINE_WEIGHTS_DEFAULT.capital_allocation).val;
            disciplineText += (disciplineText ? ", " : "") + "+15đ Giải ngân chuẩn";
        }
        if (noteText.includes("chốt lời chủ động") || noteText.includes("scaling out") || noteText.includes("chốt 1/2")) {
            disciplineMod += (DISCIPLINE_WEIGHTS.scale_out || DISCIPLINE_WEIGHTS_DEFAULT.scale_out).val;
            disciplineText += (disciplineText ? ", " : "") + "+10đ Chốt lời Scaling out";
        }

        if (noteText.includes("gồng lỗ") || noteText.includes("xóa stop-loss") || noteText.includes("bỏ stop-loss")) {
            disciplineMod += (DISCIPLINE_WEIGHTS.keep_loss_no_sl || DISCIPLINE_WEIGHTS_DEFAULT.keep_loss_no_sl).val;
            disciplineText += (disciplineText ? ", " : "") + "-30đ Gồng lỗ/Xóa SL";
        }
        if (noteText.includes("fomo") || noteText.includes("mua đuổi") || noteText.includes("chasing")) {
            disciplineMod += (DISCIPLINE_WEIGHTS.fomo_chasing || DISCIPLINE_WEIGHTS_DEFAULT.fomo_chasing).val;
            disciplineText += (disciplineText ? ", " : "") + "-20đ Mua đuổi/FOMO";
        }
        if (noteText.includes("trung bình giá xuống") || noteText.includes("nhồi lệnh âm") || noteText.includes("bắt dao rơi")) {
            disciplineMod += (DISCIPLINE_WEIGHTS.average_down || DISCIPLINE_WEIGHTS_DEFAULT.average_down).val;
            disciplineText += (disciplineText ? ", " : "") + "-20đ Trung bình giá xuống";
        }
    }

    score = Math.max(0, Math.min(100, score + disciplineMod));

    const typeText = isBuy ? 'Mua' : 'Bán';
    const tagDiscipline = disciplineText ? ` (${disciplineText})` : "";
    let evaluation = `[Chấm điểm lệnh: ${score.toFixed(1)}/100đ${tagDiscipline} - Đánh giá ${typeText}: TT: ${vnindexText}, RRG: ${rrgQuadrant || 'N/A'}, ${volText}, MA: ${pullbackText}, ${rrText}]`;

    return evaluation;
}

// Helper to simulate backtests for stock rating scoring
function getBestBacktestForRating(prices, benchmarkPrices) {
    if (!prices || prices.length < 50) {
        return { name: 'N/A', profit: 0, score: 0 };
    }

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
        const bb = calculateBollingerBandsForRating(closes.slice(0, i + 1), 20);
        bbLower.push(bb.lower);
        bbUpper.push(bb.upper);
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
    if (benchmarkPrices && benchmarkPrices.length > 50) {
        if (typeof computeRRGPoints === 'function') {
            const rrgList = computeRRGPoints(prices, benchmarkPrices, 'daily', prices.length) || [];
            rrgList.forEach(pt => {
                rrgPoints[pt.dateStr || pt.date] = pt;
            });
        }
    }

    const strategies = [
        { key: 'rsi-pullback', name: 'RSI Pullback' },
        { key: 'vol-breakout', name: 'Volume Surge' },
        { key: 'macd-cross', name: 'MACD Cross' },
        { key: 'ma-cross', name: 'EMA Cross' },
        { key: 'custom-confluence', name: 'RRG+RSI+Vol' },
        { key: 'bb-reversion', name: 'BB Reversion' },
        { key: 'rsi-trend', name: 'RSI Trend' },
        { key: 'donchian-breakout', name: 'Donchian' },
        { key: 'rrg-leading-weakening', name: 'RRG Leading -> Weakening' },
        { key: 'rrg-leading-lagging', name: 'RRG Leading -> Lagging' },
        { key: 'rrg-improving-weakening', name: 'RRG Improving -> Weakening' }
    ];

    const allResults = [];

    for (const strat of strategies) {
        let cash = 100000000;
        let initialEquity = cash;
        let position = 0;
        let buyPrice = 0;
        let ordersCount = 0;

        let tradesCount = 0;
        let winsCount = 0;
        let grossProfit = 0;
        let grossLoss = 0;
        let maxEquity = cash;
        let maxDrawdown = 0;
        let totalHoldingDays = 0;
        let lastBuyDate = null;
        let maxInvestedCap = 0;

        for (let i = 20; i < closes.length; i++) {
            const price = closes[i];
            const date = prices[i].dateStr || prices[i].date;
            let signal = 'hold';

            if (strat.key === 'rsi-pullback') {
                if (position === 0 && rsi[i] <= 40) signal = 'buy';
                else if (position > 0 && rsi[i] >= 65) signal = 'sell';
            } else if (strat.key === 'vol-breakout') {
                const volAvg20 = calculateSMAForRating(volumes.slice(0, i + 1), 20)[i];
                if (position === 0 && volumes[i] > 0 && volAvg20 > 0 && volumes[i] >= volAvg20 * 1.5) signal = 'buy';
                else if (position > 0 && (price <= buyPrice * 0.93 || price >= buyPrice * 1.15)) signal = 'sell';
            } else if (strat.key === 'macd-cross') {
                if (position === 0 && macdLine[i-1] < signalLine[i-1] && macdLine[i] >= signalLine[i]) signal = 'buy';
                else if (position > 0 && macdLine[i-1] > signalLine[i-1] && macdLine[i] <= signalLine[i]) signal = 'sell';
            } else if (strat.key === 'ma-cross') {
                if (position === 0 && ema9[i-1] < ema21[i-1] && ema9[i] >= ema21[i]) signal = 'buy';
                else if (position > 0 && ema9[i-1] > ema21[i-1] && ema9[i] <= ema21[i]) signal = 'sell';
            } else if (strat.key === 'custom-confluence') {
                const rrgPt = rrgPoints[date] || {};
                const isLeadingOrImproving = rrgPt.quadrant === 'Leading' || rrgPt.quadrant === 'Improving';
                const rsiOk = rsi[i] >= 45 && rsi[i] <= 65;
                const volAvg20 = calculateSMAForRating(volumes.slice(0, i + 1), 20)[i];
                if (position === 0 && isLeadingOrImproving && rsiOk && volumes[i] >= volAvg20 * 1.3) signal = 'buy';
                else if (position > 0 && (rrgPt.quadrant === 'Lagging' || rsi[i] < 40)) signal = 'sell';
            } else if (strat.key === 'bb-reversion') {
                if (position === 0 && price <= bbLower[i] && bbLower[i] > 0) signal = 'buy';
                else if (position > 0 && price >= bbUpper[i] && bbUpper[i] > 0) signal = 'sell';
            } else if (strat.key === 'rsi-trend') {
                if (position === 0 && (rsi[i-1] || 50) < 50 && rsi[i] >= 50) signal = 'buy';
                else if (position > 0 && rsi[i] < 45) signal = 'sell';
            } else if (strat.key === 'donchian-breakout') {
                if (position === 0 && price > donchianHigh20[i] && i >= 20) signal = 'buy';
                else if (position > 0 && (price < donchianLow10[i] || price <= buyPrice * 0.93)) signal = 'sell';
            } else if (strat.key === 'rrg-leading-weakening') {
                const rrgPt = rrgPoints[date] || {};
                if (position === 0 && rrgPt.quadrant === 'Leading') signal = 'buy';
                else if (position > 0 && rrgPt.quadrant === 'Weakening') signal = 'sell';
            } else if (strat.key === 'rrg-leading-lagging') {
                const rrgPt = rrgPoints[date] || {};
                if (position === 0 && rrgPt.quadrant === 'Leading') signal = 'buy';
                else if (position > 0 && rrgPt.quadrant === 'Lagging') signal = 'sell';
            } else if (strat.key === 'rrg-improving-weakening') {
                const rrgPt = rrgPoints[date] || {};
                if (position === 0 && rrgPt.quadrant === 'Improving') signal = 'buy';
                else if (position > 0 && rrgPt.quadrant === 'Weakening') signal = 'sell';
            }

            if (signal === 'buy' && position === 0) {
                const buyQty = 100;
                const buyVal = buyQty * price * 1000;
                if (buyVal > maxInvestedCap) {
                    maxInvestedCap = buyVal;
                }
                position = buyQty;
                buyPrice = price;
                cash = cash - buyVal;
                ordersCount++;
                lastBuyDate = date;
            } else if (signal === 'sell' && position > 0) {
                let holdingDays = 0;
                if (lastBuyDate) {
                    const diffTime = Math.abs(parseDate(date) - parseDate(lastBuyDate));
                    holdingDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
                }

                if (holdingDays >= 3) {
                    const sellVal = position * price * 1000;
                    const pnl = sellVal - (position * buyPrice * 1000);
                    tradesCount++;
                    if (pnl > 0) {
                        winsCount++;
                        grossProfit += pnl;
                    } else {
                        grossLoss += Math.abs(pnl);
                    }
                    cash = cash + sellVal;
                    position = 0;
                    ordersCount++;
                    totalHoldingDays += holdingDays;
                }
            }

            const currentEquity = cash + (position * price * 1000);
            if (currentEquity > maxEquity) maxEquity = currentEquity;
            const dd = (maxEquity - currentEquity) / maxEquity * 100;
            if (dd > maxDrawdown) maxDrawdown = dd;
        }

        if (position > 0) {
            let holdingDays = 0;
            if (lastBuyDate) {
                const lastDate = prices[prices.length - 1].dateStr || prices[prices.length - 1].date;
                const diffTime = Math.abs(parseDate(lastDate) - parseDate(lastBuyDate));
                holdingDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
            }

            if (holdingDays >= 3) {
                const sellVal = position * closes[closes.length - 1] * 1000;
                const pnl = sellVal - (position * buyPrice * 1000);
                tradesCount++;
                if (pnl > 0) {
                    winsCount++;
                    grossProfit += pnl;
                } else {
                    grossLoss += Math.abs(pnl);
                }
                cash = cash + sellVal;
                ordersCount++;
                totalHoldingDays += holdingDays;
            }
        }

        const finalEquity = cash + (position * closes[closes.length - 1] * 1000);
        const totalPnL = finalEquity - initialEquity;
        const profit = maxInvestedCap > 0 ? (totalPnL / maxInvestedCap * 100) : 0;
        const winrate = tradesCount > 0 ? (winsCount / tradesCount * 100) : 0;
        const profitFactor = grossLoss > 0 ? (grossProfit / grossLoss) : (grossProfit > 0 ? 99 : 1);

        const totalDays = Math.max(1, closes.length - 20);
        const avgHoldingDays = tradesCount > 0 ? (totalHoldingDays / tradesCount) : 0;
        const timeInMarketRatio = totalHoldingDays / totalDays;

        // Standardized multi-metric Efficiency Score formula (scaled to 100 max)
        // 1. Lợi nhuận ròng (Tối đa 40 điểm)
        const netProfitScore = Math.min(40, Math.max(0, profit * 0.2));

        // 2. Tỷ lệ thắng (Tối đa 15 điểm)
        const winrateScore = winrate * 0.15; 

        // 3. Hệ số lợi nhuận Profit Factor (Tối đa 15 điểm)
        let pfScore = 3;
        if (profitFactor > 3.0) pfScore = 15;
        else if (profitFactor > 1.8) pfScore = 10;
        else if (profitFactor > 1.2) pfScore = 6;

        // 4. Mức sụt giảm lớn nhất - Drawdown (Phạt tối đa -15 điểm)
        const mddPenalty = Math.min(15, maxDrawdown * 0.4);

        // 5. Hiệu quả vòng quay vốn & Ngày nắm giữ (Tối đa 15 điểm)
        let capitalEfficiencyScore = 10; 
        if (avgHoldingDays > 0) {
            if (avgHoldingDays <= 10) capitalEfficiencyScore = 15; // Quay vòng vốn cực tốt
            else if (avgHoldingDays <= 25) capitalEfficiencyScore = 12; // Trung bình ngắn
            else if (avgHoldingDays <= 60) capitalEfficiencyScore = 8; // Trung bình dài
            else capitalEfficiencyScore = 4; // Găm vốn lâu
        }

        // 6. Điểm thưởng Cơ hội tối ưu (Time In Market Ratio) - Tối đa 15 điểm
        let opportunityScore = 5;
        if (timeInMarketRatio > 0) {
            if (timeInMarketRatio < 0.25 && profit > 15) opportunityScore = 15;
            else if (timeInMarketRatio < 0.5) opportunityScore = 10;
            else opportunityScore = 5;
        }

        const baseScore = Math.round(netProfitScore + winrateScore + pfScore + capitalEfficiencyScore + opportunityScore - mddPenalty);

        let multiplier = 1.0;
        if (ordersCount >= 8) multiplier = 1.0;
        else if (ordersCount >= 6) multiplier = 0.8;
        else if (ordersCount >= 4) multiplier = 0.6;
        else if (ordersCount >= 2) multiplier = 0.3;
        else multiplier = 0.0;

        const rawScore = Math.round(baseScore * multiplier);
        const stratScore = Math.round(rawScore * 15 / 100);

        allResults.push({
            name: strat.name,
            profit: profit,
            score: stratScore,
            orders: ordersCount
        });
    }

    // Sort by strategy score descending, then profit descending
    allResults.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return b.profit - a.profit;
    });

    const best = allResults[0] || { name: 'N/A', profit: 0, score: 0, orders: 0 };

    // Calculate score as the average of the top 3 strategies
    const top3 = allResults.slice(0, 3);
    const avgScore = Math.round(top3.reduce((sum, r) => sum + r.score, 0) / Math.max(1, top3.length));

    return { name: best.name, profit: best.profit, score: avgScore, orders: best.orders };
}

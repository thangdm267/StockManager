// ===== RRG CONTROLLER MODULE =====

let rrgChartInstance = null;
let rrgSelectedTickers = [];

function getRRGQuadrantLatest(tk) {
    const benchmarkSelect = document.getElementById('rrg-benchmark-select');
    let benchmark = benchmarkSelect ? benchmarkSelect.value.toUpperCase().trim() : '';
    if (!benchmark) benchmark = localStorage.getItem('rrgBenchmark') || 'VNINDEX';
    if (tk === benchmark) return null;

    try {
        const benchData = historicalPricesCache[benchmark];
        const tkData = historicalPricesCache[tk];
        if (!benchData || !tkData) return null;

        if (benchData.length < 26 || tkData.length < 26) return null;

        const benchChrono = [...benchData].reverse();
        const tkChrono = [...tkData].reverse();

        const benchMap = new Map();
        const DAY_MS = 86400000;
        const parseTsLocal = (p) => {
            if (typeof p.dateVal === 'number' && p.dateVal > 1e10) return new Date(p.dateVal).setHours(0,0,0,0);
            if (typeof p.dateVal === 'string' && p.dateVal) {
                const pts = p.dateVal.split('-');
                if (pts.length === 3) return new Date(parseInt(pts[0]), parseInt(pts[1])-1, parseInt(pts[2])).getTime();
            }
            if (p.dateStr) {
                const pts = p.dateStr.split('/');
                if (pts.length === 3) return new Date(parseInt(pts[2]), parseInt(pts[1])-1, parseInt(pts[0])).getTime();
            }
            return null;
        };
        benchChrono.forEach(b => { const ts = parseTsLocal(b); if (ts) benchMap.set(ts, b.adjusted || b.close); });
        const getBenchTs = (p) => {
            const ts = parseTsLocal(p);
            if (!ts) return null;
            for (const d of [0, -DAY_MS, DAY_MS, -2*DAY_MS, 2*DAY_MS]) { const v = benchMap.get(ts+d); if (v > 0) return v; }
            return null;
        };

        const rsValues = [];
        tkChrono.forEach(p => {
            const benchClose = getBenchTs(p);
            if (benchClose > 0) {
                rsValues.push((p.adjusted || p.close) / benchClose);
            }
        });

        if (rsValues.length < 26) return null;

        const rs1 = calcSMA(rsValues, 12);
        const rs2 = calcSMA(rsValues, 26);
        const rsRatio = [];
        for (let i = 0; i < rsValues.length; i++) {
            const r2 = rs2[i];
            rsRatio.push(r2 === 0 ? 100 : 100 * (rs1[i] / r2));
        }

        const rm2 = calcSMA(rsRatio, 9);
        const rsMomentum = [];
        for (let i = 0; i < rsRatio.length; i++) {
            const m2 = rm2[i];
            rsMomentum.push(m2 === 0 ? 100 : 100 * (rsRatio[i] / m2));
        }

        const len = rsRatio.length;
        if (len < 1) return null;

        const rCurr = rsRatio[len - 1];
        const mCurr = rsMomentum[len - 1];

        if (rCurr >= 100 && mCurr >= 100) return 'Leading';
        if (rCurr < 100 && mCurr >= 100) return 'Improving';
        if (rCurr >= 100 && mCurr < 100) return 'Weakening';
        return 'Lagging';
    } catch(e) {}
    return null;
}

function getRRGWarning(tk) {
    const benchmarkSelect = document.getElementById('rrg-benchmark-select');
    let benchmark = benchmarkSelect ? benchmarkSelect.value.toUpperCase().trim() : '';
    if (!benchmark) benchmark = localStorage.getItem('rrgBenchmark') || 'VNINDEX';
    if (tk === benchmark) return false;

    try {
        const benchData = historicalPricesCache[benchmark];
        const tkData = historicalPricesCache[tk];
        if (!benchData || !tkData) return false;

        if (benchData.length < 26 || tkData.length < 26) return false;

        const benchChrono = [...benchData].reverse();
        const tkChrono = [...tkData].reverse();

        const benchMap = new Map();
        const DAY_MS = 86400000;
        const parseTsLocal = (p) => {
            if (typeof p.dateVal === 'number' && p.dateVal > 1e10) return new Date(p.dateVal).setHours(0,0,0,0);
            if (typeof p.dateVal === 'string' && p.dateVal) {
                const pts = p.dateVal.split('-');
                if (pts.length === 3) return new Date(parseInt(pts[0]), parseInt(pts[1])-1, parseInt(pts[2])).getTime();
            }
            if (p.dateStr) {
                const pts = p.dateStr.split('/');
                if (pts.length === 3) return new Date(parseInt(pts[2]), parseInt(pts[1])-1, parseInt(pts[0])).getTime();
            }
            return null;
        };
        benchChrono.forEach(b => { const ts = parseTsLocal(b); if (ts) benchMap.set(ts, b.adjusted || b.close); });
        const getBenchTs = (p) => {
            const ts = parseTsLocal(p);
            if (!ts) return null;
            for (const d of [0, -DAY_MS, DAY_MS, -2*DAY_MS, 2*DAY_MS]) { const v = benchMap.get(ts+d); if (v > 0) return v; }
            return null;
        };

        const rsValues = [];
        tkChrono.forEach(p => {
            const benchClose = getBenchTs(p);
            if (benchClose > 0) {
                const tkClose = p.adjusted || p.close;
                rsValues.push(tkClose / benchClose);
            }
        });

        if (rsValues.length < 26) return false;

        const rs1 = calcSMA(rsValues, 12);
        const rs2 = calcSMA(rsValues, 26);
        const rsRatio = [];
        for (let i = 0; i < rsValues.length; i++) {
            const r2 = rs2[i];
            rsRatio.push(r2 === 0 ? 100 : 100 * (rs1[i] / r2));
        }

        const rm2 = calcSMA(rsRatio, 9);
        const rsMomentum = [];
        for (let i = 0; i < rsRatio.length; i++) {
            const m2 = rm2[i];
            rsMomentum.push(m2 === 0 ? 100 : 100 * (rsRatio[i] / m2));
        }

        const len = rsRatio.length;
        if (len < 2) return false;

        const rsToday = rsRatio[len - 1];
        const rsYest = rsRatio[len - 2];
        const rmToday = rsMomentum[len - 1];
        const rmYest = rsMomentum[len - 2];

        if (rsToday < rsYest && rmToday < rmYest) {
            return true;
        }
    } catch(e) {}
    return false;
}

function getRRGStatusAtDate(tk, dateStr) {
    const benchmarkSelect = document.getElementById('rrg-benchmark-select');
    let benchmark = benchmarkSelect ? benchmarkSelect.value.toUpperCase().trim() : '';
    if (!benchmark) benchmark = localStorage.getItem('rrgBenchmark') || 'VNINDEX';
    if (tk === benchmark) return null;

    try {
        const benchData = historicalPricesCache[benchmark];
        const tkData = historicalPricesCache[tk];
        if (!benchData || !tkData) return null;

        if (benchData.length < 26 || tkData.length < 26) return null;

        const benchChrono = [...benchData].reverse();
        const tkChrono = [...tkData].reverse();

        const benchMap = new Map();
        const DAY_MS = 86400000;
        const parseTsLocal2 = (p) => {
            if (typeof p.dateVal === 'number' && p.dateVal > 1e10) return new Date(p.dateVal).setHours(0,0,0,0);
            if (typeof p.dateVal === 'string' && p.dateVal) {
                const pts = p.dateVal.split('-');
                if (pts.length === 3) return new Date(parseInt(pts[0]), parseInt(pts[1])-1, parseInt(pts[2])).getTime();
            }
            if (p.dateStr) {
                const pts = p.dateStr.split('/');
                if (pts.length === 3) return new Date(parseInt(pts[2]), parseInt(pts[1])-1, parseInt(pts[0])).getTime();
            }
            return null;
        };
        benchChrono.forEach(b => { const ts = parseTsLocal2(b); if (ts) benchMap.set(ts, b.adjusted || b.close); });
        const getBenchTs2 = (p) => {
            const ts = parseTsLocal2(p);
            if (!ts) return null;
            for (const d of [0, -DAY_MS, DAY_MS, -2*DAY_MS, 2*DAY_MS]) { const v = benchMap.get(ts+d); if (v > 0) return v; }
            return null;
        };

        const alignedDates = [];
        const rsValues = [];
        tkChrono.forEach(p => {
            const benchClose = getBenchTs2(p);
            if (benchClose > 0) {
                alignedDates.push(p.dateStr);
                rsValues.push((p.adjusted || p.close) / benchClose);
            }
        });

        if (rsValues.length < 26) return null;

        const rs1 = calcSMA(rsValues, 12);
        const rs2 = calcSMA(rsValues, 26);
        const rsRatio = [];
        for (let i = 0; i < rsValues.length; i++) {
            const r2 = rs2[i];
            rsRatio.push(r2 === 0 ? 100 : 100 * (rs1[i] / r2));
        }

        const rm2 = calcSMA(rsRatio, 9);
        const rsMomentum = [];
        for (let i = 0; i < rsRatio.length; i++) {
            const m2 = rm2[i];
            rsMomentum.push(m2 === 0 ? 100 : 100 * (rsRatio[i] / m2));
        }

        let targetIdx = -1;
        const formattedDate = dateStr.includes('-') 
            ? dateStr.split('-').reverse().join('/')
            : dateStr;

        for (let i = 0; i < alignedDates.length; i++) {
            if (alignedDates[i] === formattedDate) {
                targetIdx = i;
                break;
            }
        }

        if (targetIdx === -1) {
            const targetTime = parseDateToTimestamp(formattedDate);
            for (let i = alignedDates.length - 1; i >= 0; i--) {
                if (parseDateToTimestamp(alignedDates[i]) <= targetTime) {
                    targetIdx = i;
                    break;
                }
            }
        }

        if (targetIdx < 1) return null;

        const ratioToday = rsRatio[targetIdx];
        const ratioYest = rsRatio[targetIdx - 1];
        const momToday = rsMomentum[targetIdx];
        const momYest = rsMomentum[targetIdx - 1];

        function getQuad(r, m) {
            if (r >= 100 && m >= 100) return 'Leading';
            if (r >= 100 && m < 100) return 'Weakening';
            if (r < 100 && m < 100) return 'Lagging';
            return 'Improving';
        }

        const quadToday = getQuad(ratioToday, momToday);
        const quadYest = getQuad(ratioYest, momYest);

        const rsTrend = ratioToday >= ratioYest ? 'tăng' : 'giảm';
        const momTrend = momToday >= momYest ? 'tăng' : 'giảm';

        return {
            quadToday,
            quadYest,
            rsTrend,
            momTrend,
            ratio: ratioToday,
            momentum: momToday
        };
    } catch(e) {}
}

function getRSIAtDate(tk, dateStr) {
    try {
        const tkData = historicalPricesCache[tk] || [];
        if (tkData.length < 15) return null;

        const tkChrono = [...tkData].reverse();
        const alignedDates = tkChrono.map(p => p.dateStr);
        const prices = tkChrono.map(p => p.adjusted || p.close);

        let targetIdx = -1;
        const formattedDate = dateStr.includes('-') 
            ? dateStr.split('-').reverse().join('/')
            : dateStr;

        for (let i = 0; i < alignedDates.length; i++) {
            if (alignedDates[i] === formattedDate) {
                targetIdx = i;
                break;
            }
        }

        if (targetIdx === -1) {
            const targetTime = parseDateToTimestamp(formattedDate);
            for (let i = alignedDates.length - 1; i >= 0; i--) {
                if (parseDateToTimestamp(alignedDates[i]) <= targetTime) {
                    targetIdx = i;
                    break;
                }
            }
        }

        if (targetIdx < 14) return null;

        let avgGain = 0;
        let avgLoss = 0;

        for (let i = 1; i <= 14; i++) {
            const change = prices[i] - prices[i - 1];
            if (change > 0) avgGain += change;
            else avgLoss += Math.abs(change);
        }
        avgGain /= 14;
        avgLoss /= 14;

        for (let i = 15; i <= targetIdx; i++) {
            const change = prices[i] - prices[i - 1];
            let currentGain = change > 0 ? change : 0;
            let currentLoss = change < 0 ? Math.abs(change) : 0;

            avgGain = (avgGain * 13 + currentGain) / 14;
            avgLoss = (avgLoss * 13 + currentLoss) / 14;
        }

        if (avgLoss === 0) return 100;
        const rs = avgGain / avgLoss;
        const rsi = 100 - (100 / (1 + rs));
        return parseFloat(rsi.toFixed(2));
    } catch (e) {
        console.error("Lỗi tính RSI cho mã " + tk, e);
    }
    return null;
}

function rrgBuildBenchMap(benchData) {
    const map = new Map();
    benchData.forEach(b => {
        let bTs;
        if (typeof b.dateVal === 'number' && b.dateVal > 1e10) {
            bTs = new Date(b.dateVal).setHours(0, 0, 0, 0);
        } else if (typeof b.dateVal === 'string' && b.dateVal) {
            const parts = b.dateVal.split('-');
            if (parts.length === 3) {
                bTs = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])).getTime();
            }
        }
        if (!bTs && b.dateStr) {
            const parts = b.dateStr.split('/');
            if (parts.length === 3) {
                bTs = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0])).getTime();
            }
        }
        if (bTs) {
            map.set(bTs, b.adjusted || b.close);
        }
    });
    return map;
}

function rrgGetBenchClose(p, benchMap) {
    const DAY = 86400000;
    let pTs;
    if (typeof p.dateVal === 'number' && p.dateVal > 1e10) {
        pTs = new Date(p.dateVal).setHours(0, 0, 0, 0);
    } else if (typeof p.dateVal === 'string' && p.dateVal) {
        const parts = p.dateVal.split('-');
        if (parts.length === 3) {
            pTs = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])).getTime();
        }
    }
    if (!pTs && p.dateStr) {
        const parts = p.dateStr.split('/');
        if (parts.length === 3) {
            pTs = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0])).getTime();
        }
    }
    if (!pTs) return null;
    for (const delta of [0, -DAY, DAY, -2 * DAY, 2 * DAY]) {
        const val = benchMap.get(pTs + delta);
        if (val > 0) return val;
    }
    return null;
}

function computeRRGPoints(tkData, benchData, mode, tail) {
    const benchmarkChrono = globalResampleData(benchData, mode);
    const tkChrono = globalResampleData(tkData, mode);
    
    const benchMap = rrgBuildBenchMap(benchmarkChrono);

    const alignedDates = [];
    const rsValues = [];
    const alignedPrices = [];

    tkChrono.forEach(p => {
        const benchClose = rrgGetBenchClose(p, benchMap);
        if (benchClose > 0) {
            const tkClose = p.adjusted || p.close;
            alignedDates.push(p.dateStr);
            rsValues.push(tkClose / benchClose);
            alignedPrices.push(tkClose);
        }
    });

    if (rsValues.length < 26) return [];

    const rs1 = calcSMA(rsValues, 12);
    const rs2 = calcSMA(rsValues, 26);
    const rsRatio = [];
    
    for (let i = 0; i < rsValues.length; i++) {
        const r2 = rs2[i];
        rsRatio.push(r2 === 0 ? 100 : 100 * (rs1[i] / r2));
    }

    const rm2 = calcSMA(rsRatio, 9);
    const rsMomentum = [];
    
    for (let i = 0; i < rsRatio.length; i++) {
        const m2 = rm2[i];
        rsMomentum.push(m2 === 0 ? 100 : 100 * (rsRatio[i] / m2));
    }

    const points = [];
    const startIndex = Math.max(0, rsRatio.length - tail);
    for (let i = startIndex; i < rsRatio.length; i++) {
        const rVal = rsRatio[i];
        const mVal = rsMomentum[i];
        let quad = 'Lagging';
        if (rVal >= 100 && mVal >= 100) quad = 'Leading';
        else if (rVal < 100 && mVal >= 100) quad = 'Improving';
        else if (rVal >= 100 && mVal < 100) quad = 'Weakening';

        points.push({
            x: rVal,
            y: mVal,
            ratio: rVal,
            momentum: mVal,
            dateStr: alignedDates[i],
            price: alignedPrices[i],
            quadrant: quad
        });
    }
    return points;
}

function renderRRGChart() {
    const benchmarkSelect = document.getElementById('rrg-benchmark-select');
    const resampleSelect = document.getElementById('rrg-resample-select');
    const periodSelect = document.getElementById('rrg-period-select');
    const tailSlider = document.getElementById('rrg-tail-slider');
    const statusEl = document.getElementById('rrg-status');
    const canvas = document.getElementById('rrgChart');

    if (!benchmarkSelect || !statusEl || !canvas) return;

    const rawBenchmark = benchmarkSelect.value;
    const benchmark = getBenchmarkKey(rawBenchmark);
    if (!benchmark) {
        statusEl.textContent = 'Vui lòng chọn Mã chuẩn (Benchmark) để bắt đầu so sánh.';
        statusEl.style.color = 'var(--text-secondary)';
        return;
    }

    const resampleMode = resampleSelect ? resampleSelect.value : 'weekly';
    const tailLength = tailSlider ? parseInt(tailSlider.value, 10) : 30;
    const forecastBackSlider = document.getElementById('rrg-forecast-back-slider');
    const forecastBackLength = forecastBackSlider ? parseInt(forecastBackSlider.value, 10) : 5;

    statusEl.textContent = 'Đang tính toán dữ liệu RRG...';
    statusEl.style.color = 'var(--text-secondary)';

    const benchmarkData = historicalPricesCache[benchmark] || [];
    if (benchmarkData.length === 0) {
        statusEl.textContent = `Không tìm thấy dữ liệu giá cho mã chuẩn ${benchmark}.`;
        statusEl.style.color = 'var(--loss-color)';
        return;
    }
    if (benchmarkData.length < 26) {
        statusEl.textContent = `Dữ liệu mã chuẩn ${benchmark} quá ngắn (cần tối thiểu 26 phiên).`;
        statusEl.style.color = 'var(--loss-color)';
        return;
    }

    const tickersData = {};
    if (rrgSelectedTickers.length === 0) {
        statusEl.textContent = 'Vui lòng nhập/chọn mã cổ phiếu để vẽ biểu đồ RRG.';
        statusEl.style.color = 'var(--text-secondary)';
        if (rrgChartInstance) {
            rrgChartInstance.destroy();
            rrgChartInstance = null;
        }
        return;
    }

    let hasMismatch = false;
    const benchmarkExchange = getTickerExchange(benchmark);

    rrgSelectedTickers.forEach(tk => {
        if (tk === benchmark) return;
        const tkData = historicalPricesCache[tk] || [];
        if (tkData.length >= 26) {
            tickersData[tk] = tkData;
            if (getTickerExchange(tk) !== benchmarkExchange) {
                hasMismatch = true;
            }
        }
    });

    const warningEl = document.getElementById('rrg-exchange-mismatch-warning');
    if (warningEl) {
        warningEl.style.display = hasMismatch ? 'flex' : 'none';
    }

    const tickerList = Object.keys(tickersData);
    if (tickerList.length === 0) {
        statusEl.textContent = 'Các mã đã chọn không có đủ dữ liệu lịch sử trùng khớp thời gian để dựng RRG.';
        statusEl.style.color = 'var(--loss-color)';
        return;
    }

    const rrgPointsByTicker = {};
    tickerList.forEach(tk => {
        const points = computeRRGPoints(tickersData[tk], benchmarkData, resampleMode, tailLength);
        if (points && points.length > 0) {
            rrgPointsByTicker[tk] = points;
        }
    });

    const datasets = [];
    const colorPalette = [
        '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
        '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1',
        '#14b8a6', '#e11d48', '#0ea5e9', '#a855f7', '#d946ef'
    ];
    let colorIdx = 0;

    for (const [tk, points] of Object.entries(rrgPointsByTicker)) {
        if (points.length === 0) continue;
        const color = colorPalette[colorIdx % colorPalette.length];
        colorIdx++;

        datasets.push({
            label: `${tk} (Đuôi)`,
            data: points.map(p => ({ x: p.x, y: p.y, dateStr: p.dateStr, price: p.price })),
            borderColor: color,
            borderWidth: 1.5,
            showLine: true,
            fill: false,
            pointRadius: 2,
            pointBackgroundColor: ctx => {
                const idx = ctx.dataIndex;
                const dataset = ctx.dataset || ctx.chart.data.datasets[ctx.datasetIndex];
                if (idx === 0 || !dataset || !dataset.data || !dataset.data[idx] || !dataset.data[idx - 1]) {
                    return color;
                }
                const p0 = dataset.data[idx - 1];
                const p1 = dataset.data[idx];
                if (p0.price === undefined || p1.price === undefined) {
                    return color;
                }
                if (p1.price > p0.price) return '#10b981';
                if (p1.price < p0.price) return '#ef4444';
                return '#f59e0b';
            },
            pointHoverRadius: 0,
            segment: {
                borderColor: ctx => {
                    const idx0 = ctx.p0DataIndex;
                    const idx1 = ctx.p1DataIndex;
                    const dataset = ctx.dataset || ctx.chart.data.datasets[ctx.datasetIndex];
                    if (!dataset || !dataset.data) return color;
                    const p0 = dataset.data[idx0];
                    const p1 = dataset.data[idx1];
                    if (!p0 || !p1 || p0.price === undefined || p1.price === undefined) {
                        return color;
                    }
                    if (p1.price > p0.price) return '#10b981';
                    if (p1.price < p0.price) return '#ef4444';
                    return '#f59e0b';
                }
            }
        });

        const latestPoint = points[points.length - 1];
        const steps = resampleMode === 'daily' ? 7 : 1;

        function getForecastPath(startIndex, forecastSteps) {
            const path = [];
            if (startIndex < 2 || startIndex >= points.length) return path;

            const p0 = points[startIndex];
            const p1 = points[startIndex - 1];
            const p2 = points[startIndex - 2];

            let dx1 = p0.x - p1.x;
            let dy1 = p0.y - p1.y;
            let dx2 = p1.x - p2.x;
            let dy2 = p1.y - p2.y;

            if (startIndex >= 4) {
                const p3 = points[startIndex - 3];
                const p4 = points[startIndex - 4];
                const v0x = p0.x - p1.x, v0y = p0.y - p1.y;
                const v1x = p1.x - p2.x, v1y = p1.y - p2.y;
                const v2x = p2.x - p3.x, v2y = p2.y - p3.y;
                const v3x = p3.x - p4.x, v3y = p3.y - p4.y;

                dx1 = v0x * 0.5 + v1x * 0.3 + v2x * 0.2;
                dy1 = v0y * 0.5 + v1y * 0.3 + v2y * 0.2;
                dx2 = v1x * 0.5 + v2x * 0.3 + v3x * 0.2;
                dy2 = v1y * 0.5 + v2y * 0.3 + v3y * 0.2;
            }

            let ax = dx1 - dx2;
            let ay = dy1 - dy2;

            const accelMag = Math.sqrt(ax * ax + ay * ay);
            const maxAccel = 0.20;
            if (accelMag > maxAccel) {
                ax = (ax / accelMag) * maxAccel;
                ay = (ay / accelMag) * maxAccel;
            }

            let weeklyDx = 0;
            let weeklyDy = 0;
            if (resampleMode === 'daily' && tickersData[tk]) {
                const wPoints = computeRRGPoints(tickersData[tk], benchmarkData, 'weekly', tailLength + 10);
                if (wPoints && wPoints.length >= 2) {
                    let wIdx = wPoints.length - 1;
                    const targetTime = p0.dateStr ? new Date(p0.dateStr).getTime() : 0;
                    if (targetTime > 0) {
                        while (wIdx >= 0 && wPoints[wIdx].dateStr && new Date(wPoints[wIdx].dateStr).getTime() > targetTime) {
                            wIdx--;
                        }
                    }
                    if (wIdx >= 1) {
                        if (wIdx >= 3) {
                            const wp0 = wPoints[wIdx];
                            const wp1 = wPoints[wIdx - 1];
                            const wp2 = wPoints[wIdx - 2];
                            const wp3 = wPoints[wIdx - 3];
                            const vw0x = (wp0.x - wp1.x) / 5, vw0y = (wp0.y - wp1.y) / 5;
                            const vw1x = (wp1.x - wp2.x) / 5, vw1y = (wp1.y - wp2.y) / 5;
                            const vw2x = (wp2.x - wp3.x) / 5, vw2y = (wp2.y - wp3.y) / 5;
                            weeklyDx = vw0x * 0.5 + vw1x * 0.3 + vw2x * 0.2;
                            weeklyDy = vw0y * 0.5 + vw1y * 0.3 + vw2y * 0.2;
                        } else {
                            const wp0 = wPoints[wIdx];
                            const wp1 = wPoints[wIdx - 1];
                            weeklyDx = (wp0.x - wp1.x) / 5;
                            weeklyDy = (wp0.y - wp1.y) / 5;
                        }
                    }
                }
            }

            path.push({ x: p0.x, y: p0.y });
            let currX = p0.x;
            let currY = p0.y;
            let currDx = dx1;
            let currDy = dy1;
            const dist = Math.sqrt(Math.pow(p0.x - 100, 2) + Math.pow(p0.y - 100, 2));
            const decay = Math.max(0.60, Math.min(0.95, 0.70 + 0.02 * dist));

            for (let s = 1; s <= forecastSteps; s++) {
                currDx += ax;
                currDy += ay;

                if (resampleMode === 'daily' && (weeklyDx !== 0 || weeklyDy !== 0)) {
                    currDx = currDx * 0.95 + weeklyDx * 0.05;
                    currDy = currDy * 0.95 + weeklyDy * 0.05;
                }

                currDx *= decay;
                currDy *= decay;
                ax *= decay;
                ay *= decay;

                currX += currDx;
                currY += currDy;
                path.push({ x: currX, y: currY });
            }
            return path;
        }

        const projPoints = getForecastPath(points.length - 1, steps);
        if (projPoints.length > 0) {
            datasets.push({
                label: `${tk} (Xu hướng hiện tại)`,
                data: projPoints,
                borderColor: color,
                borderWidth: 1.5,
                borderDash: [5, 5],
                showLine: true,
                fill: false,
                pointRadius: 0,
                pointHoverRadius: 0,
                tension: 0.4
            });
        }

        for (let k = 1; k <= forecastBackLength; k++) {
            const startIndex = points.length - 1 - k;
            if (startIndex < 2) continue;

            const pastProj = getForecastPath(startIndex, steps);
            if (pastProj.length > 0) {
                const actualEndIndex = Math.min(points.length - 1, startIndex + steps);
                const observedSteps = actualEndIndex - startIndex;

                let forecastColor = '#ef4444';
                if (observedSteps > 0) {
                    const startP = points[startIndex];
                    const actP = points[actualEndIndex];
                    const predP = pastProj[observedSteps];

                    const v_act = { x: actP.x - startP.x, y: actP.y - startP.y };
                    const v_pred = { x: predP.x - startP.x, y: predP.y - startP.y };

                    const dot = v_act.x * v_pred.x + v_act.y * v_pred.y;
                    if (dot >= 0) {
                        forecastColor = '#10b981';
                    }
                }

                const unitText = resampleMode === 'daily' ? 'ngày' : 'tuần';
                datasets.push({
                    label: `${tk} (Dự báo T-${k} ${unitText})`,
                    data: pastProj,
                    borderColor: forecastColor,
                    borderWidth: 1.2,
                    borderDash: [3, 3],
                    showLine: true,
                    fill: false,
                    pointRadius: 0,
                    pointHoverRadius: 0,
                    tension: 0.4
                });
            }
        }

        datasets.push({
            label: tk,
            data: [{ x: latestPoint.x, y: latestPoint.y, dateStr: latestPoint.dateStr, price: latestPoint.price }],
            backgroundColor: '#ffffff',
            borderColor: color,
            borderWidth: 2,
            pointRadius: 6,
            pointHoverRadius: 8,
            showLine: false
        });
    }

    if (datasets.length === 0) {
        statusEl.textContent = 'Không có đủ dữ liệu lịch sử trùng khớp thời gian để dựng RRG.';
        statusEl.style.color = 'var(--loss-color)';
        return;
    }

    if (rrgChartInstance) {
        rrgChartInstance.destroy();
    }

    const rrgQuadrantPlugin = {
        id: 'rrgQuadrants',
        beforeDraw: (chart) => {
            const { ctx, chartArea: { left, top, right, bottom }, scales: { x, y } } = chart;
            const centerX = x.getPixelForValue(100);
            const centerY = y.getPixelForValue(100);

            ctx.fillStyle = 'rgba(6, 78, 59, 0.2)';
            ctx.fillRect(centerX, top, right - centerX, centerY - top);

            ctx.fillStyle = 'rgba(133, 77, 14, 0.2)';
            ctx.fillRect(centerX, centerY, right - centerX, bottom - centerY);

            ctx.fillStyle = 'rgba(153, 27, 27, 0.2)';
            ctx.fillRect(left, centerY, centerX - left, bottom - centerY);

            ctx.fillStyle = 'rgba(30, 58, 138, 0.2)';
            ctx.fillRect(left, top, centerX - left, centerY - top);

            ctx.lineWidth = 1.2;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.setLineDash([4, 4]);

            ctx.beginPath();
            ctx.moveTo(centerX, top);
            ctx.lineTo(centerX, bottom);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(left, centerY);
            ctx.lineTo(right, centerY);
            ctx.stroke();

            ctx.setLineDash([]);

            ctx.save();
            ctx.font = 'bold 11px sans-serif';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
            
            ctx.textAlign = 'left';
            ctx.fillText('TÍCH LŨY', left + 14, top + 22);

            ctx.textAlign = 'right';
            ctx.fillText('TĂNG GIÁ', right - 14, top + 22);

            ctx.textAlign = 'left';
            ctx.fillText('GIẢM GIÁ', left + 14, bottom - 14);

            ctx.textAlign = 'right';
            ctx.fillText('SUY YẾU', right - 14, bottom - 14);

            ctx.restore();
        }
    };

    const rrgLabelsPlugin = {
        id: 'rrgLabels',
        afterDatasetsDraw: (chart) => {
            const { ctx, scales: { x, y } } = chart;
            chart.data.datasets.forEach((dataset) => {
                if (dataset.showLine === false && dataset.data.length > 0) {
                    const point = dataset.data[0];
                    const px = x.getPixelForValue(point.x);
                    const py = y.getPixelForValue(point.y);
                    
                    ctx.save();
                    ctx.font = 'bold 11px sans-serif';
                    ctx.fillStyle = '#ffffff';
                    ctx.shadowColor = 'rgba(0,0,0,0.8)';
                    ctx.shadowBlur = 4;
                    ctx.fillText(dataset.label, px + 8, py - 4);
                    ctx.restore();
                }
            });
        }
    };

    rrgChartInstance = new Chart(canvas.getContext('2d'), {
        type: 'scatter',
        data: { datasets },
        plugins: [rrgQuadrantPlugin, rrgLabelsPlugin],
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    filter: function(tooltipItem, index, tooltipItems) {
                        const label = tooltipItem.dataset.label;
                        if (label.includes('(Xu hướng hiện tại)')) {
                            return false;
                        }
                        if (label.includes('(Đuôi)')) {
                            const ticker = label.replace(' (Đuôi)', '');
                            const hasHead = tooltipItems.some(item => item.dataset.label === ticker);
                            if (hasHead) {
                                return false;
                            }
                        }
                        return true;
                    },
                    callbacks: {
                        label: function(context) {
                            const tkName = context.dataset.label.replace(' (Đuôi)', '');
                            const rawPoint = context.dataset.data[context.dataIndex];
                            const dateStr = rawPoint && rawPoint.dateStr ? rawPoint.dateStr : '';
                            
                            let priceInfo = "";
                            if (dateStr) {
                                try {
                                    const histList = historicalPricesCache[tkName] || [];
                                    const record = histList.find(d => d.dateStr === dateStr);
                                    if (record) {
                                        const closePrice = formatPriceDbPrice(record.close * 1000);
                                        let pctChange = "0.00%";
                                        if (record.change) {
                                            const match = record.change.match(/\(([^)]+)\)/);
                                            if (match) {
                                                pctChange = match[1];
                                            } else if (record.change.includes('%')) {
                                                pctChange = record.change.trim();
                                            }
                                        }
                                        priceInfo = `, Giá = ${closePrice}, Thay đổi = ${pctChange}`;
                                    }
                                } catch (e) {
                                    console.error(e);
                                }
                            }
                            
                            const datePart = dateStr ? ` (${dateStr})` : '';
                            return `${tkName}${datePart}: RS = ${context.parsed.x.toFixed(2)}, RM = ${context.parsed.y.toFixed(2)}${priceInfo}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    title: { 
                        display: true, 
                        text: 'RS-Ratio (Sức mạnh tương đối)', 
                        color: '#f8fafc', 
                        font: { size: 12, weight: 'bold' } 
                    },
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { 
                        color: '#f8fafc',
                        font: { size: 11, weight: '600' }
                    },
                    suggestedMin: 98,
                    suggestedMax: 102
                },
                y: {
                    title: { 
                        display: true, 
                        text: 'RS-Momentum (Động lượng tương đối)', 
                        color: '#f8fafc', 
                        font: { size: 12, weight: 'bold' } 
                    },
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { 
                        color: '#f8fafc',
                        font: { size: 11, weight: '600' }
                    },
                    suggestedMin: 98,
                    suggestedMax: 102
                }
            }
        }
    });

    statusEl.textContent = `Đã vẽ RRG so sánh với mã chuẩn ${benchmark} (${resampleMode === 'weekly' ? 'Tuần' : 'Ngày'})`;
    statusEl.style.color = 'var(--profit-color)';

    try {
        updateRRGAlerts(benchmark, resampleMode);
    } catch (e) {
        console.error("Error updating RRG Alerts: ", e);
    }
}

function updateRRGAlerts(benchmark, resampleMode) {
    const tbody = document.getElementById('rrg-alerts-tbody');
    if (!tbody) return;

    const benchmarkData = historicalPricesCache[benchmark] || [];
    if (benchmarkData.length < 26) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 12px; color: var(--loss-color);">Mã chuẩn ${benchmark} không đủ dữ liệu để tính toán cảnh báo.</td></tr>`;
        return;
    }

    let ratings = [];
    try {
        ratings = calculateStockRatings();
    } catch(e) {
        console.error("Error calculating ratings inside alerts", e);
    }
    const ratingMap = new Map();
    ratings.forEach(r => {
        ratingMap.set(r.ticker, r);
    });

    const benchChrono = globalResampleData(benchmarkData, resampleMode);
    const benchMap = rrgBuildBenchMap(benchChrono);

    const benchmarkExchange = getTickerExchange(benchmark);
    const allStoredTickers = Object.keys(historicalPricesCache).filter(tk => 
        tk !== benchmark && 
        tk !== 'VN30INDEX' && 
        tk !== 'VNINDEX' &&
        getTickerExchange(tk) === benchmarkExchange
    );
    const alerts = [];

    allStoredTickers.forEach(tk => {
        try {
            const tkData = historicalPricesCache[tk] || [];
            if (tkData.length < 26) return;

            const tkChrono = globalResampleData(tkData, resampleMode);
            const alignedDates = [];
            const rsValues = [];
            const alignedPrices = [];

            tkChrono.forEach(p => {
                const benchClose = rrgGetBenchClose(p, benchMap);
                if (benchClose > 0) {
                    const tkClose = p.adjusted || p.close;
                    if (tkClose > 0) {
                        alignedDates.push(p.dateStr);
                        rsValues.push(tkClose / benchClose);
                        alignedPrices.push(tkClose);
                    }
                }
            });

            if (rsValues.length < 26) return;

            const rs1 = calcSMA(rsValues, 12);
            const rs2 = calcSMA(rsValues, 26);
            const rsRatio = [];
            for (let i = 0; i < rsValues.length; i++) {
                const r2 = rs2[i];
                rsRatio.push(r2 === 0 ? 100 : 100 * (rs1[i] / r2));
            }

            const rm2 = calcSMA(rsRatio, 9);
            const rsMomentum = [];
            for (let i = 0; i < rsRatio.length; i++) {
                const m2 = rm2[i];
                rsMomentum.push(m2 === 0 ? 100 : 100 * (rsRatio[i] / m2));
            }

            const len = rsRatio.length;
            if (len < 2) return;

            const rCurr = rsRatio[len - 1];
            const mCurr = rsMomentum[len - 1];
            const rPrev = rsRatio[len - 2];
            const mPrev = rsMomentum[len - 2];
            
            const pCurr = alignedPrices[len - 1];
            const pPrev = alignedPrices[len - 2];
            const priceChange = ((pCurr - pPrev) / pPrev) * 100;

            const closesAll = tkData.map(p => p.close);
            const historicalCloses = closesAll.slice(0, -1);
            
            const strongHigh = historicalCloses.length > 0 ? Math.max(...historicalCloses.slice(-250)) : 0;
            const strongLow = historicalCloses.length > 0 ? Math.min(...historicalCloses.slice(-250)) : 0;
            
            const shortTermCloses = historicalCloses.slice(-20);
            const weakHigh = shortTermCloses.length > 0 ? Math.max(...shortTermCloses) : 0;
            const weakLow = shortTermCloses.length > 0 ? Math.min(...shortTermCloses) : 0;

            const pctFromStrongHigh = strongHigh > 0 ? ((strongHigh - pCurr) / strongHigh) * 100 : 100;
            const pctFromStrongLow = strongLow > 0 ? ((pCurr - strongLow) / strongLow) * 100 : 100;
            const pctFromWeakHigh = weakHigh > 0 ? ((weakHigh - pCurr) / weakHigh) * 100 : 100;
            const pctFromWeakLow = weakLow > 0 ? ((pCurr - weakLow) / weakLow) * 100 : 100;

            const isNearStrongHigh = (pctFromStrongHigh > 0 && pctFromStrongHigh <= 5);
            const isNearStrongLow = (pctFromStrongLow >= 0 && pctFromStrongLow <= 5);
            const isNearWeakHigh = (pctFromWeakHigh > 0 && pctFromWeakHigh <= 3);
            const isNearWeakLow = (pctFromWeakLow >= 0 && pctFromWeakLow <= 3);
            const isBreakoutStrongHigh = (pctFromStrongHigh <= 0 && strongHigh > 0);

            let valuation = "Trung bình";
            let valuationColor = "var(--text-secondary)";
            
            if (isNearStrongLow) {
                valuation = "Rẻ (Hỗ trợ cứng)";
                valuationColor = "var(--profit-color)";
            } else if (isBreakoutStrongHigh) {
                valuation = "Rẻ (Vượt đỉnh)";
                valuationColor = "var(--profit-color)";
            } else if (isNearStrongHigh) {
                valuation = "Đắt (Kháng cự lớn)";
                valuationColor = "var(--loss-color)";
            } else if (isNearWeakLow) {
                valuation = "Rẻ ngắn hạn";
                valuationColor = "#3b82f6";
            } else if (isNearWeakHigh) {
                valuation = "Đắt ngắn hạn";
                valuationColor = "var(--loss-color)";
            } else if (pCurr < strongLow) {
                valuation = "Rẻ (Đáy mới)";
                valuationColor = "var(--profit-color)";
            } else if (pCurr > strongHigh) {
                valuation = "Đắt (Đỉnh mới)";
                valuationColor = "var(--loss-color)";
            }

            const rating = ratingMap.get(tk);
            const totalScore = rating ? rating.totalScore : 50;
            const rsiVal = rating ? rating.rsiVal : 50;
            const volRatio = rating ? rating.volRatio : 1.0;
            const aboveMA50 = rating ? rating.aboveMA50 : false;

            let signalName = "";
            let priorityText = "";
            let priorityVal = 0;
            let badgeColor = "";

            const isRRGImprovingToLeading = (rPrev < 100.2 && rCurr >= 100.2 && mPrev >= 100 && mCurr >= 100);
            const isRRGWeakeningToLeading = (rCurr >= 100.2 && mPrev < 100 && mCurr >= 100 && rPrev >= 100.2);
            const isRRGImprovingRising = (rCurr < 100.2 && mCurr >= 100 && rCurr > rPrev && mCurr > mPrev && rCurr >= 98);
            const isRRGStrongLeading = (rCurr >= 100.2 && mCurr >= 100 && rCurr > rPrev && mCurr > mPrev);

            if (isRRGImprovingToLeading || isRRGWeakeningToLeading) {
                signalName = isRRGImprovingToLeading ? "Cải thiện -> Leading" : "Pullback Leading";
                if (rsiVal > 70) {
                    priorityText = `<i class="fa-solid fa-triangle-exclamation" style="margin-right:3px;"></i> Cảnh giác (Quá mua)`;
                    priorityVal = 5;
                    badgeColor = "#ef4444";
                } else if (valuation.includes("Đắt")) {
                    priorityText = `<i class="fa-solid fa-triangle-exclamation" style="margin-right:3px;"></i> Cảnh giác (Giá đắt)`;
                    priorityVal = 5;
                    badgeColor = "#ef4444";
                } else if (!aboveMA50) {
                    priorityText = `<i class="fa-solid fa-triangle-exclamation" style="margin-right:3px;"></i> Cảnh giác (Dưới MA50)`;
                    priorityVal = 4;
                    badgeColor = "#f43f5e";
                } else if (aboveMA50 && volRatio >= 1.3 && rsiVal <= 65 && totalScore >= 70) {
                    priorityText = `<i class="fa-solid fa-star" style="margin-right:3px; color:#fbbf24;"></i> Rất cao (Vào lệnh)`;
                    priorityVal = 1;
                    badgeColor = "#10b981";
                } else if (aboveMA50 && totalScore >= 60) {
                    priorityText = `<i class="fa-solid fa-circle-check" style="margin-right:3px;"></i> Cao`;
                    priorityVal = 2;
                    badgeColor = "#22c55e";
                } else {
                    priorityText = `<i class="fa-solid fa-circle-info" style="margin-right:3px;"></i> Trung bình`;
                    priorityVal = 3;
                    badgeColor = "#f59e0b";
                }
            } else if (isRRGImprovingRising) {
                signalName = "Improving hướng lên";
                if (rsiVal > 70) {
                    priorityText = `<i class="fa-solid fa-triangle-exclamation" style="margin-right:3px;"></i> Cảnh giác (Quá mua)`;
                    priorityVal = 5;
                    badgeColor = "#ef4444";
                } else if (valuation.includes("Đắt")) {
                    priorityText = `<i class="fa-solid fa-triangle-exclamation" style="margin-right:3px;"></i> Cảnh giác (Giá đắt)`;
                    priorityVal = 5;
                    badgeColor = "#ef4444";
                } else if (totalScore >= 60 && aboveMA50) {
                    priorityText = `<i class="fa-solid fa-circle-arrow-up" style="margin-right:3px;"></i> Cao (Tích lũy)`;
                    priorityVal = 2;
                    badgeColor = "#3b82f6";
                } else {
                    priorityText = `<i class="fa-solid fa-circle-info" style="margin-right:3px;"></i> Trung bình`;
                    priorityVal = 3;
                    badgeColor = "#94a3b8";
                }
            } else if (isRRGStrongLeading) {
                signalName = "Duy trì Leading";
                if (rsiVal > 70) {
                    priorityText = `<i class="fa-solid fa-triangle-exclamation" style="margin-right:3px;"></i> Cảnh giác (Quá mua)`;
                    priorityVal = 5;
                    badgeColor = "#ef4444";
                } else if (valuation.includes("Đắt")) {
                    priorityText = `<i class="fa-solid fa-triangle-exclamation" style="margin-right:3px;"></i> Cảnh giác (Giá đắt)`;
                    priorityVal = 5;
                    badgeColor = "#ef4444";
                } else {
                    priorityText = `<i class="fa-solid fa-eye" style="margin-right:3px;"></i> Theo dõi (Giữ)`;
                    priorityVal = 3;
                    badgeColor = "#14b8a6";
                }
            }

            if (priorityVal > 0) {
                alerts.push({
                    ticker: tk,
                    signal: signalName,
                    ratio: rCurr,
                    momentum: mCurr,
                    price: pCurr,
                    change: priceChange,
                    totalScore: totalScore,
                    rsiVal: rsiVal,
                    volRatio: volRatio,
                    aboveMA50: aboveMA50,
                    isNearStrongLow,
                    isBreakoutStrongHigh,
                    isNearStrongHigh,
                    isNearWeakLow,
                    isNearWeakHigh,
                    pctFromStrongHigh,
                    valuation,
                    valuationColor,
                    priorityText: priorityText,
                    priorityVal: priorityVal,
                    badgeColor: badgeColor
                });
            }
        } catch (e) {
            console.error("Error calculating alerts for ticker " + tk, e);
        }
    });

    tbody.innerHTML = '';
    if (alerts.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 12px; color: var(--text-secondary);">Không có mã nào thỏa mãn tiêu chí tín hiệu vào lệnh tốt tại thời điểm hiện tại.</td></tr>`;
        return;
    }

    alerts.sort((a, b) => {
        if (a.priorityVal !== b.priorityVal) {
            return a.priorityVal - b.priorityVal;
        }
        return b.totalScore - a.totalScore;
    });

    alerts.forEach(al => {
        const tr = document.createElement('tr');
        tr.style.borderBottom = '1px solid rgba(255,255,255,0.05)';
        
        const changeSign = al.change >= 0 ? '+' : '';
        const changeColor = al.change > 0 ? 'var(--profit-color)' : al.change < 0 ? 'var(--loss-color)' : 'var(--text-secondary)';
        
        const priceFormatted = typeof formatPriceDbPrice === 'function' ? formatPriceDbPrice(al.price * 1000) : (al.price * 1000).toLocaleString();

        const chips = [];
        if (al.rsiVal > 70) {
            chips.push(`<span style="background: rgba(239, 68, 68, 0.15); color: #ef4444; padding: 2px 5px; border-radius: 4px; font-size: 0.65rem; font-weight: 600; margin-right: 4px;">RSI ${al.rsiVal.toFixed(0)} 🔥</span>`);
        } else if (al.rsiVal < 30) {
            chips.push(`<span style="background: rgba(59, 130, 246, 0.15); color: #3b82f6; padding: 2px 5px; border-radius: 4px; font-size: 0.65rem; font-weight: 600; margin-right: 4px;">RSI ${al.rsiVal.toFixed(0)} ❄️</span>`);
        } else {
            chips.push(`<span style="background: rgba(255, 255, 255, 0.08); color: var(--text-secondary); padding: 2px 5px; border-radius: 4px; font-size: 0.65rem; font-weight: 600; margin-right: 4px;">RSI ${al.rsiVal.toFixed(0)}</span>`);
        }

        if (al.volRatio >= 1.5) {
            chips.push(`<span style="background: rgba(16, 185, 129, 0.15); color: #10b981; padding: 2px 5px; border-radius: 4px; font-size: 0.65rem; font-weight: 600; margin-right: 4px;">⚡ Vol x${al.volRatio.toFixed(1)}</span>`);
        }

        if (al.aboveMA50) {
            chips.push(`<span style="background: rgba(59, 130, 246, 0.15); color: #3b82f6; padding: 2px 5px; border-radius: 4px; font-size: 0.65rem; font-weight: 600; margin-right: 4px;">> MA50</span>`);
        }

        if (al.isNearStrongLow) {
            chips.push(`<span style="background: rgba(16, 185, 129, 0.15); color: #10b981; padding: 2px 5px; border-radius: 4px; font-size: 0.65rem; font-weight: 600; margin-right: 4px;">🟢 Đáy mạnh</span>`);
        } else if (al.isBreakoutStrongHigh) {
            chips.push(`<span style="background: rgba(16, 185, 129, 0.15); color: #10b981; padding: 2px 5px; border-radius: 4px; font-size: 0.65rem; font-weight: 600; margin-right: 4px;">🚀 Vượt đỉnh lớn</span>`);
        } else if (al.isNearStrongHigh) {
            chips.push(`<span style="background: rgba(239, 68, 68, 0.15); color: #ef4444; padding: 2px 5px; border-radius: 4px; font-size: 0.65rem; font-weight: 600; margin-right: 4px;">🏔️ Đỉnh mạnh (-${al.pctFromStrongHigh.toFixed(1)}%)</span>`);
        } else if (al.isNearWeakLow) {
            chips.push(`<span style="background: rgba(59, 130, 246, 0.15); color: #3b82f6; padding: 2px 5px; border-radius: 4px; font-size: 0.65rem; font-weight: 600; margin-right: 4px;">🟢 Đáy yếu</span>`);
        } else if (al.isNearWeakHigh) {
            chips.push(`<span style="background: rgba(239, 68, 68, 0.1); color: #f87171; padding: 2px 5px; border-radius: 4px; font-size: 0.65rem; margin-right: 4px;">🏔️ Đỉnh yếu</span>`);
        }

        const indicatorStatusHtml = chips.join('');
        
        let scoreColor = '#94a3b8';
        if (al.totalScore >= 75) scoreColor = '#10b981';
        else if (al.totalScore >= 60) scoreColor = '#3b82f6';
        else if (al.totalScore >= 45) scoreColor = '#f59e0b';
        else scoreColor = '#ef4444';

        tr.innerHTML = `
            <td style="padding: 8px 12px; font-weight: 600; color: var(--accent-color);">${al.ticker}</td>
            <td style="padding: 8px 12px; font-weight: 500;">${al.signal}</td>
            <td style="padding: 8px 12px; text-align: center; font-weight: 700; color: ${al.valuationColor};">${al.valuation}</td>
            <td style="padding: 8px 12px; text-align: center;">
                <span style="font-weight: 700; color: ${scoreColor};">${al.totalScore}</span><span style="color:var(--text-secondary); font-size:0.7rem;">/100</span>
            </td>
            <td style="padding: 8px 12px; text-align: left;">${indicatorStatusHtml}</td>
            <td style="padding: 8px 12px; text-align: right; font-weight: 600;">${priceFormatted}</td>
            <td style="padding: 8px 12px; text-align: right; font-weight: 600; color: ${changeColor};">${changeSign}${al.change.toFixed(2)}%</td>
            <td style="padding: 8px 12px; text-align: center;">
                <span style="background: ${al.badgeColor}22; color: ${al.badgeColor}; border: 1px solid ${al.badgeColor}; padding: 2px 6px; border-radius: 4px; font-size: 0.68rem; font-weight: 600;">
                    ${al.priorityText}
                </span>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function runRRGTransitionScan() {
    const fromVal = document.getElementById('rrg-scan-from').value;
    const toVal = document.getElementById('rrg-scan-to').value;
    const scanTimeframe = document.getElementById('rrg-scan-timeframe').value;
    const resultsContainer = document.getElementById('rrg-scan-results');
    const tbody = document.getElementById('rrg-scan-results-tbody');
    const benchmarkSelect = document.getElementById('rrg-benchmark-select');
    
    if (!tbody || !resultsContainer || !benchmarkSelect) return;
    
    tbody.innerHTML = '';
    resultsContainer.style.display = 'block';

    const benchmark = getBenchmarkKey(benchmarkSelect.value);
    const benchmarkData = historicalPricesCache[benchmark] || [];
    if (benchmarkData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="empty-state" style="text-align:center;padding:12px;color:var(--loss-color);">Không tìm thấy dữ liệu giá cho mã chuẩn ${benchmark} để so sánh.</td></tr>`;
        return;
    }
    
    if (benchmarkData.length < 26) {
        tbody.innerHTML = `<tr><td colspan="5" class="empty-state" style="text-align:center;padding:12px;color:var(--loss-color);">Mã chuẩn ${benchmark} không đủ dữ liệu (tối thiểu 26 phiên).</td></tr>`;
        return;
    }

    const benchChrono = globalResampleData(benchmarkData, scanTimeframe);
    const benchMap = rrgBuildBenchMap(benchChrono);

    const benchmarkExchange = getTickerExchange(benchmark);
    const allStoredTickers = Object.keys(historicalPricesCache).filter(tk => 
        tk !== benchmark &&
        tk !== 'VN30INDEX' && 
        tk !== 'VNINDEX' &&
        getTickerExchange(tk) === benchmarkExchange
    );

    const matches = [];

    allStoredTickers.forEach(tk => {
        try {
            const tkData = historicalPricesCache[tk] || [];
            if (tkData.length < 26) return;

            const tkChrono = globalResampleData(tkData, scanTimeframe);
            const alignedDates = [];
            const rsValues = [];

            tkChrono.forEach(p => {
                const benchClose = rrgGetBenchClose(p, benchMap);
                if (benchClose > 0) {
                    alignedDates.push(p.dateStr);
                    rsValues.push((p.adjusted || p.close) / benchClose);
                }
            });

            if (rsValues.length < 26) return;

            const rs1 = calcSMA(rsValues, 12);
            const rs2 = calcSMA(rsValues, 26);
            const rsRatio = [];
            for (let i = 0; i < rsValues.length; i++) {
                const r2 = rs2[i];
                rsRatio.push(r2 === 0 ? 100 : 100 * (rs1[i] / r2));
            }

            const rm2 = calcSMA(rsRatio, 9);
            const rsMomentum = [];
            for (let i = 0; i < rsRatio.length; i++) {
                const m2 = rm2[i];
                rsMomentum.push(m2 === 0 ? 100 : 100 * (rsRatio[i] / m2));
            }

            const len = rsRatio.length;
            if (len < 2) return;

            function getQuadrant(ratio, momentum) {
                if (ratio >= 100 && momentum >= 100) return 'Leading';
                if (ratio >= 100 && momentum < 100) return 'Weakening';
                if (ratio < 100 && momentum < 100) return 'Lagging';
                return 'Improving';
            }

            const qToday = getQuadrant(rsRatio[len - 1], rsMomentum[len - 1]);
            const qYesterday = getQuadrant(rsRatio[len - 2], rsMomentum[len - 2]);

            if (qToday !== qYesterday) {
                let match = false;
                if (fromVal === 'ANY' && toVal === 'ANY') {
                    match = true;
                } else if (fromVal === 'ANY') {
                    match = (qToday === toVal);
                } else if (toVal === 'ANY') {
                    match = (qYesterday === fromVal);
                } else {
                    match = (qYesterday === fromVal && qToday === toVal);
                }

                if (match) {
                    matches.push({
                        ticker: tk,
                        from: qYesterday,
                        to: qToday,
                        ratio: rsRatio[len - 1],
                        momentum: rsMomentum[len - 1]
                    });
                }
            }
        } catch(e) {
            console.error(e);
        }
    });

    if (matches.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="empty-state" style="text-align:center;padding:12px;color:var(--text-secondary);">Không tìm thấy mã nào chuyển vùng phù hợp với điều kiện quét.</td></tr>`;
        return;
    }

    matches.sort((a, b) => b.ratio - a.ratio);

    matches.forEach(m => {
        const tr = document.createElement('tr');
        tr.style.borderBottom = '1px solid rgba(255,255,255,0.05)';
        
        let fromColor = '#94a3b8';
        if (m.from === 'Leading') fromColor = '#10b981';
        else if (m.from === 'Weakening') fromColor = '#f59e0b';
        else if (m.from === 'Lagging') fromColor = '#ef4444';
        else if (m.from === 'Improving') fromColor = '#3b82f6';

        let toColor = '#94a3b8';
        if (m.to === 'Leading') toColor = '#10b981';
        else if (m.to === 'Weakening') toColor = '#f59e0b';
        else if (m.to === 'Lagging') toColor = '#ef4444';
        else if (m.to === 'Improving') toColor = '#3b82f6';

        tr.innerHTML = `
            <td style="padding: 8px 12px; font-weight: 600; color: var(--accent-color);">${m.ticker}</td>
            <td style="padding: 8px 12px;">
                <span style="color:${fromColor}; font-weight:600;">${m.from}</span>
                <i class="fa-solid fa-arrow-right" style="margin: 0 4px; opacity:0.5;"></i>
                <span style="color:${toColor}; font-weight:600;">${m.to}</span>
            </td>
            <td style="padding: 8px 12px; text-align: right;">${m.ratio.toFixed(2)}</td>
            <td style="padding: 8px 12px; text-align: right;">${m.momentum.toFixed(2)}</td>
            <td style="padding: 8px 12px; text-align: center;">
                <button class="date-filter-btn rrg-scan-view-btn" data-ticker="${m.ticker}" style="padding: 2px 8px; font-size: 0.7rem;">Xem chi tiết</button>
            </td>
        `;

        tr.querySelector('.rrg-scan-view-btn').addEventListener('click', () => {
            selectPriceDbTicker(m.ticker);
            const tableTitle = document.getElementById('price-db-detail-title');
            if (tableTitle) {
                tableTitle.scrollIntoView({ behavior: 'smooth' });
            }
        });

        tbody.appendChild(tr);
    });
}

function computeRRGPointsForTop10(tkData, benchData) {
    const parseTs = (p) => {
        if (typeof p.dateVal === 'number' && p.dateVal > 1e10) return new Date(p.dateVal).setHours(0,0,0,0);
        if (typeof p.dateVal === 'string' && p.dateVal) {
            const pts = p.dateVal.split('-');
            if (pts.length === 3) return new Date(parseInt(pts[0]), parseInt(pts[1])-1, parseInt(pts[2])).getTime();
        }
        if (p.dateStr) {
            const pts = p.dateStr.split('/');
            if (pts.length === 3) return new Date(parseInt(pts[2]), parseInt(pts[1])-1, parseInt(pts[0])).getTime();
        }
        return null;
    };

    const tkChrono = [...tkData].reverse();
    const benchChrono = [...benchData].reverse();

    const benchMap = new Map();
    const DAY_MS = 86400000;
    benchChrono.forEach(b => { const ts = parseTs(b); if (ts) benchMap.set(ts, b.adjusted || b.close); });

    const getBenchTs = (p) => {
        const ts = parseTs(p);
        if (!ts) return null;
        for (const d of [0, -DAY_MS, DAY_MS, -2*DAY_MS, 2*DAY_MS]) {
            const v = benchMap.get(ts + d);
            if (v > 0) return v;
        }
        return null;
    };

    const rsValues = [];
    const alignedPrices = [];
    const alignedDates = [];

    tkChrono.forEach(p => {
        const benchClose = getBenchTs(p);
        if (benchClose > 0) {
            rsValues.push((p.adjusted || p.close) / benchClose);
            alignedPrices.push(p.adjusted || p.close);
            alignedDates.push(p.dateStr || '');
        }
    });

    if (rsValues.length < 26) return [];

    const rs1 = calcSMA(rsValues, 12);
    const rs2 = calcSMA(rsValues, 26);
    const rsRatio = [];
    for (let i = 0; i < rsValues.length; i++) {
        const r2 = rs2[i];
        rsRatio.push(r2 === 0 ? 100 : 100 * (rs1[i] / r2));
    }

    const rm2 = calcSMA(rsRatio, 9);
    const rsMomentum = [];
    for (let i = 0; i < rsRatio.length; i++) {
        const m2 = rm2[i];
        rsMomentum.push(m2 === 0 ? 100 : 100 * (rsRatio[i] / m2));
    }

    const points = [];
    for (let i = 0; i < rsRatio.length; i++) {
        points.push({
            date: alignedDates[i],
            ratio: rsRatio[i],
            momentum: rsMomentum[i],
            price: alignedPrices[i]
        });
    }
    return points;
}

function calcForecastDirectionRate(points, tkData, benchData) {
    const totalPoints = points.length;
    if (totalPoints < 30) return 0;

    let count = 0;
    let directionMatches = 0;

    const startIndex = Math.max(4, totalPoints - 15 - 7);
    const endIndex = totalPoints - 8;

    for (let t = startIndex; t <= endIndex; t++) {
        const p0 = points[t];
        const p1 = points[t - 1];
        const p2 = points[t - 2];
        const p3 = points[t - 3];
        const p4 = points[t - 4];

        const actualFuture = points.slice(t + 1, t + 8);
        if (actualFuture.length < 7) continue;

        const v0x = p0.x - p1.x, v0y = p0.y - p1.y;
        const v1x = p1.x - p2.x, v1y = p1.y - p2.y;
        const v2x = p2.x - p3.x, v2y = p2.y - p3.y;
        const v3x = p3.x - p4.x, v3y = p3.y - p4.y;

        const dx1 = v0x * 0.5 + v1x * 0.3 + v2x * 0.2;
        const dy1 = v0y * 0.5 + v1y * 0.3 + v2y * 0.2;
        const dx2 = v1x * 0.5 + v2x * 0.3 + v3x * 0.2;
        const dy2 = v1y * 0.5 + v2y * 0.3 + v3y * 0.2;

        let ax = dx1 - dx2;
        let ay = dy1 - dy2;

        const accelMag = Math.sqrt(ax * ax + ay * ay);
        const maxAccel = 0.20;
        if (accelMag > maxAccel) {
            ax = (ax / accelMag) * maxAccel;
            ay = (ay / accelMag) * maxAccel;
        }

        let weeklyDx = 0;
        let weeklyDy = 0;

        if (tkData && benchData) {
            const anchorDate = parseDate(p0.dateStr);
            const truncatedTkData = tkData.filter(d => parseDate(d.dateStr || d.dateVal) <= anchorDate);
            const truncatedBenchData = benchData.filter(d => parseDate(d.dateStr || d.dateVal) <= anchorDate);

            if (truncatedTkData.length >= 26) {
                const wPoints = computeRRGPoints(truncatedTkData, truncatedBenchData, 'weekly', 5);
                if (wPoints && wPoints.length >= 2) {
                    let wIdx = wPoints.length - 1;
                    if (wIdx >= 3) {
                        const wp0 = wPoints[wIdx];
                        const wp1 = wPoints[wIdx - 1];
                        const wp2 = wPoints[wIdx - 2];
                        const wp3 = wPoints[wIdx - 3];
                        const vw0x = (wp0.x - wp1.x) / 5, vw0y = (wp0.y - wp1.y) / 5;
                        const vw1x = (wp1.x - wp2.x) / 5, vw1y = (wp1.y - wp2.y) / 5;
                        const vw2x = (wp2.x - wp3.x) / 5, vw2y = (wp2.y - wp3.y) / 5;
                        weeklyDx = vw0x * 0.5 + vw1x * 0.3 + vw2x * 0.2;
                        weeklyDy = vw0y * 0.5 + vw1y * 0.3 + vw2y * 0.2;
                    } else {
                        const wp0 = wPoints[wIdx];
                        const wp1 = wPoints[wIdx - 1];
                        weeklyDx = (wp0.x - wp1.x) / 5;
                        weeklyDy = (wp0.y - wp1.y) / 5;
                    }
                }
            }
        }

        let currX = p0.x;
        let currY = p0.y;
        let currDx = dx1;
        let currDy = dy1;

        if (weeklyDx !== 0 || weeklyDy !== 0) {
            currDx = currDx * 0.95 + weeklyDx * 0.05;
            currDy = currDy * 0.95 + weeklyDy * 0.05;
        }

        const dist = Math.sqrt(Math.pow(p0.x - 100, 2) + Math.pow(p0.y - 100, 2));
        const decay = Math.max(0.60, Math.min(0.95, 0.70 + 0.02 * dist));

        for (let s = 0; s < 7; s++) {
            currDx += ax;
            currDy += ay;
            currDx *= decay;
            currDy *= decay;
            ax *= decay;
            ay *= decay;
            currX += currDx;
            currY += currDy;
        }

        const vPredX = currX - p0.x;
        const vPredY = currY - p0.y;
        const vActX = actualFuture[6].x - p0.x;
        const vActY = actualFuture[6].y - p0.y;

        const dotProd = vPredX * vActX + vPredY * vActY;
        const magPred = Math.sqrt(vPredX * vPredX + vPredY * vPredY);
        const magAct = Math.sqrt(vActX * vActX + vActY * vActY);

        let cosTheta = 0;
        if (magPred > 0 && magAct > 0) {
            cosTheta = dotProd / (magPred * magAct);
        }

        if (cosTheta >= 0.707) {
            directionMatches++;
        }
        count++;
    }

    return count > 0 ? directionMatches / count : 0;
}

function calcEntrySignalWinRate(points) {
    let position = null;
    const trades = [];

    for (let i = 1; i < points.length; i++) {
        const pt = points[i];
        const pt_prev = points[i - 1];

        const rPrev = pt_prev.ratio;
        const mPrev = pt_prev.momentum;
        const rCurr = pt.ratio;
        const mCurr = pt.momentum;

        const buySig = (rPrev < 100.2 && rCurr >= 100.2 && mPrev >= 100 && mCurr >= 100);
        const sellSig = (rCurr < rPrev && mCurr < mPrev);

        if (position === null) {
            if (buySig) {
                position = { buyPrice: pt.price };
            }
        } else {
            if (sellSig) {
                const pnl = (pt.price - position.buyPrice) / position.buyPrice;
                trades.push(pnl);
                position = null;
            }
        }
    }

    if (position !== null) {
        const pnl = (points[points.length - 1].price - position.buyPrice) / position.buyPrice;
        trades.push(pnl);
    }

    if (trades.length === 0) {
        return { winRate: 0, tradesCount: 0 };
    }

    const wins = trades.filter(t => t > 0);
    return { winRate: wins.length / trades.length, tradesCount: trades.length };
}

async function runRRGBacktest() {
    const tickerInput = document.getElementById('rrg-backtest-ticker-input');
    const daysInput = document.getElementById('rrg-backtest-days');
    const reportEl = document.getElementById('rrg-backtest-report');
    const tableBody = document.getElementById('rrg-backtest-table-body');
    const meeEl = document.getElementById('backtest-metric-mee');
    const dirEl = document.getElementById('backtest-metric-dir');
    const quadEl = document.getElementById('backtest-metric-quad');
    const ratingEl = document.getElementById('backtest-metric-rating');

    if (!tickerInput || !daysInput || !reportEl || !tableBody) return;

    const tk = tickerInput.value.toUpperCase().trim();
    const testDays = parseInt(daysInput.value, 10) || 20;

    const benchmarkSelect = document.getElementById('rrg-benchmark-select');
    const benchmark = benchmarkSelect ? getBenchmarkKey(benchmarkSelect.value) : 'VNINDEX';

    const tkData = historicalPricesCache[tk] || [];
    const benchData = historicalPricesCache[benchmark] || [];

    if (tkData.length < 50 || benchData.length < 50) {
        alert("Dữ liệu lịch sử không đủ (tối thiểu cần 50 phiên cho cả cổ phiếu và benchmark).");
        return;
    }

    reportEl.style.display = 'block';
    tableBody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 10px;">Đang chạy kiểm định...</td></tr>';

    const resampleMode = 'daily';
    const allTkPoints = computeRRGPoints(tkData, benchData, resampleMode, tkData.length);
    if (!allTkPoints || allTkPoints.length < 26) {
        tableBody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 10px; color: var(--loss-color);">Không đủ điểm RRG được tính toán.</td></tr>';
        return;
    }

    const totalPoints = allTkPoints.length;
    const startIndex = Math.max(4, totalPoints - testDays - 7);
    const endIndex = totalPoints - 8;

    let totalMEE = 0;
    let directionMatches = 0;
    let quadrantMatches = 0;
    let count = 0;
    let tableRowsHtml = '';

    const getQuadrant = (x, y) => {
        if (x >= 100 && y >= 100) return 'Leading';
        if (x < 100 && y >= 100) return 'Improving';
        if (x < 100 && y < 100) return 'Lagging';
        return 'Weakening';
    };

    const getQuadrantColor = (quad) => {
        if (quad === 'Leading') return '#10b981';
        if (quad === 'Improving') return '#3b82f6';
        if (quad === 'Lagging') return '#ef4444';
        return '#f59e0b';
    };

    for (let t = startIndex; t <= endIndex; t++) {
        const anchor = allTkPoints[t];
        const p0 = allTkPoints[t];
        const p1 = allTkPoints[t - 1];
        const p2 = allTkPoints[t - 2];

        const actualFuture = [];
        for (let step = 1; step <= 7; step++) {
            actualFuture.push(allTkPoints[t + step]);
        }

        let dx1 = p0.x - p1.x;
        let dy1 = p0.y - p1.y;
        let dx2 = p1.x - p2.x;
        let dy2 = p1.y - p2.y;

        if (t >= 4) {
            const p3 = allTkPoints[t - 3];
            const p4 = allTkPoints[t - 4];
            const v0x = p0.x - p1.x, v0y = p0.y - p1.y;
            const v1x = p1.x - p2.x, v1y = p1.y - p2.y;
            const v2x = p2.x - p3.x, v2y = p2.y - p3.y;
            const v3x = p3.x - p4.x, v3y = p3.y - p4.y;

            dx1 = v0x * 0.5 + v1x * 0.3 + v2x * 0.2;
            dy1 = v0y * 0.5 + v1y * 0.3 + v2y * 0.2;
            dx2 = v1x * 0.5 + v2x * 0.3 + v3x * 0.2;
            dy2 = v1y * 0.5 + v2y * 0.3 + v3y * 0.2;
        }

        let ax = dx1 - dx2;
        let ay = dy1 - dy2;

        const accelMag = Math.sqrt(ax * ax + ay * ay);
        const maxAccel = 0.20;
        if (accelMag > maxAccel) {
            ax = (ax / accelMag) * maxAccel;
            ay = (ay / accelMag) * maxAccel;
        }

        let weeklyDx = 0;
        let weeklyDy = 0;
        
        const anchorDate = parseDate(anchor.dateStr);
        const truncatedTkData = tkData.filter(d => parseDate(d.dateStr || d.dateVal) <= anchorDate);
        const truncatedBenchData = benchData.filter(d => parseDate(d.dateStr || d.dateVal) <= anchorDate);

        if (truncatedTkData.length >= 26) {
            const wPoints = computeRRGPoints(truncatedTkData, truncatedBenchData, 'weekly', 5);
            if (wPoints && wPoints.length >= 2) {
                let wIdx = wPoints.length - 1;
                if (wIdx >= 3) {
                    const wp0 = wPoints[wIdx];
                    const wp1 = wPoints[wIdx - 1];
                    const wp2 = wPoints[wIdx - 2];
                    const wp3 = wPoints[wIdx - 3];
                    const vw0x = (wp0.x - wp1.x) / 5, vw0y = (wp0.y - wp1.y) / 5;
                    const vw1x = (wp1.x - wp2.x) / 5, vw1y = (wp1.y - wp2.y) / 5;
                    const vw2x = (wp2.x - wp3.x) / 5, vw2y = (wp2.y - wp3.y) / 5;
                    weeklyDx = vw0x * 0.5 + vw1x * 0.3 + vw2x * 0.2;
                    weeklyDy = vw0y * 0.5 + vw1y * 0.3 + vw2y * 0.2;
                } else {
                    const wp0 = wPoints[wIdx];
                    const wp1 = wPoints[wIdx - 1];
                    weeklyDx = (wp0.x - wp1.x) / 5;
                    weeklyDy = (wp0.y - wp1.y) / 5;
                }
            }
        }

        const projPoints = [];
        let currX = p0.x;
        let currY = p0.y;
        let currDx = dx1;
        let currDy = dy1;
        const dist = Math.sqrt(Math.pow(p0.x - 100, 2) + Math.pow(p0.y - 100, 2));
        const decay = Math.max(0.60, Math.min(0.95, 0.70 + 0.02 * dist));

        for (let s = 1; s <= 7; s++) {
            currDx += ax;
            currDy += ay;

            if (weeklyDx !== 0 || weeklyDy !== 0) {
                currDx = currDx * 0.95 + weeklyDx * 0.05;
                currDy = currDy * 0.95 + weeklyDy * 0.05;
            }

            currDx *= decay;
            currDy *= decay;
            ax *= decay;
            ay *= decay;

            currX += currDx;
            currY += currDy;
            projPoints.push({ x: currX, y: currY });
        }

        const predFinal = projPoints[6];
        const actualFinal = actualFuture[6];

        if (predFinal && actualFinal) {
            let sumDist = 0;
            for (let step = 0; step < 7; step++) {
                const dx = projPoints[step].x - actualFuture[step].x;
                const dy = projPoints[step].y - actualFuture[step].y;
                sumDist += Math.sqrt(dx * dx + dy * dy);
            }
            const stepMEE = sumDist / 7;
            totalMEE += stepMEE;

            const vPredX = predFinal.x - anchor.x;
            const vPredY = predFinal.y - anchor.y;
            const vActX = actualFinal.x - anchor.x;
            const vActY = actualFinal.y - anchor.y;

            const dotProd = vPredX * vActX + vPredY * vActY;
            const magPred = Math.sqrt(vPredX * vPredX + vPredY * vPredY);
            const magAct = Math.sqrt(vActX * vActX + vActY * vActY);
            
            let cosTheta = 0;
            if (magPred > 0 && magAct > 0) {
                cosTheta = dotProd / (magPred * magAct);
            }
            const dirMatch = cosTheta >= 0.707;
            if (dirMatch) directionMatches++;

            const predQuad = getQuadrant(predFinal.x, predFinal.y);
            const actualQuad = getQuadrant(actualFinal.x, actualFinal.y);
            const quadMatch = predQuad === actualQuad;
            if (quadMatch) quadrantMatches++;

            count++;

            tableRowsHtml += `
                <tr style="border-bottom: 1px solid rgba(255,255,255,0.03);">
                    <td style="padding: 4px;">${anchor.dateStr}</td>
                    <td style="padding: 4px; text-align: center; color: ${getQuadrantColor(actualQuad)}; font-weight: 600;">${actualQuad}</td>
                    <td style="padding: 4px; text-align: center; color: ${getQuadrantColor(predQuad)}; font-weight: 600;">${predQuad}</td>
                    <td style="padding: 4px; text-align: right;">${stepMEE.toFixed(3)}</td>
                    <td style="padding: 4px; text-align: right; color: ${dirMatch ? '#10b981' : '#ef4444'};">${cosTheta.toFixed(3)}</td>
                </tr>
            `;
        }
    }

    if (count > 0) {
        const avgMEE = totalMEE / count;
        const dirRate = (directionMatches / count) * 100;
        const quadRate = (quadrantMatches / count) * 100;

        meeEl.textContent = avgMEE.toFixed(3);
        dirEl.textContent = dirRate.toFixed(1) + '%';
        quadEl.textContent = quadRate.toFixed(1) + '%';

        let rating = 'YẾU';
        let ratingColor = '#ef4444';
        if (dirRate >= 70 && avgMEE < 0.8) {
            rating = 'TỐT';
            ratingColor = '#10b981';
        } else if (dirRate >= 50 && avgMEE < 1.5) {
            rating = 'TRUNG BÌNH';
            ratingColor = '#f59e0b';
        } else if (dirRate >= 60 || avgMEE < 1.2) {
            rating = 'KHÁ';
            ratingColor = '#3b82f6';
        }
        ratingEl.textContent = rating;
        ratingEl.style.color = ratingColor;

        tableBody.innerHTML = tableRowsHtml;
    } else {
        tableBody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 10px; color: var(--loss-color);">Không có đủ dữ liệu để tính toán.</td></tr>';
    }
}

async function selectPriceDbTicker(ticker) {
    selectedPriceDbTicker = ticker.toUpperCase().trim();
    const tickerInput = document.getElementById('price-db-ticker');
    if (tickerInput) tickerInput.value = selectedPriceDbTicker;
    
    const benchmarkSelect = document.getElementById('rrg-benchmark-select');
    const benchmark = benchmarkSelect ? benchmarkSelect.value.toUpperCase().trim() : 'VNINDEX';
    if (selectedPriceDbTicker !== benchmark) {
        rrgSelectedTickers = [selectedPriceDbTicker];
        localStorage.setItem('rrgSelectedTickers', JSON.stringify(rrgSelectedTickers));
        
        if (typeof renderRRGTags === 'function') {
            renderRRGTags();
        } else {
            const tagsContainer = document.getElementById('rrg-selected-tags');
            if (tagsContainer) {
                tagsContainer.innerHTML = '';
                const tag = document.createElement('span');
                tag.className = 'rrg-tag';
                tag.innerHTML = `${selectedPriceDbTicker} <i class="fa-solid fa-xmark tag-close" data-ticker="${selectedPriceDbTicker}" style="margin-left: 4px; cursor: pointer;"></i>`;
                tagsContainer.appendChild(tag);

                tag.querySelector('.tag-close').addEventListener('click', (e) => {
                    e.stopPropagation();
                    rrgSelectedTickers = rrgSelectedTickers.filter(t => t !== selectedPriceDbTicker);
                    localStorage.setItem('rrgSelectedTickers', JSON.stringify(rrgSelectedTickers));
                    tag.remove();
                    if (typeof renderRRGChart === 'function') renderRRGChart();
                });
            }
        }
    }
    
    priceDbCurrentPage = 1;
    
    document.querySelectorAll('.price-db-chip').forEach(el => {
        el.classList.toggle('active', el.dataset.ticker === selectedPriceDbTicker);
    });
    document.querySelectorAll('.price-db-stored-item').forEach(el => {
        el.classList.remove('active');
        const nameEl = el.querySelector('span');
        if (nameEl && nameEl.textContent === selectedPriceDbTicker) {
            el.classList.add('active');
        }
    });

    await renderPriceDbDetailTable();
    if (typeof renderRRGChart === 'function') {
        renderRRGChart();
    }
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
        rCurr = rsRatioList[rsRatioList.length - 1];
        mCurr = rsMomentumList[rsMomentumList.length - 1];

        if (rCurr >= 100 && mCurr >= 100) rrgQuadrant = "Leading";
        else if (rCurr < 100 && mCurr >= 100) rrgQuadrant = "Improving";
        else if (rCurr >= 100 && mCurr < 100) rrgQuadrant = "Weakening";
        else rrgQuadrant = "Lagging";
    }

    const isBuy = (type === 'buy' || type === 'Mua');

    const wVnindex     = (SCORING_WEIGHTS.vnindex || SCORING_WEIGHTS_DEFAULT.vnindex).max;
    const wRrg         = (SCORING_WEIGHTS.rrg || SCORING_WEIGHTS_DEFAULT.rrg).max;
    const wVol         = (SCORING_WEIGHTS.volume || SCORING_WEIGHTS_DEFAULT.volume).max;
    const wMaPullback  = (SCORING_WEIGHTS.ma_pullback || SCORING_WEIGHTS_DEFAULT.ma_pullback).max;
    const wRrAtr       = (SCORING_WEIGHTS.rr_atr || SCORING_WEIGHTS_DEFAULT.rr_atr).max;

    let vnindexScore = 0;
    let vnindexText = "Dưới MA20/MA50";
    
    const vniHist = historicalPricesCache['VNINDEX'] || [];
    const vniSlice = vniHist
        .sort((a,b) => (a.dateVal || 0) - (b.dateVal || 0))
        .filter(b => b.dateVal <= targetTime);

    if (vniSlice.length >= 50) {
        const vniCloses = vniSlice.map(p => p.close);
        const vniCurr = vniCloses[vniCloses.length - 1];
        const vniMa20 = vniCloses.slice(-20).reduce((sum, v) => sum + v, 0) / 20;
        const vniMa50 = vniCloses.slice(-50).reduce((sum, v) => sum + v, 0) / 50;
        if (vniCurr >= vniMa20 && vniCurr >= vniMa50) {
            vnindexScore = wVnindex;
            vnindexText = "Trên MA20 & MA50 (Đánh thuận gió)";
        }
    } else {
        const ma20 = closes.slice(-20).reduce((sum, v) => sum + v, 0) / 20;
        const ma50 = closes.slice(-50).reduce((sum, v) => sum + v, 0) / 50;
        if (pCurr >= ma20 && pCurr >= ma50) {
            vnindexScore = wVnindex;
            vnindexText = "Trên MA20 & MA50 (Thuận xu hướng)";
        }
    }

    let rrgScore = 0;
    if (rrgQuadrant === "Leading" || rrgQuadrant === "Improving") {
        rrgScore = wRrg;
    } else if (rrgQuadrant === "Weakening") {
        rrgScore = Math.round(wRrg * 0.5);
    } else {
        rrgScore = Math.round(wRrg * 0.1);
    }

    const vCurr = sliceData[sliceData.length - 1].volume || 0;
    const prevVolumes = sliceData.slice(0, -1).map(p => p.volume || 0);
    const avgVol20 = prevVolumes.length > 0 ? (prevVolumes.slice(-20).reduce((sum, v) => sum + v, 0) / Math.min(20, prevVolumes.length)) : 0;
    const histVolRatio = avgVol20 > 0 ? vCurr / avgVol20 : 1;
    let volumeScore = 0;
    let volText = `Vol x${histVolRatio.toFixed(1)}`;
    if (histVolRatio >= 1.5) {
        volumeScore = wVol;
        volText += " (Bùng nổ dòng tiền)";
    } else if (histVolRatio >= 1.0) {
        volumeScore = Math.round(wVol * 0.4);
    }

    let maPullbackScore = 0;
    let pullbackText = "Lơ lửng";
    const ema9List = calculateEMAForRating(closes, 9);
    const ema21List = calculateEMAForRating(closes, 21);
    const ema9 = ema9List[ema9List.length - 1] || 0;
    const ema21 = ema21List[ema21List.length - 1] || 0;
    if (ema9 > 0 && ema21 > 0) {
        const dist9 = Math.abs(pCurr - ema9) / ema9;
        const dist21 = Math.abs(pCurr - ema21) / ema21;
        if (dist9 <= 0.015 || dist21 <= 0.015) {
            maPullbackScore = wMaPullback;
            pullbackText = "Gần EMA9/21 (Mua Pullback)";
        }
    }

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
    const atrList = calculateSMAForRating(trs, 14);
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

function getBenchmarkKey(benchmark) {
    if (!benchmark) return 'VNINDEX';
    const clean = benchmark.toUpperCase().trim();
    if (clean === 'HN-INDEX' && !historicalPricesCache['HN-INDEX'] && historicalPricesCache['HNX-INDEX']) {
        return 'HNX-INDEX';
    }
    if (clean === 'HNX-INDEX' && !historicalPricesCache['HNX-INDEX'] && historicalPricesCache['HN-INDEX']) {
        return 'HN-INDEX';
    }
    return clean;
}

function syncRRGWithCurrentBook() {
    const openTickers = new Set();
    const vols = {};
    globalTradeData.forEach(row => {
        const type = String(row["Tên lệnh"] || "").trim().toUpperCase();
        if (type === "NỆP TIỀN" || type === "RÚT TIỀN" || type === "CỔ TỨC" || type === "THUẾ/PHÍ" || type === "NẠP TIỀN" || type === "RÚT TIỀN") return;
        
        const tk = String(row["Mã"] || "").toUpperCase().trim();
        if (!tk) return;
        if (!vols[tk]) vols[tk] = 0;
        
        const volStr = String(row["Khối lượng"] || "0").replace(/,/g, '');
        const vol = parseFloat(volStr) || 0;
        
        if (type === "MUA") vols[tk] += vol;
        else if (type === "BÁN" || type === "BAN") vols[tk] -= vol;
    });
    
    for (const [tk, vol] of Object.entries(vols)) {
        if (vol > 0.01) openTickers.add(tk);
    }

    const benchmarkSelect = document.getElementById('rrg-benchmark-select');
    const benchmark = benchmarkSelect ? benchmarkSelect.value.toUpperCase().trim() : '';

    rrgSelectedTickers = [];
    openTickers.forEach(tk => {
        if (tk !== benchmark) {
            rrgSelectedTickers.push(tk);
        }
    });

    localStorage.setItem('rrgSelectedTickers', JSON.stringify(rrgSelectedTickers));
    
    const tagsContainer = document.getElementById('rrg-selected-tags');
    if (tagsContainer) {
        tagsContainer.innerHTML = '';
        rrgSelectedTickers.forEach(tk => {
            const tag = document.createElement('span');
            tag.className = 'rrg-tag';
            tag.innerHTML = `${tk} <i class="fa-solid fa-xmark tag-close" data-ticker="${tk}" style="margin-left: 4px; cursor: pointer;"></i>`;
            tagsContainer.appendChild(tag);
        });

        tagsContainer.querySelectorAll('.tag-close').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const tkToRemove = e.target.getAttribute('data-ticker');
                rrgSelectedTickers = rrgSelectedTickers.filter(t => t !== tkToRemove);
                localStorage.setItem('rrgSelectedTickers', JSON.stringify(rrgSelectedTickers));
                e.target.parentElement.remove();
                if (typeof renderRRGChart === 'function') renderRRGChart();
            });
        });
    }

    if (typeof renderRRGChart === 'function') renderRRGChart();
}

function initRRG() {
    const benchmarkSelect = document.getElementById('rrg-benchmark-select');
    if (!benchmarkSelect) return;

    try {
        const saved = localStorage.getItem('rrgSelectedTickers');
        rrgSelectedTickers = saved ? JSON.parse(saved) : ['HPG'];
    } catch(e) {
        rrgSelectedTickers = ['HPG'];
    }

    const pillDaily = document.getElementById('rrg-btn-daily');
    const pillWeekly = document.getElementById('rrg-btn-weekly');
    const resampleSelect = document.getElementById('rrg-resample-select');

    if (pillDaily && pillWeekly && resampleSelect) {
        const savedCycleType = localStorage.getItem('rrgCycleType') || 'weekly';
        resampleSelect.value = savedCycleType;
        if (savedCycleType === 'daily') {
            pillDaily.classList.add('active');
            pillWeekly.classList.remove('active');
        } else {
            pillWeekly.classList.add('active');
            pillDaily.classList.remove('active');
        }

        pillDaily.addEventListener('click', () => {
            pillDaily.classList.add('active');
            pillWeekly.classList.remove('active');
            resampleSelect.value = 'daily';
            renderRRGChart();
        });
        pillWeekly.addEventListener('click', () => {
            pillWeekly.classList.add('active');
            pillDaily.classList.remove('active');
            resampleSelect.value = 'weekly';
            renderRRGChart();
        });
    }

    const tailSlider = document.getElementById('rrg-tail-slider');
    const tailVal = document.getElementById('rrg-tail-val');
    if (tailSlider && tailVal) {
        const savedTail = localStorage.getItem('rrgTailLength') || '30';
        tailSlider.value = savedTail;
        tailVal.textContent = savedTail;

        tailSlider.addEventListener('input', (e) => {
            tailVal.textContent = e.target.value;
        });
        tailSlider.addEventListener('change', () => {
            renderRRGChart();
        });
    }

    const forecastBackSlider = document.getElementById('rrg-forecast-back-slider');
    const forecastBackVal = document.getElementById('rrg-forecast-back-val');
    if (forecastBackSlider && forecastBackVal) {
        const savedForecastBack = localStorage.getItem('rrgForecastBackLength') || '5';
        forecastBackSlider.value = savedForecastBack;
        forecastBackVal.textContent = savedForecastBack;

        forecastBackSlider.addEventListener('input', (e) => {
            forecastBackVal.textContent = e.target.value;
        });
        forecastBackSlider.addEventListener('change', () => {
            localStorage.setItem('rrgForecastBackLength', forecastBackSlider.value);
            renderRRGChart();
        });
    }

    const searchInput = document.getElementById('rrg-ticker-search-input');
    const suggestionsDropdown = document.getElementById('rrg-suggestions-dropdown');

    const getStoredTickers = () => {
        return Object.keys(historicalPricesCache).sort();
    };

    function renderRRGTags() {
        const tagsContainer = document.getElementById('rrg-selected-tags');
        if (!tagsContainer) return;
        tagsContainer.innerHTML = '';

        const benchmarkSelect = document.getElementById('rrg-benchmark-select');
        const benchmark = benchmarkSelect ? benchmarkSelect.value.toUpperCase().trim() : 'VNINDEX';
        const benchmarkExchange = getTickerExchange(benchmark);

        rrgSelectedTickers.forEach(tk => {
            const tag = document.createElement('span');
            tag.className = 'rrg-tag';
            
            const tkExchange = getTickerExchange(tk);
            const isMismatch = tk !== benchmark && tkExchange !== benchmarkExchange;
            if (isMismatch) {
                tag.style.borderColor = 'rgba(239, 68, 68, 0.6)';
                tag.style.color = '#ef4444';
                tag.title = `Mã ${tk} (${tkExchange}) khác sàn với Mã chuẩn ${benchmark} (${benchmarkExchange})`;
            }
            
            tag.innerHTML = `${tk} <i class="fa-solid fa-xmark tag-close" data-ticker="${tk}" style="margin-left: 4px; cursor: pointer;"></i>`;
            tagsContainer.appendChild(tag);
        });

        tagsContainer.querySelectorAll('.tag-close').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const tkToRemove = e.target.getAttribute('data-ticker');
                rrgSelectedTickers = rrgSelectedTickers.filter(t => t !== tkToRemove);
                localStorage.setItem('rrgSelectedTickers', JSON.stringify(rrgSelectedTickers));
                renderRRGTags();
                renderRRGChart();
            });
        });
    }

    if (searchInput && suggestionsDropdown) {
        const showSuggestions = (query) => {
            const allTickers = getStoredTickers();
            const benchmark = benchmarkSelect ? benchmarkSelect.value.toUpperCase().trim() : 'VNINDEX';
            const filtered = allTickers.filter(tk => 
                tk !== benchmark && 
                !rrgSelectedTickers.includes(tk) && 
                tk.toLowerCase().includes(query.toLowerCase())
            );

            suggestionsDropdown.innerHTML = '';
            if (filtered.length === 0) {
                suggestionsDropdown.classList.add('hidden');
                return;
            }

            filtered.forEach(tk => {
                const item = document.createElement('div');
                item.className = 'rrg-suggestion-item';
                item.textContent = tk;
                item.addEventListener('click', () => {
                    rrgSelectedTickers.push(tk);
                    localStorage.setItem('rrgSelectedTickers', JSON.stringify(rrgSelectedTickers));
                    searchInput.value = '';
                    suggestionsDropdown.classList.add('hidden');
                    
                    // Automatically choose appropriate benchmark based on ticker exchange
                    const exch = getTickerExchange(tk);
                    if (exch === 'HNX') {
                        handleBenchmarkChange('HNX-INDEX');
                    } else {
                        handleBenchmarkChange('VNINDEX');
                    }
                });
                suggestionsDropdown.appendChild(item);
            });
            suggestionsDropdown.classList.remove('hidden');
        };

        searchInput.addEventListener('input', (e) => {
            showSuggestions(e.target.value.trim());
        });

        searchInput.addEventListener('focus', () => {
            showSuggestions(searchInput.value.trim());
        });

        document.addEventListener('click', (e) => {
            if (!e.target.closest('.rrg-ticker-search-box')) {
                suggestionsDropdown.classList.add('hidden');
            }
        });

        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const val = searchInput.value.trim().toUpperCase();
                const allTickers = getStoredTickers();
                if (val && allTickers.includes(val) && !rrgSelectedTickers.includes(val)) {
                    rrgSelectedTickers.push(val);
                    localStorage.setItem('rrgSelectedTickers', JSON.stringify(rrgSelectedTickers));
                    searchInput.value = '';
                    suggestionsDropdown.classList.add('hidden');
                    
                    // Automatically choose appropriate benchmark based on ticker exchange
                    const exch = getTickerExchange(val);
                    if (exch === 'HNX') {
                        handleBenchmarkChange('HNX-INDEX');
                    } else {
                        handleBenchmarkChange('VNINDEX');
                    }
                }
            }
        });
    }

    const storedTickers = getStoredTickers();
    const benchmarkDatalist = document.getElementById('rrg-benchmark-datalist');
    if (benchmarkDatalist) {
        benchmarkDatalist.innerHTML = '';
        storedTickers.filter(t => {
            const cleanT = t.toUpperCase().trim();
            return cleanT.endsWith('INDEX') || ['VNINDEX', 'HNX', 'HN-INDEX', 'HNX-INDEX', 'VN30INDEX', 'VN30', 'HNX30', 'UPCOM'].includes(cleanT);
        }).forEach(t => {
            const option = document.createElement('option');
            option.value = t;
            benchmarkDatalist.appendChild(option);
        });
    }

    if (pillDaily && pillWeekly && resampleSelect) {
        pillDaily.classList.add('active');
        pillWeekly.classList.remove('active');
        resampleSelect.value = 'daily';
    }

    if (benchmarkSelect) {
        const savedBenchmark = localStorage.getItem('rrgBenchmark') || 'VNINDEX';
        benchmarkSelect.value = savedBenchmark;
        
        const btnVn = document.getElementById('rrg-btn-vnindex');
        const btnHnx = document.getElementById('rrg-btn-hnxindex');
        
        function setBenchmarkActiveBtn(val) {
            if (btnVn && btnHnx) {
                if (val.toUpperCase().includes('HNX') || val.toUpperCase().includes('HN-')) {
                    btnHnx.classList.add('active');
                    btnVn.classList.remove('active');
                } else {
                    btnVn.classList.add('active');
                    btnHnx.classList.remove('active');
                }
            }
        }

        setBenchmarkActiveBtn(savedBenchmark);

        function handleBenchmarkChange(val) {
            benchmarkSelect.value = val;
            localStorage.setItem('rrgBenchmark', val);
            setBenchmarkActiveBtn(val);
            renderRRGChart();
            const resampleVal = document.getElementById('rrg-resample-select')?.value || 'daily';
            if (typeof updateRRGAlerts === 'function') {
                updateRRGAlerts(val, resampleVal);
            }
            calculateAndRenderTop10Rankings();
            populateBacktestDatalist();
            renderRRGTags();
        }

        if (btnVn) {
            btnVn.addEventListener('click', () => handleBenchmarkChange('VNINDEX'));
        }
        if (btnHnx) {
            btnHnx.addEventListener('click', () => handleBenchmarkChange('HNX-INDEX'));
        }

        benchmarkSelect.addEventListener('change', (e) => {
            handleBenchmarkChange(e.target.value.toUpperCase().trim());
        });
    }

    const btnAddOpen = document.getElementById('rrg-btn-add-open');
    if (btnAddOpen) {
        btnAddOpen.addEventListener('click', () => {
            const vols = {};
            (globalTradeData || []).forEach(row => {
                const type = String(row["Tên lệnh"] || "").trim().toUpperCase();
                if (type === "NỆP TIỀN" || type === "RÚT TIỀN" || type === "CỔ TỨC" || type === "THUẾ/PHÍ" || type === "NẠP TIỀN" || type === "RÚT TIỀN") return;
                const tk = String(row["Mã"] || "").toUpperCase().trim();
                if (!tk) return;
                if (!vols[tk]) vols[tk] = 0;
                const vol = parseFloat(String(row["Khối lượng"] || "0").replace(/,/g, '')) || 0;
                if (type === "MUA") vols[tk] += vol;
                else if (type === "BÁN" || type === "BAN") vols[tk] -= vol;
            });
            const benchmark = benchmarkSelect ? getBenchmarkKey(benchmarkSelect.value) : '';
            for (const [tk, vol] of Object.entries(vols)) {
                if (vol > 0.01 && tk !== benchmark && !rrgSelectedTickers.includes(tk)) {
                    rrgSelectedTickers.push(tk);
                }
            }
            localStorage.setItem('rrgSelectedTickers', JSON.stringify(rrgSelectedTickers));
            renderRRGTags();
            renderRRGChart();
        });
    }

    const btnAddVn30 = document.getElementById('rrg-btn-add-vn30');
    if (btnAddVn30) {
        btnAddVn30.addEventListener('click', () => {
            VN30_LIST.forEach(tk => {
                if (!rrgSelectedTickers.includes(tk)) {
                    rrgSelectedTickers.push(tk);
                }
            });
            localStorage.setItem('rrgSelectedTickers', JSON.stringify(rrgSelectedTickers));
            renderRRGTags();
            renderRRGChart();
        });
    }

    const btnClearAll = document.getElementById('rrg-btn-clear-all');
    if (btnClearAll) {
        btnClearAll.addEventListener('click', () => {
            rrgSelectedTickers = [];
            localStorage.setItem('rrgSelectedTickers', JSON.stringify(rrgSelectedTickers));
            renderRRGTags();
            renderRRGChart();
        });
    }

    const btnScan = document.getElementById('rrg-btn-scan');
    if (btnScan) {
        btnScan.addEventListener('click', runRRGTransitionScan);
    }

    populateBacktestDatalist();

    const btnRunBacktest = document.getElementById('rrg-btn-run-backtest');
    if (btnRunBacktest) {
        btnRunBacktest.addEventListener('click', runRRGBacktest);
    }

    renderRRGTags();
    calculateAndRenderTop10Rankings();
    if (typeof renderRRGChart === 'function') {
        renderRRGChart();
    }
}

function calculateAndRenderTop10Rankings() {
    const tbodyHose = document.getElementById('rrg-hose-tbody');
    const tbodyHnx = document.getElementById('rrg-hnx-tbody');
    
    if (!tbodyHose || !tbodyHnx) return;

    tbodyHose.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 12px; color: var(--text-secondary);">Đang tính toán...</td></tr>';
    tbodyHnx.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 12px; color: var(--text-secondary);">Đang tính toán...</td></tr>';

    setTimeout(() => {
        // HOSE Calculations
        const benchHoseKey = getBenchmarkKey('VNINDEX');
        const benchDataHose = historicalPricesCache[benchHoseKey] || [];
        const tickersHose = Object.keys(historicalPricesCache).filter(t => 
            t !== benchHoseKey && 
            t !== 'VN30INDEX' && 
            t !== 'VNINDEX' &&
            getTickerExchange(t) === 'HOSE'
        );

        const hoseForecast = [];
        const hoseAlerts = [];

        if (benchDataHose.length >= 50) {
            const limitBenchDataHose = benchDataHose.slice(-150);
            tickersHose.forEach(tk => {
                const tkData = historicalPricesCache[tk] || [];
                if (tkData.length < 50) return;
                const limitTkData = tkData.slice(-150);
                const points = computeRRGPoints(limitTkData, limitBenchDataHose, 'daily', limitTkData.length);
                if (!points || points.length < 30) return;

                const dRate = calcForecastDirectionRate(points, limitTkData, limitBenchDataHose);
                hoseForecast.push({ ticker: tk, rate: dRate });

                const winRes = calcEntrySignalWinRate(points);
                if (winRes.tradesCount >= 3) {
                    hoseAlerts.push({ ticker: tk, rate: winRes.winRate, tradesCount: winRes.tradesCount });
                }
            });
        }

        // HNX Calculations
        const benchHnxKey = getBenchmarkKey('HNX-INDEX');
        const benchDataHnx = historicalPricesCache[benchHnxKey] || [];
        const tickersHnx = Object.keys(historicalPricesCache).filter(t => 
            t !== benchHnxKey && 
            t !== 'HNX-INDEX' && 
            t !== 'HN-INDEX' &&
            getTickerExchange(t) === 'HNX'
        );

        const hnxForecast = [];
        const hnxAlerts = [];

        if (benchDataHnx.length >= 50) {
            const limitBenchDataHnx = benchDataHnx.slice(-150);
            tickersHnx.forEach(tk => {
                const tkData = historicalPricesCache[tk] || [];
                if (tkData.length < 50) return;
                const limitTkData = tkData.slice(-150);
                const points = computeRRGPoints(limitTkData, limitBenchDataHnx, 'daily', limitTkData.length);
                if (!points || points.length < 30) return;

                const dRate = calcForecastDirectionRate(points, limitTkData, limitBenchDataHnx);
                hnxForecast.push({ ticker: tk, rate: dRate });

                const winRes = calcEntrySignalWinRate(points);
                if (winRes.tradesCount >= 3) {
                    hnxAlerts.push({ ticker: tk, rate: winRes.winRate, tradesCount: winRes.tradesCount });
                }
            });
        }

        // Sort rankings
        hoseForecast.sort((a, b) => b.rate - a.rate);
        hoseAlerts.sort((a, b) => b.rate - a.rate);
        hnxForecast.sort((a, b) => b.rate - a.rate);
        hnxAlerts.sort((a, b) => b.rate - a.rate);

        // Render HOSE
        tbodyHose.innerHTML = '';
        const hoseLen = Math.max(hoseForecast.length, hoseAlerts.length);
        if (hoseLen === 0) {
            tbodyHose.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 12px; color: var(--text-secondary);">Không có dữ liệu</td></tr>';
        } else {
            const maxRows = Math.min(10, hoseLen);
            for (let i = 0; i < maxRows; i++) {
                const fc = hoseForecast[i];
                const al = hoseAlerts[i];
                const tr = document.createElement('tr');
                tr.style.borderBottom = '1px solid rgba(255,255,255,0.03)';
                
                const fcTicker = fc ? `<span style="font-weight:600; color:var(--text-secondary); margin-right:4px;">${i+1}.</span><span style="font-weight:600; color:var(--accent-color);">${fc.ticker}</span>` : '---';
                const fcRate = fc ? `<span style="font-weight:600; color:#10b981;">${(fc.rate * 100).toFixed(1)}%</span>` : '---';
                
                const alTicker = al ? `<span style="font-weight:600; color:var(--text-secondary); margin-right:4px;">${i+1}.</span><span style="font-weight:600; color:var(--accent-color);">${al.ticker}</span>` : '---';
                const alRate = al ? `<span style="font-weight:600; color:#10b981;">${(al.rate * 100).toFixed(1)}%</span> <span style="font-size:0.55rem; color:var(--text-secondary);">(${al.tradesCount}L)</span>` : '---';
                
                tr.innerHTML = `
                    <td style="padding: 4px;">${fcTicker}</td>
                    <td style="padding: 4px; text-align: right;">${fcRate}</td>
                    <td style="padding: 4px; padding-left: 14px;">${alTicker}</td>
                    <td style="padding: 4px; text-align: right;">${alRate}</td>
                `;
                tbodyHose.appendChild(tr);
            }
        }

        // Render HNX
        tbodyHnx.innerHTML = '';
        const hnxLen = Math.max(hnxForecast.length, hnxAlerts.length);
        if (hnxLen === 0) {
            tbodyHnx.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 12px; color: var(--text-secondary);">Không có dữ liệu</td></tr>';
        } else {
            const maxRows = Math.min(10, hnxLen);
            for (let i = 0; i < maxRows; i++) {
                const fc = hnxForecast[i];
                const al = hnxAlerts[i];
                const tr = document.createElement('tr');
                tr.style.borderBottom = '1px solid rgba(255,255,255,0.03)';
                
                const fcTicker = fc ? `<span style="font-weight:600; color:var(--text-secondary); margin-right:4px;">${i+1}.</span><span style="font-weight:600; color:var(--accent-color);">${fc.ticker}</span>` : '---';
                const fcRate = fc ? `<span style="font-weight:600; color:#10b981;">${(fc.rate * 100).toFixed(1)}%</span>` : '---';
                
                const alTicker = al ? `<span style="font-weight:600; color:var(--text-secondary); margin-right:4px;">${i+1}.</span><span style="font-weight:600; color:var(--accent-color);">${al.ticker}</span>` : '---';
                const alRate = al ? `<span style="font-weight:600; color:#10b981;">${(al.rate * 100).toFixed(1)}%</span> <span style="font-size:0.55rem; color:var(--text-secondary);">(${al.tradesCount}L)</span>` : '---';
                
                tr.innerHTML = `
                    <td style="padding: 4px;">${fcTicker}</td>
                    <td style="padding: 4px; text-align: right;">${fcRate}</td>
                    <td style="padding: 4px; padding-left: 14px;">${alTicker}</td>
                    <td style="padding: 4px; text-align: right;">${alRate}</td>
                `;
                tbodyHnx.appendChild(tr);
            }
        }
    }, 100);
}

function populateBacktestDatalist() {
    const datalist = document.getElementById('rrg-backtest-ticker-datalist');
    if (!datalist) return;
    datalist.innerHTML = '';
    const tickers = Object.keys(historicalPricesCache).sort();
    tickers.forEach(tk => {
        const option = document.createElement('option');
        option.value = tk;
        datalist.appendChild(option);
    });
}

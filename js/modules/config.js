// ===== CONFIG & STATE MODULE =====
const SCORING_WEIGHTS_DEFAULT = {
    vnindex:   { label: 'Xu hướng VN-Index (trên MA20/MA50)', max: 10, icon: 'fa-globe',           color: '#3b82f6' },
    rrg:       { label: 'RRG & Sức mạnh RS (Vùng/Nhóm)',    max: 25, icon: 'fa-circle-nodes',   color: '#a78bfa' },
    volume:    { label: 'Đột phá khối lượng (Vol > 1.5x)',  max: 20, icon: 'fa-bars-progress',  color: '#fb923c' },
    ma_pullback:{ label: 'Vị trí giá so với nền MA (EMA9/21)', max: 20, icon: 'fa-chart-line',     color: '#34d399' },
    rr_atr:    { label: 'Biên độ R:R và ATR (R:R > 2.0)',  max: 25, icon: 'fa-shield-halved',  color: '#06b6d4' },
};

const DISCIPLINE_WEIGHTS_DEFAULT = {
    stop_loss_discipline: { label: 'Thưởng: Kỷ luật cắt lỗ tuyệt đối', val: 20, icon: 'fa-shield-halved', color: '#10b981' },
    capital_allocation:   { label: 'Thưởng: Quản trị Vốn / Giải ngân từng phần', val: 15, icon: 'fa-circle-dollar-to-slot', color: '#10b981' },
    scale_out:            { label: 'Thưởng: Chốt lời chủ động (Scaling out)', val: 10, icon: 'fa-trophy', color: '#34d399' },
    keep_loss_no_sl:      { label: 'Phạt: Gồng lỗ / Xóa Stop-loss', val: -40, icon: 'fa-skull-crossbones', color: '#ef4444' },
    fomo_chasing:         { label: 'Phạt: FOMO / Mua đuổi (> 5% hoặc trần)', val: -20, icon: 'fa-triangle-exclamation', color: '#f59e0b' },
    average_down:         { label: 'Phạt: Nhồi lệnh trung bình giá xuống', val: -30, icon: 'fa-circle-xmark', color: '#ef4444' },
};

let SCORING_WEIGHTS = {};
let DISCIPLINE_WEIGHTS = {};

(function loadScoringWeights() {
    // One-time migration to apply optimized defaults
    const migrationKey = 'scoringWeightsMigrated_v3_2';
    if (!localStorage.getItem(migrationKey)) {
        localStorage.removeItem('scoringWeights');
        localStorage.removeItem('disciplineWeights');
        localStorage.setItem(migrationKey, 'true');
        console.log("Migrated local storage scoring weights to optimized v3.2 defaults.");
    }

    try {
        const saved = localStorage.getItem('scoringWeights');
        if (saved) {
            const parsed = JSON.parse(saved);
            for (const key in SCORING_WEIGHTS_DEFAULT) {
                SCORING_WEIGHTS[key] = Object.assign({}, SCORING_WEIGHTS_DEFAULT[key], parsed[key] || {});
            }
        } else {
            for (const key in SCORING_WEIGHTS_DEFAULT) {
                SCORING_WEIGHTS[key] = Object.assign({}, SCORING_WEIGHTS_DEFAULT[key]);
            }
        }
    } catch(e) {
        for (const key in SCORING_WEIGHTS_DEFAULT) {
            SCORING_WEIGHTS[key] = Object.assign({}, SCORING_WEIGHTS_DEFAULT[key]);
        }
    }

    try {
        const savedDisp = localStorage.getItem('disciplineWeights');
        if (savedDisp) {
            const parsedDisp = JSON.parse(savedDisp);
            for (const key in DISCIPLINE_WEIGHTS_DEFAULT) {
                DISCIPLINE_WEIGHTS[key] = Object.assign({}, DISCIPLINE_WEIGHTS_DEFAULT[key], parsedDisp[key] || {});
            }
        } else {
            for (const key in DISCIPLINE_WEIGHTS_DEFAULT) {
                DISCIPLINE_WEIGHTS[key] = Object.assign({}, DISCIPLINE_WEIGHTS_DEFAULT[key]);
            }
        }
    } catch(e) {
        for (const key in DISCIPLINE_WEIGHTS_DEFAULT) {
            DISCIPLINE_WEIGHTS[key] = Object.assign({}, DISCIPLINE_WEIGHTS_DEFAULT[key]);
        }
    }
})();

function saveScoringWeights() {
    const toSave = {};
    for (const key in SCORING_WEIGHTS) {
        toSave[key] = { max: SCORING_WEIGHTS[key].max };
    }
    localStorage.setItem('scoringWeights', JSON.stringify(toSave));

    const dispToSave = {};
    for (const key in DISCIPLINE_WEIGHTS) {
        dispToSave[key] = { val: DISCIPLINE_WEIGHTS[key].val };
    }
    localStorage.setItem('disciplineWeights', JSON.stringify(dispToSave));
}

// ===== CALCULATIONS & FORMULA CONFIGS =====
const INDICATOR_PARAMS_DEFAULT = {
    rsi_period: 14,
    rsi_overbought: 70,
    rsi_oversold: 30,
    sma_short_period: 9,
    sma_long_period: 50,
    ema_short_period: 20,
    ema_long_period: 200,
    macd_fast: 12,
    macd_slow: 26,
    macd_signal: 9,
    bollinger_period: 20,
    bollinger_stddev: 2.0,
    atr_period: 14
};

const BACKTEST_PARAMS_DEFAULT = {
    initial_capital: 100000000,
    transaction_fee: 0.15,
    stop_loss_pct: 7.0,
    take_profit_pct: 15.0,
    take_profit_atr_mult: 2.0
};

let INDICATOR_PARAMS = {};
let BACKTEST_PARAMS = {};

(function loadCalculationsParams() {
    try {
        const savedInd = localStorage.getItem('indicatorParams');
        if (savedInd) {
            const parsed = JSON.parse(savedInd);
            for (const key in INDICATOR_PARAMS_DEFAULT) {
                INDICATOR_PARAMS[key] = parsed[key] !== undefined ? Number(parsed[key]) : INDICATOR_PARAMS_DEFAULT[key];
            }
        } else {
            Object.assign(INDICATOR_PARAMS, INDICATOR_PARAMS_DEFAULT);
        }
    } catch(e) {
        Object.assign(INDICATOR_PARAMS, INDICATOR_PARAMS_DEFAULT);
    }

    try {
        const savedBt = localStorage.getItem('backtestParams');
        if (savedBt) {
            const parsed = JSON.parse(savedBt);
            for (const key in BACKTEST_PARAMS_DEFAULT) {
                BACKTEST_PARAMS[key] = parsed[key] !== undefined ? Number(parsed[key]) : BACKTEST_PARAMS_DEFAULT[key];
            }
        } else {
            Object.assign(BACKTEST_PARAMS, BACKTEST_PARAMS_DEFAULT);
        }
    } catch(e) {
        Object.assign(BACKTEST_PARAMS, BACKTEST_PARAMS_DEFAULT);
    }
})();

function saveCalculationsParams() {
    localStorage.setItem('indicatorParams', JSON.stringify(INDICATOR_PARAMS));
    localStorage.setItem('backtestParams', JSON.stringify(BACKTEST_PARAMS));
}

// Global UI and state variables
let equityChartInstance = null;
let allocationChartInstance = null;
let globalTradeData = [];
let currentSort = { col: null, asc: true };
let editingIndex = -1;
let currentViewMode = 'details';
let currentBookId = 'default';
let booksList = [{ id: 'default', name: 'Sổ Mặc Định' }];
let editingBookId = null;
let currentPage = 1;
const itemsPerPage = 20;
let currentDateFilter = 'all';
let currentPriceDbGroupFilter = 'all';
let priceDbStoredSort = { col: 'ticker', asc: true };
let stockRatingsSort = { col: 'totalScore', asc: false };
let currentPrices = {};
let excludedTickers = [];
let selectedPriceDbTicker = '';
let priceDbStoredCurrentPage = 1;
const priceDbStoredItemsPerPage = 20; // 10 per column, 20 total per page
let priceDbCurrentPage = 1;
const priceDbItemsPerPage = 15;

// ===== CALCULATIONS CONTROLLER =====

document.addEventListener('DOMContentLoaded', () => {
    // 1. Navigation & Books Setup
    initSidebarAndBooks();

    // 2. Tab Switching Logic
    initTabSwitching();

    // 3. Load Current Configuration Parameters
    loadParamsToForm();

    // 4. Render Scoring Sliders Dynamically
    renderScoringSliders();
    renderDisciplineSliders();

    // 5. Handle Form Submit
    const form = document.getElementById('calculations-form');
    if (form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            saveAllParams();
        });
    }

    // 6. Handle Reset Button
    const resetBtn = document.getElementById('btn-reset-defaults');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (confirm('Bạn có chắc chắn muốn khôi phục toàn bộ tham số về giá trị mặc định?')) {
                resetToDefaults();
            }
        });
    }
});

// ===== 1. SIDEBAR & BOOKS =====
function initSidebarAndBooks() {
    const bookSelect = document.getElementById('book-select');
    if (bookSelect) {
        let savedBooks = localStorage.getItem('stockMasterBooks');
        let booksList = [];
        try {
            booksList = savedBooks ? JSON.parse(savedBooks) : [{ id: 'default', name: 'Sổ Mặc Định' }];
        } catch (e) {
            booksList = [{ id: 'default', name: 'Sổ Mặc Định' }];
        }
        let currentBookId = localStorage.getItem('stockMasterActiveBook') || localStorage.getItem('stockMasterCurrentBook') || 'default';

        bookSelect.innerHTML = '';
        booksList.forEach(book => {
            const opt = document.createElement('option');
            opt.value = book.id;
            opt.textContent = book.name;
            if (book.id === currentBookId) {
                opt.selected = true;
            }
            bookSelect.appendChild(opt);
        });

        bookSelect.addEventListener('change', async (e) => {
            const newBookId = e.target.value;
            localStorage.setItem('stockMasterActiveBook', newBookId);
            localStorage.setItem('stockMasterCurrentBook', newBookId);

            // Đồng bộ cấu hình sổ hoạt động mới sang __metadata__ IndexedDB và lưu xuống file cục bộ ngay lập tức
            if (typeof StockDB !== 'undefined') {
                try {
                    let currentPrices = {};
                    let savedPrices = localStorage.getItem('stockMasterCurrentPrices');
                    if (savedPrices) {
                        try { currentPrices = JSON.parse(savedPrices); } catch(e){}
                    }
                    let excludedTickers = [];
                    let savedExcluded = localStorage.getItem(`stockMasterExcluded_${newBookId}`);
                    if (savedExcluded) {
                        try { excludedTickers = JSON.parse(savedExcluded); } catch(e){}
                    }

                    await StockDB.saveTrades('__metadata__', {
                        booksList: booksList,
                        currentBookId: newBookId,
                        currentPrices: currentPrices,
                        excludedTickers: excludedTickers,
                        updatedAt: new Date().toISOString()
                    });
                    if (typeof StockDB.writeDataToLinkedFile === 'function') {
                        await StockDB.writeDataToLinkedFile();
                    }
                } catch (err) {
                    console.error("Lỗi đồng bộ cấu hình active book từ Calculations:", err);
                }
            }

            window.location.reload();
        });
    }
}

// ===== 2. TAB SWITCHING =====
function initTabSwitching() {
    const tabs = document.querySelectorAll('.calc-tab-btn');
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            // Remove active class
            tabs.forEach(t => t.classList.remove('active'));
            // Hide all tab contents
            document.querySelectorAll('.tab-content').forEach(content => {
                content.classList.add('hidden');
            });

            // Set current active
            tab.classList.add('active');
            const targetId = tab.dataset.tab;
            const targetContent = document.getElementById(targetId);
            if (targetContent) {
                targetContent.classList.remove('hidden');
            }
        });
    });
}

// ===== 3. LOAD / READ PARAMETERS =====
function loadParamsToForm() {
    // Tab 1: Indicators
    document.getElementById('ind-rsi-period').value = INDICATOR_PARAMS.rsi_period;
    document.getElementById('ind-rsi-overbought').value = INDICATOR_PARAMS.rsi_overbought;
    document.getElementById('ind-rsi-oversold').value = INDICATOR_PARAMS.rsi_oversold;
    
    document.getElementById('ind-bollinger-period').value = INDICATOR_PARAMS.bollinger_period;
    document.getElementById('ind-bollinger-stddev').value = INDICATOR_PARAMS.bollinger_stddev;

    document.getElementById('ind-macd-fast').value = INDICATOR_PARAMS.macd_fast;
    document.getElementById('ind-macd-slow').value = INDICATOR_PARAMS.macd_slow;
    document.getElementById('ind-macd-signal').value = INDICATOR_PARAMS.macd_signal;

    document.getElementById('ind-sma-short').value = INDICATOR_PARAMS.sma_short_period;
    document.getElementById('ind-sma-long').value = INDICATOR_PARAMS.sma_long_period;
    document.getElementById('ind-ema-short').value = INDICATOR_PARAMS.ema_short_period;
    document.getElementById('ind-ema-long').value = INDICATOR_PARAMS.ema_long_period;

    document.getElementById('ind-atr-period').value = INDICATOR_PARAMS.atr_period;

    // Tab 3: Backtest
    document.getElementById('bt-initial-capital').value = BACKTEST_PARAMS.initial_capital;
    document.getElementById('bt-transaction-fee').value = BACKTEST_PARAMS.transaction_fee;
    document.getElementById('bt-stop-loss').value = BACKTEST_PARAMS.stop_loss_pct;
    document.getElementById('bt-take-profit').value = BACKTEST_PARAMS.take_profit_pct;
    document.getElementById('bt-take-profit-atr').value = BACKTEST_PARAMS.take_profit_atr_mult;
}

// ===== 4. DYNAMIC SLIDERS (TAB 2) =====
function renderScoringSliders() {
    const container = document.getElementById('scoring-weights-container');
    if (!container) return;
    container.innerHTML = '';
    
    for (const key in SCORING_WEIGHTS) {
        const item = SCORING_WEIGHTS[key];
        const card = document.createElement('div');
        card.style.display = 'flex';
        card.style.flexDirection = 'column';
        card.style.gap = '8px';
        card.style.padding = '14px';
        card.style.background = 'rgba(255, 255, 255, 0.015)';
        card.style.border = '1px solid var(--border-color)';
        card.style.borderRadius = '12px';
        
        card.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 0.85rem; font-weight: 600;">
                    <i class="fa-solid ${item.icon}" style="color: ${item.color || '#818cf8'}; width: 18px; text-align: center; margin-right: 4px;"></i> 
                    ${item.label}
                </span>
                <span class="weight-slider-val" id="scoring-val-${key}" style="color: ${item.color || '#fff'};">${item.max}đ</span>
            </div>
            <div class="weight-slider-group">
                <input type="range" min="0" max="100" value="${item.max}" class="scoring-slider" data-key="${key}" style="accent-color: ${item.color || 'var(--accent-color)'};">
            </div>
        `;
        container.appendChild(card);
    }
    
    // Add slider listeners
    document.querySelectorAll('.scoring-slider').forEach(slider => {
        slider.addEventListener('input', (e) => {
            const key = e.target.dataset.key;
            const val = parseInt(e.target.value);
            SCORING_WEIGHTS[key].max = val;
            document.getElementById(`scoring-val-${key}`).innerText = val + 'đ';
            updateScoringTotal();
        });
    });
    
    updateScoringTotal();
}

function updateScoringTotal() {
    let total = 0;
    for (const key in SCORING_WEIGHTS) {
        total += SCORING_WEIGHTS[key].max;
    }
    const badge = document.getElementById('scoring-total-badge');
    if (badge) {
        badge.innerText = `${total} / 100 điểm`;
        if (total === 100) {
            badge.style.color = '#10b981'; // Green
        } else {
            badge.style.color = '#ef4444'; // Red
        }
    }
}

function renderDisciplineSliders() {
    const container = document.getElementById('discipline-weights-container');
    if (!container) return;
    container.innerHTML = '';
    
    for (const key in DISCIPLINE_WEIGHTS) {
        const item = DISCIPLINE_WEIGHTS[key];
        const isPenalty = item.val < 0;
        
        const card = document.createElement('div');
        card.style.display = 'flex';
        card.style.flexDirection = 'column';
        card.style.gap = '8px';
        card.style.padding = '14px';
        card.style.background = 'rgba(255, 255, 255, 0.015)';
        card.style.border = '1px solid var(--border-color)';
        card.style.borderRadius = '12px';
        
        card.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 0.85rem; font-weight: 600;">
                    <i class="fa-solid ${item.icon}" style="color: ${item.color || '#ef4444'}; width: 18px; text-align: center; margin-right: 4px;"></i> 
                    ${item.label}
                </span>
                <span class="weight-slider-val" id="discipline-val-${key}" style="color: ${item.color || '#fff'};">
                    ${item.val > 0 ? '+' : ''}${item.val}đ
                </span>
            </div>
            <div class="weight-slider-group">
                <input type="range" min="${isPenalty ? -100 : 0}" max="${isPenalty ? 0 : 100}" value="${item.val}" class="discipline-slider" data-key="${key}" style="accent-color: ${item.color || 'var(--accent-color)'};">
            </div>
        `;
        container.appendChild(card);
    }
    
    // Add slider listeners
    document.querySelectorAll('.discipline-slider').forEach(slider => {
        slider.addEventListener('input', (e) => {
            const key = e.target.dataset.key;
            const val = parseInt(e.target.value);
            DISCIPLINE_WEIGHTS[key].val = val;
            document.getElementById(`discipline-val-${key}`).innerText = (val > 0 ? '+' : '') + val + 'đ';
        });
    });
}

// ===== 5. SAVE ALL PARAMETERS =====
function saveAllParams() {
    try {
        // Retrieve values from form
        const indParams = {
            rsi_period: parseInt(document.getElementById('ind-rsi-period').value),
            rsi_overbought: parseInt(document.getElementById('ind-rsi-overbought').value),
            rsi_oversold: parseInt(document.getElementById('ind-rsi-oversold').value),
            sma_short_period: parseInt(document.getElementById('ind-sma-short').value),
            sma_long_period: parseInt(document.getElementById('ind-sma-long').value),
            ema_short_period: parseInt(document.getElementById('ind-ema-short').value),
            ema_long_period: parseInt(document.getElementById('ind-ema-long').value),
            macd_fast: parseInt(document.getElementById('ind-macd-fast').value),
            macd_slow: parseInt(document.getElementById('ind-macd-slow').value),
            macd_signal: parseInt(document.getElementById('ind-macd-signal').value),
            bollinger_period: parseInt(document.getElementById('ind-bollinger-period').value),
            bollinger_stddev: parseFloat(document.getElementById('ind-bollinger-stddev').value),
            atr_period: parseInt(document.getElementById('ind-atr-period').value)
        };

        const btParams = {
            initial_capital: parseFloat(document.getElementById('bt-initial-capital').value),
            transaction_fee: parseFloat(document.getElementById('bt-transaction-fee').value),
            stop_loss_pct: parseFloat(document.getElementById('bt-stop-loss').value),
            take_profit_pct: parseFloat(document.getElementById('bt-take-profit').value),
            take_profit_atr_mult: parseFloat(document.getElementById('bt-take-profit-atr').value)
        };

        // Write weights and indicator settings to local storage
        localStorage.setItem('indicatorParams', JSON.stringify(indParams));
        localStorage.setItem('backtestParams', JSON.stringify(btParams));

        // Save Scoring and Discipline weights
        saveScoringWeights();

        // Show success alert
        alert('Đã lưu toàn bộ thiết lập tham số và hệ thống trọng số tính toán thành công!');
        window.location.reload();
    } catch (e) {
        alert('Lỗi khi lưu cấu hình: ' + e.message);
    }
}

// ===== 6. RESET TO DEFAULTS =====
function resetToDefaults() {
    try {
        // Defaults for indicators
        const indDefaults = {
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

        const btDefaults = {
            initial_capital: 100000000,
            transaction_fee: 0.15,
            stop_loss_pct: 7.0,
            take_profit_pct: 15.0,
            take_profit_atr_mult: 2.0
        };

        // Reset dynamic weights in SCORING_WEIGHTS and DISCIPLINE_WEIGHTS to hardcoded default mappings
        const defaultScoring = {
            vnindex: 10,
            rrg: 25,
            volume: 20,
            ma_pullback: 20,
            rr_atr: 25
        };

        const defaultDiscipline = {
            stop_loss_discipline: 20,
            capital_allocation: 15,
            scale_out: 10,
            keep_loss_no_sl: -40,
            fomo_chasing: -20,
            average_down: -30
        };

        for (const key in defaultScoring) {
            if (SCORING_WEIGHTS[key]) {
                SCORING_WEIGHTS[key].max = defaultScoring[key];
            }
        }

        for (const key in defaultDiscipline) {
            if (DISCIPLINE_WEIGHTS[key]) {
                DISCIPLINE_WEIGHTS[key].val = defaultDiscipline[key];
            }
        }

        // Apply back to storage
        localStorage.setItem('indicatorParams', JSON.stringify(indDefaults));
        localStorage.setItem('backtestParams', JSON.stringify(btDefaults));
        saveScoringWeights();

        alert('Đã khôi phục toàn bộ tham số về giá trị mặc định của hệ thống!');
        window.location.reload();
    } catch (e) {
        alert('Lỗi khi khôi phục mặc định: ' + e.message);
    }
}

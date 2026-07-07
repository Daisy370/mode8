/**
 * SmartPrep — Q&A page (dual-panel: knowledge base + web)
 */
var QA_HISTORY_STORAGE_KEY = 'smartprep.qaHistory';
var QA_HISTORY_LIMIT = 50;
var qaHistory = loadQaHistory();

function loadQaHistory() {
    try {
        if (typeof localStorage === 'undefined') return [];
        var raw = localStorage.getItem(QA_HISTORY_STORAGE_KEY);
        if (!raw) return [];
        var parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.slice(-QA_HISTORY_LIMIT);
    } catch (e) {
        return [];
    }
}

function saveQaHistory() {
    try {
        if (typeof localStorage === 'undefined') return;
        qaHistory = qaHistory.slice(-QA_HISTORY_LIMIT);
        localStorage.setItem(QA_HISTORY_STORAGE_KEY, JSON.stringify(qaHistory));
    } catch (e) {}
}

function removeStoredQaHistory() {
    try {
        if (typeof localStorage === 'undefined') return;
        localStorage.removeItem(QA_HISTORY_STORAGE_KEY);
    } catch (e) {}
}

function renderQAPage(container) {
    container.innerHTML = '<div class="page">'
        + '<div class="page-header">'
        + '<div><div class="page-eyebrow">Grounded Q&A</div><h2 class="page-title">智能问答</h2><p class="page-description">优先展示知识库检索结果和来源证据；没有命中时明确告知，避免输出无关答案。</p></div>'
        + '<div class="status-badge status-neutral">历史保存在当前浏览器</div>'
        + '</div>'
        + '<div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_16rem] gap-6">'
        + '<div class="min-w-0">'
        + '<div class="surface-card p-4 mb-6">'
        + '<div class="flex gap-3 qa-input-row"><input id="qa-input" type="text" placeholder="输入你的问题，例如：事务隔离级别包括哪些？" class="flex-1 border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent" onkeydown="if(event.key===\'Enter\')askQuestion()"><button onclick="askQuestion()" id="qa-btn" class="primary-btn shrink-0">提问</button></div>'
        + '</div>'
        + '<div id="qa-result" class="space-y-6">'
        + (qaHistory.length === 0 ? renderQaEmptyState() : buildQaResultCard(qaHistory[qaHistory.length - 1]))
        + '</div>'
        + '</div>'
        + '<aside class="surface-card p-4 h-fit lg:sticky lg:top-8"><div class="flex items-center justify-between mb-3"><div><h3 class="section-title">问答记录</h3><p class="section-note mt-1">点击可回看详情</p></div>' + (qaHistory.length > 0 ? '<button onclick="clearQaHistory()" class="danger-btn min-h-0 px-2 py-1 text-xs">清空</button>' : '') + '</div><div id="qa-history-list" class="space-y-1 max-h-[60vh] overflow-y-auto">' + renderQaHistoryList() + '</div></aside>'
        + '</div>'
        + '</div>';
}

function renderQaHistoryList() {
    if (qaHistory.length === 0) return '<p class="text-xs text-gray-400">暂无记录</p>';
    return qaHistory.map(function(item, i) {
        var preview = item.question.length > 32 ? item.question.substring(0, 32) + '...' : item.question;
        var hasSource = item.rag_answer && item.rag_answer.sources && item.rag_answer.sources.length > 0;
        return '<div class="qa-history-item group" onclick="showQaItem(' + i + ')">'
            + '<div class="min-w-0 flex-1"><div class="truncate font-medium text-gray-700" title="' + escHtml(item.question) + '">' + escHtml(preview) + '</div>'
            + '<div class="mt-1 text-[11px] text-gray-400">' + (hasSource ? '含知识库来源' : '无来源命中') + '</div></div>'
            + '<button onclick="event.stopPropagation();deleteQaItem(' + i + ')" class="danger-btn delete-action shrink-0" title="删除">删除</button>'
            + '</div>';
    }).join('');
}

function renderQaHistoryResults() {
    return qaHistory.map(function(item) {
        return buildQaResultCard(item);
    }).join('');
}

function renderQaEmptyState() {
    return '<div class="surface-card empty-state">'
        + '<div class="text-gray-400 mb-4"><svg class="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"/></svg></div>'
        + '<h3>开始提问</h3>'
        + '<p>系统会先检索本地知识库，并展示可追溯的来源文档。</p>'
        + '</div>';
}

function showQaItem(index) {
    var item = qaHistory[index];
    if (!item) return;
    var overlay = document.createElement('div');
    overlay.className = 'modal-backdrop';
    overlay.onclick = function(e) { if (e.target === overlay) overlay.remove(); };
    overlay.innerHTML = '';
    var c = document.createElement('div');
    c.className = 'modal-panel qa-detail-modal';
    c.style.maxWidth = '64rem';
    c.onclick = function(e) { e.stopPropagation(); };
    var inner = document.createElement('div');
    inner.className = 'modal-scroll';
    inner.innerHTML = '<div class="flex items-start justify-between gap-4 mb-4"><div><div class="page-eyebrow">History Detail</div><h3 class="text-lg font-semibold text-gray-900">' + escHtml(item.question) + '</h3></div>'
        + '<button class="ghost-btn min-h-0 px-3 py-1.5 text-sm">关闭</button></div>'
        + buildDualPanel(item)
        ;
    inner.querySelector('button').onclick = function() { overlay.remove(); };
    c.appendChild(inner);
    overlay.appendChild(c);
    document.body.appendChild(overlay);
}

function buildDualPanel(item) {
    var html = '<div class="qa-panel-grid">';
    // Knowledge base panel
    html += '<div class="qa-answer-panel border-green-200"><div class="qa-panel-header bg-green-50 text-green-800 border-green-200"><span>知识库检索</span><span class="status-badge ' + (item.rag_answer ? 'status-success' : 'status-neutral') + '">' + (item.rag_answer ? '已命中' : '未命中') + '</span></div><div class="p-4">';
    if (item.rag_answer) {
        html += '<div class="qa-answer-text text-gray-700 markdown-body mb-4">' + renderMd(item.rag_answer.answer) + '</div>';
        if (item.rag_answer.sources && item.rag_answer.sources.length > 0) {
            html += '<div class="border-t border-gray-100 pt-3"><h4 class="text-xs font-semibold text-gray-500 mb-2">来源证据</h4><div class="space-y-2">'
                + item.rag_answer.sources.map(function(s, i) {
                    return '<details class="qa-source" ' + (i === 0 ? 'open' : '') + '><summary><span class="truncate">' + escHtml(s.doc_title) + '</span><span class="status-badge status-neutral">Source ' + (i + 1) + '</span></summary><div class="text-xs text-gray-600 markdown-body mt-2">' + renderMd(s.text_preview) + '</div></details>';
                }).join('')
                + '</div></div>';
        }
    } else {
        html += '<p class="text-sm text-gray-400">知识库中暂无可回答该问题的相关内容。</p>';
    }
    html += '</div></div>';

    // Web answer panel
    html += '<div class="qa-answer-panel border-blue-200"><div class="qa-panel-header bg-blue-50 text-blue-800 border-blue-200"><span>模型回答</span><span class="status-badge ' + (item.web_answer ? 'status-info' : 'status-neutral') + '">' + (item.web_answer ? '已生成' : '无结果') + '</span></div><div class="p-4">';
    if (item.web_answer) {
        html += '<div class="qa-answer-text text-gray-700 markdown-body">' + renderMd(item.web_answer.answer) + '</div>';
    } else {
        html += '<p class="text-sm text-gray-400">无法获取回答</p>';
    }
    html += '</div></div></div>';
    return html;
}

function scrollToQa(index) { showQaItem(index); }

function refreshQaSidebar() {
    var list = document.getElementById('qa-history-list');
    if (!list) return;
    list.innerHTML = renderQaHistoryList();
    var sidebar = list.parentElement;
    var header = sidebar.querySelector('.flex.items-center');
    if (header) {
        var existingBtn = header.querySelector('button');
        if (qaHistory.length > 0 && !existingBtn) {
            var newBtn = document.createElement('button');
            newBtn.className = 'danger-btn min-h-0 px-2 py-1 text-xs';
            newBtn.textContent = '清空';
            newBtn.onclick = clearQaHistory;
            header.appendChild(newBtn);
        } else if (qaHistory.length === 0 && existingBtn) {
            existingBtn.remove();
        }
    }
}

function deleteQaItem(index) {
    qaHistory.splice(index, 1);
    saveQaHistory();
    var main = document.getElementById('main-content');
    renderQAPage(main);
}

async function clearQaHistory() {
    var confirmed = await showConfirmDialog({
        title: '清空问答记录',
        message: '确定清空所有问答记录？',
        detail: '清空后，当前浏览器中保存的问答历史会被移除。',
        confirmText: '清空记录',
    });
    if (!confirmed) return;
    qaHistory = [];
    removeStoredQaHistory();
    var main = document.getElementById('main-content');
    renderQAPage(main);
}

async function askQuestion() {
    var input = document.getElementById('qa-input');
    var btn = document.getElementById('qa-btn');
    var question = input.value.trim();
    if (!question) return;

    input.disabled = true;
    btn.disabled = true;
    btn.textContent = '思考中...';

    var result = document.getElementById('qa-result');
    var loadingId = 'loading-' + Date.now();
    result.innerHTML = '';
    result.insertAdjacentHTML('beforeend', '<div id="' + loadingId + '" class="surface-card p-6"><div class="flex items-center gap-3 mb-3"><span class="status-badge status-info">检索中</span><span class="text-sm font-semibold text-gray-900">' + escHtml(question) + '</span></div><div class="flex items-center gap-2 text-sm text-gray-500"><svg class="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg>正在检索本地知识库并生成回答...</div></div>');

    try {
        var data = await api.post('/api/v1/qa/ask', { question: question });
        qaHistory.push(data);
        saveQaHistory();
        document.getElementById(loadingId)?.remove();
        renderDualResult(data, result);
        refreshQaSidebar();
    } catch (e) {
        document.getElementById(loadingId)?.remove();
        result.insertAdjacentHTML('beforeend', '<div class="surface-card p-6 text-sm text-red-700 bg-red-50 border-red-200"><div class="font-semibold mb-1">问答失败</div><div>' + escHtml(e.message) + '</div></div>');
    }

    input.disabled = false;
    btn.disabled = false;
    btn.textContent = '提问';
    input.value = '';
    input.focus();
}

function renderDualResult(data, container) {
    container.insertAdjacentHTML('beforeend', buildQaResultCard(data));
    container.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

function buildQaResultCard(data) {
    return '<div class="surface-card p-6"><div class="flex items-start justify-between gap-3 mb-4"><div><div class="page-eyebrow">Current Question</div><h3 class="text-lg font-semibold text-gray-900">' + escHtml(data.question) + '</h3></div><span class="status-badge status-neutral">RAG Result</span></div>'
        + buildDualPanel(data)
        + '</div>';
}

window.registerPage('qa', renderQAPage);

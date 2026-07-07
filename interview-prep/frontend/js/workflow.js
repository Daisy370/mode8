/**
 * SmartPrep — Workflow page
 */
let wfCurrentRunId = null;

function renderWorkflowPage(container) {
    container.innerHTML = `
        <div class="page">
            <div class="page-header">
                <div>
                    <div class="page-eyebrow">DAG Interview Workflow</div>
                    <h2 class="page-title">面试工作流</h2>
                    <p class="page-description">粘贴目标岗位 JD，系统按真实 DAG 节点解析技能、检索知识库、分析覆盖度并生成准备材料。</p>
                </div>
                <div class="status-badge status-neutral">后端快照驱动进度</div>
            </div>

            <!-- JD Input -->
            <div class="surface-card p-5 mb-6">
                <div class="flex items-start justify-between gap-4 mb-3">
                    <div>
                        <h3 class="section-title">岗位 JD 输入</h3>
                        <p class="section-note mt-1">JD 越具体，技能提取和复习计划越贴近岗位要求。</p>
                    </div>
                    <span class="status-badge status-info">LLM + RAG</span>
                </div>
                <textarea id="wf-jd-input" class="w-full border border-gray-300 rounded-lg px-4 py-3 text-sm h-36 resize-none focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
                    placeholder="粘贴目标岗位的 JD（职位描述）...&#10;&#10;例如：&#10;岗位职责：负责后端服务开发，参与系统架构设计...&#10;岗位要求：&#10;1. 精通 Java，熟悉 Spring Boot 框架&#10;2. 熟悉 MySQL 数据库及性能优化&#10;3. 了解 Redis、消息队列等中间件..."></textarea>
                <div class="flex items-center justify-between mt-3">
                    <span class="text-xs text-gray-400">JD 越详细，分析结果越精准</span>
                    <button onclick="runWorkflow()" id="wf-btn" class="primary-btn">
                        开始分析
                    </button>
                </div>
            </div>

            <!-- Steps visualization -->
            <div id="wf-progress" class="surface-card p-5 mb-6 hidden">
                <div class="flex items-center justify-between gap-3 mb-4">
                    <div>
                        <h3 class="section-title">工作流进度</h3>
                        <p class="section-note mt-1">每个节点状态来自后端运行记录，不是前端模拟打钩。</p>
                    </div>
                </div>
                <div class="space-y-2" id="wf-steps-container"></div>
            </div>

            <!-- Results area -->
            <div id="wf-result" class="space-y-6">
                ${renderWorkflowIdleState()}
            </div>

            <!-- Past runs -->
            <div id="wf-history" class="mt-8"></div>
        </div>
    `;

    loadWfHistory();
}

function renderWorkflowIdleState() {
    return '<div class="surface-card p-4 flex items-center justify-between gap-4 flex-wrap">'
        + '<div><div class="section-title">等待分析</div>'
        + '<p class="section-note mt-1">粘贴 JD 后将生成技能解析、知识库覆盖度、复习计划和模拟问答。</p></div>'
        + '<span class="status-badge status-neutral">Idle</span>'
        + '</div>';
}

var WF_STEPS = [
    { id: 'parse_jd', name: '解析JD', desc: '提取技能要求' },
    { id: 'rag_search_skills', name: 'RAG检索匹配', desc: '知识库逐一匹配' },
    { id: 'analyze_coverage', name: '覆盖度分析', desc: '判断掌握程度' },
    { id: 'generate_study_plan', name: '生成复习计划', desc: '7天优先复习' },
    { id: 'generate_mock_questions', name: '生成模拟面试题', desc: '预测题+参考答案' },
];

var STATUS_LABELS = { done: '已完成', failed: '失败', running: '运行中', pending: '等待中' };
var STATUS_CLASSES = { done: 'bg-green-100 text-green-700', failed: 'bg-red-100 text-red-700', running: 'bg-blue-100 text-blue-700', pending: 'bg-gray-100 text-gray-600' };

async function runWorkflow() {
    var input = document.getElementById('wf-jd-input');
    var btn = document.getElementById('wf-btn');
    var jdText = input.value.trim();

    if (!jdText) { alert('请先粘贴 JD 内容'); return; }
    if (jdText.length < 50) { alert('JD 太短，请提供更完整的职位描述'); return; }

    btn.disabled = true;
    btn.textContent = '运行中...';

    var progressEl = document.getElementById('wf-progress');
    progressEl.classList.remove('hidden');

    document.getElementById('wf-result').innerHTML = '';
    renderWorkflowProgressSnapshot({ status: 'pending', nodes: [] });

    try {
        var data = await api.post('/api/v1/workflow/interview-prep', { jd_text: jdText });
        renderWorkflowProgressSnapshot(data);
        if (data.status === 'failed') {
            renderWorkflowProgressSnapshot(data);
            document.getElementById('wf-result').innerHTML = '<div class="surface-card p-6 text-sm text-red-700 bg-red-50 border-red-200"><div class="font-semibold mb-1">工作流执行失败</div><div>' + escHtml(data.error || '未知错误') + '</div></div>';
            return;
        }
        var finalData = data.run_id ? await pollWorkflowRun(data.run_id) : data;
        if (finalData.status === 'failed') {
            renderWorkflowProgressSnapshot(finalData);
            document.getElementById('wf-result').innerHTML = '<div class="surface-card p-6 text-sm text-red-700 bg-red-50 border-red-200"><div class="font-semibold mb-1">工作流执行失败</div><div>' + escHtml(finalData.error || '未知错误') + '</div></div>';
            return;
        }
        renderWorkflowProgressSnapshot(finalData);
        renderResults(finalData);
    } catch (e) {
        renderWorkflowProgressSnapshot({ status: 'failed', nodes: [] });
        document.getElementById('wf-result').innerHTML = '<div class="surface-card p-6 text-sm text-red-700 bg-red-50 border-red-200"><div class="font-semibold mb-1">工作流执行失败</div><div>' + escHtml(e.message) + '</div></div>';
    } finally {
        btn.disabled = false;
        btn.textContent = '开始分析';
        loadWfHistory();
    }
}

function sleep(ms) {
    return new Promise(function(resolve) {
        setTimeout(resolve, ms);
    });
}

async function pollWorkflowRun(runId) {
    for (var i = 0; i < 300; i += 1) {
        var runData = await api.get('/api/v1/workflow/runs/' + runId);
        renderWorkflowProgressSnapshot(runData);
        if (runData.status === 'done' || runData.status === 'failed') {
            return runData;
        }
        await sleep(800);
    }
    throw new Error('Workflow timed out');
}

function renderWorkflowProgressSnapshot(snapshot) {
    var container = document.getElementById('wf-steps-container');
    if (!container) return;

    var nodes = (snapshot && snapshot.nodes) || [];
    var nodeById = {};
    nodes.forEach(function(node) {
        nodeById[node.node_id] = node;
    });

    container.innerHTML = WF_STEPS.map(function(step) {
        var node = nodeById[step.id] || {};
        var status = node.status || fallbackWorkflowStepStatus(step.id, snapshot && snapshot.status, nodes);
        return renderWorkflowStep(step, status);
    }).join('');
}

function fallbackWorkflowStepStatus(stepId, runStatus, nodes) {
    if (nodes && nodes.length > 0) return 'pending';
    if (runStatus === 'done') return 'done';
    if (runStatus === 'failed') return 'failed';
    if (runStatus === 'running' && WF_STEPS.length && stepId === WF_STEPS[0].id) return 'running';
    return 'pending';
}

function renderWorkflowStep(step, status) {
    var iconClass = 'w-6 h-6 rounded-full border-2 border-gray-200 flex items-center justify-center text-xs shrink-0';
    var iconText = 'O';
    var textClass = 'text-gray-400';

    if (status === 'done') {
        iconClass = 'w-6 h-6 rounded-full bg-green-500 text-white flex items-center justify-center text-xs shrink-0';
        iconText = '\u2713';
        textClass = 'text-green-600';
    } else if (status === 'running') {
        iconClass = 'w-6 h-6 rounded-full border-2 border-gray-900 text-gray-900 flex items-center justify-center text-xs shrink-0 animate-pulse';
        iconText = '\u2022';
        textClass = 'text-gray-700';
    } else if (status === 'failed') {
        iconClass = 'w-6 h-6 rounded-full bg-red-500 text-white flex items-center justify-center text-xs shrink-0';
        iconText = '\u00d7';
        textClass = 'text-red-600';
    }

    return '<div class="wf-step flex items-center gap-3 text-sm ' + textClass + '" data-step="' + step.id + '">'
        + '<span class="step-icon ' + iconClass + '">' + iconText + '</span>'
        + '<span class="font-medium">' + step.name + '</span>'
        + '<span class="text-xs opacity-75">' + step.desc + '</span>'
        + '<span class="step-status ml-auto text-xs px-2 py-0.5 rounded-full ' + (STATUS_CLASSES[status] || STATUS_CLASSES.pending) + '">' + (STATUS_LABELS[status] || status) + '</span>'
        + '</div>';
}

function updateStepsFromNodeRuns(nodes) {
    renderWorkflowProgressSnapshot({ nodes: nodes || [] });
}

function renderResults(data) {
    var result = data.result || data;
    var container = document.getElementById('wf-result');
    var html = '';

    if (result.skills && result.skills.length > 0) {
        html += '<div class="surface-card p-6"><div class="flex items-center justify-between gap-3 mb-4"><div><h3 class="section-title">提取的技能要求</h3><p class="section-note mt-1">由 JD 解析节点输出，用于后续知识库匹配。</p></div><span class="status-badge status-info">' + result.skills.length + ' 项</span></div><div class="flex flex-wrap gap-2">'
            + result.skills.map(function(s) {
                return '<span class="status-badge ' + (s.importance === 'required' ? 'status-danger' : 'status-info') + '">' + (s.importance === 'required' ? '必需' : '加分') + ' · ' + escHtml(s.skill) + (s.category ? ' · ' + escHtml(s.category) : '') + '</span>';
            }).join('')
            + '</div></div>';
    }

    if (result.coverage) {
        var cov = result.coverage;
        html += '<div class="surface-card p-6"><div class="flex items-center justify-between gap-3 mb-4"><div><h3 class="section-title">知识库覆盖度</h3><p class="section-note mt-1">基于本地知识库检索结果判断已覆盖、薄弱和缺失项。</p></div><span class="status-badge status-neutral">RAG Evidence</span></div>'
            + '<div class="grid grid-cols-3 gap-4 mb-4">'
            + '<div class="bg-green-50 rounded-lg p-3 text-center"><div class="text-2xl font-bold text-green-700">' + (cov.covered || []).length + '</div><div class="text-xs text-green-600">已覆盖</div></div>'
            + '<div class="bg-yellow-50 rounded-lg p-3 text-center"><div class="text-2xl font-bold text-yellow-700">' + (cov.weak || []).length + '</div><div class="text-xs text-yellow-600">薄弱</div></div>'
            + '<div class="bg-red-50 rounded-lg p-3 text-center"><div class="text-2xl font-bold text-red-700">' + (cov.missing || []).length + '</div><div class="text-xs text-red-600">缺失</div></div>'
            + '</div>'
            + renderCoverageList('已覆盖', cov.covered, 'text-green-700')
            + renderCoverageList('薄弱', cov.weak, 'text-yellow-700')
            + renderCoverageList('缺失', cov.missing, 'text-red-700')
            + '</div>';
    }

    if (result.study_plan && result.study_plan.length > 0) {
        html += '<div class="surface-card p-6"><div class="flex items-center justify-between gap-3 mb-4"><div><h3 class="section-title">7天复习计划</h3><p class="section-note mt-1">按岗位优先级组织复习节奏。</p></div><span class="status-badge status-success">Study Plan</span></div><div class="space-y-3">'
            + result.study_plan.map(function(day) {
                return '<div class="workflow-result-item"><div class="font-semibold text-sm text-gray-900 mb-2">第' + day.day + '天 - ' + escHtml(day.focus || '') + '</div><ul class="space-y-1">' + (day.tasks || []).map(function(t) { return '<li class="text-sm text-gray-600 flex items-start gap-2"><span class="text-gray-300">•</span>' + escHtml(t) + '</li>'; }).join('') + '</ul></div>';
            }).join('')
            + '</div></div>';
    }

    if (result.mock_questions && result.mock_questions.length > 0) {
        html += '<div class="surface-card p-6"><div class="flex items-center justify-between gap-3 mb-4"><div><h3 class="section-title">模拟面试题</h3><p class="section-note mt-1">围绕 JD 技能要求和知识库证据生成。</p></div><span class="status-badge status-info">' + result.mock_questions.length + ' 题</span></div><div class="space-y-4">'
            + result.mock_questions.map(function(q, i) {
                var diffClass = q.difficulty === 'hard' ? 'status-danger' : q.difficulty === 'medium' ? 'status-warning' : 'status-success';
                return '<div class="workflow-result-item"><div class="flex items-center gap-2 mb-2 flex-wrap"><span class="text-xs font-bold text-gray-400">Q' + (i + 1) + '</span><span class="status-badge ' + diffClass + '">' + escHtml(q.difficulty || 'medium') + '</span><span class="status-badge status-neutral">' + escHtml(q.type || '') + '</span></div><div class="font-semibold text-sm text-gray-900 mb-2">' + escHtml(q.question || '') + '</div><div class="text-sm text-gray-600 bg-gray-50 rounded-lg p-3"><span class="text-xs font-semibold text-gray-400 uppercase">参考答案</span><div class="mt-1 markdown-body">' + renderMd(q.reference_answer || '') + '</div></div>' + (q.knowledge_source ? '<div class="text-xs text-gray-400 mt-2">' + escHtml(q.knowledge_source) + '</div>' : '') + '</div>';
            }).join('')
            + '</div></div>';
    }

    container.innerHTML = html || '<div class="surface-card empty-state"><h3>工作流执行完成</h3><p>本次运行没有返回可展示的结果数据。</p></div>';
    // Add a "back" button at the top of results when viewing history
    var btnHtml = '<div class="mb-4"><button onclick="clearWfResults()" class="secondary-btn min-h-0 px-3 py-1.5 text-sm">返回历史列表</button></div>';
    container.innerHTML = btnHtml + container.innerHTML;
    container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function clearWfResults() {
    document.getElementById('wf-result').innerHTML = renderWorkflowIdleState();
}

function renderCoverageList(title, items, colorClass) {
    if (!items || items.length === 0) return '';
    return '<div class="mb-2"><div class="text-xs font-semibold ' + colorClass + ' mb-1">' + title + ' (' + items.length + ')</div><div class="flex flex-wrap gap-1">'
        + items.map(function(item) { return '<span class="status-badge status-neutral">' + escHtml(item.skill || item) + '</span>'; }).join('')
        + '</div></div>';
}

async function loadWfHistory() {
    var container = document.getElementById('wf-history');
    if (!container) return;

    try {
        var data = await api.get('/api/v1/workflow/runs');
        if (!data.runs || data.runs.length === 0) {
            container.innerHTML = '<div class="flex items-center justify-between mb-3"><div><h3 class="section-title">运行历史</h3><p class="section-note mt-1">历史记录来自后端 SQLite 持久化。</p></div></div>'
                + '<div class="surface-card empty-state py-6"><h3>暂无历史记录</h3><p>完成一次 JD 分析后会出现在这里。</p></div>';
            return;
        }

        container.innerHTML = '<div class="flex items-center justify-between mb-3"><div><h3 class="section-title">运行历史</h3><p class="section-note mt-1">点击记录可恢复完整分析结果。</p></div><span class="status-badge status-neutral">' + data.runs.length + ' 次运行</span></div><div class="space-y-2">'
            + data.runs.map(function(r) {
                var stLabel = STATUS_LABELS[r.status] || r.status;
                var stClass = statusBadgeClass(r.status);
                var label = r.label || r.workflow_type || '未知';
                var subText = r.status === 'failed' && r.error ? escHtml(r.error.substring(0, 60)) : formatDate(r.created_at);
                return '<div class="surface-card px-4 py-3 flex items-center justify-between gap-4 group hover:bg-gray-50 transition-colors">'
                    + '<div class="flex items-center gap-3 cursor-pointer flex-1 min-w-0" onclick="viewWfRun(\'' + r.id + '\')">'
                    + '<div class="min-w-0"><div class="text-sm font-medium text-gray-800 truncate">' + escHtml(label) + '</div>'
                    + '<div class="text-xs text-gray-400 truncate">' + subText + '</div></div>'
                    + '</div>'
                    + '<div class="flex items-center gap-3 shrink-0">'
                    + '<span class="status-badge ' + stClass + '">' + stLabel + '</span>'
                    + '<span class="text-xs text-gray-400 hidden sm:inline">' + formatDate(r.created_at) + '</span>'
                    + '<button onclick="deleteWfRun(event, \'' + r.id + '\')" class="danger-btn delete-action" title="删除">删除</button>'
                    + '</div>'
                    + '</div>';
            }).join('')
            + '</div>';
    } catch (e) {}
}

function statusBadgeClass(status) {
    if (status === 'done') return 'status-success';
    if (status === 'failed') return 'status-danger';
    if (status === 'running') return 'status-info';
    return 'status-neutral';
}

function parseWorkflowInput(inputData) {
    try {
        if (!inputData) return {};
        return typeof inputData === 'string' ? JSON.parse(inputData) : inputData;
    } catch (e) {
        return {};
    }
}

function renderFailedRun(data) {
    var input = parseWorkflowInput(data.input_data);
    var jdText = input.jd_text || '';
    var preview = jdText.length > 500 ? jdText.substring(0, 500) + '...' : jdText;
    var container = document.getElementById('wf-result');
    container.innerHTML = '<div class="mb-4"><button onclick="clearWfResults()" class="secondary-btn min-h-0 px-3 py-1.5 text-sm">返回历史列表</button></div>'
        + '<div class="surface-card p-6 text-sm text-red-700 bg-red-50 border-red-200 mb-4"><div class="font-semibold mb-2">工作流执行失败</div><div>' + escHtml(data.error || '未知错误') + '</div></div>'
        + '<div class="surface-card p-6"><h3 class="section-title mb-3">原始 JD</h3><div class="text-sm text-gray-600 whitespace-pre-wrap">' + escHtml(preview || '无输入内容') + '</div></div>';
    container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function deleteWfRun(event, runId) {
    event.stopPropagation();
    var confirmed = await showConfirmDialog({
        title: '删除工作流记录',
        message: '确定删除这条运行记录？',
        detail: '删除后，将无法从历史列表回看这次 JD 分析结果。',
        confirmText: '删除记录',
    });
    if (!confirmed) return;
    try {
        await fetch('/api/v1/workflow/runs/' + runId, { method: 'DELETE' });
        loadWfHistory();
    } catch (e) {
        alert('删除失败：' + e.message);
    }
}

async function viewWfRun(runId) {
    try {
        var data = await api.get('/api/v1/workflow/runs/' + runId);
        if (data.result) {
            renderResults(data);
        } else if (data.status === 'failed') {
            renderFailedRun(data);
        } else {
            alert('该运行记录没有结果数据');
        }
    } catch (e) {
        alert('加载详情失败：' + e.message);
    }
}

// Register with router
window.registerPage("workflow", renderWorkflowPage);

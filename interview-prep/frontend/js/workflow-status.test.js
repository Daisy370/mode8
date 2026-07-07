const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WORKFLOW_JS = fs.readFileSync(path.join(__dirname, 'workflow.js'), 'utf8');

function makeClassList() {
    return {
        values: [],
        add: function(value) {
            this.values.push(value);
        },
        remove: function(value) {
            this.values = this.values.filter(function(item) { return item !== value; });
        },
    };
}

function makeWorkflowModule(apiPost, apiGet) {
    const steps = [];
    const elements = {
        'wf-jd-input': {
            value: '岗位要求：熟悉 Java、Spring Boot、MySQL，负责后端服务开发和接口设计。需要理解缓存、消息队列、系统设计和线上问题排查。',
        },
        'wf-btn': { disabled: false, textContent: '开始分析' },
        'wf-progress': { classList: makeClassList() },
        'wf-result': { innerHTML: '', scrollIntoView: function() {} },
        'wf-history': { innerHTML: '' },
    };

    elements['wf-steps-container'] = {
        _innerHTML: '',
        set innerHTML(value) {
            this._innerHTML = value;
            steps.length = 0;
            const stepBlocks = [];
            const blockRegex = /<div class="wf-step[\s\S]*?<\/div>/g;
            let blockMatch = blockRegex.exec(value);
            while (blockMatch) {
                stepBlocks.push(blockMatch[0]);
                blockMatch = blockRegex.exec(value);
            }
            const ids = [];
            const regex = /data-step="([^"]+)"/g;
            let match = regex.exec(value);
            while (match) {
                ids.push(match[1]);
                match = regex.exec(value);
            }
            const stepIds = ids.length ? ids : ['parse_jd', 'rag_search_skills', 'analyze_coverage', 'generate_study_plan', 'generate_mock_questions'];
            for (let i = 0; i < stepIds.length; i += 1) {
                const block = blockBlocksSafe(stepBlocks, i);
                const iconClass = matchAttr(block, /<span class="step-icon ([^"]*)"/);
                const iconText = matchAttr(block, /<span class="step-icon [^"]*">([^<]*)<\/span>/);
                const statusClass = matchAttr(block, /<span class="step-status ([^"]*)"/);
                const statusText = matchAttr(block, /<span class="step-status [^"]*">([^<]*)<\/span>/);
                const icon = { className: iconClass, textContent: statusText ? iconText : '' };
                const status = { className: statusClass, textContent: statusText };
                steps.push({
                    stepId: stepIds[i],
                    icon,
                    status,
                    classList: makeClassList(),
                    getAttribute: function(name) {
                        return name === 'data-step' ? this.stepId : null;
                    },
                    querySelector: function(selector) {
                        if (selector === '.step-icon') return icon;
                        if (selector === '.step-status') return status;
                        return null;
                    },
                });
            }
        },
        get innerHTML() {
            return this._innerHTML;
        },
    };

    const context = {
        console,
        alert: function() {},
        escHtml: function(value) { return String(value); },
        renderMd: function(value) { return String(value || ''); },
        formatDate: function(value) { return String(value || ''); },
        window: { registerPage: function() {} },
        document: {
            getElementById: function(id) {
                return elements[id] || null;
            },
            querySelectorAll: function(selector) {
                return selector === '.wf-step' ? steps : [];
            },
        },
        setTimeout: function(fn) {
            fn();
            return 1;
        },
        clearTimeout: function() {},
        api: {
            post: apiPost,
            get: apiGet || async function() {
                return { runs: [] };
            },
        },
    };

    vm.createContext(context);
    vm.runInContext(WORKFLOW_JS, context);
    return { context, steps, elements };
}

function blockBlocksSafe(blocks, index) {
    return blocks[index] || '';
}

function matchAttr(text, regex) {
    const match = regex.exec(text || '');
    return match ? match[1] : '';
}

async function testFailedWorkflowDoesNotMarkAllStepsDone() {
    const loaded = makeWorkflowModule(async function() {
        throw new Error('backend failed');
    });

    await loaded.context.runWorkflow();

    const iconTexts = loaded.steps.map(function(step) {
        return step.icon.textContent;
    });
    assert.ok(!iconTexts.every(function(text) { return text === '✓'; }));
    assert.ok(iconTexts.some(function(text) { return text === '×'; }));
    assert.ok(loaded.elements['wf-result'].innerHTML.includes('backend failed'));
}

async function testFailedStatusResponseDoesNotMarkAllStepsDone() {
    const loaded = makeWorkflowModule(async function() {
        return { status: 'failed', error: 'node failed', result: null };
    });

    await loaded.context.runWorkflow();

    const iconTexts = loaded.steps.map(function(step) {
        return step.icon.textContent;
    });
    assert.ok(!iconTexts.every(function(text) { return text === '✓'; }));
    assert.ok(iconTexts.some(function(text) { return text === '×'; }));
    assert.ok(loaded.elements['wf-result'].innerHTML.includes('node failed'));
}

async function testHistoryShowsEmptyStateWhenNoRunsExist() {
    const loaded = makeWorkflowModule(async function() {
        return { status: 'done', result: {} };
    });

    await loaded.context.loadWfHistory();

    assert.ok(loaded.elements['wf-history'].innerHTML.includes('暂无历史记录'));
}

async function testHistoryListRendersRuns() {
    const loaded = makeWorkflowModule(
        async function() {
            return { status: 'done', result: {} };
        },
        async function(url) {
            if (url === '/api/v1/workflow/runs') {
                return {
                    runs: [
                        {
                            id: 'run1',
                            status: 'done',
                            label: 'Java 后端岗位',
                            created_at: '2026-07-07T10:00:00',
                        },
                    ],
                };
            }
            return {};
        }
    );

    await loaded.context.loadWfHistory();

    assert.ok(loaded.elements['wf-history'].innerHTML.includes('Java 后端岗位'));
    assert.ok(loaded.elements['wf-history'].innerHTML.includes('已完成'));
}

async function testFailedHistoryRunShowsErrorAndInputSummary() {
    const loaded = makeWorkflowModule(
        async function() {
            return { status: 'done', result: {} };
        },
        async function(url) {
            if (url === '/api/v1/workflow/runs/run1') {
                return {
                    id: 'run1',
                    status: 'failed',
                    input_data: JSON.stringify({ jd_text: '岗位要求：负责订单系统开发，熟悉 Java 和 Redis。' }),
                    error: 'LLM failed',
                    result: null,
                };
            }
            return { runs: [] };
        }
    );

    await loaded.context.viewWfRun('run1');

    assert.ok(loaded.elements['wf-result'].innerHTML.includes('LLM failed'));
    assert.ok(loaded.elements['wf-result'].innerHTML.includes('订单系统'));
}

function testNodeRunsRenderIndividualStepStates() {
    const loaded = makeWorkflowModule(async function() {
        return { status: 'done', result: {} };
    });
    loaded.elements['wf-steps-container'].innerHTML = loaded.context.WF_STEPS.map(function(s) {
        return '<div class="wf-step" data-step="' + s.id + '"><span class="step-icon"></span><span class="step-status"></span></div>';
    }).join('');

    loaded.context.updateStepsFromNodeRuns([
        { node_id: 'parse_jd', status: 'done' },
        { node_id: 'rag_search_skills', status: 'running' },
        { node_id: 'analyze_coverage', status: 'pending' },
        { node_id: 'generate_study_plan', status: 'pending' },
        { node_id: 'generate_mock_questions', status: 'failed' },
    ]);

    const iconClasses = loaded.steps.map(function(step) {
        return step.icon.className;
    });
    assert.ok(iconClasses[0].includes('bg-green-500'));
    assert.ok(iconClasses[1].includes('animate-pulse'));
    assert.ok(iconClasses[2].includes('border-gray-200'));
    assert.ok(iconClasses[3].includes('border-gray-200'));
    assert.ok(iconClasses[4].includes('bg-red-500'));
    assert.strictEqual(loaded.steps[0].status.textContent, loaded.context.STATUS_LABELS.done);
    assert.strictEqual(loaded.steps[1].status.textContent, loaded.context.STATUS_LABELS.running);
    assert.strictEqual(loaded.steps[2].status.textContent, loaded.context.STATUS_LABELS.pending);
    assert.strictEqual(loaded.steps[4].status.textContent, loaded.context.STATUS_LABELS.failed);
}

function testProgressSnapshotRerendersAllStepStatesFromRunData() {
    const loaded = makeWorkflowModule(async function() {
        return { status: 'done', result: {} };
    });

    loaded.context.renderWorkflowProgressSnapshot({
        status: 'running',
        nodes: [
            { node_id: 'parse_jd', status: 'done' },
            { node_id: 'rag_search_skills', status: 'running' },
            { node_id: 'analyze_coverage', status: 'pending' },
            { node_id: 'generate_study_plan', status: 'pending' },
            { node_id: 'generate_mock_questions', status: 'pending' },
        ],
    });

    assert.ok(loaded.elements['wf-steps-container'].innerHTML.includes(loaded.context.STATUS_LABELS.done));
    assert.ok(loaded.elements['wf-steps-container'].innerHTML.includes(loaded.context.STATUS_LABELS.running));
    assert.strictEqual(loaded.steps[0].status.textContent, loaded.context.STATUS_LABELS.done);
    assert.strictEqual(loaded.steps[1].status.textContent, loaded.context.STATUS_LABELS.running);
}

async function testRunWorkflowPollsNodeStatusesUntilDone() {
    const calls = [];
    const loaded = makeWorkflowModule(
        async function() {
            return { status: 'running', run_id: 'run1', result: null };
        },
        async function(url) {
            calls.push(url);
            if (url === '/api/v1/workflow/runs/run1') {
                return {
                    status: 'done',
                    result: { skills: [] },
                    nodes: [
                        { node_id: 'parse_jd', status: 'done' },
                        { node_id: 'rag_search_skills', status: 'done' },
                        { node_id: 'analyze_coverage', status: 'done' },
                        { node_id: 'generate_study_plan', status: 'done' },
                        { node_id: 'generate_mock_questions', status: 'done' },
                    ],
                };
            }
            return { runs: [] };
        }
    );

    await loaded.context.runWorkflow();

    assert.ok(calls.includes('/api/v1/workflow/runs/run1'));
    assert.strictEqual(calls.filter(function(url) { return url === '/api/v1/workflow/runs/run1/nodes'; }).length, 0);
    loaded.steps.forEach(function(step) {
        assert.strictEqual(step.status.textContent, loaded.context.STATUS_LABELS.done);
    });
}

async function testDoneWorkflowDoesNotLeaveStepsPending() {
    const loaded = makeWorkflowModule(
        async function() {
            return { status: 'running', run_id: 'run1', result: null };
        },
        async function(url) {
            if (url === '/api/v1/workflow/runs/run1') {
                return { status: 'done', result: { skills: [] } };
            }
            return { runs: [] };
        }
    );

    await loaded.context.runWorkflow();

    loaded.steps.forEach(function(step) {
        assert.ok(step.icon.className.includes('bg-green-500'));
        assert.strictEqual(step.status.textContent, loaded.context.STATUS_LABELS.done);
    });
}

async function testRunWorkflowRendersRunningNodesFromStartResponse() {
    const loaded = makeWorkflowModule(
        async function() {
            return {
                status: 'failed',
                run_id: 'run1',
                error: 'stopped after first response',
                nodes: [
                    { node_id: 'parse_jd', status: 'running' },
                    { node_id: 'rag_search_skills', status: 'pending' },
                    { node_id: 'analyze_coverage', status: 'pending' },
                    { node_id: 'generate_study_plan', status: 'pending' },
                    { node_id: 'generate_mock_questions', status: 'pending' },
                ],
                result: null,
            };
        }
    );

    await loaded.context.runWorkflow();

    assert.ok(loaded.steps[0].icon.className.includes('animate-pulse'));
    assert.ok(loaded.steps[1].icon.className.includes('border-gray-200'));
}

Promise.all([
    testFailedWorkflowDoesNotMarkAllStepsDone(),
    testFailedStatusResponseDoesNotMarkAllStepsDone(),
    testHistoryShowsEmptyStateWhenNoRunsExist(),
    testHistoryListRendersRuns(),
    testFailedHistoryRunShowsErrorAndInputSummary(),
    testRunWorkflowPollsNodeStatusesUntilDone(),
    testDoneWorkflowDoesNotLeaveStepsPending(),
    testRunWorkflowRendersRunningNodesFromStartResponse(),
]).then(function() {
    testNodeRunsRenderIndividualStepStates();
    testProgressSnapshotRerendersAllStepStatesFromRunData();
    console.log('workflow status tests passed');
});

/**
 * SmartPrep — Knowledge Base page
 */
let knowledgeDocs = [];

async function renderKnowledgePage(container) {
    container.innerHTML = `
        <div class="page">
            <div class="page-header">
                <div>
                    <div class="page-eyebrow">Local RAG Corpus</div>
                    <h2 class="page-title">知识库</h2>
                    <p class="page-description">管理面试笔记、题解和技术文档，作为智能问答与工作流分析的本地依据。</p>
                </div>
                <div class="page-actions">
                    <button onclick="showManualDialog()" class="secondary-btn">
                        手动录入
                    </button>
                    <button onclick="showUploadDialog()" class="primary-btn">
                        导入文档
                    </button>
                </div>
            </div>
            <div id="knowledge-summary"></div>
            <div id="doc-list" class="space-y-3"></div>
        </div>
    `;

    await loadDocuments();
}

async function loadDocuments() {
    try {
        const data = await api.get('/api/v1/knowledge');
        knowledgeDocs = data.documents || [];
    } catch (e) {
        knowledgeDocs = [];
    }
    renderKnowledgeSummary();
    renderDocList();
}

function renderKnowledgeSummary() {
    const summaryEl = document.getElementById('knowledge-summary');
    if (!summaryEl) return;

    const totalDocs = knowledgeDocs.length;
    const totalChunks = knowledgeDocs.reduce(function(sum, doc) {
        return sum + (Number(doc.chunk_count) || 0);
    }, 0);
    const latestDoc = knowledgeDocs.slice().sort(function(a, b) {
        return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    })[0];

    summaryEl.innerHTML = `
        <div class="metric-grid">
            <div class="metric-card">
                <div class="metric-label">文档数量</div>
                <div class="metric-value">${totalDocs}</div>
                <div class="metric-help">已纳入本地检索</div>
            </div>
            <div class="metric-card">
                <div class="metric-label">知识分块</div>
                <div class="metric-value">${totalChunks}</div>
                <div class="metric-help">用于向量召回和溯源</div>
            </div>
            <div class="metric-card">
                <div class="metric-label">支持格式</div>
                <div class="metric-value text-base leading-7">MD / TXT / PDF / DOCX</div>
                <div class="metric-help">支持上传与手动录入</div>
            </div>
            <div class="metric-card">
                <div class="metric-label">最近导入</div>
                <div class="metric-value text-base leading-7">${latestDoc ? formatDate(latestDoc.created_at) : '-'}</div>
                <div class="metric-help">${latestDoc ? escHtml(latestDoc.title || '') : '暂无文档'}</div>
            </div>
        </div>
    `;
}

function renderDocList() {
    const listEl = document.getElementById('doc-list');
    if (!listEl) return;

    if (knowledgeDocs.length === 0) {
        listEl.innerHTML = `
            <div class="surface-card empty-state">
                <div class="text-gray-400 mb-4">
                    <svg class="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 7v10c0 2 1 3 3 3h10c2 0 3-1 3-3V7M4 7c0-2 1-3 3-3h10c2 0 3 1 3 3M4 7h16"/></svg>
                </div>
                <h3>知识库为空</h3>
                <p class="mb-4">上传 Markdown、PDF、TXT 或 DOCX 文档开始构建本地知识库。</p>
                <div class="flex gap-2 justify-center flex-wrap">
                    <button onclick="showManualDialog()" class="secondary-btn">手动录入</button>
                    <button onclick="showUploadDialog()" class="primary-btn">导入文档</button>
                </div>
            </div>
        `;
        return;
    }

    listEl.innerHTML = '<div class="surface-card overflow-hidden">'
        + '<div class="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-3">'
        + '<div><h3 class="section-title">文档列表</h3><p class="section-note mt-1">点击文档可查看分块内容，便于解释 RAG 的检索依据。</p></div>'
        + '<span class="status-badge status-neutral">' + knowledgeDocs.length + ' 个文档</span>'
        + '</div>'
        + '<div class="divide-y divide-gray-100">'
        + knowledgeDocs.map(renderDocCard).join('')
        + '</div></div>';
}

function renderDocCard(doc) {
    const fileType = (doc.file_type || 'manual').toUpperCase();
    return `
        <div class="px-5 py-4 flex items-center justify-between gap-4 hover:bg-gray-50 transition-colors">
            <div class="flex items-center gap-4 flex-1 min-w-0 cursor-pointer" onclick="viewChunks('${doc.id}')" title="点击查看文档内容">
                <div class="w-11 h-11 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center shrink-0 text-xs font-bold text-gray-600">
                    ${fileIcon(doc.file_type)}
                </div>
                <div class="min-w-0">
                    <h4 class="font-semibold text-gray-900 truncate">${escHtml(doc.title)}</h4>
                    <div class="flex items-center gap-2 mt-1 text-xs text-gray-500 flex-wrap">
                        <span class="status-badge status-neutral">${fileType}</span>
                        <span>${doc.chunk_count || 0} chunks</span>
                        <span>${formatDate(doc.created_at)}</span>
                    </div>
                </div>
            </div>
            <div class="flex items-center gap-2 shrink-0 ml-4">
                <button onclick="viewChunks('${doc.id}')" class="ghost-btn min-h-0 py-1 px-2 text-xs">查看分块</button>
                <button onclick="deleteDoc('${doc.id}')" class="danger-btn delete-action">删除</button>
            </div>
        </div>
    `;
}

function fileIcon(ftype) {
    const icons = { md: 'MD', txt: 'TXT', pdf: 'PDF', docx: 'DOC', manual: 'MAN' };
    return icons[ftype] || 'TXT';
}

function escHtml(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
function formatDate(d) { return d ? new Date(d).toLocaleDateString('zh-CN') : '-'; }

// --- Upload dialog ---
function showUploadDialog() {
    const overlay = document.createElement('div');
    overlay.className = 'modal-backdrop';
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
    overlay.innerHTML = `
        <div class="modal-panel max-w-md" onclick="event.stopPropagation()">
            <div class="modal-scroll">
            <h3 class="text-lg font-semibold mb-1">导入文档</h3>
            <p class="text-sm text-gray-500 mb-4">导入后会自动解析、分块并写入本地知识库。</p>
            <div class="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center mb-4 bg-gray-50" id="drop-zone">
                <p class="text-gray-600 mb-2 font-medium">拖拽文件到此处或点击选择</p>
                <p class="text-xs text-gray-400">支持 MD / TXT / PDF / DOCX</p>
                <input type="file" id="file-input" accept=".md,.txt,.pdf,.docx" class="hidden">
                <button onclick="document.getElementById('file-input').click()" class="secondary-btn mt-3">选择文件</button>
            </div>
            <p id="upload-status" class="text-sm text-gray-500 mb-4"></p>
            <div class="flex gap-2 justify-end">
                <button onclick="this.closest('.modal-backdrop').remove()" class="ghost-btn">取消</button>
            </div>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);

    const input = overlay.querySelector('#file-input');
    input.onchange = () => { if (input.files[0]) uploadFile(input.files[0], overlay); };

    const dropZone = overlay.querySelector('#drop-zone');
    dropZone.ondragover = (e) => { e.preventDefault(); dropZone.classList.add('border-gray-900', 'bg-gray-50'); };
    dropZone.ondragleave = () => { dropZone.classList.remove('border-gray-900', 'bg-gray-50'); };
    dropZone.ondrop = (e) => { e.preventDefault(); dropZone.classList.remove('border-gray-900', 'bg-gray-50'); if (e.dataTransfer.files[0]) uploadFile(e.dataTransfer.files[0], overlay); };
}

async function uploadFile(file, overlay) {
    const status = overlay.querySelector('#upload-status');
    status.textContent = '正在上传 "' + file.name + '"...';
    try {
        const formData = new FormData();
        formData.append('file', file);
        await api.upload('/api/v1/knowledge/upload', formData);
        status.textContent = '上传成功！';
        setTimeout(() => { overlay.remove(); loadDocuments(); }, 800);
    } catch (e) {
        status.textContent = '上传失败：' + e.message;
    }
}

// --- Manual entry dialog ---
function showManualDialog() {
    const overlay = document.createElement('div');
    overlay.className = 'modal-backdrop';
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
    overlay.innerHTML = `
        <div class="modal-panel max-w-lg" onclick="event.stopPropagation()">
            <div class="modal-scroll">
            <h3 class="text-lg font-semibold mb-1">手动录入笔记</h3>
            <p class="text-sm text-gray-500 mb-4">适合录入八股文、项目复盘、题解和面试经验。</p>
            <input id="manual-title" class="w-full border border-gray-300 rounded-lg px-3 py-2 mb-3 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent" placeholder="标题（例如：HashMap 源码分析）">
            <textarea id="manual-content" class="w-full border border-gray-300 rounded-lg px-3 py-2 mb-3 text-sm h-56 resize-none focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent" placeholder="输入内容...支持 Markdown 格式"></textarea>
            <p id="manual-status" class="text-sm text-gray-500 mb-4"></p>
            <div class="flex gap-2 justify-end">
                <button onclick="this.closest('.modal-backdrop').remove()" class="ghost-btn">取消</button>
                <button id="manual-save" class="primary-btn">保存</button>
            </div>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);

    overlay.querySelector('#manual-save').onclick = async () => {
        const title = overlay.querySelector('#manual-title').value.trim();
        const content = overlay.querySelector('#manual-content').value.trim();
        const status = overlay.querySelector('#manual-status');
        if (!title) { status.textContent = '请输入标题'; return; }
        if (!content) { status.textContent = '请输入内容'; return; }
        status.textContent = '正在保存...';
        try {
            await api.post('/api/v1/knowledge/manual', { title, content });
            status.textContent = '保存成功！';
            setTimeout(() => { overlay.remove(); loadDocuments(); }, 800);
        } catch (e) {
            status.textContent = '保存失败：' + e.message;
        }
    };
}

// --- View chunks ---
async function viewChunks(docId) {
    try {
        const doc = await api.get('/api/v1/knowledge/' + docId);
        const overlay = document.createElement('div');
        overlay.className = 'modal-backdrop';
        overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
        overlay.innerHTML = '';

        const wrapper = document.createElement('div');
        wrapper.className = 'modal-panel';
        wrapper.style.maxWidth = '64rem';
        wrapper.onclick = (e) => e.stopPropagation();

        const inner = document.createElement('div');
        inner.className = 'modal-scroll';

        inner.innerHTML = '<div class="flex items-start justify-between gap-4 mb-5">'
            + '<div><h3 class="text-lg font-semibold text-gray-900">' + escHtml(doc.title) + '</h3>'
            + '<p class="text-sm text-gray-500 mt-1">共 ' + doc.chunk_count + ' 个 chunk，可用于解释知识库检索来源。</p></div>'
            + '<button class="ghost-btn min-h-0 px-3 py-1.5 text-sm">关闭</button>'
            + '</div>'
            + '<div class="space-y-4">'
            + (doc.chunks || []).map(function(c) {
                return '<div class="chunk-card bg-white">'
                    + '<div class="flex items-center justify-between gap-3 mb-2">'
                    + '<div class="text-xs font-semibold text-gray-500">Chunk #' + c.chunk_index + '</div>'
                    + '<span class="status-badge status-neutral">Evidence</span>'
                    + '</div>'
                    + '<div class="markdown-body chunk-body text-sm text-gray-700">' + renderMd(c.text) + '</div>'
                    + '</div>';
            }).join('')
            + '</div>';

        inner.querySelector('button').onclick = function() { overlay.remove(); };

        wrapper.appendChild(inner);
        overlay.appendChild(wrapper);
        document.body.appendChild(overlay);
    } catch (e) {
        alert('获取文档详情失败：' + e.message);
    }
}

// --- Delete document ---
async function deleteDoc(docId) {
    var confirmed = await showConfirmDialog({
        title: '删除知识库文档',
        message: '确定删除该文档及其所有分块数据？',
        detail: '删除后，相关内容将不再参与知识库检索和问答溯源。',
        confirmText: '删除文档',
    });
    if (!confirmed) return;
    try {
        await api.get('/api/v1/knowledge/' + docId);
        var res = await fetch('/api/v1/knowledge/' + docId, { method: 'DELETE' });
        if (!res.ok) throw new Error('Delete failed');
        await loadDocuments();
    } catch (e) {
        alert('删除失败：' + e.message);
    }
}

// Register with router
window.registerPage("knowledge", renderKnowledgePage);

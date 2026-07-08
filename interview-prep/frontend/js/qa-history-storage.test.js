const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const QA_JS = fs.readFileSync(path.join(__dirname, 'qa.js'), 'utf8');
const INDEX_HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const STORAGE_KEY = 'smartprep.qaHistory';

function loadQaModule(initialStorage) {
    const storage = Object.assign({}, initialStorage);
    const context = {
        console,
        escHtml: function(value) {
            return String(value);
        },
        renderMd: function(value) {
            return String(value || '');
        },
        window: { registerPage: function() {} },
        localStorage: {
            getItem: function(key) {
                return Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null;
            },
            setItem: function(key, value) {
                storage[key] = value;
            },
            removeItem: function(key) {
                delete storage[key];
            },
        },
    };

    vm.createContext(context);
    vm.runInContext(QA_JS, context);
    return { context, storage };
}

function testLoadsHistoryFromLocalStorage() {
    const savedHistory = [{ question: 'Is HashMap thread safe?', web_answer: { answer: 'No' } }];
    const loaded = loadQaModule({ [STORAGE_KEY]: JSON.stringify(savedHistory) });

    assert.strictEqual(loaded.context.qaHistory.length, 1);
    assert.strictEqual(loaded.context.qaHistory[0].question, 'Is HashMap thread safe?');
}

function testSavesHistoryToLocalStorage() {
    const loaded = loadQaModule({});

    loaded.context.qaHistory.push({ question: 'What is Redis?', web_answer: { answer: 'Cache' } });
    loaded.context.saveQaHistory();

    const saved = JSON.parse(loaded.storage[STORAGE_KEY]);
    assert.strictEqual(saved.length, 1);
    assert.strictEqual(saved[0].question, 'What is Redis?');
}

function testRenderPageKeepsMainResultEmptyWhenHistoryExists() {
    const savedHistory = [{ question: 'Is HashMap thread safe?', web_answer: { answer: 'No' } }];
    const loaded = loadQaModule({ [STORAGE_KEY]: JSON.stringify(savedHistory) });
    const container = { innerHTML: '' };

    loaded.context.renderQAPage(container);

    assert.ok(container.innerHTML.includes('Is HashMap thread safe?'));
    assert.ok(container.innerHTML.includes('开始提问'));
    assert.ok(!container.innerHTML.includes('No'));
}

function testIndexUsesVersionedQaScript() {
    assert.match(INDEX_HTML, /\/js\/qa\.js\?v=[^"]+/);
}

async function testAskQuestionClearsPreviousVisibleResult() {
    const loaded = loadQaModule({});
    const input = { value: 'Second question', disabled: false, focus: function() {} };
    const button = { disabled: false, textContent: '提问' };
    const result = {
        innerHTML: 'FIRST ANSWER',
        insertAdjacentHTML: function(position, html) {
            this.innerHTML += html;
        },
        scrollIntoView: function() {},
    };

    loaded.context.document = {
        getElementById: function(id) {
            if (id === 'qa-input') return input;
            if (id === 'qa-btn') return button;
            if (id === 'qa-result') return result;
            return null;
        },
    };
    loaded.context.api = {
        post: async function() {
            return {
                question: 'Second question',
                rag_answer: null,
                web_answer: { answer: 'SECOND ANSWER' },
            };
        },
    };

    await loaded.context.askQuestion();

    assert.ok(!result.innerHTML.includes('FIRST ANSWER'));
    assert.ok(result.innerHTML.includes('SECOND ANSWER'));
}

testLoadsHistoryFromLocalStorage();
testSavesHistoryToLocalStorage();
testRenderPageKeepsMainResultEmptyWhenHistoryExists();
testIndexUsesVersionedQaScript();
testAskQuestionClearsPreviousVisibleResult().then(function() {
    console.log('qa history storage tests passed');
});

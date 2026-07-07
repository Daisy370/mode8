/**
 * SmartPrep — Main app logic (routing, navigation)
 */
(function () {
    'use strict';

    var main = document.getElementById('main-content');
    var navItems = document.querySelectorAll('.nav-item');

    // --- API helper ---
    window.api = {
        get: async function(url) {
            var res = await fetch(url);
            if (!res.ok) throw new Error('GET ' + url + ' failed: ' + res.status);
            return res.json();
        },
        post: async function(url, body) {
            var res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!res.ok) throw new Error('POST ' + url + ' failed: ' + res.status);
            return res.json();
        },
        upload: async function(url, formData) {
            var res = await fetch(url, { method: 'POST', body: formData });
            if (!res.ok) throw new Error('Upload ' + url + ' failed: ' + res.status);
            return res.json();
        },
    };

    // --- Page renderers ---
    var pages = {};

    // Register renderers (called by other scripts after they load)
    window.registerPage = function(name, fn) {
        pages[name] = fn;
    };

    // Markdown renderer
    window.renderMd = function(text) {
        if (typeof marked === 'undefined') return text;
        if (!text) return '';
        return marked.parse(text);
    };

    function escText(value) {
        var div = document.createElement('div');
        div.textContent = value || '';
        return div.innerHTML;
    }

    window.showConfirmDialog = function(options) {
        options = options || {};
        if (!document.body) {
            return Promise.resolve(false);
        }

        return new Promise(function(resolve) {
            var overlay = document.createElement('div');
            overlay.className = 'modal-backdrop confirm-backdrop';
            overlay.innerHTML = ''
                + '<div class="modal-panel confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title" onclick="event.stopPropagation()">'
                + '<div class="modal-scroll confirm-content">'
                + '<div class="confirm-icon" aria-hidden="true">!</div>'
                + '<div class="confirm-copy">'
                + '<h3 id="confirm-title">' + escText(options.title || '确认操作') + '</h3>'
                + '<p>' + escText(options.message || '确定继续操作？') + '</p>'
                + (options.detail ? '<div class="confirm-detail">' + escText(options.detail) + '</div>' : '')
                + '</div>'
                + '<div class="confirm-actions">'
                + '<button type="button" class="secondary-btn" data-confirm-cancel>' + escText(options.cancelText || '取消') + '</button>'
                + '<button type="button" class="danger-btn confirm-danger" data-confirm-ok>' + escText(options.confirmText || '确认删除') + '</button>'
                + '</div>'
                + '</div>'
                + '</div>';

            function close(confirmed) {
                document.removeEventListener('keydown', onKeyDown);
                overlay.remove();
                resolve(confirmed);
            }

            function onKeyDown(event) {
                if (event.key === 'Escape') close(false);
            }

            overlay.onclick = function(event) {
                if (event.target === overlay) close(false);
            };
            overlay.querySelector('[data-confirm-cancel]').onclick = function() { close(false); };
            overlay.querySelector('[data-confirm-ok]').onclick = function() { close(true); };
            document.addEventListener('keydown', onKeyDown);
            document.body.appendChild(overlay);
            overlay.querySelector('[data-confirm-cancel]').focus();
        });
    };

    // --- Hash-based router ---
    function route() {
        var hash = location.hash.slice(1) || 'knowledge';
        var page = (hash.indexOf('?') > -1) ? hash.substring(0, hash.indexOf('?')) : hash;

        // Update nav active state
        navItems.forEach(function(item) {
            var href = item.getAttribute('href').slice(1);
            item.classList.toggle('active', href === page);
        });

        // Render page
        var renderer = pages[page];
        if (renderer) {
            renderer(main);
        }
    }

    window.addEventListener('hashchange', route);
    window.addEventListener('DOMContentLoaded', route);
    // Fallback for when DOMContentLoaded already fired
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
        setTimeout(route, 1);
    }
})();

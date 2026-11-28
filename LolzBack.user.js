// ==UserScript==
// @name         LolzBack — лайки и симпатии
// @namespace    lolzback
// @version      1.8.2
// @description  Классические кнопки и счётчики оценок в темах, ленте и списках разделов Lolzteam.
// @match        https://lolz.team/*
// @match        https://lolz.live/*
// @match        https://zelenka.guru/*
// @match        https://lolz.guru/*
// @run-at       document-idle
// @downloadURL  https://raw.githubusercontent.com/LegalXCode/LolzBack/main/LolzBack.user.js
// @updateURL    https://raw.githubusercontent.com/LegalXCode/LolzBack/main/LolzBack.user.js
// @grant        none
// @noframes
// ==/UserScript==

(() => {
    'use strict';

    const host = '[data-island="reaction-bar"], .reactionBar';
    const inner = '.reactionBar-inner';
    const add = '.reactionBar-add';
    const chips = '.reactionBar-chip[data-reaction-id], .reactionBar-pill[data-reaction-id]';
    const listCount = '.discussionListItem--likeCount, .discussionListItem--like2Count';
    const card = '[id^="thread-"] .threadCounters';
    const raffleField = '.new-raffle-info .marginBlock > div';
    const profileStats = '.counts_module';
    const roots = [host, inner, add, listCount, card, raffleField, profileStats].join(',');
    const state = new WeakMap();
    const like = { icon: 'like', label: 'Лайк' };
    const sympathy = { icon: 'heart', label: 'Симпатия' };
    const generic = { icon: 'like', label: 'Мне нравится' };
    const farewell = 'Вот и всё… Неплохая получилась история. Интересная, весёлая, порой немного грустная, а главное – поучительная…Она научила нас быть смелыми и не бояться вызовов, которые готовит нам жизнь. Помогала нам добиваться поставленных целей несмотря ни на что. И самое важное – она научила нас по-настоящему любить и не сходить с пути, следуя за своей мечтой.';

    const style = document.createElement('style');
    style.textContent = `
        [data-lzb-icon="like"] { --lzb-glyph: "\\e03d"; --lzb-selected: "\\e049"; }
        [data-lzb-icon="heart"] { --lzb-glyph: "\\e03c"; --lzb-selected: "\\e048"; }
        [data-lzb-icon]::before {
            content: var(--lzb-glyph) !important;
            font: normal 18px/22px "lztIcons" !important;
            color: var(--mutedTextColor, currentColor);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 22px;
            height: 22px;
        }
        [data-lzb-action] { display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
        [data-lzb-action] > .icon, [data-lzb-action] > .reactionBar-addIcon,
        [data-lzb-action] > svg { display: none !important; }
        [data-lzb-icon]:hover::before { color: #00ba78; }
        .reactionBar-add.reacted [data-lzb-action]::before, .reactionBar-add.reacted[data-lzb-action]::before,
        .reactionBar-chip--active[data-lzb-chip]::before, .reactionBar-pill--active[data-lzb-chip]::before {
            content: var(--lzb-selected) !important; color: #00ba78;
        }
        [data-lzb-chip] { background: transparent !important; border-radius: 0 !important; }
        [data-lzb-chip] .reactionBar-image { display: none !important; }
        .reactionUsers > .reactionUsers-header { display: none !important; }
        .reactionBar-inner:has(> button[data-lzb-chip]) > .reactionBar-add { display: none !important; }
        button[data-lzb-chip] { column-gap: 7px !important; }
        [data-lzb-chip] .reactionBar-count, [data-lzb-chip] .reactionBar-pillCount, .lzb-omitted {
            font-size: 14px !important; font-weight: 600; line-height: 22px;
        }
        .reactionBar-inner:has(> .reactionBar-add) > .reactionBar-add { order: -2; }
        .reactionBar-inner:has(> .reactionBar-add) > [data-lzb-chip],
        .reactionBar-inner:has(> .reactionBar-add) > .reactionBar-summary:has([data-lzb-chip]) { order: -1; }
        [data-lzb-chip]:not([data-lzb-icon]) { padding-inline: 0 4px; }
        [data-lzb-expanded="false"] [data-lzb-extra] { display: none !important; }
        .lzb-more, .lzb-open {
            background: none; border: 0; padding: 2px 4px;
            font: inherit; color: var(--mutedTextColor, currentColor); cursor: pointer;
        }
        .lzb-more:focus-visible, [data-lzb-action]:focus-visible { outline: 2px solid currentColor; }
        .lzb-more:hover, .lzb-open:hover { text-decoration: underline; }
        .counts_module:has(> .lzb-profile-likes) { flex-wrap: wrap; }
        .lzb-profile-likes {
            position: relative; background: none; border: 0; font: inherit;
            color: inherit; text-align: center; cursor: pointer;
        }
        .lzb-profile-likes .count, .lzb-profile-likes .label { display: block; }
        #lzb-rip-tooltip {
            position: fixed; inset: auto; margin: 0; box-sizing: border-box;
            background: var(--primaryDarker, #202624); color: var(--contentText, #eee);
            border: 0; border-radius: 8px; padding: 10px 14px;
            width: min(420px, calc(100% - 24px)); overflow-y: auto;
            text-align: left; white-space: normal; font: inherit; font-size: 14px; line-height: 1.45;
            box-shadow: 0 4px 16px rgb(0 0 0 / 25%);
        }
    `;
    document.head.append(style);

    function dataOf(widget) {
        try { return JSON.parse(widget.getAttribute('data-serverdata') || '{}') || {}; }
        catch { return {}; }
    }

    function lookOf(widget, data) {
        const row = widget.closest('[id^="thread-"]');
        const section = row?.querySelector('a.linkHeadItem[href]');
        if (section ? /^\/forums\/585\/?$/.test(section.pathname) : document.body.classList.contains('node585')) {
            return sympathy;
        }
        // В старых шаблонах likeCount — сердце, like2Count — большой палец.
        if (row?.querySelector('.discussionListItem--like2Count')) return like;
        if (row?.querySelector('.discussionListItem--likeCount')) return sympathy;
        switch (data.counterKind) {
            case 'like2': return like;
            case 'like':
            case 'sympathy':
            case 'reaction': return sympathy;
            default: return generic;
        }
    }

    function decorateTrigger(trigger, look) {
        // После открытия палитры форум переносит обработчик клика на вложенный элемент.
        const target = trigger.querySelector('._smiliePicker') || trigger;
        if (target !== trigger) {
            delete trigger.dataset.lzbIcon;
            delete trigger.dataset.lzbAction;
        }
        target.dataset.lzbIcon = look.icon;
        target.dataset.lzbAction = look.label;
        trigger.title = look.label;
        trigger.setAttribute('aria-label', look.label);
        target.setAttribute('aria-label', look.label);
    }

    // У счётчика уже есть штатная подсказка с авторами конкретной реакции.
    // В компактной ленте у числа и кнопки разные действия, но список у них общий.
    function forwardListEvent(event) {
        const trigger = event.target.closest?.(add);
        if (!trigger) return;
        const bar = trigger.closest(inner) || trigger.closest(host);
        if (!bar) return;
        if (event.type === 'pointerenter' && event.pointerType === 'touch') return;
        event.stopImmediatePropagation();
        if (event.target !== trigger || event.type === 'pointerenter') return;
        const counter = bar.querySelector('[data-lzb-chip]');
        if (counter && !counter.contains(event.relatedTarget)) {
            counter.dispatchEvent(new MouseEvent(event.type, {
                clientX: event.clientX, clientY: event.clientY, relatedTarget: event.relatedTarget,
            }));
        }
    }
    for (const type of ['pointerenter', 'mouseenter', 'mouseleave']) {
        document.addEventListener(type, forwardListEvent, true);
    }

    function toggleExtras(widget, show) {
        widget.dataset.lzbExpanded = String(show);
        const button = state.get(widget);
        if (button) {
            button.setAttribute('aria-expanded', String(show));
            button.title = show ? 'Свернуть реакции' : 'Показать остальные реакции';
        }
    }

    function updateWidget(widget) {
        const data = dataOf(widget);
        const look = lookOf(widget, data);
        const triggers = widget.querySelectorAll(add);
        triggers.forEach(trigger => decorateTrigger(trigger, look));
        const id = Number(data.defaultReactionId);
        let hasExtras = false;
        for (const item of widget.querySelectorAll(chips)) {
            const primary = id > 0 ? Number(item.dataset.reactionId) === id :
                Boolean(item.querySelector('img[alt=":2011_like:"]'));
            if (primary) {
                // Кнопка с числом сама ставит и снимает оценку и открывает список по наведению.
                const bar = item.closest(inner) || widget;
                if (item.matches('.reactionBar-pill') && bar.querySelector(add)) delete item.dataset.lzbIcon;
                else item.dataset.lzbIcon = look.icon;
                item.setAttribute('data-lzb-chip', '');
                item.setAttribute('aria-label', look.label + ' · ' + item.textContent.trim());
            } else if (item.hasAttribute('data-lzb-chip')) {
                delete item.dataset.lzbChip;
                delete item.dataset.lzbIcon;
                item.removeAttribute('aria-label');
            }
            item.toggleAttribute('data-lzb-extra', !primary);
            hasExtras ||= !primary;
        }
        // В ленте форум рисует только первые три реакции. Для свёрнутого
        // гостевого списка сервер передаёт полный набор счётчиков.
        const summary = widget.querySelector('a.reactionBar-summary');
        const overflow = summary?.querySelector('.reactionBar-pill--more');
        const quantity = Number(data.reactions?.[id]);
        let omitted = widget.querySelector(':scope > .lzb-omitted');
        if (overflow && quantity > 0 && !summary.querySelector('[data-lzb-chip]')) {
            if (!omitted) {
                omitted = document.createElement('a');
                omitted.className = 'lzb-omitted';
                widget.prepend(omitted);
            }
            const url = new URL(summary.href);
            url.searchParams.set('reaction_id', id);
            omitted.href = url.href;
            if (triggers.length) delete omitted.dataset.lzbIcon;
            else omitted.dataset.lzbIcon = look.icon;
            const text = ' ' + String(quantity);
            if (omitted.textContent !== text) omitted.textContent = text;
            const names = (data.reactionUsers || []).filter(user => Number(user.reaction_id) === id)
                .map(user => user.username).filter(Boolean);
            omitted.title = names.join(', ') || 'Открыть список пользователей';
            triggers.forEach(trigger => { trigger.title = omitted.title; });
        } else {
            omitted?.remove();
            if (!widget.querySelector('[data-lzb-chip]') && id > 0 && data.reactions && !quantity) {
                const empty = look === sympathy ? 'Пока никто не поставил симпатию' : 'Пока никто не поставил лайк';
                triggers.forEach(trigger => { trigger.title = empty; });
            }
        }
        // "+N" входит в штатную ссылку на полный список.
        for (const more of widget.querySelectorAll('.reactionBar-pill--more')) {
            more.setAttribute('data-lzb-extra', '');
            hasExtras = true;
        }
        let button = state.get(widget);
        if (!hasExtras) {
            button?.remove();
            state.delete(widget);
            delete widget.dataset.lzbExpanded;
            return;
        }
        if (button?.parentNode !== widget) {
            button = document.createElement('button');
            button.type = 'button';
            button.className = 'lzb-more';
            button.textContent = '⋯';
            button.setAttribute('aria-label', 'Остальные реакции');
            button.addEventListener('click', () => toggleExtras(widget, widget.dataset.lzbExpanded !== 'true'));
            state.set(widget, button);
            widget.append(button);
        }
        toggleExtras(widget, widget.dataset.lzbExpanded === 'true');
    }

    function updateCard(panel) {
        const shortcut = panel.querySelector(':scope > .lzb-open');
        if (panel.querySelector(add + ', ' + chips + ', .reactionBar-summary, .LikeLink')) {
            shortcut?.remove();
            return;
        }
        const id = panel.closest('[id^="thread-"]')?.id.match(/^thread-(\d+)$/)?.[1];
        if (!id) return;
        const link = shortcut || document.createElement('a');
        link.href = '/threads/' + id + '/';
        if (!shortcut) {
            link.className = 'lzb-open';
            link.textContent = 'Оценить в теме';
            panel.prepend(link);
        }
    }

    function updateRaffleField(field) {
        const label = field.querySelector(':scope > p');
        if (!label || !/^Необходимо набрать\s/i.test(label.textContent.trim())) return;
        const values = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
        while (values.nextNode()) {
            const text = values.currentNode;
            const updated = text.data.replace(/^(\s*[\d\s]*)реакци(ю|и|й)(\s*)$/u, '$1симпати$2$3');
            if (updated !== text.data) text.data = updated;
        }
    }

    const tooltip = document.createElement('div');
    tooltip.id = 'lzb-rip-tooltip';
    tooltip.popover = 'manual';
    tooltip.setAttribute('role', 'tooltip');
    tooltip.textContent = farewell;
    document.body.append(tooltip);
    let activeLikes;
    let pinned = false;
    let hideTimer;

    function hideFarewell() {
        clearTimeout(hideTimer);
        tooltip.hidePopover();
        activeLikes = null;
        pinned = false;
    }

    function positionFarewell() {
        if (!activeLikes) return;
        const rect = activeLikes.querySelector('.count').getBoundingClientRect();
        const viewport = document.documentElement;
        const bottom = rect.top - 10;
        if (!activeLikes.isConnected || bottom <= 36 || rect.top >= viewport.clientHeight) {
            hideFarewell();
            return;
        }
        const left = rect.left + (rect.width - tooltip.offsetWidth) / 2;
        tooltip.style.left = Math.max(12, Math.min(left, viewport.clientWidth - tooltip.offsetWidth - 12)) + 'px';
        tooltip.style.bottom = (viewport.clientHeight - bottom) + 'px';
        tooltip.style.maxHeight = (bottom - 12) + 'px';
    }

    function showFarewell(likes) {
        clearTimeout(hideTimer);
        if (activeLikes !== likes) pinned = false;
        activeLikes = likes;
        tooltip.showPopover();
        positionFarewell();
    }

    function scheduleHide() {
        if (!pinned) {
            clearTimeout(hideTimer);
            hideTimer = setTimeout(hideFarewell, 200);
        }
    }

    tooltip.addEventListener('pointerenter', () => clearTimeout(hideTimer));
    tooltip.addEventListener('pointerleave', scheduleHide);
    document.addEventListener('pointerdown', event => {
        if (activeLikes && !activeLikes.contains(event.target) && !tooltip.contains(event.target)) hideFarewell();
    }, true);
    document.addEventListener('keydown', event => {
        if (activeLikes && event.key === 'Escape') hideFarewell();
    });
    window.addEventListener('scroll', positionFarewell, { capture: true, passive: true });
    window.addEventListener('resize', positionFarewell);

    function updateProfileStats(panel) {
        const reactions = panel.querySelector(':scope > .page_counter[href*="/reactions"]');
        const label = reactions?.querySelector('.label');
        if (!label) return;
        const renamed = label.textContent.replace(/^(\s*)реакци(я|и|й)(\s*)$/u, '$1симпати$2$3');
        if (renamed !== label.textContent) label.textContent = renamed;
        if (panel.querySelector(':scope > .lzb-profile-likes')) return;

        const likes = document.createElement('button');
        likes.type = 'button';
        likes.className = 'page_counter lzb-profile-likes';
        likes.setAttribute('aria-describedby', tooltip.id);
        likes.innerHTML = '<span class="count">RIP</span><span class="label muted">лайки</span>';
        likes.addEventListener('pointerenter', event => {
            if (event.pointerType !== 'touch') showFarewell(likes);
        });
        likes.addEventListener('pointerleave', scheduleHide);
        likes.addEventListener('focus', () => showFarewell(likes));
        likes.addEventListener('blur', () => {
            if (activeLikes === likes) hideFarewell();
        });
        likes.addEventListener('click', () => {
            if (activeLikes === likes && pinned) hideFarewell();
            else {
                showFarewell(likes);
                pinned = activeLikes === likes;
            }
        });
        reactions.after(likes);
    }

    function refresh(nodes) {
        const widgets = new Set();
        const panels = new Set();
        for (const node of nodes) {
            if (!node.isConnected) continue;
            if (node.matches(profileStats)) updateProfileStats(node);
            if (node.matches(raffleField)) updateRaffleField(node);
            if (node.matches(listCount)) {
                const look = node.matches('.discussionListItem--like2Count') ? like : sympathy;
                node.title = (look === like ? 'Лайки' : 'Симпатии') + ': ' + node.textContent.trim();
            }
            const widget = node.closest(host) || node.closest(inner);
            if (widget) widgets.add(widget);
            else if (node.matches(add)) decorateTrigger(node, lookOf(node, {}));
            const panel = node.closest(card);
            if (panel) panels.add(panel);
        }
        widgets.forEach(updateWidget);
        panels.forEach(updateCard);
    }

    refresh(document.querySelectorAll(roots));
    new MutationObserver(changes => {
        const nodes = new Set();
        for (const change of changes) {
            const target = change.target.nodeType === 1 ? change.target : change.target.parentElement;
            const parent = target?.closest(roots);
            if (parent) nodes.add(parent);
            for (const node of change.addedNodes) {
                if (node.nodeType !== 1) continue;
                if (node.matches(roots)) nodes.add(node);
                node.querySelectorAll(roots).forEach(item => nodes.add(item));
            }
        }
        refresh(nodes);
    }).observe(document.body, {
        subtree: true, childList: true, characterData: true, attributes: true,
        attributeFilter: ['class', 'data-island', 'data-serverdata', 'data-reaction-id', 'alt'],
    });
})();

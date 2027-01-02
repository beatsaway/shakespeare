(function () {
    'use strict';

    const state = {
        currentActId: ACTS[0].id,
        answers: {},
        notes: {},
        currentExtId: EXTENSION_TABS[0].id,
        extAnswers: {},
        extNotes: {},
        focusTargetId: null
    };

    function byId(id) {
        return document.getElementById(id);
    }

    const tabsContainer = byId('act-tabs');
    const actTitle = byId('act-title');
    const actMeta = byId('act-meta');
    const actBody = byId('act-body');
    const passageSection = byId('passage-section');
    const questionsDivider = byId('questions-divider');
    const questionsSection = byId('questions-section');
    const questionsContainer = byId('questions-container');
    const scoreBanner = byId('score-banner');
    const scoreText = byId('score-text');
    const scoreBadge = byId('score-badge');
    const resetBtn = byId('reset-btn');
    const extensionSection = byId('extension-section');
    const extensionTabs = byId('extension-tabs');
    const extensionContent = byId('extension-content');

    const tooltip = byId('vocab-tooltip');
    const ttWord = byId('tt-word');
    const ttPos = byId('tt-pos');
    const ttDefinition = byId('tt-definition');

    function getCurrentAct() {
        return ACTS.find(function (act) { return act.id === state.currentActId; }) || ACTS[0];
    }

    function getCurrentExtension() {
        return EXTENSION_TABS.find(function (tab) { return tab.id === state.currentExtId; }) || EXTENSION_TABS[0];
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function hideTooltip() {
        tooltip.classList.remove('visible');
        tooltip.setAttribute('aria-hidden', 'true');
    }

    function showTooltip(node) {
        ttWord.textContent = node.textContent.trim();
        ttPos.textContent = node.getAttribute('data-pos') || '';
        ttDefinition.textContent = node.getAttribute('data-definition') || '';

        tooltip.classList.add('visible');
        tooltip.setAttribute('aria-hidden', 'false');

        const rect = node.getBoundingClientRect();
        const ttRect = tooltip.getBoundingClientRect();
        const padding = 12;

        let top = rect.top - ttRect.height - 10;
        if (top < padding) top = rect.bottom + 10;

        let left = rect.left + (rect.width / 2) - (ttRect.width / 2);
        left = Math.max(padding, Math.min(left, window.innerWidth - ttRect.width - padding));

        tooltip.style.left = left + 'px';
        tooltip.style.top = top + 'px';
    }

    function makeTab(label, isActive, onClick) {
        const button = el('button', 'tab' + (isActive ? ' active' : ''), label);
        button.type = 'button';
        button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        button.addEventListener('click', onClick);
        return button;
    }

    function restoreFocus() {
        if (!state.focusTargetId) return;
        const target = byId(state.focusTargetId);
        if (target) target.focus({ preventScroll: true });
        state.focusTargetId = null;
    }

    function renderTabs() {
        tabsContainer.replaceChildren();
        ACTS.forEach(function (act) {
            tabsContainer.appendChild(makeTab(act.tabLabel, act.id === state.currentActId, function () {
                state.currentActId = act.id;
                hideTooltip();
                renderAll();
            }));
        });
        tabsContainer.appendChild(makeTab('Extension', state.currentActId === 'extension', function () {
            state.currentActId = 'extension';
            hideTooltip();
            renderAll();
        }));
    }

    function renderPassage() {
        const act = getCurrentAct();
        actTitle.textContent = act.title;
        actMeta.textContent = act.meta;
        actBody.innerHTML = act.paragraphs.map(function (paragraph) {
            return '<p>' + paragraph + '</p>';
        }).join('');

        actBody.querySelectorAll('.vocab-word').forEach(function (node) {
            node.addEventListener('mouseenter', function (event) { showTooltip(event.currentTarget); });
            node.addEventListener('mouseleave', hideTooltip);
            node.addEventListener('focus', function (event) { showTooltip(event.currentTarget); });
            node.addEventListener('blur', hideTooltip);
            node.addEventListener('click', function (event) {
                event.stopPropagation();
                showTooltip(event.currentTarget);
            });
            node.addEventListener('keydown', function (event) {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    showTooltip(event.currentTarget);
                }
            });
        });
    }

    function appendFeedback(container, question) {
        if (!question.explanation && (!question.evidence || question.evidence.length === 0)) return;

        const feedback = el('div', 'feedback');
        if (question.evidence && question.evidence.length > 0) {
            const evidence = el('p', 'evidence');
            evidence.appendChild(el('span', 'feedback-label', 'Evidence from the text: '));
            evidence.appendChild(document.createTextNode(question.evidence.map(function (quote) {
                return '“' + quote + '”';
            }).join(' ')));
            feedback.appendChild(evidence);
        }
        if (question.explanation) {
            const explanation = el('p');
            explanation.appendChild(el('span', 'feedback-label', 'Why this is right: '));
            explanation.appendChild(document.createTextNode(question.explanation));
            feedback.appendChild(explanation);
        }
        container.appendChild(feedback);
    }

    function addOptions(container, question, selectedIndex, onSelect, idPrefix) {
        const list = el('div', 'options');
        list.setAttribute('role', 'group');
        list.setAttribute('aria-label', 'Answer options');

        question.options.forEach(function (optionText, optionIndex) {
            const letter = String.fromCharCode(65 + optionIndex);
            const button = el('button', 'mc-option');
            button.type = 'button';
            const isSelected = selectedIndex === optionIndex;
            const isAnswered = selectedIndex !== undefined;

            if (isSelected) button.classList.add('selected');
            if (isSelected && optionIndex !== question.correctIndex) button.classList.add('incorrect');
            if (isAnswered && optionIndex === question.correctIndex) button.classList.add('correct');
            button.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
            button.id = idPrefix + '-' + optionIndex;

            button.appendChild(el('span', 'option-letter', letter + '.'));
            button.appendChild(el('span', '', optionText));
            button.addEventListener('click', function () {
                state.focusTargetId = button.id;
                onSelect(optionIndex);
            });
            list.appendChild(button);
        });

        container.appendChild(list);
    }

    function appendShortAnswer(container, question, value, placeholder, modelLabel, toggleLabel, onInput) {
        const textarea = el('textarea', 'response-area');
        textarea.rows = 3;
        textarea.value = value || '';
        textarea.placeholder = placeholder;
        textarea.setAttribute('aria-label', 'Your answer');
        textarea.addEventListener('input', function (event) { onInput(event.target.value); });
        container.appendChild(textarea);

        const toggle = el('button', 'toggle-btn', 'Show ' + toggleLabel);
        toggle.type = 'button';
        toggle.setAttribute('aria-expanded', 'false');

        const model = el('div', 'model-box');
        model.hidden = true;
        model.appendChild(el('span', 'model-label', modelLabel));
        model.appendChild(document.createTextNode(question.modelAnswer));

        toggle.addEventListener('click', function () {
            const willShow = model.hidden;
            model.hidden = !willShow;
            toggle.setAttribute('aria-expanded', willShow ? 'true' : 'false');
            toggle.textContent = (willShow ? 'Hide ' : 'Show ') + toggleLabel;
        });

        container.appendChild(toggle);
        container.appendChild(model);
    }

    function updateScore() {
        const act = getCurrentAct();
        const answers = state.answers[act.id] || {};
        const mcQuestions = act.questions.filter(function (q) { return q.type === 'mc'; });
        const answered = mcQuestions.filter(function (q) {
            return answers[act.questions.indexOf(q)] !== undefined;
        }).length;

        if (answered === 0) {
            scoreBanner.hidden = true;
            return;
        }

        let correct = 0;
        act.questions.forEach(function (q, index) {
            if (q.type === 'mc' && answers[index] === q.correctIndex) correct++;
        });

        scoreText.textContent = 'You have ' + correct + ' of ' + mcQuestions.length + ' multiple-choice questions correct. Choose again if you want to retry.';
        scoreBadge.textContent = correct + ' / ' + mcQuestions.length;
        scoreBanner.hidden = false;
    }

    function renderQuestions() {
        const act = getCurrentAct();
        const answers = state.answers[act.id] || {};
        const notes = state.notes[act.id] || {};
        questionsContainer.replaceChildren();

        act.questions.forEach(function (question, questionIndex) {
            const card = el('div', 'question');
            card.appendChild(el('p', 'q-label', question.label));
            card.appendChild(el('p', 'q-prompt', (questionIndex + 1) + '. ' + question.prompt));

            if (question.type === 'mc') {
                addOptions(card, question, answers[questionIndex], function (optionIndex) {
                    if (!state.answers[act.id]) state.answers[act.id] = {};
                    state.answers[act.id][questionIndex] = optionIndex;
                    renderQuestions();
                }, 'act-' + questionIndex);

                if (answers[questionIndex] !== undefined) appendFeedback(card, question);
            } else {
                appendShortAnswer(card, question, notes[questionIndex], 'Write your answer here…', 'Sample answer: ', 'model answer', function (value) {
                    if (!state.notes[act.id]) state.notes[act.id] = {};
                    state.notes[act.id][questionIndex] = value;
                });
            }

            questionsContainer.appendChild(card);
        });

        updateScore();
        restoreFocus();
    }

    function renderExtension() {
        extensionTabs.replaceChildren();
        EXTENSION_TABS.forEach(function (tab) {
            extensionTabs.appendChild(makeTab(tab.label, tab.id === state.currentExtId, function () {
                state.currentExtId = tab.id;
                renderExtension();
            }));
        });

        const activeTab = getCurrentExtension();
        extensionContent.replaceChildren();
        extensionContent.appendChild(el('p', 'ext-tab-intro', activeTab.intro));

        activeTab.questions.forEach(function (question, questionIndex) {
            const key = activeTab.id + '-' + questionIndex;
            const card = el('div', 'question');
            card.appendChild(el('p', 'q-label', question.label));
            card.appendChild(el('p', 'q-prompt', (questionIndex + 1) + '. ' + question.prompt));

            if (question.type === 'mc') {
                addOptions(card, question, state.extAnswers[key], function (optionIndex) {
                    state.extAnswers[key] = optionIndex;
                    renderExtension();
                }, 'ext-' + key + '-' + questionIndex);

                if (state.extAnswers[key] !== undefined) appendFeedback(card, question);
            } else {
                appendShortAnswer(
                    card,
                    question,
                    state.extNotes[key],
                    'Write your own idea here…',
                    'Sample idea: ',
                    'sample idea',
                    function (value) { state.extNotes[key] = value; }
                );
            }

            extensionContent.appendChild(card);
        });

        restoreFocus();
    }

    function renderAll() {
        renderTabs();
        const showExtension = state.currentActId === 'extension';

        passageSection.hidden = showExtension;
        questionsDivider.hidden = showExtension;
        questionsSection.hidden = showExtension;
        extensionSection.hidden = !showExtension;

        if (showExtension) {
            hideTooltip();
            renderExtension();
        } else {
            renderPassage();
            renderQuestions();
        }
    }

    resetBtn.addEventListener('click', function () {
        delete state.answers[state.currentActId];
        delete state.notes[state.currentActId];
        renderQuestions();
    });

    document.addEventListener('click', hideTooltip);
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') hideTooltip();
    });
    window.addEventListener('scroll', hideTooltip, { passive: true });
    window.addEventListener('resize', hideTooltip);

    renderAll();
})();

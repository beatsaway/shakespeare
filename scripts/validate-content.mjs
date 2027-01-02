import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const stats = { plays: 0, acts: 0, actQuestions: 0, extensionTabs: 0, extensionQuestions: 0, glossaryTerms: 0, evidenceQuotes: 0 };

function check(condition, message) {
    if (!condition) errors.push(message);
}

function stripHtml(value) {
    return value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

function extractArray(source, variableName) {
    const start = source.indexOf('const ' + variableName + ' = ');
    if (start === -1) throw new Error('Missing ' + variableName);
    const open = source.indexOf('[', start);
    let depth = 0;
    let quote = null;
    let escaped = false;
    for (let i = open; i < source.length; i++) {
        const char = source[i];
        if (quote) {
            if (escaped) escaped = false;
            else if (char === '\\') escaped = true;
            else if (char === quote) quote = null;
        } else if (char === '"' || char === "'" || char === '`') quote = char;
        else if (char === '[') depth++;
        else if (char === ']') {
            depth--;
            if (depth === 0) {
                const context = {};
                vm.createContext(context);
                vm.runInContext('result = ' + source.slice(open, i + 1), context);
                return context.result;
            }
        }
    }
    throw new Error('Could not parse ' + variableName);
}

function validateQuestion(question, where, contextText) {
    check(question && typeof question.prompt === 'string' && question.prompt.trim().length > 10, where + ': prompt is missing');
    check(typeof question.label === 'string' && question.label.trim().length > 0, where + ': label is missing');
    if (question.type === 'mc') {
        check(Array.isArray(question.options) && question.options.length === 4, where + ': expected exactly 4 options');
        const unique = new Set(question.options);
        check(unique.size === 4, where + ': options are not unique');
        check(Number.isInteger(question.correctIndex) && question.correctIndex >= 0 && question.correctIndex < 4, where + ': correctIndex is invalid');
        check(typeof question.explanation === 'string' && question.explanation.length > 30, where + ': explanation is too short or missing');
        if (question.evidence !== undefined) {
            check(Array.isArray(question.evidence) && question.evidence.length > 0, where + ': evidence must be a non-empty array');
            for (const quote of question.evidence || []) {
                const needle = quote.replace(/\s+/g, ' ').trim();
                check(needle.length > 10, where + ': evidence quote is too short');
                check(contextText.includes(needle), where + ': evidence quote is not in the passage: ' + needle);
                stats.evidenceQuotes++;
            }
        }
    } else if (question.type === 'short') {
        check(typeof question.modelAnswer === 'string' && question.modelAnswer.length > 45, where + ': model answer is too short or missing');
    } else {
        errors.push(where + ': unknown question type ' + question.type);
    }
}

const htmlFiles = fs.readdirSync(root).filter((file) => file.endsWith('.html'));
const playFiles = htmlFiles.filter((file) => file !== 'index.html').sort();
check(playFiles.length === 8, 'Expected 8 play pages, found ' + playFiles.length);

const requiredIds = [
    'act-tabs', 'act-title', 'act-meta', 'act-body', 'passage-section', 'questions-divider',
    'questions-section', 'questions-container', 'score-banner', 'score-text', 'score-badge',
    'reset-btn', 'extension-section', 'extension-tabs', 'extension-content', 'vocab-tooltip',
    'tt-word', 'tt-pos', 'tt-definition'
];

for (const file of playFiles) {
    const label = file;
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    let acts;
    let extension;
    try {
        acts = extractArray(source, 'ACTS');
        extension = extractArray(source, 'EXTENSION_TABS');
    } catch (error) {
        errors.push(label + ': ' + error.message);
        continue;
    }

    stats.plays++;
    check(acts.length === 5, label + ': expected 5 acts');
    check(extension.length === 4, label + ': expected 4 extension tabs');
    check(source.includes('<link rel="stylesheet" href="assets/play.css">'), label + ': missing shared stylesheet');
    check(source.includes('<script src="assets/play.js"></script>'), label + ': missing shared script');
    for (const id of requiredIds) check(source.includes('id="' + id + '"'), label + ': missing element #' + id);
    check(!/https?:\/\//i.test(source), label + ': unexpected external URL');

    const allText = acts.flatMap((act) => act.paragraphs.map(stripHtml)).join(' ');
    let glossaryTerms = 0;

    acts.forEach((act, actIndex) => {
        const where = label + ' ' + (act.tabLabel || 'Act ' + (actIndex + 1));
        check(act.id === 'act' + (actIndex + 1), where + ': unexpected act id');
        check(typeof act.title === 'string' && act.title.length > 2, where + ': missing title');
        check(typeof act.meta === 'string' && act.meta.length > 2, where + ': missing meta');
        check(Array.isArray(act.paragraphs) && act.paragraphs.length === 2, where + ': expected 2 paragraphs');
        const passage = act.paragraphs.join(' ');
        const plainPassage = stripHtml(passage);
        check(plainPassage.split(/\s+/).length >= 150, where + ': passage is shorter than 150 words');

        for (const match of passage.matchAll(/<span class="vocab-word"([^>]*)>([^<]+)<\/span>/g)) {
            glossaryTerms++;
            const attributes = match[1];
            check(/data-pos="[^"]+"/.test(attributes), where + ': glossary term "'
                + match[2] + '" is missing data-pos');
            const defMatch = attributes.match(/data-definition="([^"]+)"/);
            check(!!defMatch && defMatch[1].length > 5, where + ': glossary term "' + match[2] + '" is missing data-definition');
            if (defMatch) check(!/[\u3400-\u9fff]/u.test(defMatch[1]), where + ': glossary definition contains Chinese characters');
        }
        check(!/data-zh|tt-zh|font-zh|Hong Kong|Traditional Chinese/i.test(passage), where + ': legacy Hong Kong / Chinese tooltip markup remains');

        const mc = act.questions.filter((q) => q.type === 'mc');
        const short = act.questions.filter((q) => q.type === 'short');
        check(act.questions.length === 3, where + ': expected 3 questions');
        check(mc.length === 2, where + ': expected 2 multiple-choice questions');
        check(short.length === 1, where + ': expected 1 written-response question');
        act.questions.forEach((question, index) => {
            const qWhere = where + ' Q' + (index + 1);
            validateQuestion(question, qWhere, plainPassage);
            if (question.type === 'mc') check(Array.isArray(question.evidence) && question.evidence.length > 0, qWhere + ': act multiple-choice question needs evidence from the text');
        });
        stats.acts++;
        stats.actQuestions += act.questions.length;
    });

    extension.forEach((tab, tabIndex) => {
        const where = label + ' extension "' + tab.label + '"';
        check(tab.id === tab.id.toLowerCase(), where + ': extension id should be lower-case');
        check(typeof tab.intro === 'string' && tab.intro.length > 20, where + ': missing intro');
        check(Array.isArray(tab.questions) && tab.questions.length === 2, where + ': expected 2 questions');
        tab.questions.forEach((question, index) => {
            validateQuestion(question, where + ' Q' + (index + 1), allText);
        });
        stats.extensionTabs++;
        stats.extensionQuestions += tab.questions.length;
    });

    stats.glossaryTerms += glossaryTerms;
    const serialised = JSON.stringify({ acts, extension });
    check(!/[\u3400-\u9fff]/u.test(serialised), label + ': Chinese characters remain in user-facing play data');

    const americanSpellings = serialised.match(/\b(?:organiz\w*|realiz\w*|recogniz\w*|symboliz\w*|emphasiz\w*|apologiz\w*|criticiz\w*|characteriz\w*|civiliz\w*|color\w*|favor\w*|honor\w*|behavior\w*|neighbor\w*|centered|traveling|traveled|canceled|labeling|modeling|fulfill|defense|offense|gray|toward)\b/gi) || [];
    check(americanSpellings.length === 0, label + ': American spellings found: ' + [...new Set(americanSpellings)].join(', '));

    // Shared copy must also be free of legacy Chinese-language tooltip text.
    check(!/data-zh|tt-zh|font-zh|Hong Kong|Traditional Chinese/i.test(serialised), label + ': legacy Hong Kong / Chinese tooltip text remains');
}

const indexSource = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const linkedPlays = [...indexSource.matchAll(/<h2><a href="([^"]+\.html)">/g)].map((match) => match[1]).sort();
check(JSON.stringify(linkedPlays) === JSON.stringify(playFiles), 'index.html: play cards do not match the play pages on disk: ' + linkedPlays.join(', '));
check(indexSource.includes('id="count"') && indexSource.includes(playFiles.length + ' plays'), 'index.html: play count is out of date');
check(indexSource.includes('lang="en-GB"'), 'index.html: should declare British English');
check(!/[\u3400-\u9fff]/u.test(indexSource), 'index.html: Chinese characters found');
check(!/cdn\.tailwindcss\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(indexSource), 'index.html: should not depend on external CDNs');

const sharedFiles = ['assets/play.css', 'assets/play.js'];
for (const file of sharedFiles) {
    const full = path.join(root, file);
    check(fs.existsSync(full), file + ': missing shared asset');
    if (fs.existsSync(full)) {
        const text = fs.readFileSync(full, 'utf8');
        check(!/[\u3400-\u9fff]/u.test(text), file + ': Chinese characters found');
    }
}

if (errors.length > 0) {
    console.error('Content validation failed with ' + errors.length + ' problem(s):');
    for (const error of errors) console.error(' - ' + error);
    process.exit(1);
}

console.log('Content validation passed.');
console.log(JSON.stringify(stats, null, 2));

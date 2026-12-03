// Prompt-Quick-Manager v2
// 토글 그룹 · 토글 복사/이동 · 채팅창 빠른 전환(연결 프로필 / 모델 / 프리셋)

const EXT             = 'Prompt-Quick-Manager';
const GLOBAL_DUMMY_ID = 100001;
const LOG             = '[PQM]';

let getRequestHeaders, saveSettingsDebounced, eventSource, event_types,
    extension_settings, callGenericPopup, POPUP_TYPE;
/** openai.js module namespace — read through it so `export let` bindings stay live */
let OM;

async function initImports() {
    const isThirdParty = import.meta.url.includes('/third-party/');
    const base  = isThirdParty ? '../../../../' : '../../../';
    const base2 = isThirdParty ? '../../../'    : '../../';

    const sm = await import(base + 'script.js');
    getRequestHeaders     = sm.getRequestHeaders;
    saveSettingsDebounced = sm.saveSettingsDebounced;
    eventSource           = sm.eventSource;
    event_types           = sm.event_types;

    OM = await import(base2 + 'openai.js');
    extension_settings = (await import(base2 + 'extensions.js')).extension_settings;

    const pm = await import(base2 + 'popup.js');
    callGenericPopup = pm.callGenericPopup;
    POPUP_TYPE       = pm.POPUP_TYPE;
}

const ctx          = () => SillyTavern.getContext();
const oai          = () => OM.oai_settings;
const presetNames  = () => OM.openai_setting_names || {};
const presetList   = () => OM.openai_settings || [];
const currentPreset = () => oai()?.preset_settings_openai || '';
/** Prompt manager settings object (same object as oai_settings once PM is set up) */
const pmSettings   = () => OM.promptManager?.serviceSettings ?? oai();

// ══════════════════════════════════════════
// Icons (Phosphor duotone, MIT — inlined so they follow theme colours)
// ══════════════════════════════════════════

const svg = s => s.replace('<svg ', '<svg class="pqm-svg" aria-hidden="true" focusable="false" ');
const ICON = {
    profile: svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M200,56H56A24,24,0,0,0,32,80V192a24,24,0,0,0,24,24H200a24,24,0,0,0,24-24V80A24,24,0,0,0,200,56ZM164,184H92a20,20,0,0,1,0-40h72a20,20,0,0,1,0,40Z" opacity="0.2"/><path d="M200,48H136V16a8,8,0,0,0-16,0V48H56A32,32,0,0,0,24,80V192a32,32,0,0,0,32,32H200a32,32,0,0,0,32-32V80A32,32,0,0,0,200,48Zm16,144a16,16,0,0,1-16,16H56a16,16,0,0,1-16-16V80A16,16,0,0,1,56,64H200a16,16,0,0,1,16,16ZM72,108a12,12,0,1,1,12,12A12,12,0,0,1,72,108Zm88,0a12,12,0,1,1,12,12A12,12,0,0,1,160,108Zm4,28H92a28,28,0,0,0,0,56h72a28,28,0,0,0,0-56Zm-24,16v24H116V152ZM80,164a12,12,0,0,1,12-12h8v24H92A12,12,0,0,1,80,164Zm84,12h-8V152h8a12,12,0,0,1,0,24Z"/></svg>'),
    preset:  svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M208,48V216a8,8,0,0,1-8,8H56a8,8,0,0,1-8-8V48a8,8,0,0,1,8-8H96a39.83,39.83,0,0,0-8,24v8h80V64a39.83,39.83,0,0,0-8-24h40A8,8,0,0,1,208,48Z" opacity="0.2"/><path d="M168,152a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,152Zm-8-40H96a8,8,0,0,0,0,16h64a8,8,0,0,0,0-16Zm56-64V216a16,16,0,0,1-16,16H56a16,16,0,0,1-16-16V48A16,16,0,0,1,56,32H92.26a47.92,47.92,0,0,1,71.48,0H200A16,16,0,0,1,216,48ZM96,64h64a32,32,0,0,0-64,0ZM200,48H173.25A47.93,47.93,0,0,1,176,64v8a8,8,0,0,1-8,8H88a8,8,0,0,1-8-8V64a47.93,47.93,0,0,1,2.75-16H56V216H200Z"/></svg>'),
    model:   svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M210.26,210.26c-17.23,17.23-68-5.63-113.46-51.06S28.51,63,45.74,45.74s68,5.63,113.46,51.06S227.49,193,210.26,210.26Z" opacity="0.2"/><path d="M196.12,128c24.65-34.61,37.22-70.38,19.74-87.86S162.61,35.23,128,59.88C93.39,35.23,57.62,22.66,40.14,40.14S35.23,93.39,59.88,128c-24.65,34.61-37.22,70.38-19.74,87.86h0c5.63,5.63,13.15,8.14,21.91,8.14,18.48,0,42.48-11.17,66-27.88C151.47,212.83,175.47,224,194,224c8.76,0,16.29-2.52,21.91-8.14h0C233.34,198.38,220.77,162.61,196.12,128Zm8.43-76.55c7.64,7.64,2.48,32.4-18.52,63.28a300.33,300.33,0,0,0-21.19-23.57A300.33,300.33,0,0,0,141.27,70C172.15,49,196.91,43.8,204.55,51.45ZM176.29,128a289.14,289.14,0,0,1-22.76,25.53A289.14,289.14,0,0,1,128,176.29a289.14,289.14,0,0,1-25.53-22.76A289.14,289.14,0,0,1,79.71,128,298.62,298.62,0,0,1,128,79.71a289.14,289.14,0,0,1,25.53,22.76A289.14,289.14,0,0,1,176.29,128ZM51.45,51.45c2.2-2.21,5.83-3.35,10.62-3.35C73.89,48.1,92.76,55,114.72,70A304,304,0,0,0,91.16,91.16,300.33,300.33,0,0,0,70,114.73C49,83.85,43.81,59.09,51.45,51.45Zm0,153.1C43.81,196.91,49,172.15,70,141.27a300.33,300.33,0,0,0,21.19,23.57A304.18,304.18,0,0,0,114.73,186C83.85,207,59.09,212.2,51.45,204.55Zm153.1,0c-7.64,7.65-32.4,2.48-63.28-18.52a304.18,304.18,0,0,0,23.57-21.19A300.33,300.33,0,0,0,186,141.27C207,172.15,212.19,196.91,204.55,204.55ZM140,128a12,12,0,1,1-12-12A12,12,0,0,1,140,128Z"/></svg>'),
    starOff: svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M239.18,97.26A16.38,16.38,0,0,0,224.92,86l-59-4.76L143.14,26.15a16.36,16.36,0,0,0-30.27,0L90.11,81.23,31.08,86a16.46,16.46,0,0,0-9.37,28.86l45,38.83L53,211.75a16.38,16.38,0,0,0,24.5,17.82L128,198.49l50.53,31.08A16.4,16.4,0,0,0,203,211.75l-13.76-58.07,45-38.83A16.43,16.43,0,0,0,239.18,97.26Zm-15.34,5.47-48.7,42a8,8,0,0,0-2.56,7.91l14.88,62.8a.37.37,0,0,1-.17.48c-.18.14-.23.11-.38,0l-54.72-33.65a8,8,0,0,0-8.38,0L69.09,215.94c-.15.09-.19.12-.38,0a.37.37,0,0,1-.17-.48l14.88-62.8a8,8,0,0,0-2.56-7.91l-48.7-42c-.12-.1-.23-.19-.13-.5s.18-.27.33-.29l63.92-5.16A8,8,0,0,0,103,91.86l24.62-59.61c.08-.17.11-.25.35-.25s.27.08.35.25L153,91.86a8,8,0,0,0,6.75,4.92l63.92,5.16c.15,0,.24,0,.33.29S224,102.63,223.84,102.73Z"/></svg>'),
    starOn:  svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M234.29,114.85l-45,38.83L203,211.75a16.4,16.4,0,0,1-24.5,17.82L128,198.49,77.47,229.57A16.4,16.4,0,0,1,53,211.75l13.76-58.07-45-38.83A16.46,16.46,0,0,1,31.08,86l59-4.76,22.76-55.08a16.36,16.36,0,0,1,30.27,0l22.75,55.08,59,4.76a16.46,16.46,0,0,1,9.37,28.86Z"/></svg>'),
};
const fa = name => `<i class="fa-solid fa-${name}" aria-hidden="true"></i>`;

// ══════════════════════════════════════════
// Helpers
// ══════════════════════════════════════════

function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const nextState    = s => (s === 'neutral' ? 'on' : s === 'on' ? 'off' : 'neutral');
const nextOverride = o => (o === null || o === undefined ? true : o === true ? false : null);
const STATE_LABEL  = { on: 'On', off: 'Off', neutral: '—' };
const uid          = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Sort weight by first character: symbols/emoji → others → 한글 → Latin → kana → CJK */
function charOrder(str) {
    const cp = (str ?? '').codePointAt(0);
    if (!cp) return 0;
    if (cp > 0x1F000 || cp < 0x30) return 0;
    if (cp >= 0xAC00 && cp <= 0xD7A3) return 2;
    if (cp >= 0x4E00 && cp <= 0x9FFF) return 5;
    if (cp >= 0x3040 && cp <= 0x30FF) return 4;
    if (cp >= 0x41 && cp <= 0x7A) return 3;
    return 1;
}
const byName = (a, b) => (charOrder(a) - charOrder(b)) || String(a ?? '').localeCompare(String(b ?? ''), 'ko');

// ══════════════════════════════════════════
// A. Store
// ══════════════════════════════════════════

function store() {
    const s = extension_settings[EXT] ??= { presets: {} };
    s.presets   ??= {};
    s.favorites ??= {};
    s.favorites.profiles ??= [];
    s.favorites.presets  ??= {};
    s.ui ??= {};
    return s;
}

function groupsFor(pn) {
    const s = store();
    if (!Array.isArray(s.presets[pn])) s.presets[pn] = [];
    for (const g of s.presets[pn]) {
        if (!g.id) g.id = uid();
        if (!Array.isArray(g.toggles)) g.toggles = [];
        g.state ??= 'neutral';
    }
    return s.presets[pn];
}
const findGroup = (pn, gid) => groupsFor(pn).find(g => g.id === gid);
const save = () => saveSettingsDebounced();

// ══════════════════════════════════════════
// B. Prompt state + group application
// ══════════════════════════════════════════

function readPromptState() {
    const s = pmSettings();
    const order   = (s?.prompt_order || []).find(o => String(o.character_id) === String(GLOBAL_DUMMY_ID))?.order || [];
    const prompts = s?.prompts || [];
    return {
        order,
        prompts,
        names:   new Map(prompts.map(p => [p.identifier, p.name ?? ''])),
        enabled: new Map(order.map(e => [e.identifier, !!e.enabled])),
    };
}

function effectiveOn(g, t, enabledMap) {
    const ovr = t.override ?? null;
    if (ovr !== null) return ovr;
    if (g.state === 'neutral') return enabledMap.get(t.target) ?? false;
    return t.behavior === 'direct' ? g.state === 'on' : g.state !== 'on';
}

/**
 * Applies the given groups to the prompt manager in one pass.
 * Renders and saves only once, and only if something actually changed.
 */
function applyGroups(pn, groups) {
    if (!pn || pn !== currentPreset()) return false;
    const { order } = readPromptState();
    const entries = new Map(order.map(e => [e.identifier, e]));
    const pm      = OM.promptManager;
    const counts  = pm?.tokenHandler?.getCounts?.();
    let changed = false;

    for (const g of groups) {
        for (const t of g.toggles) {
            const ovr = t.override ?? null;
            if (ovr === null && g.state === 'neutral') continue;
            const entry = entries.get(t.target);
            if (!entry) continue;
            const want = effectiveOn(g, t, null);
            if (entry.enabled !== want) {
                entry.enabled = want;
                changed = true;
                if (counts) counts[t.target] = null;
            }
        }
    }
    if (!changed) return false;
    try {
        if (pm) { pm.render(); pm.saveServiceSettings(); }
        else save();
    } catch (e) {
        console.warn(LOG, 'applyGroups', e);
        save();
    }
    return true;
}

function applyAllGroups() {
    const pn = currentPreset();
    if (pn) applyGroups(pn, groupsFor(pn));
}

// Shared group mutations (drawer + chat popup use the same code)
function cycleGroupState(pn, gid) {
    const g = findGroup(pn, gid); if (!g) return;
    g.state = nextState(g.state);
    applyGroups(pn, [g]); save(); refreshAll();
}
function cycleOverride(pn, gid, ti) {
    const t = findGroup(pn, gid)?.toggles[ti]; if (!t) return;
    t.override = nextOverride(t.override);
    applyGroups(pn, [findGroup(pn, gid)]); save(); refreshAll();
}
function toggleBehavior(pn, gid, ti) {
    const t = findGroup(pn, gid)?.toggles[ti]; if (!t) return;
    t.behavior = t.behavior === 'direct' ? 'invert' : 'direct';
    applyGroups(pn, [findGroup(pn, gid)]); save(); refreshAll();
}

// ── Change detection (replaces the old 500 ms polling) ──
let lastSnapshot = '';
function snapshot() {
    const { order } = readPromptState();
    return currentPreset() + '|' + order.map(e => e.identifier + (e.enabled ? '1' : '0')).join(',');
}
function refreshAll() {
    lastSnapshot = snapshot();
    renderTG();
    if (Pop.open) renderPop();
}
function refreshIfChanged() {
    const s = snapshot();
    if (s !== lastSnapshot) refreshAll();
}

// ══════════════════════════════════════════
// C. Toggle group drawer
// ══════════════════════════════════════════

const collapsed = new Set();      // group ids
let groupReorderMode  = false;
let toggleReorderGid  = null;     // group id in toggle-reorder mode

function renderTG() {
    const area = document.getElementById('ptm-tg-area');
    if (!area) return;
    const pn = currentPreset();
    if (!pn) { area.innerHTML = '<div class="ptm-ph">프리셋이 선택되지 않았습니다</div>'; return; }

    const st = readPromptState();
    const groups = groupsFor(pn);

    // Drop toggles whose prompt no longer exists in this preset
    if (st.prompts.length) {
        const ids = new Set(st.prompts.map(p => p.identifier));
        let changed = false;
        for (const g of groups) {
            const before = g.toggles.length;
            g.toggles = g.toggles.filter(t => ids.has(t.target));
            if (g.toggles.length !== before) changed = true;
        }
        if (changed) save();
    }

    let html = groups.length
        ? groups.map((g, gi) => buildGroupCard(g, gi, groups.length, st)).join('')
        : '<div class="ptm-ph">그룹이 없습니다</div>';
    if (!groups.length) html += buildOrphanNotice(pn);
    area.innerHTML = html;
}

function buildGroupCard(g, gi, total, st) {
    const inToggleReorder = toggleReorderGid === g.id;
    const isCollapsed = collapsed.has(g.id);
    const normal = !groupReorderMode && !inToggleReorder;

    const rows = g.toggles.map((t, ti) => {
        const name = st.names.get(t.target) ?? '';
        const on   = st.enabled.get(t.target) ?? effectiveOn(g, t, st.enabled); // actual prompt state
        const ovr  = t.override ?? null;
        const ovrCls   = ovr === null ? 'lock' : ovr ? 'on' : 'off';
        const ovrLabel = ovr === null ? '고정' : ovr ? 'On' : 'Off';
        return `
        <div class="ptm-trow" data-gid="${g.id}" data-ti="${ti}"${inToggleReorder ? ' data-draggable="true"' : ''}>
            ${inToggleReorder
                ? `<span class="ptm-drag-handle" title="드래그하여 이동">${fa('grip-lines')}</span>`
                : `<span class="pqm-pill pqm-pill-${on ? 'on' : 'off'}">${on ? 'On' : 'Off'}</span>`}
            <button class="pqm-chip pqm-ovr-${ovrCls}" data-act="ovr" data-gid="${g.id}" data-ti="${ti}" title="개별 고정: 그룹 상태 무시">${ovrLabel}</button>
            <span class="ptm-tname" title="${esc(name)}">${esc(name)}</span>
            ${!inToggleReorder ? `<button class="pqm-chip pqm-bsel-${t.behavior === 'direct' ? 'dir' : 'inv'}" data-act="bsel" data-gid="${g.id}" data-ti="${ti}" title="그룹 On일 때 이 토글이 켜질지(동일) 꺼질지(반전)">${t.behavior === 'direct' ? '동일' : '반전'}</button>` : ''}
            <button class="ptm-ibtn ptm-danger" data-act="del-toggle" data-gid="${g.id}" data-ti="${ti}" title="토글 제거">${fa('xmark')}</button>
        </div>`;
    }).join('');

    return `
    <div class="ptm-card" data-gid="${g.id}">
        <div class="ptm-card-head">
            ${groupReorderMode ? `
                <button class="ptm-ibtn ptm-arr" data-act="grp-up" data-gid="${g.id}" ${gi === 0 ? 'disabled' : ''} title="위로">${fa('chevron-up')}</button>
                <button class="ptm-ibtn ptm-arr" data-act="grp-dn" data-gid="${g.id}" ${gi === total - 1 ? 'disabled' : ''} title="아래로">${fa('chevron-down')}</button>
            ` : `<button class="pqm-state pqm-state-${g.state}" data-act="grp-state" data-gid="${g.id}" title="그룹 상태: 중립 → On → Off">${STATE_LABEL[g.state]}</button>`}
            <span class="ptm-gname">${esc(g.name)} <span class="ptm-gcnt">${g.toggles.length}</span></span>
            <div class="ptm-gbtns">
                ${normal && !isCollapsed ? `
                    <button class="ptm-ibtn" data-act="grp-rename" data-gid="${g.id}" title="이름 변경">${fa('pen')}</button>
                    <button class="ptm-ibtn" data-act="grp-reorder-toggles" data-gid="${g.id}" title="토글 순서 변경">${fa('grip-vertical')}</button>
                    <button class="ptm-ibtn" data-act="grp-copy" data-gid="${g.id}" title="다른 프리셋으로 그룹 복사">${fa('copy')}</button>` : ''}
                ${normal ? `
                    <button class="ptm-ibtn ptm-pin${g.showInPopup ? ' ptm-pin-on' : ''}" data-act="grp-pin" data-gid="${g.id}" title="채팅창 팝업에 표시">${fa('thumbtack')}</button>
                    <button class="ptm-ibtn ptm-danger" data-act="grp-del" data-gid="${g.id}" title="그룹 삭제">${fa('trash-can')}</button>` : ''}
                ${inToggleReorder ? `<button class="ptm-ibtn ptm-ok" data-act="toggle-reorder-done" data-gid="${g.id}" title="완료">${fa('check')}</button>` : ''}
                <button class="ptm-ibtn" data-act="grp-collapse" data-gid="${g.id}" title="${isCollapsed ? '펼치기' : '접기'}">${fa(isCollapsed ? 'chevron-right' : 'chevron-down')}</button>
            </div>
        </div>
        <div class="ptm-tlist${isCollapsed ? ' ptm-hidden' : ''}">
            ${rows || '<div class="ptm-ph ptm-ph-sm">토글 없음</div>'}
        </div>
        ${!groupReorderMode && !isCollapsed ? `<button class="ptm-sm ptm-add-toggle" data-act="add-toggle" data-gid="${g.id}">${fa('plus')} 토글 추가</button>` : ''}
    </div>`;
}

/** Groups stored under preset names that no longer exist (renamed/deleted outside of ST's rename flow). */
function orphanKeys() {
    const names = presetNames();
    return Object.entries(store().presets)
        .filter(([k, gs]) => Array.isArray(gs) && gs.length && !(k in names))
        .map(([k]) => k);
}
function buildOrphanNotice(pn) {
    const keys = orphanKeys();
    if (!keys.length) return '';
    return `
    <div class="ptm-orphan">
        <div class="ptm-orphan-msg">${fa('box-archive')} 지금은 없는 프리셋 이름으로 저장된 그룹이 있어요. 이름을 바꾸기 전 프리셋이라면 이 프리셋으로 가져올 수 있어요.</div>
        <div class="ptm-orphan-row">
            <select id="ptm-orphan-sel" class="ptm-sel">${keys.map(k => `<option value="${esc(k)}">${esc(k)} (${store().presets[k].length}개)</option>`).join('')}</select>
            <button class="ptm-sm" data-act="orphan-import" title="[${esc(pn)}]로 가져오기">가져오기</button>
        </div>
    </div>`;
}

function onTGClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act, gid = btn.dataset.gid, ti = +btn.dataset.ti;
    const pn  = currentPreset();
    const gs  = groupsFor(pn);
    const gi  = gs.findIndex(g => g.id === gid);

    switch (act) {
        case 'grp-state':  cycleGroupState(pn, gid); break;
        case 'ovr':        cycleOverride(pn, gid, ti); break;
        case 'bsel':       toggleBehavior(pn, gid, ti); break;
        case 'grp-up':     if (gi > 0) { [gs[gi - 1], gs[gi]] = [gs[gi], gs[gi - 1]]; save(); refreshAll(); } break;
        case 'grp-dn':     if (gi >= 0 && gi < gs.length - 1) { [gs[gi], gs[gi + 1]] = [gs[gi + 1], gs[gi]]; save(); refreshAll(); } break;
        case 'grp-collapse':
            collapsed.has(gid) ? collapsed.delete(gid) : collapsed.add(gid);
            renderTG(); break;
        case 'grp-reorder-toggles': toggleReorderGid = gid; renderTG(); break;
        case 'toggle-reorder-done': toggleReorderGid = null; renderTG(); break;
        case 'grp-pin':
            gs[gi].showInPopup = !gs[gi].showInPopup; save(); refreshAll(); break;
        case 'grp-rename': renameGroup(pn, gid); break;
        case 'grp-del':    deleteGroup(pn, gid); break;
        case 'grp-copy':   copyGroupToPreset(gid); break;
        case 'add-toggle': showAddToggleModal(gid); break;
        case 'del-toggle':
            gs[gi]?.toggles.splice(ti, 1); save(); refreshAll(); break;
        case 'orphan-import': importOrphan(pn); break;
    }
}

async function renameGroup(pn, gid) {
    const g = findGroup(pn, gid); if (!g) return;
    const n = await callGenericPopup('그룹 이름 변경:', POPUP_TYPE.INPUT, g.name);
    if (typeof n !== 'string' || !n.trim()) return;
    g.name = n.trim(); save(); refreshAll();
}
async function deleteGroup(pn, gid) {
    const gs = groupsFor(pn), gi = gs.findIndex(g => g.id === gid);
    if (gi < 0) return;
    const ok = await callGenericPopup(`"${esc(gs[gi].name)}" 그룹을 삭제할까요?`, POPUP_TYPE.CONFIRM);
    if (!ok) return;
    gs.splice(gi, 1); save(); refreshAll();
}
async function importOrphan(pn) {
    const key = document.getElementById('ptm-orphan-sel')?.value;
    const s = store();
    if (!key || !s.presets[key]) return;
    const ok = await callGenericPopup(`"${esc(key)}"의 그룹 ${s.presets[key].length}개를 [${esc(pn)}]로 가져올까요?<br><small>이름이 같은 프롬프트가 없는 토글은 자동으로 빠집니다.</small>`, POPUP_TYPE.CONFIRM);
    if (!ok) return;
    groupsFor(pn).push(...s.presets[key]);
    delete s.presets[key];
    save(); refreshAll();
    toastr.success('그룹을 가져왔어요');
}

// ── Copy group to another preset ─────────────────────────────────────────────
async function copyGroupToPreset(gid) {
    const pn = currentPreset();
    const src = findGroup(pn, gid);
    if (!src) return;

    const names = presetNames(), list = presetList();
    const targets = Object.keys(names).filter(n => n !== pn && list[names[n]]).sort(byName);
    if (!targets.length) { toastr.warning('복사할 다른 프리셋이 없습니다'); return; }

    const root = document.createElement('div');
    root.className = 'pqm-modal';
    root.innerHTML = `
        <label class="ptm-label">그룹을 붙여넣을 프리셋</label>
        <select class="ptm-sel pqm-cg-dst">${targets.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select>
        <div class="pqm-modal-note">토글 ${src.toggles.length}개 · 이름이 같은 프롬프트에 자동으로 연결됩니다</div>`;
    const ok = await callGenericPopup(root, POPUP_TYPE.CONFIRM, '', { okButton: '복사', cancelButton: '취소' });
    if (!ok) return;

    const dstName = root.querySelector('.pqm-cg-dst').value;
    const dstPreset = getLivePresetData(dstName);
    if (!dstPreset) { toastr.error('대상 프리셋을 불러올 수 없습니다'); return; }

    const idToName = readPromptState().names;
    const nameToId = new Map((dstPreset.prompts || []).map(p => [p.name ?? '', p.identifier]));
    const matched = [], unmatched = [];
    for (const t of src.toggles) {
        const name  = idToName.get(t.target) ?? '';
        const dstId = nameToId.get(name);
        if (dstId) matched.push({ target: dstId, behavior: t.behavior, override: t.override ?? null });
        else unmatched.push(name || t.target);
    }
    if (!matched.length) { toastr.error('대상 프리셋에 이름이 일치하는 프롬프트가 없습니다'); return; }

    const dstGroups = groupsFor(dstName);
    const existingIdx = dstGroups.findIndex(g => g.name === src.name);
    let finalName = src.name, overwrite = false;
    if (existingIdx >= 0) {
        const choice = await callGenericPopup(`"${esc(src.name)}" 그룹이 이미 있습니다. 어떻게 할까요?`, POPUP_TYPE.CONFIRM, '', { okButton: '덮어쓰기', cancelButton: '새로 만들기' });
        if (choice === null) return;
        if (choice) overwrite = true;
        else {
            let c = 2;
            while (dstGroups.some(g => g.name === `${src.name} (${c})`)) c++;
            finalName = `${src.name} (${c})`;
        }
    }
    const newGroup = { id: uid(), name: finalName, state: 'neutral', showInPopup: !!src.showInPopup, toggles: matched };
    if (overwrite) dstGroups[existingIdx] = newGroup; else dstGroups.push(newGroup);
    save();

    if (unmatched.length) {
        const preview = unmatched.slice(0, 3).join(', ') + (unmatched.length > 3 ? ` 외 ${unmatched.length - 3}개` : '');
        toastr.warning(`"${finalName}" 복사 완료: ${matched.length}개 연결, ${unmatched.length}개 미일치 (${preview})`, '', { timeOut: 6000 });
    } else {
        toastr.success(`"${finalName}" 그룹을 [${dstName}]에 복사했어요 (${matched.length}개 연결)`);
    }
}

// ── Add toggle modal ──────────────────────────────────────────────────────────
async function showAddToggleModal(gid) {
    const pn = currentPreset();
    const g  = findGroup(pn, gid);
    if (!g) return;
    const exists  = new Set(g.toggles.map(t => t.target));
    const prompts = [...readPromptState().prompts].sort((a, b) => byName(a.name, b.name));
    if (!prompts.length) { toastr.warning('프롬프트가 없습니다'); return; }

    const root = document.createElement('div');
    root.className = 'pqm-modal';
    root.innerHTML = `
        <div class="pqm-modal-tools">
            <input type="search" class="text_pole pqm-modal-search" placeholder="검색" autocomplete="off">
            <button class="ptm-sm" data-m="all">전체</button>
            <button class="ptm-sm" data-m="none">해제</button>
            <button class="ptm-sm" data-m="range" title="체크한 처음과 끝 사이를 모두 선택">연속</button>
        </div>
        <div class="pqm-mlist">${prompts.map(p => {
            const ex = exists.has(p.identifier);
            return `<label class="pqm-mrow${ex ? ' pqm-mrow-ex' : ''}" data-name="${esc((p.name ?? '').toLowerCase())}">
                <input type="checkbox" value="${esc(p.identifier)}" ${ex ? 'disabled checked' : ''}>
                <span class="pqm-mname">${esc(p.name ?? '')}</span>
                ${ex ? '<span class="pqm-mbadge">추가됨</span>' : ''}
            </label>`;
        }).join('')}</div>`;

    const visibleBoxes = () => [...root.querySelectorAll('.pqm-mrow:not(.ptm-hidden) input:not(:disabled)')];
    root.querySelector('.pqm-modal-search').addEventListener('input', e => {
        const q = e.target.value.trim().toLowerCase();
        root.querySelectorAll('.pqm-mrow').forEach(r => r.classList.toggle('ptm-hidden', !!q && !r.dataset.name.includes(q)));
    });
    root.querySelector('.pqm-modal-tools').addEventListener('click', e => {
        const m = e.target.closest('[data-m]')?.dataset.m;
        if (!m) return;
        const boxes = visibleBoxes();
        if (m === 'all')  boxes.forEach(cb => { cb.checked = true; });
        if (m === 'none') boxes.forEach(cb => { cb.checked = false; });
        if (m === 'range') {
            const idx = boxes.map((cb, i) => (cb.checked ? i : -1)).filter(i => i >= 0);
            if (idx.length < 2) { toastr.warning('시작과 끝 항목 2개를 선택하세요'); return; }
            for (let i = idx[0]; i <= idx[idx.length - 1]; i++) boxes[i].checked = true;
        }
    });

    const ok = await callGenericPopup(root, POPUP_TYPE.CONFIRM, '', { okButton: '추가', cancelButton: '취소', wide: false });
    if (!ok) return;
    const picked = [...root.querySelectorAll('.pqm-mrow input:not(:disabled):checked')].map(cb => cb.value);
    if (!picked.length) { toastr.warning('추가할 항목을 선택하세요'); return; }
    const g2 = findGroup(pn, gid);
    if (!g2) return;
    for (const id of picked) g2.toggles.push({ target: id, behavior: 'direct', override: null });
    save(); refreshAll();
    toastr.success(`${picked.length}개 추가됨`);
}

// ── Toggle drag reorder (pointer events: mouse + touch) ──────────────────────
function wireTGReorder(area) {
    let drag = null;

    const rowsOf = gid => [...area.querySelectorAll(`.ptm-trow[data-gid="${gid}"][data-draggable="true"]`)];
    const reset = rows => rows.forEach(r => {
        r.style.transform = r.style.transition = r.style.position = r.style.zIndex = r.style.opacity = r.style.boxShadow = '';
    });

    area.addEventListener('pointerdown', e => {
        if (toggleReorderGid === null) return;
        const handle = e.target.closest('.ptm-drag-handle');
        const row = handle?.closest('.ptm-trow[data-draggable="true"]');
        if (!row || row.dataset.gid !== toggleReorderGid) return;
        e.preventDefault();
        const rows = rowsOf(row.dataset.gid);
        Object.assign(row.style, { position: 'relative', zIndex: '10', opacity: '0.9', boxShadow: '0 4px 12px rgba(0,0,0,0.28)', transition: 'none' });
        drag = { el: row, gid: row.dataset.gid, from: +row.dataset.ti, cur: +row.dataset.ti, rows, h: row.offsetHeight, y0: e.clientY };
        area.setPointerCapture(e.pointerId);
    });

    area.addEventListener('pointermove', e => {
        if (!drag) return;
        const { el, from, rows, h, y0 } = drag;
        const dy = e.clientY - y0;
        el.style.transform = `translateY(${Math.max(-from * h, Math.min((rows.length - 1 - from) * h, dy))}px)`;
        const to = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / h)));
        if (to === drag.cur) return;
        drag.cur = to;
        rows.forEach((r, i) => {
            if (r === el) return;
            const shift = from < to ? (i > from && i <= to ? -h : 0) : (i >= to && i < from ? h : 0);
            r.style.transition = 'transform 0.12s ease';
            r.style.transform  = shift ? `translateY(${shift}px)` : '';
        });
    });

    const end = e => {
        if (!drag) return;
        const { gid, from, cur, rows } = drag;
        drag = null;
        try { area.releasePointerCapture(e.pointerId); } catch { /* already released */ }
        reset(rows);
        if (cur === from) return;
        const g = findGroup(currentPreset(), gid);
        if (!g) return;
        const [moved] = g.toggles.splice(from, 1);
        g.toggles.splice(cur, 0, moved);
        save(); refreshAll();
    };
    area.addEventListener('pointerup', end);
    area.addEventListener('pointercancel', end);
}

// ══════════════════════════════════════════
// D. Mover (copy/move prompts between presets)
// ══════════════════════════════════════════

const mover = { src: '', dst: '', srcItems: [], dstItems: [], picked: new Set(), slot: -1 };

function getOrderedPrompts(preset) {
    const prompts = new Map((preset?.prompts || []).map(p => [p.identifier, p]));
    const order = (preset?.prompt_order || []).find(o => String(o.character_id) === String(GLOBAL_DUMMY_ID))?.order || [];
    return order.map(e => (prompts.has(e.identifier) ? { identifier: e.identifier, enabled: e.enabled, prompt: prompts.get(e.identifier) } : null)).filter(Boolean);
}
function getLivePresetData(name) {
    if (!name) return null;
    if (name === currentPreset()) return oai();
    return presetList()[presetNames()[name]];
}
async function savePreset(name, preset) {
    const r = await fetch('/api/presets/save', { method: 'POST', headers: getRequestHeaders(), body: JSON.stringify({ apiId: 'openai', name, preset }) });
    if (!r.ok) throw new Error('프리셋 저장 실패');
    return r.json();
}
function presetOptionsHtml() {
    const names = presetNames(), list = presetList();
    return '<option value="">선택하세요</option>' + Object.keys(names).filter(n => list[names[n]]).sort(byName)
        .map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
}

function buildMoverDrawer() {
    const el = document.createElement('div');
    el.id = 'ptm-mover-drawer';
    el.innerHTML = `
    <div class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header">
            <b>토글 복사/이동</b>
            <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content">
            <div class="ptm-block">
                <label class="ptm-label" for="ptm-src">① 출발 프리셋</label>
                <select id="ptm-src" class="ptm-sel"></select>
            </div>
            <div class="ptm-block">
                <div class="ptm-lrow">
                    <span class="ptm-label">② 옮길 항목</span>
                    <div class="ptm-lbtns">
                        <button class="ptm-sm" id="ptm-all">전체</button>
                        <button class="ptm-sm" id="ptm-none">해제</button>
                        <button class="ptm-sm" id="ptm-range">연속</button>
                    </div>
                </div>
                <div id="ptm-src-list" class="ptm-list"><div class="ptm-ph">출발 프리셋을 선택하세요</div></div>
            </div>
            <div class="ptm-block">
                <label class="ptm-label" for="ptm-dst">③ 도착 프리셋</label>
                <select id="ptm-dst" class="ptm-sel"></select>
            </div>
            <div class="ptm-block">
                <span class="ptm-label">④ 넣을 위치 (+ 누르기)</span>
                <div id="ptm-dst-list" class="ptm-list"><div class="ptm-ph">도착 프리셋을 선택하세요</div></div>
            </div>
            <div class="ptm-block">
                <label class="ptm-grow"><input type="checkbox" id="ptm-make-group"><span>옮긴 뒤 토글 그룹으로 묶기</span></label>
                <input type="text" id="ptm-gname" class="ptm-tinput ptm-hidden" placeholder="그룹 이름">
            </div>
            <div id="ptm-info" class="ptm-info"></div>
            <div class="ptm-brow">
                <button id="ptm-copy" class="ptm-btn ptm-btn-copy" disabled>${fa('copy')} 복사</button>
                <button id="ptm-move" class="ptm-btn ptm-btn-move" disabled>${fa('right-left')} 이동</button>
            </div>
        </div>
    </div>`;
    return el;
}

function renderSrcList() {
    const el = document.getElementById('ptm-src-list'); if (!el) return;
    mover.srcItems = mover.src ? getOrderedPrompts(getLivePresetData(mover.src)) : [];
    if (!mover.src) { el.innerHTML = '<div class="ptm-ph">출발 프리셋을 선택하세요</div>'; return; }
    if (!mover.srcItems.length) { el.innerHTML = '<div class="ptm-ph">프롬프트 없음</div>'; return; }
    el.innerHTML = mover.srcItems.map((e, i) => {
        const chk = mover.picked.has(i);
        return `<label class="ptm-item${e.enabled ? '' : ' ptm-item-off'}${chk ? ' ptm-chked' : ''}">
            <input type="checkbox" class="ptm-chk" data-i="${i}"${chk ? ' checked' : ''}><span class="ptm-num">${i + 1}</span>
            <span class="ptm-name">${e.prompt.marker ? '<span class="ptm-marker">고정</span>' : ''}${esc(e.prompt.name ?? '')}</span></label>`;
    }).join('');
}
function renderDstList() {
    const el = document.getElementById('ptm-dst-list'); if (!el) return;
    mover.dstItems = mover.dst ? getOrderedPrompts(getLivePresetData(mover.dst)) : [];
    if (!mover.dst) { el.innerHTML = '<div class="ptm-ph">도착 프리셋을 선택하세요</div>'; return; }
    const slot = i => `<button class="ptm-slot${mover.slot === i ? ' ptm-slot-on' : ''}" data-slot="${i}">${fa('plus')}</button>`;
    el.innerHTML = slot(0) + mover.dstItems.map((e, i) => `
        <div class="ptm-ditem${e.enabled ? '' : ' ptm-item-off'}"><span class="ptm-num">${i + 1}</span>
        <span class="ptm-name">${e.prompt.marker ? '<span class="ptm-marker">고정</span>' : ''}${esc(e.prompt.name ?? '')}</span></div>${slot(i + 1)}`).join('');
}
function updateMoverButtons() {
    const n = mover.picked.size;
    const ok = mover.src && mover.dst && n > 0 && mover.slot >= 0;
    const copy = document.getElementById('ptm-copy'), move = document.getElementById('ptm-move');
    if (copy) copy.disabled = !ok || mover.src === mover.dst;
    if (move) move.disabled = !ok;
    const info = document.getElementById('ptm-info'); if (!info) return;
    info.textContent = !mover.src ? '출발 프리셋을 선택하세요'
        : !n ? '옮길 항목을 체크하세요'
        : !mover.dst ? `${n}개 선택됨 · 도착 프리셋을 선택하세요`
        : mover.slot < 0 ? `${n}개 선택됨 · 넣을 위치(+)를 누르세요`
        : mover.src === mover.dst ? `${n}개 선택 · 같은 프리셋 안에서 순서 변경`
        : `${n}개 선택 · 복사 또는 이동`;
}
function refreshPresetSelects() {
    const opts = presetOptionsHtml();
    for (const id of ['ptm-src', 'ptm-dst']) {
        const sel = document.getElementById(id); if (!sel) continue;
        const prev = sel.value;
        sel.innerHTML = opts;
        sel.value = [...sel.options].some(o => o.value === prev) ? prev : '';
    }
    mover.src = document.getElementById('ptm-src')?.value || '';
    mover.dst = document.getElementById('ptm-dst')?.value || '';
}
function resetMoverSelection() {
    mover.picked.clear(); mover.slot = -1;
    const cb = document.getElementById('ptm-make-group'); if (cb) cb.checked = false;
    const gn = document.getElementById('ptm-gname'); if (gn) { gn.value = ''; gn.classList.add('ptm-hidden'); }
    renderSrcList(); renderDstList(); updateMoverButtons();
}
function syncCurrentPresetFrom(name, preset) {
    if (name !== currentPreset()) return;
    oai().prompts = preset.prompts;
    oai().prompt_order = preset.prompt_order;
}
function pushGroup(pn, name, ids) {
    const gs = groupsFor(pn);
    let fn = name, c = 1;
    while (gs.some(g => g.name === fn)) fn = `${name} (${c++})`;
    gs.push({ id: uid(), name: fn, state: 'neutral', showInPopup: false, toggles: ids.map(id => ({ target: id, behavior: 'direct', override: null })) });
    save();
    return fn;
}

async function performOperation(isMove) {
    const n = mover.picked.size;
    if (!mover.src || !mover.dst || !n || mover.slot < 0) return;
    const makeGroup = document.getElementById('ptm-make-group')?.checked;
    const groupName = document.getElementById('ptm-gname')?.value.trim();
    if (makeGroup && !groupName) { toastr.warning('그룹 이름을 입력해주세요'); document.getElementById('ptm-gname')?.focus(); return; }
    if (mover.src === mover.dst) { if (isMove) await performSamePresetMove(n, makeGroup, groupName); return; }

    const names = presetNames(), list = presetList();
    const srcIdx = names[mover.src], dstIdx = names[mover.dst];
    const selected = [...mover.picked].sort((a, b) => a - b).map(i => mover.srcItems[i]).filter(Boolean);
    const tp = structuredClone(list[dstIdx]);
    tp.prompts ??= []; tp.prompt_order ??= [];
    const existingIds = new Set(tp.prompts.map(p => p.identifier)), newIds = [];
    const go = tp.prompt_order.find(o => String(o.character_id) === String(GLOBAL_DUMMY_ID));
    let insertAt = 0;
    if (go?.order && mover.slot > 0) {
        const beforeId = mover.dstItems[mover.slot - 1]?.identifier;
        const raw = beforeId ? go.order.findIndex(e => e.identifier === beforeId) : -1;
        insertAt = raw >= 0 ? raw + 1 : go.order.length;
    }
    selected.forEach((entry, offset) => {
        const pd = structuredClone(entry.prompt);
        let id = pd.identifier;
        if (existingIds.has(id)) {
            let c = 1; const base = id.replace(/_\d+$/, '');
            while (existingIds.has(`${base}_${c}`)) c++;
            id = `${base}_${c}`; pd.identifier = id; pd.name = `${pd.name || entry.identifier} (${c})`;
        }
        existingIds.add(id); newIds.push(id); tp.prompts.push(pd);
        if (go?.order) go.order.splice(insertAt + offset, 0, { identifier: id, enabled: true });
        else tp.prompt_order.push({ character_id: GLOBAL_DUMMY_ID, order: [{ identifier: id, enabled: true }] });
        for (const oe of tp.prompt_order) if (String(oe.character_id) !== String(GLOBAL_DUMMY_ID) && oe.order) oe.order.push({ identifier: id, enabled: true });
    });
    try {
        await savePreset(mover.dst, tp); list[dstIdx] = tp;
        if (isMove) {
            const sp = structuredClone(list[srcIdx]), rem = new Set(selected.map(e => e.identifier));
            sp.prompts = (sp.prompts || []).filter(p => !rem.has(p.identifier));
            for (const o of sp.prompt_order || []) if (o.order) o.order = o.order.filter(e => !rem.has(e.identifier));
            await savePreset(mover.src, sp); list[srcIdx] = sp;
            syncCurrentPresetFrom(mover.src, sp);
        }
        syncCurrentPresetFrom(mover.dst, tp);
        const verb = isMove ? '이동' : '복사';
        if (makeGroup) toastr.success(`${n}개 ${verb} 완료 + 그룹 "${pushGroup(mover.dst, groupName, newIds)}" 생성`);
        else toastr.success(`${n}개 ${verb} 완료`);
        resetMoverSelection();
        try { OM.promptManager?.render(); } catch (e) { console.warn(LOG, e); }
        refreshAll();
    } catch (err) { console.error(LOG, err); toastr.error('실패: ' + err.message); }
}

async function performSamePresetMove(n, makeGroup, groupName) {
    const names = presetNames(), list = presetList();
    const srcIdx = names[mover.src];
    const selected = [...mover.picked].sort((a, b) => a - b).map(i => mover.srcItems[i]).filter(Boolean);
    const selectedSet = new Set(selected.map(e => e.identifier));
    const sp = structuredClone(list[srcIdx]);

    for (const oe of sp.prompt_order || []) {
        if (!oe.order) continue;
        const isGlobal = String(oe.character_id) === String(GLOBAL_DUMMY_ID);
        const filtered = oe.order.filter(e => !selectedSet.has(e.identifier));
        let pos = 0;
        if (isGlobal) {
            for (let vi = mover.slot - 1; vi >= 0; vi--) {
                const id = mover.srcItems[vi]?.identifier;
                if (id && !selectedSet.has(id)) { const idx = filtered.findIndex(e => e.identifier === id); pos = idx >= 0 ? idx + 1 : filtered.length; break; }
            }
        } else {
            let removedBefore = 0;
            for (let i = 0; i < mover.slot && i < oe.order.length; i++) if (selectedSet.has(oe.order[i].identifier)) removedBefore++;
            pos = Math.max(0, Math.min(mover.slot - removedBefore, filtered.length));
        }
        filtered.splice(pos, 0, ...selected.map(e => ({ identifier: e.identifier, enabled: isGlobal ? e.enabled : true })));
        oe.order = filtered;
    }
    try {
        await savePreset(mover.src, sp);
        list[srcIdx] = sp;
        syncCurrentPresetFrom(mover.src, sp);
        if (makeGroup) toastr.success(`${n}개 순서 변경 완료 + 그룹 "${pushGroup(mover.src, groupName, selected.map(e => e.identifier))}" 생성`);
        else toastr.success(`${n}개 순서 변경 완료`);
        resetMoverSelection();
        try { OM.promptManager?.render(); } catch (e) { console.warn(LOG, e); }
        refreshAll();
    } catch (err) { console.error(LOG, err); toastr.error('실패: ' + err.message); }
}

function wireMover(root) {
    root.querySelector('.inline-drawer-toggle')?.addEventListener('click', () => {
        setTimeout(() => { refreshPresetSelects(); renderSrcList(); renderDstList(); updateMoverButtons(); }, 0);
    });
    root.querySelector('#ptm-src').addEventListener('change', e => { mover.src = e.target.value; mover.picked.clear(); renderSrcList(); updateMoverButtons(); });
    root.querySelector('#ptm-dst').addEventListener('change', e => { mover.dst = e.target.value; mover.slot = -1; renderDstList(); updateMoverButtons(); });
    root.querySelector('#ptm-src-list').addEventListener('change', e => {
        const cb = e.target.closest('.ptm-chk'); if (!cb) return;
        const i = +cb.dataset.i;
        cb.checked ? mover.picked.add(i) : mover.picked.delete(i);
        cb.closest('.ptm-item').classList.toggle('ptm-chked', cb.checked);
        updateMoverButtons();
    });
    root.querySelector('#ptm-dst-list').addEventListener('click', e => {
        const s = e.target.closest('.ptm-slot'); if (!s) return;
        mover.slot = +s.dataset.slot; renderDstList(); updateMoverButtons();
    });
    root.querySelector('#ptm-all').addEventListener('click', () => { mover.srcItems.forEach((_, i) => mover.picked.add(i)); renderSrcList(); updateMoverButtons(); });
    root.querySelector('#ptm-none').addEventListener('click', () => { mover.picked.clear(); renderSrcList(); updateMoverButtons(); });
    root.querySelector('#ptm-range').addEventListener('click', () => {
        if (mover.picked.size < 2) { toastr.warning('시작과 끝 항목 2개를 선택하세요'); return; }
        const s = [...mover.picked].sort((a, b) => a - b);
        for (let i = s[0]; i <= s[s.length - 1]; i++) mover.picked.add(i);
        renderSrcList(); updateMoverButtons();
    });
    root.querySelector('#ptm-make-group').addEventListener('change', e => {
        const gn = root.querySelector('#ptm-gname');
        gn.classList.toggle('ptm-hidden', !e.target.checked);
        if (e.target.checked) gn.focus();
    });
    root.querySelector('#ptm-copy').addEventListener('click', () => performOperation(false));
    root.querySelector('#ptm-move').addEventListener('click', () => performOperation(true));
    refreshPresetSelects(); updateMoverButtons();
}

// ══════════════════════════════════════════
// E. TG drawer shell
// ══════════════════════════════════════════

function buildTGDrawer() {
    const el = document.createElement('div');
    el.id = 'ptm-tg-drawer';
    el.innerHTML = `
    <div class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header">
            <b>토글 그룹 관리</b>
            <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content">
            <label class="ptm-switch-row">
                <input type="checkbox" id="ptm-ppc-enable">
                <span class="ptm-switch-icon">${fa('plug')}</span>
                <span>채팅창 빠른 전환 버튼</span>
            </label>
            <div id="ptm-tg-area"><div class="ptm-ph">로딩 중…</div></div>
            <div class="ptm-tg-foot">
                <button class="ptm-sm ptm-grow1" id="ptm-add-group">${fa('plus')} 그룹 추가</button>
                <button class="ptm-sm" id="ptm-reorder-btn" title="그룹 순서 변경">${fa('arrow-down-up-across-line')}</button>
            </div>
        </div>
    </div>`;
    return el;
}

function wireTG(root) {
    const area = root.querySelector('#ptm-tg-area');
    area.addEventListener('click', onTGClick);
    wireTGReorder(area);

    root.querySelector('.inline-drawer-toggle')?.addEventListener('click', () => setTimeout(renderTG, 0));

    const en = root.querySelector('#ptm-ppc-enable');
    en.checked = store().ppcEnabled ?? true;
    en.addEventListener('change', () => { store().ppcEnabled = en.checked; save(); updateBtnVisibility(); });

    root.querySelector('#ptm-add-group').addEventListener('click', async () => {
        const pn = currentPreset(); if (!pn) { toastr.warning('프리셋을 먼저 선택하세요'); return; }
        const name = await callGenericPopup('새 그룹 이름:', POPUP_TYPE.INPUT, '');
        if (typeof name !== 'string' || !name.trim()) return;
        const gs = groupsFor(pn);
        if (gs.some(g => g.name === name.trim())) { toastr.warning('같은 이름이 이미 있습니다'); return; }
        gs.push({ id: uid(), name: name.trim(), state: 'neutral', showInPopup: false, toggles: [] });
        save(); refreshAll();
    });
    root.querySelector('#ptm-reorder-btn').addEventListener('click', e => {
        groupReorderMode = !groupReorderMode;
        if (groupReorderMode) toggleReorderGid = null;
        e.currentTarget.classList.toggle('ptm-active', groupReorderMode);
        e.currentTarget.innerHTML = groupReorderMode ? fa('check') : fa('arrow-down-up-across-line');
        renderTG();
    });
}

// ══════════════════════════════════════════
// F. Connection profile / model / preset helpers
// ══════════════════════════════════════════

const cmSettings = () => extension_settings?.connectionManager;
const cmAvailable = () => !!document.getElementById('connection_profiles') && Array.isArray(cmSettings()?.profiles);
function currentProfile() {
    const c = cmSettings();
    return c?.profiles?.find(p => p.id === c.selectedProfile) || null;
}
async function selectProfile(id) {
    const sel = document.getElementById('connection_profiles');
    if (!sel) throw new Error('Connection Manager를 찾을 수 없습니다');
    const done = new Promise(res => {
        eventSource.once(event_types.CONNECTION_PROFILE_LOADED, res);
        setTimeout(res, 20000);
    });
    sel.value = id;
    sel.dispatchEvent(new Event('change'));
    await done;
}

// Same table SillyTavern's /model command uses (slash-commands.js getModelOptions)
const MODEL_CONTROLS = {
    openai: {
        openai: 'model_openai_select', claude: 'model_claude_select', openrouter: 'model_openrouter_select',
        ai21: 'model_ai21_select', makersuite: 'model_google_select', vertexai: 'model_vertexai_select',
        mistralai: 'model_mistralai_select', custom: 'custom_model_id', cohere: 'model_cohere_select',
        perplexity: 'model_perplexity_select', groq: 'model_groq_select', chutes: 'model_chutes_select',
        siliconflow: 'model_siliconflow_select', minimax: 'model_minimax_select', electronhub: 'model_electronhub_select',
        nanogpt: 'model_nanogpt_select', deepseek: 'model_deepseek_select', aimlapi: 'model_aimlapi_select',
        xai: 'model_xai_select', pollinations: 'model_pollinations_select', moonshot: 'model_moonshot_select',
        fireworks: 'model_fireworks_select', cometapi: 'model_cometapi_select', zai: 'model_zai_select',
        workers_ai: 'model_workers_ai_select',
    },
    textgenerationwebui: {
        generic: 'generic_model_textgenerationwebui', ooba: 'custom_model_textgenerationwebui', togetherai: 'model_togetherai_select',
        openrouter: 'openrouter_model', infermaticai: 'model_infermaticai_select', dreamgen: 'model_dreamgen_select',
        mancer: 'mancer_model', vllm: 'vllm_model', aphrodite: 'aphrodite_model', ollama: 'ollama_model',
        tabby: 'tabby_model', llamacpp: 'llamacpp_model', featherless: 'featherless_model',
    },
    novel: { '': 'model_novel_select' },
};
function modelControl() {
    const c = ctx();
    const api = c.mainApi;
    const sub = api === 'openai' ? c.chatCompletionSettings?.chat_completion_source
        : api === 'textgenerationwebui' ? c.textCompletionSettings?.type : '';
    const id = MODEL_CONTROLS[api]?.[sub ?? ''];
    const el = id ? document.getElementById(id) : null;
    return (el instanceof HTMLSelectElement || el instanceof HTMLInputElement) ? el : null;
}
function modelInfo() {
    const el = modelControl();
    if (!el) return null;
    const value = el.value || '';
    let label = value;
    if (el instanceof HTMLSelectElement) label = el.selectedOptions[0]?.textContent?.trim() || value;
    return { el, value, label, isInput: el instanceof HTMLInputElement };
}
/** @returns {{label: string|null, items: {value: string, label: string}[]}[]} */
function modelSections(el) {
    const seen = new Set();
    const opt = o => {
        if (!o.value || seen.has(o.value)) return null;
        seen.add(o.value);
        return { value: o.value, label: o.textContent.trim() || o.value };
    };
    if (el instanceof HTMLInputElement) {
        const items = [opt({ value: el.value, textContent: el.value }), ...[...(el.list?.options || [])].map(opt)].filter(Boolean);
        return [{ label: null, items }];
    }
    const sections = [];
    let loose = null;
    for (const child of el.children) {
        if (child instanceof HTMLOptGroupElement) {
            const items = [...child.children].map(opt).filter(Boolean);
            if (items.length) sections.push({ label: child.label, items });
            loose = null;
        } else if (child instanceof HTMLOptionElement) {
            const it = opt(child);
            if (!it) continue;
            if (!loose) { loose = { label: null, items: [] }; sections.push(loose); }
            loose.items.push(it);
        }
    }
    return sections;
}
function setModel(value) {
    const el = modelControl();
    if (!el) return;
    el.value = value;
    $(el).trigger(el instanceof HTMLInputElement ? 'input' : 'change');
}
/** Fields where what's in use differs from the selected profile (only when the profile is for this API) */
function profileDiff() {
    const p = currentProfile();
    if (!p) return [];
    if ((p.mode === 'cc') !== (ctx().mainApi === 'openai')) return [];
    const ex = Array.isArray(p.exclude) ? p.exclude : [];
    const out = [];
    const model = modelInfo()?.value;
    if (model && !ex.includes('model') && (p.model ?? '') !== model) out.push({ key: 'model', label: '모델', value: model });
    const preset = presetInfo()?.current;
    if (preset && !ex.includes('preset') && (p.preset ?? '') !== preset) out.push({ key: 'preset', label: '프리셋', value: preset });
    return out;
}
async function saveToProfile() {
    const p = currentProfile(), diff = profileDiff();
    if (!p || !diff.length) return;
    const old = structuredClone(p);
    for (const d of diff) p[d.key] = d.value;
    save();
    try { await eventSource.emit(event_types.CONNECTION_PROFILE_UPDATED, old, p); } catch (e) { console.warn(LOG, e); }
    toastr.success(`"${p.name}" 프로필에 ${diff.map(d => d.label).join('·')}을 저장했어요`);
}

function presetMgr() {
    try { return ctx().getPresetManager?.() || null; } catch { return null; }
}
function presetInfo() {
    const pm = presetMgr();
    if (!pm) return null;
    return { apiId: pm.apiId, current: pm.getSelectedPresetName(), all: pm.getAllPresets().filter(Boolean) };
}
async function selectPresetByName(name) {
    const pm = presetMgr();
    const value = pm?.findPreset(name);
    if (value === undefined || value === null) throw new Error('프리셋을 찾을 수 없습니다');
    await pm.selectPreset(value);
}

// Favorites
function favList(kind, apiId) {
    const f = store().favorites;
    if (kind === 'profile') return f.profiles;
    return (f.presets[apiId] ??= []);
}
function toggleFav(kind, key, apiId) {
    const list = favList(kind, apiId);
    const i = list.indexOf(key);
    i >= 0 ? list.splice(i, 1) : list.push(key);
    save();
}

// ══════════════════════════════════════════
// G. Chat popup
// ══════════════════════════════════════════

const Pop = { el: null, btn: null, open: false, view: 'main', gid: null, query: '', busy: false };

function ensurePop() {
    if (Pop.el) return Pop.el;
    const el = document.createElement('div');
    el.id = 'pqm-pop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '빠른 전환');
    el.hidden = true;
    el.addEventListener('click', onPopClick);
    el.addEventListener('input', onPopInput);
    el.addEventListener('keydown', e => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.target.classList?.contains('pqm-custom-model')) {
            if (e.key === 'Enter') { e.preventDefault(); el.querySelector('[data-act="custom-model-apply"]')?.click(); }
            return;
        }
        // div items acting as buttons
        if (e.target.matches?.('.pqm-item[data-act]')) { e.preventDefault(); e.target.click(); }
    });
    document.body.appendChild(el);
    Pop.el = el;
    return el;
}

function openPop() {
    ensurePop();
    Pop.open = true; Pop.view = 'main'; Pop.query = '';
    Pop.el.hidden = false;
    Pop.btn?.classList.add('pqm-btn-active');
    renderPop();
}
function closePop() {
    if (!Pop.el) return;
    Pop.open = false; Pop.view = 'main';
    Pop.el.hidden = true;
    Pop.btn?.classList.remove('pqm-btn-active');
}
function goView(view, gid = null) {
    Pop.view = view; Pop.gid = gid; Pop.query = '';
    renderPop();
    if (view === 'model') {
        // Scroll current model into view in long lists
        requestAnimationFrame(() => Pop.el.querySelector('.pqm-item.pqm-cur')?.scrollIntoView({ block: 'center' }));
    }
}

function positionPop() {
    const el = Pop.el, btn = Pop.btn;
    if (!el || el.hidden) return;
    const vv = window.visualViewport;
    const vw = vv?.width ?? window.innerWidth;
    const vh = vv?.height ?? window.innerHeight;
    const r = btn && btn.offsetParent ? btn.getBoundingClientRect() : { top: vh - 60, left: 8, width: 0 };
    // Stay below ST's top bar and above the button; long lists scroll inside
    const topBar = document.getElementById('top-settings-holder') || document.getElementById('top-bar');
    const minTop = Math.max(8, (topBar?.getBoundingClientRect().bottom ?? 0) + 6);
    const room = r.top - 8 - minTop;
    // Profile/preset/model lists stay short (about a third of the room) so the thumb doesn't travel far
    const isList = Pop.view === 'profile' || Pop.view === 'preset' || Pop.view === 'model';
    el.style.maxHeight = Math.max(180, isList ? Math.min(room, Math.max(220, room / 3)) : room) + 'px';
    const w = el.offsetWidth, h = el.offsetHeight;
    // Centre over the button (as in v1), clamped to the screen
    const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, vw - w - 8));
    let top = r.top - h - 8;
    if (top < minTop) top = minTop;
    el.style.left = left + 'px';
    el.style.top  = top + 'px';
}

function renderPop() {
    if (!Pop.open) return;
    const el = ensurePop();
    el.classList.toggle('pqm-busy', Pop.busy);
    switch (Pop.view) {
        case 'profile': el.innerHTML = viewProfiles(); break;
        case 'preset':  el.innerHTML = viewPresets(); break;
        case 'model':   el.innerHTML = viewModels(); break;
        case 'group':   el.innerHTML = viewGroup(); break;
        default:        el.innerHTML = viewMain();
    }
    positionPop();
}

const backHead = title => `
    <div class="pqm-head">
        <button class="pqm-iconbtn" data-act="back" aria-label="뒤로">${fa('chevron-left')}</button>
        <span class="pqm-title">${title}</span>
    </div>`;

function viewMain() {
    const ui = store().ui;
    const hasCM = cmAvailable();
    const prof = hasCM ? currentProfile() : null;
    const info = ui.showModel ? modelInfo() : null;
    const pi = presetInfo();
    const diff = hasCM ? profileDiff() : [];
    const savePill = diff.length
        ? `<button class="pqm-savepill" data-act="profile-save" title="지금 ${esc(diff.map(d => d.label).join('·'))}을 연결 프로필에 저장">프로필에 저장</button>`
        : '';

    let html = '<div class="pqm-main">';
    html += `
        <div class="pqm-rowwrap">
            <button class="pqm-row" data-act="go" data-view="profile" ${hasCM ? '' : 'disabled'} title="연결 프로필 바꾸기">
                <span class="pqm-ic">${ICON.profile}</span>
                <span class="pqm-nm">${hasCM ? esc(prof?.name ?? '프로필 없음') : 'Connection Manager 꺼짐'}</span>
                <span class="pqm-caret">${fa('chevron-down')}</span>
            </button>
            <button class="pqm-iconbtn pqm-model-toggle" data-act="model-toggle" aria-pressed="${!!ui.showModel}" title="사용 중인 모델 보기">${ICON.model}</button>
        </div>`;
    if (ui.showModel) {
        html += info
            ? `<div class="pqm-modelline">
                    <button class="pqm-row pqm-row-sm" data-act="go" data-view="model" title="모델 바꾸기">
                        <span class="pqm-nm">${esc(info.label || '모델 없음')}</span>
                        <span class="pqm-caret">${fa('chevron-down')}</span>
                    </button>
                    ${savePill}
               </div>`
            : `<div class="pqm-modelline"><span class="pqm-muted pqm-fill">이 API는 여기서 모델을 바꿀 수 없어요</span>${savePill}</div>`;
    } else if (savePill) {
        html += `<div class="pqm-modelline"><span class="pqm-muted pqm-fill">${esc(diff.map(d => d.label).join('·'))} 바뀜</span>${savePill}</div>`;
    }
    html += `
        <button class="pqm-row" data-act="go" data-view="preset" ${pi ? '' : 'disabled'} title="프리셋 바꾸기">
            <span class="pqm-ic">${ICON.preset}</span>
            <span class="pqm-nm">${esc(pi?.current || '—')}</span>
            <span class="pqm-caret">${fa('chevron-down')}</span>
        </button>`;

    const pn = currentPreset();
    if (ctx().mainApi === 'openai' && pn) {
        const pinned = groupsFor(pn).filter(g => g.showInPopup);
        html += `<div class="pqm-sep"></div>
            <button class="pqm-grphead" data-act="groups-toggle" aria-expanded="${!!ui.groupsOpen}">
                <span>토글 그룹</span>${fa(ui.groupsOpen ? 'chevron-down' : 'chevron-right')}
            </button>`;
        if (ui.groupsOpen) {
            html += pinned.length
                ? pinned.map(g => `
                    <div class="pqm-grow">
                        <button class="pqm-state pqm-state-${g.state}" data-act="grp-state" data-gid="${g.id}">${STATE_LABEL[g.state]}</button>
                        <button class="pqm-gname" data-act="grp-open" data-gid="${g.id}" title="${esc(g.name)}">${esc(g.name)}</button>
                    </div>`).join('')
                : `<div class="pqm-muted pqm-pad">설정의 ${fa('thumbtack')} 버튼으로 여기에 표시할 그룹을 고르세요</div>`;
        }
    }
    return html + '</div>';
}

function listItems(items, { kind, apiId, current, fav }) {
    return items.map(it => {
        const isCur = it.key === current;
        const isFav = fav && favList(kind, apiId).includes(it.key);
        return `
        <div class="pqm-item${isCur ? ' pqm-cur' : ''}" data-act="pick" data-key="${esc(it.key)}" role="button" tabindex="0">
            <span class="pqm-chk">${isCur ? fa('check') : ''}</span>
            <span class="pqm-nm" title="${esc(it.label)}">${esc(it.label)}</span>
            ${fav ? `<button class="pqm-fav${isFav ? ' pqm-fav-on' : ''}" data-act="fav" data-key="${esc(it.key)}" aria-label="즐겨찾기" aria-pressed="${!!isFav}">${isFav ? ICON.starOn : ICON.starOff}</button>` : ''}
        </div>`;
    }).join('');
}
function favSplit(items, kind, apiId, opts) {
    const favs = favList(kind, apiId);
    const top = favs.map(k => items.find(i => i.key === k)).filter(Boolean);
    const rest = items.filter(i => !favs.includes(i.key));
    let html = '';
    if (top.length) html += `<div class="pqm-sec">즐겨찾기</div>${listItems(top, opts)}`;
    if (rest.length) html += `${top.length ? '<div class="pqm-sec">전체</div>' : ''}${listItems(rest, opts)}`;
    return html || '<div class="pqm-muted pqm-pad">항목이 없어요</div>';
}

function viewProfiles() {
    const c = cmSettings();
    const items = [...(c?.profiles || [])].sort((a, b) => byName(a.name, b.name)).map(p => ({ key: p.id, label: p.name }));
    return backHead('연결 프로필') + `<div class="pqm-body">${favSplit(items, 'profile', null, { kind: 'profile', apiId: null, current: c?.selectedProfile, fav: true })}</div>`;
}
function viewPresets() {
    const pi = presetInfo();
    if (!pi) return backHead('프리셋') + '<div class="pqm-muted pqm-pad">프리셋을 찾을 수 없어요</div>';
    const items = pi.all.map(n => ({ key: n, label: n }));
    return backHead('프리셋') + `<div class="pqm-body">${favSplit(items, 'preset', pi.apiId, { kind: 'preset', apiId: pi.apiId, current: pi.current, fav: true })}</div>`;
}
function modelBodyHtml(info) {
    const q = Pop.query.trim().toLowerCase();
    const sections = modelSections(info.el);
    let html = '';
    for (const s of sections) {
        const items = s.items.filter(i => !q || i.label.toLowerCase().includes(q) || i.value.toLowerCase().includes(q))
            .map(i => ({ key: i.value, label: i.label }));
        if (!items.length) continue;
        if (s.label) html += `<div class="pqm-sec">${esc(s.label)}</div>`;
        html += listItems(items, { current: info.value, fav: false });
    }
    return html || '<div class="pqm-muted pqm-pad">결과 없음</div>';
}
function viewModels() {
    const info = modelInfo();
    if (!info) return backHead('모델') + '<div class="pqm-muted pqm-pad">이 API는 여기서 모델을 바꿀 수 없어요</div>';
    const total = modelSections(info.el).reduce((n, s) => n + s.items.length, 0);
    let html = backHead('모델');
    if (info.isInput) {
        html += `<div class="pqm-search">
            <input type="text" class="pqm-custom-model" value="${esc(info.value)}" placeholder="모델 ID" autocomplete="off" aria-label="모델 ID">
            <button class="pqm-savepill" data-act="custom-model-apply">적용</button></div>`;
    } else if (total > 8) {
        html += `<label class="pqm-search">${fa('magnifying-glass')}<input type="search" class="pqm-q" value="${esc(Pop.query)}" placeholder="모델 검색" autocomplete="off" aria-label="모델 검색"></label>`;
    }
    return html + `<div class="pqm-body pqm-model-body">${modelBodyHtml(info)}</div>`;
}
function viewGroup() {
    const pn = currentPreset();
    const g = findGroup(pn, Pop.gid);
    if (!g) return backHead('그룹') + '<div class="pqm-muted pqm-pad">그룹을 찾을 수 없어요</div>';
    const st = readPromptState();
    const rows = g.toggles.map((t, ti) => {
        const on = st.enabled.get(t.target) ?? effectiveOn(g, t, st.enabled);
        const ovr = t.override ?? null;
        const name = st.names.get(t.target) ?? '';
        return `
        <div class="pqm-trow">
            <span class="pqm-pill pqm-pill-${on ? 'on' : 'off'}">${on ? 'On' : 'Off'}</span>
            <button class="pqm-chip pqm-ovr-${ovr === null ? 'lock' : ovr ? 'on' : 'off'}" data-act="sub-ovr" data-ti="${ti}">${ovr === null ? '고정' : ovr ? 'On' : 'Off'}</button>
            <span class="pqm-nm" title="${esc(name)}">${esc(name)}</span>
            <button class="pqm-chip pqm-bsel-${t.behavior === 'direct' ? 'dir' : 'inv'}" data-act="sub-bsel" data-ti="${ti}">${t.behavior === 'direct' ? '동일' : '반전'}</button>
        </div>`;
    }).join('');
    return `
    <div class="pqm-head">
        <button class="pqm-iconbtn" data-act="back" aria-label="뒤로">${fa('chevron-left')}</button>
        <button class="pqm-state pqm-state-${g.state}" data-act="grp-state" data-gid="${g.id}">${STATE_LABEL[g.state]}</button>
        <span class="pqm-title" title="${esc(g.name)}">${esc(g.name)}</span>
    </div>
    <div class="pqm-body">${rows || '<div class="pqm-muted pqm-pad">토글 없음</div>'}</div>`;
}

async function runBusy(fn) {
    if (Pop.busy) return;
    Pop.busy = true; renderPop();
    try { await fn(); }
    catch (e) { console.error(LOG, e); toastr.error(e.message || '실패했어요'); }
    finally { Pop.busy = false; Pop.view = 'main'; renderPop(); }
}

function onPopClick(e) {
    e.stopPropagation();
    const t = e.target.closest('[data-act]');
    if (!t || t.disabled || Pop.busy) return;
    const act = t.dataset.act;
    const ui = store().ui;
    switch (act) {
        case 'go':   goView(t.dataset.view); break;
        case 'back': goView('main'); break;
        case 'model-toggle': ui.showModel = !ui.showModel; save(); renderPop(); break;
        case 'profile-save': saveToProfile().then(renderPop); break;
        case 'groups-toggle': ui.groupsOpen = !ui.groupsOpen; save(); renderPop(); break;
        case 'grp-state': cycleGroupState(currentPreset(), t.dataset.gid); break;
        case 'grp-open':  goView('group', t.dataset.gid); break;
        case 'sub-ovr':   cycleOverride(currentPreset(), Pop.gid, +t.dataset.ti); break;
        case 'sub-bsel':  toggleBehavior(currentPreset(), Pop.gid, +t.dataset.ti); break;
        case 'fav': {
            const pi = Pop.view === 'preset' ? presetInfo() : null;
            toggleFav(Pop.view === 'profile' ? 'profile' : 'preset', t.dataset.key, pi?.apiId);
            const scroll = Pop.el.querySelector('.pqm-body')?.scrollTop ?? 0;
            renderPop();
            const body = Pop.el.querySelector('.pqm-body'); if (body) body.scrollTop = scroll;
            break;
        }
        case 'pick': {
            const key = t.dataset.key;
            if (Pop.view === 'profile') {
                if (key === cmSettings()?.selectedProfile) { goView('main'); break; }
                runBusy(() => selectProfile(key));
            } else if (Pop.view === 'preset') {
                if (key === presetInfo()?.current) { goView('main'); break; }
                runBusy(() => selectPresetByName(key));
            } else if (Pop.view === 'model') {
                setModel(key); goView('main');
            }
            break;
        }
        case 'custom-model-apply': {
            const v = Pop.el.querySelector('.pqm-custom-model')?.value.trim();
            if (v) { setModel(v); goView('main'); }
            break;
        }
    }
}
function onPopInput(e) {
    if (!e.target.classList.contains('pqm-q')) return;
    Pop.query = e.target.value;
    const info = modelInfo();
    const body = Pop.el.querySelector('.pqm-model-body');
    if (info && body) body.innerHTML = modelBodyHtml(info);
}

function updateBtnVisibility() {
    const on = store().ppcEnabled ?? true;
    if (Pop.btn) Pop.btn.style.display = on ? '' : 'none';
    if (!on) closePop();
}

function injectButton() {
    if (document.getElementById('pqm-plug-btn')) return;
    ensurePop();
    const btn = document.createElement('div');
    btn.id = 'pqm-plug-btn';
    btn.className = 'fa-solid fa-plug interactable';
    btn.title = '연결 프로필 · 프리셋 빠른 전환';
    btn.tabIndex = 0;
    btn.setAttribute('role', 'button');
    Pop.btn = btn;

    btn.addEventListener('click', e => { e.stopPropagation(); Pop.open ? closePop() : openPop(); });
    btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); btn.click(); } });

    const left = document.getElementById('leftSendForm');
    const ref  = document.getElementById('extensionsMenuButton');
    if (left && ref?.parentElement === left) ref.after(btn);
    else if (left) left.appendChild(btn);
    else document.getElementById('send_but')?.before(btn);

    // Close on outside tap; Esc steps back then closes
    document.addEventListener('pointerdown', e => {
        if (!Pop.open) return;
        if (Pop.el.contains(e.target) || btn.contains(e.target)) return;
        if (e.target.closest?.('.popup, #toast-container')) return;
        closePop();
    }, true);
    document.addEventListener('keydown', e => {
        if (!Pop.open || e.key !== 'Escape') return;
        if (document.querySelector('dialog.popup[open]')) return;
        if (Pop.view !== 'main') goView('main'); else closePop();
    });
    const reposition = () => Pop.open && requestAnimationFrame(positionPop);
    (window.visualViewport ?? window).addEventListener('resize', reposition);
    window.addEventListener('resize', reposition);

    updateBtnVisibility();
}

// ══════════════════════════════════════════
// H. Migration + events + mount
// ══════════════════════════════════════════

function migrate() {
    try {
        const s = store();
        let dirty = false;
        for (const groups of Object.values(s.presets)) {
            if (!Array.isArray(groups)) continue;
            for (const g of groups) {
                if (typeof g.isOn === 'boolean') { g.state = g.isOn ? 'on' : 'off'; delete g.isOn; dirty = true; }
                if (!g.state) { g.state = 'neutral'; dirty = true; }
                if (!g.id) { g.id = uid(); dirty = true; }
            }
        }
        if ('ppcTheme' in s) { delete s.ppcTheme; dirty = true; }

        const legacy = extension_settings['prompt-toggle-manager'];
        if (legacy?.presets && !s.migrationDone) {
            let count = 0;
            for (const [pn, groups] of Object.entries(legacy.presets)) {
                if (!Array.isArray(groups) || !groups.length) continue;
                const mine = groupsFor(pn), names = new Set(mine.map(g => g.name));
                for (const g of groups) {
                    if (names.has(g.name)) continue;
                    const ng = { ...g, id: uid(), state: typeof g.isOn === 'boolean' ? (g.isOn ? 'on' : 'off') : 'neutral' };
                    delete ng.isOn;
                    mine.push(ng); count++;
                }
            }
            s.migrationDone = true; dirty = true;
            if (count) toastr.success(`기존 확장에서 그룹 ${count}개를 가져왔어요`);
        }
        if (dirty) save();
    } catch (e) {
        console.warn(LOG, 'migration failed', e);
    }
}

/** Keep groups/favorites attached when a preset is renamed through ST's rename button */
function onPresetRenamed(ev) {
    const { apiId, oldName, newName } = ev || {};
    if (!oldName || !newName || oldName === newName) return;
    const s = store();
    let dirty = false;
    if (apiId === 'openai' && Array.isArray(s.presets[oldName]) && s.presets[oldName].length) {
        const dst = groupsFor(newName);
        dst.push(...s.presets[oldName]);
        delete s.presets[oldName];
        dirty = true;
    }
    const favs = s.favorites.presets[apiId];
    if (favs) {
        const i = favs.indexOf(oldName);
        if (i >= 0) { favs[i] = newName; dirty = true; }
    }
    if (dirty) { save(); refreshAll(); }
}

function setupEvents() {
    const on = (name, fn) => { if (name) eventSource.on(name, fn); };
    const t = event_types;

    on(t.OAI_PRESET_CHANGED_AFTER, () => { applyAllGroups(); refreshAll(); });
    on(t.SETTINGS_UPDATED, refreshIfChanged);
    on(t.PRESET_RENAMED_BEFORE, onPresetRenamed);
    on(t.PRESET_RENAMED, onPresetRenamed);

    const popRefresh = () => { if (Pop.open && !Pop.busy) renderPop(); };
    for (const name of [t.PRESET_CHANGED, t.MAIN_API_CHANGED, t.CONNECTION_PROFILE_LOADED, t.CONNECTION_PROFILE_UPDATED,
        t.CHATCOMPLETION_MODEL_CHANGED, t.CHATCOMPLETION_SOURCE_CHANGED, t.CHAT_CHANGED]) on(name, popRefresh);

    // Prompt manager toggle clicks: refresh right after ST handles the click (no polling)
    document.addEventListener('click', e => {
        if (e.target.closest?.('.prompt-manager-toggle-action')) setTimeout(refreshIfChanged, 0);
    });
}

function mount() {
    if (document.getElementById('ptm-tg-drawer')) return true;
    const target = document.querySelector('.range-block.m-b-1');
    if (!target) return false;
    const tg = buildTGDrawer(), mv = buildMoverDrawer();
    target.before(tg);
    tg.before(mv);
    wireMover(mv);
    wireTG(tg);
    refreshAll();
    return true;
}

jQuery(async () => {
    try {
        await initImports();
        migrate();
        setupEvents();
        if (!mount()) {
            let tries = 0;
            const timer = setInterval(() => { if (mount() || ++tries > 50) clearInterval(timer); }, 200);
        }
        eventSource.on(event_types.APP_READY, () => { injectButton(); applyAllGroups(); refreshAll(); });
        console.log(LOG, 'loaded');
    } catch (err) {
        console.error(LOG, 'failed to load', err);
    }
});

(() => {
  'use strict';

  // Keep command names in one place so they can be aligned with the Rust backend.
  const COMMANDS = {
    launch: 'launch_game',
    download: 'download_version',
    refreshVersions: 'get_versions',
    selectJava: 'select_java_path',
    selectGameDir: 'select_game_directory'
  };
  const STORAGE = { theme: 'figure-mc-theme', profiles: 'figure-mc-profiles', currentProfile: 'figure-mc-current-profile', version: 'figure-mc-version', java: 'figure-mc-java', gameDir: 'figure-mc-game-dir' };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const state = { filter: 'all', search: '', editProfileId: null, toastTimer: null, profiles: readJSON(STORAGE.profiles, [{ id: 'default-steve', name: 'Steve' }]), currentProfileId: localStorage.getItem(STORAGE.currentProfile) || 'default-steve', version: localStorage.getItem(STORAGE.version) || 'latest-release', java: localStorage.getItem(STORAGE.java) || '', gameDir: localStorage.getItem(STORAGE.gameDir) || '' };

  function readJSON(key, fallback) { try { const parsed = JSON.parse(localStorage.getItem(key)); return Array.isArray(parsed) ? parsed : fallback; } catch (_) { return fallback; } }
  function escapeHTML(value) { return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
  function invoke(command, args) { const api = window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke; if (!api) return Promise.reject(new Error('当前页面未连接 Tauri 后端')); return api(command, args); }
  function toast(message) { const node = $('#toast'); node.textContent = message; node.classList.add('show'); clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => node.classList.remove('show'), 2800); }
  function setStatus(message) { $('#status-message').textContent = message; }
  function currentProfile() { return state.profiles.find(profile => profile.id === state.currentProfileId) || state.profiles[0] || { name: 'Steve' }; }
  function selectedVersionLabel() { return state.version === 'latest-snapshot' ? '最新快照版' : state.version === 'latest-release' ? '最新正式版' : state.version; }
  function saveVersion(value) { state.version = value; localStorage.setItem(STORAGE.version, value); $('#version-select').value = value; $('#settings-version').value = value; setStatus(`已选择：${selectedVersionLabel()}`); }

  function setTheme(theme) {
    const effective = theme === 'system' ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
    document.body.dataset.theme = effective;
    localStorage.setItem(STORAGE.theme, theme);
    $('#theme-select').value = theme;
    $('#theme-icon').textContent = effective === 'dark' ? '☾' : '☼';
    document.querySelector('meta[name="theme-color"]').content = effective === 'dark' ? '#202020' : '#f3f3f3';
  }
  function getThemePreference() { return localStorage.getItem(STORAGE.theme) || 'system'; }
  function renderProfiles() {
    if (!state.profiles.length) state.profiles.push({ id: `profile-${Date.now()}`, name: 'Steve' });
    if (!state.profiles.some(profile => profile.id === state.currentProfileId)) state.currentProfileId = state.profiles[0].id;
    localStorage.setItem(STORAGE.profiles, JSON.stringify(state.profiles));
    localStorage.setItem(STORAGE.currentProfile, state.currentProfileId);
    const active = currentProfile();
    $('#sidebar-player').textContent = active.name;
    $('#home-player').innerHTML = `${escapeHTML(active.name)} <span class="select-chevron">⌄</span>`;
    $('#home-avatar').textContent = Array.from(active.name)[0]?.toUpperCase() || 'P';
    $('#profile-list').innerHTML = state.profiles.map(profile => `<div class="profile-row"><div class="avatar">${escapeHTML(Array.from(profile.name)[0]?.toUpperCase() || 'P')}</div><div class="profile-details"><strong>${escapeHTML(profile.name)}</strong><span>离线玩家档案</span></div><div class="profile-actions">${profile.id === state.currentProfileId ? '<span class="profile-current">当前使用</span>' : `<button class="button small-button" data-action="activate" data-id="${escapeHTML(profile.id)}">设为当前</button>`}<button class="button small-button" data-action="edit" data-id="${escapeHTML(profile.id)}">编辑</button>${state.profiles.length > 1 ? `<button class="button small-button" data-action="delete" data-id="${escapeHTML(profile.id)}">删除</button>` : ''}</div></div>`).join('');
  }
  function showView(name) {
    const view = $(`#view-${name}`); if (!view) return;
    $$('.view').forEach(item => item.classList.toggle('active', item === view));
    $$('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.view === name));
    const labels = { home: '主页', versions: '版本管理', profiles: '玩家档案', settings: '设置' };
    $('#page-title').textContent = labels[name] || '主页';
  }
  function filterVersions() {
    $$('.version-row').forEach(row => {
      const matchesKind = state.filter === 'all' || row.dataset.kind === state.filter;
      const matchesSearch = `${row.dataset.version} ${row.innerText}`.toLowerCase().includes(state.search.toLowerCase());
      row.classList.toggle('hidden', !(matchesKind && matchesSearch));
    });
  }
  async function pickFile(kind) {
    const dialog = window.__TAURI__ && window.__TAURI__.dialog;
    if (dialog && typeof dialog.open === 'function') {
      try { return await dialog.open({ directory: kind !== 'java', multiple: false, title: kind === 'java' ? '选择 Java 可执行文件' : '选择游戏目录' }); } catch (error) { console.error(error); }
    }
    const command = kind === 'java' ? COMMANDS.selectJava : COMMANDS.selectGameDir;
    try { return await invoke(command); } catch (error) { toast(error.message || '文件选择功能尚未连接到后端'); return null; }
  }
  async function chooseJava() {
    const path = await pickFile('java'); if (!path || typeof path !== 'string') return;
    state.java = path; localStorage.setItem(STORAGE.java, path);
    $('#java-summary').textContent = path.split(/[\\/]/).pop() || path;
    $('#settings-java').textContent = path;
    toast('Java 路径已更新');
  }
  async function chooseGameDir() {
    const path = await pickFile('directory'); if (!path || typeof path !== 'string') return;
    state.gameDir = path; localStorage.setItem(STORAGE.gameDir, path);
    $('#game-dir-label').textContent = path; toast('游戏目录已更新');
  }
  async function launchGame() {
    const button = $('#launch-button'); button.disabled = true; $('#launch-label').textContent = '正在启动…'; setStatus('正在连接游戏启动服务…');
    try {
      const args = { version: state.version, profile: currentProfile().name, javaPath: state.java || null, gameDirectory: state.gameDir || null };
      await invoke(COMMANDS.launch, args); toast('启动请求已发送'); setStatus('游戏启动请求已发送');
    } catch (error) { console.error(error); toast(error.message || '启动失败：请检查 Tauri 后端命令配置'); setStatus('启动服务暂不可用'); }
    finally { button.disabled = false; $('#launch-label').textContent = '启动游戏'; }
  }
  async function refreshVersions() {
    const button = $('#refresh-versions'); button.disabled = true;
    try {
      const versions = await invoke(COMMANDS.refreshVersions);
      if (Array.isArray(versions) && versions.length) {
        const list = $('#version-list');
        list.innerHTML = versions.map(item => {
          const id = typeof item === 'string' ? item : item.id || item.version;
          const type = typeof item === 'string' ? 'release' : (item.type || item.kind || 'release').toLowerCase();
          const kind = type.includes('snapshot') ? 'snapshot' : 'release';
          return `<div class="version-row" data-kind="${kind}" data-version="${escapeHTML(id)}"><div class="version-badge ${kind === 'release' ? 'release-badge' : 'snapshot-badge'}">${kind === 'release' ? 'R' : 'S'}</div><div class="version-info"><strong>${escapeHTML(id)}</strong><span>${kind === 'release' ? '正式版' : '快照版'}</span></div><span class="version-chip ${kind === 'snapshot' ? 'snapshot-chip' : ''}">${kind === 'release' ? '正式版' : '快照版'}</span><button class="button small-button version-select" data-version="${escapeHTML(id)}">选择</button></div>`;
        }).join('');
        filterVersions(); toast(`已加载 ${versions.length} 个版本`);
      } else toast('后端未返回版本列表');
    } catch (error) { console.error(error); toast('版本列表暂不可用，显示默认选项'); }
    finally { button.disabled = false; }
  }
  function openProfileDialog(profile = null) {
    state.editProfileId = profile ? profile.id : null;
    $('#profile-dialog-title').textContent = profile ? '编辑档案' : '添加档案';
    $('#profile-name').value = profile ? profile.name : '';
    $('#profile-dialog').showModal();
    setTimeout(() => $('#profile-name').focus(), 0);
  }

  $$('.nav-item').forEach(button => button.addEventListener('click', () => showView(button.dataset.view)));
  $$('[data-goto]').forEach(button => button.addEventListener('click', () => showView(button.dataset.goto)));
  $('#hero-manage').addEventListener('click', () => showView('versions'));
  $('#launch-button').addEventListener('click', launchGame);
  $('#refresh-versions').addEventListener('click', refreshVersions);
  $('#version-select').addEventListener('change', event => saveVersion(event.target.value));
  $('#settings-version').addEventListener('change', event => saveVersion(event.target.value));
  $$('.filter-pill').forEach(button => button.addEventListener('click', () => { state.filter = button.dataset.filter; $$('.filter-pill').forEach(pill => pill.classList.toggle('active', pill === button)); filterVersions(); }));
  $('#version-search').addEventListener('input', event => { state.search = event.target.value; filterVersions(); });
  $('#version-list').addEventListener('click', event => { const button = event.target.closest('[data-version]'); if (!button) return; saveVersion(button.dataset.version); toast(`已选择 ${selectedVersionLabel()}`); });
  $('#choose-java').addEventListener('click', chooseJava);
  $('#settings-choose-java').addEventListener('click', chooseJava);
  $('#choose-game-dir').addEventListener('click', chooseGameDir);
  $('#theme-toggle').addEventListener('click', () => setTheme(document.body.dataset.theme === 'dark' ? 'light' : 'dark'));
  $('#theme-select').addEventListener('change', event => setTheme(event.target.value));
  $('#add-profile').addEventListener('click', () => openProfileDialog());
  $('#home-player').addEventListener('click', () => showView('profiles'));
  $('#sidebar-profile').addEventListener('click', () => showView('profiles'));
  $('#profile-list').addEventListener('click', event => {
    const button = event.target.closest('[data-action]'); if (!button) return;
    const profile = state.profiles.find(item => item.id === button.dataset.id); if (!profile) return;
    if (button.dataset.action === 'activate') { state.currentProfileId = profile.id; renderProfiles(); toast(`已切换到 ${profile.name}`); }
    if (button.dataset.action === 'edit') openProfileDialog(profile);
    if (button.dataset.action === 'delete') { if (!window.confirm(`确定删除玩家档案“${profile.name}”吗？`)) return; state.profiles = state.profiles.filter(item => item.id !== profile.id); if (state.currentProfileId === profile.id) state.currentProfileId = state.profiles[0].id; renderProfiles(); toast('档案已删除'); }
  });
  $('#profile-form').addEventListener('submit', event => {
    event.preventDefault(); const name = $('#profile-name').value.trim();
    if (!name || name.length > 16) { toast('昵称长度需为 1–16 个字符'); return; }
    if (state.editProfileId) { const target = state.profiles.find(item => item.id === state.editProfileId); if (target) target.name = name; }
    else { const profile = { id: `profile-${Date.now()}`, name }; state.profiles.push(profile); state.currentProfileId = profile.id; }
    $('#profile-dialog').close(); renderProfiles(); toast('档案已保存');
  });
  $('#about-button').addEventListener('click', () => toast('方块启动器 · FIGURE MC 1.0.0'));

  $('#version-select').value = state.version;
  $('#settings-version').value = state.version;
  if (state.java) { $('#java-summary').textContent = state.java.split(/[\\/]/).pop() || state.java; $('#settings-java').textContent = state.java; }
  if (state.gameDir) $('#game-dir-label').textContent = state.gameDir;
  setTheme(getThemePreference()); renderProfiles();
  if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (getThemePreference() === 'system') setTheme('system'); });
})();

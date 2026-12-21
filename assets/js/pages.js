/*
 * 各页面的入口逻辑
 * ------------------------------------------------------------------
 * 页面通过 <body data-page="..."> 声明自己是谁，这个文件再调用 content.js
 * 读取 GitHub 内容并生成列表 / 详情。依赖加载顺序：
 *   config.js -> content.js -> site.js -> pages.js
 */
(function () {
  'use strict';

  var SC = window.SiteContent;
  if (!SC) return; // 没有加载 content.js 时直接退出（正常页面不会出现这种情况）

  var page = document.body.getAttribute('data-page') || '';
  var root = document.body.getAttribute('data-root') || '';
  var PLACEHOLDER_COVER = root + 'assets/img/cover-placeholder.svg';
  var ADMIN_URL = root + 'admin/index.html';

  function esc(value) {
    return SC.escapeHtml(value === null || value === undefined ? '' : value);
  }

  function byId(id) {
    return document.getElementById(id);
  }

  // 封面图加载失败时，由下面的全局 error 捕获监听替换成占位图。
  document.addEventListener('error', function (event) {
    var target = event.target;
    if (!target || target.tagName !== 'IMG') return;
    var fallback = target.getAttribute('data-fallback');
    if (!fallback) return;
    target.removeAttribute('data-fallback');
    target.setAttribute('src', fallback);
  }, true);

  // ------------------------------------------------------------------
  // 状态提示（加载中 / 待配置 / 空 / 出错）
  // ------------------------------------------------------------------

  function loadingBox(text) {
    return '<div class="state-box state-box--loading">' +
      '<span class="loading-mark" aria-hidden="true"></span>' +
      '<span>' + esc(text) + '</span></div>';
  }

  function setLoading(container, text) {
    if (!container) return;
    container.className = 'content-slot';
    container.innerHTML = loadingBox(text);
  }

  function stateBox(kind, kicker, title, messageHtml, actionsHtml) {
    return '<div class="state-box state-box--' + kind + '">' +
      (kicker ? '<p class="state-kicker">' + esc(kicker) + '</p>' : '') +
      '<h3 class="state-title">' + esc(title) + '</h3>' +
      '<p class="state-text">' + messageHtml + '</p>' +
      (actionsHtml ? '<div class="state-actions">' + actionsHtml + '</div>' : '') +
      '</div>';
  }

  function renderState(container, kind, kicker, title, messageHtml, actionsHtml) {
    if (!container) return;
    container.className = 'content-slot';
    container.innerHTML = stateBox(kind, kicker, title, messageHtml, actionsHtml);
  }

  function renderSetup(container) {
    renderState(
      container,
      'setup',
      '待配置',
      '还差一步：填写仓库信息',
      '打开 <code>assets/js/config.js</code>，把 <code>repo.owner</code> 和 <code>repo.name</code> 换成你的 GitHub 用户名和仓库名，保存后刷新本页。',
      ''
    );
  }

  function renderEmpty(container, collection) {
    var isNotes = collection === 'notes';
    renderState(
      container,
      'empty',
      '暂无内容',
      isNotes ? '还没有笔记' : '还没有项目',
      isNotes
        ? '登录后台新建第一篇笔记，发布后会自动出现在这里，不需要改任何代码。'
        : '登录后台新建第一个项目，发布后会自动出现在这里，不需要改任何代码。',
      '<a class="btn btn--primary btn--small" href="' + esc(ADMIN_URL) + '">' +
      (isNotes ? '去后台写笔记' : '去后台添加项目') + '</a>'
    );
  }

  function renderError(container, error, retry) {
    var code = error && error.code;
    var canRetry = typeof retry === 'function' && code !== 'not-found' && code !== 'config';

    var kicker = '读取失败';
    var title = '内容没能加载出来';
    if (code === 'rate-limit') {
      kicker = '稍后再试';
      title = 'GitHub 访问额度暂时用完了';
    } else if (code === 'repo') {
      kicker = '仓库连接失败';
      title = '找不到这个 GitHub 仓库';
    } else if (code === 'not-found') {
      kicker = '没有找到';
      title = '没有找到这篇内容';
    }

    renderState(
      container,
      'error',
      kicker,
      title,
      esc(SC.describeError(error)),
      canRetry ? '<button class="btn btn--outline btn--small" type="button" data-retry>重新读取</button>' : ''
    );

    if (canRetry) {
      var button = container.querySelector('[data-retry]');
      button.addEventListener('click', retry);
    }
  }

  // ------------------------------------------------------------------
  // 列表 / 卡片 HTML
  // ------------------------------------------------------------------

  function tagsHtml(tags) {
    if (!tags || !tags.length) return '';
    return '<div class="tag-list">' + tags.map(function (tag) {
      return '<span class="tag">' + esc(tag) + '</span>';
    }).join('') + '</div>';
  }

  function timeHtml(entry) {
    var datetime = entry.date ? ' datetime="' + esc(entry.date) + '"' : '';
    return '<time' + datetime + '>' + esc(entry.dateLabel || '日期未填写') + '</time>';
  }

  // 搜索用：把标题、正文、摘要、标签、作者拼成一段小写文本（正文是 Markdown 原文）
  function searchText(entry) {
    return [
      entry.title, entry.author, entry.excerpt, entry.content,
      (entry.tags || []).join(' '), '作者 ' + (entry.author || '')
    ].join(' ').toLowerCase();
  }

  function sortEntries(entries, order) {
    return entries.slice().sort(function (a, b) {
      if (a.timestamp === b.timestamp) return 0;
      return order === 'old' ? a.timestamp - b.timestamp : b.timestamp - a.timestamp;
    });
  }

  function tagListOf(entries) {
    var set = {};
    entries.forEach(function (e) {
      (e.tags || []).forEach(function (t) { set[t] = true; });
    });
    return Object.keys(set).sort(function (a, b) { return a.localeCompare(b, 'zh-Hans-CN'); });
  }

  // 渲染标签筛选按钮，选中后回调 onSelect(tag)
  function bindTagFilters(filterEl, tags, activeTag, onSelect) {
    if (!filterEl) return;
    filterEl.innerHTML = '<button class="filter-tag' + (!activeTag ? ' is-active' : '') + '" data-tag="">全部</button>' +
      tags.map(function (t) {
        return '<button class="filter-tag' + (activeTag === t ? ' is-active' : '') + '" data-tag="' + esc(t) + '">' + esc(t) + '</button>';
      }).join('');
    filterEl.querySelectorAll('.filter-tag').forEach(function (btn) {
      btn.addEventListener('click', function () {
        onSelect(btn.getAttribute('data-tag') || '');
      });
    });
  }

  function coverImage(entry, eager) {
    var src = entry.coverUrl || PLACEHOLDER_COVER;
    var alt = entry.coverUrl ? '封面：' + entry.title : '封面占位图';
    var html = '<img src="' + esc(src) + '" alt="' + esc(alt) + '" loading="' +
      (eager ? 'eager' : 'lazy') + '" decoding="async"';
    if (entry.coverUrl) html += ' data-fallback="' + esc(PLACEHOLDER_COVER) + '"';
    return html + '>';
  }

  function noteRowHtml(entry, index) {
    return '<a class="note-row" href="' + esc(entry.url) + '">' +
      '<span class="note-index" aria-hidden="true">' + String(index + 1).padStart(2, '0') + '</span>' +
      '<span class="note-row-main">' +
        '<span class="note-row-meta">' + timeHtml(entry) + tagsHtml(entry.tags) + '</span>' +
        '<span class="note-row-title">' + esc(entry.title) + '</span>' +
        (entry.excerpt ? '<span class="note-row-excerpt">' + esc(entry.excerpt) + '</span>' : '') +
      '</span>' +
      '<span class="note-row-arrow" aria-hidden="true">↗</span>' +
    '</a>';
  }

  function noteEntryHtml(entry) {
    var hasCover = Boolean(entry.coverUrl);
    return '<article class="note-entry' + (hasCover ? '' : ' note-entry--text') + '">' +
      '<a class="note-entry-link" href="' + esc(entry.url) + '">' +
        (hasCover ? '<div class="note-entry-cover">' + coverImage(entry, false) + '</div>' : '') +
        '<div class="note-entry-copy">' +
          '<div class="note-entry-meta">' + timeHtml(entry) + tagsHtml(entry.tags) + '</div>' +
          '<h2 class="note-entry-title">' + esc(entry.title) + '</h2>' +
          (entry.excerpt ? '<p class="note-entry-excerpt">' + esc(entry.excerpt) + '</p>' : '') +
          '<span class="card-more">阅读全文</span>' +
        '</div>' +
      '</a>' +
    '</article>';
  }

  function projectCardHtml(entry, headingTag) {
    var tag = headingTag === 'h2' ? 'h2' : 'h3';
    return '<article class="project-card">' +
      '<a class="project-card-link" href="' + esc(entry.url) + '">' +
        '<div class="project-cover">' + coverImage(entry, false) + '</div>' +
        '<div class="project-card-body">' +
          '<div class="project-meta"><span class="project-label">项目</span>' + timeHtml(entry) + '</div>' +
          '<' + tag + ' class="project-card-title">' + esc(entry.title) + '</' + tag + '>' +
          (entry.excerpt ? '<p class="project-card-excerpt">' + esc(entry.excerpt) + '</p>' : '') +
          '<span class="card-more">查看项目</span>' +
        '</div>' +
      '</a>' +
    '</article>';
  }

  // ------------------------------------------------------------------
  // 首页
  // ------------------------------------------------------------------

  function initHome() {
    var notesEl = byId('home-notes');
    var projectsEl = byId('home-projects');
    var homeConfig = (window.SITE_CONFIG && window.SITE_CONFIG.home) || {};
    var noteLimit = Math.max(1, parseInt(homeConfig.notes, 10) || 3);
    var projectLimit = Math.max(1, parseInt(homeConfig.projects, 10) || 2);

    function loadNotes() {
      if (!notesEl) return;
      if (!SC.repoReady()) {
        renderSetup(notesEl);
        return;
      }
      setLoading(notesEl, '正在读取最新笔记…');
      SC.loadCollection('notes').then(function (entries) {
        if (!entries.length) {
          renderEmpty(notesEl, 'notes');
          return;
        }
        notesEl.className = 'note-list';
        notesEl.innerHTML = entries.slice(0, noteLimit).map(noteRowHtml).join('');
      }).catch(function (error) {
        renderError(notesEl, error, loadNotes);
      });
    }

    function loadProjects() {
      if (!projectsEl) return;
      if (!SC.repoReady()) {
        renderSetup(projectsEl);
        return;
      }
      setLoading(projectsEl, '正在读取项目…');
      SC.loadCollection('projects').then(function (entries) {
        if (!entries.length) {
          renderEmpty(projectsEl, 'projects');
          return;
        }
        projectsEl.className = 'project-grid';
        projectsEl.innerHTML = entries.slice(0, projectLimit).map(function (entry) {
          return projectCardHtml(entry, 'h3');
        }).join('');
      }).catch(function (error) {
        renderError(projectsEl, error, loadProjects);
      });
    }

    loadNotes();
    loadProjects();
    renderSkills();
    renderResume();
    renderTimeline();
    renderGithubWidget();
  }

  // ------------------------------------------------------------------
  // 首页：技能区 / 简历按钮 / 时间线 / GitHub 动态
  // ------------------------------------------------------------------

  function renderSkills() {
    var section = byId('home-skills');
    var grid = byId('skills-grid');
    var skills = (window.SITE_CONFIG && window.SITE_CONFIG.skills) || [];
    if (!section || !grid || !Array.isArray(skills) || !skills.length) return;
    section.hidden = false;
    grid.innerHTML = skills.map(function (group) {
      if (!group || !group.title) return '';
      var items = Array.isArray(group.items) ? group.items.filter(Boolean) : [];
      var tags = items.map(function (it) {
        return '<span class="tag">' + esc(it) + '</span>';
      }).join('');
      return '<div class="skill-card">' +
        '<h3>' + esc(group.title) + '</h3>' +
        (group.detail ? '<p>' + esc(group.detail) + '</p>' : '') +
        (items.length ? '<div class="skill-tags">' + tags + '</div>' : '') +
      '</div>';
    }).join('');
  }

  function renderResume() {
    var section = byId('home-resume');
    var btn = byId('resume-btn');
    var pdf = (window.SITE_CONFIG && window.SITE_CONFIG.resumePdf) || '';
    if (!section || !btn || !pdf) return;
    var url = SC.resolveImageUrl(pdf, '');
    if (!url) return;
    section.hidden = false;
    btn.setAttribute('href', url);
  }

  function renderTimeline() {
    var section = byId('home-timeline');
    var list = byId('timeline-list');
    var items = (window.SITE_CONFIG && window.SITE_CONFIG.timeline) || [];
    if (!section || !list || !Array.isArray(items) || !items.length) return;
    section.hidden = false;
    list.innerHTML = items.map(function (it) {
      if (!it || !it.title) return '';
      return '<div class="timeline-item">' +
        (it.date ? '<span class="timeline-date">' + esc(it.date) + '</span>' : '') +
        '<h3>' + esc(it.title) + '</h3>' +
        (it.detail ? '<p>' + esc(it.detail) + '</p>' : '') +
      '</div>';
    }).join('');
  }

  function renderGithubWidget() {
    var section = byId('home-github');
    var box = byId('github-widget');
    var cfg = (window.SITE_CONFIG && window.SITE_CONFIG.githubWidget) || {};
    var profile = (window.SITE_CONFIG && window.SITE_CONFIG.profile) || {};
    if (!section || !box || !cfg.enabled) return;
    var user = SC.isPlaceholder(profile.github) ? '' : String(profile.github).replace(/^@/, '').replace(/^github\.com\//i, '').replace(/\/+$/, '');
    if (!user) return;
    section.hidden = false;
    var profileLink = byId('github-profile-link');
    if (profileLink) profileLink.setAttribute('href', 'https://github.com/' + user);
    var limit = Math.max(1, parseInt(cfg.limit, 10) || 3);
    var featured = Array.isArray(cfg.featured) ? cfg.featured : [];
    box.innerHTML = loadingBox('正在读取 GitHub 公开仓库…');
    fetch('https://api.github.com/users/' + encodeURIComponent(user) + '/repos?sort=updated&per_page=100')
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (repos) {
        if (!Array.isArray(repos) || !repos.length) {
          box.innerHTML = '<p class="muted">暂时没有公开仓库。</p>';
          return;
        }
        // 想固定在最前面的仓库（config.js 的 githubWidget.featured），其余按最近更新排序
        var byName = {};
        repos.forEach(function (r) { byName[r.name] = r; });
        var picks = [];
        featured.forEach(function (name) { if (byName[name]) picks.push(byName[name]); });
        repos.forEach(function (r) { if (picks.indexOf(r) === -1) picks.push(r); });
        picks = picks.slice(0, limit);

        // 语言分布：按各仓库的主语言计数（排除 fork）
        var langs = {};
        repos.forEach(function (r) {
          if (!r.fork && r.language) langs[r.language] = (langs[r.language] || 0) + 1;
        });
        var langTotal = Object.keys(langs).reduce(function (s, k) { return s + langs[k]; }, 0);
        var langHtml = '';
        if (langTotal) {
          var topLangs = Object.keys(langs).sort(function (a, b) { return langs[b] - langs[a]; }).slice(0, 6);
          langHtml = '<div class="repo-block"><h3>语言分布</h3>' + topLangs.map(function (name) {
            var pct = Math.round(langs[name] / langTotal * 100);
            return '<div class="lang-row">' +
              '<span class="lang-name">' + esc(name) + '</span>' +
              '<span class="lang-bar"><span style="width:' + pct + '%"></span></span>' +
              '<span class="lang-pct">' + pct + '%</span>' +
            '</div>';
          }).join('') + '</div>';
        }

        var reposHtml = '<div class="repo-block"><h3>最近更新的仓库</h3>' + picks.map(function (r) {
          return '<a class="github-repo" href="' + esc(r.html_url) + '" target="_blank" rel="noopener noreferrer">' +
            '<span class="repo-title">' +
              '<span class="repo-name">' + esc(r.name) + '</span>' +
              (r.language ? '<span class="repo-lang">' + esc(r.language) + '</span>' : '') +
              (r.stargazers_count ? '<span class="repo-stars">★ ' + r.stargazers_count + '</span>' : '') +
            '</span>' +
            (r.description ? '<span class="repo-desc">' + esc(r.description) + '</span>' : '') +
          '</a>';
        }).join('') + '</div>';

        var contribHtml = cfg.showContributions === false ? '' :
          '<div class="repo-block"><h3>贡献热力图</h3>' +
            '<a href="https://github.com/' + encodeURIComponent(user) + '?tab=overview" target="_blank" rel="noopener noreferrer">' +
              '<img class="contrib-chart" src="https://ghchart.rshah.org/2f5d50/' + encodeURIComponent(user) + '" alt="' + esc(user) + ' 的 GitHub 贡献热力图" loading="lazy" decoding="async">' +
            '</a>' +
            '<p class="contrib-note">图形来自 ghchart.rshah.org，数据来自 GitHub 公开贡献记录。</p>' +
          '</div>';

        box.innerHTML = langHtml + reposHtml + contribHtml;
      })
      .catch(function () {
        box.innerHTML = '<p class="muted">GitHub 动态暂时读取不到（可能是访问额度限制），稍后再试。</p>';
      });
  }

  // ------------------------------------------------------------------
  // /now 当前在做页
  // ------------------------------------------------------------------

  function initNow() {
    var listEl = byId('now-list');
    if (!listEl) return;
    var items = (window.SITE_CONFIG && window.SITE_CONFIG.now) || [];
    if (!Array.isArray(items) || !items.length) {
      listEl.innerHTML = stateBox('empty', '还没填写', '这里还空着',
        '在 assets/js/config.js 的 now 数组里加上你现在正在做的事，刷新即可显示。', '');
      return;
    }
    listEl.innerHTML = items.map(function (it) {
      if (!it || !it.title) return '';
      return '<div class="now-item">' +
        '<h3>' + esc(it.title) + '</h3>' +
        (it.detail ? '<p>' + esc(it.detail) + '</p>' : '') +
      '</div>';
    }).join('');
  }

  // ------------------------------------------------------------------
  // 笔记列表页（按学期分组 + 搜索 + 标签筛选）
  // ------------------------------------------------------------------

  function initNotesList() {
    var listEl = byId('notes-list');
    var countEl = byId('notes-count');
    var searchEl = byId('notes-search');
    var filterEl = byId('notes-filters');
    var semesterEl = byId('notes-semesters');
    var sortEl = byId('notes-sort');
    var allEntries = [];
    var activeTag = '';
    var activeSemester = ''; // '' = 全部学期，其它是学期编号（字符串）

    function semesterOf(entry) {
      return entry.semester && typeof entry.semester === 'object' ? entry.semester : null;
    }

    // 学期筛选按钮上的学期列表：从入学（大一上）一直到当前学期；
    // 如果现在还在「上」学期，就把同一学年的「下」学期也先列出来（暂时 0 篇）。
    function semesterOptions() {
      var start = SC.semesterStartIndex ? SC.semesterStartIndex() : null;
      var current = SC.currentSemester ? SC.currentSemester() : null;
      if (start === null) start = current ? current.index : 0;
      var end = current ? Math.max(start, current.index) : start;
      if (current && current.index % 2 === 0) end = Math.max(end, current.index + 1);
      allEntries.forEach(function (e) {
        var sem = semesterOf(e);
        if (!sem || typeof sem.index !== 'number' || sem.label === '入学前') return;
        if (sem.index < start) start = sem.index;
        if (sem.index > end) end = sem.index;
      });
      var options = [];
      for (var i = start; i <= end; i++) options.push(SC.semesterByIndex(i));
      return options;
    }

    function renderSemesterNav() {
      if (!semesterEl) return;
      var counts = {};
      allEntries.forEach(function (e) {
        var sem = semesterOf(e);
        if (sem && typeof sem.index === 'number') counts[sem.index] = (counts[sem.index] || 0) + 1;
      });
      var html = '<button type="button" class="semester-tab' + (!activeSemester ? ' is-active' : '') +
        '" data-semester="" aria-pressed="' + (!activeSemester) + '" aria-label="全部学期，共 ' + allEntries.length + ' 篇">全部' +
        '<span class="semester-tab-count" aria-hidden="true">' + allEntries.length + '</span></button>';
      semesterOptions().forEach(function (sem) {
        var key = String(sem.index);
        var active = activeSemester === key;
        var count = counts[sem.index] || 0;
        html += '<button type="button" class="semester-tab' + (active ? ' is-active' : '') + (count ? '' : ' is-empty') +
          '" data-semester="' + esc(key) + '" aria-pressed="' + active + '" aria-label="' +
          esc(sem.label + '，' + count + ' 篇' + (sem.range ? '（' + sem.range + '）' : '')) + '">' +
          esc(sem.label) + '<span class="semester-tab-count" aria-hidden="true">' + count + '</span></button>';
      });
      semesterEl.innerHTML = html;
      semesterEl.querySelectorAll('.semester-tab').forEach(function (btn) {
        btn.addEventListener('click', function () {
          activeSemester = btn.getAttribute('data-semester') || '';
          renderSemesterNav();
          applyFilter();
        });
      });
    }

    // 把筛选后的笔记按学期分组；同一学期内保持传进来的顺序（已经按日期排好）
    function groupBySemester(entries) {
      var groups = [];
      var byKey = {};
      entries.forEach(function (entry) {
        var sem = semesterOf(entry);
        var key = sem && typeof sem.index === 'number' ? String(sem.index) : '';
        if (!byKey[key]) {
          byKey[key] = {
            index: sem && typeof sem.index === 'number' ? sem.index : null,
            label: sem && sem.label ? sem.label : '未分学期',
            range: sem && sem.range ? sem.range : '',
            items: []
          };
          groups.push(byKey[key]);
        }
        byKey[key].items.push(entry);
      });
      return groups;
    }

    function renderGroups(filtered, order) {
      var groups = groupBySemester(filtered);
      groups.sort(function (a, b) {
        if (a.index === null && b.index === null) return 0;
        if (a.index === null) return 1;
        if (b.index === null) return -1;
        return order === 'old' ? a.index - b.index : b.index - a.index;
      });
      return groups.map(function (group) {
        return '<section class="semester-group" aria-label="' + esc(group.label) + '">' +
            '<div class="semester-group-head">' +
              '<h2 class="semester-group-title">' + esc(group.label) + '</h2>' +
              (group.range ? '<span class="semester-group-range">' + esc(group.range) + '</span>' : '') +
              '<span class="semester-group-count">' + group.items.length + ' 篇</span>' +
            '</div>' +
            '<div class="note-feed">' + group.items.map(noteEntryHtml).join('') + '</div>' +
          '</section>';
      }).join('');
    }

    function applyFilter() {
      var q = (searchEl ? searchEl.value : '').trim().toLowerCase();
      var order = sortEl ? sortEl.value : 'new';
      var filtered = allEntries.filter(function (e) {
        var sem = semesterOf(e);
        if (activeSemester && (!sem || String(sem.index) !== activeSemester)) return false;
        if (activeTag && !(e.tags || []).some(function (t) { return t === activeTag; })) return false;
        if (!q) return true;
        // 全文搜索：标题、正文（Markdown 原文）、摘要、标签
        return searchText(e).indexOf(q) !== -1;
      });
      filtered = sortEntries(filtered, order);

      var semester = activeSemester ? SC.semesterByIndex(Number(activeSemester)) : null;
      if (countEl) {
        countEl.textContent = filtered.length
          ? (semester ? semester.label + ' · ' : '') + '共 ' + filtered.length + ' 篇笔记' +
            (allEntries.length !== filtered.length ? '（已筛选）' : '')
          : '';
      }
      if (!filtered.length) {
        listEl.className = 'content-slot';
        if (semester && !q && !activeTag) {
          listEl.innerHTML = stateBox('empty', semester.label, '这个学期还没有笔记',
            '「' + esc(semester.label) + (semester.range ? '（' + esc(semester.range) + '）' : '') +
            '」的笔记还没发布，以后会慢慢补上。', '');
        } else {
          listEl.innerHTML = stateBox('empty', '没有匹配', '没有找到相关笔记',
            '换个关键词，或者清除标签 / 学期筛选再看看。', '');
        }
        return;
      }
      listEl.className = 'semester-feed';
      listEl.innerHTML = renderGroups(filtered, order);
    }

    function buildFilters() {
      bindTagFilters(filterEl, tagListOf(allEntries), activeTag, function (tag) {
        activeTag = tag;
        buildFilters();
        applyFilter();
      });
    }

    function load() {
      if (!listEl) return;
      if (countEl) countEl.textContent = '';

      if (!SC.repoReady()) {
        renderSetup(listEl);
        return;
      }
      setLoading(listEl, '正在读取笔记…');
      SC.loadCollection('notes').then(function (entries) {
        allEntries = entries;
        if (!entries.length) {
          renderEmpty(listEl, 'notes');
          return;
        }
        renderSemesterNav();
        buildFilters();
        applyFilter();
      }).catch(function (error) {
        if (countEl) countEl.textContent = '';
        renderError(listEl, error, load);
      });
    }

    if (searchEl) searchEl.addEventListener('input', applyFilter);
    if (sortEl) sortEl.addEventListener('change', applyFilter);
    load();
  }

  // ------------------------------------------------------------------
  // 项目列表页
  // ------------------------------------------------------------------

  function initProjectsList() {
    var listEl = byId('projects-list');
    var countEl = byId('projects-count');
    var searchEl = byId('projects-search');
    var filterEl = byId('projects-filters');
    var sortEl = byId('projects-sort');
    var allEntries = [];
    var activeTag = '';

    function applyFilter() {
      var q = (searchEl ? searchEl.value : '').trim().toLowerCase();
      var filtered = allEntries.filter(function (e) {
        if (activeTag && !(e.tags || []).some(function (t) { return t === activeTag; })) return false;
        if (!q) return true;
        return searchText(e).indexOf(q) !== -1;
      });
      filtered = sortEntries(filtered, sortEl ? sortEl.value : 'new');
      if (countEl) {
        countEl.textContent = filtered.length
          ? '共 ' + filtered.length + ' 个项目' + (allEntries.length !== filtered.length ? '（已筛选）' : '')
          : '';
      }
      if (!filtered.length) {
        listEl.className = 'content-slot';
        listEl.innerHTML = stateBox('empty', '没有匹配', '没有找到相关项目',
          '换个关键词，或者清除标签筛选再看看。', '');
        return;
      }
      listEl.className = 'project-grid';
      listEl.innerHTML = filtered.map(function (entry) {
        return projectCardHtml(entry, 'h2');
      }).join('');
    }

    function buildFilters() {
      bindTagFilters(filterEl, tagListOf(allEntries), activeTag, function (tag) {
        activeTag = tag;
        buildFilters();
        applyFilter();
      });
    }

    function load() {
      if (!listEl) return;
      if (countEl) countEl.textContent = '';

      if (!SC.repoReady()) {
        renderSetup(listEl);
        return;
      }
      setLoading(listEl, '正在读取项目…');
      SC.loadCollection('projects').then(function (entries) {
        allEntries = entries;
        if (!entries.length) {
          renderEmpty(listEl, 'projects');
          return;
        }
        buildFilters();
        applyFilter();
      }).catch(function (error) {
        if (countEl) countEl.textContent = '';
        renderError(listEl, error, load);
      });
    }

    if (searchEl) searchEl.addEventListener('input', applyFilter);
    if (sortEl) sortEl.addEventListener('change', applyFilter);
    load();
  }

  // ------------------------------------------------------------------
  // 书架列表页（books/index.html）：卡片里直接展示读后感的 Markdown
  // ------------------------------------------------------------------

  function bookCardHtml(entry) {
    var rating = entry.rating
      ? '<span class="book-rating" aria-label="评分 ' + entry.rating + ' / 5">' +
          '★★★★★'.slice(0, entry.rating) + '☆☆☆☆☆'.slice(0, 5 - entry.rating) +
        '</span>'
      : '';
    var hasCover = Boolean(entry.coverUrl);
    return '<article class="book-card' + (hasCover ? '' : ' book-card--text') + '">' +
        (hasCover ? '<div class="book-cover">' + coverImage(entry, false) + '</div>' : '') +
        '<div class="book-body">' +
          '<div class="book-meta">' + timeHtml(entry) + rating + '</div>' +
          '<h2 class="book-title">' + esc(entry.title) + '</h2>' +
          (entry.author ? '<p class="book-author">' + esc(entry.author) + '</p>' : '') +
          tagsHtml(entry.tags) +
          (entry.html ? '<div class="prose book-review">' + entry.html + '</div>' : '') +
        '</div>' +
      '</article>';
  }

  function initBooksList() {
    var listEl = byId('books-list');
    var countEl = byId('books-count');
    var searchEl = byId('books-search');
    var filterEl = byId('books-filters');
    var sortEl = byId('books-sort');
    var allEntries = [];
    var activeTag = '';

    function applyFilter() {
      var q = (searchEl ? searchEl.value : '').trim().toLowerCase();
      var filtered = allEntries.filter(function (e) {
        if (activeTag && !(e.tags || []).some(function (t) { return t === activeTag; })) return false;
        if (!q) return true;
        return searchText(e).indexOf(q) !== -1;
      });
      filtered = sortEntries(filtered, sortEl ? sortEl.value : 'new');
      if (countEl) {
        countEl.textContent = filtered.length
          ? '共 ' + filtered.length + ' 本书' + (allEntries.length !== filtered.length ? '（已筛选）' : '')
          : '';
      }
      if (!filtered.length) {
        listEl.className = 'content-slot';
        listEl.innerHTML = stateBox('empty', '没有匹配', '没有找到相关的书',
          '换个关键词，或者清除标签筛选再看看。', '');
        return;
      }
      listEl.className = 'book-list';
      listEl.innerHTML = filtered.map(bookCardHtml).join('');
    }

    function buildFilters() {
      bindTagFilters(filterEl, tagListOf(allEntries), activeTag, function (tag) {
        activeTag = tag;
        buildFilters();
        applyFilter();
      });
    }

    function load() {
      if (!listEl) return;
      if (countEl) countEl.textContent = '';
      if (!SC.repoReady()) {
        renderSetup(listEl);
        return;
      }
      setLoading(listEl, '正在读取书架…');
      SC.loadCollection('books').then(function (entries) {
        allEntries = entries;
        if (!entries.length) {
          renderState(
            listEl, 'empty', '暂无内容', '书架还是空的',
            '登录后台，在“书架”里添加第一本书和你的读后感，发布后会自动出现在这里。',
            '<a class="btn btn--primary btn--small" href="' + esc(ADMIN_URL) + '">去后台添加</a>'
          );
          return;
        }
        buildFilters();
        applyFilter();
      }).catch(function (error) {
        if (countEl) countEl.textContent = '';
        renderError(listEl, error, load);
      });
    }

    if (searchEl) searchEl.addEventListener('input', applyFilter);
    if (sortEl) sortEl.addEventListener('change', applyFilter);
    load();
  }

  // ------------------------------------------------------------------
  // 详情页公共部分
  // ------------------------------------------------------------------

  function fileParam() {
    try {
      return new URLSearchParams(window.location.search).get('file') || '';
    } catch (error) {
      return '';
    }
  }

  function siteName() {
    var profile = (window.SITE_CONFIG && window.SITE_CONFIG.profile) || {};
    return profile.name && !SC.isPlaceholder(profile.name) ? String(profile.name).trim() : '个人网站';
  }

  var DEFAULT_OG_IMAGE = 'assets/img/og-default.png';

  function absoluteUrl(path) {
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    var base = (window.SITE_CONFIG && window.SITE_CONFIG.siteUrl) || '';
    if (!base) return path;
    return String(base).replace(/\/+$/, '') + '/' + String(path).replace(/^\/+/, '');
  }

  function setMeta(selector, attr, value) {
    var el = document.querySelector(selector);
    if (!el || !value) return;
    el.setAttribute(attr, value);
  }

  // 详情页动态写入标题 / 描述 / 分享卡片（Open Graph、Twitter），封面图有就用封面
  function applyEntryMeta(entry, label) {
    var title = entry.title + ' · ' + label + ' · ' + siteName();
    var desc = entry.excerpt || entry.title;
    var image = absoluteUrl(entry.coverUrl || (root + DEFAULT_OG_IMAGE));
    document.title = title;
    setMeta('meta[name="description"]', 'content', desc);
    setMeta('meta[property="og:title"]', 'content', title);
    setMeta('meta[property="og:description"]', 'content', desc);
    setMeta('meta[property="og:image"]', 'content', image);
    setMeta('meta[property="og:url"]', 'content', window.location.href);
    setMeta('meta[name="twitter:title"]', 'content', title);
    setMeta('meta[name="twitter:description"]', 'content', desc);
    setMeta('meta[name="twitter:image"]', 'content', image);
  }

  function fillDate(element, entry, style) {
    var label = SC.formatDate(entry.date, style) || '日期未填写';
    element.textContent = label;
    if (entry.date) element.setAttribute('datetime', entry.date);
    else element.removeAttribute('datetime');
  }

  // 详情页日期旁边的学期小标签（例如「大二上」），没有学期信息时隐藏
  function fillSemester(element, semester) {
    if (!element) return;
    if (!semester || !semester.label) {
      element.hidden = true;
      element.textContent = '';
      element.removeAttribute('title');
      return;
    }
    element.textContent = semester.label;
    element.setAttribute('title', semester.range ? '学期时间：' + semester.range : '');
    element.hidden = false;
  }

  function fillTags(element, tags) {
    if (!tags || !tags.length) {
      element.hidden = true;
      element.innerHTML = '';
      return;
    }
    element.hidden = false;
    element.innerHTML = tags.map(function (tag) {
      return '<span class="tag">' + esc(tag) + '</span>';
    }).join('');
  }

  function backAction(href, label) {
    return '<a class="btn btn--outline btn--small" href="' + esc(href) + '">' + esc(label) + '</a>';
  }

  // ------------------------------------------------------------------
  // 附件 PDF：在线预览 / 分享 / 下载
  // ------------------------------------------------------------------

  var pdfViewerEls = null;
  var pdfViewerLastFocus = null;
  var pdfViewerLoadTimer = null;
  var pdfToastTimer = null;

  function pdfFileName(url, title) {
    var name = '';
    try {
      var path = String(url || '').split('#')[0].split('?')[0];
      name = decodeURIComponent(path.substring(path.lastIndexOf('/') + 1));
    } catch (e) {
      name = '';
    }
    if (!name || !/\.pdf$/i.test(name)) {
      name = String(title || '学习资料')
        .replace(/\s*PDF\s*$/i, '')
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .trim() || '学习资料';
      name += '.pdf';
    }
    return name;
  }

  function showPdfToast(message) {
    var toast = byId('pdf-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'pdf-toast';
      toast.className = 'pdf-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(pdfToastTimer);
    pdfToastTimer = window.setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 2600);
  }

  function ensurePdfViewer() {
    if (pdfViewerEls) return pdfViewerEls;

    var wrap = document.createElement('div');
    wrap.className = 'pdf-modal';
    wrap.id = 'pdf-viewer';
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="pdf-modal-backdrop" data-pdf-close></div>' +
      '<div class="pdf-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="pdf-modal-title">' +
        '<header class="pdf-modal-head">' +
          '<div class="pdf-modal-heading">' +
            '<span class="attachment-icon" aria-hidden="true">PDF</span>' +
            '<h2 class="pdf-modal-title" id="pdf-modal-title"></h2>' +
          '</div>' +
          '<div class="pdf-modal-actions">' +
            '<a class="btn btn--outline btn--small" id="pdf-modal-open" target="_blank" rel="noopener noreferrer">新窗口打开</a>' +
            '<a class="btn btn--primary btn--small" id="pdf-modal-download" href="#" download>下载</a>' +
            '<button class="pdf-modal-close" type="button" aria-label="关闭预览" data-pdf-close>×</button>' +
          '</div>' +
        '</header>' +
        '<div class="pdf-modal-body">' +
          '<iframe class="pdf-modal-frame" id="pdf-modal-frame" title="PDF 在线预览"></iframe>' +
          '<div class="pdf-modal-loading" id="pdf-modal-loading">' +
            '<span class="loading-mark" aria-hidden="true"></span>' +
            '<span>正在加载 PDF…</span>' +
          '</div>' +
        '</div>' +
        '<p class="pdf-modal-hint">如果预览没有显示，请点击“新窗口打开”；也可以直接下载到本地查看。</p>' +
      '</div>';
    document.body.appendChild(wrap);

    pdfViewerEls = {
      root: wrap,
      title: byId('pdf-modal-title'),
      frame: byId('pdf-modal-frame'),
      loading: byId('pdf-modal-loading'),
      open: byId('pdf-modal-open'),
      download: byId('pdf-modal-download')
    };

    wrap.addEventListener('click', function (event) {
      var target = event.target;
      if (target && target.closest && target.closest('[data-pdf-close]')) {
        closePdfViewer();
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && pdfViewerEls && !pdfViewerEls.root.hidden) {
        closePdfViewer();
      }
    });

    pdfViewerEls.frame.addEventListener('load', function () {
      if (pdfViewerEls.frame.getAttribute('src')) {
        window.clearTimeout(pdfViewerLoadTimer);
        pdfViewerEls.loading.classList.add('is-hidden');
      }
    });

    pdfViewerEls.download.addEventListener('click', function (event) {
      event.preventDefault();
      downloadPdf(pdfViewerEls.download.getAttribute('href'), pdfViewerEls.title.textContent, pdfViewerEls.download);
    });

    return pdfViewerEls;
  }

  function openPdfViewer(url, title, trigger) {
    if (!url) return;
    var els = ensurePdfViewer();
    pdfViewerLastFocus = trigger || document.activeElement;
    els.title.textContent = title || 'PDF 预览';
    els.open.setAttribute('href', url);
    els.download.setAttribute('href', url);
    els.download.setAttribute('download', pdfFileName(url, title));
    els.loading.classList.remove('is-hidden');
    els.root.hidden = false;
    document.body.classList.add('pdf-modal-open');
    els.frame.setAttribute('src', url);

    window.clearTimeout(pdfViewerLoadTimer);
    pdfViewerLoadTimer = window.setTimeout(function () {
      if (!els.root.hidden) els.loading.classList.add('is-hidden');
    }, 7000);

    window.setTimeout(function () {
      var closeBtn = els.root.querySelector('.pdf-modal-close');
      if (closeBtn && !els.root.hidden) closeBtn.focus();
    }, 30);
  }

  function closePdfViewer() {
    if (!pdfViewerEls || pdfViewerEls.root.hidden) return;
    window.clearTimeout(pdfViewerLoadTimer);
    pdfViewerEls.root.hidden = true;
    pdfViewerEls.frame.removeAttribute('src');
    document.body.classList.remove('pdf-modal-open');
    if (pdfViewerLastFocus && typeof pdfViewerLastFocus.focus === 'function') {
      pdfViewerLastFocus.focus();
    }
    pdfViewerLastFocus = null;
  }

  function copyPdfLink(url) {
    function fallback() {
      var input = document.createElement('textarea');
      input.value = url;
      input.setAttribute('readonly', '');
      input.style.position = 'fixed';
      input.style.top = '-1000px';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      }
      document.body.removeChild(input);
      if (ok) showPdfToast('PDF 链接已复制，可以粘贴分享了');
      else window.prompt('复制下面的 PDF 链接分享：', url);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        showPdfToast('PDF 链接已复制，可以粘贴分享了');
      }).catch(fallback);
    } else {
      fallback();
    }
  }

  function sharePdf(url, title) {
    var label = title || 'PDF 学习资料';
    if (navigator.share) {
      navigator.share({ title: label, text: label, url: url }).catch(function (error) {
        if (error && error.name === 'AbortError') return;
        copyPdfLink(url);
      });
      return;
    }
    copyPdfLink(url);
  }

  function downloadPdf(url, title, trigger) {
    if (!url) return;
    var filename = pdfFileName(url, title);
    var originalText = '';
    if (trigger) {
      originalText = trigger.textContent;
      trigger.textContent = '下载中…';
      trigger.classList.add('is-busy');
      trigger.setAttribute('aria-busy', 'true');
    }

    function resetTrigger() {
      if (!trigger) return;
      trigger.textContent = originalText || '下载';
      trigger.classList.remove('is-busy');
      trigger.removeAttribute('aria-busy');
    }

    fetch(url, { mode: 'cors' }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.blob();
    }).then(function (blob) {
      var objectUrl = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(function () {
        URL.revokeObjectURL(objectUrl);
      }, 15000);
      resetTrigger();
      showPdfToast('已开始下载：' + filename);
    }).catch(function () {
      resetTrigger();
      openPdfViewer(url, title, trigger);
      showPdfToast('直接下载失败，已打开预览，可在预览窗口中保存 PDF');
    });
  }

  function findPdfAction(node, boundary) {
    while (node && node !== boundary) {
      if (node.nodeType === 1 && node.hasAttribute('data-pdf-action')) return node;
      node = node.parentNode;
    }
    return null;
  }

  function bindAttachmentActions(listEl) {
    if (listEl.getAttribute('data-pdf-actions') === '1') return;
    listEl.setAttribute('data-pdf-actions', '1');
    listEl.addEventListener('click', function (event) {
      var actionEl = findPdfAction(event.target, listEl);
      if (!actionEl) return;
      var action = actionEl.getAttribute('data-pdf-action');
      var url = actionEl.getAttribute('data-url');
      var title = actionEl.getAttribute('data-title') || 'PDF 学习资料';
      if (!url) return;
      event.preventDefault();
      if (action === 'preview') openPdfViewer(url, title, actionEl);
      else if (action === 'share') sharePdf(url, title);
      else if (action === 'download') downloadPdf(url, title, actionEl);
    });
  }

  // 渲染附件 PDF 列表（在线预览 / 分享 / 下载）：attachments 为 [{title, url}]，没有附件时隐藏整个区块
  function renderAttachments(sectionEl, listEl, attachments) {
    if (!sectionEl || !listEl) return;
    var list = Array.isArray(attachments) ? attachments.filter(function (a) {
      return a && a.url;
    }) : [];
    if (!list.length) {
      sectionEl.hidden = true;
      listEl.innerHTML = '';
      return;
    }
    listEl.innerHTML = list.map(function (a) {
      var label = a.title || 'PDF 学习资料';
      var url = a.url;
      var filename = pdfFileName(url, label);
      var dataAttrs = ' data-url="' + esc(url) + '" data-title="' + esc(label) + '"';
      return '<div class="attachment-item">' +
        '<div class="attachment-main">' +
          '<span class="attachment-icon" aria-hidden="true">PDF</span>' +
          '<span class="attachment-name" title="' + esc(label) + '">' + esc(label) + '</span>' +
        '</div>' +
        '<div class="attachment-actions">' +
          '<button type="button" class="attachment-action attachment-action--primary" data-pdf-action="preview"' + dataAttrs + '>在线预览</button>' +
          '<button type="button" class="attachment-action" data-pdf-action="share"' + dataAttrs + '>分享</button>' +
          '<a class="attachment-action" data-pdf-action="download"' + dataAttrs +
            ' href="' + esc(url) + '" download="' + esc(filename) +
            '" target="_blank" rel="noopener noreferrer">下载</a>' +
        '</div>' +
      '</div>';
    }).join('');
    bindAttachmentActions(listEl);
    sectionEl.hidden = false;
  }

  // ------------------------------------------------------------------
  // 笔记详情页 note.html?file=xxx.md
  // ------------------------------------------------------------------

  function initNoteDetail() {
    var stateEl = byId('note-state');
    var articleEl = byId('note-article');
    var file = fileParam();

    function load() {
      articleEl.hidden = true;
      stateEl.hidden = false;

      if (!SC.repoReady()) {
        renderSetup(stateEl);
        return;
      }
      if (!file) {
        renderState(
          stateEl,
          'error',
          '链接不完整',
          '缺少文章参数',
          '请从笔记列表进入，或者检查链接里的 file 参数是否完整。',
          backAction('index.html', '返回笔记列表')
        );
        return;
      }

      setLoading(stateEl, '正在读取笔记…');
      SC.loadEntry('notes', file).then(function (entry) {
        applyEntryMeta(entry, '笔记');

        byId('note-title').textContent = entry.title;
        fillDate(byId('note-date'), entry, 'long');
        fillSemester(byId('note-semester'), entry.semester);
        fillTags(byId('note-tags'), entry.tags);

        var coverFig = byId('note-cover');
        var coverImg = byId('note-cover-img');
        if (entry.coverUrl) {
          coverFig.hidden = false;
          coverImg.onerror = function () { coverFig.hidden = true; };
          coverImg.setAttribute('src', entry.coverUrl);
          coverImg.setAttribute('alt', '封面：' + entry.title);
        } else {
          coverFig.hidden = true;
          coverImg.removeAttribute('src');
          coverImg.setAttribute('alt', '');
        }

        byId('note-body').innerHTML = entry.html ||
          '<p class="muted">这篇笔记还没有正文。</p>';
        renderAttachments(byId('note-attachments'), byId('note-attachment-list'), entry.attachments);

        stateEl.hidden = true;
        stateEl.innerHTML = '';
        articleEl.hidden = false;
        window.scrollTo(0, 0);

        setupPostNav(entry.file);
        loadGiscus();
      }).catch(function (error) {
        renderError(stateEl, error, load);
      });
    }

    // 上一篇（更新）/ 下一篇（更早）：列表已按时间新到旧排序
    function setupPostNav(currentFile) {
      var prevEl = byId('prev-note');
      var nextEl = byId('next-note');
      var prevTitle = byId('prev-note-title');
      var nextTitle = byId('next-note-title');
      SC.loadCollection('notes').then(function (entries) {
        var idx = entries.findIndex(function (e) { return e.file === currentFile; });
        if (idx === -1) return;
        // 列表新到旧：idx-1 更新（上一篇），idx+1 更早（下一篇）
        if (idx > 0) {
          var newer = entries[idx - 1];
          prevEl.hidden = false;
          prevEl.setAttribute('href', newer.url);
          prevTitle.textContent = newer.title;
        } else {
          prevEl.hidden = true;
        }
        if (idx < entries.length - 1) {
          var older = entries[idx + 1];
          nextEl.hidden = false;
          nextEl.setAttribute('href', older.url);
          nextTitle.textContent = older.title;
        } else {
          nextEl.hidden = true;
        }
      }).catch(function () {});
    }

    load();
  }

  // Giscus：只有 config.js 里 giscus 配置齐全时才加载
  function giscusConfigured() {
    var cfg = (window.SITE_CONFIG && window.SITE_CONFIG.giscus) || {};
    return Boolean(cfg.repo && cfg.repoId && cfg.categoryId);
  }

  function mountGiscus(section, box, extra) {
    var cfg = (window.SITE_CONFIG && window.SITE_CONFIG.giscus) || {};
    if (!section || !box || !giscusConfigured()) return false;
    section.hidden = false;
    box.innerHTML = '';
    var theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    var attrs = {
      'data-repo': cfg.repo,
      'data-repo-id': cfg.repoId,
      'data-category': cfg.category || 'Announcements',
      'data-category-id': cfg.categoryId,
      'data-mapping': 'pathname',
      'data-strict': '0',
      'data-reactions-enabled': '1',
      'data-emit-metadata': '0',
      'data-input-position': 'top',
      'data-theme': theme,
      'data-lang': 'zh-CN',
      'data-loading': 'lazy',
      src: 'https://giscus.app/client.js',
      crossorigin: 'anonymous',
      async: true
    };
    if (extra) Object.keys(extra).forEach(function (k) { attrs[k] = extra[k]; });
    var s = document.createElement('script');
    Object.keys(attrs).forEach(function (k) { s.setAttribute(k, attrs[k]); });
    box.appendChild(s);
    return true;
  }

  // 笔记详情页的评论区
  function loadGiscus() {
    var section = byId('comments');
    var box = byId('giscus-container');
    if (!section || !box) return;
    if (!mountGiscus(section, box)) section.hidden = true;
  }

  // 留言板页：用同一套 Giscus 配置，按页面路径区分留言线程
  function initGuestbook() {
    var section = byId('guestbook-section');
    var box = byId('guestbook-container');
    if (!section || !box) return;
    if (!mountGiscus(section, box)) {
      section.hidden = false;
      box.innerHTML = stateBox(
        'setup',
        '待配置',
        '留言板还没开启',
        '留言板基于 Giscus（GitHub Discussions）。先在仓库开启 Discussions，到 <a href="https://giscus.app" target="_blank" rel="noopener noreferrer">giscus.app</a> 生成 repoId / categoryId，再填进 <code>assets/js/config.js</code> 的 giscus 配置里。',
        ''
      );
    }
  }

  // ------------------------------------------------------------------
  // 项目详情页 project.html?file=xxx.md
  // ------------------------------------------------------------------

  function initProjectDetail() {
    var stateEl = byId('project-state');
    var articleEl = byId('project-article');
    var file = fileParam();

    function load() {
      articleEl.hidden = true;
      stateEl.hidden = false;

      if (!SC.repoReady()) {
        renderSetup(stateEl);
        return;
      }
      if (!file) {
        renderState(
          stateEl,
          'error',
          '链接不完整',
          '缺少项目参数',
          '请从项目列表进入，或者检查链接里的 file 参数是否完整。',
          backAction('index.html', '返回项目列表')
        );
        return;
      }

      setLoading(stateEl, '正在读取项目…');
      SC.loadEntry('projects', file).then(function (entry) {
        applyEntryMeta(entry, '项目');

        byId('project-title').textContent = entry.title;
        fillDate(byId('project-date'), entry, 'long');

        var coverImg = byId('project-cover-img');
        coverImg.onerror = null;
        if (entry.coverUrl) {
          coverImg.setAttribute('data-fallback', PLACEHOLDER_COVER);
          coverImg.setAttribute('src', entry.coverUrl);
          coverImg.setAttribute('alt', '封面：' + entry.title);
        } else {
          coverImg.removeAttribute('data-fallback');
          coverImg.setAttribute('src', PLACEHOLDER_COVER);
          coverImg.setAttribute('alt', '封面占位图');
        }

        byId('project-body').innerHTML = entry.html ||
          '<p class="muted">这个项目还没有填写简介。</p>';

        var actionsEl = byId('project-actions');
        var linkEl = byId('project-link');
        if (entry.link) {
          linkEl.setAttribute('href', entry.link);
          if (/^https?:\/\//i.test(entry.link)) {
            linkEl.setAttribute('target', '_blank');
            linkEl.setAttribute('rel', 'noopener noreferrer');
          } else {
            linkEl.removeAttribute('target');
            linkEl.removeAttribute('rel');
          }
          actionsEl.hidden = false;
        } else {
          actionsEl.hidden = true;
          linkEl.setAttribute('href', '#');
        }

        renderAttachments(byId('project-attachments'), byId('project-attachment-list'), entry.attachments);

        stateEl.hidden = true;
        stateEl.innerHTML = '';
        articleEl.hidden = false;
        window.scrollTo(0, 0);
      }).catch(function (error) {
        renderError(stateEl, error, load);
      });
    }

    load();
  }

  // ------------------------------------------------------------------
  // 启动
  // ------------------------------------------------------------------

  function init() {
    if (page === 'home') initHome();
    else if (page === 'now') initNow();
    else if (page === 'notes-list') initNotesList();
    else if (page === 'projects-list') initProjectsList();
    else if (page === 'books-list') initBooksList();
    else if (page === 'guestbook') initGuestbook();
    else if (page === 'note-detail') initNoteDetail();
    else if (page === 'project-detail') initProjectDetail();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

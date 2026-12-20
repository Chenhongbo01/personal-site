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
    box.innerHTML = loadingBox('正在读取 GitHub 公开仓库…');
    fetch('https://api.github.com/users/' + encodeURIComponent(user) + '/repos?sort=updated&per_page=' + limit)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (repos) {
        if (!Array.isArray(repos) || !repos.length) {
          box.innerHTML = '<p class="muted">暂时没有公开仓库。</p>';
          return;
        }
        box.innerHTML = repos.slice(0, limit).map(function (r) {
          return '<a class="github-repo" href="' + esc(r.html_url) + '" target="_blank" rel="noopener noreferrer">' +
            '<span class="repo-name">' + esc(r.name) + '</span>' +
            (r.description ? '<span class="repo-desc">' + esc(r.description) + '</span>' : '') +
          '</a>';
        }).join('');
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
  // 笔记列表页（搜索 + 标签筛选）
  // ------------------------------------------------------------------

  function initNotesList() {
    var listEl = byId('notes-list');
    var countEl = byId('notes-count');
    var searchEl = byId('notes-search');
    var filterEl = byId('notes-filters');
    var allEntries = [];
    var activeTag = '';

    function applyFilter() {
      var q = (searchEl ? searchEl.value : '').trim().toLowerCase();
      var filtered = allEntries.filter(function (e) {
        if (activeTag && !(e.tags || []).some(function (t) { return t === activeTag; })) return false;
        if (!q) return true;
        var hay = ((e.title || '') + ' ' + (e.excerpt || '') + ' ' + (e.tags || []).join(' ')).toLowerCase();
        return hay.indexOf(q) !== -1;
      });
      if (countEl) {
        countEl.textContent = filtered.length
          ? '共 ' + filtered.length + ' 篇笔记' + (allEntries.length !== filtered.length ? '（已筛选）' : '')
          : '';
      }
      if (!filtered.length) {
        listEl.className = 'content-slot';
        listEl.innerHTML = stateBox('empty', '没有匹配', '没有找到相关笔记',
          '换个关键词，或者清除标签筛选再看看。', '');
        return;
      }
      listEl.className = 'note-feed';
      listEl.innerHTML = filtered.map(noteEntryHtml).join('');
    }

    function buildFilters() {
      if (!filterEl) return;
      var tagSet = {};
      allEntries.forEach(function (e) {
        (e.tags || []).forEach(function (t) { tagSet[t] = true; });
      });
      var tags = Object.keys(tagSet).sort(function (a, b) { return a.localeCompare(b, 'zh-Hans-CN'); });
      var html = '<button class="filter-tag' + (!activeTag ? ' is-active' : '') + '" data-tag="">全部</button>';
      html += tags.map(function (t) {
        return '<button class="filter-tag' + (activeTag === t ? ' is-active' : '') + '" data-tag="' + esc(t) + '">' + esc(t) + '</button>';
      }).join('');
      filterEl.innerHTML = html;
      filterEl.querySelectorAll('.filter-tag').forEach(function (btn) {
        btn.addEventListener('click', function () {
          activeTag = btn.getAttribute('data-tag') || '';
          buildFilters();
          applyFilter();
        });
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
        buildFilters();
        applyFilter();
      }).catch(function (error) {
        if (countEl) countEl.textContent = '';
        renderError(listEl, error, load);
      });
    }

    if (searchEl) searchEl.addEventListener('input', applyFilter);
    load();
  }

  // ------------------------------------------------------------------
  // 项目列表页
  // ------------------------------------------------------------------

  function initProjectsList() {
    var listEl = byId('projects-list');
    var countEl = byId('projects-count');
    var searchEl = byId('projects-search');
    var allEntries = [];

    function applyFilter() {
      var q = (searchEl ? searchEl.value : '').trim().toLowerCase();
      var filtered = allEntries.filter(function (e) {
        if (!q) return true;
        var hay = ((e.title || '') + ' ' + (e.excerpt || '')).toLowerCase();
        return hay.indexOf(q) !== -1;
      });
      if (countEl) {
        countEl.textContent = filtered.length
          ? '共 ' + filtered.length + ' 个项目' + (allEntries.length !== filtered.length ? '（已筛选）' : '')
          : '';
      }
      if (!filtered.length) {
        listEl.className = 'content-slot';
        listEl.innerHTML = stateBox('empty', '没有匹配', '没有找到相关项目',
          '换个关键词再看看。', '');
        return;
      }
      listEl.className = 'project-grid';
      listEl.innerHTML = filtered.map(function (entry) {
        return projectCardHtml(entry, 'h2');
      }).join('');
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
        applyFilter();
      }).catch(function (error) {
        if (countEl) countEl.textContent = '';
        renderError(listEl, error, load);
      });
    }

    if (searchEl) searchEl.addEventListener('input', applyFilter);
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

  function fillDate(element, entry, style) {
    var label = SC.formatDate(entry.date, style) || '日期未填写';
    element.textContent = label;
    if (entry.date) element.setAttribute('datetime', entry.date);
    else element.removeAttribute('datetime');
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

  // 渲染附件 PDF 按钮列表：attachments 为 [{title, url}]，没有附件时隐藏整个区块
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
      var label = a.title || '查看 PDF';
      return '<a class="btn btn--outline btn--small attachment-item" href="' + esc(a.url) +
        '" target="_blank" rel="noopener noreferrer">' +
        '<span class="attachment-icon" aria-hidden="true">PDF</span>' +
        '<span class="attachment-name">' + esc(label) + '</span>' +
        '<span class="attachment-open" aria-hidden="true">↗</span>' +
      '</a>';
    }).join('');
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
        document.title = entry.title + ' · 笔记 · ' + siteName();

        byId('note-title').textContent = entry.title;
        fillDate(byId('note-date'), entry, 'long');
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

  // Giscus 评论：只有 config.js 里 giscus 配置齐全时才加载
  function loadGiscus() {
    var cfg = (window.SITE_CONFIG && window.SITE_CONFIG.giscus) || {};
    var section = byId('comments');
    var box = byId('giscus-container');
    if (!section || !box) return;
    if (!cfg.repo || !cfg.repoId || !cfg.categoryId) {
      section.hidden = true;
      return;
    }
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
    var s = document.createElement('script');
    Object.keys(attrs).forEach(function (k) { s.setAttribute(k, attrs[k]); });
    box.appendChild(s);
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
        document.title = entry.title + ' · 项目 · ' + siteName();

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
    else if (page === 'note-detail') initNoteDetail();
    else if (page === 'project-detail') initProjectDetail();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

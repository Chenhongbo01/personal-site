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
  }

  // ------------------------------------------------------------------
  // 笔记列表页
  // ------------------------------------------------------------------

  function initNotesList() {
    var listEl = byId('notes-list');
    var countEl = byId('notes-count');

    function load() {
      if (!listEl) return;
      if (countEl) countEl.textContent = '';

      if (!SC.repoReady()) {
        renderSetup(listEl);
        return;
      }
      setLoading(listEl, '正在读取笔记…');
      SC.loadCollection('notes').then(function (entries) {
        if (countEl) countEl.textContent = entries.length ? '共 ' + entries.length + ' 篇笔记' : '';
        if (!entries.length) {
          renderEmpty(listEl, 'notes');
          return;
        }
        listEl.className = 'note-feed';
        listEl.innerHTML = entries.map(noteEntryHtml).join('');
      }).catch(function (error) {
        if (countEl) countEl.textContent = '';
        renderError(listEl, error, load);
      });
    }

    load();
  }

  // ------------------------------------------------------------------
  // 项目列表页
  // ------------------------------------------------------------------

  function initProjectsList() {
    var listEl = byId('projects-list');
    var countEl = byId('projects-count');

    function load() {
      if (!listEl) return;
      if (countEl) countEl.textContent = '';

      if (!SC.repoReady()) {
        renderSetup(listEl);
        return;
      }
      setLoading(listEl, '正在读取项目…');
      SC.loadCollection('projects').then(function (entries) {
        if (countEl) countEl.textContent = entries.length ? '共 ' + entries.length + ' 个项目' : '';
        if (!entries.length) {
          renderEmpty(listEl, 'projects');
          return;
        }
        listEl.className = 'project-grid';
        listEl.innerHTML = entries.map(function (entry) {
          return projectCardHtml(entry, 'h2');
        }).join('');
      }).catch(function (error) {
        if (countEl) countEl.textContent = '';
        renderError(listEl, error, load);
      });
    }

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
      }).catch(function (error) {
        renderError(stateEl, error, load);
      });
    }

    load();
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

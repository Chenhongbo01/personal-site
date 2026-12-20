/*
 * 全站公共脚本（所有页面都会加载）
 * 负责把 config.js 里的个人信息填进页面，以及处理占位链接。
 * 不依赖任何框架。
 */
(function () {
  'use strict';

  var config = window.SITE_CONFIG || {};
  var profile = config.profile || {};
  var placeholderAvatar = 'assets/img/avatar-placeholder.svg';

  function isPlaceholder(value) {
    return value === null || value === undefined || /[<>]/.test(String(value));
  }

  function clean(value) {
    return value === null || value === undefined ? '' : String(value).trim();
  }

  function setText(selector, value) {
    document.querySelectorAll(selector).forEach(function (node) {
      node.textContent = value;
    });
  }

  // 占位链接不跳转，并给出提示，避免刚打开就点到坏链接。
  function disableLink(link, message) {
    link.setAttribute('href', '#');
    link.setAttribute('aria-disabled', 'true');
    link.setAttribute('title', message);
    link.classList.add('is-placeholder');
    link.addEventListener('click', function (event) {
      event.preventDefault();
    });
  }

  function githubDetails(raw) {
    var value = clean(raw);
    if (/^https?:\/\//i.test(value)) {
      var label = value
        .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
        .replace(/[?#].*$/, '')
        .replace(/\/+$/, '');
      return { href: value, label: label || 'GitHub' };
    }
    var username = value.replace(/^@/, '').replace(/^github\.com\//i, '').replace(/\/+$/, '');
    return { href: 'https://github.com/' + username, label: username };
  }

  function renderAvatar() {
    var avatar = clean(profile.avatar);
    if (!avatar) return;

    document.querySelectorAll('[data-site-avatar]').forEach(function (image) {
      image.setAttribute('src', avatar);
      if (!isPlaceholder(profile.name)) {
        image.setAttribute('alt', clean(profile.name) + '的头像');
      }
      // 图片路径失效时退回内置占位图。
      if (avatar !== placeholderAvatar) {
        image.addEventListener('error', function onError() {
          image.removeEventListener('error', onError);
          image.setAttribute('src', placeholderAvatar);
        });
      }
    });
  }

  function init() {
    // 姓名、简介
    if (clean(profile.name)) {
      setText('[data-site="name"]', clean(profile.name));
      if (!isPlaceholder(profile.name)) {
        document.title = document.title.replace(/<你的名字>/g, clean(profile.name));
      }
    }
    if (clean(profile.tagline)) {
      setText('[data-site="tagline"]', clean(profile.tagline));
    }

    // 邮箱
    if (clean(profile.email)) {
      setText('[data-site="email"]', clean(profile.email));
    }
    var email = clean(profile.email);
    document.querySelectorAll('[data-site-link="email"]').forEach(function (link) {
      if (!email || isPlaceholder(email)) {
        disableLink(link, '请先在 assets/js/config.js 中填写邮箱');
        return;
      }
      link.setAttribute('href', 'mailto:' + email);
      link.classList.remove('is-placeholder');
      link.removeAttribute('aria-disabled');
      link.removeAttribute('title');
    });

    // GitHub
    var github = clean(profile.github);
    document.querySelectorAll('[data-site-link="github"]').forEach(function (link) {
      if (!github || isPlaceholder(github)) {
        disableLink(link, '请先在 assets/js/config.js 中填写 GitHub 用户名');
        return;
      }
      var details = githubDetails(github);
      link.setAttribute('href', details.href);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
      link.textContent = details.label;
      link.classList.remove('is-placeholder');
      link.removeAttribute('aria-disabled');
      link.removeAttribute('title');
    });

    // 头像
    renderAvatar();

    // 页脚年份
    setText('[data-year]', String(new Date().getFullYear()));

    // 暗色模式 / 移动端菜单 / 回到顶部 / 平滑滚动
    initTheme();
    initMobileNav();
    initBackToTop();
    initBusuanzi();
    initLazyImages();
  }

  // ------------------------------------------------------------------
  // 页头右侧控制区（暗色切换 + 移动端菜单按钮）
  // ------------------------------------------------------------------
  function ensureHeaderControls() {
    var header = document.querySelector('.header-inner');
    if (!header) return null;
    var controls = header.querySelector('.nav-controls');
    if (!controls) {
      controls = document.createElement('div');
      controls.className = 'nav-controls';
      header.appendChild(controls);
    }
    return controls;
  }

  // ------------------------------------------------------------------
  // 移动端菜单：小屏下把导航收进一个按钮
  // ------------------------------------------------------------------
  function initMobileNav() {
    var header = document.querySelector('.header-inner');
    var nav = header && header.querySelector('.site-nav');
    var controls = ensureHeaderControls();
    if (!header || !nav || !controls) return;
    if (controls.querySelector('.nav-toggle')) return;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nav-toggle';
    btn.setAttribute('aria-label', '打开菜单');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';

    function setOpen(open) {
      nav.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
    }

    btn.addEventListener('click', function () {
      setOpen(!nav.classList.contains('is-open'));
    });
    nav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () { setOpen(false); });
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) setOpen(false);
    });

    controls.appendChild(btn);
  }

  // ------------------------------------------------------------------
  // 图片懒加载：给所有图片补 loading="lazy"（首屏大图除外，这里统一加也安全）
  // ------------------------------------------------------------------
  function initLazyImages() {
    document.querySelectorAll('img:not([loading])').forEach(function (img) {
      img.setAttribute('loading', 'lazy');
    });
  }

  // ------------------------------------------------------------------
  // 不蒜子访客统计（免注册，一行脚本；关闭则不显示）
  // ------------------------------------------------------------------
  function initBusuanzi() {
    var cfg = config.busuanzi || {};
    var box = document.getElementById('busuanzi-stats');
    if (!box) return;
    if (!cfg.enabled) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    var s = document.createElement('script');
    s.src = 'https://busuanzi.ibruce.info/busuanzi/2.3/busuanzi.pure.mini.js';
    s.async = true;
    s.defer = true;
    document.body.appendChild(s);
  }

  // ------------------------------------------------------------------
  // 暗色模式：跟随系统，可手动切换，选择记在 localStorage
  // ------------------------------------------------------------------
  function getStoredTheme() {
    try {
      return localStorage.getItem('theme') || '';
    } catch (error) {
      return '';
    }
  }

  function applyTheme(theme) {
    var root = document.documentElement;
    if (theme === 'dark' || theme === 'light') {
      root.setAttribute('data-theme', theme);
    } else {
      root.removeAttribute('data-theme');
    }
    var isDark = theme === 'dark' ||
      (!theme && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var toggle = document.querySelector('.theme-toggle');
    if (toggle) {
      toggle.setAttribute('aria-label', isDark ? '切换到浅色模式' : '切换到暗色模式');
      toggle.innerHTML = isDark
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/></svg>';
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDark ? '#161a18' : '#f5f2ea');
    // 同步 Giscus 评论区的配色
    document.querySelectorAll('iframe.giscus-frame').forEach(function (frame) {
      try {
        frame.contentWindow.postMessage({ giscus: { setConfig: { theme: isDark ? 'dark' : 'light' } } }, 'https://giscus.app');
      } catch (error) {}
    });
  }

  function initTheme() {
    var stored = getStoredTheme();
    applyTheme(stored);

    // 系统主题变化时，若用户没有手动选择则跟随
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
        if (!getStoredTheme()) applyTheme('');
      });
    }

    // 在页头右侧注入切换按钮
    if (!document.querySelector('.theme-toggle')) {
      var controls = ensureHeaderControls();
      if (controls) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-toggle';
        btn.addEventListener('click', function () {
          var current = getStoredTheme();
          var systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
          var next = (current === 'dark' || (!current && systemDark)) ? 'light' : 'dark';
          try {
            localStorage.setItem('theme', next);
          } catch (error) {}
          applyTheme(next);
        });
        controls.appendChild(btn);
        applyTheme(stored);
      }
    }
  }

  // ------------------------------------------------------------------
  // 回到顶部按钮
  // ------------------------------------------------------------------
  function initBackToTop() {
    if (document.querySelector('.back-to-top')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'back-to-top';
    btn.setAttribute('aria-label', '回到顶部');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
    document.body.appendChild(btn);

    function onScroll() {
      if (window.scrollY > 320) {
        btn.classList.add('is-visible');
      } else {
        btn.classList.remove('is-visible');
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

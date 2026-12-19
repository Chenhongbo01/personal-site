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
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

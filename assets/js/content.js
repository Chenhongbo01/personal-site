/*
 * 内容读取与渲染（纯浏览器端，无框架、无构建）
 * ------------------------------------------------------------------
 * 做什么：
 *   1. 通过 GitHub 公开 API 列出 notes/ 或 projects/ 下的 .md 文件；
 *   2. 从 raw.githubusercontent.com 读取每个 Markdown 文件；
 *   3. 解析 YAML front matter 和 Markdown，交给 pages.js 渲染到页面。
 *
 * 为什么不用打包工具：
 *   这是一个纯静态站点，所有读取都在访客的浏览器里完成。
 *   因此仓库必须是 Public（公开仓库），且内容文件必须按 Decap CMS 的格式保存。
 *
 * 注意：
 *   - 只支持常用 Markdown 语法，不支持在 Markdown 里直接写原始 HTML（会被转义，避免 XSS）。
 *   - 未登录 GitHub API 的限额是每个 IP 每小时 60 次，见 README 的说明。
 */
(function () {
  'use strict';

  var API_ROOT = 'https://api.github.com';
  var RAW_ROOT = 'https://raw.githubusercontent.com';
  var REQUEST_TIMEOUT = 25000;

  var COLLECTIONS = {
    notes: { folder: 'notes', detailPage: 'note.html', label: '笔记' },
    projects: { folder: 'projects', detailPage: 'project.html', label: '项目' },
    // 书架：只有列表页（books/index.html），卡片里直接展示读后感，没有单独的详情页
    books: { folder: 'books', detailPage: '', label: '书' }
  };

  var repoExistsCache = null;

  class ContentError extends Error {
    constructor(code, message) {
      super(message);
      this.name = 'ContentError';
      this.code = code;
    }
  }

  // ------------------------------------------------------------------
  // 配置和地址
  // ------------------------------------------------------------------

  function siteConfig() {
    return window.SITE_CONFIG || {};
  }

  function repoConfig() {
    var repo = siteConfig().repo || {};
    return {
      owner: String(repo.owner || '').trim(),
      name: String(repo.name || '').trim(),
      branch: String(repo.branch || 'main').trim() || 'main'
    };
  }

  function isPlaceholder(value) {
    return value === null || value === undefined || /[<>]/.test(String(value));
  }

  function repoReady() {
    var repo = repoConfig();
    return Boolean(repo.owner && repo.name && repo.branch) &&
      !isPlaceholder(repo.owner) && !isPlaceholder(repo.name) && !isPlaceholder(repo.branch);
  }

  function assertRepo() {
    if (!repoReady()) {
      throw new ContentError(
        'config',
        'GitHub 仓库信息还没填写。请打开 assets/js/config.js，把 repo.owner 和 repo.name 改成你的 GitHub 用户名和仓库名。'
      );
    }
  }

  // 把路径逐段编码。已经编码过的 %20 等会被还原后再编码，避免二次编码。
  function encodePath(path) {
    return String(path || '')
      .split('/')
      .filter(function (segment) { return segment !== ''; })
      .map(function (segment) {
        var decoded = segment;
        try {
          decoded = decodeURIComponent(segment);
        } catch (error) {
          decoded = segment;
        }
        return encodeURIComponent(decoded);
      })
      .join('/');
  }

  function rawUrl(path) {
    var repo = repoConfig();
    return RAW_ROOT + '/' +
      encodeURIComponent(repo.owner) + '/' +
      encodeURIComponent(repo.name) + '/' +
      encodePath(repo.branch) + '/' +
      encodePath(path);
  }

  // 站点自己（Netlify / 本地服务）就能提供仓库里的图片、PDF 等文件，
  // 用同源地址比 raw.githubusercontent.com 更稳定（后者在部分网络下打不开）。
  // 路径按站点根目录处理，并自动兼容 GitHub Pages 子路径（如 /personal-site/）。
  function siteFileUrl(path) {
    var base = '/';
    var siteUrl = (window.SITE_CONFIG && window.SITE_CONFIG.siteUrl) || '';
    try {
      if (siteUrl.indexOf('://') !== -1) {
        var pathname = new URL(siteUrl).pathname;
        while (pathname.length > 1 && pathname.charAt(pathname.length - 1) === '/') pathname = pathname.slice(0, -1);
        if (pathname && pathname !== '/') base = pathname + '/';
      }
    } catch (error) {}
    var p = String(path || '');
    while (p.charAt(0) === '/') p = p.slice(1);
    return base + encodePath(p);
  }

  function apiUrl(path) {
    var repo = repoConfig();
    return API_ROOT + '/repos/' + encodeURIComponent(repo.owner) + '/' + encodeURIComponent(repo.name) +
      (path ? '/' + path : '');
  }

  async function fetchWithTimeout(url, options) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT);
    try {
      return await fetch(url, Object.assign({ signal: controller.signal, cache: 'no-store' }, options || {}));
    } catch (error) {
      if (error && error.name === 'AbortError') {
        throw new ContentError('network', '请求超时了，请检查网络后再试一次。');
      }
      throw new ContentError('network', '网络请求失败，请检查网络连接后再试一次。');
    } finally {
      clearTimeout(timer);
    }
  }

  function apiError(response) {
    var remaining = response.headers && response.headers.get
      ? response.headers.get('x-ratelimit-remaining')
      : null;

    if (response.status === 403 || response.status === 429) {
      if (response.status === 429 || remaining === '0') {
        return new ContentError(
          'rate-limit',
          'GitHub 的匿名访问额度暂时用完了（每个 IP 每小时 60 次）。请过一会儿再刷新；如果经常遇到，可以参考 README 改用 Eleventy 预生成方案。'
        );
      }
      return new ContentError('http', 'GitHub 拒绝了这次读取请求（403）。可能是匿名访问额度已用完（每个 IP 每小时 60 次），也可能是仓库暂时无法访问，请稍后再试。');
    }
    if (response.status === 404) {
      return new ContentError('not-found', '没有找到对应的内容。');
    }
    return new ContentError('http', '读取 GitHub 内容失败（状态码 ' + response.status + '），请稍后再试。');
  }

  function describeError(error) {
    if (error && error.name === 'ContentError') {
      return error.message;
    }
    if (window.console && console.error) {
      console.error('[personal-site]', error);
    }
    return '读取内容时出了点问题，请稍后再试。';
  }

  // 读取内容文件时把 404 转成更明确的提示。
  async function fetchText(url) {
    var response = await fetchWithTimeout(url);
    if (response.status === 404) {
      throw new ContentError('not-found', '可能还没有发布，或文件名发生了变化。请从列表页重新进入。');
    }
    if (!response.ok) {
      throw apiError(response);
    }
    return response.text();
  }

  // 把一组 Promise 变成“谁先成功就用谁”，全部失败时才报错。
  function firstFulfilled(promises) {
    return new Promise(function (resolve, reject) {
      var rejected = 0;
      var lastError = null;
      promises.forEach(function (promise) {
        promise.then(resolve, function (error) {
          lastError = error;
          rejected += 1;
          if (rejected === promises.length) reject(lastError);
        });
      });
    });
  }

  // 读取仓库里的 Markdown：raw.githubusercontent.com 和 GitHub API 两条通道同时请求，
  // 谁先成功用谁。raw 更快，但在部分网络下会超时/被墙；API 负责兜底。
  async function fetchMarkdown(path) {
    var apiRawUrl = apiUrl('contents/' + encodePath(path) + '?ref=' + encodeURIComponent(repoConfig().branch));
    function fromRaw() {
      return fetchText(rawUrl(path));
    }
    function fromApi() {
      return fetchWithTimeout(apiRawUrl, {
        headers: { Accept: 'application/vnd.github.raw' }
      }).then(function (response) {
        if (response.status === 404) {
          throw new ContentError('not-found', '可能还没有发布，或文件名发生了变化。请从列表页重新进入。');
        }
        if (!response.ok) throw apiError(response);
        return response.text();
      });
    }
    return firstFulfilled([fromRaw(), fromApi()]);
  }

  async function repositoryExists() {
    if (repoExistsCache === null) {
      repoExistsCache = fetchWithTimeout(apiUrl(''), {
        headers: { Accept: 'application/vnd.github+json' }
      }).then(function (response) {
        if (response.status === 404) return false;
        if (!response.ok) throw apiError(response);
        return true;
      }).catch(function (error) {
        repoExistsCache = null;
        throw error;
      });
    }
    return repoExistsCache;
  }

  // 读取某个文件夹下所有 .md 文件（只读一层，和 Decap 的 folder collection 对应）。
  async function listMarkdownFiles(folder) {
    var branch = repoConfig().branch;
    var url = apiUrl('contents/' + encodePath(folder) + '?ref=' + encodeURIComponent(branch));
    var response = await fetchWithTimeout(url, {
      headers: { Accept: 'application/vnd.github+json' }
    });

    if (response.status === 404) {
      // 文件夹还没建（例如还没有发过第一篇）和仓库地址写错都会返回 404，这里区分一下。
      var exists = await repositoryExists();
      if (!exists) {
        throw new ContentError(
          'repo',
          '找不到这个 GitHub 仓库。请确认仓库是 Public（公开），并检查 assets/js/config.js 与 admin/config.yml 里的用户名、仓库名和分支是否一致。'
        );
      }
      return [];
    }
    if (!response.ok) {
      throw apiError(response);
    }

    var data;
    try {
      data = await response.json();
    } catch (error) {
      throw new ContentError('http', 'GitHub 返回了无法解析的数据，请稍后再试。');
    }
    if (!Array.isArray(data)) return [];

    return data.filter(function (item) {
      return item && item.type === 'file' &&
        /\.md$/i.test(item.name || '') &&
        String(item.name).charAt(0) !== '.';
    }).map(function (item) {
      return {
        name: item.name,
        path: item.path || (folder + '/' + item.name)
      };
    });
  }

  // ------------------------------------------------------------------
  // 简单 YAML front matter 解析器
  // 覆盖 Decap CMS 常见输出：字符串、带引号字符串、块文本 | / >、简单的 - 列表。
  // ------------------------------------------------------------------

  function stripYamlComment(value) {
    var inSingle = false;
    var inDouble = false;
    for (var i = 0; i < value.length; i++) {
      var char = value[i];
      if (inDouble) {
        if (char === '\\') {
          i++;
        } else if (char === '"') {
          inDouble = false;
        }
      } else if (inSingle) {
        if (char === "'") {
          if (value[i + 1] === "'") i++;
          else inSingle = false;
        }
      } else if (char === '"') {
        inDouble = true;
      } else if (char === "'") {
        inSingle = true;
      } else if (char === '#' && (i === 0 || /\s/.test(value[i - 1]))) {
        return value.slice(0, i).trimEnd();
      }
    }
    return value.trim();
  }

  function isCompleteQuoted(value) {
    if (!value) return true;
    var quote = value.charAt(0);
    if (quote !== '"' && quote !== "'") return true;
    var inSingle = false;
    var inDouble = false;
    for (var i = 0; i < value.length; i++) {
      var char = value[i];
      if (inDouble) {
        if (char === '\\') i++;
        else if (char === '"') inDouble = false;
      } else if (inSingle) {
        if (char === "'") {
          if (value[i + 1] === "'") i++;
          else inSingle = false;
        }
      } else if (char === '"') {
        inDouble = true;
      } else if (char === "'") {
        inSingle = true;
      }
    }
    return !inSingle && !inDouble;
  }

  function parseYamlScalar(raw) {
    var value = String(raw === null || raw === undefined ? '' : raw).trim();
    if (!value) return '';

    if (value.charAt(0) === '"' && isCompleteQuoted(value)) {
      try {
        return JSON.parse(value);
      } catch (error) {
        return value.slice(1, -1);
      }
    }
    if (value.charAt(0) === "'" && value.charAt(value.length - 1) === "'" && isCompleteQuoted(value)) {
      return value.slice(1, -1).replace(/''/g, "'");
    }
    if (/^(null|~)$/i.test(value)) return '';
    return stripYamlComment(value);
  }

  function parseYaml(text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    var data = {};
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];
      if (!line.trim() || /^\s*#/.test(line)) {
        i++;
        continue;
      }

      // 只解析顶层 key: value，缩进的嵌套结构不用于本项目的字段。
      var match = line.match(/^([A-Za-z0-9_][A-Za-z0-9_-]*):(?:[ \t]*(.*))?$/);
      if (!match) {
        i++;
        continue;
      }
      var key = match[1];
      var rest = (match[2] || '').trim();

      // 块文本：key: | 或 key: >- 等（Decap 的 Markdown 字段常以这种形式保存）
      if (/^[|>](?:[+-]?\d*|\d*[+-]?)$/.test(rest)) {
        var style = rest.charAt(0);
        var indentMatch = rest.match(/\d+/);
        var explicitIndent = indentMatch ? parseInt(indentMatch[0], 10) : 0;
        i++;
        var blockLines = [];
        var indent = explicitIndent > 0 ? explicitIndent : null;
        while (i < lines.length) {
          var blockLine = lines[i];
          if (!blockLine.trim()) {
            blockLines.push('');
            i++;
            continue;
          }
          var leading = blockLine.match(/^[ \t]*/)[0].length;
          if (indent === null) indent = leading;
          if (leading < indent) break;
          blockLines.push(blockLine.slice(indent));
          i++;
        }
        while (blockLines.length && blockLines[blockLines.length - 1] === '') blockLines.pop();
        if (style === '|') {
          data[key] = blockLines.join('\n');
        } else {
          var folded = '';
          for (var b = 0; b < blockLines.length; b++) {
            if (blockLines[b] === '') {
              folded += '\n';
            } else {
              folded += (folded && !folded.endsWith('\n') ? ' ' : '') + blockLines[b];
            }
          }
          data[key] = folded;
        }
        continue;
      }

      // key: 后面没有内容，可能跟着一个 - 列表
      if (rest === '') {
        var next = i + 1;
        while (next < lines.length && !lines[next].trim()) next++;
        if (next < lines.length && /^\s*-\s+/.test(lines[next])) {
          // 先看第一项是不是“- 后面再缩进的子键”（对象列表，如附件 PDF）
          var peek = next + 1;
          while (peek < lines.length && !lines[peek].trim()) peek++;
          var isObjectList = peek < lines.length &&
            /^\s+[A-Za-z0-9_][A-Za-z0-9_-]*:/.test(lines[peek]);
          if (isObjectList) {
            var objItems = [];
            i = next;
            while (i < lines.length) {
              var objLine = lines[i];
              if (!objLine.trim()) { i++; continue; }
              var objHead = objLine.match(/^\s*-\s+(.*)$/);
              if (!objHead) break;
              var obj = {};
              // “- ”同一行可能直接带一个 key: value，也可能整行是空、子键在下一行缩进
              var headRest = objHead[1].trim();
              if (headRest) {
                var headKv = headRest.match(/^([A-Za-z0-9_][A-Za-z0-9_-]*):(?:[ \t]*(.*))?$/);
                if (headKv) {
                  obj[headKv[1]] = parseYamlScalar(headKv[2] || '');
                } else {
                  obj.value = parseYamlScalar(headRest);
                }
              }
              var itemIndent = objLine.match(/^[ \t]*/)[0].length;
              i++;
              while (i < lines.length) {
                var subLine = lines[i];
                if (!subLine.trim()) { i++; continue; }
                var subIndent = subLine.match(/^[ \t]*/)[0].length;
                if (subIndent <= itemIndent) break;
                var subKv = subLine.match(/^\s+([A-Za-z0-9_][A-Za-z0-9_-]*):(?:[ \t]*(.*))?$/);
                if (subKv) {
                  obj[subKv[1]] = parseYamlScalar(subKv[2] || '');
                }
                i++;
              }
              objItems.push(obj);
            }
            data[key] = objItems;
          } else {
            var items = [];
            i = next;
            while (i < lines.length) {
              var itemLine = lines[i];
              if (!itemLine.trim()) {
                i++;
                continue;
              }
              var itemMatch = itemLine.match(/^\s*-\s+(.*)$/);
              if (!itemMatch) break;
              items.push(parseYamlScalar(itemMatch[1]));
              i++;
            }
            data[key] = items;
          }
        } else {
          data[key] = '';
          i++;
        }
        continue;
      }

      // 引号字符串可能跨行（YAML 会把换行折叠成空格）
      if (rest.charAt(0) === '"' || rest.charAt(0) === "'") {
        var quoted = rest;
        i++;
        while (i < lines.length && !isCompleteQuoted(quoted) && /^\s+/.test(lines[i])) {
          quoted += ' ' + lines[i].trim();
          i++;
        }
        data[key] = parseYamlScalar(quoted);
        continue;
      }

      // 普通文本，可能带缩进续行
      var plain = stripYamlComment(rest);
      i++;
      while (i < lines.length) {
        var continuation = lines[i];
        if (!continuation.trim() || !/^\s+/.test(continuation)) break;
        if (/^\s*-\s+/.test(continuation)) break;
        plain += ' ' + stripYamlComment(continuation.trim());
        i++;
      }
      data[key] = /^(null|~)$/i.test(plain) ? '' : plain;
    }

    return data;
  }

  function parseMarkdownFile(text) {
    var normalized = String(text === null || text === undefined ? '' : text)
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n');

    var front = normalized.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
    if (front) {
      return {
        data: parseYaml(front[1]),
        content: normalized.slice(front[0].length).trim()
      };
    }

    var emptyFront = normalized.match(/^---[ \t]*\n---[ \t]*(?:\n|$)/);
    if (emptyFront) {
      return { data: {}, content: normalized.slice(emptyFront[0].length).trim() };
    }

    return { data: {}, content: normalized.trim() };
  }

  function scalar(value) {
    if (Array.isArray(value)) {
      return value.map(scalar).filter(Boolean).join(', ');
    }
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') return '';
    return String(value);
  }

  function splitTags(value) {
    if (value === null || value === undefined || value === '') return [];
    var rawList;
    if (Array.isArray(value)) {
      rawList = value.map(String);
    } else {
      var text = String(value).trim();
      if (text.charAt(0) === '[' && text.charAt(text.length - 1) === ']') {
        text = text.slice(1, -1);
      }
      rawList = text.split(/[,，]/);
    }

    var seen = {};
    var tags = [];
    rawList.forEach(function (item) {
      var tag = String(item).trim().replace(/^["']|["']$/g, '').trim();
      if (tag && !seen[tag]) {
        seen[tag] = true;
        tags.push(tag);
      }
    });
    return tags;
  }

  // ------------------------------------------------------------------
  // HTML 转义与 URL 处理
  // ------------------------------------------------------------------

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function decodeHtmlEntities(value) {
    return String(value)
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  }

  function dirname(path) {
    var value = String(path || '');
    var index = value.lastIndexOf('/');
    return index === -1 ? '' : value.slice(0, index + 1);
  }

  function joinRepoPath(directory, relative) {
    var parts = String(directory || '').split('/').concat(String(relative || '').split('/'));
    var result = [];
    parts.forEach(function (part) {
      if (!part || part === '.') return;
      if (part === '..') result.pop();
      else result.push(part);
    });
    return result.join('/');
  }

  // 图片字段（front matter 里的 cover）或 Markdown 里的图片地址 -> 最终可用的图片 URL。
  // 仓库内的图片统一走 raw.githubusercontent.com，这样部署前后都能看到。
  function resolveImageUrl(value, sourcePath) {
    var url = String(value === null || value === undefined ? '' : value).trim();
    if (!url) return '';

    if (/^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(url)) return url;
    if (/^https?:\/\//i.test(url)) return url;
    if (url.charAt(0) === '/' && url.charAt(1) === '/') return 'https:' + url;
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return '';
    if (!repoReady()) return '';

    var cleanPath = url.split('#')[0].split('?')[0];
    if (cleanPath.charAt(0) === '/') {
      return siteFileUrl(joinRepoPath('', cleanPath.replace(/^\/+/, '')));
    }
    return siteFileUrl(joinRepoPath(dirname(sourcePath), cleanPath));
  }

  function resolveLinkUrl(value) {
    var url = String(value === null || value === undefined ? '' : value).trim();
    if (!url) return '';
    if (/^(javascript|vbscript|data):/i.test(url)) return '';
    if (/^(https?:|mailto:|tel:)/i.test(url)) return url;
    if (url.charAt(0) === '/' && url.charAt(1) === '/') return 'https:' + url;
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return '';
    return url; // 相对链接或 #锚点
  }

  // 项目链接字段：允许 https://...、相对路径；如果只写了域名，自动补上 https://。
  function normalizeProjectLink(value) {
    var url = String(value === null || value === undefined ? '' : value).trim();
    if (!url) return '';
    if (url.charAt(0) === '/' && url.charAt(1) === '/') return 'https:' + url;
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
      return /^https?:/i.test(url) ? url : '';
    }
    if (url.charAt(0) === '/' || url.charAt(0) === '#') return url;
    return 'https://' + url;
  }

  // ------------------------------------------------------------------
  // 日期与摘要
  // ------------------------------------------------------------------

  function parseDate(raw) {
    var value = String(raw === null || raw === undefined ? '' : raw).trim();
    if (!value) return null;

    var date;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      var parts = value.split('-').map(Number);
      date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    } else {
      date = new Date(value.replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/, '$1T$2'));
    }
    return isNaN(date.getTime()) ? null : date;
  }

  function dateParts(date) {
    var formatter = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    var parts = formatter.formatToParts(date);
    var result = { year: '', month: '', day: '' };
    parts.forEach(function (part) {
      if (Object.prototype.hasOwnProperty.call(result, part.type)) {
        result[part.type] = part.value;
      }
    });
    return result;
  }

  // style: 'short' -> 2026.12.19；其它 -> 2026年12月19日
  function formatDate(raw, style) {
    var date = parseDate(raw);
    if (!date) return '';
    try {
      var parts = dateParts(date);
      if (style === 'short') {
        return parts.year + '.' + parts.month + '.' + parts.day;
      }
      return parts.year + '年' + Number(parts.month) + '月' + Number(parts.day) + '日';
    } catch (error) {
      return String(raw || '');
    }
  }

  function dateTimestamp(raw) {
    var date = parseDate(raw);
    return date ? date.getTime() : 0;
  }

  // ------------------------------------------------------------------
  // 学期归属：按日期自动归入「大一上 / 大一下 / 大二上 / 大二下 …」
  // 规则：9 月–次年 1 月是「上」学期，2 月–8 月是「下」学期；
  // 入学学期（默认 2025-09，可在 config.js 的 semesterStart 修改）算作大一上。
  // 学期编号用连续整数表示（每次加 1 就是下一个学期），方便比较和排序。
  // ------------------------------------------------------------------

  var GRADE_CN = ['一', '二', '三', '四', '五', '六', '七', '八'];

  function semesterIndexOfMonth(year, month) {
    if (month >= 9) return year * 2;
    if (month <= 1) return (year - 1) * 2;
    return (year - 1) * 2 + 1;
  }

  function semesterStartIndex() {
    var raw = String(siteConfig().semesterStart || '').trim();
    var match = raw.match(/^(\d{4})-(\d{1,2})/);
    if (match) {
      var month = Number(match[2]);
      if (month >= 1 && month <= 12) return semesterIndexOfMonth(Number(match[1]), month);
    }
    return semesterIndexOfMonth(2025, 9);
  }

  function semesterByIndex(index) {
    var offset = index - semesterStartIndex();
    if (offset < 0) {
      return { index: index, label: '入学前', range: '' };
    }
    var grade = Math.floor(offset / 2);
    var isSpring = offset % 2 === 1;
    var gradeName = '大' + (GRADE_CN[grade] || String(grade + 1));
    var academicYear = Math.floor(index / 2);
    var range = isSpring
      ? (academicYear + 1) + '.02 – ' + (academicYear + 1) + '.08'
      : academicYear + '.09 – ' + (academicYear + 1) + '.01';
    return { index: index, label: gradeName + (isSpring ? '下' : '上'), range: range };
  }

  // 把 front matter 里手写的学期（例如「大二上」）换算成学期编号；格式不对时返回 null
  function explicitSemesterIndex(name) {
    var match = String(name || '').trim().match(/^大([一二三四五六七八]|[1-8])([上下])$/);
    if (!match) return null;
    var grade = '一二三四五六七八'.indexOf(match[1]);
    var gradeNum = grade >= 0 ? grade : Number(match[1]) - 1;
    return semesterStartIndex() + gradeNum * 2 + (match[2] === '下' ? 1 : 0);
  }

  // 笔记的学期：优先用 front matter 的 semester 字段；没填（或格式不对）就按日期自动算
  function semesterInfo(dateRaw, explicitName) {
    var explicit = String(explicitName || '').trim();
    var index = explicit ? explicitSemesterIndex(explicit) : null;
    if (index === null) {
      var date = parseDate(dateRaw);
      if (!date) return { index: null, label: '', range: '' };
      var parts = dateParts(date);
      index = semesterIndexOfMonth(Number(parts.year), Number(parts.month));
    }
    return semesterByIndex(index);
  }

  function currentSemester() {
    var parts = dateParts(new Date());
    return semesterByIndex(semesterIndexOfMonth(Number(parts.year), Number(parts.month)));
  }

  function markdownToText(markdown) {
    return String(markdown || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      // 摘要里不保留标题和表格分隔行，避免出现“为什么要学 Grid Flexbox……”这种拼接
      .replace(/^\s{0,3}#{1,6}\s+.*$/gm, ' ')
      .replace(/^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/gm, ' ')
      .replace(/^\s{0,3}>\s?/gm, '')
      .replace(/^\s{0,3}([-*+]|\d+[.)])\s+/gm, '')
      .replace(/^\s*[-*_]{3,}\s*$/gm, ' ')
      .replace(/[*_~]/g, '')
      .replace(/\|/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function excerpt(markdown, limit) {
    var text = markdownToText(markdown);
    if (!text) return '';
    var characters = Array.from(text);
    var max = limit || 110;
    return characters.length > max
      ? characters.slice(0, max).join('').trimEnd() + '……'
      : text;
  }

  // ------------------------------------------------------------------
  // 轻量 Markdown -> HTML
  // 支持：标题、段落、换行、粗体、斜体、删除线、链接、图片、引用、有序/无序列表、
  //       围栏代码块、行内代码、分隔线、表格。
  // 出于安全考虑，Markdown 里的原始 HTML 会被转义成普通文字。
  // ------------------------------------------------------------------

  function renderEmphasis(text) {
    return String(text)
      .replace(/\*\*\*([^\s*](?:[\s\S]*?[^\s*])?)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*([^\s*](?:[\s\S]*?[^\s*])?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^\w])__([^\s_](?:[\s\S]*?[^\s_])?)__(?=[^\w]|$)/g, '$1<strong>$2</strong>')
      .replace(/~~([^\s~](?:[\s\S]*?[^\s~])?)~~/g, '<del>$1</del>')
      .replace(/(^|[^*])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?!\*)/g, '$1<em>$2</em>')
      .replace(/(^|[^\w])_([^\s_](?:[^_\n]*?[^\s_])?)_(?=[^\w]|$)/g, '$1<em>$2</em>');
  }

  function finishInline(text, tokens) {
    var result = text;
    for (var pass = 0; pass < 8; pass++) {
      if (result.indexOf('\u0000') === -1) break;
      result = result.replace(/\u0000(\d+)\u0000/g, function (match, index) {
        var token = tokens[Number(index)];
        return token === undefined ? match : token;
      });
    }
    return result.replace(/\u0001/g, '<br>');
  }

  function renderInline(raw, options) {
    var opts = options || {};
    var tokens = [];

    function stash(html) {
      tokens.push(html);
      return '\u0000' + (tokens.length - 1) + '\u0000';
    }

    // 两个以上空格 + 换行，或反斜杠 + 换行 => 硬换行
    var text = String(raw === null || raw === undefined ? '' : raw)
      .replace(/ {2,}\n/g, '\u0001')
      .replace(/\\\n/g, '\u0001');
    text = escapeHtml(text);

    // 行内代码先保护起来
    text = text.replace(/`([^`\n]+)`/g, function (match, code) {
      return stash('<code>' + code + '</code>');
    });

    // 图片 ![alt](src)
    text = text.replace(/!\[([^\]]*)\]\(\s*((?:[^()\s]|\([^()\s]*\))+)\s*\)/g, function (match, alt, src) {
      var url = resolveMarkdownImage(decodeHtmlEntities(src), opts.sourcePath);
      if (!url) return alt;
      return stash('<img src="' + escapeHtml(url) + '" alt="' + alt + '" loading="lazy">');
    });

    // 链接 [文字](url)，允许文字里包含已经保护起来的行内代码/图片占位符
    text = text.replace(/\[([^\]]+)\]\(\s*((?:[^()\s]|\([^()\s]*\))+)\s*\)/g, function (match, label, href) {
      var url = resolveMarkdownLink(decodeHtmlEntities(href), opts.sourcePath);
      var labelHtml = renderEmphasis(label);
      if (!url) return labelHtml;
      var external = /^https?:\/\//i.test(url);
      var attributes = external ? ' target="_blank" rel="noopener noreferrer"' : '';
      return stash('<a href="' + escapeHtml(url) + '"' + attributes + '>' + labelHtml + '</a>');
    });

    // 裸链接自动识别
    text = text.replace(/https?:\/\/[^\s\u0000\u0001]+/g, function (match) {
      var url = match;
      var trailing = '';
      while (/[.,;:!?，。；：！？、]$/.test(url)) {
        trailing = url.slice(-1) + trailing;
        url = url.slice(0, -1);
      }
      var openCount = (url.match(/\(/g) || []).length;
      var closeCount = (url.match(/\)/g) || []).length;
      while (closeCount > openCount && url.slice(-1) === ')') {
        trailing = ')' + trailing;
        url = url.slice(0, -1);
        closeCount--;
      }
      if (!url) return match;
      return stash('<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + url + '</a>') + trailing;
    });

    // 粗体、斜体、删除线
    text = renderEmphasis(text);

    return finishInline(text, tokens);
  }

  function resolveMarkdownImage(url, sourcePath) {
    return resolveImageUrl(url, sourcePath);
  }

  function resolveMarkdownLink(url) {
    return resolveLinkUrl(url);
  }

  function isBlockStart(line) {
    return /^ {0,3}#{1,6}[ \t]+\S/.test(line) ||
      /^ {0,3}(`{3,}|~{3,})/.test(line) ||
      /^ {0,3}>/.test(line) ||
      /^ {0,3}[-*+][ \t]+\S/.test(line) ||
      /^ {0,3}\d{1,9}[.)][ \t]+\S/.test(line) ||
      /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/.test(line);
  }

  function splitTableRow(line) {
    var text = String(line).trim();
    if (text.charAt(0) === '|') text = text.slice(1);
    if (text.slice(-1) === '|' && text.slice(-2) !== '\\|') text = text.slice(0, -1);

    var cells = [];
    var current = '';
    for (var i = 0; i < text.length; i++) {
      var char = text[i];
      if (char === '\\' && text[i + 1] === '|') {
        current += '|';
        i++;
      } else if (char === '|') {
        cells.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    cells.push(current.trim());
    return cells;
  }

  function tableAlignments(line) {
    var cells = splitTableRow(line);
    if (!cells.length) return null;
    var alignments = [];
    for (var i = 0; i < cells.length; i++) {
      if (!/^:?-{3,}:?$/.test(cells[i])) return null;
      var align = '';
      if (cells[i].charAt(0) === ':' && cells[i].slice(-1) === ':') align = 'center';
      else if (cells[i].slice(-1) === ':') align = 'right';
      else if (cells[i].charAt(0) === ':') align = 'left';
      alignments.push(align);
    }
    return alignments;
  }

  function isTableStart(lines, index) {
    if (index + 1 >= lines.length || lines[index].indexOf('|') === -1) return false;
    var header = splitTableRow(lines[index]);
    var alignments = tableAlignments(lines[index + 1]);
    return Boolean(alignments && header.length > 0 && header.length === alignments.length);
  }

  function renderTable(lines, start, options) {
    var header = splitTableRow(lines[start]);
    var alignments = tableAlignments(lines[start + 1]);
    var rows = [];
    var i = start + 2;
    while (i < lines.length && lines[i].trim() && lines[i].indexOf('|') !== -1) {
      rows.push(splitTableRow(lines[i]));
      i++;
    }

    function cell(tag, content, index) {
      var alignClass = alignments[index] ? ' class="align-' + alignments[index] + '"' : '';
      return '<' + tag + alignClass + '>' + renderInline(content, options) + '</' + tag + '>';
    }

    var head = header.map(function (content, index) {
      return cell('th', content, index);
    }).join('');
    var body = rows.map(function (row) {
      return '<tr>' + header.map(function (unused, index) {
        return cell('td', row[index] || '', index);
      }).join('') + '</tr>';
    }).join('');

    return {
      html: '<div class="table-wrap"><table><thead><tr>' + head + '</tr></thead>' +
        (body ? '<tbody>' + body + '</tbody>' : '') + '</table></div>',
      next: i
    };
  }

  function parseList(lines, start, ordered, options) {
    var pattern = ordered
      ? /^(\s*)(\d{1,9})[.)][ \t]+(.*)$/
      : /^(\s*)([-*+])[ \t]+(.*)$/;
    var first = lines[start].match(pattern);
    var baseIndent = first ? first[1].length : 0;
    var startNumber = ordered && first ? parseInt(first[2], 10) : 1;
    var items = [];
    var i = start;

    while (i < lines.length) {
      var line = lines[i];
      if (/^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/.test(line)) break;

      var match = line.match(pattern);
      if (!match) break;

      var indent = match[1].length;
      if (indent < baseIndent) break;

      if (indent > baseIndent) {
        if (!items.length) break;
        items[items.length - 1].push(line.slice(Math.min(indent, baseIndent + 2)));
        i++;
        continue;
      }

      items.push([match[3]]);
      var markerWidth = match[2].length + 2;
      i++;

      while (i < lines.length) {
        var nextLine = lines[i];

        if (!nextLine.trim()) {
          var j = i;
          while (j < lines.length && !lines[j].trim()) j++;
          if (j >= lines.length) {
            i = j;
            break;
          }
          var followingIndent = lines[j].match(/^\s*/)[0].length;
          var followingSameLevel = pattern.test(lines[j]) && followingIndent === baseIndent;
          if (followingSameLevel) {
            i = j;
            break;
          }
          if (followingIndent > baseIndent) {
            items[items.length - 1].push('');
            i++;
            continue;
          }
          i = j;
          break;
        }

        var lineIndent = nextLine.match(/^\s*/)[0].length;
        if (lineIndent <= baseIndent) break;

        var strip = Math.min(lineIndent, baseIndent + markerWidth);
        items[items.length - 1].push(nextLine.slice(strip));
        i++;
      }
    }

    var renderedItems = items.map(function (itemLines) {
      var inner = renderBlocks(itemLines, options);
      // 紧凑列表：去掉第一段的 <p> 包裹，视觉上更接近常见 Markdown 渲染效果。
      if (inner.indexOf('<p>') === 0) {
        var close = inner.indexOf('</p>');
        if (close !== -1) {
          inner = inner.slice(3, close) + inner.slice(close + 4);
        }
      }
      return '<li>' + inner + '</li>';
    }).join('');

    var tag = ordered ? 'ol' : 'ul';
    var startAttribute = ordered && startNumber !== 1 ? ' start="' + startNumber + '"' : '';
    return { html: '<' + tag + startAttribute + '>' + renderedItems + '</' + tag + '>', next: i };
  }

  function renderBlocks(lines, options) {
    var out = [];
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];

      if (!line.trim()) {
        i++;
        continue;
      }

      // 围栏代码块 ``` 或 ~~~
      var fence = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*([A-Za-z0-9_+-]*)[ \t]*$/);
      if (fence) {
        var fenceChar = fence[1].charAt(0);
        var fenceLength = fence[1].length;
        var language = fence[2] || '';
        var codeLines = [];
        i++;
        while (i < lines.length) {
          var closing = lines[i].match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
          if (closing && closing[1].charAt(0) === fenceChar && closing[1].length >= fenceLength) {
            i++;
            break;
          }
          codeLines.push(lines[i]);
          i++;
        }
        var codeClass = language ? ' class="language-' + escapeHtml(language) + '"' : '';
        out.push('<pre><code' + codeClass + '>' + escapeHtml(codeLines.join('\n')) + '</code></pre>');
        continue;
      }

      // 标题
      var heading = line.match(/^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/);
      if (heading) {
        var level = heading[1].length;
        out.push('<h' + level + '>' + renderInline(heading[2], options) + '</h' + level + '>');
        i++;
        continue;
      }

      // 分隔线
      if (/^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/.test(line)) {
        out.push('<hr>');
        i++;
        continue;
      }

      // 引用
      if (/^ {0,3}>/.test(line)) {
        var quoteLines = [];
        while (i < lines.length) {
          var quoteLine = lines[i];
          if (/^ {0,3}>/.test(quoteLine)) {
            quoteLines.push(quoteLine.replace(/^ {0,3}>[ \t]?/, ''));
            i++;
          } else if (quoteLine.trim() && !isBlockStart(quoteLine)) {
            quoteLines.push(quoteLine);
            i++;
          } else {
            break;
          }
        }
        out.push('<blockquote>' + renderBlocks(quoteLines, options) + '</blockquote>');
        continue;
      }

      // 表格
      if (isTableStart(lines, i)) {
        var table = renderTable(lines, i, options);
        out.push(table.html);
        i = table.next;
        continue;
      }

      // 无序列表
      if (/^ {0,3}[-*+][ \t]+\S/.test(line)) {
        var unordered = parseList(lines, i, false, options);
        out.push(unordered.html);
        i = unordered.next;
        continue;
      }

      // 有序列表
      if (/^ {0,3}\d{1,9}[.)][ \t]+\S/.test(line)) {
        var ordered = parseList(lines, i, true, options);
        out.push(ordered.html);
        i = ordered.next;
        continue;
      }

      // 段落
      var paragraph = [line];
      i++;
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
        paragraph.push(lines[i]);
        i++;
      }
      out.push('<p>' + renderInline(paragraph.join('\n'), options) + '</p>');
    }

    return out.join('\n');
  }

  function renderMarkdown(markdown, options) {
    var opts = options || {};
    var source = String(markdown === null || markdown === undefined ? '' : markdown)
      .replace(/\r\n?/g, '\n')
      .replace(/\t/g, '    ');
    if (!source.trim()) return '';
    return renderBlocks(source.split('\n'), opts).trim();
  }

  // ------------------------------------------------------------------
  // 把 Markdown 文件变成页面使用的 entry 对象
  // ------------------------------------------------------------------

  function buildEntry(collection, file, text) {
    var meta = COLLECTIONS[collection];
    var parsed = parseMarkdownFile(text);
    var data = parsed.data || {};
    var body = parsed.content || '';
    var title = scalar(data.title).trim() || file.name.replace(/\.md$/i, '');
    var date = scalar(data.date).trim();
    var cover = scalar(data.cover).trim();

    // notes 的“正文”字段名是 body，所以 Decap 会把它存成 front matter 之后的正文。
    // projects 的字段名是 description，它不是 Decap 的特殊 body 字段，会被存在 front matter 里。
    // 这里两种写法都兼容：优先使用 description 字段，没有时再读 front matter 后面的正文。
    var content = body;
    if (collection === 'projects') {
      var description = scalar(data.description).trim();
      if (description) content = description;
    }

    var entry = {
      collection: collection,
      file: file.name,
      path: file.path,
      title: title,
      date: date,
      dateLabel: formatDate(date, 'short'),
      timestamp: dateTimestamp(date),
      semester: semesterInfo(date, scalar(data.semester).trim()),
      cover: cover,
      coverUrl: resolveImageUrl(cover, file.path),
      tags: splitTags(data.tags),
      content: content,
      html: renderMarkdown(content, { sourcePath: file.path }),
      excerpt: excerpt(content, collection === 'notes' ? 110 : (collection === 'books' ? 160 : 95)),
      url: meta.detailPage ? meta.detailPage + '?file=' + encodeURIComponent(file.name) : ''
    };

    if (collection === 'books') {
      entry.author = scalar(data.author).trim();
      var rating = parseInt(scalar(data.rating), 10);
      entry.rating = rating >= 1 && rating <= 5 ? rating : 0;
    }

    if (collection === 'projects') {
      entry.link = normalizeProjectLink(scalar(data.link));
    }

    // 附件 PDF：后台 list 字段存成 [{title, file}, ...]，这里把仓库内文件路径转成可访问 URL
    entry.attachments = resolveAttachments(data.attachments, file.path);

    return entry;
  }

  // 把 front matter 里的附件列表整理成 [{title, url}]，跳过缺文件的项
  function resolveAttachments(raw, sourcePath) {
    var result = [];
    if (!raw) return result;
    var list = Array.isArray(raw) ? raw : [raw];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item) continue;
      var fileRef = typeof item === 'object' ? scalar(item.file) : scalar(item);
      var title = typeof item === 'object' ? scalar(item.title) : '';
      var url = resolveImageUrl(fileRef, sourcePath);
      if (!url) continue;
      if (!title) {
        var name = String(fileRef).split('/').pop().split('?')[0];
        title = name || '查看 PDF';
      }
      result.push({ title: title, url: url });
    }
    return result;
  }

  function compareEntries(a, b) {
    if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
    return a.title.localeCompare(b.title, 'zh-Hans-CN');
  }

  async function loadCollection(collection) {
    assertRepo();
    var meta = COLLECTIONS[collection];
    if (!meta) throw new Error('未知的内容集合：' + collection);

    var files = await listMarkdownFiles(meta.folder);
    if (!files.length) return [];

    var settled = await Promise.all(files.map(async function (file) {
      try {
        var text = await fetchMarkdown(file.path);
        return buildEntry(collection, file, text);
      } catch (error) {
        if (window.console && console.warn) {
          console.warn('[personal-site] 读取失败：' + file.path, error);
        }
        return null;
      }
    }));

    var entries = settled.filter(Boolean);
    if (!entries.length) {
      throw new ContentError('read-failed', '找到了内容文件，但一个都没能读出来，请稍后重试。');
    }
    return entries.sort(compareEntries);
  }

  function isValidMarkdownName(name) {
    return typeof name === 'string' &&
      name.length > 3 &&
      name.length <= 240 &&
      /\.md$/i.test(name) &&
      name.charAt(0) !== '.' &&
      !/[\/\\\u0000-\u001f]/.test(name);
  }

  async function loadEntry(collection, fileName) {
    assertRepo();
    var meta = COLLECTIONS[collection];
    if (!meta) throw new Error('未知的内容集合：' + collection);
    if (!isValidMarkdownName(fileName)) {
      throw new ContentError('not-found', '文件名无效，请从列表页重新进入。');
    }
    var path = meta.folder + '/' + fileName;
    var text = await fetchMarkdown(path);
    return buildEntry(collection, { name: fileName, path: path }, text);
  }

  // 暴露给 pages.js 以及调试使用（浏览器控制台里可以直接查看）。
  window.SiteContent = {
    collections: COLLECTIONS,
    repoReady: repoReady,
    isPlaceholder: isPlaceholder,
    escapeHtml: escapeHtml,
    describeError: describeError,
    loadCollection: loadCollection,
    loadEntry: loadEntry,
    renderMarkdown: renderMarkdown,
    formatDate: formatDate,
    splitTags: splitTags,
    excerpt: excerpt,
    resolveImageUrl: resolveImageUrl,
    normalizeProjectLink: normalizeProjectLink,
    // 学期归属（笔记按学期分组用）
    semesterInfo: semesterInfo,
    semesterByIndex: semesterByIndex,
    semesterStartIndex: semesterStartIndex,
    currentSemester: currentSemester,
    // 下面几个主要给自动化测试和调试用
    parseMarkdownFile: parseMarkdownFile,
    parseYaml: parseYaml,
    parseDate: parseDate
  };
})();

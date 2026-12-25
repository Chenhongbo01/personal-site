// 根据 notes/*.md 生成 feed.xml（RSS 2.0），不依赖任何第三方包。
// 用法：node scripts/build-feed.mjs
// GitHub Actions 会在 notes/ 更新后自动运行它（见 .github/workflows/update-feed.yml）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOTES_DIR = path.join(ROOT, 'notes');
const FEED_PATH = path.join(ROOT, 'feed.xml');
const TIME_ZONE = 'Asia/Shanghai';

function readConfig() {
  const text = fs.readFileSync(path.join(ROOT, 'assets/js/config.js'), 'utf8');
  const siteUrl = (text.match(/siteUrl:\s*"([^"]+)"/) || [])[1] || 'https://chenhongbo01.github.io/personal-site';
  const profileBlock = (text.match(/profile:\s*\{[\s\S]*?\n\s*\},/) || [''])[0];
  const name = (profileBlock.match(/name:\s*"([^"]+)"/) || [])[1] || 'Chen Hongbo';
  const tagline = (profileBlock.match(/tagline:\s*"([^"]+)"/) || [])[1] || '学习笔记';
  return { siteUrl: siteUrl.replace(/\/+$/, ''), name, tagline };
}

function parseFrontMatter(text) {
  const normalized = text.replace(/\r\n?/g, '\n');
  const match = normalized.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!match) return { data: {}, body: normalized };
  const data = {};
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^([A-Za-z0-9_][A-Za-z0-9_-]*):\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    data[kv[1]] = value;
  }
  return { data, body: normalized.slice(match[0].length) };
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function stripMarkdown(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/[*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function toDate(value, fallback) {
  if (value) {
    const candidate = /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(value + 'T00:00:00+08:00')
      : new Date(value);
    if (!Number.isNaN(candidate.getTime())) return candidate;
  }
  return fallback;
}

function buildFeed() {
  const { siteUrl, name, tagline } = readConfig();
  const files = fs.readdirSync(NOTES_DIR).filter((f) => /\.md$/i.test(f) && !f.startsWith('.'));
  const entries = files.map((file) => {
    const full = path.join(NOTES_DIR, file);
    const text = fs.readFileSync(full, 'utf8');
    const { data, body } = parseFrontMatter(text);
    const title = data.title || file.replace(/\.md$/i, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
    const date = toDate(data.date, fs.statSync(full).mtime);
    const excerpt = stripMarkdown(body).slice(0, 360);
    return {
      title,
      date,
      excerpt,
      tags: String(data.tags || '').replace(/^\[|\]$/g, '').split(/[,，]/).map((t) => t.trim().replace(/^["']|["']$/g, '').trim()).filter(Boolean),
      link: siteUrl + '/notes/note.html?file=' + encodeURIComponent(file)
    };
  }).sort((a, b) => b.date - a.date);

  const lastBuild = entries.length ? entries[0].date : new Date();
  const items = entries.map((e) => [
    '    <item>',
    '      <title>' + escapeXml(e.title) + '</title>',
    '      <link>' + escapeXml(e.link) + '</link>',
    '      <guid isPermaLink="true">' + escapeXml(e.link) + '</guid>',
    '      <pubDate>' + e.date.toUTCString() + '</pubDate>',
    e.excerpt ? '      <description>' + escapeXml(e.excerpt) + '</description>' : '      <description></description>',
    ...e.tags.map((t) => '      <category>' + escapeXml(t) + '</category>'),
    '    </item>'
  ].filter(Boolean).join('\n')).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>' + escapeXml(name + ' · ' + tagline) + '</title>',
    '    <link>' + escapeXml(siteUrl + '/notes/index.html') + '</link>',
    '    <atom:link href="' + escapeXml(siteUrl + '/feed.xml') + '" rel="self" type="application/rss+xml"/>',
    '    <description>' + escapeXml(name + ' 的学习笔记，内容持续更新。') + '</description>',
    '    <language>zh-CN</language>',
    '    <lastBuildDate>' + lastBuild.toUTCString() + '</lastBuildDate>',
    '    <!-- 本文件由 scripts/build-feed.mjs 根据 notes/*.md 自动生成，请勿手动编辑。 -->',
    items,
    '  </channel>',
    '</rss>',
    ''
  ].filter(Boolean).join('\n');
}

const xml = buildFeed();
fs.writeFileSync(FEED_PATH, xml, 'utf8');
const count = (xml.match(/<item>/g) || []).length;
console.log('feed.xml written: ' + count + ' item(s)');

'use strict';
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'gist.db'));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    about TEXT NOT NULL DEFAULT '',
    is_moderator INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS communities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'General',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS memberships (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, community_id)
  );

  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    link_url TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at);
  CREATE INDEX IF NOT EXISTS idx_posts_community ON posts(community_id, created_at);

  CREATE TABLE IF NOT EXISTS replies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    parent_id INTEGER REFERENCES replies(id) ON DELETE CASCADE,
    author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_replies_post ON replies(post_id, created_at);

  CREATE TABLE IF NOT EXISTS post_votes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    dir INTEGER NOT NULL CHECK (dir IN (-1, 1)),
    PRIMARY KEY (user_id, post_id)
  );

  CREATE TABLE IF NOT EXISTS reply_votes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reply_id INTEGER NOT NULL REFERENCES replies(id) ON DELETE CASCADE,
    dir INTEGER NOT NULL CHECK (dir IN (-1, 1)),
    PRIMARY KEY (user_id, reply_id)
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, post_id)
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE,
    reply_id INTEGER REFERENCES replies(id) ON DELETE CASCADE,
    reason TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    actor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE,
    reply_id INTEGER REFERENCES replies(id) ON DELETE CASCADE,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at);
`);

// Time windows for "Top" sorting, in milliseconds.
const TIME_WINDOWS = {
  '24h': 24 * 3600 * 1000,
  '72h': 72 * 3600 * 1000,
  '7d': 7 * 24 * 3600 * 1000,
  '30d': 30 * 24 * 3600 * 1000,
  '1y': 365 * 24 * 3600 * 1000,
  'all': null,
};

const POST_SELECT = `
  SELECT p.id, p.title, p.body, p.link_url, p.created_at,
         u.username AS author, c.name AS community,
         COALESCE((SELECT SUM(dir) FROM post_votes v WHERE v.post_id = p.id), 0) AS score,
         (SELECT COUNT(*) FROM replies r WHERE r.post_id = p.id) AS reply_count
  FROM posts p
  JOIN users u ON u.id = p.author_id
  JOIN communities c ON c.id = p.community_id
`;

function listPosts({ sort = 'recent', window = 'all', communityId = null, limit = 25, offset = 0 } = {}) {
  const windowMs = TIME_WINDOWS[window] ?? null;
  const since = windowMs ? Date.now() - windowMs : 0;
  const where = [];
  const params = [];
  if (communityId != null) { where.push('p.community_id = ?'); params.push(communityId); }
  if (sort === 'top' && since) { where.push('p.created_at >= ?'); params.push(since); }
  const order = sort === 'top' ? 'score DESC, p.created_at DESC' : 'p.created_at DESC';
  const sql = `${POST_SELECT}
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${order} LIMIT ? OFFSET ?`;
  return db.prepare(sql).all(...params, limit, offset);
}

function getPost(id) {
  return db.prepare(`${POST_SELECT} WHERE p.id = ?`).get(id);
}

function getReplies(postId) {
  return db.prepare(`
    SELECT r.id, r.parent_id, r.body, r.created_at, u.username AS author,
           COALESCE((SELECT SUM(dir) FROM reply_votes v WHERE v.reply_id = r.id), 0) AS score
    FROM replies r JOIN users u ON u.id = r.author_id
    WHERE r.post_id = ? ORDER BY r.created_at ASC
  `).all(postId);
}

function replyTree(replies) {
  const byId = new Map();
  const roots = [];
  for (const r of replies) { r.children = []; byId.set(r.id, r); }
  for (const r of replies) {
    const parent = r.parent_id ? byId.get(r.parent_id) : null;
    if (parent) parent.children.push(r); else roots.push(r);
  }
  return roots;
}

function searchPosts(q, limit = 50) {
  const like = `%${q.replace(/[%_\\]/g, (ch) => '\\' + ch)}%`;
  return db.prepare(`${POST_SELECT}
    WHERE p.title LIKE ? ESCAPE '\\' OR p.body LIKE ? ESCAPE '\\'
    ORDER BY p.created_at DESC LIMIT ?`).all(like, like, limit);
}

module.exports = { db, TIME_WINDOWS, listPosts, getPost, getReplies, replyTree, searchPosts };

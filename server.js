'use strict';
const path = require('path');
const express = require('express');
const { db, TIME_WINDOWS, listPosts, getPost, getReplies, replyTree, searchPosts } = require('./src/db');
const { seedIfEmpty } = require('./src/seed');
const auth = require('./src/auth');

const app = express();
const PORT = process.env.PORT || 3000;
const PAGE_SIZE = 25;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(auth.sessionMiddleware);

seedIfEmpty();

// ---------- view helpers ----------
function timeAgo(ts) {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.floor(mo / 12)}y ago`;
}

app.use((req, res, next) => {
  res.locals.timeAgo = timeAgo;
  res.locals.currentPath = req.path;
  res.locals.query = req.query;
  res.locals.unreadCount = req.user
    ? db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user.id).n
    : 0;
  next();
});

function parseSort(query) {
  const sort = query.sort === 'top' ? 'top' : 'recent';
  const window = Object.prototype.hasOwnProperty.call(TIME_WINDOWS, query.t) ? query.t : 'all';
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  return { sort, window, page };
}

function attachUserVotes(req, posts) {
  if (!req.user || posts.length === 0) return posts;
  const stmt = db.prepare('SELECT dir FROM post_votes WHERE user_id = ? AND post_id = ?');
  for (const p of posts) {
    const row = stmt.get(req.user.id, p.id);
    p.userVote = row ? row.dir : 0;
  }
  return posts;
}

function backTo(req, fallback = '/') {
  const ref = req.get('referer');
  if (ref) {
    try {
      const u = new URL(ref);
      if (u.host === req.get('host')) return u.pathname + u.search;
    } catch { /* fall through */ }
  }
  return fallback;
}

// ---------- feed ----------
app.get('/', (req, res) => {
  const { sort, window, page } = parseSort(req.query);
  const posts = listPosts({ sort, window, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  attachUserVotes(req, posts);
  res.render('home', { pageTitle: null, posts, sort, window, page, basePath: '/', pageSize: PAGE_SIZE });
});

// ---------- communities ----------
app.get('/communities', (req, res) => {
  const communities = db.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM memberships m WHERE m.community_id = c.id) AS members,
           (SELECT COUNT(*) FROM posts p WHERE p.community_id = c.id) AS post_count,
           ${req.user ? 'EXISTS(SELECT 1 FROM memberships m2 WHERE m2.community_id = c.id AND m2.user_id = ?)' : '0'} AS joined
    FROM communities c ORDER BY c.name COLLATE NOCASE
  `).all(...(req.user ? [req.user.id] : []));
  res.render('communities', { pageTitle: 'Communities', communities });
});

app.get('/g/:name', (req, res, next) => {
  const community = db.prepare('SELECT * FROM communities WHERE name = ?').get(req.params.name);
  if (!community) return next();
  const { sort, window, page } = parseSort(req.query);
  const posts = listPosts({ sort, window, communityId: community.id, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  attachUserVotes(req, posts);
  const members = db.prepare('SELECT COUNT(*) AS n FROM memberships WHERE community_id = ?').get(community.id).n;
  const joined = req.user
    ? !!db.prepare('SELECT 1 FROM memberships WHERE community_id = ? AND user_id = ?').get(community.id, req.user.id)
    : false;
  res.render('community', {
    pageTitle: `g/${community.name}`, community, posts, members, joined,
    sort, window, page, basePath: `/g/${community.name}`, pageSize: PAGE_SIZE,
  });
});

app.post('/g/:name/join', auth.requireLogin, (req, res, next) => {
  const community = db.prepare('SELECT id FROM communities WHERE name = ?').get(req.params.name);
  if (!community) return next();
  db.prepare('INSERT OR IGNORE INTO memberships (user_id, community_id, created_at) VALUES (?, ?, ?)')
    .run(req.user.id, community.id, Date.now());
  res.redirect(backTo(req, `/g/${req.params.name}`));
});

app.post('/g/:name/leave', auth.requireLogin, (req, res, next) => {
  const community = db.prepare('SELECT id FROM communities WHERE name = ?').get(req.params.name);
  if (!community) return next();
  db.prepare('DELETE FROM memberships WHERE user_id = ? AND community_id = ?').run(req.user.id, community.id);
  res.redirect(backTo(req, `/g/${req.params.name}`));
});

// ---------- explore & search ----------
app.get('/explore', (req, res) => {
  const communities = db.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM posts p WHERE p.community_id = c.id) AS post_count
    FROM communities c ORDER BY c.category, c.name COLLATE NOCASE
  `).all();
  const categories = new Map();
  for (const c of communities) {
    if (!categories.has(c.category)) categories.set(c.category, []);
    categories.get(c.category).push(c);
  }
  res.render('explore', { pageTitle: 'Explore', categories });
});

app.get('/search', (req, res) => {
  const q = (req.query.q || '').trim();
  const posts = q ? searchPosts(q) : [];
  attachUserVotes(req, posts);
  res.render('search', { pageTitle: 'Search', q, posts });
});

// ---------- posts ----------
app.get('/submit', auth.requireLogin, (req, res) => {
  const communities = db.prepare('SELECT name, title FROM communities ORDER BY name COLLATE NOCASE').all();
  res.render('submit', { pageTitle: 'New discussion', communities, error: null, values: { community: req.query.g || '' } });
});

app.post('/submit', auth.requireLogin, (req, res) => {
  const title = (req.body.title || '').trim();
  const body = (req.body.body || '').trim();
  const linkRaw = (req.body.link_url || '').trim();
  const communityName = (req.body.community || '').trim();
  const community = db.prepare('SELECT id FROM communities WHERE name = ?').get(communityName);

  let error = null;
  let link = null;
  if (!title || title.length > 300) error = 'A title is required (max 300 characters).';
  else if (!community) error = 'Pick a community for your discussion.';
  else if (!body && !linkRaw) error = 'Add some text or a link — an empty discussion is just silence.';
  if (linkRaw && !error) {
    try {
      const u = new URL(linkRaw);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('bad protocol');
      link = u.href;
    } catch { error = 'That link does not look like a valid http(s) URL.'; }
  }
  if (error) {
    const communities = db.prepare('SELECT name, title FROM communities ORDER BY name COLLATE NOCASE').all();
    return res.status(400).render('submit', {
      pageTitle: 'New discussion', communities, error,
      values: { title, body, link_url: linkRaw, community: communityName },
    });
  }
  const now = Date.now();
  const result = db.prepare('INSERT INTO posts (community_id, author_id, title, body, link_url, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(community.id, req.user.id, title, body, link, now);
  const postId = Number(result.lastInsertRowid);
  db.prepare('INSERT OR IGNORE INTO subscriptions (user_id, post_id, created_at) VALUES (?, ?, ?)').run(req.user.id, postId, now);
  db.prepare('INSERT OR IGNORE INTO post_votes (user_id, post_id, dir) VALUES (?, ?, 1)').run(req.user.id, postId);
  res.redirect(`/post/${postId}`);
});

app.get('/post/:id(\\d+)', (req, res, next) => {
  const post = getPost(req.params.id);
  if (!post) return next();
  const replies = getReplies(post.id);
  let userVote = 0, subscribed = false;
  const replyVotes = new Map();
  if (req.user) {
    const v = db.prepare('SELECT dir FROM post_votes WHERE user_id = ? AND post_id = ?').get(req.user.id, post.id);
    userVote = v ? v.dir : 0;
    subscribed = !!db.prepare('SELECT 1 FROM subscriptions WHERE user_id = ? AND post_id = ?').get(req.user.id, post.id);
    const rv = db.prepare('SELECT reply_id, dir FROM reply_votes WHERE user_id = ? AND reply_id IN (SELECT id FROM replies WHERE post_id = ?)')
      .all(req.user.id, post.id);
    for (const row of rv) replyVotes.set(row.reply_id, row.dir);
  }
  for (const r of replies) r.userVote = replyVotes.get(r.id) || 0;
  post.userVote = userVote;
  res.render('post', {
    pageTitle: post.title, post, replies: replyTree(replies), subscribed,
    reported: req.query.reported === '1',
  });
});

app.post('/post/:id(\\d+)/reply', auth.requireLogin, (req, res, next) => {
  const post = db.prepare('SELECT id, author_id FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return next();
  const body = (req.body.body || '').trim();
  if (!body) return res.redirect(`/post/${post.id}`);
  let parentId = null;
  if (req.body.parent_id) {
    const parent = db.prepare('SELECT id, author_id FROM replies WHERE id = ? AND post_id = ?').get(req.body.parent_id, post.id);
    if (parent) parentId = parent.id;
  }
  const now = Date.now();
  const result = db.prepare('INSERT INTO replies (post_id, parent_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(post.id, parentId, req.user.id, body, now);
  const replyId = Number(result.lastInsertRowid);
  db.prepare('INSERT OR IGNORE INTO subscriptions (user_id, post_id, created_at) VALUES (?, ?, ?)').run(req.user.id, post.id, now);

  // Notify everyone subscribed to the discussion, except the replier.
  const subscribers = db.prepare('SELECT user_id FROM subscriptions WHERE post_id = ? AND user_id != ?').all(post.id, req.user.id);
  const notify = db.prepare('INSERT INTO notifications (user_id, actor_id, type, post_id, reply_id, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  for (const s of subscribers) notify.run(s.user_id, req.user.id, 'reply', post.id, replyId, now);

  res.redirect(`/post/${post.id}#reply-${replyId}`);
});

// ---------- voting ----------
function handleVote(req, res, table, idColumn, targetTable) {
  if (!req.user) return res.status(401).json({ error: 'login_required' });
  const id = Number(req.params.id);
  const exists = db.prepare(`SELECT 1 FROM ${targetTable} WHERE id = ?`).get(id);
  if (!exists) return res.status(404).json({ error: 'not_found' });
  const dir = Number(req.body.dir);
  if (![1, -1, 0].includes(dir)) return res.status(400).json({ error: 'bad_dir' });
  if (dir === 0) {
    db.prepare(`DELETE FROM ${table} WHERE user_id = ? AND ${idColumn} = ?`).run(req.user.id, id);
  } else {
    db.prepare(`INSERT INTO ${table} (user_id, ${idColumn}, dir) VALUES (?, ?, ?)
                ON CONFLICT(user_id, ${idColumn}) DO UPDATE SET dir = excluded.dir`).run(req.user.id, id, dir);
  }
  const score = db.prepare(`SELECT COALESCE(SUM(dir), 0) AS s FROM ${table} WHERE ${idColumn} = ?`).get(id).s;
  res.json({ score, dir });
}

app.post('/post/:id(\\d+)/vote', (req, res) => handleVote(req, res, 'post_votes', 'post_id', 'posts'));
app.post('/reply/:id(\\d+)/vote', (req, res) => handleVote(req, res, 'reply_votes', 'reply_id', 'replies'));

// ---------- subscribe & report ----------
app.post('/post/:id(\\d+)/subscribe', auth.requireLogin, (req, res, next) => {
  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return next();
  db.prepare('INSERT OR IGNORE INTO subscriptions (user_id, post_id, created_at) VALUES (?, ?, ?)')
    .run(req.user.id, post.id, Date.now());
  res.redirect(backTo(req, `/post/${post.id}`));
});

app.post('/post/:id(\\d+)/unsubscribe', auth.requireLogin, (req, res, next) => {
  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return next();
  db.prepare('DELETE FROM subscriptions WHERE user_id = ? AND post_id = ?').run(req.user.id, post.id);
  res.redirect(backTo(req, `/post/${post.id}`));
});

app.post('/report', auth.requireLogin, (req, res) => {
  const postId = req.body.post_id ? Number(req.body.post_id) : null;
  const replyId = req.body.reply_id ? Number(req.body.reply_id) : null;
  const reason = (req.body.reason || '').trim().slice(0, 500);
  const validPost = postId && db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
  const validReply = replyId && db.prepare('SELECT post_id FROM replies WHERE id = ?').get(replyId);
  if (!validPost && !validReply) return res.redirect('/');
  db.prepare('INSERT INTO reports (reporter_id, post_id, reply_id, reason, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, validPost ? postId : (validReply ? validReply.post_id : null), validReply ? replyId : null, reason, Date.now());
  const target = validPost ? postId : validReply.post_id;
  res.redirect(`/post/${target}?reported=1`);
});

// ---------- notifications ----------
app.get('/notifications', auth.requireLogin, (req, res) => {
  const notifications = db.prepare(`
    SELECT n.id, n.type, n.is_read, n.created_at, n.post_id, n.reply_id,
           a.username AS actor, p.title AS post_title,
           r.body AS reply_body
    FROM notifications n
    JOIN users a ON a.id = n.actor_id
    LEFT JOIN posts p ON p.id = n.post_id
    LEFT JOIN replies r ON r.id = n.reply_id
    WHERE n.user_id = ? ORDER BY n.created_at DESC LIMIT 100
  `).all(req.user.id);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  res.render('notifications', { pageTitle: 'Notifications', notifications });
});

// ---------- auth ----------
app.get('/auth/register', (req, res) => {
  if (req.user) return res.redirect('/');
  res.render('register', { pageTitle: 'Create account', error: null, values: {} });
});

app.post('/auth/register', (req, res) => {
  const username = (req.body.username || '').trim();
  const password = req.body.password || '';
  let error = null;
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) error = 'Username must be 3–24 characters: letters, numbers, underscores.';
  else if (password.length < 8) error = 'Password must be at least 8 characters.';
  else if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) error = 'That username is taken.';
  if (error) return res.status(400).render('register', { pageTitle: 'Create account', error, values: { username } });
  const result = db.prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)')
    .run(username, auth.hashPassword(password), Date.now());
  const token = auth.createSession(Number(result.lastInsertRowid));
  auth.setSessionCookie(res, token);
  res.redirect('/');
});

app.get('/auth/login', (req, res) => {
  if (req.user) return res.redirect('/');
  res.render('login', { pageTitle: 'Login', error: null, values: {}, next: req.query.next || '/' });
});

app.post('/auth/login', (req, res) => {
  const username = (req.body.username || '').trim();
  const password = req.body.password || '';
  const nextUrl = (req.body.next || '/').startsWith('/') ? req.body.next || '/' : '/';
  const user = db.prepare('SELECT id, password_hash FROM users WHERE username = ?').get(username);
  if (!user || !auth.verifyPassword(password, user.password_hash)) {
    return res.status(401).render('login', {
      pageTitle: 'Login', error: 'Wrong username or password.', values: { username }, next: nextUrl,
    });
  }
  const token = auth.createSession(user.id);
  auth.setSessionCookie(res, token);
  res.redirect(nextUrl);
});

app.post('/auth/logout', (req, res) => {
  auth.destroySession(req.sessionToken);
  auth.clearSessionCookie(res);
  res.redirect('/');
});

// ---------- profiles & settings ----------
app.get('/u/:username', (req, res, next) => {
  const person = db.prepare('SELECT id, username, about, created_at FROM users WHERE username = ?').get(req.params.username);
  if (!person) return next();
  const posts = db.prepare(`
    SELECT p.id, p.title, p.created_at, c.name AS community,
           COALESCE((SELECT SUM(dir) FROM post_votes v WHERE v.post_id = p.id), 0) AS score,
           (SELECT COUNT(*) FROM replies r WHERE r.post_id = p.id) AS reply_count
    FROM posts p JOIN communities c ON c.id = p.community_id
    WHERE p.author_id = ? ORDER BY p.created_at DESC LIMIT 50
  `).all(person.id);
  const replies = db.prepare(`
    SELECT r.id, r.body, r.created_at, r.post_id, p.title AS post_title
    FROM replies r JOIN posts p ON p.id = r.post_id
    WHERE r.author_id = ? ORDER BY r.created_at DESC LIMIT 50
  `).all(person.id);
  res.render('profile', { pageTitle: `u/${person.username}`, person, posts, replies });
});

app.get('/settings', auth.requireLogin, (req, res) => {
  res.render('settings', { pageTitle: 'Settings', message: null, error: null });
});

app.post('/settings/about', auth.requireLogin, (req, res) => {
  db.prepare('UPDATE users SET about = ? WHERE id = ?').run((req.body.about || '').trim().slice(0, 500), req.user.id);
  req.user.about = (req.body.about || '').trim().slice(0, 500);
  res.render('settings', { pageTitle: 'Settings', message: 'Profile updated.', error: null });
});

app.post('/settings/password', auth.requireLogin, (req, res) => {
  const current = req.body.current_password || '';
  const fresh = req.body.new_password || '';
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!auth.verifyPassword(current, row.password_hash)) {
    return res.status(400).render('settings', { pageTitle: 'Settings', message: null, error: 'Current password is wrong.' });
  }
  if (fresh.length < 8) {
    return res.status(400).render('settings', { pageTitle: 'Settings', message: null, error: 'New password must be at least 8 characters.' });
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(auth.hashPassword(fresh), req.user.id);
  res.render('settings', { pageTitle: 'Settings', message: 'Password changed.', error: null });
});

// ---------- static pages ----------
app.get('/privacy', (req, res) => res.render('static_page', { pageTitle: 'Privacy Policy', page: 'privacy' }));
app.get('/terms', (req, res) => res.render('static_page', { pageTitle: 'Terms of Service', page: 'terms' }));

// ---------- errors ----------
app.use((req, res) => res.status(404).render('error', { pageTitle: 'Not found', code: 404, message: 'This page does not exist. The gist has moved on.' }));
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error(err);
  res.status(500).render('error', { pageTitle: 'Server error', code: 500, message: 'Something broke on our side. Try again shortly.' });
});

app.listen(PORT, () => console.log(`Gist running at http://localhost:${PORT}`));

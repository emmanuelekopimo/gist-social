'use strict';
const { db } = require('./db');
const { hashPassword } = require('./auth');

const HOUR = 3600 * 1000;

const COMMUNITIES = [
  // [name, title, description, category]
  ['politics', 'Politics', 'Elections, governance and policy talk.', 'Business & Politics'],
  ['geopolitics', 'Geopolitics', 'Global power plays and world affairs.', 'Business & Politics'],
  ['career', 'Career', 'Jobs, promotions, office wahala.', 'Career'],
  ['freelancing', 'Freelancing', 'Clients, gigs and getting paid.', 'Career'],
  ['programming', 'Programming', 'Code, bugs and everything between.', 'Tech & Code'],
  ['webdevelopment', 'Web Development', 'Frontend, backend, full stack gist.', 'Tech & Code'],
  ['design', 'Design', 'UI, UX, branding and visual craft.', 'Tech & Code'],
  ['blogging', 'Blogging', 'Writing online and growing an audience.', 'Tech & Code'],
  ['movies', 'Movies', 'Nollywood, Hollywood and everything cinema.', 'Entertainment & Music'],
  ['music', 'Music', 'Afrobeats to alté and beyond.', 'Entertainment & Music'],
  ['anime', 'Anime', 'Series, manga and otaku culture.', 'Entertainment & Music'],
  ['celebrities', 'Celebrities', 'Celebrity news and pop culture gist.', 'Entertainment & Music'],
  ['gaming', 'Gaming', 'Console, PC and mobile gaming.', 'Entertainment & Music'],
  ['general', 'General', 'Anything and everything.', 'General'],
  ['conspiracytheories', 'Conspiracy Theories', 'Tinfoil hats welcome. Stay curious.', 'General'],
  ['crashouts', 'Crashouts', 'Rant it out. We dey feel you.', 'General'],
  ['finance', 'Finance', 'Money management and financial literacy.', 'Investment & Finance'],
  ['trading', 'Trading', 'Stocks, forex and crypto talk.', 'Investment & Finance'],
  ['history', 'History', 'Old stories, archives and how we got here.', 'Knowledge & History'],
  ['philosophy', 'Philosophy', 'Big questions, deep thinking.', 'Knowledge & History'],
  ['travel', 'Travel', 'Japa stories, trips and destinations.', 'Lifestyle & Travel'],
  ['culture', 'Culture', 'Traditions, language and modern life.', 'Lifestyle & Travel'],
  ['dating', 'Dating', 'Love, situationships and heartbreak.', 'Love & Dating'],
  ['religion', 'Religion', 'Faith, belief and respectful debate.', 'Religion & Culture'],
  ['campuslife', 'Campus Life', 'Lectures, hostels and student hustle.', 'School & Academics'],
  ['sports', 'Sports', 'Every sport, every league.', 'Sports & Betting'],
  ['football', 'Football', 'The beautiful game, home and abroad.', 'Sports & Betting'],
  ['technology', 'Technology', 'Gadgets, trends and the future.', 'Technology'],
  ['startups', 'Startups', 'Building, funding and shipping.', 'Technology'],
  ['hardware', 'Hardware', 'PCs, phones, repairs and specs.', 'Technology'],
  ['business', 'Business', 'Entrepreneurship and market moves.', 'Technology'],
];

const USERS = [
  'demo', 'chidi_codes', 'amaka_writes', 'tunde_fx', 'mmesoma', 'big_dave',
  'kelechi', 'zainab_o', 'wale_designs', 'efe_gaming', 'ada_travels', 'samuel_k', 'ify_lagos',
];

const POSTS = [
  {
    community: 'programming', author: 'chidi_codes', hoursAgo: 2, votes: 8,
    title: 'Junior devs: stop memorizing syntax, start reading error messages',
    body: 'I mentor a few juniors and the biggest jump I see is when someone actually READS the stack trace instead of panicking. The error message is literally telling you the file and line. Half of debugging is just reading slowly. What clicked for you when you were starting out?',
    replies: [
      { author: 'demo', hoursAgo: 1.5, votes: 3, body: 'For me it was learning to reproduce the bug before fixing it. If you can\'t make it happen on purpose, you don\'t understand it yet.', children: [
        { author: 'chidi_codes', hoursAgo: 1, votes: 2, body: 'This one is gold. Reproduce first, fix later.' },
      ]},
      { author: 'zainab_o', hoursAgo: 0.8, votes: 1, body: 'console.log carried my whole first year, no shame.' },
    ],
  },
  {
    community: 'finance', author: 'tunde_fx', hoursAgo: 5, votes: 12,
    title: 'Emergency fund before investing. Please. I beg.',
    body: 'Seen too many people put their last savings into "opportunities" then one family emergency wipes them out and they sell at a loss. Three months of expenses in a boring savings account first. It is not sexy but it works.',
    replies: [
      { author: 'mmesoma', hoursAgo: 4, votes: 4, body: 'Facts. Peace of mind is also a return on investment.' },
      { author: 'big_dave', hoursAgo: 3, votes: -1, body: 'Counterpoint: inflation is eating that savings account alive.', children: [
        { author: 'tunde_fx', hoursAgo: 2.5, votes: 3, body: 'True, but the emergency fund is insurance, not investment. Different job entirely.' },
      ]},
    ],
  },
  {
    community: 'football', author: 'big_dave', hoursAgo: 8, votes: 15,
    title: 'Super Eagles midfield conversation — who starts?',
    body: 'If everybody is fit, give me your starting midfield three and defend it. No sentiment picks, I want actual reasoning about pressing structure and ball progression.',
    replies: [
      { author: 'kelechi', hoursAgo: 7, votes: 5, body: 'Balance over big names every time. One destroyer, one carrier, one creator. Pick accordingly.' },
      { author: 'efe_gaming', hoursAgo: 6, votes: 2, body: 'Any midfield works if the fullbacks behave themselves for once.' },
    ],
  },
  {
    community: 'dating', author: 'mmesoma', hoursAgo: 12, votes: 9,
    title: 'Is "we\'re just talking" a relationship status now?',
    body: 'Eight months of "just talking". Eight months! At what point does talking become something? Genuinely asking because the ambiguity is a full time job.',
    replies: [
      { author: 'ify_lagos', hoursAgo: 11, votes: 6, body: 'If it takes 8 months to define, the definition is "no". Sorry.' },
      { author: 'samuel_k', hoursAgo: 10, votes: 2, body: 'Clarity is free. Ask the question directly and watch the response speed.' },
      { author: 'amaka_writes', hoursAgo: 9, votes: 3, body: 'The talking stage is a waiting room with no doctor.' },
    ],
  },
  {
    community: 'technology', author: 'zainab_o', hoursAgo: 18, votes: 11,
    title: 'Cheap phones in 2026 are genuinely good and nobody talks about it',
    body: 'Midrange phones now have 120Hz screens, decent cameras and 2-day battery. The flagship upgrade cycle is mostly marketing at this point. What phone are you using and would you actually recommend it?',
    replies: [
      { author: 'wale_designs', hoursAgo: 15, votes: 2, body: 'Only thing flagships still win big on is camera consistency. Everything else has converged.' },
    ],
  },
  {
    community: 'campuslife', author: 'kelechi', hoursAgo: 26, votes: 7,
    title: 'Lecturer said "the course outline is a suggestion" — exam loading',
    body: 'How do you prepare for an exam when the lecturer teaches chapter 1-4 and tests chapter 1-9? Asking for myself. I am the friend.',
    replies: [
      { author: 'demo', hoursAgo: 20, votes: 4, body: 'Past questions. The syllabus changes, the questions never do.' },
      { author: 'mmesoma', hoursAgo: 19, votes: 2, body: 'Find the one coursemate who somehow knows everything and become their best friend. Works every time.' },
    ],
  },
  {
    community: 'startups', author: 'ify_lagos', hoursAgo: 30, votes: 6,
    title: 'We shut down our startup last month. AMA about what actually killed it.',
    body: 'Two years, small team, decent product. What killed us was not competition — it was 9 months of runway spent building features nobody asked for. Ask me anything, I would rather you learn from our receipts.',
    replies: [
      { author: 'chidi_codes', hoursAgo: 28, votes: 3, body: 'Respect for the honesty. What would you build differently first?', children: [
        { author: 'ify_lagos', hoursAgo: 27, votes: 4, body: 'A landing page and 50 customer interviews before a single line of product code. We did it backwards.' },
      ]},
    ],
  },
  {
    community: 'music', author: 'amaka_writes', hoursAgo: 40, votes: 10,
    title: 'Album tracklists are too long now and it\'s ruining replay value',
    body: '18 tracks where 10 would slap. Streaming economics turned albums into playlists. Give me a tight 40-minute project any day. Which recent album actually justified its runtime?',
    replies: [
      { author: 'efe_gaming', hoursAgo: 36, votes: 2, body: 'The skip button has never been busier.' },
    ],
  },
  {
    community: 'travel', author: 'ada_travels', hoursAgo: 50, votes: 14,
    title: 'Japa diaries: the things nobody tells you before you relocate',
    body: 'Everybody talks about the visa. Nobody talks about the loneliness of month three, learning to cook properly, or how expensive "small small" things add up. Sharing my honest list in the replies. Add yours.',
    replies: [
      { author: 'ada_travels', hoursAgo: 49, votes: 5, body: '1) Your first winter will humble you. 2) Credit history is a video game you start at level 0. 3) Calls home hit different at 11pm.' },
      { author: 'samuel_k', hoursAgo: 45, votes: 3, body: 'The loneliness part is real. Join something — anything — in your first month. Church, gym, chess club, whatever.' },
    ],
  },
  {
    community: 'crashouts', author: 'efe_gaming', hoursAgo: 60, votes: 13,
    title: 'NEPA took light at 98% of a ranked match. I need to scream.',
    body: 'Ninety. Eight. Percent. We were winning. I am not okay. Generator people are now my sworn enemies too because the fuel finished same day. Rant over. Rant NOT over actually.',
    replies: [
      { author: 'big_dave', hoursAgo: 55, votes: 4, body: 'This is the content I subscribed for. Pele, warrior.' },
      { author: 'kelechi', hoursAgo: 52, votes: 2, body: 'Inverter gang dey recruit. Join us and know peace.' },
    ],
  },
  {
    community: 'design', author: 'wale_designs', hoursAgo: 70, votes: 5,
    title: 'Hot take: your portfolio needs 4 great projects, not 12 okay ones',
    body: 'Reviewed 30+ portfolios this month. The ones that stood out had few projects with deep case studies — problem, process, tradeoffs, results. Quantity reads as insecurity. Depth reads as competence.',
    replies: [
      { author: 'zainab_o', hoursAgo: 65, votes: 2, body: 'Same in engineering portfolios honestly. One well-documented project beats ten forks.' },
    ],
  },
  {
    community: 'politics', author: 'samuel_k', hoursAgo: 80, votes: 4,
    title: 'Local government autonomy: the most underrated issue on the ballot',
    body: 'Everyone argues about the presidency while the tier of government closest to your street has no real budget power. If your gutter, primary school and health center depend on LG funds, this should be your number one issue. Change my mind.',
    replies: [
      { author: 'tunde_fx', hoursAgo: 75, votes: 3, body: 'Accountability follows money. No autonomy, no accountability. Simple.' },
    ],
  },
  {
    community: 'conspiracytheories', author: 'big_dave', hoursAgo: 90, votes: 6,
    title: 'Mild conspiracy: phone batteries degrade faster right before new models launch',
    body: 'I have no evidence. I have vibes and a phone that suddenly cannot pass 2pm without a charger, two weeks before a launch event. Coincidence?? Discuss.',
    replies: [
      { author: 'zainab_o', hoursAgo: 85, votes: 3, body: 'As a tech person: it\'s confirmation bias. As a phone owner: they\'re after us.' },
    ],
  },
  {
    community: 'movies', author: 'ify_lagos', hoursAgo: 100, votes: 7,
    title: 'Nollywood\'s new wave of thrillers deserves a global stage',
    body: 'The cinematography and sound design in recent releases are on another level compared to five years ago. Budget discipline plus real writers rooms are showing. What\'s the best one you\'ve seen this year?',
    replies: [],
  },
  {
    community: 'career', author: 'demo', hoursAgo: 110, votes: 8,
    title: 'I negotiated my first salary raise using a simple brag document',
    body: 'Kept a running doc of everything I shipped, problems I solved and numbers I moved for 6 months. Walked into the review with receipts instead of feelings. 22% raise. Highly recommend the habit — start yours today.',
    replies: [
      { author: 'amaka_writes', hoursAgo: 105, votes: 4, body: 'HR person here: this works because it makes your manager\'s case FOR them. They copy-paste your doc into the promo request.' },
      { author: 'kelechi', hoursAgo: 102, votes: 1, body: 'Starting mine today. Thanks for this.' },
    ],
  },
  {
    community: 'religion', author: 'samuel_k', hoursAgo: 130, votes: 3,
    title: 'Can we have interfaith dialogue without anyone shouting? An experiment.',
    body: 'House rules for this thread: steelman the other side before you reply, no insults, quote accurately. Topic: what your faith teaches about how to treat strangers. Go.',
    replies: [
      { author: 'mmesoma', hoursAgo: 120, votes: 2, body: 'Love this format. Hospitality to strangers is basically a command in every tradition I know.' },
    ],
  },
  {
    community: 'trading', author: 'tunde_fx', hoursAgo: 150, votes: 5,
    title: 'Journal every trade or stay confused forever',
    body: 'Six months of journaling showed me 80% of my losses came from revenge trades after a loss. The pattern was invisible until it was on paper. Your broker knows your patterns — shouldn\'t you?',
    replies: [],
  },
  {
    community: 'history', author: 'amaka_writes', hoursAgo: 170, votes: 9,
    title: 'Old newspaper archives are the best free entertainment on the internet',
    body: 'Spent the weekend reading digitized papers from the 1960s. The ads alone are a masterclass in how much and how little changes. Headlines about traffic, rent and football arguments — we have always been like this.',
    replies: [
      { author: 'samuel_k', hoursAgo: 160, votes: 2, body: 'The letters to the editor are undefeated. Pure vintage crashouts.' },
    ],
  },
  {
    community: 'webdevelopment', author: 'zainab_o', hoursAgo: 200, votes: 6,
    title: 'Your site does not need 14 build tools. Signed, someone who removed 12.',
    body: 'Migrated a client project from a tangled build pipeline to nearly zero tooling. Build time went from 4 minutes to 6 seconds. The web platform has caught up — check what you can delete before you add.',
    replies: [
      { author: 'chidi_codes', hoursAgo: 190, votes: 3, body: 'Deleting code is the most senior thing you can do.' },
    ],
  },
  {
    community: 'general', author: 'ify_lagos', hoursAgo: 240, votes: 10,
    title: 'What is a small purchase (under ₦20k) that improved your life the most?',
    body: 'Mine: a proper kettle. Instant noodles empire upgraded. Your turn — cheap things, outsized joy.',
    replies: [
      { author: 'ada_travels', hoursAgo: 230, votes: 4, body: 'Blackout curtains. Sleep quality went from 4/10 to cinema mode.' },
      { author: 'efe_gaming', hoursAgo: 225, votes: 3, body: 'A phone stand. Sounds like nothing, changed everything.' },
      { author: 'wale_designs', hoursAgo: 220, votes: 2, body: 'Good scissors. You never notice bad scissors until you use good ones.' },
    ],
  },
  {
    community: 'anime', author: 'efe_gaming', hoursAgo: 280, votes: 4,
    title: 'Manga readers, how do you avoid spoiling the anime for yourselves?',
    body: 'I read ahead, then sit in anime discussion threads pretending to be shocked. The acting is exhausting. Is there a better way to live?',
    replies: [
      { author: 'kelechi', hoursAgo: 270, votes: 1, body: 'There is no better way. We are all actors here.' },
    ],
  },
  {
    community: 'business', author: 'big_dave', hoursAgo: 320, votes: 7,
    title: 'Small business owners: your price is not the problem, your positioning is',
    body: 'Stopped competing on price, started selling reliability — same product, clearer promise, delivery guarantee. Customers who left over ₦500 came back and referred friends. Cheap customers are the most expensive ones.',
    replies: [],
  },
  {
    community: 'philosophy', author: 'mmesoma', hoursAgo: 360, votes: 5,
    title: 'If you replace every part of a danfo over 20 years, is it the same danfo?',
    body: 'Ship of Theseus but make it Lagos. The conductor says yes, the mechanic says no, the passengers just want to reach their stop. What say you?',
    replies: [
      { author: 'ify_lagos', hoursAgo: 350, votes: 3, body: 'It is the same danfo as long as the driver still owes the same agbero. Continuity of debt is continuity of identity.' },
    ],
  },
  {
    community: 'freelancing', author: 'wale_designs', hoursAgo: 400, votes: 8,
    title: '50% upfront or no project. The rule that saved my freelance career.',
    body: 'Learned this after chasing an invoice for four months. Serious clients never argue with a deposit — only the future ghost-clients do. It filters perfectly. What payment terms do you swear by?',
    replies: [
      { author: 'amaka_writes', hoursAgo: 390, votes: 3, body: 'Milestone payments for anything over 2 weeks. Nobody holds all the risk.' },
    ],
  },
  {
    community: 'celebrities', author: 'ify_lagos', hoursAgo: 450, votes: 3,
    title: 'Celebrity apology videos have a formula and I can\'t unsee it',
    body: 'Grey hoodie or plain tee. Natural lighting. "I\'ve had time to reflect." Slight pause. The formula is so consistent there must be a PR template floating around. What\'s the tell that an apology is real?',
    replies: [],
  },
  {
    community: 'geopolitics', author: 'samuel_k', hoursAgo: 500, votes: 4,
    title: 'Undersea cables are the most important infrastructure nobody thinks about',
    body: 'A handful of cables carry nearly all intercontinental internet traffic. One anchor drag and whole regions feel it — we experienced it firsthand not long ago. Why is this not a bigger conversation?',
    replies: [
      { author: 'zainab_o', hoursAgo: 480, votes: 2, body: 'That cable cut week was an involuntary digital detox for the whole coast. Never again.' },
    ],
  },
  {
    community: 'hardware', author: 'chidi_codes', hoursAgo: 550, votes: 5,
    title: 'Bought a used ThinkPad instead of a new laptop. Zero regrets.',
    body: 'Half the price, better keyboard, easy to repair, battery swap took 10 minutes with a screwdriver. The used business laptop market is the best kept secret in tech. Specs in the replies if anyone wants.',
    replies: [
      { author: 'demo', hoursAgo: 540, votes: 2, body: 'Which model? I\'ve been eyeing this route.' },
    ],
  },
  {
    community: 'culture', author: 'ada_travels', hoursAgo: 600, votes: 6,
    title: 'Our proverbs need a comeback in everyday conversation',
    body: 'Grandma settles entire arguments with one proverb while we type paragraphs. There\'s compression technology in those sayings that we\'re sleeping on. Drop your favorite and its meaning.',
    replies: [
      { author: 'mmesoma', hoursAgo: 590, votes: 3, body: '"However far the stream flows, it never forgets its source." Never needs explaining, always lands.' },
    ],
  },
  {
    community: 'sports', author: 'kelechi', hoursAgo: 650, votes: 4,
    title: 'Basketball is quietly growing here and the pace is impressive',
    body: 'More courts, more school leagues, more scouts showing up. In five years the pipeline will surprise people. Anyone else following the local leagues?',
    replies: [],
  },
  {
    community: 'blogging', author: 'amaka_writes', hoursAgo: 700, votes: 7,
    title: 'I published weekly for a year. Here is the honest math.',
    body: '52 posts. 3 went viral-ish, 40 did numbers only my mother saw, 9 landed me actual paid work. The 9 are why you write. Consistency is not about every post winning — it\'s about being findable when it matters.',
    replies: [
      { author: 'ify_lagos', hoursAgo: 690, votes: 4, body: 'The portfolio effect is real. People hire the person who showed up 52 times.' },
    ],
  },
];

function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (count > 0) return false;

  const now = Date.now();
  const insertUser = db.prepare('INSERT INTO users (username, password_hash, about, is_moderator, created_at) VALUES (?, ?, ?, ?, ?)');
  const insertCommunity = db.prepare('INSERT INTO communities (name, title, description, category, created_at) VALUES (?, ?, ?, ?, ?)');
  const insertMembership = db.prepare('INSERT OR IGNORE INTO memberships (user_id, community_id, created_at) VALUES (?, ?, ?)');
  const insertPost = db.prepare('INSERT INTO posts (community_id, author_id, title, body, link_url, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const insertReply = db.prepare('INSERT INTO replies (post_id, parent_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)');
  const insertPostVote = db.prepare('INSERT OR IGNORE INTO post_votes (user_id, post_id, dir) VALUES (?, ?, ?)');
  const insertSubscription = db.prepare('INSERT OR IGNORE INTO subscriptions (user_id, post_id, created_at) VALUES (?, ?, ?)');
  const insertReplyVote = db.prepare('INSERT OR IGNORE INTO reply_votes (user_id, reply_id, dir) VALUES (?, ?, ?)');

  const userIds = {};
  const demoHash = hashPassword('gist1234');
  for (const name of USERS) {
    const about = name === 'demo' ? 'Demo account. Login: demo / gist1234' : `Just here for the gist. — ${name}`;
    const res = insertUser.run(name, demoHash, about, name === 'demo' ? 1 : 0, now - 90 * 24 * HOUR);
    userIds[name] = Number(res.lastInsertRowid);
  }

  const communityIds = {};
  for (const [name, title, description, category] of COMMUNITIES) {
    const res = insertCommunity.run(name, title, description, category, now - 120 * 24 * HOUR);
    communityIds[name] = Number(res.lastInsertRowid);
  }

  // Give each community a few members so counts look alive.
  const userList = USERS.map((u) => userIds[u]);
  COMMUNITIES.forEach(([name], i) => {
    const memberCount = 3 + (i % 6);
    for (let j = 0; j < memberCount; j++) {
      insertMembership.run(userList[(i + j) % userList.length], communityIds[name], now - 60 * 24 * HOUR);
    }
  });

  // Voters cycle through users deterministically, skipping the author.
  function castVotes(insertVote, targetId, authorId, votes) {
    let remaining = Math.abs(votes);
    const dir = votes >= 0 ? 1 : -1;
    for (const uid of userList) {
      if (remaining === 0) break;
      if (uid === authorId) continue;
      insertVote.run(uid, targetId, dir);
      remaining--;
    }
  }

  function addReplies(postId, parentId, replies) {
    for (const r of replies || []) {
      const authorId = userIds[r.author];
      const res = insertReply.run(postId, parentId, authorId, r.body, now - r.hoursAgo * HOUR);
      const replyId = Number(res.lastInsertRowid);
      if (r.votes) castVotes(insertReplyVote, replyId, authorId, r.votes);
      addReplies(postId, replyId, r.children);
    }
  }

  for (const p of POSTS) {
    const authorId = userIds[p.author];
    const res = insertPost.run(communityIds[p.community], authorId, p.title, p.body, p.link_url || null, now - p.hoursAgo * HOUR);
    const postId = Number(res.lastInsertRowid);
    insertSubscription.run(authorId, postId, now - p.hoursAgo * HOUR);
    castVotes(insertPostVote, postId, authorId, p.votes);
    addReplies(postId, null, p.replies);
  }

  return true;
}

module.exports = { seedIfEmpty };

if (require.main === module) {
  const seeded = seedIfEmpty();
  console.log(seeded ? 'Database seeded.' : 'Database already has data — skipped.');
}

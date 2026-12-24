// How many of Botto's auto replies someone has collected. Each one is said to a given person
// once (see chat.js), and `heard` on the reply records who has had it.
exports.repliesCollected = function (db, discordId) {
    const replies = Object.values(db.ch.auto ?? {}).filter(a => a.type === 'reply');
    return { count: replies.filter(a => a.heard?.[discordId]).length, total: replies.length };
};

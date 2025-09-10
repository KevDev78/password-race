const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http, { cors: { origin: "*" } });

app.use(express.static('public'));

// Game data (server-side authoritative)
const levels = {
  easy:  { info: ["Name: Rahul Dev Sharma", "Pet: Bruno", "Birth Year: 2003"], password: "Bruno2003" },
  medium:{ info: ["Name: Neha Rachel Thomas", "Pet: Rockey", "Birth Year: 1975"], password: "RockeyRachel95" },
  hard:  { info: ["Name: Rohan Gopi Iyer", "Favorite Movie: Inception", "Hobby: Coding"], password: "InceptR0han!" }
};
const order = ["easy", "medium", "hard"];

let scores = {};      // { teamName: points }
let teamLevels = {};  // { teamName: levelIndex }

function makeHint(pw) {
  const first = pw.charAt(0);
  const len = pw.length;
  const charset = [];
  if (/[a-z]/.test(pw)) charset.push('lowercase');
  if (/[A-Z]/.test(pw)) charset.push('uppercase');
  if (/[0-9]/.test(pw)) charset.push('digits');
  if (/[^A-Za-z0-9]/.test(pw)) charset.push('symbols');
  return { first, len, charset };
}

io.on('connection', (socket) => {
  console.log('New connection', socket.id);

  // team joins (teamName must be unique per team)
  socket.on('join', (teamName) => {
    socket.teamName = teamName;
    if (teamName && teamLevels[teamName] === undefined) teamLevels[teamName] = 0;
    const idx = teamLevels[teamName] || 0;
    const levelKey = order[idx];
    const profile = levels[levelKey].info;
    // send current profile only to the joining socket (keeps other level info secret)
    socket.emit('profile', { level: levelKey, profile });
    io.emit('scoreboard', scores);
  });

  // handle guess from a team
  socket.on('guess', (data) => {
    const { teamName, guess } = data || {};
    if (!teamName) return;
    const idx = teamLevels[teamName] || 0;
    const levelKey = order[idx];
    if (!levelKey) return;
    const correct = levels[levelKey].password;
    if (typeof guess !== 'string') {
      socket.emit('wrong');
      return;
    }
    if (guess.trim() === correct) {
      scores[teamName] = (scores[teamName] || 0) + 1;
      teamLevels[teamName] = idx + 1;
      // next level profile (or null if completed)
      const nextIdx = teamLevels[teamName];
      const nextLevelKey = order[nextIdx];
      const nextProfile = nextLevelKey ? levels[nextLevelKey].info : null;

      io.emit('scoreboard', scores);
      socket.emit('correct', { nextLevel: nextLevelKey || null, profile: nextProfile });
      // Optionally: notify all players that teamName advanced
      io.emit('announcement', `${teamName} cracked ${levelKey.toUpperCase()}!`);
    } else {
      socket.emit('wrong');
    }
  });

  // hint request (server calculates hint from server-side password)
  socket.on('requestHint', (teamName) => {
    const idx = teamLevels[teamName] || 0;
    const levelKey = order[idx];
    if (!levelKey) { socket.emit('hint', null); return; }
    const hint = makeHint(levels[levelKey].password);
    socket.emit('hint', hint);
  });

  socket.on('disconnect', () => {
    // no-op; teams persist by name in server memory
    console.log('Disconnected', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => console.log(`Server listening on port ${PORT}`));


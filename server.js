const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const webpush = require('web-push');
const fs = require('fs');

app.use(express.json());
app.use(express.static('public'));

let vapidKeys;
if (fs.existsSync('vapid.json')) {
  vapidKeys = JSON.parse(fs.readFileSync('vapid.json'));
} else {
  vapidKeys = webpush.generateVAPIDKeys();
  fs.writeFileSync('vapid.json', JSON.stringify(vapidKeys));
}
webpush.setVapidDetails('mailto:game@example.com', vapidKeys.publicKey, vapidKeys.privateKey);

let subscriptions = [];
let onlineUsers = new Set();

app.get('/vapidPublicKey', (req, res) => res.send(vapidKeys.publicKey));

app.post('/subscribe', (req, res) => {
  const sub = req.body;
  if (!subscriptions.find(s => s.endpoint === sub.endpoint)) subscriptions.push(sub);
  res.status(201).json({});
});

io.on('connection', (socket) => {
  onlineUsers.add(socket.id);
  io.emit('statusUpdate', onlineUsers.size);

  socket.on('move', (data) => socket.broadcast.emit('move', data));
  socket.on('reset', () => socket.broadcast.emit('reset'));
  socket.on('voice', (audio) => socket.broadcast.emit('voice', audio));

  socket.on('chat', (msg) => {
    socket.broadcast.emit('chat', msg);
    if (onlineUsers.size < 2) {
      const payload = JSON.stringify({ title: 'رسالة من لعبتنا 💬', body: msg });
      subscriptions.forEach(sub => {
        webpush.sendNotification(sub, payload).catch(() => {});
      });
    }
  });

  socket.on('disconnect', () => {
    onlineUsers.delete(socket.id);
    io.emit('statusUpdate', onlineUsers.size);
  });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => console.log('Server running on port ' + PORT));

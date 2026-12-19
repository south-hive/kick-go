'use strict';
const { createHttpServer } = require('./shared/http');
const { attachAlkkagi } = require('./alkkagi/server');
const { attachNaval } = require('./battleship/server');
const { attachLobby } = require('./lobby/server');
const { attachTwinOrbit, orbitPath } = require('./twin-orbit/server');

function createGameServer({ automatic = true, firstPlayer, records } = {}) {
  const server = createHttpServer();
  const paths = new Set(['/ws', '/ws/naval', '/ws/lobby', orbitPath]);
  server.on('upgrade', (request, socket) => {
    if (!paths.has(request.url)) socket.destroy();
  });
  const orbit = attachTwinOrbit(server, records);
  const naval = attachNaval(server);
  const alkkagi = attachAlkkagi(server, { automatic, firstPlayer });
  const lobby = attachLobby(server, { alkkagi: alkkagi.rooms, naval: naval.rooms });
  async function close() {
    await Promise.all([orbit.close(), lobby.close(), naval.close(), alkkagi.close()]);
    await new Promise(resolve => server.close(resolve));
  }
  return { server, rooms: alkkagi.rooms, broadcast: alkkagi.broadcast, naval, lobby, orbit, close };
}
if (require.main === module) {
  const game = createGameServer(), port = Number(process.env.PORT) || 8080;
  game.server.listen(port, '0.0.0.0', () => console.log(`틈의 오락실 · http://localhost:${port}`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { game.close().then(() => process.exit(0)); });
}
module.exports = { createGameServer };

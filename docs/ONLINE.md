# Racing friends online

The site is static files, so there is no server of ours. The browsers connect to each other with WebRTC.

## How it is put together

- **Introduction.** [PeerJS](https://peerjs.com) 1.5.5 is loaded from jsDelivr, with a fixed version and an integrity hash, only when somebody opens a room or a room link. Its public service passes the first messages that let two browsers find each other. If they cannot connect directly, PeerJS's default relay servers are tried.
- **Star.** One player makes the room and is the host. Guests connect to the host only, and the host passes car states on. Two to six people, at most eight cars with computer drivers.
- **Room code.** 12 characters from 32, chosen by `crypto.getRandomValues`: 60 random bits. The invite link is the page address plus `#room=CODE`. The part after `#` is not sent to the web server.
- **Two channels.** Control messages (JSON text) are reliable and in order. Car states use a second data channel without order or resending, because PeerJS's own "unreliable" mode still resends. A late state is worse than none.

`js/net.js` keeps the logic apart from the connection. `makeHost` and `makeGuest` get a link object and a clock, so `tests/net.test.cjs` runs them with a pretend network.

## A race

1. Guests say hello with the protocol version, a name and a colour. Another version is refused.
2. The host chooses the race, laps and computer drivers. Guests press "I am ready". The host starts with everybody who is ready.
3. `load` carries the event, laps, seed and starting grid. Every computer builds the same grid from it.
4. When all have loaded, or after 60 s, the host sends `go` with a time on its own clock. Guests know that clock from pings: they trust the quickest answers most and correct in steps too small to see.
5. Each computer drives its own car with the normal physics and sends its state 30 times a second. The host also drives the computer rivals.
6. A finished car reports its time. The host checks it, orders the table by time and sends the same table to everybody. That table is the result.
7. The race closes when all people are home, 120 s after the first friend finished, or when the host ends it. Computer drivers still out get an estimated time, marked "about".

## Other people's cars

States carry race time. A remote car is read a little in the past, between two states, which hides jitter and loss. It is then moved forward to the present along its arc and over the terrain, which every computer knows. So all players see all cars at about the same place at the same time, not one delay behind. It is moved forward by 0.5 s at most. Differences fade in within about 0.1 s.

When cars touch, each computer moves only its own car. A car with nobody at the wheel, or without news for 1.2 s, is drawn but not solid.

## When things go wrong

| What | Then |
|---|---|
| Menu open or tab hidden | The race goes on. The car rolls to a stop and shows as away. A worker timer keeps a hidden tab in step, because browsers stop animation frames there |
| Computer slept | It rejoins the present, its car stands where it was |
| Guest leaves or is silent for 15 s | Its car goes, the others race on, the table says "left the race" |
| Host leaves | The race ends for everybody, with a message. The host role does not move to another player |
| Somebody opens the link during a race | They wait in the room and join the next race |
| The page may not connect (sandboxed frame) | A message with the public address of the game |

## Trust

Everything that arrives is treated as hostile: size and rate limits, types, ranges and finite numbers are checked before use. The host takes a car state only for the sender's own car. Too many bad messages end the connection. Names are cut to 16 characters, cleaned and always shown as text. There is no chat.

A player can still cheat with their own car, since their own computer simulates it. The host refuses only finish times that no car could drive. That is fine among friends and not good enough for strangers.

People in a room can learn each other's internet address, because that is how direct connections work. Guests share theirs with the host. The game says so once.

## Tests

`node tests/net.test.cjs` plays whole races at 150 ms delay each way, jitter and 5% loss, with cheats and drop-outs. `node tests/net.browser.cjs shots/net earth-buggy` needs the internet and Chrome: three separate browser contexts join through the real service and race with real key presses.

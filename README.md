# Shove Road
Build the track, shove your friends off it. Up to 6 players on one link, no accounts.

Static files, no build step: serve this folder from any web host. Phones connect to each other with WebRTC; the free PeerJS server only introduces them.
Add `#name` to the link for a separate room (for example `#friday`).

When you change a file, raise `?v=` and the version in index.html so phones do not keep an old copy.

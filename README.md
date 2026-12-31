# Rillenfieber

Musik-Partyspiel als PWA: Song hören, Erscheinungsjahr einordnen, Platten sammeln. 1 bis 10 Leute, an einem oder mehreren Handys. Eigenes Spiel mit eigenem Namen, Regeln und Aussehen.

## Veröffentlichen
Reine statische Dateien, kein PHP, keine Datenbank. Den Ordnerinhalt auf eine Adresse mit **HTTPS** legen (Subdomain, GitHub Pages, Webspace). Ohne HTTPS gibt es keine Installation und keinen Offline-Betrieb. Doppelklick auf `index.html` reicht nicht. Lokal testen: `python3 -m http.server 8080`, dann http://localhost:8080.

## Mehrere Handys
Technik aus Kurvenkracher (cart2000): Das Handy des Gastgebers leitet das Spiel, die anderen verbinden sich per WebRTC direkt. PeerJS vermittelt den Aufbau, ExpressTURN hilft in Mobilfunknetzen (Zugang in `js/p2p.js`, derselbe wie im Rennspiel). Die Seite muss beim Gastgeber offen und im Vordergrund bleiben. Nach dem Neuladen kann er den Raum fortsetzen.

## Ein Gerät für alle
In der Lobby „Alle an einem Gerät“ wählen: Die Spielleitung tippt für alle, auch die Vetos. Andere Handys können dann nicht beitreten.

## Musik
Es liegen keine Songs bei. Die Seite sucht live eine 30-Sekunden-Vorschau bei Deezer, ersatzweise bei Apple. Dabei gehen Suchbegriff und IP-Adresse an diese Dienste. Findet sich nichts, wird der Titel gezeigt und nur das Jahr geraten. Nach der Auflösung öffnen Links den Song in Spotify oder Deezer. Die Vorschauen unterliegen den Bedingungen der Anbieter und sind für den privaten Rahmen gedacht.

Songs ergänzen: `js/songs.js`, eine Zeile je Song: `Titel|Interpret|Jahr`.

Nach Änderungen die Zahl in `CACHE` in `sw.js` erhöhen.

Fremde Teile: PeerJS (MIT), qrcode-generator (MIT), Schriften Shrikhand und Familjen Grotesk (OFL).

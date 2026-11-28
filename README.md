# Zoutvoet-eiland

3D-avonturenspel in de browser (three.js). Je strandt na een storm op een eiland: verzamel strandgoed, help vuurtorenwachter Joost, repareer je boot en vaar naar de verloren schat van kapitein Zoutvoet.

Speel: https://brennyc86.github.io/zoutvoet-eiland/

- Lopen, rennen, springen, zwemmen en zeilen; derde-persoonscamera.
- Werkt met toetsenbord + muis en op telefoon/tablet (virtuele stok).
- Bouwen (B / 🔨): huisje (met bed om de nacht door te slapen), haven (T-steiger waar je je boot aanlegt), hek, lantaarn, bankje, kampvuur, vlaggenmast, palmboom en bloemperk. Ingelogd ziet iedereen elkaars bouwwerken; afbreken kan alleen je eigen werk.
- Zeven eilanden: Zoutvoet-eiland, het schateilandje, Palmeiland, Rotseiland, Vulkaaneiland, Woudeiland en de Lange Zandbank, met flessenpost op elk nieuw eiland.
- Dag- en nachtcyclus (8 minuten per dag) met draaiende vuurtorenbundel in de nacht.
- Inloggen met Google (Firebase, project brennycc86-apps): je speelt onder je Google-naam en je voortgang reist mee.
- Multiplayer: ingelogde spelers zien elkaar rondlopen, zwemmen en zeilen, met naamkaartjes, chat (T) en stippen op de kaart.
- Zonder inloggen kan ook: dan speel je alleen en blijft de voortgang in de browser.

Bestanden: `index.html` (interface), `spel.js` (wereld, personage, opdrachten, andere spelers), `online.js` (inloggen + Realtime Database), `database.rules.json` (wie mag wat in de database).

## Eenmalige instelling multiplayer
1. https://console.firebase.google.com/project/brennycc86-apps/database → **Create database** → locatie **Belgium (europe-west1)** → **Start in locked mode**.
2. Tab **Rules** → inhoud van `database.rules.json` plakken → **Publish** (opnieuw doen als dat bestand verandert, bv. na het toevoegen van bouwen).

Zonder die database werkt het spel gewoon, alleen zonder andere spelers. Geen build-stap; three.js komt van jsDelivr.

AI-gegenereerd spel, gemaakt met Claude naar idee van Brendan Koster.

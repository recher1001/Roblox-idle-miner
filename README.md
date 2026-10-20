# ⛏ Idle Miner Tycoon – Roblox (Rojo-Projekt)

Ein Idle-Miner-Tycoon im Stil von *Idle Miner Tycoon*, kombiniert mit Mechaniken aus den aktuell
meistgespielten Roblox-Spielen (Stehlen & Verteidigen, Sammeln mit Seltenheiten, Server-Events,
tägliche Belohnungen). Der komplette Code liegt als Luau-Dateien vor und wird mit **Rojo** in
Roblox Studio synchronisiert. Die Welt, die Mine und die gesamte UI werden per Code erzeugt –
es werden **keine externen Assets** benötigt.

---

## Inhalt

1. [Features](#features)
2. [Installation (Rojo)](#installation-rojo)
3. [Projekt starten & mit Studio verbinden](#projekt-starten--mit-studio-verbinden)
4. [Wichtige Studio-Einstellungen](#wichtige-studio-einstellungen)
5. [Spiel testen](#spiel-testen)
6. [Projektstruktur](#projektstruktur)
7. [Balancing (Config.luau)](#balancing-configluau)
8. [Eigene Modelle, Sounds, Robux-Produkte](#eigene-modelle-sounds-robux-produkte)
9. [Architektur & Sicherheit](#architektur--sicherheit)
10. [Code prüfen (selene / StyLua)](#code-prüfen-selene--stylua)

---

## Features

| Bereich | Was drin ist |
|---|---|
| **Mining** | **500 Ebenen** (Kohle → Mythril → Obsidian … Kosmos XX). Kumpel bauen Erz ab → Schachtlager → Aufzug → Aufzugslager → Händler → Geld. Die Grube zeigt immer einen Abschnitt mit 10 Ebenen (◀ ▶ in der 2D-Ansicht) |
| **Selbst arbeiten** | Ohne Manager startet jede Station nur, wenn du sie antippst („👆 TIPPEN!“-Hinweis) |
| **Upgrades** | Pro Station eigene Tracks (Tempo, Erzwert, Kapazität, Verkaufspreis) – x1 / x10 / MAX, exponentielle Kosten, Meilenstein-Boni |
| **Manager** | Kauf nur am **👔 Manager-Laufband** (roter Teppich vor den Minen, wie in Steal a Brainrot – man muss die Basis verlassen, wer zuerst kauft, bekommt ihn; Preis = Einstell-Kosten × Seltenheit, für jeden Spieler eigener Preis), 5 Seltenheiten (Gewöhnlich → Mythisch) mit Reveal-Animation, automatisieren die Station, passiver Tempo-Bonus + aktive Fähigkeit (Turbo, Goldader, Schwerlast, Sparfuchs), „Alle boosten“ |
| **🧠 Brainrot-Manager** | Extrem seltene Manager auf dem Laufband (wie in Steal a Brainrot): 8 **Brainrot-Götter** (1 zu 3.000, etwa alle 4 h pro Server – z. B. Tralalero Tralala, Tung Tung Sahur) 6 **Geheime** (1 zu 60.000, z. B. La Vacca Saturno Saturnita, **Dragon Cannelloni** – der ist noch 5x seltener) und 1 **OG**: der **🍓 Strawberry Elephant** (1 zu 1.000.000, etwa alle 2 Monate pro Server – der beste Brainrot, +2500 % Einkommen). Nicht aus normalen Würfen. Sehr stark: Tempo x2,5/x4/x6, Fähigkeit x10/x20/x40 und **+50 % bis +2500 % Einkommen**, solange sie in der Basis arbeiten. Spawnt einer, sieht es der ganze Server. Liste in `Config.Brainrots` |
| **✨ Mutationen** | Jeder Laufband-Manager kann mutiert sein (insgesamt ~6 %): 🥇 **Gold** x1,25 (1 zu 25), 💎 **Diamant** x1,5 (1 zu 80), 🌋 **Lava** x3 (1 zu 250), 🌌 **Galaxie** x5 (1 zu 600), 🌈 **Regenbogen** x10 (1 zu 1.500, Farbe läuft durch). Multipliziert Tempo, bei Brainrots den Einkommens-Bonus – und den Preis. Eigene Farben/Effekte am Laufband und in der Basis, Ansage ab Galaxie. Glück erhöht auch die Mutations-Chancen. Liste in `Config.Mutations` |
| **🍀 Glück** | Admin-Abuse: x2 bis x64 Glück auf dem Laufband (Brainrots + Episch/Legendär/Mythisch häufiger), für diesen Server oder **global** (alle Server, gilt auch für neue Server). Chip „🍀 x8 Glück“ oben im HUD |
| **Freunde-Avatare** | Manager und Kumpel tragen die echten Roblox-Avatare deiner **Freunde** mit Bauarbeiterhelm (Manager-Helm in Seltenheitsfarbe) |
| **Stehlen** | Halte **E** am Aufzugslager eines anderen Spielers, um einen Teil zu klauen. Schutz: Cooldowns, Neulingsschutz (nur beim allerersten Beitreten – danach ist die Basis beim Joinen 60 s gesperrt), Schild, Bewachen, **Basis abschließen** |
| **Pets & Eier** | 6 Eier (3 für Geld, 3 für Gems) mit 38 Pets von Gewöhnlich bis **Geheim**. Jede Chance steht im Menü (z. B. 1 %, 0,5 %, 0,012 %). 1x oder 3x öffnen mit Schlüpf-Animation, seltene Pets werden dem ganzen Server verkündet. Ausgerüstete Pets boosten das Einkommen (Boni addieren sich) und fliegen hinter dir her |
| **Pet-Slots** | 3 Slots gratis, mit Spielgeld bis 5, mit Robux bis 10. „⭐ Beste ausrüsten“ wählt automatisch die stärksten Pets |
| **Handeln** | Pets gegen Pets tauschen (nie Geld): Anfrage → beide legen Pets rein → beide „Bereit“ → 3-s-Countdown. Kostet beide 1 🎟️ Trading-Ticket (günstig im Shop) |
| **Bestenlisten** | Zwei große Tafeln auf dem Platz (Top 10 mit Avatar, alle Server): **💰 Meistes Geld** und **💸 Geld pro Sekunde**. Dazu die Spalte „Pro Sek.“ in der Spielerliste |
| **AFK-Zone** | Lila Plattform hinter dem Brunnen: pro Minute **+1 💎** und das Offline-Einkommen deiner Minen |
| **Manager klauen** | **F halten** am Manager einer fremden Station (tiefere Ebenen = länger halten, max. 12 s; über die breite **Leiter** vorne rechts in die Grube klettern – vom Steg nach vorne an die Leiter laufen, zum Absteigen springen) → Manager tragen → in die eigene Basis bringen (90 s). Getroffen, gestorben oder zu spät = Manager geht zurück |
| **Basis schützen** | 🔒-Knopf neben dem Spawn oder rechts im HUD: 60 s **Laserwand** um den ganzen Plot (nur **von drinnen** sperrbar): Draußen kommt keiner rein, wer schon drin ist, bleibt **eingesperrt** bis sie aus ist; nichts kann geklaut werden |
| **Waffen** | 🏏 Schläger gratis beim Spawnen, im Shop 👋 Klatscher, 🧊 Freeze-Slap (3 s einfrieren), 💥 Mega-Slap, 🌌 Galaxie-Slap. Jeder Treffer lässt geklaute Manager fallen |
| **Stehl-Gadgets** | Ab X Rebirths im Shop: 🧥 Unsichtbarkeitsmantel (1), 👟 Turbo-Schuhe (3), 🕸️ Netzwerfer (5), 🔓 Laser-Brecher (10) |
| **Admin-Hammer** | 🔨 Admin-Kraft: friert alle Gegner im Umkreis von 45 Studs 15 s ein (der Owner ist geschützt) |
| **Rebirth** | Kostet Geld (1 Mio., danach jedes Mal x25), setzt Geld, Ebenen und Upgrades zurück. Danach verdient man **x10** (dauerhaft, stapelt sich: x10, x100, x1000 …), dafür kosten Ebenen und Upgrades **x8**. Plus Gems |
| **Offline-Einnahmen** | Beim Beitreten: Popup mit dem Verdienst seit dem letzten Besuch (max. 8 h, mit Gamepass 24 h), x2 für Gems |
| **Shop** | Gem-Boosts (2x Geld, 2x Tempo, Schild, Geldkoffer), Robux-Produkte & Gamepasses (IDs in der Config) |
| **Retention** | Tägliche Login-Serie (7 Tage), Gems für Spielzeit, Server-Events „Goldrausch“ / „Arbeitsfieber“, Bestenliste (leaderstats) |
| **Große Zahlen** | Eigenes BigNum (Mantisse + Exponent), Anzeige wie `1.5K`, `2.3M`, `4.1B`, `12.3ab` |
| **Speichern** | DataStore mit Session-Locking, Retry + Backoff, Autosave (60 s), Speichern beim Verlassen & BindToClose |
| **UI** | Komplett per Code: Farbverläufe, Outlines, abgerundete Ecken, Hover/Klick/Pop-Tweens, hochzählendes Geld, Floating-Text, Partikel, mobile-tauglich (UIScale) |
| **Game Feel** | Schwingende Spitzhacken, Gesteinspartikel, fliegende Erzbrocken, fahrender Aufzug, Wagen auf Schienen, Münzregen, atmosphärisches Licht, **Minenansicht** (Querschnitt-Kamera) |

---

## Installation (Rojo)

Du brauchst **Roblox Studio** und **Rojo 7** (CLI + Studio-Plugin).

### Variante A – mit Aftman (empfohlen)

1. Aftman installieren: <https://github.com/LPGhatguy/aftman/releases> (oder Rokit: <https://github.com/rojo-rbx/rokit>)
2. Im Projektordner:
   ```bash
   aftman install
   ```
   Das installiert die in `aftman.toml` festgelegten Versionen von `rojo`, `selene` und `stylua`.

### Variante B – nur Rojo

- Rojo herunterladen: <https://github.com/rojo-rbx/rojo/releases> (Version 7.x) und die
  ausführbare Datei in den `PATH` legen,
- **oder** die VS-Code-Erweiterung **„Rojo – Roblox Studio Sync“** installieren (bringt Rojo mit).

### Studio-Plugin installieren

```bash
rojo plugin install
```
Danach Roblox Studio (neu) starten – im Reiter **Plugins** erscheint **Rojo**.

---

## Projekt starten & mit Studio verbinden

1. Terminal im Projektordner öffnen und den Rojo-Server starten:
   ```bash
   rojo serve
   ```
   Ausgabe: `Rojo server listening on port 34872`.
2. Roblox Studio öffnen → **neue leere Baseplate** (File → New → Baseplate).
   *Tipp:* Die Standard-Baseplate und die SpawnLocation kannst du löschen – das Spiel baut seine eigene Welt.
3. **Plugins → Rojo → Connect** klicken.
4. Fertig: `ReplicatedStorage.Shared`, `ServerScriptService.Server` und
   `StarterPlayer.StarterPlayerScripts.Client` werden live synchronisiert. Jede Änderung an einer
   `.luau`-Datei erscheint sofort in Studio.

**Alternative ohne Live-Sync:** Eine Place-Datei bauen und in Studio öffnen:
```bash
rojo build -o IdleMiner.rbxlx
```

---

## Wichtige Studio-Einstellungen

| Einstellung | Wo | Warum |
|---|---|---|
| **Enable Studio Access to API Services** | Game Settings → Security | DataStore (Speichern) und Freunde-Avatare in Studio. Ohne: Spiel läuft trotzdem, aber mit temporären Daten (Warnung im Output) |
| **Max. Spieler = 6** | Creator Dashboard → Places → Server Size | Es gibt 6 Plots (`Config.World.MaxPlots`). Mehr Spieler als Plots werden gekickt |
| Spiel veröffentlichen | File → Publish to Roblox | DataStores funktionieren nur in veröffentlichten Spielen |

---

## Spiel testen

### Schnelltest (Einzelspieler)

1. In Studio **Play (F5)** drücken.
2. Du spawnst vor deiner eigenen Mine. Oben siehst du dein Geld, links das Menü (2×3 Buttons).
3. **Spielablauf zum Ausprobieren:**
   1. Tippe auf **Ebene 1** (oder auf den grünen „👆 TIPPEN!“-Hinweis) → die Kumpel bauen ab.
   2. Tippe den **Aufzug** an → er holt das Erz nach oben ins Aufzugslager.
   3. Tippe den **Händler** an → der Wagen verkauft das Erz → **+$** fliegt hoch.
   4. Zum **👔 Manager-Laufband** vor den Minen laufen → Manager mit **E** kaufen → Reveal-Animation → die Station läuft jetzt automatisch.
   5. **⬆️ Upgrades** oder der gelbe **⬆**-Button neben einer Station → Level kaufen.
   6. **Sprinten:** Shift oder Strg gedrückt halten (Handy: Button „🏃 Sprint“).
   7. **🎥 2D-MINENANSICHT** (großer Button unten in der Mitte) → seitliche Minenansicht.
      Scrollen mit Mausrad / Wischen / ▲▼, Abschnitt wechseln mit ◀ ▶.

### Admin-Menü (🛠 Admin, oben links)

Das Admin-Menü ist **nur für den Owner und für Admins** sichtbar – auch im veröffentlichten Spiel.
Der Owner ist `Config.Admin.OwnerName` (**recher1001**). Optional kannst du in
`Config.Admin.OwnerUserId` deine Roblox-UserId eintragen (sicherer, falls du deinen Namen änderst).
In Studio ist jeder Test-Spieler Owner (`Config.Admin.StudioEveryoneOwner`).

| Reiter | Inhalt |
|---|---|
| 🎯 Spieler | Ziel wählen (dich oder andere Spieler), Geld geben / x1000 / halbieren / auf 0, Gems geben / auf 0, alle Ebenen, Manager überall, Cooldowns weg, Daily neu, Offline-Test, Kicken, Spielstand zurücksetzen |
| ⚡ Kräfte | OP-Kräfte geben oder wegnehmen: 🧞 Fliegender Teppich, ⚡ Super-Speed, 🦘 Mega-Sprung, 🛡️ Unbestehlbar, 🚀 Turbo-Mine (3x), 💰 Goldener Händler (3x Geld) |
| 🧠 Brainrots | 🍀 Glück x2–x64 (5/15/30/60 Min, dieser Server oder global, ❌ aus). Jeden Brainrot 🎢 aufs Laufband spawnen (Server oder global), dem gewählten Spieler 🏠 in die Basis (ersetzt bei voller Basis den schwächsten Manager) oder 📦 in die Aufbewahrung geben, 🗑️ löschen. Bereich (⛏️/🛗/🏪) und Mutation (keine, Gold … Regenbogen) wählbar. Recht: „Brainrots & Glück“ |
| 🌍 Server | Events (Goldrausch, Arbeitsfieber) für alle starten |
| 👑 Admins | **nur Owner:** Spieler zum Admin machen/entfernen und pro Admin einzeln einstellen, was er darf |

Regeln (vom Server erzwungen):
- Der Owner hat immer alle Rechte und kann **nicht** entfernt werden.
- Admins können dem Owner nichts wegnehmen, ihn nicht kicken und nicht zurücksetzen.
- Nur der Owner kann Admins ernennen und Rechte vergeben. Die Admin-Liste wird gespeichert
  und gilt in allen Servern.
- Kräfte werden im Spielstand gespeichert. 🧞 Teppich, ⚡ Speed-Spule und 🦘 Sprung-Spule
  liegen als **Items im Inventar** und wirken, solange sie ausgerüstet sind.
  Teppich: Laufen = Richtung, Leertaste/E bzw. ▲ = hoch, Q/Strg bzw. ▼ = runter.
- Admins bekommen den **🪄 Admin-Stab** ins Inventar: auf einen Spieler klicken → Admin-Menü für ihn.

Reiter **🐾 Pets**: jedem Spieler (oder dir) jedes Pet geben (+1) oder wegnehmen (−1),
Trading-Tickets geben und alle Pet-Slots freischalten. Dafür gibt es das neue Recht
„Pets & Tickets geben“.

Chat-Befehle für Admins (wenn der Chat sie durchlässt): `/cash 1e9`, `/gems 100`, `/unlockall`,
`/managers`, `/cooldowns`, `/event`, `/petgive Hamster`, `/tickets 10`, `/petslots`.

Weitere Befehle (auch als Knöpfe im Admin-Menü, Reiter 🎯 Spieler):

| Bereich | Befehle |
|---|---|
| Rebirth | `/rebirth` (sofort), `/rebirthadd 1`, `/rebirthcount 10`, `/zerorebirth` |
| Upgrades & Ebenen | `/maxupgrades`, `/resetupgrades`, `/addlevels 10`, `/lockbase` |
| Manager | `/managergive Mythic` (je 1 pro Bereich), `/bestmanagers`, `/firemanagers` |
| Waffen & Gadgets | `/itemsall`, `/itemgive FreezeSlap`, `/itemtake Cloak` |
| Boosts & Gamepasses | `/boost Cash` (`Speed`, `Shield`), `/passgive DoubleCash` (nur diese Sitzung) |
| Pets | `/allpets` (jedes Pet 1x) |
| Spieler | `/freeze 15`, `/unfreeze`, `/tp`, `/bring` (im Menü auf den gewählten Spieler) |
| Brainrots | `/brainrotspawn DragonCannelloni\|\|global\|Rainbow`, `/brainrotgive StrawberryElephant\|Shaft\|base\|Gold` (oder `reserve`; Mutation optional: Gold, Diamond, Lava, Galaxy, Rainbow), `/brainrottake all` |
| Glück | `/luck 64\|900\|server` (Faktor\|Sekunden\|server/global), `/luck 1\|0\|global` = aus |

### Manager klauen & Kämpfen testen

Mit 2 Spielern starten (siehe unten), `Config.Steal.NewPlayerProtection = 0` setzen.
Spieler 2 läuft zur Basis von Spieler 1, klettert über die Leiter (vorne rechts an der Grube)
zu einem Manager und hält **F**. Spieler 1 rüstet den 🏏 Schläger aus und haut ihn → der
Manager geht zurück. Gadgets testen: im Admin-Menü Geld geben + `Rebirths` per Rebirth.
Den 🔨 Admin-Hammer gibt es im Admin-Menü → Reiter ⚡ Kräfte.

### Pets, Eier & AFK-Zone testen

- **Eier:** Menü **🐾 Pets** (links unten im Raster) oder am Stand **„EIER“** bei Eier-Emma (E drücken).
  Gem-Eier testen: im Admin-Menü Gems geben.
- **Handeln:** Mit 2 Spielern testen (siehe unten). Beide brauchen ein 🎟️ Ticket (Shop oder Admin-Menü).
  Im Pets-Menü → Reiter **🤝 Handeln** → Spieler einladen → der andere nimmt oben an.
- **AFK-Zone:** In die lila Plattform hinter dem Brunnen stellen – unten erscheint eine Leiste,
  jede Minute gibt es 1 💎 + Minen-Geld (Geld nur, wenn Manager eingestellt sind).

### Mehrspieler testen (Stehlen, Abschließen)

1. Reiter **Test** → bei *Clients and Servers* **2 Players** auswählen → **Start**.
2. Mit Spieler 1 Geld verdienen (Aufzug laufen lassen, damit das **Aufzugslager** gefüllt ist).
3. Mit Spieler 2 zum Aufzugslager (goldene Kiste links neben dem Aufzug) von Spieler 1 laufen und
   **E halten**. Hinweis: Neue Spieler haben 10 Minuten **Neulingsschutz**. Zum Testen
   `Config.Steal.NewPlayerProtection = 0` setzen.
4. Spieler 1 bekommt eine Warnung und kann den Diebstahl verhindern, indem er bei seinem Aufzug steht
   oder rechts auf **🔒 Abschließen** klickt.

### Offline-Einnahmen echt testen

DataStore-Zugriff aktivieren (siehe oben) → spielen und Manager einstellen → Play beenden →
mindestens 1 Minute warten → wieder Play: Das Popup „Willkommen zurück!“ erscheint.

### Freunde-Avatare

Die Freundesliste wird beim Beitreten geladen (funktioniert auch in Studio mit deinem Account,
API-Zugriff muss aktiv sein). Kumpel und neu eingestellte Manager tragen dann die Avatare deiner
Freunde mit Bauarbeiterhelm. Ohne Freunde wird dein eigener Avatar genutzt, schlägt das Laden
fehl, bleibt die Block-Figur. Abschalten: `Config.Avatars.Enabled = false`.

---

## Projektstruktur

```
default.project.json        Rojo-Projekt (Rojo 7)
aftman.toml                 Tool-Versionen (rojo, selene, stylua)
selene.toml / stylua.toml   Linter / Formatter
src/
├─ shared/                  → ReplicatedStorage.Shared
│  ├─ Config.luau           ALLE Balancing-Werte
│  ├─ BigNum.luau           Große Zahlen + Formatierung
│  ├─ Formulas.luau         Spielformeln (Server rechnet, Client zeigt an)
│  ├─ Types.luau            Gemeinsame Typen
│  ├─ Net.luau              Remote-Definitionen
│  ├─ Clock / Signal / Maid Hilfsmodule
├─ server/                  → ServerScriptService.Server
│  ├─ Main.server.luau      Startet alle Services
│  ├─ Modules/              DataTemplate (Standarddaten + Bereinigung), RateLimiter
│  ├─ World/                MineBuilder (prozedurale Mine), WorldSetup (Licht, Welt)
│  └─ Services/
│     ├─ DataService        DataStore, Session-Lock, Retry, Autosave, BindToClose
│     ├─ SessionService     Spieler-Sessions, Hooks, Sync, leaderstats
│     ├─ NetService         RemoteFunction mit Validierung + Rate-Limit
│     ├─ PlotService        Plots, Klicks, Schilder, Füllstände
│     ├─ MineService        Simulation (Zyklen, Automatisierung, Verkauf)
│     ├─ UpgradeService     Upgrades, Ebenen freischalten
│     ├─ ManagerService     Manager einstellen/zuweisen/Fähigkeiten
│     ├─ ManagerMarketService  Manager-Laufband, Brainrot-Spawns, Glück (Server/global)
│     ├─ AvatarService      Freunde-Avatare mit Bauarbeiterhelm
│     ├─ RebirthService     Prestige
│     ├─ OfflineService     Offline-Einnahmen
│     ├─ ShopService        Gem-Boosts, Gamepasses, Developer Products
│     ├─ StealService       Stehlen (Lager + Manager), Bewachen, Basis schützen (Laserwand)
│     ├─ CombatService      Schläger, Slaps, Stehl-Gadgets, Einfrieren, Admin-Hammer
│     ├─ RewardService      Tägliche Belohnung, Spielzeit-Gems
│     ├─ EventService       Server-Events
│     ├─ PetService         Eier öffnen, Pets ausrüsten/freilassen, Slots, Tickets
│     ├─ TradeService       Pet-Handel zwischen Spielern
│     ├─ AfkService         AFK-Zone (Gems + Minen-Geld pro Minute)
│     ├─ LeaderboardService Bestenlisten-Tafeln (OrderedDataStore, Top 10)
│     └─ AdminService       Owner/Admins, Rechte, OP-Kräfte, fliegender Teppich
└─ client/                  → StarterPlayerScripts.Client
   ├─ Main.client.luau      Baut UI + startet Controller
   ├─ ClientState / Remote / PlotLocator
   ├─ UI/                   Theme, Util, Components, Root, HUD, PanelManager,
   │  │                     Popups, Toasts, FloatingText, PetVisuals
   │  └─ Panels/            Upgrades, Managers, Rebirth, Shop, Daily, Pets, Trade, Admin
   └─ Controllers/          Effects, MineVisuals, StationBadges, CameraController, CarpetController,
                            SprintController, NpcController, PetFollowController, AfkController, Sounds
```

---

## Balancing (Config.luau)

Alle Zahlen stehen in `src/shared/Config.luau` – du musst keinen anderen Code anfassen:

- `Config.Shafts` – die ersten 10 Ebenen von Hand: Name, Erzfarbe, Freischaltkosten, Ertrag, Zyklusdauer
- `Config.ShaftCount` / `Config.ShaftGen` – Anzahl Ebenen (500), Erz-Liste und Wachstum für die automatisch erzeugten Ebenen
- `Config.Tracks` – Upgrade-Tracks pro Station: Basiskosten, Wachstum, Wirkung pro Level, Meilensteine
- `Config.Managers` – Einstellkosten, Seltenheiten (Chance, Boni, Dauer, Abklingzeit), Fähigkeiten
- `Config.Pets` / `Config.Eggs` – Pets (Icon, Seltenheit, Multiplikator), Eier (Preis, Währung, Chancen in % – müssen 100 ergeben), Slots
- `Config.Trading` – Ticketpreis, max. Pets pro Seite, Countdown
- `Config.Leaderboards` – Aktualisierung, Plätze, Position der Tafeln, `MoneyStat` („TotalCash“ = insgesamt verdient, „Cash“ = Kontostand), `StoreVersion` (ändern = zurücksetzen)
- `Config.ManagerSteal` – Halte-Zeit (Basis + pro Ebene), Trage-Zeit, Cooldowns
- `Config.Combat` / `Config.Gadgets` – Waffen (Preis, Rückstoß, Einfrieren, Reichweite) und Gadgets (Preis, nötige Rebirths, Dauer)
- `Config.Afk` – Intervall, Gems und Einkommen pro Intervall, Größe der Zone
- `Config.Rebirth` – Mindestverdienst, Punkte-Formel, Multiplikator pro Punkt
- `Config.Offline` – Obergrenze, Effizienz, x2-Preis
- `Config.Steal` – Beute, Cooldowns, Schutzzeiten, Abschließen
- `Config.Daily`, `Config.Gems`, `Config.Events`, `Config.Shop`
- `Config.Lighting` – Atmosphäre, Bloom, Farbkorrektur
- `Config.RateLimits` – Exploit-Schutz pro Aktion

Mit den Standardwerten (simuliert): alle Stationen automatisiert nach ~4 Min., erster Rebirth
nach ~20 Min.; mit Rebirths ~Ebene 90 nach 4 h, ~Ebene 200 nach 5 h, Ebene 500 ist das Langzeitziel.

---

## Eigene Modelle, Sounds, Robux-Produkte

**Eigene Modelle:** Lege in Studio `ServerStorage/MineAssets` an und füge Models mit diesen Namen
ein. Sie ersetzen automatisch die Platzhalter:
`Miner` (optional mit Teil-Model `Pickaxe`), `Manager`, `Crate`, `Depot`, `Cabin`, `Warehouse`, `Cart`.
Die Models werden mit `PivotTo` platziert (Pivot = Unterseite, Blickrichtung −Z).

**Sounds:** `Config.Sounds` – eigene IDs eintragen (`"rbxassetid://123456"`). Zusätzlich feuert
`Sounds.Played` (Client) bei jedem Sound-Ereignis, falls du eigene Effekte anhängen willst.

**Robux:** Im Creator Dashboard Developer Products / Gamepasses anlegen und die IDs in
`Config.Shop.Products[*].ProductId` bzw. `Config.Shop.Passes[*].GamePassId` eintragen.
Solange die ID `0` ist, zeigt der Shop „Bald verfügbar“. Für Robux-Pet-Slots ein Developer
Product anlegen und die ID beim Produkt `PetSlot` eintragen (jeder Kauf = +1 Slot, bis 10).

---

## Architektur & Sicherheit

- **Server-autoritativ:** Geld, Zyklen, Kosten, Belohnungen – alles wird nur auf dem Server
  berechnet. Der Client schickt nur Anfragen („Upgrade kaufen“) und zeigt an, was der Server sendet.
- **Eine RemoteFunction** (`Request`) mit Aktions-Registry: Schema-Validierung (Typen, endliche
  Zahlen, kurze Strings, keine unbekannten Felder), Token-Bucket-Rate-Limit pro Spieler und Aktion,
  Handler in `pcall`.
- **Datenschutz:** Session-Lock verhindert, dass zwei Server denselben Spielstand überschreiben.
  Wenn das Laden fehlschlägt, wird **nie** gespeichert. Robux-Käufe sind idempotent
  (PurchaseId wird gespeichert) und werden sofort gesichert.
- **Cleanup:** Jede Session hat eine `Maid`. Connections, Plot-Klicks und Prompts werden beim
  Verlassen getrennt, der Plot wird wieder frei.
- **Clients animieren** anhand von Attributen (`CycleStart`, `CycleEnd`, …) → flüssige Animationen
  ohne zusätzlichen Netzwerkverkehr, auch für die Minen der anderen Spieler.

---

## Code prüfen (selene / StyLua)

```bash
selene generate-roblox-std   # einmalig: erzeugt roblox.yml für selene
selene src                   # Linter
stylua src                   # Formatieren (stylua --check src zum Prüfen)
rojo build -o test.rbxlx     # Projekt baut fehlerfrei?
```

Für Typprüfung im Editor empfiehlt sich die VS-Code-Erweiterung **Luau Language Server**
(`rojo sourcemap -o sourcemap.json` aktiviert die Auflösung von `require`).

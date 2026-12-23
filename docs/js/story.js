/*
  story.js - die Geschichte vom Sonnenstein
  =========================================
  Der Sonnenstein tief unter der Erde ist in vier Splitter zersprungen. Ohne sein
  Licht bekommen alle den „Grummel“. Ein Klaps vertreibt ihn, danach sind alle
  wieder nett. Kapitel 0 spielt an der Grube, 1 im Wald, 2 an der Küste, 3 im
  Frost. Damit ist der Sonnenstein heil. Kapitel 4 spielt beim Dino-Vulkan.
  Danach (oder wenn ein Gebiet noch fehlt) gibt es freie Aufträge.

  Immer genau EIN Ziel, nie Zeitdruck, alles überspringbar und abschaltbar.
  Gespeichert wird in G.data.Story (geht mit dem Konto mit).

  Für die Gebiete:
    IM.Story.talk(id)            Figur angesprochen
    IM.Story.event(typ, {zone, id, n})   enter, kill, boss, collect, reach, use
    IM.Story.open(zoneId)        true = betretbar
    def.find(typ, id, P)         (freiwillig) -> {x,y,z} des nächsten Dings für den Pfeil
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var doc = root.document;
  var G = IM.Game;
  var P = IM.Progress;
  var St = {};
  IM.Story = St;
  function U() {
    return IM.UI;
  }
  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }

  // ------------------------------------------------------------------
  // Figuren
  // ------------------------------------------------------------------
  var WHO = {
    knolle: { n: "Opa Bruno", e: "👴", p: 0.72, c: "#f2a81d" },
    kuno: { n: "Kuno", e: "😠", p: 0.95, c: "#e0563a" },
    foerster: { n: "Falk", e: "🧔", p: 0.85, c: "#3f9a4a", z: "wald" },
    kraeuter: { n: "Oma Hilde", e: "👵", p: 1.35, c: "#8a5ad0", z: "wald" },
    kapitaen: { n: "Käpt'n Jette", e: "🧑‍✈️", p: 1.15, c: "#2a8cd0", z: "kueste" },
    fischer: { n: "Ole", e: "🎣", p: 0.7, c: "#2f9a9a", z: "kueste" },
    bergfuehrer: { n: "Senta", e: "🧗", p: 1.25, c: "#4a8ae0", z: "frost" },
    schmied: { n: "Knut", e: "⚒️", p: 0.65, c: "#b0603a", z: "frost" },
    professor: { n: "Professor Knöchel", e: "🦴", p: 0.8, c: "#b07a3a", z: "vulkan" },
    mila: { n: "Mila", e: "🦕", p: 1.45, c: "#2fa46a", z: "vulkan" },
    magmarex: { n: "Magma-Rex", e: "🌋", p: 0.5, c: "#e0501a" },
    waldkoenig: { n: "Waldkönig", e: "🌳", p: 0.55, c: "#2f7a3a" },
    koenigskrabbe: { n: "Königskrabbe", e: "🦀", p: 1.5, c: "#d8452f" },
    eisriese: { n: "Eisriese", e: "🥶", p: 0.5, c: "#5a9ad8" },
  };
  var SMALL = {
    knolle: ["Weißt du, was das Beste am Graben ist? Der Feierabend.", "Hast du mein Käsebrot gesehen? Es war noch gut!", "Spiel ruhig, was du magst. Ich lauf nicht weg. Mein Knie auch nicht."],
    foerster: ["Psst. Der Baum da erzählt gerade einen Witz.", "Ich habe jedem Baum einen Namen gegeben. Der da heißt Baum.", "Schön, dass du da bist! Pass auf die Wurzeln auf."],
    kraeuter: ["Meine Suppe heilt alles. Außer den Geschmack.", "Kind, du bist ja ganz dünn! Nimm ein Blatt.", "Pilze pflückt man mit Gefühl. Und mit Handschuhen."],
    kapitaen: ["Ahoi! Auf dem Land wird mir nie schlecht.", "Mein Schiff heißt ‚Hoppla‘. Frag nicht, warum.", "Bei Nebel hilft nur eins: laut singen!"],
    fischer: ["Jo.", "Fisch.", "Ruhig heute. Gut."],
    bergfuehrer: ["Das war Schritt 4812! Oh, hallo.", "Kalte Füße? Hüpfen! Eins, zwei, drei!", "Von hier oben sieht man deine Grube. Fast."],
    professor: ["Ich suche seit 40 Jahren Knochen. Und die laufen hier einfach herum!", "Das große Gerippe heißt Gerd. Er sagt nicht viel.", "Vorsicht, heiß! Das gilt hier eigentlich für alles."],
    mila: ["Rexi kann schon Sitz! Also … fast. Er kann Hinfallen.", "Lange Lore hört dich. Aber erst morgen. Der Hals ist so lang.", "Dino-Eier trägt man auf dem Kopf. Das weiß doch jeder!"],
    schmied: ["Hmpf. Schal gefällig?", "Eisen ist wie Wolle. Nur lauter.", "Zwei links, zwei rechts, einmal Hammer."],
  };

  // ------------------------------------------------------------------
  // Kapitel
  // t: talk | kill | boss | collect | use | reach | enter | cnt | fish
  // say: kleine Blase am Anfang, dlg: Gespräch am Ende, end: Blase am Ende
  // ------------------------------------------------------------------
  var CH = [
    {
      n: "Der zersprungene Stein", icon: "⛏️", zone: "", col: 0xffc21a,
      m: [
        { t: "talk", id: "knolle", i: "👴", s: "Geh zu Opa Bruno", w: "Er kennt das Geheimnis unter deiner Grube.", say: ["knolle", "Huhu! Hier drüben! Ich muss dir was erzählen!"], dlg: [
          ["knolle", "Da bist du ja! Ich bin’s, Opa Bruno. Früher habe ich hier gegraben."],
          ["knolle", "Tief unten hat der Sonnenstein geleuchtet. Alle hatten gute Laune."],
          ["knolle", "Dann ist er zersprungen. In vier Stücke! Seitdem haben alle den Grummel."],
          ["knolle", "Wer den Grummel hat, sucht Streit. Dabei sind sie eigentlich nett!"],
          ["knolle", "Hilf mir, die vier Splitter zu finden. Und mein Käsebrot. Das ist auch weg."],
        ] },
        { t: "cnt", id: "Upgrade", c: 3, i: "⬆️", s: "Kauf 3 bessere Ausrüstungen", w: "Bessere Hacke, größerer Rucksack: So kommst du tiefer.", go: "gear", say: ["knolle", "Mit der alten Hacke kommst du nicht weit. Kauf dir was Besseres!"], end: ["knolle", "Oho! Die glänzt ja mehr als meine Glatze!"] },
        { t: "cnt", id: "Manager", c: 1, i: "👷", s: "Befreie einen Helfer unter der Erde", w: "Such im Fels nach einem gelben Helm und hack den Block auf.", guide: { kind: "dig" }, say: ["knolle", "Da unten sitzt noch jemand fest! Such nach einem gelben Helm."], end: ["knolle", "Prima! Der schuftet, und du hast Zeit für Abenteuer."] },
        { t: "fish", c: 2, i: "🎣", s: "Fang 2 Fische", w: "Opa Bruno hat Hunger. Und im See glitzert etwas.", place: "fish", say: ["knolle", "Mein Bauch knurrt! Fängst du mir 2 Fische?"], blade: 1, dlg: [
          ["knolle", "Oh! Der Fisch hat was ausgespuckt. Ein Holzschwert!"],
          ["knolle", "Du nimmst das Schwert, ich nehm den Fisch. Das ist gerecht."],
        ] },
        { t: "kill", id: "rowdy", c: 1, i: "👊", s: "Klopf einem Raufbold den Grummel raus", w: "Ein paar Klapse, und der Grummel fliegt weg. Danach sind alle wieder nett.", say: ["knolle", "Der Kuno grummelt schon wieder. Ein paar Klapse, dann ist es vorbei!"], dlg: [
          ["kuno", "Huch? Warum war ich denn so sauer? Danke dir!"],
          ["kuno", "Du suchst was, das glitzert? Unten in der Steinschicht ist eine Höhle. Da leuchtet was!"],
          ["kuno", "Das Käsebrot war ich nicht. Ehrlich."],
        ] },
        { t: "use", id: "splitter", c: 1, i: "💛", s: "Hol den Splitter aus der Stein-Höhle", w: "Er schwebt in der Höhle der Steinschicht. Vorsicht, Krabben!", end: ["knolle", "Du hast ihn! Ich seh es bis hier oben leuchten!"] },
        { t: "talk", id: "knolle", i: "👴", s: "Bring Opa Bruno den Splitter", w: "Er weiß, wo die anderen drei sind.", dlg: [
          ["knolle", "Der erste Splitter! Ach, ist der schön warm."],
          ["knolle", "Die anderen liegen weit weg: im Wald, am Meer und oben im Schnee."],
          ["knolle", "Das Reise-Tor bringt dich hin. Die Grube wartet solange auf dich."],
          ["knolle", "Hier, mein altes Eisenschwert. Grüß die Eichhörnchen!"],
        ] },
      ],
      end: { blade: 2, own: "back:pack", ownN: "🎒 Rucksack", sum: "Der erste Splitter leuchtet wieder!" },
    },
    {
      n: "Der Wald, der nicht mehr flüstert", icon: "🌲", zone: "wald", col: 0x4ae05a,
      m: [
        { t: "enter", i: "🗺️", s: "Reise in den Flüsterwald", w: "Durch das Reise-Tor, oder tippe einfach auf Hin!" },
        { t: "talk", id: "foerster", spot: "lager", i: "🧔", s: "Sprich mit Förster Falk", w: "Er wohnt im Lager und redet mit Bäumen.", dlg: [
          ["foerster", "Psst! Hörst du das? … Eben. Nichts. Der Wald flüstert nicht mehr."],
          ["foerster", "Er schmollt! Und die Stumplinge haben alle den Grummel."],
          ["foerster", "Klopfst du ein paar davon wach? Ich halte solange diesen Baum fest."],
        ] },
        { t: "kill", id: "stumpling", c: 3, i: "🪵", s: "Klopf 3 Stumplingen den Grummel raus", w: "Danach sind sie wieder lieb.", end: ["foerster", "Der eine hat mir zugewinkt! Mit einer Wurzel."] },
        { t: "collect", id: "leuchtpilz", c: 5, i: "🍄", s: "Sammle 5 Leuchtpilze", w: "Für Oma Hildes Wachmacher-Suppe.", say: ["kraeuter", "Hallihallo, hier Oma Hilde! Bring mir 5 Leuchtpilze für meine Suppe!"] },
        { t: "talk", id: "kraeuter", spot: "huette", i: "👵", s: "Bring Oma Hilde die Pilze", w: "Ihre Hütte dampft. Du kannst sie nicht verfehlen.", dlg: [
          ["kraeuter", "Mmmh. Riecht nach Socke. Also genau richtig!"],
          ["kraeuter", "Drei alte Waldglocken wecken den Wald. Ich hab sie mit Suppe geputzt."],
          ["kraeuter", "Läute sie! Und zieh dir was Warmes an, Kind."],
        ] },
        { t: "use", id: "glocke", c: 3, i: "🔔", s: "Läute die 3 Waldglocken", w: "Bimm, bamm, bumm!", end: ["foerster", "Der Wald flüstert wieder! Er sagt: ‚Hatschi!‘"] },
        { t: "reach", id: "riesenbaum", spot: "riesenbaum", i: "🌳", s: "Geh zum Riesenbaum", w: "Dort wohnt der Waldkönig.", end: ["foerster", "Vorsicht, da ist der Waldkönig! Der grummelt am lautesten."] },
        { t: "boss", id: "waldkoenig", spot: "riesenbaum", i: "👑", s: "Klopf dem Waldkönig den Grummel raus", w: "Er holt groß aus. Lauf weg, dann bist du dran!", dlg: [
          ["waldkoenig", "Uff! Danke! Ich hatte seit Jahren einen Splitter im Po."],
          ["waldkoenig", "Hier, nimm ihn. Und verrate bitte keinem, wo er war."],
          ["foerster", "Der ganze Wald lacht! Diese Waldklinge ist für dich."],
        ] },
      ],
      end: { blade: 3, own: "hat:frog", ownN: "🐸 Froschkapuze", sum: "Der Wald flüstert wieder. Meistens Witze." },
    },
    {
      n: "Licht im Nebel", icon: "⚓", zone: "kueste", col: 0x3ab0ff,
      m: [
        { t: "enter", i: "🗺️", s: "Reise zur Nebelküste", w: "Käpt'n Jette braucht Hilfe.", say: ["foerster", "Eine Möwe war da! An der Küste sitzen alle im Nebel fest."] },
        { t: "talk", id: "kapitaen", spot: "hafen", i: "🧑‍✈️", s: "Sprich mit Käpt'n Jette", w: "Im Hafen. Folge dem Singen.", dlg: [
          ["kapitaen", "Ahoi! Käpt'n Jette, die Beste der Küste. Nur auf Schiffen wird mir schlecht."],
          ["kapitaen", "Der Leuchtturm ist aus! Vor lauter Nebel findet keiner mehr heim."],
          ["kapitaen", "Und die Krabben zwicken jeden. Zwick doch mal zurück!"],
        ] },
        { t: "kill", id: "krabbe", c: 3, i: "🦀", s: "Vertreibe 3 Krabben den Grummel", w: "Sie zwicken nur, weil sie grummeln.", end: ["kapitaen", "Eine hat sich entschuldigt! Mit beiden Scheren!"] },
        { t: "collect", id: "flaschenpost", c: 3, i: "🍾", s: "Finde 3 Flaschenpost-Flaschen", w: "Ole sagt: wichtig.", say: ["fischer", "Flaschenpost. Drei Stück. Wichtig."] },
        { t: "talk", id: "fischer", spot: "bucht", i: "🎣", s: "Bring Ole die Flaschen", w: "Er sitzt still in der Bucht.", dlg: [
          ["fischer", "Jo."],
          ["fischer", "Hier steht: ‚Wer hat mein Käsebrot? Gruß, Bruno.‘ … Ist zwanzig Jahre alt."],
          ["fischer", "Und hier: ‚Mach Licht, dann kommt der Splitter.‘ Braucht Muscheln. Als Spiegel."],
        ] },
        { t: "collect", id: "muschel", c: 5, i: "🐚", s: "Sammle 5 Muscheln", w: "Sie spiegeln das Licht im Leuchtturm.", end: ["kapitaen", "Die glänzen ja! Jetzt schnell zum Leuchtturm."] },
        { t: "use", id: "leuchtfeuer", c: 1, spot: "leuchtturm", i: "🔥", s: "Zünde das Leuchtfeuer an", w: "Dann findet jeder wieder heim.", end: ["kapitaen", "Licht! Oh. Da kommt was Großes. Mit Scheren!"] },
        { t: "boss", id: "koenigskrabbe", spot: "wrack", i: "🦀", s: "Klopf der Königskrabbe den Grummel raus", w: "Weich den Scheren aus, dann zuhauen!", dlg: [
          ["koenigskrabbe", "Zwick zwi… oh. Hallo. Ich wollte nur mal umarmt werden."],
          ["koenigskrabbe", "Ist mit Scheren schwierig. Hier, das Glitzerding schenk ich dir!"],
          ["kapitaen", "Du bist jetzt Ehrenpirat! Säbel hab ich. Der Kapitänshut war leider aus."],
        ] },
      ],
      end: { blade: 4, own: "hat:tophat", ownN: "🎩 Zylinder", sum: "Der Leuchtturm strahlt. Alle finden heim!" },
    },
    {
      n: "Vier Feuer im Schnee", icon: "🏔️", zone: "frost", col: 0xb48aff,
      m: [
        { t: "enter", i: "🗺️", s: "Reise zum Frostgipfel", w: "Nur noch ein Splitter fehlt!", say: ["kapitaen", "Der letzte Splitter liegt oben im Schnee. Zieh Socken an!"] },
        { t: "talk", id: "bergfuehrer", spot: "lager", i: "🧗", s: "Sprich mit Bergführerin Senta", w: "Im Lager. Sie zählt gerade.", dlg: [
          ["bergfuehrer", "Hallo-hallo! 312 Stufen, 4 Feuer, 1 Eisriese. Ich zähle gern."],
          ["bergfuehrer", "Alle Feuer sind aus. Die Yetis haben kalte Füße. Daher der Grummel!"],
          ["bergfuehrer", "Klopf 3 Yetilinge warm. Eins, zwei, drei. Ganz leicht!"],
        ] },
        { t: "kill", id: "yetiling", c: 3, i: "⛄", s: "Klopf 3 Yetilinge warm", w: "Wem kalt ist, der grummelt.", end: ["bergfuehrer", "Drei! Genau drei! Sie tanzen schon wieder."] },
        { t: "use", id: "feuerstelle", c: 4, i: "🔥", s: "Zünde die 4 Feuer an", w: "Dann wird es überall gemütlich.", end: ["bergfuehrer", "Vier Feuer! Ich spüre meine Zehen wieder. Alle zehn!"] },
        { t: "collect", id: "eiskristall", c: 5, i: "💠", s: "Sammle 5 Eiskristalle", w: "Daraus schmiedet Knut dir etwas.", say: ["schmied", "Hmpf. Bring 5 Eiskristalle. Wird gut."] },
        { t: "talk", id: "schmied", spot: "schmiede", i: "⚒️", s: "Bring Schmied Knut die Kristalle", w: "Er strickt gerade. Nicht lachen.", blade: 5, dlg: [
          ["schmied", "Halt mal die Wolle. … Danke. Ich stricke und schmiede. Meist gleichzeitig."],
          ["schmied", "Fertig! Ein Kristallschwert. Mit Topflappen. Der Griff ist kalt."],
          ["schmied", "Und nimm den Schal mit. Für den Großen da oben. Dem ist kalt."],
        ] },
        { t: "reach", id: "gipfel", spot: "gipfel", i: "🏔️", s: "Steig auf den Gipfel", w: "Da oben schnieft jemand.", end: ["bergfuehrer", "312 Stufen! Und da ist der Eisriese!"] },
        { t: "boss", id: "eisriese", spot: "gipfel", i: "🥶", s: "Klopf dem Eisriesen den Grummel raus", w: "Er ist langsam. Du bist flink!", dlg: [
          ["eisriese", "Brrr. Mir war nur kalt. Und alle laufen immer weg."],
          ["eisriese", "Ist das ein Schal? Von Knut? Für MICH? Schnief."],
          ["eisriese", "Hier, der letzte Splitter. Bring ihn heim. Und komm mal wieder!"],
        ] },
        { t: "use", id: "sonnenstein", home: true, c: 1, i: "☀️", s: "Setz den Sonnenstein zusammen", w: "Der Sockel steht bei Opa Bruno.", dlg: [
          ["knolle", "Er leuchtet! Siehst du das? Alle lachen wieder!"],
          ["knolle", "Und weißt du was? Der Stein leuchtet nur, wenn Leute sich helfen. So wie du."],
          ["knolle", "Oh! Da klemmt ja was im Sockel … MEIN KÄSEBROT!"],
          ["knolle", "Magst du die Hälfte? Ist gut gereift."],
        ] },
      ],
      end: { blade: 6, own: "hat:ice", ownN: "👑 Kristallkrone", sum: "Der Sonnenstein leuchtet wieder. Das warst du!", gems: 5 },
    },
    {
      n: "Der Vulkan hat Bauchweh", icon: "🌋", zone: "vulkan", col: 0xff5a2a,
      m: [
        { t: "enter", i: "🗺️", s: "Reise zum Dino-Vulkan", w: "Der Sonnenstein zeigt auf eine Insel. Mit Dinos!", say: ["knolle", "Du, der Sonnenstein zeigt auf eine Insel. Da brummt was. Laut!"] },
        { t: "talk", id: "professor", spot: "lager", i: "🦴", s: "Sprich mit Professor Knöchel", w: "Er sitzt im Lager und zählt Knochen.", dlg: [
          ["professor", "Pst! Beweg dich nicht! … Ach so, du bist kein Dino. Schade. Hallo!"],
          ["professor", "Ich habe 40 Jahre lang Dinos ausgegraben. Und hier LEBEN sie noch!"],
          ["professor", "Aber der Vulkan rumpelt. Davon haben die Raptorlinge den Grummel."],
          ["professor", "Klopfst du 4 davon wach? Ich zeichne solange. Mit den Augen zu."],
        ] },
        { t: "kill", id: "raptorling", c: 4, i: "🦖", s: "Klopf 4 Raptorlinge wach", w: "Sie sagen ‚Raaawr‘ und meinen ‚Hilfe‘.", end: ["professor", "Einer hat mir die Hand geleckt! Sie ist noch dran!"] },
        { t: "use", id: "dinoei", c: 3, i: "🥚", s: "Bring 3 Dino-Eier ins Nest", w: "Du kannst sie auf dem Kopf stapeln. Nicht in die Lava fallen!", say: ["mila", "Hallo, ich bin Mila! Drei Eier sind weggerollt. Hilfst du mir?"], dlg: [
          ["mila", "Sie schlüpfen! Schau, die Kleinen denken, du bist ihre Mama!"],
          ["mila", "Hubert mag dich auch. Du darfst jetzt auf einem Triceratops reiten!"],
          ["mila", "Du findest ihn bei deinen Reittieren. Er mag Gras und Komplimente."],
        ] },
        { t: "use", id: "lavalauf", c: 1, spot: "lavasee", i: "🔥", s: "Schaff den Lauf über den Lavasee", w: "Der Boden ist Lava! Spring weiter, bevor der Stein versinkt.", say: ["professor", "Drüben am Lavasee liegt mein Notizbuch. Ich trau mich nicht. Du?"], end: ["professor", "Mein Notizbuch! Es ist nur ein kleines bisschen Asche."] },
        { t: "collect", id: "feueropal", c: 6, i: "🔶", s: "Sammle 6 Feueropale", w: "Sie halten die Hitze ab. Ganz bestimmt. Vielleicht.", end: ["professor", "Damit wirst du nicht gegrillt. Höchstens warm."] },
        { t: "use", id: "geysir", c: 1, spot: "geysire", i: "💨", s: "Lass dich vom Geysir hochschießen", w: "Stell dich drauf und halte dich an nichts fest.", say: ["mila", "Willst du mal fliegen? Stell dich auf einen Geysir!"], end: ["mila", "Huiii! Und Fluffi ganz oben kann noch viel höher!"] },
        { t: "use", id: "rundflug", c: 1, spot: "plateau", i: "🪽", s: "Flieg mit Fluffi um den Vulkan", w: "Der Riesen-Geysir bringt dich aufs Plateau.", end: ["mila", "Hast du gesehen? Im Krater sitzt einer und hält sich den Bauch!"] },
        { t: "boss", id: "magmarex", spot: "krater", i: "🌋", s: "Klopf dem Magma-Rex den Grummel raus", w: "Weich dem Feuer aus. Wenn er hustet, bist du dran!", dlg: [
          ["magmarex", "BUUUÄÄÄRPS! … Oh. Oh, ist das schön. Ich hatte nur Sodbrennen."],
          ["magmarex", "Ich hab aus Versehen einen halben Berg gegessen. Mach ich nie wieder."],
          ["mila", "Der ist ja lieb! Sein Bruder ist grün, und auf dem darfst du reiten!"],
          ["professor", "Und diese Klinge steckte ihm im Zahn. Jetzt gehört sie dir!"],
        ] },
      ],
      end: { blade: 7, own: "hat:dino", ownN: "🦖 Dino-Kapuze", sum: "Der Vulkan schnurrt wieder. Es war nur ein Rülpser.", gems: 5 },
    },
  ];
  var STONE = 4; // so viele Splitter hat der Sonnenstein (Kapitel danach sind neue Abenteuer)
  // freie Aufträge: [t, zone, id, Anzahl, Bild, Text, Warum]
  var FREE = [
    ["kill", "", "rowdy", 1, "👊", "Klopf einem Raufbold den Grummel raus", "Er grummelt schon wieder. Warum? Montag."],
    ["fish", "", "", 2, "🎣", "Fang 2 Fische", "Opa Bruno macht Fischbrötchen."],
    ["cnt", "", "Upgrade", 2, "⬆️", "Kauf 2 bessere Ausrüstungen", "Deine Hacke sieht müde aus."],
    ["cnt", "", "Crystal", 1, "💠", "Hacke einen Kristall auf den Himmelsinseln", "Der Sonnenstein mag Gesellschaft."],
    ["cnt", "", "Dance", 1, "🪩", "Mach ein Tanzspiel", "Gegen Grummel hilft Tanzen."],
    ["kill", "wald", "stumpling", 4, "🪵", "Klopf 4 Stumplinge wach", "Falk hört schon wieder Gegrummel."],
    ["kill", "wald", "shroomling", 2, "🍄", "Klopf 2 Pilzlinge wach", "Sie niesen Falk voll."],
    ["collect", "wald", "leuchtpilz", 5, "🍄", "Sammle 5 Leuchtpilze", "Oma Hilde kocht wieder Suppe."],
    ["reach", "wald", "bruecke", 1, "🌉", "Lauf zur Waldbrücke", "Falk hat dort seine Mütze verloren. Glaubt er."],
    ["reach", "wald", "ruine", 1, "🏛️", "Schau bei der Ruine vorbei", "Jemand hat dort gekichert."],
    ["boss", "wald", "waldkoenig", 1, "👑", "Übe mit dem Waldkönig", "Er sagt, ihm ist langweilig."],
    ["kill", "kueste", "krabbe", 4, "🦀", "Klopf 4 Krabben wach", "Jettes Zeh ist schon ganz rot."],
    ["collect", "kueste", "muschel", 5, "🐚", "Sammle 5 Muscheln", "Ole bastelt eine Kette. Heimlich."],
    ["reach", "kueste", "wrack", 1, "🚢", "Lauf zum Wrack", "Jette sucht ihren Anker. Er ist groß."],
    ["boss", "kueste", "koenigskrabbe", 1, "🦀", "Übe mit der Königskrabbe", "Sie übt Umarmen."],
    ["kill", "frost", "yetiling", 4, "⛄", "Klopf 4 Yetilinge warm", "Kalte Füße, du weißt schon."],
    ["collect", "frost", "eiskristall", 5, "💠", "Sammle 5 Eiskristalle", "Knut strickt jetzt mit Kristall-Knöpfen."],
    ["reach", "frost", "eishoehle", 1, "🧊", "Schau in die Eishöhle", "Senta fehlt noch ein Echo. Zum Zählen."],
    ["boss", "frost", "eisriese", 1, "🥶", "Übe mit dem Eisriesen", "Er will seinen Schal zeigen."],
    ["kill", "vulkan", "raptorling", 4, "🦖", "Klopf 4 Raptorlinge wach", "Sie haben Professor Knöchels Hut gefressen."],
    ["collect", "vulkan", "feueropal", 6, "🔶", "Sammle 6 Feueropale", "Mila baut daraus eine Nachtlampe für die Dinos."],
    ["use", "vulkan", "dinoei", 3, "🥚", "Bring 3 Dino-Eier ins Nest", "Sie rollen immer wieder weg. Kinder!"],
    ["use", "vulkan", "lavalauf", 1, "🔥", "Lauf noch mal über den Lavasee", "Der Professor hat seinen Stift vergessen."],
    ["use", "vulkan", "rundflug", 1, "🪽", "Mach einen Rundflug mit Fluffi", "Fluffi braucht Bewegung."],
    ["boss", "vulkan", "magmarex", 1, "🌋", "Übe mit dem Magma-Rex", "Er will wissen, ob das Sodbrennen weg ist."],
    ["cnt", "", "Cave", 3, "👾", "Besiege 3 Höhlen-Monster", "Sie klopfen nachts von unten an Opas Bett."],
    ["cnt", "", "Fossil", 1, "🦴", "Grabe ein Fossil aus", "Der Professor sammelt Knochen. Alte. Zum Glück."],
  ];
  var RANK = { Crystal: "isles", Dance: "dance" };

  // ------------------------------------------------------------------
  // Spielstand
  // ------------------------------------------------------------------
  function int(v, lo, hi) {
    return typeof v === "number" && isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : lo;
  }
  function clean(r) {
    r = r && typeof r === "object" && !Array.isArray(r) ? r : {};
    var d = { Ch: int(r.Ch, 0, CH.length), M: 0, N: int(r.N, 0, 1e6), B: int(r.B, 0, 1e12), K: typeof r.K === "string" ? r.K.slice(0, 16) : "", Off: r.Off === true, FreeN: int(r.FreeN, 0, 1e9), F: int(r.F, -1, FREE.length - 1), Tot: {} };
    if (CH[d.Ch]) d.M = int(r.M, 0, CH[d.Ch].m.length - 1);
    if (r.Tot && typeof r.Tot === "object")
      Object.keys(r.Tot).slice(0, 40).forEach(function (k) {
        if (/^[a-z:]{3,40}$/.test(k)) d.Tot[k] = int(r.Tot[k], 0, 1e6);
      });
    return d;
  }
  var prev = G.sanitizeExtra;
  G.sanitizeExtra = function (raw, d) {
    if (prev) prev(raw, d);
    d.Story = clean(raw && raw.Story);
  };
  function data() {
    if (!G.data) return null;
    if (!G.data.Story || !G.data.Story.Tot) G.data.Story = clean(G.data.Story);
    return G.data.Story;
  }
  St.data = data;

  // ------------------------------------------------------------------
  // Welche Aufgabe ist dran?
  // ------------------------------------------------------------------
  function has(zone) {
    return !zone || !!(IM.Zones && IM.Zones.get(zone));
  }
  /** Text, warum ein Gebiet noch zu ist ("" = offen, null = regelt das Gebiet selbst) */
  St.lock = function (id) {
    var s = data();
    var lv = (G.data && G.data.PlayerLevel) || 1;
    if (!s) return null;
    if (id === "wald") return "";
    if (id === "kueste") return s.Ch >= 2 || lv >= 6 ? "" : "nach Kapitel 2 oder ab Level 6";
    if (id === "frost") return s.Ch >= 3 || lv >= 12 ? "" : "nach Kapitel 3 oder ab Level 12";
    if (id === "vulkan") return s.Ch >= 4 || lv >= 16 ? "" : "nach Kapitel 4 oder ab Level 16";
    return null;
  };
  St.open = function (id) {
    if (!has(id)) return false;
    if (IM.Zones.free) return true;
    var l = St.lock(id);
    if (l !== null) return !l;
    var d = IM.Zones.get(id);
    return !(d.lv && (G.data.PlayerLevel || 1) < d.lv);
  };
  function ready() {
    return !!(IM.World && IM.World.ok && IM.Play && IM.Play.ready() && G.data && !P.inTutorial());
  }
  function freeOk(f) {
    return !f[1] || St.open(f[1]);
  }
  function pickFree(s) {
    var l = [];
    FREE.forEach(function (f, i) {
      if (i !== s.F && freeOk(f)) l.push(i);
    });
    s.F = l[Math.floor(Math.random() * l.length)] || 0;
    s.K = "";
  }
  var made = {};
  function current() {
    var s = data();
    if (!s) return null;
    var c = CH[s.Ch];
    if (c && has(c.zone)) {
      var m = c.m[s.M];
      m.zone = m.home ? "" : c.zone;
      m.key = s.Ch + ":" + s.M;
      return m;
    }
    if (s.F < 0 || !FREE[s.F] || !freeOk(FREE[s.F])) pickFree(s);
    var f = FREE[s.F];
    var k = "f" + s.FreeN + ":" + s.F;
    if (made.key !== k) made = { free: true, key: k, t: f[0], zone: f[1], id: f[2], c: f[3], i: f[4], s: f[5], w: f[6], spot: f[0] === "reach" ? f[2] : "", place: f[0] === "fish" ? "fish" : RANK[f[2]], go: f[2] === "Upgrade" ? "gear" : "", guide: f[2] === "Cave" || f[2] === "Fossil" ? { kind: "dig" } : null };
    return made;
  }
  function need(m) {
    return m.c || 1;
  }
  function source(m) {
    if (m.t === "fish") return IM.Extra.data().S.fish || 0;
    return G.data.Counters[m.id] || 0;
  }
  function polled(m) {
    return m.t === "cnt" || m.t === "fish";
  }
  function active() {
    var s = data();
    return ready() && !s.Off ? current() : null;
  }
  St.active = active;

  // ------------------------------------------------------------------
  // Ablauf
  // ------------------------------------------------------------------
  var queue = []; // Gespräche und Karten, die warten, bis es ruhig ist
  var flash = null; // { text, until } kleine Feier auf der Karte
  var pre = null; // Zählerstand direkt nach der letzten Mission
  function begin(m) {
    var s = data();
    s.K = m.key;
    s.N = 0;
    // was während der kleinen Feier passiert, zählt schon mit
    s.B = polled(m) ? (pre && pre.k === m.key ? Math.min(pre.b, source(m)) : source(m)) : 0;
    pre = null;
    if (!m.free && (m.t === "collect" || m.t === "use")) {
      // schon vorher gesammelt: zählt mit
      var tk = m.t + ":" + m.id;
      s.N = Math.min(need(m), s.Tot[tk] || 0);
    }
    if (m.say) bubble(m.say[0], m.say[1], 0.6);
    G.save();
  }
  function give(r, blade, own, ownN) {
    var E = IM.Extra;
    var out = [];
    var Br = IM.Brawl;
    if (blade && Br && Br.data().Blade < blade) {
      Br.data().Blade = blade;
      out.push(Br.BLADES[blade].Icon + " " + Br.BLADES[blade].Name);
    }
    if (own && IM.Look && IM.Look.known(own)) {
      if (!E.data().Own[own]) {
        E.data().Own[own] = 1;
        out.push(ownN);
      } else r.shards = (r.shards || 0) + 15;
    }
    var t = E.give(r);
    if (t) out.push(t);
    return out.join(" · ");
  }
  var fin = false;
  var winT = 0;
  function complete(m, skipped) {
    var s = data();
    if (fin) return;
    fin = true;
    var ch = s.Ch;
    var c = CH[ch];
    var last = !m.free && s.M >= c.m.length - 1;
    var rw = skipped ? "" : give({ sec: m.free ? 240 : 90 + ch * 30 }, m.blade);
    if (skipped && m.blade) rw = give({}, m.blade);
    if (!skipped) P.addXp(m.free ? 14 : 10 + ch * 6);
    if (m.free) {
      if (!skipped) s.FreeN++;
      var five = !skipped && s.FreeN % 5 === 0;
      if (five) {
        var xr = give({ item: 1, shards: 5, gems: s.FreeN % 15 === 0 ? 1 : 0 });
        queue.push({ card: function () {
          return card("🎁", "5 Aufträge geschafft!", "Alle haben ein bisschen weniger Grummel. Danke!", xr, "#2ec27a");
        }, at: Date.now() + 900 });
      }
      pickFree(s);
    } else if (last) {
      s.Ch++;
      s.M = 0;
    } else s.M++;
    s.K = "";
    var nx = current();
    pre = nx && polled(nx) ? { k: nx.key, b: source(nx) } : null;
    var end = last ? give({ sec: 900, gems: c.end.gems || 3, shards: 20, item: 1 }, c.end.blade, c.end.own, c.end.ownN) : "";
    if (last && IM.Brawl) {
      IM.Brawl.data().Hearts = Math.min(20, IM.Brawl.data().Hearts + 1);
      end += " · ❤️ +10 Leben";
    }
    G.save();
    if (!skipped) {
      flash = { text: rw, i: m.i, until: Date.now() + 2600 };
      sfx("claim", 0.7);
      // Handy: neben einem Aktions-Knopf ist die Leiste sonst ausgeblendet
      doc.body.classList.add("stwin");
      root.clearTimeout(winT);
      winT = root.setTimeout(function () {
        doc.body.classList.remove("stwin");
      }, 6000);
      var q = doc.getElementById("quests");
      var r = q && q.getBoundingClientRect();
      U().confetti(26, r ? r.left + r.width / 2 : undefined, r ? r.top + 30 : undefined);
      if (m.dlg && m.t !== "talk") queue.push({ lines: m.dlg, at: Date.now() + (m.t === "boss" ? 1600 : 900) });
      else if (m.end) bubble(m.end[0], m.end[1], 1);
    }
    if (last) queue.push({ card: function () {
      if (ch >= STONE - 1 && IM.Show && IM.Show.fireworks) IM.Show.fireworks(14);
      return chapterCard(ch, end);
    }, at: Date.now() + 700 });
    refreshStone();
    fin = false;
    if (U().renderQuests) U().renderQuests();
  }
  function bump(m, n) {
    var s = data();
    if (s.K !== m.key) begin(m);
    if (s.N >= need(m)) return;
    s.N = Math.min(need(m), s.N + n);
    if (s.N < need(m)) sfx("tick", 0.6);
    else complete(m);
    if (U().renderQuests) U().renderQuests();
  }
  St.event = function (typ, o) {
    if (!G.data || !o) return;
    var s = data();
    var id = String(o.id || "");
    var n = Math.max(1, Math.floor(+o.n || 1));
    if (typ === "collect" || typ === "use") {
      var k = typ + ":" + id;
      if (/^[a-z:]{3,40}$/.test(k)) s.Tot[k] = Math.min(1e6, (s.Tot[k] || 0) + n);
    }
    var m = active();
    if (!m || m.t === "talk" || polled(m)) return;
    if ((m.zone || "") !== (o.zone || "")) return;
    var hit = m.t === typ && (m.t === "enter" || m.id === id);
    // ein Boss darf auch als normaler Gegner gemeldet werden
    if (!hit && m.t === "boss" && typ === "kill" && m.id === id) hit = true;
    // vorher gesammelte Dinge stecken schon im Startwert
    if (hit && s.K !== m.key) {
      begin(m);
      if (!m.free && (typ === "collect" || typ === "use")) s.N = Math.max(0, s.N - n);
    }
    if (hit) bump(m, n);
  };
  var smallN = 0;
  St.talk = function (id) {
    var w = WHO[id];
    if (!w || !ready() || dlg) return;
    var s = data();
    if (id === "knolle" && s.Off) {
      dialog([["knolle", "Na, wieder Lust auf Splitter-Suche?"]], null, [["📖 Ja, weiter!", St.resume], ["🎈 Später", null]]);
      return;
    }
    var m = active();
    if (m && m.t === "talk" && m.id === id) {
      if (s.K !== m.key) begin(m);
      dialog(m.dlg, function () {
        var c = current();
        if (c && c.key === m.key) complete(m);
      });
      return;
    }
    var l = SMALL[id] || ["Hallo!"];
    var lines = [[id, l[smallN++ % l.length]]];
    if (m && !m.free && (w.z || "") === (m.zone || "")) lines.push([id, "Dein Ziel: " + m.s + "!"]);
    dialog(lines);
  };
  St.resume = function () {
    var s = data();
    s.Off = false;
    G.save();
    sfx("quest", 0.6);
    var m = current();
    if (m && m.say) bubble(m.say[0], m.say[1], 0.4);
    if (U().renderQuests) U().renderQuests();
  };
  St.pause = function () {
    data().Off = true;
    hideBubble();
    G.save();
    U().toast("🎈 Alles klar, spiel einfach frei! Die Geschichte wartet bei Opa Bruno.", "info");
    if (U().renderQuests) U().renderQuests();
  };
  St.skip = function () {
    var m = active();
    if (!m) return;
    complete(m, true);
    U().toast("⏭️ Übersprungen. Weiter geht's!", "info");
  };
  /** nach der Anleitung (ui.js); true = Fenster gezeigt */
  St.tutDone = function () {
    if (!ready() || data().Ch || data().M) return false;
    U().popup(
      '<div class="popup" style="--rc:var(--gold)"><h2>🎉 Anleitung geschafft!</h2><div class="face">☀️</div><p>Du gräbst schon wie ein Profi. Aber was ist da unten?</p><p><b>Tief unter der Erde lag einmal der Sonnenstein.</b> Er ist in 4 Splitter zersprungen. Finde sie!</p><p class="note">Oben rechts steht immer dein nächstes Ziel. Keine Lust? Dann spiel einfach frei.</p><div class="btns">' +
        U().h.btn("btn-gold btn-big", "📖 Los geht's!", "storyStart") + U().h.btn("btn-blue btn-big", "🎈 Frei spielen", "storyFree") + "</div></div>",
      { sound: "rebirth" }
    );
    U().confetti(70);
    return true;
  };

  // ------------------------------------------------------------------
  // Karten
  // ------------------------------------------------------------------
  function shards(ch) {
    return '<div class="st-sh">' + CH.map(function (c, i) {
      return '<i class="' + (ch > i ? "on" : "") + '" style="--sc:#' + ("00000" + c.col.toString(16)).slice(-6) + '"></i>';
    }).join("") + "</div>";
  }
  function card(face, title, text, rw, col, extra) {
    return '<div class="popup st-card" style="--rc:' + col + '"><h2>' + title + '</h2><div class="face">' + face + "</div>" + (extra || "") + "<p>" + text + '</p><p class="st-rw">' + rw + '</p><div class="btns">' + U().h.btn("btn-green btn-big", "Super!", "popupClose") + "</div></div>";
  }
  function chapterCard(ch, rw) {
    var c = CH[ch];
    var n = CH[ch + 1];
    var next = n ? (has(n.zone) ? "Weiter geht es mit: <b>" + n.icon + " " + n.n + "</b>" : "Das nächste Kapitel kommt bald. Bis dahin gibt es <b>freie Aufträge</b>.") : "Ab jetzt gibt es <b>freie Aufträge</b>, so viele du willst.";
    return card(c.icon, ch === STONE - 1 ? "☀️ Der Sonnenstein ist heil!" : ch === CH.length - 1 ? "🌋 Ende gut, alles gut!" : "Kapitel " + (ch + 1) + " geschafft!", "<b>" + c.end.sum + "</b><br>" + next, rw, "var(--gold)", shards(ch + 1));
  }
  function dots(n, of) {
    var h = "";
    for (var i = 0; i < of; i++) h += '<i class="' + (i < n ? "on" : "") + '"></i>';
    return '<span class="st-dots">' + h + "</span>";
  }
  /** Zeile oben in der Aufgaben-Leiste */
  St.card = function (open) {
    if (!ready()) return "";
    var s = data();
    if (s.Off) return open ? '<button class="q q-story off" data-action="storyResume"><span class="q-ic">📖</span><span class="q-body"><span class="q-t">Geschichte weitermachen</span></span></button>' : "";
    if (flash && Date.now() < flash.until) return '<div class="q q-story win"><span class="q-ic">✅</span><span class="q-body"><span class="q-t">Geschafft!</span><span class="q-p">' + flash.text + "</span></span></div>";
    var m = current();
    var n = need(m);
    var c = CH[s.Ch];
    var N = s.K === m.key ? s.N : 0;
    return (
      '<div class="q q-story" data-action="storyOpen"><span class="q-ic">' + m.i + '</span><span class="q-body"><span class="q-t">' + m.s + "</span>" +
      (n > 1 ? '<span class="q-bar"><span style="width:' + Math.round((N / n) * 100) + '%"></span></span>' : "") +
      '<span class="st-row">' + (m.free ? dots(s.FreeN % 5, 5) : dots(s.M, c.m.length)) + (n > 1 ? '<span class="q-p">' + N + "/" + n + "</span>" : "") + '<button class="st-go" data-action="storyGo">Hin!' + (U().touch ? "" : " <kbd>H</kbd>") + "</button></span></span></div>"
    );
  };
  function sheet() {
    var s = data();
    var m = current();
    var c = CH[s.Ch];
    var b = U().h.btn;
    var soon = c && !has(c.zone);
    var h = '<div class="popup st-sheet"><h2>' + (m.free ? "📋 Freier Auftrag" : c.icon + " Kapitel " + (s.Ch + 1) + ": " + c.n) + "</h2>" + shards(s.Ch);
    if (soon) h += '<p class="note">Kapitel ' + (s.Ch + 1) + " (" + c.icon + " " + c.n + ") kommt bald!</p>";
    h += '<div class="st-goal"><span>' + m.i + "</span><div><b>" + m.s + "</b><small>" + m.w + "</small></div></div>";
    h += '<div class="btns">' + (s.Off ? b("btn-gold btn-big", "📖 Weitermachen", "storyResume") : b("btn-green btn-big", "👉 Hin!", "storyGo")) + b("btn-blue btn-big", "Zu", "popupClose") + "</div>";
    h += '<div class="btns st-min">' + b("btn-cyan btn-small", "🔁 Worum geht's?", "storyWhy") + b("btn-purple btn-small", m.free ? "🔀 Anderer Auftrag" : "⏭️ Überspringen", "storySkip") + (s.Off ? "" : b("btn-orange btn-small", "🎈 Frei spielen", "storyFree")) + "</div></div>";
    return h;
  }

  // ------------------------------------------------------------------
  // Wohin? (gelber Pfeil und "Hin!")
  // ------------------------------------------------------------------
  var KN = [3, 9]; // Opa Bruno, daneben der Sockel
  var STONE = [-4, 6];
  // der erste Splitter schwebt in der Höhle der Steinschicht (hoehlen.js)
  var SPL = [0, -40, -32];
  function splAt() {
    var q = IM.Hoehlen && IM.Hoehlen.list().filter(function (c) {
      return c.l === 1;
    })[0];
    if (q) SPL = [q.x, q.y, q.z];
  }
  function spotPos(Z, id) {
    var q = Z.spots.filter(function (x) {
      return x.id === id;
    })[0];
    return q ? { x: q.x, y: q.y + 6, z: q.z, id: q.id } : null;
  }
  function target(m) {
    var Zs = IM.Zones;
    var pl = IM.Play.X.player.p;
    var Z = Zs && Zs.cur;
    if (Z && Z.id !== m.zone) return spotPos(Z, "gate");
    if (!Z && m.zone) return { x: Zs.GATE[0], y: 9, z: Zs.GATE[1] };
    if (m.t === "kill" || m.t === "boss") {
      var best = null;
      var bd = 1e9;
      (IM.Brawl ? IM.Brawl.mobs() : []).forEach(function (b) {
        if (b.st === "ko" || (b.zone || "") !== (m.zone || "")) return;
        if (!(b.o.kind === m.id || String(b.id).indexOf(m.id) === 0 || (m.t === "boss" && b.o.boss))) return;
        var d = Math.hypot(b.x - pl.x, b.z - pl.z);
        if (!m.zone && b.lv > (G.data.PlayerLevel || 1) + 3) d += 500; // lieber einen leichten
        if (d < bd) {
          bd = d;
          best = b;
        }
      });
      if (best) return { x: best.x, y: best.y + best.h + 1, z: best.z };
    }
    if (!Z) {
      if (m.id === "knolle") return { x: KN[0], y: 7, z: KN[1] };
      if (m.id === "sonnenstein") return { x: STONE[0], y: 9, z: STONE[1] };
      if (m.id === "splitter") return pl.y > -1.5 ? { x: 10, y: 1, z: -14 } : { x: SPL[0], y: SPL[1] + 5, z: SPL[2] };
      if (m.place && !(m.place === "isles" && IM.Isles && IM.Isles.up && IM.Isles.up())) {
        var p = IM.Play.places().filter(function (q) {
          return q.id === m.place;
        })[0];
        if (p) return { x: p.x, y: (p.y || 0) + 9, z: p.z };
      }
      return null;
    }
    if (m.t === "talk") {
      var l = Z.def.npcs || Z.npcs || [];
      for (var i = 0; i < l.length; i++)
        if (l[i].id === m.id) {
          // Angaben dürfen im Gebiet oder in der Welt gemeint sein
          var local = Math.hypot(l[i].x - Z.ox, l[i].z - Z.oz) > Z.R + 80;
          var x = l[i].x + (local ? Z.ox : 0);
          var z = l[i].z + (local ? Z.oz : 0);
          return { x: x, y: Z.floor(x, z) + 7, z: z };
        }
    }
    if (Z.def.find) {
      var f = Z.def.find(m.t, m.id, pl);
      if (f) return f;
    }
    return m.spot ? spotPos(Z, m.spot) : null;
  }
  var aim = null;
  St.guide = function () {
    var m = active();
    return m && m.guide && !(IM.Zones && IM.Zones.cur) ? m.guide : null;
  };
  St.go = function () {
    var m = active();
    var Zs = IM.Zones;
    if (!m || dlg) return;
    if (m.go) return U().openPanel(m.go);
    if (IM.Play.busy() || IM.Play.mode() || Zs.going()) return;
    var Z = Zs.cur;
    sfx("quest", 0.5);
    if (m.zone && (!Z || Z.id !== m.zone)) {
      Zs.enter(m.zone, m.spot);
      return;
    }
    if (!m.zone && Z) {
      Zs.leave();
      return;
    }
    var t = target(m);
    if (Z && t) {
      // weit weg: Schnellreise zum Ort, der am nächsten liegt
      var p = IM.Play.X.player.p;
      var d = Math.hypot(t.x - p.x, t.z - p.z);
      var best = null;
      var bd = Math.min(d - 30, 1e9);
      Z.spots.forEach(function (q) {
        var e = Math.hypot(t.x - q.x, t.z - q.z);
        if (e < bd) {
          bd = e;
          best = q;
        }
      });
      if (d > 70 && best) {
        Zs.enter(Z.id, best.id);
        return;
      }
    }
    // der Pfeil des Spielers (Extras → Orte) macht Platz
    U().toast(t || m.guide ? "👉 Folge dem gelben Pfeil!" : "👀 " + m.w, "gold");
  };

  // ------------------------------------------------------------------
  // Gespräch
  // ------------------------------------------------------------------
  var faces = {};
  function face(id) {
    var w = WHO[id];
    if (faces[id] === undefined) {
      faces[id] = null;
      try {
        var L = id === "knolle" ? St.brunoLook() : id === "kuno" && IM.Brawl ? IM.Brawl.rivalLook(0) : null;
        var d = w.z && IM.Zones && IM.Zones.get(w.z);
        if (d) {
          var l = d.npcs || (d.zone && d.zone.npcs) || [];
          for (var i = 0; i < l.length; i++) if (l[i].id === id) L = typeof l[i].look === "function" ? l[i].look() : l[i].look;
        }
        if (L && typeof L === "object" && IM.World.snap)
          faces[id] = IM.World.snap(function () {
            return IM.Models.human(L, { hi: true });
          }, { y: 4.7, d: 6.6, s: 0.35 });
      } catch (e) {
        if (root.console) root.console.warn("Porträt", e);
      }
    }
    return '<span class="st-face" style="--wc:' + w.c + '">' + (faces[id] ? '<img alt="" src="' + faces[id] + '">' : w.e) + "</span>";
  }
  var dlg = null; // { lines, i, el, tx, n, timer, done, ask, at }
  function dialog(lines, done, ask) {
    if (dlg) return;
    hideBubble();
    var el = doc.createElement("div");
    el.className = "st-dlg";
    doc.getElementById("app").appendChild(el);
    dlg = { lines: lines, i: -1, el: el, done: done, ask: ask, at: 0 };
    el.addEventListener("click", function (e) {
      e.stopPropagation();
      var b = e.target.closest ? e.target.closest("button") : null;
      if (b && b.getAttribute("data-skip")) return closeDialog();
      if (b && b.getAttribute("data-a")) {
        var f = dlg.ask[+b.getAttribute("data-a") - 1][1];
        closeDialog();
        if (f) f();
        return;
      }
      next();
    });
    IM.Play.setMode({ id: "talk", clean: true, abort: closeDialog, step: function () {
      var pl = IM.Play.X.player;
      pl.v.set(0, 0, 0);
      pl.speed = 0;
    }, cam: null, pose: function () {
      return null;
    } });
    next();
  }
  function typed(full) {
    var d = dlg;
    var t = d.lines[d.i][1];
    d.n = full ? t.length : Math.min(t.length, d.n + 1);
    d.a.textContent = t.slice(0, d.n);
    d.b.textContent = t.slice(d.n);
    if (d.n >= t.length) {
      root.clearInterval(d.timer);
      d.timer = 0;
      d.el.classList.add("full");
    }
  }
  function next() {
    var d = dlg;
    if (!d || Date.now() - d.at < 160) return;
    d.at = Date.now();
    if (d.timer) return typed(true);
    if (d.i >= d.lines.length - 1) {
      if (!d.ask) closeDialog();
      return;
    }
    d.i++;
    d.n = 0;
    var l = d.lines[d.i];
    var w = WHO[l[0]];
    var end = d.i === d.lines.length - 1;
    d.el.classList.remove("full");
    d.el.innerHTML =
      '<div class="st-box" style="--wc:' + w.c + '">' + face(l[0]) + '<div class="st-tx"><b>' + w.n + '</b><p><span></span><span class="st-ghost"></span></p></div>' +
      (end && d.ask
        ? '<div class="st-ask">' + d.ask.map(function (a, i) {
            return '<button class="btn ' + (i ? "btn-blue" : "btn-gold") + '" data-a="' + (i + 1) + '">' + a[0] + "</button>";
          }).join("") + "</div>"
        : '<span class="st-next">' + (end ? "Fertig ✓" : "Weiter ▸") + "</span>") +
      dots(d.i + 1, d.lines.length) +
      (d.lines.length > 1 && !end ? '<button class="st-skip" data-skip="1">Überspringen ⏭</button>' : "") + "</div>";
    var sp = d.el.querySelectorAll("p span");
    d.a = sp[0];
    d.b = sp[1];
    typed();
    d.timer = root.setInterval(typed, 24);
    if (IM.Audio) IM.Audio.say(l[1], { pitch: w.p, rate: 1 });
  }
  function closeDialog() {
    var d = dlg;
    if (!d) return;
    dlg = null;
    root.clearInterval(d.timer);
    if (d.el.parentNode) d.el.parentNode.removeChild(d.el);
    if (IM.Audio) IM.Audio.hush();
    var md = IM.Play.mode();
    if (md && md.id === "talk") IM.Play.setMode(null);
    if (d.done) d.done();
  }
  St.talking = function () {
    return !!dlg;
  };
  function onKey(e) {
    if (/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "")) return;
    if (dlg) {
      if (["KeyE", "Enter", "Space", "Escape"].indexOf(e.code) < 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === "Escape") closeDialog();
      else if (dlg.ask && !dlg.timer && dlg.i === dlg.lines.length - 1) {
        var f = dlg.ask[0][1];
        closeDialog();
        if (f) f();
      } else next();
      return;
    }
    if (e.code === "KeyH" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && calm()) St.go();
  }

  // kleine Blase unten: stört nicht, geht von selbst weg
  var bub = null;
  var bubT = 0;
  function hideBubble() {
    root.clearTimeout(bubT);
    if (bub && bub.parentNode) bub.parentNode.removeChild(bub);
    bub = null;
  }
  function bubble(who, text, wait) {
    root.clearTimeout(bubT);
    bubT = root.setTimeout(function () {
      if (!ready() || data().Off) return;
      // wer ruft, muss auch in der Nähe sein: Opa Bruno bei der Mine, Mila beim Vulkan
      var here = (IM.Zones && IM.Zones.cur && IM.Zones.cur.id) || "";
      if (!calm() || (WHO[who].z || "") !== here) return bubble(who, text, 1.2);
      hideBubble();
      bub = doc.createElement("button");
      bub.className = "st-bub";
      bub.innerHTML = face(who) + "<span><b>" + WHO[who].n + "</b>" + text + "</span>";
      bub.addEventListener("click", hideBubble);
      doc.getElementById("app").appendChild(bub);
      if (IM.Audio) IM.Audio.say(text, { pitch: WHO[who].p });
      bubT = root.setTimeout(hideBubble, 4200 + text.length * 45);
    }, (wait || 0) * 1000);
  }
  function calm() {
    var u = U();
    return !dlg && u.calm() && !u.panel && !u.popupIsOpen() && !IM.Play.mode() && !IM.Play.busy() && !(IM.Zones && IM.Zones.going()) && !(IM.Fight && IM.Fight.active && IM.Fight.active()) && !doc.getElementById("accGate");
  }

  // ------------------------------------------------------------------
  // Opa Bruno, Sockel und Splitter
  // ------------------------------------------------------------------
  /** Opa Bruno sieht überall gleich aus: hier neben der Grube und im Start-Film (film3d.js) */
  St.brunoLook = function () {
    var L = IM.Models.lookFor(7, null, { miner: true, name: "Bruno" });
    L.hair = 0xf2efe6;
    L.hairStyle = "short";
    L.beard = 0xf6f3ea;
    L.skin = 0xf0c09a;
    L.shirt = 0xc8402f;
    L.pants = 0x2f5aa8;
    L.hatColor = 0xffc21a;
    L.pickaxe = false;
    L.face = { eye: "round", eyeColor: 0x3a7ab8, mouth: "smile", brow: 0xd8d4c8, blush: true, glasses: "none", stache: 0xf6f3ea, freckles: false };
    return L;
  };
  var kn = null;
  var spl = null;
  var gems = [];
  var sun = null;
  function crystal(T, col, s) {
    var g = new T.OctahedronGeometry(1, 0);
    var m = new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0, flatShading: true });
    var o = new T.Mesh(g, m);
    o.scale.set(0.62 * s, 1.35 * s, 0.62 * s);
    return o;
  }
  var shownCh = -1;
  function refreshStone() {
    var s = data();
    if (!sun) return;
    shownCh = s ? s.Ch : 0;
    var all = shownCh >= STONE;
    sun.visible = all;
    gems.forEach(function (g, i) {
      var on = shownCh > i;
      g.visible = !all;
      g.material.color.setHex(on ? CH[i].col : 0x8d8a92);
      g.material.emissive.setHex(on ? CH[i].col : 0x000000);
    });
  }
  function build(X) {
    var T = X.THREE;
    kn = IM.Models.human(St.brunoLook(), { hi: X.Q > 0 });
    kn.position.set(KN[0], 0, KN[1]);
    kn.rotation.y = Math.atan2(14 - KN[0], 24 - KN[1]);
    X.scene.add(kn);
    IM.World.addSolid(KN[0] - 1, 0, KN[1] - 1, KN[0] + 1, 6, KN[1] + 1, { noRay: true });
    var g = new T.Group();
    var st = new T.MeshStandardMaterial({ color: 0xb9a88c, roughness: 0.9, flatShading: true });
    [[3.1, 3.5, 0.7, 0.35], [2, 2.4, 1.5, 1.4], [2.5, 2.1, 0.45, 2.3]].forEach(function (c) {
      var o = new T.Mesh(new T.CylinderGeometry(c[0], c[1], c[2], 10), st);
      o.position.y = c[3];
      o.castShadow = o.receiveShadow = X.Q > 0;
      g.add(o);
    });
    for (var i = 0; i < 4; i++) {
      var q = crystal(T, 0x8d8a92, 0.85);
      gems.push(q);
      g.add(q);
    }
    sun = crystal(T, 0xffd23a, 2);
    sun.material.emissiveIntensity = 0.8;
    g.add(sun);
    g.position.set(STONE[0], 0, STONE[1]);
    X.scene.add(g);
    IM.World.addSolid(STONE[0] - 2.4, 0, STONE[1] - 2.4, STONE[0] + 2.4, 2.6, STONE[1] + 2.4, { noRay: true });
    spl = crystal(T, 0xffd23a, 1.3);
    spl.position.set(SPL[0], SPL[1] + 3, SPL[2]);
    spl.visible = false;
    spl.userData.unten = true;
    X.scene.add(spl);
    refreshStone();
  }
  var t0 = 0;
  function tickPlace(dt, clock) {
    if (!kn || (IM.Zones && IM.Zones.cur)) return;
    var p = IM.Play.X.player.p;
    var m = active();
    if (data() && data().Ch !== shownCh) refreshStone();
    var near = Math.hypot(p.x - KN[0], p.z - KN[1]);
    if (near < 90 && p.y > -8) {
      IM.Models.animHuman(kn, clock, "idle", 0);
      if (near < 14) {
        var a = Math.atan2(p.x - KN[0], p.z - KN[1]) - kn.rotation.y;
        kn.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 4);
      }
      gems.forEach(function (g, i) {
        var w = clock * 0.6 + (i * Math.PI) / 2;
        g.position.set(Math.cos(w) * 1.25, 4.1 + Math.sin(clock * 1.7 + i) * 0.18, Math.sin(w) * 1.25);
        g.rotation.y = clock + i;
      });
      sun.position.y = 5.6 + Math.sin(clock * 1.5) * 0.25;
      sun.rotation.y = clock * 0.8;
      t0 -= dt;
      if (t0 < 0 && data().Ch > 0 && near < 50) {
        t0 = 0.5;
        IM.Play.sparkle(2, STONE[0], 5, STONE[1], [1, 0.85, 0.4], 3, 1);
      }
    }
    spl.visible = !!(m && m.id === "splitter");
    if (spl.visible) {
      splAt();
      spl.position.x = SPL[0];
      spl.position.z = SPL[2];
      spl.rotation.y = clock * 1.4;
      spl.position.y = SPL[1] + 3.4 + Math.sin(clock * 2) * 0.35;
    }
  }
  if (IM.Play)
    IM.Play.place({
      id: "knolle", icon: "👴", name: "Opa Bruno", text: "Erzählt dir die Geschichte vom Sonnenstein", x: KN[0], z: KN[1], ly: 8.6, tx: 4, tz: 6,
      build: build,
      tick: tickPlace,
      prompt: function (p) {
        if (!ready() || (IM.Zones && IM.Zones.cur)) return null;
        var m = active();
        if (spl && spl.visible) {
          var e = Math.hypot(p.x - SPL[0], p.z - SPL[2]);
          if (e < 6 && Math.abs(p.y - SPL[1]) < 6)
            return { id: "stSpl", action: "Nehmen", object: "💛 Sonnenstein-Splitter", hold: 0, x: SPL[0], y: SPL[1] + 6, z: SPL[2], d: e - 4, run: function () {
              IM.Play.sparkle(26, SPL[0], SPL[1] + 3, SPL[2], [1, 0.85, 0.3], 14, 1.2);
              sfx("sparkle", 0.8);
              St.event("use", { zone: "", id: "splitter", n: 1 });
            } };
        }
        if (p.y > 5 || p.y < -3) return null;
        var d2 = Math.hypot(p.x - STONE[0], p.z - STONE[1]);
        if (m && m.id === "sonnenstein" && d2 < 8)
          return { id: "stSun", action: "Zusammensetzen", object: "☀️ Sonnenstein", hold: 0.6, x: STONE[0], y: 8, z: STONE[1], d: d2 - 4, run: function () {
            IM.Play.sparkle(40, STONE[0], 5, STONE[1], [1, 0.85, 0.3], 18, 1.5);
            sfx("rebirth", 0.8);
            St.event("use", { zone: "", id: "sonnenstein", n: 1 });
          } };
        var d = Math.hypot(p.x - KN[0], p.z - KN[1]);
        return d < 6.5 ? { id: "stKn", action: "Reden", object: "👴 Opa Bruno", hold: 0, x: KN[0], y: 7.6, z: KN[1], d: d, run: function () {
          St.talk("knolle");
        } } : null;
      },
    });

  // ------------------------------------------------------------------
  // Takt
  // ------------------------------------------------------------------
  function tick() {
    if (!ready()) return;
    var s = data();
    var Zs = IM.Zones;
    var busy = !calm();
    if (queue.length && !busy && Date.now() > queue[0].at) {
      var q = queue.shift();
      if (q.lines) dialog(q.lines);
      else {
        U().popup(q.card(), { sound: "rebirth" });
        U().confetti(90);
      }
      return;
    }
    var m = s.Off ? null : current();
    aim = m && !m.go ? target(m) : null;
    if (!m) return;
    if (flash && Date.now() > flash.until) {
      flash = null;
      U().renderQuests();
    }
    if (s.K !== m.key) {
      // erst feiern, dann das nächste Ziel
      if (flash || queue.length || dlg || (busy && U().popupIsOpen())) return;
      begin(m);
      U().renderQuests();
    }
    if (polled(m)) {
      var v = source(m);
      if (v < s.B) s.B = Math.max(0, v - s.N);
      if (v - s.B > s.N) bump(m, v - s.B - s.N);
      return;
    }
    if (s.N >= need(m)) return complete(m);
    // selbst nachsehen, falls ein Gebiet es nicht meldet
    var Z = Zs && Zs.cur;
    if (Z && Z.id === m.zone && !Zs.going()) {
      if (m.t === "enter") bump(m, 1);
      else if (m.t === "reach") {
        var o = Z.spots.filter(function (x) {
          return x.id === m.id;
        })[0];
        var p = IM.Play.X.player.p;
        if (o && Math.hypot(o.x - p.x, o.z - p.z) < Math.max(10, (o.r || 10) * 0.8)) bump(m, 1);
      }
    }
  }
  function init() {
    var A = U().ACTIONS;
    var Zs = IM.Zones;
    A.storyStart = function () {
      U().closePopup();
      St.resume();
    };
    A.storyFree = function () {
      U().closePopup();
      St.pause();
    };
    A.storyResume = function () {
      if (U().popupIsOpen()) U().closePopup();
      St.resume();
    };
    A.storyOpen = function () {
      U().popup(sheet(), { front: true });
    };
    A.storyGo = function () {
      if (U().popupIsOpen()) U().closePopup();
      St.go();
    };
    A.storySkip = function () {
      U().closePopup();
      St.skip();
    };
    A.storyWhy = function () {
      U().closePopup();
      if (IM.Play.mode() || IM.Play.busy()) return;
      dialog([["knolle", "Der Sonnenstein ist in vier Splitter zersprungen. Darum grummeln alle."], ["knolle", "Graben bringt Geld und bessere Hacken. Deine Helfer verdienen mit."], ["knolle", "Ein paar Klapse vertreiben den Grummel. Danach sind alle wieder nett."], ["knolle", "Finde die Splitter: Höhle, Wald, Küste, Schnee. Und mein Käsebrot!"]]);
    };
    if (Zs) {
      var note = Zs.note;
      Zs.note = function (id) {
        var m = active();
        return m && m.zone === id ? "📖 Dein Ziel" : note ? note(id) : "";
      };
      Zs.target = function () {
        if (!aim || !active()) return null;
        if (!Zs.cur && ((IM.Play.guide && IM.Play.guide()) || (U().guideChest && G.chest) || (IM.Meteor && IM.Meteor.guide && IM.Meteor.guide()))) return null;
        return aim;
      };
      var en = Zs.onEnter;
      Zs.onEnter = function (id) {
        if (en) en(id);
        St.event("enter", { zone: id, id: id });
      };
    }
    // Gegner in der Hauptwelt; Gebiete melden ihre selbst
    if (IM.Brawl && IM.Brawl.onKo)
      IM.Brawl.onKo(function (b) {
        if (!b.zone && /^rowdy/.test(String(b.id))) St.event("kill", { zone: "", id: "rowdy", n: 1 });
      });
    root.addEventListener("keydown", onKey, true);
    root.setInterval(function () {
      try {
        tick();
      } catch (e) {
        if (root.console) root.console.error(e);
      }
    }, 300);
  }

  /** Admin: next | skip | off | on | free | c0..c5 */
  St.admin = function (what) {
    if (!ready()) return [false, "Erst die Anleitung fertig machen"];
    var s = data();
    var m;
    if (what === "off") {
      s.Off = !s.Off;
      return [true, s.Off ? "🎈 Geschichte aus" : "📖 Geschichte an"];
    }
    s.Off = false;
    if (what === "next") {
      m = current();
      if (s.K !== m.key) begin(m);
      complete(m);
      return [true, "✅ Geschafft: " + m.s];
    }
    var c = /^c([0-5])$/.exec(what);
    if (!c) return [false, "Unbekannt"];
    s.Ch = +c[1];
    s.M = 0;
    s.K = "";
    s.Tot = {};
    s.F = -1;
    queue = [];
    refreshStone();
    G.save();
    return [true, s.Ch < CH.length ? "📖 Kapitel " + (s.Ch + 1) + " beginnt" : "📋 Freie Aufträge"];
  };
  St.CH = CH;
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init);
  else init();
})(window);

---
title: Melkvee
description: Het Melkvee-overzicht met koppels, beweiding en kengetallen. Leg je melkvee vast in koppels en registreer per dier levensnummer, koppel en afvoer.
section: Gegevens vastleggen
order: 8
inApp:
  - Melkvee
routes:
  - farm.$b_id_farm.$calendar.livestock._index.tsx
  - farm.$b_id_farm.$calendar.livestock.new.tsx
  - farm.$b_id_farm.$calendar.livestock.animal*
  - farm.$b_id_farm.$calendar.livestock.rvo.tsx
watch:
  - fdm-app/app/components/blocks/livestock/**
keywords:
  - veestapel
  - melkvee
  - koppel
  - jongvee
  - GVE
  - dieren registreren
related:
  - beweiding
  - background/beweiding
---

In {{appName}} leg je je melkvee vast in koppels: groepen dieren die samen worden gehouden en samen weiden, zoals de melkkoeien of het jongvee. Elke koppel hoort bij een diercategorie van RVO, en daarmee weet {{appName}} hoeveel grootvee-eenheden (GVE) een dier telt. Met je veestapel leg je daarna de [beweiding](/manual/beweiding) vast en zie je de veebezetting op je grasland.

## Je eerste koppel {#eerste-koppel}

Heeft je bedrijf nog geen dieren, dan zie je in het menu **Melkvee toevoegen**. Staat [Dieren ophalen bij RVO](#rvo) voor je aan, dan kies je daar eerst hoe je begint. **Ophalen bij RVO** staat dan vooraf gekozen: je dieren komen met hun levensnummer uit de I&R-registratie. Voert RVO onderhoud uit, dan staat **Zelf een koppel invoeren** vooraf gekozen.

Met **Zelf een koppel invoeren** maak je je eerste koppel aan:

1. Kies de diercategorie, bijvoorbeeld melk- en kalfkoeien. Voorlopig kun je alleen diercategorieën van graasdieren kiezen: rundvee, schapen, geiten, paarden en pony's. {{appName}} vult een naam voor de koppel in, die je kunt aanpassen.
2. Vul het aantal dieren in; het veld begint leeg.
3. Kies bij **Aanwezig sinds** de dag waarop de dieren op het bedrijf en in de koppel kwamen. Vooraf staat 1 januari van het gekozen jaar ingevuld, omdat die dag vaak niet bekend is; laat die staan als je de datum niet weet. Een dag in de toekomst kan niet.
4. Klik op **Koppel aanmaken**.

{{appName}} maakt het aantal dieren aan zonder oormerk. Voor beweiding en veebezetting is het aantal genoeg; oormerk en levensnummer kun je later per dier aanvullen. Na het opslaan kom je op het Melkvee-overzicht.

## Het Melkvee-overzicht {#overzicht}

Vanaf dat moment staat **Melkvee** in het menu. Het opent het Melkvee-overzicht. Met het pijltje ernaast klap je de onderdelen **Beweidingskalender**, **Beweidingsplanner**, **Weidegang** en **Vee** uit; op een Melkvee-pagina staan ze al open.

Het overzicht heeft drie delen:

- _Kengetallen:_ het aantal dieren nu, de [GVE](#gve) gemiddeld over het jaar (voor een jaar dat nog moet komen: van vandaag), de weidedagen, de voortgang naar Weidemelk en het beweidingsplatform. Met **Weidegang** open je de [inzichten](/manual/beweiding#inzichten).
- _Beweiding:_ per perceel de afgelopen week en de komende week, in de kleuren van de [beweidingskalender](/manual/beweiding#kalender), met daaronder de geplande beweiding van deze week. Met **Beweidingskalender** open je de hele kalender.
- _Koppels:_ een kaart per koppel, met het aantal dieren nu, de [GVE](#gve) gemiddeld over het jaar (voor een jaar dat nog moet komen: van vandaag) en of de koppel nu weidt.

Bovenaan voeg je direct iets toe: **Beweiding toevoegen** (kies een perceel), **Dier toevoegen** of **Koppel toevoegen**.

![Het Melkvee-overzicht met kengetallen, beweiding en koppels](screenshot:veestapel-overzicht)

## Koppels beheren {#koppels}

Je beheert je koppels op het Melkvee-overzicht en bovenaan de pagina [Vee](#dieren):

- _Aantal aanpassen:_ met de plus en min op de kaart van een koppel zonder levensnummers. Een koppel met dieren met een levensnummer, bijvoorbeeld uit [RVO](#rvo), houd je per dier bij; die kaart toont alleen het aantal. Met de plus voeg je dieren zonder oormerk toe: vul het aantal in en bij **Aanwezig sinds** de dag waarop ze in de koppel kwamen, vooraf vandaag, en klik op **Toevoegen**. Kies een eerdere dag als de dieren er al eerder waren; dan tellen ze vanaf die dag mee voor de GVE en de veebezetting. Met de min voer je een dier af; je bevestigt dat met **Afvoeren bevestigen**. Dieren zonder oormerk worden als eerste afgevoerd.
- _Nog een koppel:_ klik op **Koppel toevoegen**, bijvoorbeeld voor droogstaande koeien of jongvee. De naam volgt de diercategorie, tot je zelf een naam typt. Heeft je bedrijf al dieren met een levensnummer, bijvoorbeeld uit [RVO](#rvo), dan mag je het aantal dieren leeg laten: de koppel begint dan leeg, voor dieren die je later bij RVO ophaalt. Ook hier kies je bij **Aanwezig sinds** sinds wanneer de dieren er zijn, vooraf 1 januari van het gekozen jaar.
- _Via het menu op de kaart:_ **Naam wijzigen**, **Dieren verplaatsen naar andere koppel** en **Koppel verwijderen**. Een koppel met dieren kun je pas verwijderen als je de dieren hebt afgevoerd of verplaatst.

Het aantal dieren in een koppel wordt niet apart opgeslagen: {{appName}} telt de dieren die op dat moment in de koppel zitten.

## Vee {#dieren}

Met **Al het vee bekijken** of **Vee** in het menu open je de pagina Vee. Bovenaan staan je koppels, met dezelfde kaarten als op het overzicht; zo beheer je de [koppels](#koppels) en de dieren op één plek. Met **Koppel toevoegen** maak je een nieuwe koppel. Met _Dieren bekijken_ op een kaart spring je naar de lijst met alleen de dieren van die koppel.

Daaronder staat de lijst van alle dieren, per koppel en daarbinnen op werknummer. Klik op een kolomkop om op die kolom te sorteren; nog een keer klikken draait de volgorde om. Op een telefoon staat elk dier op twee regels: werknummer en koppel links, levensnummer en datum rechts; de kolomkoppen staan er als knoppen boven de lijst. Geboortedatum en geslacht zie je daar op de pagina van het dier. Je zoekt in alle kolommen, zoals werknummer, levensnummer, koppel, diercategorie en datum; een levensnummer vind je met en zonder spaties. Je filtert op koppel, of kiest _Afgevoerd in_ het gekozen jaar: dan zie je de dieren die in dat jaar het bedrijf hebben verlaten, met de datum en de reden. De kop van de lijst noemt de gekozen koppel en hoeveel dieren de lijst toont, bijvoorbeeld _Dieren van Melkkoeien (60 van 80)_. Ga je terug van een dier, dan staat de lijst weer op dezelfde koppel en zoekopdracht. Een dier zonder levensnummer heeft een streepje. Met **Dier toevoegen** voeg je één dier toe en wijs je het direct aan een koppel toe. Bij **Herkomst** kies je hoe het dier op het bedrijf kwam; daar staat niets vooraf ingevuld. Is het op het bedrijf geboren, dan vul je de geboortedatum in; dat is ook de dag waarop het in de koppel kwam. Vooraf staat daar vandaag als je het huidige jaar hebt gekozen, en 1 januari van een eerder jaar. Is het aangevoerd van een ander bedrijf of geïmporteerd, dan vul je bij **Aanwezig sinds** de dag in waarop het op het bedrijf kwam, en de geboortedatum alleen als je die weet. Net als bij een nieuwe koppel staat bij **Aanwezig sinds** vooraf 1 januari van het gekozen jaar. Zonder geboortedatum telt het dier voor de [GVE](#gve) de schatting voor zijn diercategorie.

Klik op een dier om de details te openen. Bovenaan staan het levensnummer, de koppel, de diercategorie, sinds wanneer het dier op het bedrijf is en hoe het er kwam, en de weidegang in het gekozen jaar. Daaronder:

- vul je levensnummer, werknummer, geboortedatum en geslacht aan en sla je ze op met **Wijzigingen opslaan**. Is het geslacht nog niet bekend, dan staat er _Onbekend_. Bij runderen, paarden en pony's kies je ook de haarkleur, uit de haarkleuren die RVO nu voor die diersoort kent; een haarkleur die het dier al had, blijft te kiezen. Haal je de dieren op bij RVO, dan neemt {{appName}} de haarkleur van RVO over. Staat het dier ook bij RVO, dan zie je wat je hier wijzigt de volgende keer dat je de dieren ophaalt als verschil met RVO;
- verplaats je het dier naar een andere koppel met **Verplaats naar koppel**;
- leg je vast dat het dier het bedrijf verlaat, met datum en reden, met **Afvoer vastleggen**. De datum vul je zelf in; er staat niets vooraf ingevuld, en de knop werkt pas als je een datum hebt gekozen. Een afvoer in de toekomst houdt het dier tot die datum in zijn koppel, en de pagina toont dan wanneer het vertrek gepland is;
- zie je de beweidingshistorie van het dier en in welke koppels het heeft gelopen.

### Een dier verplaatsen {#verplaatsen}

Een dier volgt zijn levensloop. Je verplaatst het naar een andere koppel van dezelfde diercategorie, of naar de volgende levensfase van dezelfde diersoort: jongvee wordt een pink, en een pink gaat na het afkalven naar de melkkoeien. Terug naar een jongere leeftijdsgroep of naar een andere diersoort kan niet; een waterbuffel wordt dus nooit een melkkoe. Sommige diercategorieën tellen ook de jongen mee, zoals de pasgeboren lammeren bij de melkgeiten, of de lammeren tot ongeveer 4 maanden bij de schapen op het bedrijf waar ze geboren zijn. Die jongen kun je naar hun eigen categorie verplaatsen, ook al is dat een jongere leeftijdsgroep dan die van de moederdieren. Soms hangt de volgende fase af van het geslacht: een vaarskalf gaat naar het vrouwelijk jongvee, een stierkalf naar de fokstieren.

Bij **Doelkoppel** zie je daarom alleen de koppels waar het dier naartoe kan. Is het geslacht nog onbekend en kan maar één geslacht naar de gekozen koppel, dan krijgt het dier dat geslacht; dat staat onder de keuze. Hetzelfde geldt voor **Dieren verplaatsen naar andere koppel** op een koppelkaart: daar zie je alleen de koppels waar alle dieren van de koppel naartoe kunnen.

### Levensnummer en werknummer {#levensnummer}

Het werknummer is een deel van het levensnummer op het oormerk: de 4 cijfers voor het laatste cijfer. In NL 1234567 8901 2 is het werknummer dus 8901. Vul je bij een rund een Nederlands levensnummer in, dan vult {{appName}} het werknummer zelf in. Je kunt het daarna nog aanpassen. Een dier zonder levensnummer krijgt een werknummer vanaf 10001, en dat nummer vervangt {{appName}} zodra je het levensnummer invult.

{{appName}} controleert het levensnummer van een rund met een Nederlands oormerk: het heeft 9 of 12 cijfers, en het laatste cijfer is een controlecijfer dat moet kloppen bij de andere cijfers. Zo valt een tikfout direct op. Een levensnummer uit een ander land neemt {{appName}} over zoals je het invult.

Een werknummer en een levensnummer horen op je bedrijf bij één dier tegelijk. Is een dier afgevoerd, dan kan een ander dier het nummer weer krijgen.

De diercategorie van de koppel bepaalt welk geslacht een dier mag hebben. Een dier in de koppel melk- en kalfkoeien is bijvoorbeeld altijd vrouwelijk. Voeg je een dier zonder geslacht toe aan zo'n koppel, dan krijgt het dat geslacht vanzelf.

## Dieren ophalen bij RVO {#rvo}

Je runderen, schapen, geiten en paarden staan in de identificatie en registratie (I&R) van RVO. Met **Ophalen bij RVO** op het Melkvee-overzicht of op de pagina Vee haal je ze op voor het gekozen jaar. Deze functie wordt stap voor stap beschikbaar; zie je de knop niet, dan staat ze nog niet voor je aan.

Je logt in bij RVO met eHerkenning, net als bij het [ophalen van percelen](/manual/bedrijf-aanmaken#rvo): met **Verbinden met RVO** ga je naar de inlogpagina van RVO en kom je daarna terug. RVO zoekt de UBN's bij het KvK-nummer van je bedrijf. Per dier vraagt {{appName}} op wanneer het op je bedrijf kwam en wegging, en waarom. Een balk laat zien hoeveel dieren al zijn opgevraagd; bij een paar honderd dieren duurt dat een tot twee minuten, en na de eerste dieren zie je hoe lang het nog ongeveer duurt. Er verandert niets tot je de wijzigingen opslaat.

Voert RVO onderhoud uit aan de I&R, dan zie je dat bovenaan de kaart, met de tijden van het onderhoud. Tijdens het onderhoud kun je geen dieren ophalen; probeer het daarna opnieuw. Dieren die je al hebt opgehaald, kun je wel opslaan. Gepland onderhoud zie je al van tevoren.

Haal je voor het eerst dieren op en heeft nog geen dier op je bedrijf een levensnummer, bijvoorbeeld omdat je koppels met een aantal dieren hebt aangemaakt, dan zie je eerst een samenvatting **Per diercategorie**: hoeveel dieren er bij RVO staan, hoeveel getelde dieren een levensnummer krijgen, hoeveel dieren nieuw zijn en hoeveel er in dat jaar zijn afgevoerd. Per categorie kies je in welke koppel de nieuwe dieren komen. Een nieuwe koppel krijgt een korte naam naar de diercategorie, zoals _Melkkoeien_ of _Jongvee < 1 jaar_; die kun je later wijzigen. Staan bij RVO van een dier het geslacht of de geboortedatum niet, dan stelt {{appName}} geen diercategorie voor en kies je zelf een koppel. Wil je de dieren een voor een zien, zet dan **Details per dier** aan.

Anders, of met **Details per dier**, zie je per dier hoe het op je bedrijf staat en hoe het bij RVO staat:

- _Nieuw_: het dier staat bij RVO, maar nog niet op je bedrijf. Bij **Koppels voor nieuwe dieren** kies je per groep in welke koppel de nieuwe dieren komen: een bestaande koppel, of een nieuwe koppel van de voorgestelde diercategorie. Per dier pas je dat in de lijst nog aan.
- _Geteld dier_: heb je een koppel met een aantal dieren aangemaakt, dan hebben die dieren nog geen levensnummer. {{appName}} koppelt elk dier van RVO aan zo'n geteld dier van dezelfde diersoort, in een koppel die bij het geslacht past. Met **Koppelen en bijwerken** krijgt het getelde dier het levensnummer en de gegevens van RVO, en houdt het zijn koppel en beweiding.
- _Verschilt_: het dier staat op je bedrijf, maar bij RVO met andere gegevens, zoals een andere aankomst of een vertrek. Je ziet wat er verandert. Met **Eigen aankomst en vertrek houden** neem je alleen de andere gegevens over.
- _Niet bij RVO_: het dier staat op je bedrijf, maar niet bij RVO in dat jaar. Blijven er na het koppelen getelde dieren over, dan had je er meer geteld dan er bij RVO staan; die stelt {{appName}} voor te verwijderen. Dat doet {{appName}} niet bij een diersoort die RVO niet opgaf, zoals varkens, of waarvan de lijst van RVO niet compleet is; daar blijven de dieren staan, tenzij je zelf voor verwijderen kiest.
- _Gelijk_: er is niets te doen. Deze dieren zie je met de keuze _Alle dieren_. Zijn alle dieren gelijk aan RVO, dan zie je dat in één melding en ga je terug met **Klaar**.

In de lijst zoek je een dier op levensnummer of werknummer, en kies je een diercategorie of een status. De lijst toont 100 dieren tegelijk; met de knop onder de lijst zie je de volgende. Op een telefoon staat elk dier als een kaart onder elkaar, met je keuze onderaan. Bovenaan blijft een balk staan met wat het opslaan doet, zoals hoeveel dieren erbij komen en hoeveel nieuwe koppels er komen. Heeft een nieuw dier nog geen koppel, dan staat dat in die balk, en met **Koppel kiezen** ga je naar de eerste keuze die nog open staat.

Met **Wijzigingen opslaan** zie je wat er gebeurt, met de nieuwe koppels en hun aantal dieren, en sla je alles in één keer op. Lukt één wijziging niet, dan verandert er niets en blijven je keuzes staan. Haal je de dieren later nog een keer op, dan zie je alleen wat er sindsdien bij RVO is veranderd.

Ga je naar een andere pagina voordat je hebt opgeslagen, dan vraagt {{appName}} eerst of je de pagina wilt verlaten: de opgehaalde dieren en je keuzes worden niet bewaard, en daarna haal je de dieren opnieuw op.

Een dier dat op je bedrijf geboren is, krijgt als aankomst zijn geboortedatum. Een dier dat bij RVO is afgevoerd, krijgt de reden van RVO: afgevoerd naar een ander bedrijf, geslacht, overleden, geëxporteerd, geruimd of vermist. Een dier waarvan de registratie bij RVO is ingetrokken, neemt {{appName}} niet over.

## GVE en veebezetting {#gve}

Hoeveel grootvee-eenheden (GVE) een dier telt, volgt uit de [omrekentabel grootvee-eenheid van RVO](https://www.rvo.nl/form/omrekentabel-grootvee-eenheid):

| Dier                                         | GVE per dier |
| -------------------------------------------- | ------------ |
| Rund of waterbuffel jonger dan 6 maanden     | 0,4          |
| Rund of waterbuffel van 6 maanden tot 2 jaar | 0,6          |
| Rund of waterbuffel vanaf 2 jaar             | 1,0          |
| Paard, pony of ezel                          | 1,0          |
| Schaap of geit                               | 0,15         |
| Hert                                         | 0,15         |

Herten staan niet in de tabel van RVO; die waarde komt uit de Subsidieregeling extensivering melkveehouderij. Voor overige diersoorten gebruikt {{appName}} de andere klassen uit dezelfde tabel.

Bij runderen telt de leeftijd van het dier op elke dag: een kalf telt 0,4 en vanaf de dag dat het 6 maanden is 0,6, en een pink telt vanaf haar tweede verjaardag 1,0. Daarvoor heeft {{appName}} de geboortedatum nodig. Zonder geboortedatum, zoals bij dieren zonder oormerk, telt een dier een schatting voor zijn diercategorie. Die schatting staat niet in de tabel van RVO: {{appName}} weegt de leeftijdsklassen naar de tijd die een dier van die categorie er gewoonlijk in doorbrengt. Jongvee jonger dan 1 jaar telt dan bijvoorbeeld 0,5, en vrouwelijk jongvee vanaf 1 jaar 0,6. Dat getal zie je ook achter de diercategorie als je een koppel aanmaakt.

De GVE is een gemiddelde over het jaar: {{appName}} telt per dag de GVE van de dieren die er die dag waren, en deelt de som door het aantal dagen. Een dier dat een half jaar op het bedrijf was, telt dus half. Voor een afgelopen jaar is dat het gemiddelde over het hele jaar, voor dit jaar het gemiddelde van 1 januari tot en met vandaag. Zo staat het bij de kengetallen en op de koppelkaarten. Kies je een jaar dat nog moet komen, dan zijn er nog geen dagen om te middelen: dan zie je de GVE van vandaag, met _GVE vandaag_ erachter. In het huidige jaar toont het kengetal ook de GVE van vandaag, en kies je boven de koppelkaarten tussen **Gemiddeld** en **Vandaag**. De GVE van vandaag past bij het aantal dieren dat nu in de koppel zit.

De veebezetting op al het grasland, bij **Veebezetting platform** op Weidegang, is de GVE van alle koppels gedeeld door de oppervlakte grasland van het bedrijf (zonder bufferstroken).

Hoe {{appName}} de veebezetting op het beweidingsplatform berekent, lees je in de [achtergrond bij beweiding](/manual/background/beweiding#veebezetting).

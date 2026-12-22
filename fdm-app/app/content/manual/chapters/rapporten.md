---
title: Rapporten
description: Maak het bemestingsplan of BedrijfsBodemWaterPlan per teeltjaar als PDF en JSON, en dien het in bij een uitvraag zonder toegang te geven.
section: Resultaten
order: 5
updated: 2026-12-22
aliases:
  - bemestingsplan
  - bbwp
inApp:
  - Rapporten
routes:
  - farm.$b_id_farm.reports*
  - farm.$b_id_farm.bemestingsplan*
  - api.report.download.*
  - organization.$slug.reports*
  - organization.$slug.requests*
  - farm.$b_id_farm.requests*
  - farm.requests*
  - api.organization.$slug.requests*
watch:
  - fdm-app/app/components/blocks/reports/**
  - fdm-app/app/components/blocks/data-requests/**
keywords:
  - rapport
  - bemestingsplan
  - PDF
  - JSON
  - mestplan
  - BedrijfsBodemWaterPlan
  - BBWP
  - bodemscore
  - rapport indienen
  - intrekken
  - uitvraag
  - indienen
related:
  - gebruiksruimte
  - bemestingsadvies
  - bodemkwaliteit
---

Een rapport legt je bedrijf vast voor één teeltjaar: zo was het op de dag dat je het maakte. Je bewaart het als PDF, bijvoorbeeld om mee te geven aan een teler of controleur, en als JSON voor andere software. Vraagt een organisatie om een rapport, dan dien je het in bij haar uitvraag, zonder dat ze je bedrijf kan zien. Er zijn twee soorten rapporten: het bemestingsplan en het BedrijfsBodemWaterPlan (BBWP). Heb je nog geen bemestingen ingevoerd? Laat dan [Gerrit](/manual/gerrit) een plan voorstellen.

|                     | Toegang                                  | Rapporten                                 |
| ------------------- | ---------------------------------------- | ----------------------------------------- |
| Wat de ander krijgt | Het bedrijf zelf: meekijken of meewerken | Eén document                              |
| Welke gegevens      | Alles van het bedrijf, alle jaren        | Alleen wat in het rapport staat           |
| Wanneer             | Live, ook latere wijzigingen             | Zoals het was op de datum van het rapport |
| Hoe lang            | Tot de rol wordt verwijderd              | Tot je het rapport intrekt                |
| Wat je doet         | Toegang geven, uitnodigen                | Indienen bij een uitvraag, intrekken      |

Rollen beheer je bij [Toegang](/manual/samenwerken#toegang); rapporten dien je in bij een uitvraag.

## Een rapport maken {#maken}

1. Kies in de zijbalk **Rapporten**.
2. Kies het soort rapport en het teeltjaar, en klik op **Genereren**.
3. Klik op de naam van het rapport om het te bekijken. Op een smal scherm gebruik je het oogpictogram (**Bekijken**). Met het downloadpictogram (**Downloaden**) download je de PDF of de **Gegevens als JSON**.

## Wat staat in het bemestingsplan? {#inhoud}

- een samenvatting met de bedrijfsgegevens, de gebruiksruimte (gepland tegenover ruimte), het bemestingsadvies (gepland tegenover advies), de organische-stofbalans, een gewasoverzicht en de totale hoeveelheid meststoffen die je nodig hebt;
- een overzicht van alle percelen;
- per perceel een pagina met de bodem, het teeltplan, de normen, het advies en de geplande bemestingen;
- een lijst met bufferstroken.

De JSON bevat dezelfde cijfers, per perceel herkenbaar aan zijn ID, zonder de vorm van de percelen. Bemestingsplannen die je maakte voordat er rapporten waren, hebben alleen een PDF.

## Wat staat in het BedrijfsBodemWaterPlan? {#bbwp}

Het BedrijfsBodemWaterPlan laat zien hoe je bodem bijdraagt aan schoon en voldoende water, met de negen BBWP-indicatoren van de [bodemkwaliteit](/manual/bodemkwaliteit). Elke indicator heeft een score van 0 tot 100, zonder en met de maatregelen die je dat jaar neemt; onder 40 vraagt hij aandacht, vanaf 70 is hij op orde. Het rapport bevat:

- een samenvatting met de bedrijfsgegevens en het aantal percelen, de BBWP-score en de negen indicatoren van het bedrijf, alle maatregelen van het jaar met per maatregel het aantal percelen en de oppervlakte, en de percelen die aandacht vragen;
- een overzicht van alle percelen met hun scores;
- per perceel een pagina met de BBWP-score en de indicatoren, met en zonder maatregelen, de bodemgegevens (gemeten of geschat) en de maatregelen met hun begin- en einddatum;
- de percelen zonder score, met de reden.

Een perceel vraagt aandacht als een indicator zonder maatregelen onder 40 scoort. Het blijft dus in de lijst staan als je maatregelen de score verhogen; de lijst laat zien hoeveel maatregelen je er neemt.

De scores van het bedrijf zijn het gemiddelde van de percelen, gewogen naar oppervlakte. Waar een bodemanalyse ontbreekt, gebruikt de score geschatte bodemwaarden. De JSON bevat dezelfde scores, zonder de vorm van de percelen.

Zijn de bodemscores tijdelijk niet beschikbaar, dan zie je een melding en wordt er geen rapport gemaakt. Probeer het dan later opnieuw.

## Actueel houden {#actueel-houden}

Verander je daarna iets aan de gegevens, dan krijgt het rapport de status **Verouderd**. Klik op **Actualiseren** voor een nieuwe versie. Het oude rapport blijft staan tot je het verwijdert.

## Indienen bij een organisatie {#indienen}

Een organisatie krijgt een rapport alleen als ze erom vraagt, met een uitvraag. Dien je een rapport in, dan krijgt de organisatie alleen dat rapport, zoals het nu is. Ze krijgt geen toegang tot je bedrijf en ziet geen latere wijzigingen. Alleen de eigenaar van het bedrijf kan indienen.

Hoe je deelneemt en indient, staat bij [Uitvragen](#uitvragen). De kolom **Ingediend bij** laat zien bij welke organisaties je het rapport hebt ingediend; klik op de naam om naar de uitvraag te gaan. Bij [Toegang](/manual/samenwerken#toegang) staat hoeveel rapporten je met hoeveel organisaties deelt.

Een ingediend rapport kun je niet verwijderen: trek het eerst in bij de uitvraag. De organisatie kan het rapport dan niet meer openen. Ze houdt wel een regel met het bedrijf, het soort rapport, het teeltjaar en de datum, zonder inhoud.

## Rapporten van je organisatie {#organisatie}

Ben je lid van een organisatie, kies die dan in de zijbalk en ga naar **Rapporten**. Daar staan de rapporten die bedrijven bij de uitvragen van de organisatie hebben ingediend, met de datum waarop het is vastgelegd (**Vastgelegd op**). Filter op soort rapport, teeltjaar of groep; bekijk de PDF of download de PDF of JSON. Een ingetrokken of vervangen rapport blijft in de lijst staan, zonder inhoud.

De naam van het bedrijf is geen link: je organisatie heeft alleen het rapport, niet het bedrijf. Je kunt een bedrijf dat een rapport indient wel in een groep zetten bij **Groepen**; de groep geeft geen toegang tot het bedrijf. Trekt het bedrijf zijn laatste rapport in, dan gaat het uit de groepen van je organisatie.

## Uitvragen {#uitvragen}

Met een uitvraag vraagt een organisatie bedrijven om een rapport, bijvoorbeeld het bemestingsplan van 2026 voor een project in een waterwingebied. Hoort je bedrijf bij de doelgroep, dan staat de uitvraag onder **Uitvragen** op de pagina Rapporten van je bedrijf. Je kunt ook een uitnodigingslink van de organisatie krijgen. Een uitvraag die niet bij je bedrijf past, zie je niet. Staan er nieuwe uitvragen voor je klaar, dan staat bij **Rapporten** in de zijbalk hoeveel, en op het bedrijfsdashboard onder **Dit vraagt aandacht**.

Open de uitvraag om te zien wie het vraagt, waarvoor, welk rapport en welke gegevens daarin staan, over welke percelen, voor welke jaren, en tot wanneer de organisatie de rapporten mag openen. Heeft de organisatie een logo, dan staat dat voor de naam; een zwart vinkje achter de naam betekent dat de organisatie geverifieerd is.

1. Klik op **Deelnemen**. De organisatie krijgt vanaf dan de naam van je bedrijf en het e-mailadres van de eigenaren, voor berichten over de uitvraag. Verder krijgt ze alleen de rapporten die je indient.
2. Klik per jaar op **Genereren en indienen**. Heb je al een actueel rapport van dat jaar, dan heet de knop **Indienen**.
3. Verander je daarna iets aan je gegevens, klik dan op **Opnieuw genereren en indienen**: dat maakt een nieuwe versie en dient die in één stap in. Heb je zelf al een actuele nieuwe versie gemaakt, dan heet de knop **Opnieuw indienen**. Het nieuwe rapport vervangt het eerdere bij de organisatie.

Met **Intrekken** haal je een ingediend rapport terug. Met **Deelname beëindigen** stop je met de uitvraag; ingediende rapporten blijven gedeeld tot je ze intrekt of de toegang van de organisatie eindigt. Ze blijven daarom bij de uitvraag staan, met **Intrekken**. Alleen de eigenaar van het bedrijf kan deelnemen en indienen. Kun je niet deelnemen, dan staat bij de uitvraag waarom, bijvoorbeeld omdat je bedrijf niet meer bij de doelgroep hoort.

Vraagt de organisatie alleen de passende percelen, dan staat bij **Percelen** welke dat zijn, bijvoorbeeld de percelen die in het gebied liggen, en hoeveel van je percelen dat zijn. Het rapport dat je bij de uitvraag maakt, bevat dan alleen die percelen; de totalen van het bedrijf gaan wel over al je percelen. In een BedrijfsBodemWaterPlan staan dan alle maatregelen van het bedrijf met het aantal percelen en de oppervlakte, maar de begin- en einddatum alleen bij de passende percelen. Zo'n rapport maak je met **Genereren en indienen** bij de uitvraag; een rapport van je hele bedrijf kun je daar niet indienen. Bij Rapporten staat onder de naam van zo'n rapport voor welke uitvraag het is. **Actualiseren** brengt je dan naar de uitvraag, waar je een nieuwe versie maakt en indient.

Wil je niet meedoen, klik dan op **Niet deelnemen**. De organisatie ziet dat niet: je bedrijf blijft voor haar onzichtbaar. De uitvraag telt dan niet meer mee bij **Rapporten** in de zijbalk en staat onderaan de lijst, met "U neemt niet deel". Een uitvraag die alleen via de uitnodigingslink te vinden is, staat niet in de lijst; open dan de link opnieuw. Zolang de uitvraag open is, kun je later alsnog op **Deelnemen** klikken.

Een rapport dat na de deadline binnenkomt, neemt de organisatie nog aan; ze ziet dat het later kwam. Wat een uitvraag vraagt, verandert niet meer zodra bedrijven haar zien. Beëindigt de organisatie de uitvraag, dan staat er "Uitvraag beëindigd" en kun je niets meer indienen. Ingediende rapporten blijven gedeeld tot je ze intrekt of de toegang van de organisatie eindigt.

Als eigenaar krijg je een e-mail als de organisatie een uitvraag waaraan je deelneemt beëindigt of verwijdert, en als ze je deelname beëindigt.

## Uitvragen van je organisatie {#uitvragen-organisatie}

Kies je organisatie in de zijbalk en ga naar **Uitvragen**. Alleen beheerders van een geverifieerde organisatie plaatsen een uitvraag. Is je organisatie nog niet geverifieerd, klik dan op **Verificatie aanvragen**; dat opent een bericht aan Ondersteuning.

1. Klik op **Nieuwe uitvraag**.
2. Vul de titel en het doel in, kies het soort rapport en de jaren. Per soort rapport en jaar heeft je organisatie één uitvraag die open is of op goedkeuring wacht.
3. Kies eventueel een deadline en het einde van de toegang. Na dat einde kan je organisatie de rapporten niet meer openen.
4. Is de uitvraag niet voor alle bedrijven, klik dan op **Doelgroep beperken** en kies een gebied (met **Bestand kiezen** een GeoJSON-bestand in WGS84), gewassen, gewasgroepen, diersoorten of een lijst met KvK-nummers. Kies je een gebied, gewassen of gewasgroepen, dan kies je onderaan bij **Welke percelen?** of het rapport over **Alle percelen van het bedrijf** gaat of over **Alleen passende percelen**: de percelen die zelf aan het gebied, de gewassen en de gewasgroepen voldoen die je kiest. Totalen van het bedrijf gaan altijd over alle percelen.
5. Wil je dat de uitvraag niet bij de rapporten van bedrijven staat, vink dan **Alleen via de uitnodigingslink** aan. Bedrijven komen er dan alleen via de link die je ze stuurt.
6. Klik op **Uitvraag plaatsen**.

Op een breed scherm zie je naast het formulier hoe bedrijven de uitvraag zien.

Een nieuwe uitvraag staat eerst op **In afwachting van goedkeuring**: de beheerder van het platform bekijkt haar voordat bedrijven haar zien. Daarvoor opent de uitvraag een bericht bij Ondersteuning, en daar krijg je ook het antwoord. Lukt dat niet, dan zie je een melding dat het verzoek om goedkeuring niet is verstuurd. De uitvraag is dan wel opgeslagen: neem contact op via Ondersteuning en noem de uitvraag, in plaats van een nieuwe te plaatsen. Na goedkeuring staat de uitvraag op **Open**. Wordt ze **Afgewezen**, dan zie je bij de uitvraag waarom. Pas haar dan aan met **Wijzigen** en sla op: ze wacht dan opnieuw op goedkeuring. Wijzig je een uitvraag die nog op goedkeuring wacht, dan krijgt de beheerder een nieuw bericht met de gewijzigde uitvraag.

De uitnodigingslink is voor alle bedrijven dezelfde. Stuurt een bedrijf hem door, dan kan een ander bedrijf dat bij de doelgroep hoort ook deelnemen. Wil je alleen bepaalde bedrijven, vul dan de KvK-nummers in. Een bedrijf hoort erbij als het KvK-nummer dat het zelf bij zijn gegevens invulde in de lijst staat; een bedrijf zonder KvK-nummer hoort er niet bij.

Op de pagina van de uitvraag kopieer je de **Uitnodigingslink** om naar bedrijven te sturen. Daar zie je ook welke bedrijven deelnemen en welke rapporten ze hebben ingediend; een rapport dat te laat kwam, staat erbij als **Na de deadline**. Met **Alle rapporten downloaden (JSON)** download je de ingediende rapporten in één bestand. Bij **Rapporten** filter je de ontvangen rapporten per **Uitvraag**. In de lijst bij **Uitvragen** zie je per uitvraag hoeveel **Bedrijven** deelnemen en hoeveel **Rapporten** zijn ingediend; een uitvraag die alleen via de link te vinden is, staat er met **Alleen via link**.

Met **Deelname beëindigen** stop je de deelname van een bedrijf, na een bevestiging. De eigenaar van het bedrijf krijgt een e-mail.

Met **Wijzigen** pas je een uitvraag aan. Zolang ze op goedkeuring wacht of is afgewezen, kun je alles wijzigen. Na goedkeuring wijzig je alleen de titel en of ze alleen via de uitnodigingslink te vinden is; zo verandert niet wat bedrijven al zagen. Wil je iets anders vragen, beëindig de uitvraag dan en plaats een nieuwe.

Met **Beëindigen** sluit je een open uitvraag, na een bevestiging. Bedrijven kunnen dan niet meer deelnemen of indienen, en de eigenaren van de bedrijven die deelnemen krijgen een e-mail. Je organisatie opent de ingediende rapporten nog tot het einde van de toegang. Een beëindigde uitvraag kun je niet meer wijzigen of heropenen.

Met **Verwijderen** haal je een uitvraag weg, met de deelnames van de bedrijven. Je organisatie kan de ingediende rapporten daarna niet meer openen; bij **Rapporten** blijven ze staan als "Uitvraag verwijderd", zonder inhoud. De bedrijven houden hun rapporten en hun eigenaren krijgen een e-mail. Dit kun je niet ongedaan maken.

Het bemestingsplan is gebaseerd op de gegevens die je zelf hebt ingevoerd en de regels op het moment van maken. De eindverantwoordelijkheid ligt bij de teler. De scores in het BedrijfsBodemWaterPlan zijn een indicatie; een recente bodemanalyse en een [BodemConditieScore](/manual/bodemconditiescore) maken ze betrouwbaarder.

> De gebruiksnormen in {{appName}} zijn indicatief en alleen bedoeld ter informatie. Raadpleeg voor de definitieve normen en je verantwoording altijd de officiële publicaties van RVO en je adviseur.

---
title: Je account
description: Pas je naam, profielfoto en cookie-instellingen aan, en vind waar je API-sleutels beheert voor koppelingen met eigen software.
section: Samenwerken en account
order: 2
inApp:
  - Account
routes:
  - user.tsx
  - user._index.tsx
  - user.settings.tsx
  - user.settings._index.tsx
  - user.settings.profile*
watch:
  - fdm-app/app/components/blocks/profile/**
keywords:
  - profiel
  - cookies
  - API-sleutel
  - koppeling
related:
  - api
  - samenwerken
  - hulp
---

Klik op je naam onderaan de zijbalk en kies **Account**.

- **Profiel**: pas je naam en profielfoto aan met **Bijwerken**. Je e-mailadres kun je hier niet wijzigen; neem daarvoor contact op via Ondersteuning.
- **Cookies**: pas je cookie-instellingen aan.
- **API-sleutels**: voor wie {{appName}} wil koppelen aan een eigen systeem of dashboard (zie [Koppelen met de API](/manual/api)).
- **AI-assistenten**: het adres en de instellingen om een AI-assistent zoals Claude te koppelen (zie [AI-assistenten koppelen](/manual/ai-assistenten)).
- **Boeren uitnodigen**: was je in NMI Portal adviseur van boeren, dan nodig je ze hier uit om hun bedrijf over te zetten (zie [Als adviseur je boeren uitnodigen](/manual/bedrijf-aanmaken#nmi-portal-adviseurs)). Je ziet deze pagina alleen als importeren uit NMI Portal beschikbaar is.

![Het profiel in het account van de gebruiker](screenshot:account-profiel)

Wil je {{appName}} koppelen aan je eigen software? Dat doe je met een API-sleutel. Hoe je een sleutel maakt en waar de documentatie staat, lees je in [Koppelen met de API](/manual/api).

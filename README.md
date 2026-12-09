# Datacenter Badge Management

Fullstackapplicatie voor het beheer van toegangsbadges in een datacenter.

- **API:** Express 5 / Node.js, in `api/`
- **Frontend:** Angular 22, in `app/`
- **Database:** MySQL

De API is de enige autoriteit voor login, rollen, company-scoping en toegangsrechten. De frontend gebruikt de API via `/api`; Angular's development proxy stuurt die aanvragen door naar poort 3000.

## Benodigdheden

- Node.js 22 of hoger en npm
- MySQL 8 of hoger, gestart en bereikbaar met een account dat de applicatiedatabase mag gebruiken

## Installeren en starten

### 1. MySQL en API

Maak een database aan als die nog niet bestaat. Pas de MySQL-gebruiker aan je lokale installatie aan:

```sh
mysql -u root -p -e "CREATE DATABASE badge_management CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
```

Configureer de API zonder secrets in de repository te zetten:

```sh
cd api
cp .env.example .env
```

Pas `api/.env` aan met je MySQL-host, gebruiker en wachtwoord. Stel ook een aparte `SCANNER_API_KEY` in. De sessieduur is standaard acht uur (`SESSION_TTL_SECONDS=28800`). `api/.env` wordt door Git genegeerd.

Zet `NODE_ENV=production` achter HTTPS voor productie. Dan gebruikt de API een `Secure` cookie met de `__Host-`-prefix. Laat de frontend en API in productie onder dezelfde site en via HTTPS draaien; configureer `APP_ORIGIN` met de exacte frontend-origin.

Installeer dependencies, maak het schema en de demoaccounts aan en start de API:

```sh
npm install
npm run db:setup
npm run db:seed
npm start
```

De API luistert op <http://localhost:3000>. De schema- en seedcommando's zijn veilig opnieuw uit te voeren. `db:setup` controleert ook dat elk clientaccount een company heeft; als oudere data dat schendt, stopt de migratie met een melding zodat je de accounts eerst kunt koppelen. De seed bevat Acme Data Services, twee datacenters, drie zalen en drie serverruimtes.

Voor uitgebreider handmatig testen kun je optioneel de volledige testdataset toevoegen. Voer dit vanuit de repository-root in een tweede terminal uit, of vóór `npm start`:

```sh
cd api
npm run db:seed:full
```

Dit commando is herhaalbaar en verwijdert geen bestaande gegevens. Het voegt onder andere een tweede company, extra client- en beheerdersaccounts, ruimtes, badgeowners met verschillende statussen en badges met geldige, verlopen en toekomstige toegang toe. Een fixture laat ook een actieve badgeowner met een verlopen badge zien, los van een verlopen tijdelijke badgeowner. De accounts zijn uitsluitend voor lokale ontwikkeling:

| Rol/scenario | E-mailadres | Wachtwoord |
|---|---|---|
| NOC admin | `noc@example.com` | `NocAdmin123!` |
| Security | `security@example.com` | `Security123!` |
| Client van Globex Networks | `client.globex@example.com` | `GlobexClient123!` |
| Actieve badgeowner (ook voor andere badgeowneraccounts) | `owner.alex@example.com` | `BadgeOwner123!` |

De overige badgeowneraccounts gebruiken hetzelfde wachtwoord: `owner.temporary@example.com`, `owner.expired@example.com`, `owner.badgeexpired@example.com`, `owner.suspended@example.com`, `owner.noaccess@example.com`, `owner.future@example.com`, `owner.revoked@example.com`, `owner.disabled@example.com` en `owner.globex@example.com`. Ze bevatten onder meer tijdelijke, verlopen, geschorste, ingetrokken, nog niet geldige, niet-toegewezen en uitgeschakelde varianten. `client.disabled@example.com` is opzettelijk uitgeschakeld en kan niet inloggen. De minimale seed blijft de standaard; `db:seed:full` voegt alleen de uitgebreide fixtures toe en herstelt die fixtures bij opnieuw uitvoeren naar hun teststatus.

### 2. Angular-app

Open een tweede terminal vanuit de repository-root:

```sh
cd app
npm install
npm start
```

Open <http://localhost:4200>. De development proxy in `app/proxy.conf.json` stuurt `/api` door naar de Express API op poort 3000. Start de API dus eerst.

### 3. Demoaccounts

| Rol | E-mailadres | Wachtwoord |
|---|---|---|
| Superadmin | `admin@example.com` | `Superadmin123!` |
| Client | `client@example.com` | `Client123!` |

Dit zijn uitsluitend ontwikkelaccounts. De seed slaat wachtwoorden als bcrypt-hashes op. Wijzig/verwijder de demoaccounts en gebruik eigen secrets voordat je de applicatie buiten een lokale oefenomgeving gebruikt.

### 4. Tests en productiebuild

API-tests gebruiken de geconfigureerde MySQL-database en de demoaccounts. Voer eerst `npm run db:setup` en `npm run db:seed` uit; gebruik `npm run db:seed:full` voor de uitgebreide fixtures:

```sh
cd api
npm test
```

Angular-tests en productiebuild:

```sh
cd app
npm test
npm run build
```

## Rollen en bedrijfsregels

| Rol | Mogelijkheden |
|---|---|
| Superadmin | Volledige toegang; beheert companies, accounts, locaties, badgeowners en ruimte-toegang |
| NOC admin | Beheert clients, badgeowners, badge-status en ruimte-toegang |
| Security | Raadpleegt clients, badgeowners, badge-status en locaties |
| Client | Raadpleegt eigen badgeowners/ruimtes en maakt badgeowners van de eigen company aan |
| Badgeowner | Raadpleegt en wijzigt alleen de eigen persoonlijke gegevens |

Rollen worden server-side aan permissions gekoppeld. De API controleert ook dat clients geen gegevens van een andere company kunnen lezen of wijzigen. Een company kan meerdere clientaccounts hebben. Ruimtes zijn gekoppeld aan een company en volgen de structuur `datacenter → zaal → serverruimte`. Per badgeowner worden de toegestane ruimtes afzonderlijk bijgehouden. Tijdelijke badges vereisen een vervaldatum; geschorste, ingetrokken of verlopen badges worden geweigerd.

### Browser-authenticatie

De eerdere MVP gebruikte een JWT in `sessionStorage` omdat dit de eenvoudigste implementatie was; dat was niet de veiligste browserkeuze. JavaScript op dezelfde pagina kan een daar opgeslagen token lezen. De browser gebruikt nu een willekeurige, opaque sessiecookie met `HttpOnly`, `SameSite=Strict` en `Path=/`. In productie zijn cookie en naam `__Host-badge_session` ook `Secure`; alleen de hash van het sessietoken wordt in MySQL bewaard. De API controleert accountstatus en rol bij elke aanvraag en kan de sessie bij logout direct intrekken. Er is geen aparte BFF-proxylaag nodig: de Express API zelf beheert de sessie en de applicatiedata.

Omdat browsers cookies automatisch meesturen, vereisen schrijfacties ook een CSRF-token in `X-CSRF-Token`; de API verwerpt bovendien onbetrouwbare `Origin`- en cross-site Fetch Metadata-aanvragen. De Angular-app bewaart het CSRF-token alleen in geheugen. Dit beperkt CSRF en het uitlekken van een herbruikbare sessiecookie, maar vervangt geen XSS-preventie: kwaadaardige JavaScript in de vertrouwde applicatie-origin kan nog steeds acties uitvoeren.

## REST-endpoints

Alle endpoints gebruiken de prefix `/api`. Behalve `GET /health`, `POST /auth/login` en de scannerlookup vereisen endpoints een geldige sessiecookie. De login stelt de `HttpOnly` cookie in en retourneert de gebruiker en een CSRF-token; `GET /auth/me` retourneert die gegevens opnieuw voor sessieherstel. Elke schrijfactie met een sessie vereist de header `X-CSRF-Token`. De scannerlookup gebruikt uitsluitend `X-Scanner-Key`. Fouten hebben de vorm `{"error":{"code":"...","message":"..."}}`; validatiefouten kunnen ook veilige `details` bevatten.

| Methode | URL | Body / parameters | Succes | Mogelijke foutstatussen |
|---|---|---|---:|---|
| GET | `/health` | Geen | 200 | — |
| POST | `/auth/login` | `{"email":"...","password":"..."}`; stelt sessiecookie in en retourneert gebruiker plus CSRF-token | 200 | 400, 401, 403 |
| GET | `/auth/me` | Geen; sessieherstel, retourneert gebruiker plus CSRF-token | 200 | 401 |
| POST | `/auth/logout` | Geen; vereist sessiecookie en `X-CSRF-Token`, wist cookie en trekt sessie in | 204 | 401, 403 |
| GET | `/companies` | Geen | 200 | 401, 403 |
| POST | `/companies` | `{"name":"..."}` | 201 | 400, 401, 403, 409 |
| GET | `/clients` | Geen | 200 | 401, 403 |
| POST | `/clients` | `{"companyId":1,"email":"...","password":"..."}` | 201 | 400, 401, 403, 404, 409 |
| PATCH | `/clients/:id/status` | `{"status":"active"}` of `{"status":"disabled"}` | 200 | 400, 401, 403, 404 |
| GET | `/users` | Geen | 200 | 401, 403 |
| POST | `/users` | `{"email":"...","password":"...","role":"noc_admin"}` (of `security`) | 201 | 400, 401, 403, 409 |
| PATCH | `/users/:id/status` | `{"status":"active"}` of `{"status":"disabled"}` | 200 | 400, 401, 403, 404 |
| GET | `/locations/data-centers` | Geen | 200 | 401, 403 |
| POST | `/locations/data-centers` | `{"name":"...","address":"..."}` | 201 | 400, 401, 403, 409 |
| GET | `/locations/halls` | Optioneel: `?dataCenterId=1` | 200 | 400, 401, 403 |
| POST | `/locations/halls` | `{"dataCenterId":1,"name":"..."}` | 201 | 400, 401, 403, 404, 409 |
| GET | `/locations/rooms` | Optioneel: `?companyId=1` (client blijft company-scoped) | 200 | 401, 403 |
| POST | `/locations/rooms` | `{"hallId":1,"companyId":1,"name":"..."}` | 201 | 400, 401, 403, 404, 409 |
| GET | `/badgeowners` | Optioneel: `?companyId=1` (client blijft company-scoped) | 200 | 401, 403 |
| POST | `/badgeowners` | E-mail, wachtwoord, `firstName`, `lastName`, `badgeNumber`, `serialNumber`, `ownerType`; optioneel `phone`, `companyId`, `roomIds`; tijdelijke badge: `expiresAt` als ISO-datetime | 201 | 400, 401, 403, 404, 409 |
| GET | `/badgeowners/:id` | Geen | 200 | 401, 403, 404 |
| PATCH | `/badgeowners/:id/status` | `{"status":"active"}`, `suspended` of `revoked` | 200 | 400, 401, 403, 404 |
| PUT | `/badgeowners/:id/room-access` | `{"roomIds":[1,2]}` (lege lijst trekt alle toegang in) | 200 | 400, 401, 403, 404 |
| GET | `/profile` | Geen | 200 | 401, 403, 404 |
| PATCH | `/profile` | `{"firstName":"...","lastName":"...","phone":"..."}` | 200 | 400, 401, 403, 404 |
| GET | `/scanner/access/:serialNumber` | Query `?roomId=1`; header `X-Scanner-Key`; geen body | 200 (toestaan of weigeren) | 400, 401, 503 |

`GET /scanner/access/:serialNumber` is een beperkte read-only lookup in deze applicatie, geen koppeling met externe scannersystemen. Een geldig antwoord bevat alleen `allowed` en een reden, zonder persoonsgegevens.

## AI-logboek

### Gebruikte AI-tools

- GitHub Copilot SDK in VS Code
- Angular CLI MCP voor workspace-detectie, Angular-richtlijnen en build-/testtargets
- Geïntegreerde browsercontrole voor login, rolafhankelijke navigatie, badgeownerbeheer en locatiebeheer

### Drie belangrijkste prompts (AI)

1. De opdracht om de Express REST API en Angular 22-app te bouwen, met de opgegeven rollen, bedrijfsregels en plaatsing in `/api` en `/app`.
2. De vraag om eventueel een Create/Manage/View-permissionmodel voor rollen te gebruiken.
3. De instructie om werk in featurebranches met kleine commits uit te voeren, naar `main` te mergen en extra nadruk te leggen op debuggen en testen.

### Drie belangrijkste prompts (persoonlijk)

<details>
<summary>1. Projectaanpak en werkwijze</summary>

> /plan Examen fullstack badgemanagement.md
>
> This is my assignment, I expect you to use github branches for features, merge them into main when finished, I expect you to commit small amounts of code, so don't just write a bunch of code and then commit entire 1000 line files, if it helps, make a bunch of much smaller steps that would produce much smaller commits, like step 1: create file and structure, step 2: implement x, step 3: implement y, and commit between each step, I expect to see proper commits
>
> focus heavily on debug and testing, if something breaks, I want you to think of multiple reasons why it could break, how to fix each break, and try each fix one at a time, making sure to test each fix properly
>
> I have the angular mcp, so make use of that
>
> for the role system I was thinking of using a permission system, like Create, Manage, View, you can use that however you want, or not use it at all
>
> the angular should be in /app and the express should be in /api, and again, small steps and commits, inside feature branches, which are merged into main after

</details>

<details>
<summary>2. Authenticatie Beveiliging</summary>

> according to my research and looking at OWASP, the most secure way to handle login is using BFF + HttpOnly session cookie
> explain why you chose to not use that and increase security if need be

</details>

<details>
<summary>3. RxJS en Observables (HttpClient)</summary>

> my teacher is religiously against using rxjs and observables still, so only use those if there is no other way to get things done, if that's the case explain to me

</details>

### Aanpassingen en verbeteringen aan gegenereerde code

1. In badgeowners.js, z.string().email() is deprecated, ik heb het verandert naar z.email().

## Extra

Volgens mijn research is HttpClient nogsteeds gebruikt in moderne angular 22 code, ookal gebruikt het observables, en het is mogelijk om het om te vormen in een promise via `firstValueFrom`.
- https://share.google/aimode/DUUDxs7Dnz1yVHpaN
### Vraag 1: waar komt REST vandaan? (research en mening)

Wie bedacht de term REST, in welk document en in welk jaar? Kies drie van de architecturale beperkingen (constraints) van REST en leg bij elke beperking uit waar je ze terugziet in jouw reparatiecafé-API.

> De term REST werd bedacht door Roy Fielding, in zijn doctoriaal proefschrift aan de Universiteit van Californië, Irvine, getiteld "Architectural Styles and the Design of Network-based Software Architectures"., in het jaar 2000.

> Bron: https://nl.wikipedia.org/wiki/Representational_state_transfer

<details>
<summary>Drie beperkingen</summary>

1. Geen standaard real-time: De app gebruikt HTTP requests, geen WebSocket of SSE verbinding. Dus wijzigingen worden niet vanzichzelf live gestuurd.

> WebSocket API https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API

2. Geen gedeeld API contract: De API en frontend hebben allebij losse gedachten van wat de API is, dus dat kan gemakkelijk uit de hand lopen zonder extra OpenAPI documentatie.

> OpenAPI https://spec.openapis.org/oas/latest.html

3. Under fetching: De app moet meerdere requests sturen op bepaalde paginas om al de informatie dat nodig is binnen te krijgen. Zoals /badgeowners, /locations/rooms en /companies. Via GraphQL kies je zelf altijd exact welke data je nodig hebt bij een request.

> GraphQL https://graphql.org/learn/introduction/

</details>

**Eigen mening:** zou je voor dit project ook GraphQL overwegen? Waarom wel of niet?

> Nee, ik zou voor dit project geen GraphQL overwegen, omdat GraphQL veel complexer is. De data dat ik in dit project nodig hebt zou geen voordeel hebben aan GraphQL, het is veel te voorspelbaar en envoudig. Het is veel handiger voor als je meerdere clients hebt zoals een mobile app, dat specifieke en verschillende delen van de data nodig heeft.

### Vraag 2: methodes en statuscodes (feiten)

Welke HTTP-methodes zijn safe en welke zijn idempotent? Leg idempotent uit met een voorbeeld uit je eigen API: wat gebeurt er als dezelfde DELETE twee keer na elkaar binnenkomt?

<details>
<summary>Safe en idempotent</summary>

> GET, HEAD, OPTIONS, TRACE, QUERY
</details>

<details>
<summary>Niet safe, wel idempotent</summary>

> PUT, DELETE
</details>

<details>
<summary>Niet safe en niet idempotent</summary>

> POST, PATCH, CONNECT
</details>

> Safe methods https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.1

> Idempotent methods https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2

<br>

> Idempotent: Als er een DELETE twee keer na elkaar binnenkomt dan wordt de resource verwijdert en verandert er niets op de 2de DELETE. Ik heb in mijn API geen DELETE routes, maar bij PUT bijvoorbeeld in mijn /:id/room-access route, wordt de resource beide keren naar hetzelfde verandert. Het eindresultaat blijft hetzelfde.

Leg daarna het verschil uit tussen 401 en 403, en tussen 200, 201 en 204. Geef bij elke code een situatie uit het badgeapp applicatie.

<details>
<summary>401 en 403</summary>

> 401 Unauthorized: Het wordt gebruikt wanneer de gebruiker niet geldig is aangemeld of geen geldige sessie heeft. Dus als je bijvoorbeeld GET /api/me probeert te gebruiken wanneer je nog niet ingelogd bent, dan krijg je een 401 terug.

> https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.2

> 403 Forbidden: Het wordt gebruikt wanneer de gebruiker aangemeld is maar niet voldoende rechten heeft voor de gevraagde actie. Dus als je bijvoorbeeld POST /api/clients/ probeert te gebruiken wanneer je de permissie clients:manage niet hebt, dan krijg een 403 terug.

> https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.4

> Verschil: 401 betekent dat je niet ingelogd bent, 403 betekent dat je geen toegang hebt met je hudige permissies.
</details>

<details>
<summary>200, 201 en 204</summary>

> 200 OK: Het wordt gebruikt waneer een aanvraag successvol is uitgevoerd of het resultaat wordt meegegeven. Dus als je bijvoorbeeld GET /api/me doet wanneer je ingelogd bent dan krijg je 200 terug met de data.

> https://www.rfc-editor.org/rfc/rfc9110.html#section-15.3.1

> 201 Created: Het wordt gebruikt wanneer een nieuwe resource successvol werdt aangemaakt. Dus als je bijvoorbeeld POST /api/badgeowners/ doet wanneer je permissie hebt, dan krijg je een 201 en de resource data terug.

> https://www.rfc-editor.org/rfc/rfc9110.html#section-15.3.2

> 204 No Content: Het wordt gebruikt wanneer een aanvraag successvol werdt uitgevoerd, maar er geen inhoud in het antwoord zit. Dus als je bijvoorbeeld POST /api/auth/logout doet, dan wordt de sessie verwijderd maar er zijn geen gegevens nodig in het antwoord, je krijgt 204 terug.

> https://www.rfc-editor.org/rfc/rfc9110.html#section-15.3.5

> Verschil: 200 betekent dat alles goed ging en je data terugkrijgt, 201 betekent dat je een resource hebt aangemaakt, 204 betekent dat alles goed ging maar je geen data terugkrijgt.
</details>

### Vraag 3: CORS (research en toepassing)

Je Angular-app op `localhost:4200` krijgt een CORS-fout bij een request naar `localhost:3000`, terwijl hetzelfde request in Insomnia perfect werkt. Leg uit waarom.

> Een Insomnia request en een browser request zijn heel verschillend. Wanneer je een request stuurt naar een andere origin (4200 en 3000 poorten zijn twee verschillende origins) via de browser pagina, wordt er gecontroleert of de API CORS toestaat. Insomnia maakt geen gewone pagina aanvraag, waardoor er geen CORS controle wordt uitgevoerd. Om dit op te lossen kan je via Angular een proxy instelling aanmaken.

> https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS

Wat is een preflight-request, en waarom stuurt de browser er een vooraf bij je PATCH met een Authorization-header? Noem twee manieren om dit op te lossen tijdens de ontwikkeling en zeg welke je kiest als frontend en API later op hetzelfde domein draaien...

> Een preflight request is een OPTIONS request dat gebeurt voordat de PATCH request wordt verstuurd. Dit gebeurt omdat de browser eerst toestemming moet vragen aan de server bij een cross-origin request. Het vraagt eigenlijk gewoon aan de server of je toestemming hebt voor die PATCH en die Authorization header.

<details>
<summary>Oplossingen</summary>

1. CORS configureren in de API: via de Express API kan je de juiste origin, methodes en headers toelaten.
2. Angular proxy gebruiken: je kan via angular een proxy aanmaken dat ervoor zorgt dat /api naar poort 3000 geroute wordt, de browser ziet dan maar 1 origin, en niet 2 verschillende.

> Als je frontend en API op hetzelfde domein draaien dan kan je gewoon relatieve API urls gebruiken zoals /api. Daarvoor moeten ze op dezelfde webserver of reverse proxy draaien.
</details>

> https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS#preflighted_requests

> https://fetch.spec.whatwg.org/#cors-preflight-fetch

### Vraag 4: waar bewaar je het token? (research)

Veel tutorials en AI-assistenten bewaren een JWT gewoon in `localStorage`. Zoek op wat OWASP daarover zegt. Welk soort aanval maakt dit riskant, en hoe zou een aanvaller het token kunnen stelen?

> OWASP raadt aan om sessie identificaties en tokens niet in localStorage te bewaren, omdat die voor JavaScript leesbaar is en blijft bestaan nadat je de browser sluit. Dit maakt een XSS aanval heel riskant, de aanvaller zou JavaScript kunnen injecteren via onverwerkte user input. Dan moeten ze gewoon het uit de localStorage lezen en een fetch doen met de token in de body naar de command en attack center (de url waar ze hun data binnen krijgen). De token kan ook via browser extensies worden gestolen.

> https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html#local-storage

> https://community.owasp.org/attacks/xss/

Wat is het alternatief met een httpOnly-cookie, en welk nieuw risico moet je dan afdekken?

> Met een httpOnly-cookie kan JavaScript niet je cookie uitlezen, het nieuwe risico is CSRF, Cross Site Request Forgery. CSRF is wanneer een kwaadaardige website je een request laat doen en de browser je cookie automatisch meestuurd `<img src="https://badgeapp.example/api/badgeowners/42/status">`.

> https://owasp.org/www-community/attacks/csrf

> https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
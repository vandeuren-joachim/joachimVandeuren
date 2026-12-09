### Vraag 1: waar komt REST vandaan? (research en mening)

Wie bedacht de term REST, in welk document en in welk jaar? Kies drie van de architecturale beperkingen (constraints) van REST en leg bij elke beperking uit waar je ze terugziet in jouw reparatiecafé-API.

> De term REST werd bedacht door Roy Fielding, in zijn doctoriaal proefschrift aan de Universiteit van Californië, Irvine, getiteld "Architectural Styles and the Design of Network-based Software Architectures"., in het jaar 2000.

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

<br>

Leg daarna het verschil uit tussen 401 en 403, en tussen 200, 201 en 204. Geef bij elke code een situatie uit het badgeapp applicatie.

### Vraag 3: CORS (research en toepassing)

Je Angular-app op `localhost:4200` krijgt een CORS-fout bij een request naar `localhost:3000`, terwijl hetzelfde request in Insomnia perfect werkt. Leg uit waarom.

Wat is een preflight-request, en waarom stuurt de browser er een vooraf bij je PATCH met een Authorization-header? Noem twee manieren om dit op te lossen tijdens de ontwikkeling en zeg welke je kiest als frontend en API later op hetzelfde domein draaien...

### Vraag 4: waar bewaar je het token? (research)

Veel tutorials en AI-assistenten bewaren een JWT gewoon in `localStorage`. Zoek op wat OWASP daarover zegt. Welk soort aanval maakt dit riskant, en hoe zou een aanvaller het token kunnen stelen?

Wat is het alternatief met een httpOnly-cookie, en welk nieuw risico moet je dan afdekken?
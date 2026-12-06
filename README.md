# Tellusborg mobil

Ett userscript som gör bokningssidan för Brf Tellusborg ([boka.tellusborg.com](https://boka.tellusborg.com)) lätt att använda på mobilen. Originalsidan är byggd för datorskärm. Skriptet lägger en egen mobilvy ovanpå den, med stora knappar, en lista per dag och bokningsrutor som fyller hela skärmen.

> **Oofficiellt.** Skriptet är ett privat hobbyprojekt och har ingen koppling till föreningen eller till leverantören av bokningssystemet. Det använder samma anrop som sidan själv gör och kan sluta fungera om systemet ändras. Originalsidan finns alltid kvar via menyn.

![Version](https://img.shields.io/badge/version-2.1-blue) ![Licens: MIT](https://img.shields.io/badge/licens-MIT-green)

📄 **[Manual (PDF)](Tellusborg-mobil-manual.pdf)** · ⬇️ **[Ladda ner skriptet](https://raw.githubusercontent.com/Leandertz/easy-ui-boka-tvattstuga/main/tellusborg-mobil.user.js)**

---

## Innehåll

- [Funktioner](#funktioner)
- [Installation](#installation)
- [Manual](#manual)
- [Arkitektur](#arkitektur)
- [Anpassa](#anpassa)
- [Felsökning](#felsökning)
- [Integritet och säkerhet](#integritet-och-säkerhet)
- [Versionshistorik](#versionshistorik)
- [Licens](#licens)

---

## Funktioner

- **Knapprad för resurserna:** Tvätt 1&2, Spontan, Grov och Mangel. Gym, Relax och Dusch ligger under menyn **Fritid ▾**.
- **Tvätt 1&2 i samma vy.** Båda tvättstugorna visas i en gemensam lista, och när du bokar väljer du vilken stuga.
- **En lista per dag** som börjar på idag och visar två veckor framåt, med knappen *Visa en vecka till* längre fram.
- **Färgade kort:** grönt betyder ledigt, gult din bokning och grått upptaget. Pass som redan har varit visas inte.
- **Toggeln "Visa bara lediga pass"** döljer upptagna pass. Den kommer ihåg ditt val.
- **Dina bokningar** i alla resurser visas överst. Ett tryck hoppar till passet i listan.
- **Bokningsrutor som fyller hela skärmen**, med stora knappar för *Boka*, *Avboka* och *Avbryt* samt ett ✕.
- **Tydliga meddelanden** när något inte går, till exempel att passet inte längre är ledigt eller att du inte har fler bokningar kvar.
- **Listan uppdateras** när du kommer tillbaka till fliken.
- **Originalsidan** nås via menyn ⋯, och du kommer tillbaka med knappen *📱 Mobilvy*.

---

## Installation

### iPhone och iPad (Safari)

1. Installera appen **[Userscripts](https://apps.apple.com/app/userscripts/id1463298887)** från App Store. Den är gratis och har öppen källkod.
2. Öppna appen en gång och välj en mapp där skripten ska sparas, till exempel *iCloud Drive › Userscripts*.
3. Gå till **Inställningar › Appar › Safari › Tillägg › Userscripts** och slå på tillägget. På äldre iOS heter vägen **Inställningar › Safari › Tillägg**.
4. Ladda ner [`tellusborg-mobil.user.js`](https://raw.githubusercontent.com/Leandertz/easy-ui-boka-tvattstuga/main/tellusborg-mobil.user.js). Välj **Dela › Spara i Filer** och spara filen i mappen från steg 2.
5. **Aktivera skriptet med pusselikonen.** Öppna [boka.tellusborg.com](https://boka.tellusborg.com) i Safari, tryck på pusselikonen 🧩 i adressfältet och välj **Userscripts**. Tillåt tillägget och välj att det **alltid** ska få köras på webbplatsen. Kontrollera att **Tellusborg mobil** är påslaget i listan som visas.
6. Ladda om sidan och logga in. Mobilvyn startar av sig själv.

Lägg gärna sidan på hemskärmen med **Dela › Lägg till på hemskärmen**, så öppnas den som en app.

### Mac (Safari)

Samma app finns för macOS. Installera Userscripts, slå på tillägget under **Safari › Inställningar › Tillägg** och lägg skriptfilen i skriptmappen.

### Chrome, Edge och Firefox (dator)

Installera ett tillägg för userscripts, till exempel [Tampermonkey](https://www.tampermonkey.net/) eller [Violentmonkey](https://violentmonkey.github.io/), och öppna skriptfilen för att installera den. Skriptet körs i sidans egen kontext (`@grant none`). *Det här sättet är inte testat. Rapportera gärna hur det går.*

### Uppdatera

Ersätt den gamla filen med den nya och ladda om sidan.

---

## Manual

### Logga in

Logga in på originalsidan som vanligt. När inloggningen är klar byts sidan automatiskt ut mot mobilvyn. Skriptet ser aldrig ditt lösenord.

### Översikt

```
┌──────────────────────────────────────────┐
│ Boka                                 ⋯   │  ← meny
│ [Tvätt 1&2][Spontan][Grov][Mangel]|[Fritid ▾]
│ Visa bara lediga pass               ( ○) │
├──────────────────────────────────────────┤
│ DINA BOKNINGAR                           │
│ [Mån 7/12 07:00–09:00 · Tvättstuga 01]   │
│                                          │
│ IDAG                                     │
│ ┌──────────────────────────────────────┐ │
│ │ 17:00–19:00                        + │ │  ← grönt = ledigt
│ │ Ledigt i 01 och 02                   │ │
│ └──────────────────────────────────────┘ │
│ ┌──────────────────────────────────────┐ │
│ │ 19:00–21:30   Upptaget             ⊘ │ │  ← grått = upptaget
│ └──────────────────────────────────────┘ │
│ IMORGON                                  │
│ …                                        │
└──────────────────────────────────────────┘
```

### Välja resurs

- Tryck på en knapp i raden: **Tvätt 1&2**, **Spontan**, **Grov** eller **Mangel**.
- För Gym, Relax eller Dusch trycker du på **Fritid ▾** och väljer i menyn. Knappen visar sedan det du har valt, till exempel **Gym ▾**.
- Skriptet kommer ihåg vilken resurs du använde senast.

### Läsa listan

| Kort | Betyder | Går att trycka på |
|---|---|---|
| 🟩 Grönt, **+** | Ledigt | Ja, öppnar bokningsrutan |
| 🟨 Gult, **✓** | Din bokning (*pågår* om passet har börjat) | Ja, öppnar avbokningsrutan |
| ⬜ Grått, **⊘** | Upptaget eller spärrat | Nej |

I vyn **Tvätt 1&2** står det på kortet vilken stuga som är ledig, till exempel *Ledigt i 01 och 02* eller *Ledigt i 02*.

Listan visar idag och 13 dagar framåt. Tryck på **Visa en vecka till** längst ner för att se längre fram, så långt bokningsfönstret räcker.

### Boka ett pass

1. Tryck på ett **grönt** kort.
2. En ruta som fyller hela skärmen visar dag och tid, och hur många pass du har kvar att boka under perioden.
3. Tryck på **Boka**. I Tvätt 1&2 står det **Boka Tvättstuga 01** och/eller **Boka Tvättstuga 02**, och du trycker på den stuga du vill ha.
4. Meddelandet *✓ Bokat* visas, och kortet blir gult.

Du ångrar dig med **Avbryt** eller **✕**.

### Avboka

1. Tryck på ett **gult** kort, eller på bokningen under *Dina bokningar* för att hoppa dit.
2. Tryck på **Avboka**.
3. Meddelandet *✓ Avbokat* visas.

### Visa bara lediga pass

Slå på toggeln **Visa bara lediga pass** så döljs upptagna pass. Dina egna bokningar syns ändå. En dag där allt är upptaget visas som *Inga lediga pass*.

### Menyn ⋯

| Val | Gör |
|---|---|
| **Uppdatera** | Hämtar om schema och bokningar |
| **Visa originalsidan** | Visar sidan som den ser ut utan skriptet. Tryck på **📱 Mobilvy** nere till höger för att komma tillbaka |
| **Logga ut** | Loggar ut från bokningssystemet |

Inställningar som byte av lösenord eller e-post görs på originalsidan.

### Meddelanden

| Meddelande | Orsak |
|---|---|
| *Passet är inte längre ledigt.* | Någon annan hann boka före dig |
| *Du har inga fler bokningar kvar just nu.* | Du har nått gränsen för antal bokningar under perioden |
| *Passet ligger utanför bokningsperioden.* | Passet går inte att boka än |
| *Passet har redan passerat.* | Tiden har gått ut |
| *Bokningen kan inte avbokas.* | Systemet tillåter inte avbokning av passet |
| *Kunde inte hämta tiderna …* | Oftast har du blivit utloggad. Tryck på **Ladda om sidan** |

---

## Arkitektur

Bokningssidan är en webbapp som hämtar all data i bakgrunden från ett JSON-API under `fcgi_reservation/`. Skriptet körs i sidans egen kontext (`@inject-into page`). Därför kan det använda sidans befintliga `Ajax.post`, och inloggningen följer med automatiskt. Skriptet läser inte av eller klickar i originalsidans gränssnitt, utan döljer det och ritar en egen vy.

### Översikt

```mermaid
flowchart LR
    subgraph Mobil["📱 iPhone / Safari"]
        US["Userscripts-tillägget"]
        subgraph Sida["boka.tellusborg.com (inloggad flik)"]
            ORG["Originalsidan<br/>(dold, finns kvar)"]
            APP["Sidans app-kod<br/>bookingViewModel · Ajax · apiUrl"]
            TB["Tellusborg mobil<br/>(mobilvy)"]
        end
        LS[("localStorage<br/>vald resurs, toggel")]
    end
    SRV[("Bokningsserver<br/>fcgi_reservation/")]

    US -- "injicerar skriptet<br/>@inject-into page" --> TB
    TB -- "läser listan över resurser" --> APP
    TB -- "anropar via Ajax.post<br/>(sessionens cookie följer med)" --> APP
    APP -- "HTTPS POST, JSON" --> SRV
    TB -. "döljer med CSS" .-> ORG
    TB <--> LS
```

### Skriptets delar

```mermaid
flowchart TB
    START["Start<br/>väntar på bookingViewModel"] --> UI["Bygg gränssnitt<br/>knapprad · toggel · lista · popup-rutor"]
    UI --> LOAD["Ladda vald vy"]

    subgraph Data["Datalager"]
        SCHED["getSched()<br/>schema + veckor<br/>(cachas 5 min)"]
        RESV["getResv()<br/>alla bokningar för resursen"]
        OWN["getOwned()<br/>dina bokningar, alla resurser"]
    end

    LOAD --> SCHED & RESV
    LOAD --> OWN
    SCHED & RESV --> SLOTS["slotsFor()<br/>räknar fram läget för varje pass<br/>(samma regler som sidan)"]
    SLOTS --> MERGE["merged()<br/>slår ihop Tvätt 01 + 02"]
    MERGE --> LIST["renderList()<br/>dagar och kort"]
    OWN --> MINE["renderMine()<br/>Dina bokningar"]

    LIST -- "tryck på grönt kort" --> BOOK["book()"]
    LIST -- "tryck på gult kort" --> CANCEL["cancel()"]
    BOOK & CANCEL --> LOAD
```

### Boka ett pass, steg för steg

```mermaid
sequenceDiagram
    actor U as Du
    participant TB as Tellusborg mobil
    participant AJ as Sidans Ajax.post
    participant S as Server (fcgi_reservation/)

    U->>TB: Väljer "Tvätt 1&2"
    par för varje tvättstuga
        TB->>AJ: request_booking_view {reservation_object_id}
        AJ->>S: POST
        S-->>TB: schema, veckor, bokningsfönster
    and
        TB->>AJ: request_reservations {ObjectId}
        AJ->>S: POST
        S-->>TB: Bookings, GreyList
    end
    TB->>TB: Räknar fram lediga/upptagna/egna pass
    TB-->>U: Lista per dag

    U->>TB: Trycker på ledigt pass → "Boka Tvättstuga 02"
    TB->>AJ: request_booking {weekNumber, ObjectId, SchedulePeriodId, Date}
    AJ->>S: POST
    alt Result = 0
        S-->>TB: Godkänd + uppdaterade Bookings
        TB-->>U: ✓ Bokat
    else Result = 1–4
        S-->>TB: Nekad (orsakskod)
        TB-->>U: Meddelande med orsak
    end
    TB->>AJ: request_reservations + request_owned_reservations
    TB-->>U: Uppdaterad lista och Dina bokningar
```

### API-anrop som används

Alla anrop är `POST` till `fcgi_reservation/<namn>` med en JSON-kropp, och de skickas via sidans egen `Ajax.post`.

| Anrop | Kropp | Svar (urval) | Används till |
|---|---|---|---|
| `request_booking_view` | `{ reservation_object_id }` | `LaundryUnits[0]`: `WeekList`, `SchedulePeriodList`, `ConcurrentReservations`, `RemainingBookingsForPeriod` | Schema och bokningsfönster för en resurs |
| `request_reservations` | `{ ObjectId }` | `Bookings[]`, `GreyList[]` | Vilka pass som är bokade |
| `request_owned_reservations` | *(tom)* | `Bookings[]` | Dina bokningar i alla resurser |
| `request_booking` | `{ weekNumber, ObjectId, SchedulePeriodId, Date }` | `Result`, `Bookings`, `GreyList` | Boka |
| `remove_booking` | `{ ObjectId, BookingId, Date }` | `Result`, `Bookings`, `GreyList` | Avboka |

**Datamodell i korthet**

- `SchedulePeriodList[dag][i]` innehåller `{ Id, StartTime, StopTime }`. Tiderna anges i minuter efter midnatt, och `Id = dag × 15 + i`.
- `WeekList[]` innehåller fem veckor med `WeekNumber`, `WeekDays[].Date`, `BreakPointIdStart` och `BreakPointIdStop`. Pass med lägre Id än start har redan passerat, och pass med högre Id än stopp går inte att boka än. Värdet `-1` betyder att det saknas gräns.
- Ett pass räknas som **upptaget** när antalet andras bokningar är minst `ConcurrentReservations`. Det räknas som **spärrat** när datumet finns i `GreyList`.
- `Result`-koder: `0` betyder att bokningen gick igenom. `1` utanför perioden, `2` inga bokningar kvar, `3` passerat, `4` inte ledigt, `5` kan inte avbokas, `6` passet har redan använts.

---

## Anpassa

Överst i skriptet finns listan `VIEWS`. Där bestämmer du knapparnas ordning och namn, och om en resurs ska ligga i knappraden (`group: 'tvatt'`) eller i Fritid-menyn (`group: 'fritid'`):

```js
const VIEWS = [
  { id: 'tvatt',   label: 'Tvätt 1&2', res: ['Tvättstuga 01', 'Tvättstuga 02'], group: 'tvatt' },
  { id: 'spontan', label: 'Spontan',   res: ['Spontantvätt'], group: 'tvatt' },
  // …
  { id: 'gym',     label: 'Gym',       res: ['Gym'],          group: 'fritid' },
];
```

`res` måste stämma exakt med namnen i bokningssystemet. Fler än en resurs i `res` ger en gemensam vy, på samma sätt som Tvätt 1&2.

Andra inställningar:

| Konstant | Standard | Betyder |
|---|---|---|
| `DAYS_AHEAD` | `14` | Antal dagar som visas från början |
| `SCHEDULE_MAX_AGE` | 5 min | Hur länge schemat återanvänds innan det hämtas på nytt |
| `FRITID_LABEL` | `'Fritid'` | Namnet på menyn till höger |

---

## Felsökning

| Problem | Prova |
|---|---|
| Originalsidan visas i stället för mobilvyn | Tryck på pusselikonen 🧩 i adressfältet och kontrollera att Userscripts är tillåtet på sidan och att **Tellusborg mobil** är påslaget. Kontrollera också att filen ligger i rätt mapp, och ladda om sidan. |
| *Kunde inte hämta tiderna* | Du har troligen blivit utloggad efter en stunds inaktivitet. Tryck på **Ladda om sidan** och logga in igen. |
| Knappen *📱 Mobilvy* syns men inte listan | Tryck på den. Du har valt *Visa originalsidan* tidigare i samma flik. |
| Ett pass visas som ledigt men bokningen nekas | Någon hann före, eller så har du nått gränsen för antal bokningar. Listan uppdateras automatiskt efteråt. |
| Allt annat | Välj **⋯ › Visa originalsidan** och boka där. |

---

## Integritet och säkerhet

- Skriptet körs bara på `boka.tellusborg.com` och skickar ingen data någon annanstans.
- Det hanterar inte ditt lösenord. Du loggar in på originalsidan som vanligt.
- Det sparar bara två saker lokalt i webbläsaren: vilken resurs du valde senast och läget på toggeln.
- Alla anrop är samma som sidan själv gör, med din egen inloggning.

---

## Versionshistorik

| Version | Ändringar |
|---|---|
| **2.1** | Ny knapprad: Tvätt 1&2 · Spontan · Grov · Mangel samt menyn *Fritid ▾* med Gym, Relax och Dusch. Ett tryck utanför menyn stänger den. Raden får plats på 375 och 390 punkter breda skärmar. |
| **2.0** | Omskriven för att använda sidans JSON-API direkt. Bokning och avbokning går mot servern, *Dina bokningar* visar alla resurser och listan tar slut vid bokningsfönstrets slut. |
| **1.0** | Första versionen, som läste av och klickade i originalsidan. Ersatt eftersom sidan inte har riktiga länkar. |

---

## Licens

[MIT](LICENSE). Du får fritt använda, ändra och dela skriptet.

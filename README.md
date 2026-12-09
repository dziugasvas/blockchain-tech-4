# Blockchain 4 užduotis: išmanioji sutartis ir DApp

Blokų grandinių technologijų 4-oji užduotis. Solidity išmanioji sutartis, valdanti prekės pirkimą, pristatymą ir mokėjimą tarp trijų dalyvių, bei interneto sąsaja (DApp) su MetaMask.

## Versijos

- **v0.1** – modelio aprašymas, sekų diagrama, sutartis, diegimas vietiniame tinkle ir testai.
- **v0.2** – DApp (interneto sąsaja) su MetaMask, paleidimo instrukcijos, ekrano nuotraukos.

## Problema

Pirkėjas ir pardavėjas vienas kitu nepasitiki: jei pirkėjas sumoka iš anksto, pardavėjas gali neišsiųsti prekės; jei pardavėjas išsiunčia pirma, pirkėjas gali nesumokėti. Sutartis veikia kaip neutrali trečioji šalis (escrow): laiko pirkėjo mokėjimą ir išmoka jį pardavėjui tik tada, kai pirkėjas patvirtina gavimą.

## Dalyviai ir teisės

| Dalyvis | Kas jis | Ką gali daryti |
|---|---|---|
| **Pardavėjas** | paskyra, įdiegusi sutartį | paskelbia prekę ir kainą (diegiant), patvirtina užsakymą ir paskiria kurjerį, atsiima apmokėjimą |
| **Pirkėjas** | pirmas sumokėjęs adresas (ne pardavėjas) | perka, atšaukia (kol nepatvirtinta), patvirtina gavimą, atsiima grąžinimą |
| **Kurjeris** | pardavėjo paskirtas adresas (ne pardavėjas ir ne pirkėjas) | pažymi, kad prekė pristatyta |

Kiti adresai būsenos keisti negali.

## Užsakymo būsenos

```
Listed ──buy()──> Paid ──confirmOrder()──> Shipped ──markDelivered()──> Delivered ──confirmReceived()──> Completed
                   │
                   └──cancel()──> Cancelled
```

| Būsena | Reikšmė |
|---|---|
| `Listed` | prekė paskelbta, laukia pirkėjo |
| `Paid` | pirkėjas sumokėjo, pinigai sutartyje |
| `Shipped` | pardavėjas patvirtino ir paskyrė kurjerį |
| `Delivered` | kurjeris pažymėjo pristatymą |
| `Completed` | pirkėjas patvirtino gavimą – **galutinė** |
| `Cancelled` | pirkėjas atšaukė – **galutinė** |

## Pagrindiniai veiksmai

| Veiksmas | Funkcija | Kas | Būsena prieš → po |
|---|---|---|---|
| Prekės ir kainos paskelbimas | `constructor(itemName, price)` | pardavėjas | – → `Listed` |
| Pirkimas | `buy()` + tiksliai `price` wei | pirkėjas | `Listed` → `Paid` |
| Patvirtinimas ir kurjerio paskyrimas | `confirmOrder(courier)` | pardavėjas | `Paid` → `Shipped` |
| Pristatymas | `markDelivered()` | kurjeris | `Shipped` → `Delivered` |
| Gavimo patvirtinimas | `confirmReceived()` | pirkėjas | `Delivered` → `Completed` |
| Atšaukimas | `cancel()` | pirkėjas | `Paid` → `Cancelled` |
| Lėšų atsiėmimas | `withdraw()` | kam priklauso | būsena nekinta |

## Sekų diagrama

<img src="images/seka-v0.2.png" width="600">

1. Pardavėjas įdiegia sutartį su preke ir kaina – būsena `Listed`.
2. Pirkėjas iškviečia `buy()` ir kartu siunčia lygiai kainą; pinigai lieka sutartyje.
3. **Atšaukimas:** kol pardavėjas nepatvirtino, pirkėjas gali `cancel()`; kaina priskiriama pirkėjui, ir jis ją atsiima `withdraw()`.
4. **Sėkminga eiga:** pardavėjas `confirmOrder()` paskiria kurjerį, kurjeris `markDelivered()`, pirkėjas `confirmReceived()`; kaina priskiriama pardavėjui, ir jis ją atsiima `withdraw()`.
5. **Neleistinas veiksmas:** jei kurjeris bando `confirmReceived()`, sutartis atmeta transakciją (`revert`), ir būsena nepasikeičia.

## Proceso taisyklės

Kiekviena funkcija tikrina **kas** ją kviečia (`msg.sender`) ir **ar veiksmas leidžiamas dabartinėje būsenoje**. Netenkinant sąlygos, `require` atmeta transakciją su žinute, ir sutarties duomenys nepasikeičia.

- Mokama **tiksliai** kaina wei vienetais (`msg.value == price`), ne daugiau ir ne mažiau.
- Pardavėjas negali pirkti savo prekės.
- Kurjeris negali būti tuščias adresas, pardavėjas ar pirkėjas.
- Atšaukti galima tik būsenoje `Paid` – po pardavėjo patvirtinimo nebegalima.
- Kiekvienas veiksmas galimas tik vieną kartą, nes po jo būsena pasikeičia.

### Lėšų apskaita

Sutartis naudoja **atsiėmimo (pull) modelį**: kai pinigai kam nors priklauso, jie įrašomi į `pendingWithdrawals[adresas]`, o savininkas juos atsiima pats per `withdraw()`.

- Kiekvienas gali atsiimti **tik savo** sumą.
- `withdraw()` pirmiausia nunulina sumą ir tik tada perveda (checks-effects-interactions), todėl **tas pats mokėjimas negali būti išmokėtas du kartus**.
- Pardavėjas gauna lėšas tik po `confirmReceived()`; iki tol jos lieka sutartyje.

### Įvykiai

`Purchased`, `OrderConfirmed`, `Delivered`, `Completed`, `Cancelled`, `Withdrawn` – kiekvienas svarbus būsenos ar lėšų pokytis užregistruojamas įvykiu.

## Ką užtikrina sutartis ir kokios lieka prielaidos

**Užtikrina:** veiksmų tvarką, dalyvių teises, tikslią mokėjimo sumą, kad pinigai būtų išmokėti tik teisėtam gavėjui ir tik vieną kartą.

**Ribos:**
- Sutartis **negali patikrinti fizinio pristatymo** – ji remiasi kurjerio ir pirkėjo patvirtinimais.
- **Jei dalyvis neatlieka savo veiksmo**, procesas sustoja:
  - pardavėjas nepatvirtina – pirkėjas gali atšaukti ir atgauti pinigus;
  - kurjeris nepažymi pristatymo arba pirkėjas nepatvirtina gavimo – pinigai lieka užrakinti sutartyje; terminų ir ginčų sprendimo šioje versijoje nėra.
- Viena prekė ir vienas užsakymas vienai sutarčiai.

## Paleidimas

Reikia: Node.js (testuota v26.14.0), Python 3 (paprastam vietiniam serveriui), naršyklė su **MetaMask** plėtiniu (testuota Firefox).

### 1. Įdiegimas, kompiliavimas ir testai

```bash
npm install
npx hardhat compile
npx hardhat test
```

### 2. Vietinis tinklas ir sutarties diegimas

Reikės trijų terminalų projekto šakniniame aplanke:

```bash
# 1 terminalas – vietinis Ethereum tinklas (turi veikti visą laiką)
npx hardhat node

# 2 terminalas – sutarties diegimas (kaskart po tinklo paleidimo)
npx hardhat run scripts/deploy.js --network localhost

# 3 terminalas – sąsajos serveris
python3 -m http.server 8080
```

Sąsaja: **http://localhost:8080/frontend/**

- RPC adresas: `http://127.0.0.1:8545`
- Chain ID: `31337`
- Paskyros: Hardhat testinės paskyros – **#0 pardavėjas** (diegia sutartį), **#1 pirkėjas**, **#2 kurjeris**.

### 3. Kaip sąsaja gauna sutarties adresą ir ABI

Diegimo skriptas (`scripts/deploy.js`) po diegimo įrašo sutarties **adresą**, **chain ID** ir **ABI** į `frontend/contract.json`. Sąsaja šį failą nuskaito paleidimo metu, todėl adreso ranka keisti nereikia. Failas generuojamas, todėl jis nekeliamas į repozitoriją (`.gitignore`). Iš naujo paleidus `deploy.js`, sukuriama nauja sutartis pradine būsena – užtenka perkrauti puslapį.

### 4. MetaMask nustatymas

1. Pridėkite tinklą **Hardhat Local** (RPC `http://127.0.0.1:8545`, Chain ID `31337`, simbolis `ETH`). Paprasčiausia – sąsajoje paspausti **Perjungti tinklą**, ir MetaMask pasiūlys jį pridėti.
2. Importuokite tris paskyras: privatūs raktai matomi `npx hardhat node` išvestyje (Account #0, #1, #2). Tai vieši Hardhat testiniai raktai – juos naudoti galima **tik vietiniame tinkle**. Repozitorijoje jie nesaugomi.
3. Sąsajoje paspauskite **Prisijungti su MetaMask** / **Keisti paskyras** ir pažymėkite visas tris paskyras. Perjungus paskyrą MetaMask'e, sąsaja atsinaujina pati.

Jei paleidus tinklą iš naujo MetaMask rodo *nonce* klaidą: **Settings → Developer tools → Delete activity and nonce data**.

## DApp (sąsaja)

Failai: `frontend/index.html` (struktūra), `frontend/style.css` (išvaizda), `frontend/app.js` (logika, ethers.js v6).

Sąsaja rodo:
- prijungtą **paskyrą**, **tinklą** (chain ID) ir paskyros **rolę** (pardavėjas, pirkėjas, kurjeris arba be rolės);
- **prekę**, **kainą**, kiek ETH laikoma sutartyje, **būseną** ir būsenų juostą;
- **dalyvių** adresus ir paskyros lėšas, laukiančias atsiėmimo;
- **veiksmų mygtukus** – leidžiami dabartinei paskyrai pažymimi žaliai;
- **transakcijos būseną**: laukiama patvirtinimo MetaMask → išsiųsta → įvykdyta, arba klaida su priežastimi;
- **įvykių istoriją** iš sutarties įvykių.

Neleistini mygtukai **neslepiami**: taip galima pademonstruoti, kad neleistiną veiksmą atmeta **pati sutartis**, o ne sąsaja.

### GUI veiksmai ir sutarties funkcijos

| Mygtukas | Kas spaudžia | Sutarties funkcija |
|---|---|---|
| Pirkti | pirkėjas | `buy()` + `price` wei |
| Patvirtinti ir paskirti kurjerį | pardavėjas | `confirmOrder(courier)` |
| Atšaukti užsakymą | pirkėjas | `cancel()` |
| Pažymėti pristatymą | kurjeris | `markDelivered()` |
| Patvirtinti gavimą | pirkėjas | `confirmReceived()` |
| Atsiimti lėšas | kam priklauso | `withdraw()` |
| (rodomi duomenys) | – | `itemName()`, `price()`, `state()`, `seller()`, `buyer()`, `courier()`, `pendingWithdrawals(adresas)` |

### Klaidų apdorojimas

| Situacija | Ką rodo sąsaja |
|---|---|
| MetaMask neįdiegtas | pranešimas įdiegti MetaMask |
| Neteisingas tinklas | raudona juosta ir mygtukas **Perjungti tinklą** |
| Sutartis nerasta tinkle | pranešimas paleisti `deploy.js` |
| Transakcija atmesta MetaMask lange | „Transakcija atmesta MetaMask lange“ |
| Sutartis atmetė veiksmą | „Sutartis atmetė: …“ su `require` žinute |
| Neteisingas kurjerio adresas | tikrinama prieš siunčiant (`ethers.isAddress`) |
| Nepakanka ETH | „Nepakanka ETH paskyroje“ |

## Ekrano nuotraukos

Žemiau parodyta visa užsakymo eiga DApp sąsajoje, naudojant tris MetaMask paskyras (Pardavėjas, Pirkėjas, Kurjeris).

**1. Prekė paskelbta.** Pardavėjas įdiegė sutartį, prekė laukia pirkėjo (būsena `Listed`).

<img src="images/1-listed.png" width="600">

**2. Pirkėjas apmoka prekę.** Pirkėjas paspaudžia „Pirkti“, 1 ETH užrakinamas sutartyje (būsena `Paid`).

<img src="images/2.1-paid.png" width="600">
<img src="images/2.2-paid.png" width="600">

**3. Pardavėjas patvirtina ir paskiria kurjerį.** Įvedamas kurjerio adresas, prekė išsiunčiama (būsena `Shipped`).

<img src="images/3.2-shipped.png" width="600">

**4. Neleistinas veiksmas.** Pardavėjas bando patvirtinti gavimą, bet sutartis tai atmeta, nes tai gali padaryti tik pirkėjas.

<img src="images/4-error.png" width="600">

**5. Kurjeris pažymi pristatymą.** Būsena pasikeičia į `Delivered`.

<img src="images/4.2-delivered.png" width="600">

**6. Pirkėjas patvirtina gavimą.** Užsakymas užbaigtas (būsena `Completed`), pinigai priskiriami pardavėjui.

<img src="images/5.2-completed.png" width="600">

**7. Pardavėjas atsiima lėšas.** Pardavėjas paspaudžia „Atsiimti lėšas“ ir gauna 1 ETH į savo piniginę.

<img src="images/6.1-withdraw.png" width="600">

**8. Įvykių istorija.** Visi sutarties įvykiai matomi istorijoje.

<img src="images/6.2-logs.png" width="600">

## Testai

`npx hardhat test` – 20 testų, visi praeina.

| Grupė | Ką tikrina |
|---|---|
| Diegimas | pradiniai duomenys, kaina 0 atmetama |
| Sėkminga eiga | visos būsenos iš eilės, įvykiai, pinigai sutartyje, pardavėjas atsiima |
| Dalyvių teisės | svetimi adresai negali patvirtinti, pristatyti, gauti ar atšaukti |
| Netinkami duomenys | neteisinga suma, netinkamas kurjerio adresas |
| Tvarka ir pakartojimai | negalima pirkti du kartus, praleisti žingsnių ar atsiimti du kartus |
| Atšaukimas | grąžinimas, atšaukti po patvirtinimo negalima, grąžinama tik kartą |

## Įrankiai

- Solidity 0.8.28
- Hardhat 2.30.0, @nomicfoundation/hardhat-toolbox 6.1.2 (Chai, Mocha)
- ethers.js 6.17.0 (testai ir sąsaja)
- MetaMask (naršyklės piniginė)

## DI naudojimas

Kuriant naudotas DI asistentas (Claude, Anthropic): darbo aplinkos paruošimui (Hardhat diegimas, 
vietinio tinklo konfigūracija, MetaMask), sutarties, README dokumentacijai, diegimo skripto ir sąsajos kodo rašymo pagalbai.

## Šaltiniai

- Hardhat, Solidity, ethers.js ir MetaMask dokumentacija.




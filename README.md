# Blockchain 4 užduotis: išmanioji sutartis ir DApp

Blokų grandinių technologijų 4-oji užduotis. Solidity išmanioji sutartis, valdanti prekės pirkimą, pristatymą ir mokėjimą tarp trijų dalyvių, bei interneto sąsaja (DApp) su MetaMask.

## Versijos

- **v0.1** – modelio aprašymas, sekų diagrama, sutartis, diegimas vietiniame tinkle ir testai.
- **v0.2** – DApp (interneto sąsaja) su MetaMask, paleidimo instrukcijos, ekrano nuotraukos.
- **v0.3** – DI atlikta sutarties ir DApp peržiūra, pirkėjo patvirtinimo terminas, `immutable` laukai, palyginimas su v0.2; modelio išplėtimas – ginčų sprendimas su arbitru; sąsaja pritaikyta telefonui; gas analizė; diegimas ir pilnas scenarijus Sepolia testiniame tinkle.

## Problema

Pirkėjas ir pardavėjas vienas kitu nepasitiki: jei pirkėjas sumoka iš anksto, pardavėjas gali neišsiųsti prekės; jei pardavėjas išsiunčia pirma, pirkėjas gali nesumokėti. Sutartis veikia kaip neutrali trečioji šalis (escrow): laiko pirkėjo mokėjimą ir išmoka jį pardavėjui tik tada, kai pirkėjas patvirtina gavimą.

Pavyzdyje parduodamas **telefonas** už 1 ETH (nustatoma diegiant: `Shop("Telefonas", 1 ETH)`), tačiau sutartis tinka bet kuriai vienai prekei.

## Dalyviai ir teisės

| Dalyvis | Kas jis | Ką gali daryti |
|---|---|---|
| **Pardavėjas** | paskyra, įdiegusi sutartį | paskelbia prekę ir kainą (diegiant), patvirtina užsakymą ir paskiria kurjerį, užbaigia užsakymą pasibaigus pirkėjo terminui, atsiima apmokėjimą |
| **Pirkėjas** | pirmas sumokėjęs adresas (ne pardavėjas) | perka, atšaukia (kol nepatvirtinta), patvirtina gavimą, atsiima grąžinimą |
| **Kurjeris** | pardavėjo paskirtas adresas (ne pardavėjas ir ne pirkėjas) | pažymi, kad prekė pristatyta |
| **Arbitras** | nepriklausomas adresas, nurodomas diegiant (ne pardavėjas, negali pirkti ir būti kurjeriu) | išsprendžia ginčą: grąžina pinigus pirkėjui arba išmoka pardavėjui |

Kiti adresai būsenos keisti negali.

## Užsakymo būsenos

```
Listed ──buy()──> Paid ──confirmOrder()──> Shipped ──markDelivered()──> Delivered ──confirmReceived()──> Completed
                   │                                        │
                   └──cancel()──> Cancelled                 ├──completeAfterTimeout()──> Completed   (pardavėjas, po 3 d.)
                                                            │
                                                            └──openDispute()──> Disputed ──resolveDispute(false)──> Completed
                                                               (pirkėjas, per 3 d.)       │
                                                                                          └──resolveDispute(true)──> Refunded
```

| Būsena | Reikšmė |
|---|---|
| `Listed` | prekė paskelbta, laukia pirkėjo |
| `Paid` | pirkėjas sumokėjo, pinigai sutartyje |
| `Shipped` | pardavėjas patvirtino ir paskyrė kurjerį |
| `Delivered` | kurjeris pažymėjo pristatymą |
| `Completed` | pirkėjas patvirtino gavimą arba pardavėjas užbaigė po termino – **galutinė** |
| `Cancelled` | pirkėjas atšaukė – **galutinė** |
| `Disputed` | pirkėjas atidarė ginčą – pinigai užšaldyti, laukiama arbitro |
| `Refunded` | arbitras grąžino pinigus pirkėjui – **galutinė** |

## Pagrindiniai veiksmai

| Veiksmas | Funkcija | Kas | Būsena prieš → po |
|---|---|---|---|
| Prekės ir kainos paskelbimas | `constructor(itemName, price, arbiter)` | pardavėjas | – → `Listed` |
| Pirkimas | `buy()` + tiksliai `price` wei | pirkėjas | `Listed` → `Paid` |
| Patvirtinimas ir kurjerio paskyrimas | `confirmOrder(courier)` | pardavėjas | `Paid` → `Shipped` |
| Pristatymas | `markDelivered()` | kurjeris | `Shipped` → `Delivered` |
| Gavimo patvirtinimas | `confirmReceived()` | pirkėjas | `Delivered` → `Completed` |
| Užbaigimas po termino | `completeAfterTimeout()` | pardavėjas, praėjus 3 dienoms po pristatymo | `Delivered` → `Completed` |
| Atšaukimas | `cancel()` | pirkėjas | `Paid` → `Cancelled` |
| Ginčo atidarymas | `openDispute()` | pirkėjas, per 3 dienas po pristatymo | `Delivered` → `Disputed` |
| Ginčo sprendimas | `resolveDispute(refundBuyer)` | arbitras | `Disputed` → `Refunded` (true) arba `Completed` (false) |
| Lėšų atsiėmimas | `withdraw()` | kam priklauso | būsena nekinta |

## Sekų diagrama

<img src="images/seka-v0.3.png" width="600">

1. Pardavėjas įdiegia sutartį su preke ir kaina – būsena `Listed`.
2. Pirkėjas iškviečia `buy()` ir kartu siunčia lygiai kainą; pinigai lieka sutartyje.
3. **Atšaukimas:** kol pardavėjas nepatvirtino, pirkėjas gali `cancel()`; kaina priskiriama pirkėjui, ir jis ją atsiima `withdraw()`.
4. **Sėkminga eiga:** pardavėjas `confirmOrder()` paskiria kurjerį, kurjeris `markDelivered()`, pirkėjas `confirmReceived()`; kaina priskiriama pardavėjui, ir jis ją atsiima `withdraw()`.
5. **Neleistinas veiksmas:** jei kurjeris bando `confirmReceived()`, sutartis atmeta transakciją (`revert`), ir būsena nepasikeičia.
6. **Terminas (v0.3):** jei pirkėjas per 3 dienas po pristatymo nepatvirtina gavimo, pardavėjas užbaigia užsakymą pats `completeAfterTimeout()`.

## Proceso taisyklės

Kiekviena funkcija tikrina **kas** ją kviečia (`msg.sender`) ir **ar veiksmas leidžiamas dabartinėje būsenoje**. Netenkinant sąlygos, `require` atmeta transakciją su žinute, ir sutarties duomenys nepasikeičia.

- Mokama **tiksliai** kaina wei vienetais (`msg.value == price`), ne daugiau ir ne mažiau.
- Pardavėjas negali pirkti savo prekės.
- Kurjeris negali būti tuščias adresas, pardavėjas ar pirkėjas.
- Atšaukti galima tik būsenoje `Paid` – po pardavėjo patvirtinimo nebegalima.
- Pristatymo metu įsimenamas laikas (`deliveredAt = block.timestamp`). Pirkėjas turi `CONFIRM_PERIOD = 3 days` patvirtinti gavimą; po to pardavėjas gali užbaigti užsakymą pats (`completeAfterTimeout()`).
- Per tas pačias 3 dienas pirkėjas gali vietoj patvirtinimo atidaryti ginčą (`openDispute()`); tada pardavėjas nebegali užbaigti po termino, o pinigai laukia arbitro sprendimo.
- Ginčą sprendžia **tik arbitras** ir **tik vieną kartą** (`resolveDispute(true)` – pinigai pirkėjui, `false` – pardavėjui).
- Arbitras negali būti pardavėjas, pirkėjas ar kurjeris – kitaip spręstų savo naudai.
- Kiekvienas veiksmas galimas tik vieną kartą, nes po jo būsena pasikeičia.

### Lėšų apskaita

Sutartis naudoja **atsiėmimo (pull) modelį**: kai pinigai kam nors priklauso, jie įrašomi į `pendingWithdrawals[adresas]`, o savininkas juos atsiima pats per `withdraw()`.

- Kiekvienas gali atsiimti **tik savo** sumą.
- `withdraw()` pirmiausia nunulina sumą ir tik tada perveda (checks-effects-interactions), todėl **tas pats mokėjimas negali būti išmokėtas du kartus**.
- Pardavėjas gauna lėšas tik po `confirmReceived()`, `completeAfterTimeout()` arba arbitro sprendimo jo naudai; pirkėjas – po atšaukimo arba arbitro sprendimo grąžinti.

### Įvykiai

`Purchased`, `OrderConfirmed`, `Delivered`, `Completed`, `AutoCompleted`, `DisputeOpened`, `DisputeResolved`, `Cancelled`, `Withdrawn` – kiekvienas svarbus būsenos ar lėšų pokytis užregistruojamas įvykiu.

## Ką užtikrina sutartis ir kokios lieka prielaidos

**Užtikrina:** veiksmų tvarką, dalyvių teises, tikslią mokėjimo sumą, kad pinigai būtų išmokėti tik teisėtam gavėjui ir tik vieną kartą.

**Ribos:**
- Sutartis **negali patikrinti fizinio pristatymo** – ji remiasi kurjerio ir pirkėjo patvirtinimais.
- **Jei dalyvis neatlieka savo veiksmo**, procesas sustoja:
  - pardavėjas nepatvirtina – pirkėjas gali atšaukti ir atgauti pinigus;
  - pirkėjas nepatvirtina gavimo – po 3 dienų pardavėjas užbaigia užsakymą pats (nuo v0.3);
  - kurjeris nepažymi pristatymo – pinigai lieka užrakinti sutartyje (ginčą galima atidaryti tik po pristatymo);
  - pirkėjas ir pardavėjas nesutaria dėl prekės – pirkėjas atidaro ginčą, sprendžia arbitras.
- Arbitru reikia pasitikėti: sutartis užtikrina, kad sprendžia tik jis ir tik vieną kartą, bet negali patikrinti, ar sprendimas teisingas.
- Terminas remiasi bloko laiku (`block.timestamp`), kurį bloko kūrėjas gali šiek tiek paslinkti (kelias sekundes) – 3 dienų terminui tai nereikšminga.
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
- Paskyros: Hardhat testinės paskyros – **#0 pardavėjas** (diegia sutartį), **#1 pirkėjas**, **#2 kurjeris**, **#3 arbitras**.

### 3. Kaip sąsaja gauna sutarties adresą ir ABI

Diegimo skriptas (`scripts/deploy.js`) po diegimo įrašo sutarties **adresą**, **chain ID** ir **ABI** į `frontend/contract.json`. Sąsaja šį failą nuskaito paleidimo metu, todėl adreso ranka keisti nereikia. Failas generuojamas, todėl jis nekeliamas į repozitoriją (`.gitignore`). Iš naujo paleidus `deploy.js`, sukuriama nauja sutartis pradine būsena – užtenka perkrauti puslapį.

### 4. MetaMask nustatymas

1. Pridėkite tinklą **Hardhat Local** (RPC `http://127.0.0.1:8545`, Chain ID `31337`, simbolis `ETH`). Paprasčiausia – sąsajoje paspausti **Perjungti tinklą**, ir MetaMask pasiūlys jį pridėti.
2. Importuokite keturias paskyras: privatūs raktai matomi `npx hardhat node` išvestyje (Account #0, #1, #2, #3). Tai vieši Hardhat testiniai raktai – juos naudoti galima **tik vietiniame tinkle**. Repozitorijoje jie nesaugomi.
3. Sąsajoje paspauskite **Prisijungti su MetaMask** / **Keisti paskyras** ir pažymėkite visas keturias paskyras. Perjungus paskyrą MetaMask'e, sąsaja atsinaujina pati.

Jei paleidus tinklą iš naujo MetaMask rodo *nonce* klaidą: **Settings → Developer tools → Delete activity and nonce data** (senesnėse versijose **Settings → Advanced → Clear activity tab data**).

### 5. Laiko prasukimas (termino demonstracijai)

Kad nereikėtų laukti 3 dienų, vietiniame tinkle laiką galima pasukti į priekį:

```bash
npx hardhat console --network localhost
```
```js
await network.provider.send("evm_increaseTime", [3 * 24 * 60 * 60])
await network.provider.send("evm_mine")
```

Pirma komanda pasuka laikrodį 3 dienas į priekį, antra iškasa naują bloką su nauju laiku.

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

Sąsaja **prisitaiko prie ekrano dydžio**: siaurame ekrane (telefone) visi blokai išsidėsto vienu stulpeliu, mygtukai tampa per visą plotį, ilgi adresai lūžta į kitą eilutę. Viršuje esanti navigacijos juosta (Prekė, Dalyviai, Veiksmai, Istorija) lieka matoma slenkant. Klaviatūra pasirinktas laukelis ar mygtukas paryškinamas.

<img src="images/mobile.png" width="300">

### GUI veiksmai ir sutarties funkcijos

| Mygtukas | Kas spaudžia | Sutarties funkcija |
|---|---|---|
| Pirkti | pirkėjas | `buy()` + `price` wei |
| Patvirtinti ir paskirti kurjerį | pardavėjas | `confirmOrder(courier)` |
| Atšaukti užsakymą | pirkėjas | `cancel()` |
| Pažymėti pristatymą | kurjeris | `markDelivered()` |
| Patvirtinti gavimą | pirkėjas | `confirmReceived()` |
| Užbaigti po termino | pardavėjas | `completeAfterTimeout()` |
| Atidaryti ginčą | pirkėjas | `openDispute()` |
| Grąžinti pirkėjui / Išmokėti pardavėjui | arbitras | `resolveDispute(true)` / `resolveDispute(false)` |
| Atsiimti lėšas | kam priklauso | `withdraw()` |
| (rodomi duomenys) | – | `itemName()`, `price()`, `state()`, `seller()`, `buyer()`, `courier()`, `pendingWithdrawals(adresas)`, `deliveredAt()`, `CONFIRM_PERIOD()`, `arbiter()` |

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

### v0.3: pirkėjo patvirtinimo terminas

**9. Per anksti.** Po pristatymo pardavėjas mato, kada baigsis pirkėjo terminas. Bandant užbaigti anksčiau, sutartis atmeta veiksmą.

<img src="images/7.2-timeout-completed.png" width="600">

**10. Terminas praėjo.** Laikas pasuktas 3 dienas į priekį (`evm_increaseTime`) – mygtukas „Užbaigti po termino“ tampa leidžiamas pardavėjui.

<img src="images/7-4.timeout-completed.png" width="600">

**11. Užsakymas užbaigtas.** Būsena `Completed`.

<img src="images/9.done.png" width="600">

### Modelio išplėtimas: ginčas su arbitru

**12. Pirkėjas atidaro ginčą.** Po pristatymo pirkėjas spaudžia „Atidaryti ginčą“ – būsena `Disputed`, pinigai užšaldyti.

<img src="images/10-dispute.png" width="600">
<img src="images/10-2.dispute.png" width="600">

**13. Arbitras išsprendžia ginčą.** Arbitras grąžina pinigus pirkėjui – būsena `Refunded`, įvykis `DisputeResolved`; pirkėjas atsiima 1 ETH.

<img src="images/11-arbitras.png" width="600">
<img src="images/11-2arbitras.png" width="600">

## Testai

`npx hardhat test` – 35 testai, visi praeina.

| Grupė | Ką tikrina |
|---|---|
| Diegimas | pradiniai duomenys, kaina 0 atmetama |
| Sėkminga eiga | visos būsenos iš eilės, įvykiai, pinigai sutartyje, pardavėjas atsiima |
| Dalyvių teisės | svetimi adresai negali patvirtinti, pristatyti, gauti ar atšaukti |
| Netinkami duomenys | neteisinga suma, netinkamas kurjerio adresas |
| Tvarka ir pakartojimai | negalima pirkti du kartus, praleisti žingsnių ar atsiimti du kartus |
| Atšaukimas | grąžinimas, atšaukti po patvirtinimo negalima, grąžinama tik kartą |
| Ginčas ir arbitras (išplėtimas) | arbitras nustatomas diegiant ir negali būti kitas dalyvis, ginčą atidaro tik pirkėjas ir tik per 3 d. po pristatymo, ginčo metu pardavėjas negali užbaigti po termino, arbitras grąžina pirkėjui arba išmoka pardavėjui, sprendžia tik arbitras ir tik kartą |
| Pirkėjo patvirtinimo terminas (v0.3) | įsimenamas pristatymo laikas, po termino pardavėjas užbaigia ir atsiima, prieš terminą – negalima, tik pardavėjas, tik po pristatymo, pinigai nepriskiriami du kartus |

Laikas testuose pasukamas su `time.increase()` iš `hardhat-network-helpers`, todėl 3 dienų laukti nereikia.

### Rankinis patikrinimas (MetaMask, Firefox)

- Visa eiga trimis paskyromis: pirkimas → patvirtinimas → pristatymas → gavimas → lėšų atsiėmimas.
- Paskyros keitimas: perjungus paskyrą, atsinaujina rolė ir leidžiami veiksmai.
- Transakcijos atmetimas MetaMask lange: rodoma „Transakcija atmesta MetaMask lange“, būsena nesikeičia.
- Neleistinas veiksmas (kurjeris tvirtina gavimą): sutartis atmeta su žinute.
- Netinkamas tinklas: rodoma raudona juosta ir „Perjungti tinklą“.
- Pirkėjo terminas (v0.3): per anksti – atmesta; po `evm_increaseTime` – užbaigta.
- Ginčas: pirkėjas atidaro ginčą, arbitras grąžina pinigus, pirkėjas atsiima; kitos paskyros ginčo išspręsti negali.
- Siauras ekranas (Firefox Responsive Design Mode, iPhone 12): visi veiksmai pasiekiami, niekas neišlenda už krašto.

## v0.3: DI peržiūra

Paprašiau DI asistento (Claude) peržiūrėti v0.2 sutartį, testus ir sąsają ir pasiūlyti patobulinimų. Kiekvieną pasiūlymą įvertinau pats.

| # | Pasiūlymas | Problema | Sprendimas | Kodėl |
|---|---|---|---|---|
| 1 | Terminas pirkėjui: jei per 3 dienas po pristatymo nepatvirtina gavimo, pardavėjas užbaigia pats | pirkėjas gali niekada nepatvirtinti, ir pardavėjo pinigai užstringa amžinai | ✅ priimta | rimta spraga – pinigai galėjo likti užrakinti visam laikui |
| 2 | `seller` ir `price` padaryti `immutable` | šie laukai po diegimo niekad nesikeičia | ✅ priimta | kalba pati garantuoja, kad jų niekas nepakeis, ir skaitymas pigesnis (gas) |
| 3 | Terminas kurjeriui (nepristačius – grąžinti pinigus pirkėjui) | kurjeris gali „dingti“ | ❌ atmesta | prekė jau išsiųsta – grąžinus pinigus nukentėtų pardavėjas; reikėtų arbitro, tai už užduoties ribų |
| 4 | `require` žinutes pakeisti custom errors | custom errors pigesni | ❌ atmesta | dabartinės žinutės aiškios ir rodomos sąsajoje; skirtumas vietiniame tinkle nereikšmingas |
| 5 | Mokėjimas kurjeriui iš kainos | kurjeris nieko neuždirba | ❌ atmesta | keistų verslo modelį ir mokėjimų logiką |
| 6 | Kelios prekės / užsakymai vienoje sutartyje | viena sutartis – viena prekė | ❌ atmesta | smarkiai padidintų sudėtingumą; užduočiai pakanka vieno proceso |
| 7 | Sąsają atnaujinti pagal įvykius, ne kas 4 s | `setInterval` kas 4 s klausia sutarties | ❌ atmesta | vietiniame tinkle veikia patikimai, pakeitimas naudos neduotų |

Peržiūroje taip pat patikrinta, kad `withdraw()` laikosi checks-effects-interactions tvarkos (suma nunulinama prieš pervedimą), todėl pakartotinio įėjimo (reentrancy) ataka neįmanoma – keisti nereikėjo.

Tobulinimo kryptys: **sutarties logika** (pirkėjo terminas), **kodo kokybė / gas** (`immutable`), **sąsaja** (naujas veiksmas ir termino rodymas). DI įrankis ir užklausos nurodyti skiltyje „DI naudojimas“.

### Pasiūlymų patikra

- **Terminas (1):** 6 nauji testai su `time.increase()` patikrina, kad prieš terminą užbaigti negalima, po termino gali tik pardavėjas, tik po pristatymo ir pinigai nepriskiriami du kartus. Rankiniu būdu atkurta DApp sąsajoje su `evm_increaseTime` (ekrano nuotraukos 9–11).
- **`immutable` (2):** patikrinta gas matavimu (lentelė žemiau) – veiksmai, skaitantys `seller` ar `price`, atpigo.

### Palyginimas v0.2 → v0.3

Tos pačios pradinės sąlygos: Hardhat vietinis tinklas, `Shop("Telefonas", 1 ETH)`, paskyros #0 pardavėjas, #1 pirkėjas, #2 kurjeris.

**Tie patys testai:** visi 20 v0.2 testų nepakeisti ir praeina su v0.3 sutartimi; v0.3 prideda 6 naujus (iš viso 26).

Palyginimas atliktas prieš modelio išplėtimą. Pridėjus arbitrą, konstruktorius gavo trečią parametrą (`arbiter`), todėl senuose testuose pakeistas tik diegimo kvietimas (`Shop.deploy("Telefonas", PRICE, arbiter.address)`); jų patikrinimai nepasikeitė.

| | v0.2 | v0.3 |
|---|---|---|
| Pirkėjas nepatvirtina gavimo | pinigai užstringa sutartyje | po 3 dienų pardavėjas užbaigia pats (`completeAfterTimeout()`) |
| Pristatymo laikas | nesaugomas | `deliveredAt` |
| `seller`, `price` | paprasti kintamieji | `immutable` |
| Įvykiai | 6 | 7 (+ `AutoCompleted`) |
| Testai | 20 | 26 (20 senų + 6 nauji) |
| Sąsaja | 6 veiksmų mygtukai | + „Užbaigti po termino“ ir termino pabaigos data |

**Gas (`gasUsed`, ta pati sėkminga eiga):**

| Veiksmas | v0.2 | v0.3 | Skirtumas |
|---|---|---|---|
| Diegimas | 1 608 706 | 1 836 859 | +228 153 |
| `buy()` | 71 632 | 67 399 | −4 233 |
| `confirmOrder()` | 55 101 | 52 810 | −2 291 |
| `markDelivered()` | 29 925 | 51 972 | +22 047 |
| `confirmReceived()` | 57 014 | 52 741 | −4 273 |
| `withdraw()` | 30 344 | 30 367 | +23 |

**Išvada:**
- **Pagerėjo:** pašalinta spraga, kai pardavėjo pinigai galėjo užstrigti amžinai; `buy`, `confirmOrder`, `confirmReceived` pigesni, nes `seller` ir `price` skaitomi iš kodo, o ne iš saugyklos.
- **Nepasikeitė:** visa v0.2 eiga, teisės ir lėšų apskaita – seni testai praeina be pakeitimų.
- **Pablogėjo (sąmoningai):** `markDelivered()` brangesnis ~22 000 gas, nes įrašo naują reikšmę `deliveredAt` į saugyklą; diegimas brangesnis dėl didesnio kodo. Tai kaina už termino funkciją.

## Modelio išplėtimas: terminai ir ginčų sprendimas

Bazinis modelis po pristatymo turi tik vieną kelią: pirkėjas patvirtina, o jei to nedaro – niekas nevyksta. Išplėtime numatyti visi trys realūs atvejai:

| Situacija | Kas vyksta | Kam atitenka 1 ETH |
|---|---|---|
| Pirkėjas patenkintas | `confirmReceived()` | pardavėjui |
| Pirkėjas tyli ≥ 3 d. | pardavėjas `completeAfterTimeout()` | pardavėjui |
| Pirkėjas nepatenkintas (per 3 d.) | `openDispute()` → arbitras `resolveDispute(...)` | pirkėjui arba pardavėjui |

**Projektavimo sprendimai:**
- **Arbitras nurodomas diegiant** (`immutable`), todėl pirkėjas prieš pirkdamas mato, kas spręs ginčą, ir arbitro vėliau pakeisti negalima.
- **Arbitras negali būti kitas dalyvis** – kitaip spręstų savo naudai.
- **Ginčą galima atidaryti tik per 3 dienas po pristatymo** – tas pats terminas kaip ir patvirtinimui: kol vyksta ginčas, pardavėjas negali užbaigti po termino, o pasibaigus terminui ginčo nebeatidarysi.
- **Sprendimas vienas ir galutinis**: po jo būsena `Refunded` arba `Completed`, o pinigai, kaip ir visur, atsiimami per `withdraw()`.
- Atskira galutinė būsena `Refunded` skiria grąžinimą po ginčo nuo atšaukimo prieš išsiuntimą (`Cancelled`).

**Kuo skiriasi nuo bazinio scenarijaus:** naujas dalyvis (arbitras), dvi naujos būsenos (`Disputed`, `Refunded`), terminas pirkėjo patvirtinimui, trys funkcijos (`completeAfterTimeout`, `openDispute`, `resolveDispute`), trys įvykiai ir 15 naujų testų.

## Transakcijų ir gas analizė

Tinklas: Hardhat vietinis (chainId 31337, ką tik paleistas `npx hardhat node`), kodo versija v0.3 (su arbitru), scenarijus – sėkminga eiga (`scripts/gas.js`): `Shop("Telefonas", 1 ETH)`, #0 pardavėjas, #1 pirkėjas, #2 kurjeris. Paleidimas: `npx hardhat run scripts/gas.js --network localhost`. Reikšmės paimtos iš patvirtintų transakcijų kvitų (receipts), ne iš gas limit.

| Veiksmas | Ką keičia sutartyje | gasUsed | effectiveGasPrice | Mokestis (ETH) |
|---|---|---|---|---|
| `buy()` | `buyer`, `state`; priima 1 ETH | 67 433 | 0,980 gwei | 0,0000661 |
| `confirmOrder()` | `courier`, `state` | 52 856 | 0,858 gwei | 0,0000453 |
| `markDelivered()` | `state`, `deliveredAt` | 51 994 | 0,751 gwei | 0,0000390 |
| `confirmReceived()` | `state`, `pendingWithdrawals[pardavėjas]` | 52 763 | 0,657 gwei | 0,0000347 |
| `withdraw()` | `pendingWithdrawals[pardavėjas] = 0`; perveda 1 ETH | 30 367 | 0,575 gwei | 0,0000175 |

**Skirtumų priežastys:**
- Kiekviena transakcija moka bazinius 21 000 gas; likusi dalis daugiausia priklauso nuo rašymo į saugyklą (storage).
- `buy()` brangiausias: įrašo naują adresą `buyer` (reikšmės keitimas iš 0 į ne 0 kainuoja ~20 000 gas), keičia `state` ir priima ETH.
- `confirmOrder()`, `markDelivered()` ir `confirmReceived()` panašūs: kiekvienas įrašo po vieną naują reikšmę (`courier`, `deliveredAt` arba sumą `pendingWithdrawals`) ir pakeičia `state`.
- `withdraw()` pigiausias: suma nunulinama (už saugyklos atlaisvinimą dalis gas grąžinama), o ETH pervedimas papildomai kainuoja nedaug.
- `effectiveGasPrice` mažėja su kiekvienu bloku, nes Hardhat tinkle bazinis mokestis (base fee) krenta, kai blokai beveik tušti.

**Mokestis ir pervedama suma (`buy()`):**
- mokestis = gasUsed × effectiveGasPrice = 67 433 × 0,979956436 gwei ≈ **0,0000661 ETH** – sumoka pirkėjas tinklui;
- pervedama suma (`value`) = **1 ETH** – keliauja į sutartį kaip apmokėjimas už prekę.

Tai skirtingi dalykai: mokestis atitenka tinklui, o `value` lieka sutartyje, kol bus išmokėtas pardavėjui ar grąžintas pirkėjui.

**Skaitymas per `eth_call`:** `state()` grąžino `4` (Completed). Blokų skaičius prieš ir po nepasikeitė (6 / 6), pirkėjo balansas nepasikeitė. `eth_call` vykdomas tik mazge: jis paskaičiuoja rezultatą (~23 668 gas pagal `estimateGas`), bet nieko neįrašo į grandinę, todėl nesukuriama transakcija ir nemokamas mokestis. Būseną keičiančią transakciją (pvz., `buy()`) pasirašo piniginė, ji įtraukiama į bloką, keičia sutarties duomenis ir už ją mokama.

## Sepolia testinis tinklas

Sutartis įdiegta viešame Ethereum testiniame tinkle **Sepolia** (chainId 11155111) ir per DApp su MetaMask atliktas visas sėkmingos eigos scenarijus.

- Sutarties adresas: [`0x67cd32a3389C5aADE036295Aa00A39e5Dd8471D6`](https://sepolia.etherscan.io/address/0x67cd32a3389C5aADE036295Aa00A39e5Dd8471D6)
- Prekė: `Telefonas`, kaina 0.001 ETH
- Testinis ETH gautas iš Google Cloud Sepolia faucet ir išdalintas dalyviams.

| Dalyvis | Adresas |
|---|---|
| Pardavėjas (diegėjas) | `0x6d824CBE3FA807FF85511Bbc532dB1b04F112ACa` |
| Pirkėjas | `0xA5f60699D9c86d7F59B23362282843610320Dd40` |
| Kurjeris | `0xcFc0ADcB4b408A4cdf0825dA5971AEEb88f5B208` |
| Arbitras | `0xd06aAdB68aaF9c7B7D8B4a295aE9A801D18e9D4a` |

Tai atskiros MetaMask sukurtos paskyros, ne Hardhat testinės paskyros (jų privatūs raktai vieši, todėl tikrame tinkle jų naudoti negalima).

**Scenarijaus transakcijos:**

| Veiksmas | Siuntėjas | Blokas | Mokestis (ETH) |
|---|---|---|---|
| `buy()` + 0.001 ETH | Pirkėjas | [12305168](https://sepolia.etherscan.io/block/12305168) | 0,0003652 |
| `confirmOrder(kurjeris)` | Pardavėjas | [12305172](https://sepolia.etherscan.io/block/12305172) | 0,00021313 |
| `markDelivered()` | Kurjeris | [12305198](https://sepolia.etherscan.io/block/12305198) | 0,00021167 |
| `confirmReceived()` | Pirkėjas | [12305201](https://sepolia.etherscan.io/block/12305201) | 0,00021297 |
| `withdraw()` | Pardavėjas | [12305204](https://sepolia.etherscan.io/tx/0xd37054d3ee092e330fa1c60fbe3acad3d8bf8b1dad26153a11d4b74947945e2b) | – |

Pastabos:
- Sutartis Etherscan nepatvirtinta (unverified), todėl `confirmOrder` rodomas kaip funkcijos ID `0x7ee9e2d8`.
- MetaMask pardavėjo paskyrą buvo pavertęs „smart account“ (EIP-7702), todėl `withdraw()` iškviestas per MetaMask tarpinį kontraktą ir Etherscan rodomas skiltyje *Internal Transactions*. Rezultatas tas pats: sutartis pervedė 0.001 ETH pardavėjui.
- Sepolia mokesčiai didesni nei vietiniame tinkle, nes ten base fee nustato tikras tinklo apkrovimas.

### Diegimas į Sepolia

Privatus raktas į repozitoriją nekeliamas: jis saugomas Hardhat konfigūracijos kintamuosiuose (už projekto ribų) ir įvedamas tik užklausus.

```bash
npx hardhat vars set SEPOLIA_PRIVATE_KEY
ARBITER=0x... PRICE=0.001 npx hardhat run scripts/deploy.js --network sepolia
```

Pagal nutylėjimą naudojamas viešas RPC `https://ethereum-sepolia-rpc.publicnode.com` (galima pakeisti per `npx hardhat vars set SEPOLIA_RPC_URL`). Skriptas įrašo adresą, ABI ir diegimo bloką į `frontend/contract.json`, o DApp, aptikęs chainId 11155111, pasiūlo perjungti MetaMask į Sepolia ir įvykių istorijoje rodo nuorodas į Etherscan.

### Sepolia ekrano nuotraukos

Testinio ETH gavimas iš faucet:

<img src="images/sepolia-faucet.png" width="600">

Sutartis įdiegta, DApp prijungtas prie Sepolia (būsena `Listed`):

<img src="images/sepolia-1-listed.png" width="600">

Būsena `Completed`, sutartyje 0 ETH:

<img src="images/sepolia-2-done.png" width="600">

Įvykių istorija su nuorodomis į Etherscan:

<img src="images/sepolia-3-events.png" width="600">

Sutarties transakcijos Etherscan:

<img src="images/sepolia-4-etherscan.png" width="600">

`withdraw()` transakcija: 0.001 ETH iš sutarties pardavėjui:

<img src="images/sepolia-5-withdraw.png" width="600">

## Įrankiai

- Solidity 0.8.28
- Hardhat 2.30.0, @nomicfoundation/hardhat-toolbox 6.1.2 (Chai, Mocha)
- ethers.js 6.17.0 (testai ir sąsaja)
- MetaMask (naršyklės piniginė)

## DI naudojimas

Kuriant naudotas DI asistentas (Claude Opus 5.5, Anthropic): darbo aplinkos paruošimui (Hardhat diegimas, vietinio tinklo konfigūracija, MetaMask), sutarties, README dokumentacijai, diegimo skripto ir sąsajos kodo rašymo pagalbai. v0.3 patobulinimų pasiūlymai gauti iš DI peržiūros.

### v0.3 peržiūros užklausos (glaustai)

1. „Peržiūrėk `Shop.sol`, `app.js` ir testus pagal užduoties reikalavimus ir pasiūlyk patobulinimų (sutarties logika, teisės, testai, sąsajos klaidų apdorojimas).“ → gauti 7 pasiūlymai (lentelė skiltyje „v0.3: DI peržiūra“).
2. „Paaiškink, ką reiškia `immutable` ir kodėl jis tinka ne visiems laukams.“
3. „Įgyvendink 1 ir 2 pasiūlymus, parašyk testus terminui ir pridėk mygtuką sąsajoje.“

## Šaltiniai

- Hardhat, Solidity, ethers.js ir MetaMask dokumentacija.
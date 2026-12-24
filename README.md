# Rollcall

**Pay for the whole course. The school earns it one class at a time.**

Music lessons, swim school and exam coaching often want the whole fee up front. When one shuts, the money goes with it. Rollcall holds the fees in a contract on Stellar instead. Each class the school marks as held earns one class fee, once families have had time to object. Everything else stays with the families, who can take it back at any time. If the school goes silent, anyone can send the unused money home, and it can only go to the people who paid it.

![The register after a school has shut. Three families, eight classes: class 1 is ticked for all of them, class 2 is crossed out for the two families that objected, and the other six went back.](docs/register.png)

## Run it

You need [Node](https://nodejs.org) 22.12 or newer. Nothing else: no wallet, no keys, no Rust.

```sh
npm install
npm start
```

Your browser opens the site. It talks to contracts that are already running on Stellar's public test network, and it makes free test accounts for you.

| On the test network | Contract |
|---|---|
| Rollcall | [`CAB25Z367ZPPCANIGDJGS33ATFEN2FS5ZLYDVJ5WTQISYO7ERMSVL53E`](https://stellar.expert/explorer/testnet/contract/CAB25Z367ZPPCANIGDJGS33ATFEN2FS5ZLYDVJ5WTQISYO7ERMSVL53E) |
| Play money | [`CDD6NQP2IAYNKAQH4WE3VEXELR47OC65EFLVCN5XLTPOS4DVL7WOMZTQ`](https://stellar.expert/explorer/testnet/contract/CDD6NQP2IAYNKAQH4WE3VEXELR47OC65EFLVCN5XLTPOS4DVL7WOMZTQ) |

## See it work in about four minutes

Press **Try it with play money**. You play every part on the real test network:

1. As a parent, pay $160 for eight piano classes. The money goes into the contract, not to the school.
2. As the school, mark a class that happened, then one that did not.
3. As another parent, say so, and leave with your money. Then decide whether to say so too.
4. The school shuts. While its promised two minutes of silence run out, try to cheat. The contract refuses, and shows you its rule.
5. As a complete stranger, send everyone's unused money home. Then, as the school, collect what nobody took back.

Every payment, mark and refund is listed under **On the record**, with a link to its transaction. The network keeps that list for about a week, and the transactions stay on the explorer. A refusal has no transaction, because the contract says no before anything is sent.

In a hurry? The first page links to a course that has already finished.

## Check the claims

| Claim | How to check it | Time |
|---|---|---|
| A course works on the test network from payment to refund, and the balances match | `npm run proof` plays two with new accounts, compares each balance, and stops at the first mismatch | 2 min |
| The contract refuses to pay early, to reopen, or to give an account a second seat | The same run tries it and needs each refusal | |
| No order of events loses or creates money | `cargo test` plays 60 random runs of 150 steps, with several courses at once and accounts that get frozen. A second version of the rules works out every answer and balance first, and the contract has to match | 1 min, plus the first build |
| A seat held with a passkey can only be spent by that passkey | `npm run proof:passkey` takes a seat in a real browser with a pretend fingerprint reader, wipes the browser, finds the seat again, and then tries eleven ways around the passkey. It needs Chrome | 2 min |
| Nobody can move the money anywhere else | [`lib.rs`](contracts/rollcall/src/lib.rs) has five calls that pay out: `leave`, `remove`, `claim` and `give_back` pay only the family that paid, and `collect` pays only the school. There is no admin and no upgrade | 5 min |

The last proof run is in [`docs/proof.json`](docs/proof.json). Running it again replaces that file and these tables with your own transactions. The refusals are in the file too, without a link, because a refusal never becomes a transaction.

<!-- proof -->
| A school that goes silent | Transaction |
|---|---|
| The school opens a course of 8 classes at $20 each | [ccb45853](https://stellar.expert/explorer/testnet/tx/ccb45853f74988003d1bc1aacd1d1fc8e00410e1f8b9340feddfe16f47f73405) |
| Ben's family pays for all 8 classes | [75a8d8a1](https://stellar.expert/explorer/testnet/tx/75a8d8a19aa71c82c853aa3f752947c629cfaa1923771ed4e4c14d88b0ea91e1) |
| Ada's family pays for all 8 classes | [fd3e01d6](https://stellar.expert/explorer/testnet/tx/fd3e01d602163ad51ecb6db24936a10e28f7e8c938e5e0eabec71a5763655218) |
| Cleo's family pays for all 8 classes | [91c53407](https://stellar.expert/explorer/testnet/tx/91c534077c5ca4d31dc0f5c1e857accf3b92ec6d84e8f5f2e8ee6fa68de19a8a) |
| The school marks class 1 | [6749b9f9](https://stellar.expert/explorer/testnet/tx/6749b9f98354e68b84e17501eea42355d1f358802a2f12f2341180ccd423d918) |
| The school marks class 2, which did not happen | [b037f584](https://stellar.expert/explorer/testnet/tx/b037f584c33553e19060d3d1f38baba7ddbc570f3af1d911191aa12ab5b64c63) |
| Ben's family says class 2 did not happen, and leaves with that fee and every unused one | [cbc3236e](https://stellar.expert/explorer/testnet/tx/cbc3236e0a171a1f513d41c78d29a1cd15909e9a12916ca3467b0459fe9ebfdf) |
| The school went silent, so a stranger sends the unused money home | [4c15b2f3](https://stellar.expert/explorer/testnet/tx/4c15b2f3f63da39bc7698d9863a706ef301588765b38821a66f2dcea4422d7f1) |
| The school collects the fees it earned | [87131bad](https://stellar.expert/explorer/testnet/tx/87131bad6998ad70944bc3064a2adc4390a70e202f6389d0b0a8a07671658982) |

| A school that ends a seat, then the course | Transaction |
|---|---|
| Another school opens a course | [7f10f288](https://stellar.expert/explorer/testnet/tx/7f10f2887d7c9b321d940f680bc0c8d60d8ad9ca8b231fad806e16bff915a5ee) |
| Eva's family pays for all 8 classes | [5dfa0730](https://stellar.expert/explorer/testnet/tx/5dfa0730fecfd2b6a6cb694c08df89d011fe85aba2411a56cc341d06736594d7) |
| Dev's family pays for all 8 classes | [ef93cb18](https://stellar.expert/explorer/testnet/tx/ef93cb181150f8a168286ab9ae6dca9c575a6828ae5dc25f8c1348570ec8fe91) |
| The school marks class 1 | [0a1a5519](https://stellar.expert/explorer/testnet/tx/0a1a5519084793caf3e7b65df5dbacb8200d8796f0cfdd5bd0ba9163f1e33130) |
| The school ends Dev's seat, and has to return everything that is not final | [4109f387](https://stellar.expert/explorer/testnet/tx/4109f38724701f0a92c903c954e3de5e395db77fd93f8a037c46aef2da33dd00) |
| The school ends the course early | [269dcbcd](https://stellar.expert/explorer/testnet/tx/269dcbcd83b31e13b4eed0910e8b3694729a62b166ddc41137a4449add4ac4aa) |
| A stranger sends the unused money home | [929343d6](https://stellar.expert/explorer/testnet/tx/929343d63eec2c88874670d19c26b464917f94fdf5fa5f87528912bdbe071cf6) |
| The school collects the one fee it earned | [b849a4a3](https://stellar.expert/explorer/testnet/tx/b849a4a3a1e0226f99a303cf45ff1d8cdfb17772ecedb1fa4e58d6974087b553) |
<!-- /proof -->

## The rules

The school fixes these when it opens a course, and nobody can change them afterwards: the fee, the number of classes, the number of seats, the first day of classes, the shortest time between two classes, how long families have to object, and how long it may go silent.

| When | What the contract does |
|---|---|
| A family joins | It pays for every class still to come. A late joiner does not pay for the ones it missed |
| The school marks a class | One fee per family is set aside. It cannot be collected until the time to object has passed |
| A family says a class did not happen | If it says so in time, it gets back that fee, any marked later and every unused one, and its seat ends |
| A family leaves | It gets every unused class back at once, without asking. Leaving is final |
| The school ends a seat | The family gets back everything that is not final, so the school cannot profit by it. If the token will not pay that account, the money waits and anyone can have it sent later |
| The school goes silent or stops | Anyone can send the unused money home, after a stop only once the time to object has passed. It can only go to the families |

Why does saying so end the seat? There is no judge here, so both sides need a reason to be honest. A school that marks classes it did not hold loses the fees of every family that objects in time. A family that lies gets back only classes still open to objection, never more than ten, and loses its seat.

## What is real, and what is not

| | |
|---|---|
| **Real** | Both contracts, running on Stellar's test network. Every payment, mark and refund you make is a public transaction |
| **Play** | The money. Anyone can take $10,000 of it for free. The Rollcall contract is written for Stellar's token standard, but it has only run with this token and, in the tests, with Stellar's built-in one |
| **Short** | The times. Demo courses use seconds. This deployment allows gaps of 5 seconds and 30 seconds to object. One for real use needs hours and days, which are set when it is deployed |
| **Not done** | An audit. A way back for a family that loses its passkey, or for a school that loses its key: a school's test account is only in its browser, and without it nobody can collect the fees it earned. The families' money still goes home. Reminders to check the register. A way to pay in local money |
| **Not known** | Whether schools will accept it. None uses it yet. Online tutors on Preply and italki already get paid only after each lesson is confirmed, which is the closest thing to evidence there is |

A family can hold its seat with a passkey instead of a quick test account. Its money then sits in a [smart account](https://github.com/OpenZeppelin/stellar-contracts) that only the passkey can spend from, and the passkey alone finds it again after the browser is cleared. [`docs/passkey-proof.json`](docs/passkey-proof.json) is a run of that on the test network, with eleven attempts to get around it. What to know before trusting it:

- The library behind the account was audited. The copy running on the test network and the code in this site were not.
- There is no spare key. Delete the passkey and the money stays where it is.
- A passkey belongs to one web address. Move the site and the seats held with it cannot be reached from the new one.
- The passkey prompt does not say what is being approved, so a tampered page could ask for something else.
- It has been run in Chromium with a simulated passkey, not yet on real phones or in Safari.

And some things Rollcall cannot do at all:

- **It cannot see a classroom.** A family that never looks pays for whatever the school marks, as fast as the terms let it mark. A failing school could also keep its course open by marking a false class now and then. A family that notices can object, or leave at any time.
- **It cannot stop every free ride.** A family can attend, wrongly say the latest classes did not happen, and get those fees back. Each account gets one seat in a course, once, but the same family could join again with a new account. The school sees who it is teaching, and can end a seat.
- **It cannot tell two accounts from two people.** The counts on the Courses page are a reason to ask, not proof.
- **It cannot override a token.** Most companies that issue digital dollars can freeze them. A token that charges the sender extra on every payment is not supported: the contract cannot notice it when a family pays in, and refunds would then eat into the other courses that use the same token. This site only shows courses paid in its own play money.
- **It does not solve payment in rupees**, or in most other local money. A family has to have digital dollars first.

## Why this problem

- In Singapore, people reported S$6.69 million in lost prepayments, across all trades, in the first nine months of 2026, against S$2.71 million in all of 2025 ([The Straits Times, November 2026](https://sg.news.yahoo.com/consumer-protection-panel-proposes-cooling-034500441.html)).
- When one Hong Kong gym and beauty chain closed without warning, the Consumer Council received 5,619 complaints with claims of almost HK$200 million ([Consumer Council, February 2025](https://www.consumer.org.hk/en/press-release/p-top10-consumer-2025)).
- India's Enforcement Directorate alleges that one coaching chain closed 32 centres between May 2024 and February 2025, leaving 14,411 students without classes they had paid for ([Deccan Herald, October 2026](https://www.deccanherald.com/india/ed-files-chargesheet-against-fiitjee-director-couple-in-money-laundering-case-4183978)). This is the agency's allegation in a chargesheet, not a court finding.

## Why a school would agree

It gives up spending next month's fees today. In return, a parent who has never heard of it risks only the classes it marks, not the whole fee.

Online tutors already work this way. Preply charges students [every 28 days](https://help.preply.com/en/articles/4966680-how-does-my-preply-subscription-work) for a fixed number of lessons, and adds a lesson's earnings to the tutor's balance [only once that lesson is confirmed](https://help.preply.com/en/articles/4171348-when-and-how-you-get-paid-for-lessons). On italki, students buy credits in advance and the teacher [receives them](https://www.italki.com/en/paymentterms) after the student confirms the lesson, or automatically after 72 hours. There a company holds the money and settles complaints. Here a contract holds it, so one teacher with one class can offer the same promise.

That shows the arrangement exists, not that a school would choose Rollcall.

## Others working on this

Paying a school lesson by lesson is not a new idea. China's central bank digital currency has [a scheme that does it](https://english.www.gov.cn/statecouncil/ministries/202209/09/content_WS631a9350c6d0a757729dfc9e.html). Singapore [requires private schools that hold its EduTrust certificate](https://www.tpgateway.gov.sg/resources/information-for-private-education-institutions-(peis)/protection-of-course-fees) to insure the fees their students pay, which protects families in ordinary money and is further along than this. On Stellar, [Tuitio](https://github.com/tetedu/tuitio-contract) is the closest. A school there states that a term was taught, there is a window to dispute it, and if nobody does, anyone can release the money. So marking first and leaving time to object is not new either. [OrbitPay](https://github.com/vanmuse/orbitpay) releases prepaid periods by the clock.

What Rollcall does differently from Tuitio:

- **There is no administrator.** In Tuitio, administrators approve schools and decide disputes. Here a family that objects gets its fee back at once and gives up its seat, so there is nothing to decide.
- **It counts classes, not terms**, for a whole group in one course. Each family can object for itself.
- **Silence ends a course.** In both, a family can take back what has not been taught. Here it does not have to notice: if the school marks nothing for longer than it promised, anyone can send every family its unused money.

## The code

| Where | What |
|---|---|
| [`contracts/rollcall`](contracts/rollcall/src) | The contract: `lib.rs` for the calls, `types.rs` for the records and sums, `test.rs` and [`test/`](contracts/rollcall/src/test) for the tests |
| [`contracts/test-dollars`](contracts/test-dollars/src/lib.rs) | The play money, with a tap that anyone can use |
| [`src/chain`](src/chain) | Reading from and writing to the network. The two `.gen.ts` files are generated from the contracts |
| [`src/lib`](src/lib) | What the register shows, the story's steps, the rules for terms. Tested in [`tests`](tests) |
| [`src/pages`](src/pages), [`src/components`](src/components) | The site, in React. It has no server |
| [`scripts`](scripts) | The two proof runs |

```sh
npm test            # the site's logic
npm run build       # type-check and build into dist/
cargo test          # both contracts, needs Rust
stellar contract build   # needs Rust and the Stellar CLI
```

To run your own copy, deploy both contracts and put their addresses in [`src/chain/network.ts`](src/chain/network.ts):

```sh
stellar contract deploy --wasm target/wasm32v1-none/release/test_dollars.wasm --source-account <you> --network testnet
stellar contract deploy --wasm target/wasm32v1-none/release/rollcall.wasm --source-account <you> --network testnet \
  -- --floors '{"gap":5,"objection":30}'
```

## Licence

[MIT](LICENSE)

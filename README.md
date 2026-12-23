# Rollcall

**Pay for the whole course. The school earns it one class at a time.**

Music lessons, swim school and exam coaching often want the whole fee up front. When one shuts, the money goes with it. Rollcall holds the fees in a contract on Stellar instead. Each class the school marks as held earns one class fee, once families have had time to object. Everything else stays with the families, who can take it back at any time. If the school goes silent, anyone can send the unused money home, and it can only go to the people who paid it.

![The register after a school has shut. Three families, eight classes: two ticks each, one crossed out, and six classes refunded.](docs/register.png)

## Run it

You need [Node](https://nodejs.org) 22.12 or newer. Nothing else: no wallet, no keys, no Rust.

```sh
npm install
npm start
```

Your browser opens the site. It talks to contracts that are already running on Stellar's public test network, and it makes free test accounts for you.

## See it work in about four minutes

Press **Try it with play money**. You play every part on the real test network:

1. As a parent, pay $160 for eight piano classes. The money goes into the contract, not to the school.
2. As the school, mark a class that happened, then one that did not.
3. As another parent, say so, and leave with your money. Then decide whether to say so too.
4. The school shuts. While its promised two minutes of silence run out, try to cheat. The contract refuses, and shows you its rule.
5. As a complete stranger, send everyone's unused money home. Then, as the school, collect what nobody took back.

Every payment, mark and refund is listed under **On the record**, with a link to its transaction. A refusal has no transaction, because the contract says no before anything is sent.

In a hurry? The first page links to a course that has already finished.

## Check the claims

| Claim | How to check it | Time |
|---|---|---|
| A course works on the test network from payment to refund, and the balances match | `npm run proof` plays two with new accounts, compares each balance, and stops at the first mismatch | 2 min |
| The contract refuses to pay early, to reopen, or to give an account a second seat | The same run tries it and needs each refusal | |
| No order of events loses or creates money | `cargo test` plays 60 random runs of 150 steps, with several courses at once and accounts that get frozen. A second version of the rules works out every answer and balance first, and the contract has to match | 1 min, plus the first build |
| Nobody can move the money anywhere else | [`lib.rs`](contracts/rollcall/src/lib.rs) has five calls that pay out: `leave`, `remove`, `claim` and `give_back` pay only the family that paid, and `collect` pays only the school. There is no admin and no upgrade | 5 min |

The last proof run is in [`docs/proof.json`](docs/proof.json). Running it again replaces that file and these tables with your own transactions. The refusals are in the file too, without a link, because a refusal never becomes a transaction.

<!-- proof -->
| A school that goes silent | Transaction |
|---|---|
| The school opens a course of 8 classes at $20 each | [8a00d86a](https://stellar.expert/explorer/testnet/tx/8a00d86ac3f8a33294795b2587ff73c26f41a59ea3dc18a25de730d700d49678) |
| Ada's family pays for all 8 classes | [847ff5c5](https://stellar.expert/explorer/testnet/tx/847ff5c56db7d38683d80181cc8a9343f6e78ac77dd3b97994a7233ccf02309f) |
| Cleo's family pays for all 8 classes | [7450a098](https://stellar.expert/explorer/testnet/tx/7450a0985b16ef48fb6cad124380760fbef1e1d0a1f566948840b30faee17f1f) |
| Ben's family pays for all 8 classes | [8aab70ab](https://stellar.expert/explorer/testnet/tx/8aab70abe6ab7efb9965f7cd41d4732597d286d91d063eeb7b97e58537984fb0) |
| The school marks class 1 | [0b567c53](https://stellar.expert/explorer/testnet/tx/0b567c5370d5f790eee7891c4b1d2ce0a373e7254c6937c9fd8c6488a61c3c91) |
| The school marks class 2, which did not happen | [b4ded801](https://stellar.expert/explorer/testnet/tx/b4ded8019074fe8fe03be55be5eca4b7da0582b72b2ec6fce9ee7767c1038ad0) |
| Ben's family says class 2 did not happen, and leaves with that fee and every unused one | [3cfcfe76](https://stellar.expert/explorer/testnet/tx/3cfcfe769a03ba05e4517a1040c047230faf34ed91a9fdd3dabba215a445d1b5) |
| The school went silent, so a stranger sends the unused money home | [e26aeb43](https://stellar.expert/explorer/testnet/tx/e26aeb43d252c710c5f81d9f9607106540dd3bc1050b74313fe10bb89600112d) |
| The school collects the fees it earned | [e041fb9a](https://stellar.expert/explorer/testnet/tx/e041fb9a140996cc4176c20dd083005f121ddb62e5ef8dce7ef3d28419edaa1e) |

| A school that ends a seat, then the course | Transaction |
|---|---|
| Another school opens a course | [acd87319](https://stellar.expert/explorer/testnet/tx/acd87319607a496c57234abf6299005a72499bba289aed74b3a063653612da6c) |
| Eva's family pays for all 8 classes | [4f7bc8cc](https://stellar.expert/explorer/testnet/tx/4f7bc8ccd1d1e8bd553d4f1a5ed51e46abb015fa27a7ad0a4cc0cfb079cd284d) |
| Dev's family pays for all 8 classes | [31cbe3d0](https://stellar.expert/explorer/testnet/tx/31cbe3d06e4ad5a3b86959027d0b555db4712378019539ca08eaf367179b8d13) |
| The school marks class 1 | [e4e536ba](https://stellar.expert/explorer/testnet/tx/e4e536bad6779335e26b6480580c374a57dbea04e00daaa7ab8a2b00a50da9e7) |
| The school ends Dev's seat, and has to return everything that is not final | [904451df](https://stellar.expert/explorer/testnet/tx/904451dfdac3831d29dffc3513ca62d20785639b4ea7bc5252128113a04e0346) |
| The school ends the course early | [a09fbbe8](https://stellar.expert/explorer/testnet/tx/a09fbbe84957da4e0d009d2456443da1b8ee6d0e849768a3776f2c6dab95d5ae) |
| A stranger sends the unused money home | [362f658b](https://stellar.expert/explorer/testnet/tx/362f658b77d8d3f2ce6bd8cbcea2c7df43690e781efe4634547f98bbb9e5910f) |
| The school collects the one fee it earned | [98759bab](https://stellar.expert/explorer/testnet/tx/98759bab060088d092a91c2c5c53ad23ff2bd2f99ec5441992d550f52b4bdadb) |
<!-- /proof -->

## The rules

The school fixes these when it opens a course, and nobody can change them afterwards: the fee, the number of classes, the shortest time between two classes, how long families have to object, and how long it may go silent.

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
| **Not done** | An audit. A way back for a family that loses its passkey. Reminders to check the register. A way to pay in local money |
| **Not known** | Whether schools will accept it. None uses it yet. Online tutors on Preply and italki already get paid only after each lesson is confirmed, which is the closest thing to evidence there is |

A family can hold its seat with a passkey instead of a quick test account. Its money then sits in a [smart account](https://github.com/OpenZeppelin/stellar-contracts) that only the passkey can spend from, and the passkey alone finds it again after the browser is cleared. [`docs/passkey-proof.json`](docs/passkey-proof.json) is a run of that on the test network, with twelve attempts to get around it. What to know before trusting it:

- The library behind the account was audited. The copy running on the test network and the code in this site were not.
- There is no spare key. Delete the passkey and the money stays where it is.
- A passkey belongs to one web address. Move the site and the seats held with it cannot be reached from the new one.
- The passkey prompt does not say what is being approved, so a tampered page could ask for something else.
- It has been run in Chromium with a simulated passkey, not yet on real phones or in Safari.

And some things Rollcall cannot do at all:

- **It cannot see a classroom.** A family that never looks pays for whatever the school marks, as fast as the terms let it mark.
- **It cannot stop every free ride.** A family can attend, wrongly say the latest classes did not happen, and get those fees back. Each account gets one seat in a course, once, but the same family could join again with a new account. The school sees who it is teaching, and can end a seat.
- **It cannot tell two accounts from two people.** The counts on the Courses page are a reason to ask, not proof.
- **It cannot override a token.** Most companies that issue digital dollars can freeze them. A token that charges the sender extra on every payment is not supported: the contract cannot notice it when a family pays in, and refunds would then eat into the other courses that use the same token. This site only shows courses paid in its own play money.
- **It does not solve payment in rupees**, or in most other local money. A family has to have digital dollars first.

## Why this problem

- In Singapore, people reported S$6.69 million in lost prepayments in the first nine months of 2026, against S$2.71 million in all of 2025 ([The Straits Times, November 2026](https://sg.news.yahoo.com/consumer-protection-panel-proposes-cooling-034500441.html)).
- When one Hong Kong gym and beauty chain closed without warning, the Consumer Council received 5,619 complaints with claims of almost HK$200 million ([Consumer Council, February 2025](https://www.consumer.org.hk/en/press-release/p-top10-consumer-2025)).
- India's Enforcement Directorate alleges that one coaching chain closed 32 centres between May 2024 and February 2025, leaving 14,411 students without classes they had paid for ([Deccan Herald, October 2026](https://www.deccanherald.com/india/ed-files-chargesheet-against-fiitjee-director-couple-in-money-laundering-case-4183978)). This is the agency's allegation in a chargesheet, not a court finding.

## Why a school would agree

It gives up spending next month's fees today. In return, a parent who has never heard of it risks only the classes it marks, not the whole fee.

Online tutors already work this way. Preply charges students [every 28 days](https://help.preply.com/en/articles/4966680-how-does-my-preply-subscription-work) for a fixed number of lessons, and adds a lesson's earnings to the tutor's balance [only once that lesson is confirmed](https://help.preply.com/en/articles/4171348-when-and-how-you-get-paid-for-lessons). On italki, students buy credits in advance and the teacher [receives them](https://www.italki.com/en/paymentterms) after the student confirms the lesson, or automatically after 72 hours. There a company holds the money and settles complaints. Here a contract holds it, so one teacher with one class can offer the same promise.

That shows the arrangement exists, not that a school would choose Rollcall.

## Others working on this

Paying a school lesson by lesson is not a new idea. China's central bank digital currency has [a scheme that does it](https://english.www.gov.cn/statecouncil/ministries/202209/09/content_WS631a9350c6d0a757729dfc9e.html). Singapore [requires private schools that hold its EduTrust certificate](https://www.tpgateway.gov.sg/resources/information-for-private-education-institutions-(peis)/protection-of-course-fees) to insure the fees their students pay, which protects families in ordinary money and is further along than this. On Stellar, [Tuitio](https://github.com/tetedu/tuitio-contract) releases tuition term by term with an administrator for disputes, and [OrbitPay](https://github.com/vanmuse/orbitpay) releases prepaid periods by the clock.

Unlike those two Stellar projects, Rollcall works class by class for a whole group, and it ends a course when the school goes silent.

## The code

| Where | What |
|---|---|
| [`contracts/rollcall`](contracts/rollcall/src) | The contract: `lib.rs` for the calls, `types.rs` for the records and sums, `test.rs` and [`test/`](contracts/rollcall/src/test) for the tests |
| [`contracts/test-dollars`](contracts/test-dollars/src/lib.rs) | The play money, with a tap that anyone can use |
| [`src/chain`](src/chain) | Reading from and writing to the network. The two `.gen.ts` files are generated from the contracts |
| [`src/lib`](src/lib) | What the register shows, the story's steps, the rules for terms. Tested in [`tests`](tests) |
| [`src/pages`](src/pages), [`src/components`](src/components) | The site, in React. It has no server |
| [`scripts/proof.ts`](scripts/proof.ts) | The proof run |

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

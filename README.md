# Rollcall

**Pay for the whole course. The school earns it one class at a time.**

Try it at **[rollcall-classes.vercel.app](https://rollcall-classes.vercel.app)**. It uses play money on Stellar's test network, and needs no wallet and no sign-up.

Music lessons, swim school and exam coaching often want the whole fee up front. When one shuts, the money goes with it. Rollcall holds the fees in a contract on Stellar instead. Each class the school marks as held earns one class fee, once families have had time to object. Everything else stays with the families, who can take it back at any time. If the school goes silent, anyone can send the unused money home, and it can only go to the people who paid it.

![The register after a school has shut. Three families, eight classes: class 1 is ticked for all of them, class 2 is crossed out for the two families that objected, and the other six went back.](docs/register.png)

## How to run

You need [Node](https://nodejs.org) 22.12 or newer. Nothing else: no wallet, no keys, no Rust.

```sh
npm install
npm start
```

Your browser opens the site. It talks to contracts that are already running on Stellar's public test network, and it makes free test accounts for you.

| On the test network | Contract |
|---|---|
| Rollcall | [`CA6M7R47XPF7SUQO3VUSMQMBGML6KWBJF5YR7M5XMHWVGFMQVKDUZA2L`](https://stellar.expert/explorer/testnet/contract/CA6M7R47XPF7SUQO3VUSMQMBGML6KWBJF5YR7M5XMHWVGFMQVKDUZA2L) |
| Play money | [`CDNNL5BY4OZNEBAPDETDCSBTINQBNGZWEP4JIT55TQJK64KDDIJGE77S`](https://stellar.expert/explorer/testnet/contract/CDNNL5BY4OZNEBAPDETDCSBTINQBNGZWEP4JIT55TQJK64KDDIJGE77S) |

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
| A course works on the test network from payment to refund, and the balances match | `npm run proof` plays three with new accounts, one of them paid in Stellar's own test XLM, compares each balance, and stops at the first mismatch | 2 min |
| The contract refuses to pay early, to reopen, or to give an account a second seat | The same run tries it and needs each refusal | |
| No order of events loses or creates money | `cargo test` plays 60 random runs of 150 steps, with several courses at once and accounts that get frozen. A second version of the rules works out every answer and balance first, and the contract has to match | 1 min, plus the first build |
| A seat held with a passkey can only be spent by that passkey | `npm run proof:passkey` takes a seat in a real browser with a pretend fingerprint reader, wipes the browser, finds the seat again, and then tries eleven ways around the passkey. It needs Chrome | 2 min |
| The contracts on the network were built from this code | GitHub built and signed them from tag [`v0.1.0`](https://github.com/NishaadG/rollcall/tree/v0.1.0). The command below checks that | 1 min |
| Nobody can move the money anywhere else | [`lib.rs`](contracts/rollcall/src/lib.rs) has five calls that pay out: `leave`, `remove`, `claim` and `give_back` pay only the family that paid, and `collect` pays only the school. There is no admin and no upgrade | 5 min |

This downloads the Rollcall contract from the network, not from us, and checks GitHub's signature on it. It needs the Stellar CLI, and GitHub's CLI signed in to any account. For the play money, use its address instead.

```sh
stellar contract fetch --network testnet --out-file live.wasm \
  --id CA6M7R47XPF7SUQO3VUSMQMBGML6KWBJF5YR7M5XMHWVGFMQVKDUZA2L
gh attestation verify live.wasm --repo NishaadG/rollcall --source-ref refs/tags/v0.1.0 \
  --signer-workflow stellar-expert/soroban-build-workflow/.github/workflows/release.yml
```

It shows which code the contract came from. It does not show that the code is correct.

The last proof run is in [`docs/proof.json`](docs/proof.json). Running it again replaces that file and these tables with your own transactions. The refusals are in the file too, without a link, because a refusal never becomes a transaction.

<!-- proof -->
| A school that goes silent | Transaction |
|---|---|
| The school opens a course of 8 classes at $20 each | [6620286f](https://stellar.expert/explorer/testnet/tx/6620286f22effc866f282be8c2ca33671728dfaff6d96f053b7c71ff72e2b7e6) |
| Ben's family pays for all 8 classes | [6560706b](https://stellar.expert/explorer/testnet/tx/6560706bc1c302d3d350a72a22a2e854e8c9deb6f7607e9c1dcdce74de491f1d) |
| Cleo's family pays for all 8 classes | [6f2c5604](https://stellar.expert/explorer/testnet/tx/6f2c56043442623e321b31ad660574dbc7810c5dd7b1f3f9c6c5c0e71c74dfe3) |
| Ada's family pays for all 8 classes | [e19a0890](https://stellar.expert/explorer/testnet/tx/e19a0890311a789f66d6f94aa876a114c9f51ad4b4d56b0b816e0b21f071eb2f) |
| The school marks class 1 | [ea78dd05](https://stellar.expert/explorer/testnet/tx/ea78dd051b0dc658dea97a3042194b39ba2df2fa5d182bbb928234e080595044) |
| The school marks class 2, which did not happen | [6057bcb1](https://stellar.expert/explorer/testnet/tx/6057bcb1bd5adc78e2bb87c816bc267886a63f7d80224c7584845990d77ce790) |
| Ben's family says class 2 did not happen, and leaves with that fee and every unused one | [4e3bed89](https://stellar.expert/explorer/testnet/tx/4e3bed8904a75fbe3ba4ff807849bbf5dc21a1ef2f17ba3da59e652962cacc15) |
| The school went silent, so a stranger sends the unused money home | [005bd32f](https://stellar.expert/explorer/testnet/tx/005bd32f200cc63fd301629e4ca7bfef60b50b5a0d429177db899e8d8e924afe) |
| The school collects the fees it earned | [c3058482](https://stellar.expert/explorer/testnet/tx/c3058482c96ebd0acbfa190ee651b2bc4496baa382b8eadea8ae866bea380b3b) |

| A school that ends a seat, then the course | Transaction |
|---|---|
| Another school opens a course | [a7fa93b1](https://stellar.expert/explorer/testnet/tx/a7fa93b1ad06e5725fe6d8f51fd6cbc8c58118567ee7aeaf3f39974e0ee82488) |
| Dev's family pays for all 8 classes | [7dc0ed85](https://stellar.expert/explorer/testnet/tx/7dc0ed850f20dcbac4f47f7f8b537d6c6b6f210c7972a018b834723f1c27b961) |
| Eva's family pays for all 8 classes | [e521d3d9](https://stellar.expert/explorer/testnet/tx/e521d3d992a304a22956ad7b77d5b47350bc587a44e770e1411ff7c24600ae92) |
| The school marks class 1 | [d490fc79](https://stellar.expert/explorer/testnet/tx/d490fc790d6ef55b293fbdd93950e6081b7326ed201bd18217e605bf06ea0f13) |
| The school ends Dev's seat, and has to return everything that is not final | [b155534b](https://stellar.expert/explorer/testnet/tx/b155534ba12110ad1bb9b9d263dacd38461a6a1ece4d9e5673094738c5e104da) |
| The school ends the course early | [c3e7ccc1](https://stellar.expert/explorer/testnet/tx/c3e7ccc1b1125e8c8af192c27b3f4220a1b1eabd46f19aeb5e0d7bcf214a2155) |
| A stranger sends the unused money home | [52dd1e2e](https://stellar.expert/explorer/testnet/tx/52dd1e2e9948d8fe87c031bd65b3dd968d489ca2fe9ec3cd0e8e515b9c5df1cd) |
| The school collects the one fee it earned | [1ee92a18](https://stellar.expert/explorer/testnet/tx/1ee92a18c4e637526828d5c5fd3aeb6543a9eaf2743b9afb4cad78fe94df6b7d) |

| The same contract, paid in test XLM | Transaction |
|---|---|
| A school opens a course of 8 classes at 20 XLM each | [8fd67350](https://stellar.expert/explorer/testnet/tx/8fd67350cc5893cc40895c8ebde6cb5dbc8073d6d0f3011b55b39696dcd00b47) |
| Fay's family pays 160 XLM for all 8 classes | [7ae3d9e5](https://stellar.expert/explorer/testnet/tx/7ae3d9e55a111e832cb9e7ac398e1be4e22c1178328245ed87083e9bb10e5f05) |
| Gus's family pays 160 XLM for all 8 classes | [cfa83582](https://stellar.expert/explorer/testnet/tx/cfa83582017652f0bdab0bda5d71bfcc4cfe8a3e500c5f4869fd64480a3ef618) |
| The school marks class 1 | [88a5d3c1](https://stellar.expert/explorer/testnet/tx/88a5d3c19ea13e9d7ac097bef530ee816c69f404ef1ba410453c30cb3d13f504) |
| The school marks class 2, which did not happen | [baa1553f](https://stellar.expert/explorer/testnet/tx/baa1553fe645e9e248322ba21b29800980af9841efa8a03ba38990866d06cbe7) |
| Gus's family says so, and 140 XLM comes back | [b731c169](https://stellar.expert/explorer/testnet/tx/b731c1690b1d332e92745027a260bea9e32d47d222f46732793b6cde7ec6153c) |
| The school ends the course early | [0be19b3b](https://stellar.expert/explorer/testnet/tx/0be19b3bbc4bc6e8d01fe80d0b26b1ac9b9f99cfa365a964c60f7589ec75c57e) |
| A stranger sends Fay's family its unused 120 XLM | [5cdbe0c6](https://stellar.expert/explorer/testnet/tx/5cdbe0c68ec3ecdeda7749824782daf90c03c466017739cf1f2c198ee142fd2a) |
| The school collects the 60 XLM it earned | [f6b3f697](https://stellar.expert/explorer/testnet/tx/f6b3f6975bf5353d172aab39e21e9081c7545bb96885855010e0d1fb03f3a81e) |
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
| **Play** | The money. Anyone can take $10,000 of it for free. The contract is written for Stellar's token standard. The proof run also plays a course in test XLM, through the contract that is built into Stellar for its assets. Digital dollars such as USDC use that same built-in contract, but Rollcall has not been tried with them. The site only takes its own play money |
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

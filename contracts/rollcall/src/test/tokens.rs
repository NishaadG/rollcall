//! Tokens that do not behave, and an account that refuses money.

use std::rc::Rc;

use soroban_sdk::{xdr, TryFromVal};

use super::*;

/// Delivers one percent less, or more, than it was asked to.
mod inexact {
    use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

    #[contract]
    pub struct Inexact;

    #[contractimpl]
    impl Inexact {
        pub fn __constructor(env: Env, percent: i128) {
            env.storage().instance().set(&symbol_short!("percent"), &percent);
        }

        pub fn mint(env: Env, to: Address, amount: i128) {
            env.storage().persistent().set(&to, &amount);
        }

        pub fn balance(env: Env, id: Address) -> i128 {
            env.storage().persistent().get(&id).unwrap_or(0)
        }

        pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
            from.require_auth();
            let (a, b) = (Self::balance(env.clone(), from.clone()), Self::balance(env.clone(), to.clone()));
            env.storage().persistent().set(&from, &(a - amount));
            let percent: i128 = env.storage().instance().get(&symbol_short!("percent")).unwrap();
            env.storage().persistent().set(&to, &(b + amount * percent / 100));
        }
    }
}

/// Moves money as it should. Then it can be told to answer "true" as well, or to call back into Rollcall.
mod odd {
    use soroban_sdk::{contract, contractimpl, contracttype, vec, Address, Env, IntoVal, InvokeError, Symbol, Val, Vec};

    #[contracttype]
    enum Key {
        Balance(Address),
        Answers,
        Target,
        GotIn,
        Refused,
    }

    #[contract]
    pub struct Odd;

    #[contractimpl]
    impl Odd {
        pub fn mint(env: Env, to: Address, amount: i128) {
            env.storage().instance().set(&Key::Balance(to), &amount);
        }

        pub fn balance(env: Env, id: Address) -> i128 {
            env.storage().instance().get(&Key::Balance(id)).unwrap_or(0)
        }

        pub fn answer(env: Env) {
            env.storage().instance().set(&Key::Answers, &true);
        }

        pub fn call_back(env: Env, rollcall: Address) {
            env.storage().instance().set(&Key::Target, &rollcall);
        }

        /// How many calls back got in, and how many were refused.
        pub fn calls(env: Env) -> (u32, u32) {
            let count = |key| env.storage().instance().get(&key).unwrap_or(0);
            (count(Key::GotIn), count(Key::Refused))
        }

        pub fn transfer(env: Env, from: Address, to: Address, amount: i128) -> Val {
            let (a, b) = (Self::balance(env.clone(), from.clone()), Self::balance(env.clone(), to.clone()));
            env.storage().instance().set(&Key::Balance(from), &(a - amount));
            env.storage().instance().set(&Key::Balance(to.clone()), &(b + amount));
            if let Some(rollcall) = env.storage().instance().get::<_, Address>(&Key::Target) {
                let course: Val = 0u32.into();
                let calls: [(&str, Vec<Val>); 6] = [
                    ("leave", vec![&env, course, 0u32.into(), 0u32.into()]),
                    ("remove", vec![&env, course, 0u32.into(), to.into_val(&env)]),
                    ("give_back", vec![&env, course, vec![&env, 0u32].into_val(&env)]),
                    ("claim", vec![&env, course, to.into_val(&env)]),
                    ("collect", vec![&env, course]),
                    ("courses", vec![&env]),
                ];
                for (name, args) in calls {
                    let done = env.try_invoke_contract::<Val, InvokeError>(&rollcall, &Symbol::new(&env, name), args);
                    let key = if done.is_ok() { Key::GotIn } else { Key::Refused };
                    let count: u32 = env.storage().instance().get(&key).unwrap_or(0);
                    env.storage().instance().set(&key, &(count + 1));
                }
            }
            if env.storage().instance().has(&Key::Answers) { true.into() } else { ().into() }
        }
    }
}

#[test]
fn a_token_that_does_not_deliver_exactly_what_was_paid_is_refused() {
    let w = World::new();
    for percent in [99_i128, 101] {
        let token = w.env.register(inexact::Inexact, (percent,));
        let money = inexact::InexactClient::new(&w.env, &token);
        let family = Address::generate(&w.env);
        money.mint(&family, &1_000_000);
        let course = w.app.open(&Terms { token, ..w.terms() });
        assert_eq!(w.app.try_join(&course, &0, &family), Err(Ok(Error::TokenRefused)));
        assert_eq!((money.balance(&family), money.balance(&w.app.address)), (1_000_000, 0));
        assert_eq!(w.app.course(&course).seats, 0);
        assert_eq!(w.app.try_seat(&course, &0), Err(Ok(Error::NotFound)));
    }
}

#[test]
fn a_token_whose_answer_is_unclear_never_counts_as_a_refusal() {
    let w = World::new();
    let token = w.env.register(odd::Odd, ());
    let money = odd::OddClient::new(&w.env, &token);
    let course = w.app.open(&Terms { token, ..w.terms() });
    let families = [w.family(), w.family()];
    for (seat, family) in (0u32..).zip(&families) {
        money.mint(family, &1_000_000);
        w.app.join(&course, &seat, family);
    }
    money.answer();
    // The money did move, so recording it as still owed would pay it twice.
    assert!(matches!(w.app.try_remove(&course, &0, &families[0]), Err(Err(_))));
    assert!(matches!(w.app.try_leave(&course, &0, &0), Err(Err(_))));
    assert_eq!(money.balance(&w.app.address), 2 * 24 * FEE);
    assert_eq!(w.app.course(&course).seats, 2);
}

#[test]
fn a_token_cannot_call_back_in_or_reach_a_course_that_uses_another() {
    let w = World::new();
    let honest = w.app.open(&w.terms());
    let family = w.enrol(honest, 0);
    let token = w.env.register(odd::Odd, ());
    let money = odd::OddClient::new(&w.env, &token);
    let course = w.app.open(&Terms { token, ..w.terms() });
    let others = [w.family(), w.family(), w.family()];
    money.call_back(&w.app.address);
    for (seat, other) in (0u32..).zip(&others) {
        money.mint(other, &1_000_000);
        w.app.join(&course, &seat, other);
    }
    w.app.leave(&course, &0, &0);
    w.app.remove(&course, &1, &others[1]);
    w.app.stop(&course);
    w.app.give_back(&course, &vec![&w.env, 2]);
    assert_eq!(money.calls(), (0, 6 * 6));
    assert_eq!((w.app.course(&honest).seats, w.locked()), (1, 24 * FEE));
    assert_eq!(w.app.leave(&honest, &0, &0), 24 * FEE);
    assert_eq!(w.spent(&family), 0);
}

/// An ordinary Stellar account can lower the most it will hold of a token, for free. Payments to it then fail.
#[test]
fn a_family_cannot_keep_its_seat_by_refusing_its_own_refund() {
    let w = World::new();
    let id = xdr::AccountId(xdr::PublicKey::PublicKeyTypeEd25519(xdr::Uint256([7; 32])));
    let family = Address::try_from_val(&w.env, &xdr::ScAddress::Account(id.clone())).unwrap();
    let write = |key: xdr::LedgerKey, data: xdr::LedgerEntryData| {
        let entry = xdr::LedgerEntry { data, last_modified_ledger_seq: 0, ext: xdr::LedgerEntryExt::V0 };
        w.env.host().add_ledger_entry(&Rc::new(key), &Rc::new(entry), None).unwrap();
    };
    write(
        xdr::LedgerKey::Account(xdr::LedgerKeyAccount { account_id: id.clone() }),
        xdr::LedgerEntryData::Account(xdr::AccountEntry {
            account_id: id.clone(),
            balance: 1_000_000_000,
            seq_num: xdr::SequenceNumber(0),
            num_sub_entries: 1,
            inflation_dest: None,
            flags: 0,
            home_domain: Default::default(),
            thresholds: xdr::Thresholds([1; 4]),
            signers: xdr::VecM::default(),
            ext: xdr::AccountEntryExt::V0,
        }),
    );
    // The built-in token's name is its code and its issuer: "aaa:G...".
    let mut name = [0; 60];
    w.money.name().copy_into_slice(&mut name);
    let issuer = std::str::from_utf8(&name[4..]).unwrap().parse().unwrap();
    let asset = xdr::TrustLineAsset::CreditAlphanum4(xdr::AlphaNum4 { asset_code: xdr::AssetCode4(*b"aaa\0"), issuer });
    let set_most = |limit: i64| {
        write(
            xdr::LedgerKey::Trustline(xdr::LedgerKeyTrustLine { account_id: id.clone(), asset: asset.clone() }),
            xdr::LedgerEntryData::Trustline(xdr::TrustLineEntry {
                account_id: id.clone(),
                asset: asset.clone(),
                balance: 0,
                limit,
                flags: xdr::TrustLineFlags::AuthorizedFlag as u32,
                ext: xdr::TrustLineEntryExt::V0,
            }),
        );
    };
    set_most(i64::MAX);
    StellarAssetClient::new(&w.env, &w.money.address).mint(&family, &(24 * FEE));
    let course = w.app.open(&w.terms());
    w.app.join(&course, &0, &family);
    w.app.hold(&course);

    set_most(1);
    assert_eq!(w.app.remove(&course, &0, &family), 24 * FEE);
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::NobodyEnrolled)));
    assert_eq!(w.app.try_claim(&course, &family), Err(Ok(Error::TokenRefused)));
    set_most(i64::MAX);
    assert_eq!(w.app.claim(&course, &family), 24 * FEE);
    assert_eq!((w.money.balance(&family), w.locked()), (24 * FEE, 0));
}

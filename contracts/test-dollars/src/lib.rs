#![no_std]
//! Play money for the demo. Anyone can take some, so it is worth nothing. A real course would name a real token, such
//! as USDC, in its terms: the Rollcall contract works with any token that follows Stellar's token interface.

use soroban_sdk::token::TokenInterface;
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address, Env, MuxedAddress, String,
};

/// The same number of decimals as USDC on Stellar, so a course can switch to it without changing any amounts.
pub const DECIMALS: u32 = 7;
/// $10,000.
pub const HANDOUT: i128 = 10_000 * 10_i128.pow(DECIMALS);

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    // Numbered away from the Rollcall errors, because a refused payment reaches the family as a number only.
    BadAmount = 201,
    NotEnough = 202,
    NotAllowed = 203,
}

#[contracttype]
enum Key {
    Balance(Address),
    Allowance(Address, Address),
}

#[contracttype]
struct Allowance {
    amount: i128,
    until: u32,
}

#[contractevent(topics = ["mint"], data_format = "single-value")]
struct Mint {
    #[topic]
    to: Address,
    amount: i128,
}

#[contractevent(topics = ["transfer"], data_format = "single-value")]
struct Transfer {
    #[topic]
    from: Address,
    #[topic]
    to: Address,
    amount: i128,
}

#[contractevent(topics = ["burn"], data_format = "single-value")]
struct Burn {
    #[topic]
    from: Address,
    amount: i128,
}

#[contractevent(topics = ["approve"], data_format = "vec")]
struct Approve {
    #[topic]
    from: Address,
    #[topic]
    spender: Address,
    amount: i128,
    until: u32,
}

#[contract]
pub struct TestDollars;

#[contractimpl]
impl TestDollars {
    /// Tops an account up to the handout. Taking it twice changes nothing.
    pub fn take(env: Env, to: Address) -> i128 {
        to.require_auth();
        let amount = HANDOUT - balance(&env, &to).min(HANDOUT);
        if amount > 0 {
            add(&env, &to, amount);
            Mint { to, amount }.publish(&env);
        }
        amount
    }
}

#[contractimpl]
impl TokenInterface for TestDollars {
    fn allowance(env: Env, from: Address, spender: Address) -> i128 {
        allowance(&env, &from, &spender).amount
    }

    fn approve(env: Env, from: Address, spender: Address, amount: i128, live_until_ledger: u32) {
        from.require_auth();
        positive_or_zero(&env, amount);
        let now = env.ledger().sequence();
        if amount > 0 && live_until_ledger < now {
            panic_with_error!(&env, Error::NotAllowed);
        }
        let key = Key::Allowance(from.clone(), spender.clone());
        env.storage().temporary().set(&key, &Allowance { amount, until: live_until_ledger });
        if amount > 0 && live_until_ledger > now {
            let ledgers = live_until_ledger - now;
            env.storage().temporary().extend_ttl(&key, ledgers, ledgers);
        }
        Approve { from, spender, amount, until: live_until_ledger }.publish(&env);
    }

    fn balance(env: Env, id: Address) -> i128 {
        balance(&env, &id)
    }

    fn transfer(env: Env, from: Address, to: MuxedAddress, amount: i128) {
        from.require_auth();
        send(&env, from, to.address(), amount);
    }

    fn transfer_from(env: Env, spender: Address, from: Address, to: Address, amount: i128) {
        spender.require_auth();
        spend(&env, &from, &spender, amount);
        send(&env, from, to, amount);
    }

    fn burn(env: Env, from: Address, amount: i128) {
        from.require_auth();
        destroy(&env, from, amount);
    }

    fn burn_from(env: Env, spender: Address, from: Address, amount: i128) {
        spender.require_auth();
        spend(&env, &from, &spender, amount);
        destroy(&env, from, amount);
    }

    fn decimals(_env: Env) -> u32 {
        DECIMALS
    }

    fn name(env: Env) -> String {
        String::from_str(&env, "Test Dollars (no value)")
    }

    fn symbol(env: Env) -> String {
        String::from_str(&env, "tUSD")
    }
}

fn balance(env: &Env, id: &Address) -> i128 {
    env.storage().persistent().get(&Key::Balance(id.clone())).unwrap_or(0)
}

fn add(env: &Env, id: &Address, amount: i128) {
    let total = balance(env, id) + amount;
    if total < 0 {
        panic_with_error!(env, Error::NotEnough);
    }
    let key = Key::Balance(id.clone());
    let most = env.storage().max_ttl();
    env.storage().persistent().set(&key, &total);
    env.storage().persistent().extend_ttl(&key, most / 2, most);
    env.storage().instance().extend_ttl(most / 2, most);
}

fn send(env: &Env, from: Address, to: Address, amount: i128) {
    positive_or_zero(env, amount);
    add(env, &from, -amount);
    add(env, &to, amount);
    Transfer { from, to, amount }.publish(env);
}

fn destroy(env: &Env, from: Address, amount: i128) {
    positive_or_zero(env, amount);
    add(env, &from, -amount);
    Burn { from, amount }.publish(env);
}

fn allowance(env: &Env, from: &Address, spender: &Address) -> Allowance {
    let none = Allowance { amount: 0, until: 0 };
    let saved: Allowance = env.storage().temporary().get(&Key::Allowance(from.clone(), spender.clone())).unwrap_or(none);
    if saved.until < env.ledger().sequence() { Allowance { amount: 0, until: 0 } } else { saved }
}

fn spend(env: &Env, from: &Address, spender: &Address, amount: i128) {
    positive_or_zero(env, amount);
    let left = allowance(env, from, spender);
    if left.amount < amount {
        panic_with_error!(env, Error::NotAllowed);
    }
    if amount > 0 {
        let rest = Allowance { amount: left.amount - amount, until: left.until };
        env.storage().temporary().set(&Key::Allowance(from.clone(), spender.clone()), &rest);
    }
}

fn positive_or_zero(env: &Env, amount: i128) {
    if amount < 0 {
        panic_with_error!(env, Error::BadAmount);
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::{Address as _, Ledger as _};

    fn setup() -> (Env, TestDollarsClient<'static>, Address, Address) {
        let env = Env::default();
        env.mock_all_auths();
        let money = TestDollarsClient::new(&env, &env.register(TestDollars, ()));
        let (a, b) = (Address::generate(&env), Address::generate(&env));
        money.take(&a);
        (env, money, a, b)
    }

    #[test]
    fn taking_tops_up_and_never_goes_past_the_handout() {
        let (_, money, a, b) = setup();
        assert_eq!(money.take(&a), 0);
        money.transfer(&a, &b, &1_500);
        assert_eq!(money.take(&a), 1_500);
        assert_eq!((money.balance(&a), money.balance(&b)), (HANDOUT, 1_500));
    }

    #[test]
    fn nobody_can_send_what_they_do_not_have() {
        let (_, money, a, b) = setup();
        assert_eq!(money.try_transfer(&a, &b, &(HANDOUT + 1)).unwrap_err().unwrap(), Error::NotEnough.into());
        assert_eq!(money.try_transfer(&a, &b, &-1).unwrap_err().unwrap(), Error::BadAmount.into());
        assert_eq!(money.try_burn(&b, &1).unwrap_err().unwrap(), Error::NotEnough.into());
        assert_eq!((money.balance(&a), money.balance(&b)), (HANDOUT, 0));
        money.transfer(&a, &a, &HANDOUT);
        assert_eq!(money.balance(&a), HANDOUT);
    }

    #[test]
    fn an_allowance_runs_out_by_amount_and_by_time() {
        let (env, money, a, b) = setup();
        let c = Address::generate(&env);
        let now = env.ledger().sequence();
        money.approve(&a, &b, &100, &(now + 10));
        money.transfer_from(&b, &a, &c, &60);
        assert_eq!((money.allowance(&a, &b), money.balance(&c)), (40, 60));
        assert_eq!(money.try_transfer_from(&b, &a, &c, &41).unwrap_err().unwrap(), Error::NotAllowed.into());
        money.burn_from(&b, &a, &10);
        env.ledger().set_sequence_number(now + 11);
        assert_eq!(money.allowance(&a, &b), 0);
        assert!(money.try_transfer_from(&b, &a, &c, &1).is_err());
        assert_eq!(money.balance(&a), HANDOUT - 70);
    }

    #[test]
    fn only_the_owner_can_move_money() {
        let (env, money, a, b) = setup();
        env.mock_auths(&[]);
        assert!(money.try_transfer(&a, &b, &1).is_err());
        assert!(money.try_burn(&a, &1).is_err());
        assert!(money.try_approve(&a, &b, &1, &100).is_err());
        assert!(money.try_take(&b).is_err());
    }
}

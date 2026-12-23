//! What the contract announces. The site reads it by name, so the names are written out here, not taken from the code.

use soroban_sdk::testutils::Events as _;
use soroban_sdk::{IntoVal, Map, Val};

use super::*;

/// Checks everything the last call announced, in order: the name, the topics after it, and the fields.
fn announced(w: &World, expected: &[(&str, &[Val], &[(&str, Val)])]) {
    let mut all = vec![&w.env];
    for (name, topics, fields) in expected {
        let mut heads: soroban_sdk::Vec<Val> = vec![&w.env, Symbol::new(&w.env, name).into_val(&w.env)];
        topics.iter().for_each(|topic| heads.push_back(*topic));
        let mut data = Map::<Symbol, Val>::new(&w.env);
        fields.iter().for_each(|(field, value)| data.set(Symbol::new(&w.env, field), *value));
        all.push_back((w.app.address.clone(), heads, data.into_val(&w.env)));
    }
    assert_eq!(w.env.events().all().filter_by_contract(&w.app.address), all);
}

#[test]
fn every_step_is_announced_with_what_the_site_needs() {
    let w = World::new();
    let account = |a: &Address| a.into_val(&w.env);
    let money = |n: i128| n.into_val(&w.env);
    let course = w.app.open(&w.terms());
    let id: Val = course.into();
    let name = String::from_str(&w.env, "Evening Maths").into_val(&w.env);
    announced(&w, &[("course_opened", &[id, account(&w.school)], &[("name", name)])]);

    let families: Vec<Address> = (0..5).map(|_| w.family()).collect();
    for (seat, family) in (0u32..).zip(&families) {
        w.app.join(&course, &seat, family);
        let fields = [("seat", seat.into()), ("paid", money(24 * FEE))];
        announced(&w, &[("joined", &[id, account(family)], &fields)]);
    }

    w.app.hold(&course);
    announced(&w, &[("class_marked", &[id], &[("class", 1u32.into()), ("seats", 5u32.into())])]);

    // A family that refuses the class, and one that is removed. Both get the same money, for different reasons.
    let refunded = |seat: u32, amount: i128, not_held: u32| {
        [("seat", seat.into()), ("amount", money(amount)), ("not_held", not_held.into())]
    };
    w.app.leave(&course, &0, &0);
    announced(&w, &[("refunded", &[id, account(&families[0])], &refunded(0, 24 * FEE, 1))]);
    w.app.remove(&course, &1, &families[1]);
    announced(
        &w,
        &[
            ("removed", &[id], &[("seat", 1u32.into())]),
            ("refunded", &[id, account(&families[1])], &refunded(1, 24 * FEE, 0)),
        ],
    );

    // The same again for an account that refuses the money, until it is claimed.
    w.freeze(&families[2], true);
    w.app.remove(&course, &2, &families[2]);
    announced(
        &w,
        &[
            ("removed", &[id], &[("seat", 2u32.into())]),
            ("owed", &[id, account(&families[2])], &[("seat", 2u32.into()), ("amount", money(24 * FEE))]),
        ],
    );
    w.freeze(&families[2], false);
    w.app.claim(&course, &families[2]);
    announced(&w, &[("claimed", &[id, account(&families[2])], &[("amount", money(24 * FEE))])]);

    w.app.stop(&course);
    announced(&w, &[("course_stopped", &[id], &[("held", 1u32.into())])]);

    w.wait(2 * DAY);
    w.app.collect(&course);
    announced(&w, &[("collected", &[id], &[("amount", money(2 * FEE))])]);

    // A family that cannot be paid is not announced as if it had been.
    w.freeze(&families[3], true);
    w.app.give_back(&course, &vec![&w.env, 3, 4]);
    announced(&w, &[("refunded", &[id, account(&families[4])], &refunded(4, 23 * FEE, 0))]);
}

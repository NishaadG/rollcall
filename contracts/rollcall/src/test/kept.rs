//! How long the network keeps each record, and that running out loses nothing.

use soroban_sdk::testutils::storage::{Instance as _, Persistent as _};

use super::*;

/// The longest the network keeps an entry, in ledgers.
const MOST: u32 = 3_110_400;
/// A network may give new entries most of that from the start, which must not stop the contract asking for the rest.
const LEAST: u32 = 2_073_600;
/// At five seconds a ledger.
const DAY_OF_LEDGERS: u32 = 17_280;

fn world() -> World<'static> {
    let w = World::new();
    w.env.ledger().with_mut(|l| {
        l.min_persistent_entry_ttl = LEAST;
        l.max_entry_ttl = MOST;
    });
    w
}

fn pass(w: &World, ledgers: u32) {
    w.env.ledger().with_mut(|l| l.sequence_number += ledgers);
}

/// How many ledgers an entry has left.
fn left(w: &World, key: &Key) -> u32 {
    w.env.as_contract(&w.app.address, || w.env.storage().persistent().get_ttl(key))
}

fn contract_left(w: &World) -> u32 {
    w.env.as_contract(&w.app.address, || w.env.storage().instance().get_ttl())
}

#[test]
fn every_record_is_kept_as_long_as_the_network_allows() {
    let w = world();
    let course = w.app.open(&w.terms());
    let family = w.enrol(course, 0);
    w.freeze(&family, true);
    w.app.remove(&course, &0, &family);
    let (joined, owed) = (Key::Joined(course, family.clone()), Key::Owed(course, family));
    for key in [Key::Course(course), Key::Seat(course, 0), joined, owed] {
        assert_eq!(left(&w, &key), MOST - 1);
    }
    assert_eq!(contract_left(&w), MOST - 1);
}

#[test]
fn using_a_course_keeps_it_longer_but_asks_for_that_only_once_a_day() {
    let w = world();
    let course = w.app.open(&w.terms());
    w.enrol(course, 0);
    let now = || (left(&w, &Key::Course(course)), contract_left(&w));
    let (full, half_a_day) = (now().0, DAY_OF_LEDGERS / 2);
    // Half a day later there is nothing worth paying for.
    pass(&w, half_a_day);
    w.app.hold(&course);
    assert_eq!(now(), (full - half_a_day, full - half_a_day));
    pass(&w, half_a_day);
    w.wait(DAY);
    w.app.hold(&course);
    assert_eq!(now(), (full, full));
}

#[test]
fn records_that_ran_out_still_hold_the_money_and_the_rules() {
    let w = world();
    let course = w.app.open(&w.terms());
    let (stays, goes, owed) = (w.enrol(course, 0), w.enrol(course, 1), w.enrol(course, 2));
    w.app.leave(&course, &1, &0);
    w.freeze(&owed, true);
    w.app.remove(&course, &2, &owed);
    w.freeze(&owed, false);
    pass(&w, MOST + 1);
    assert_eq!(w.app.try_join(&course, &1, &goes), Err(Ok(Error::AlreadyJoined)));
    assert_eq!(w.app.leave(&course, &0, &0), 24 * FEE);
    assert_eq!(w.app.claim(&course, &owed), 24 * FEE);
    assert_eq!((w.spent(&stays), w.spent(&owed), w.locked()), (0, 0, 0));
}

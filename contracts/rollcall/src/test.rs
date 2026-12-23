extern crate std;

use soroban_sdk::testutils::storage::{Instance as _, Persistent as _};
use soroban_sdk::testutils::{Address as _, IssuerFlags, Ledger as _};
use soroban_sdk::token::{StellarAssetClient, TokenClient};
use soroban_sdk::{vec, Address, Env, InvokeError, String};
use std::vec::Vec;

use crate::types::Key;
use crate::{Error, Floors, Rollcall, RollcallClient, Terms, DAY_OF_LEDGERS, MOST_CLASSES, MOST_SEATS};

const START: u64 = 1_800_000_000;
const HOUR: u64 = 60 * 60;
const DAY: u64 = 24 * HOUR;
const FEE: i128 = 500;
/// The longest the network keeps an entry, in ledgers.
const MOST_LEDGERS: u32 = 3_110_400;
/// A network may give new entries most of that from the start, which must not stop the contract asking for the rest.
const LEAST_LEDGERS: u32 = 2_073_600;

struct World<'a> {
    env: Env,
    app: RollcallClient<'a>,
    money: TokenClient<'a>,
    centre: Address,
}

impl World<'_> {
    fn new() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(START);
        let centre = Address::generate(&env);
        // A token whose issuer can freeze accounts, as the issuers of most real dollars can.
        let token = env.register_stellar_asset_contract_v2(Address::generate(&env));
        token.issuer().set_flag(IssuerFlags::RevocableFlag);
        let floors = Floors { gap: 12 * HOUR, objection: DAY };
        let app = RollcallClient::new(&env, &env.register(Rollcall, (floors,)));
        World { money: TokenClient::new(&env, &token.address()), app, centre, env }
    }

    /// 24 daily classes of 500, two days to object, over after three quiet weeks.
    fn terms(&self) -> Terms {
        Terms {
            centre: self.centre.clone(),
            name: String::from_str(&self.env, "Evening Maths"),
            token: self.money.address.clone(),
            fee: FEE,
            classes: 24,
            seats: 30,
            starts: START,
            gap: 20 * HOUR,
            objection: 2 * DAY,
            silence: 21 * DAY,
        }
    }

    fn family(&self) -> Address {
        let family = Address::generate(&self.env);
        StellarAssetClient::new(&self.env, &self.money.address).mint(&family, &1_000_000);
        family
    }

    fn wait(&self, seconds: u64) {
        self.env.ledger().with_mut(|l| l.timestamp += seconds);
    }

    /// Marks one class a day.
    fn days(&self, course: u32, classes: u32) {
        for _ in 0..classes {
            self.app.hold(&course);
            self.wait(DAY);
        }
    }

    /// Takes a seat for a new family.
    fn enrol(&self, course: u32, seat: u32) -> Address {
        let family = self.family();
        self.app.join(&course, &seat, &family);
        family
    }

    fn send_home(&self, course: u32, seat: u32) -> Result<i128, Error> {
        self.app.try_give_back(&course, &vec![&self.env, seat]).map(|ok| ok.unwrap()).map_err(|e| e.unwrap())
    }

    fn spent(&self, family: &Address) -> i128 {
        1_000_000 - self.money.balance(family)
    }

    fn locked(&self) -> i128 {
        self.money.balance(&self.app.address)
    }
}

#[test]
fn a_family_pays_for_the_whole_course_and_the_centre_is_paid_class_by_class() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let family = w.family();
    assert_eq!(w.app.join(&course, &0, &family), 24 * FEE);
    assert_eq!(w.spent(&family), 24 * FEE);
    assert_eq!(w.locked(), 24 * FEE);
    assert_eq!(w.money.balance(&w.centre), 0);

    w.days(course, 24);
    w.wait(2 * DAY);
    assert_eq!(w.app.collect(&course), 24 * FEE);
    assert_eq!(w.money.balance(&w.centre), 24 * FEE);
    assert_eq!(w.locked(), 0);
}

#[test]
fn a_class_is_only_collectable_once_nobody_can_object_to_it() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    w.enrol(course, 0);
    w.app.hold(&course);
    w.wait(2 * DAY - 1);
    assert_eq!(w.app.try_collect(&course), Err(Ok(Error::NothingToCollect)));
    w.wait(1);
    assert_eq!(w.app.course(&course).earned, FEE);
    assert_eq!(w.app.collect(&course), FEE);
    assert_eq!(w.app.try_collect(&course), Err(Ok(Error::NothingToCollect)));
}

#[test]
fn leaving_returns_every_unused_class_at_once() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let (seat, family) = (0, w.enrol(course, 0));
    w.days(course, 7);
    assert_eq!(w.app.leave(&course, &seat, &7), 17 * FEE);
    assert_eq!(w.spent(&family), 7 * FEE);
    w.wait(2 * DAY);
    assert_eq!(w.app.collect(&course), 7 * FEE);
    assert_eq!(w.locked(), 0);
    assert_eq!(w.app.try_leave(&course, &seat, &7), Err(Ok(Error::SeatEnded)));
    assert_eq!(w.app.try_remove(&course, &seat), Err(Ok(Error::SeatEnded)));
}

#[test]
fn a_late_joiner_pays_only_for_the_classes_still_to_come() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    w.enrol(course, 0);
    w.days(course, 10);
    let (seat, late) = (1, w.enrol(course, 1));
    assert_eq!(w.spent(&late), 14 * FEE);
    // The tenth class can still be objected to, but not by someone who joined after it.
    assert_eq!(w.app.try_leave(&course, &seat, &9), Err(Ok(Error::TooLateToObject)));
    assert_eq!(w.app.leave(&course, &seat, &10), 14 * FEE);
    assert_eq!(w.spent(&late), 0);
}

#[test]
fn a_class_that_never_happened_is_returned_to_the_family_who_says_so() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let (seat, honest) = (0, w.enrol(course, 0));
    w.enrol(course, 1);
    w.days(course, 5);

    // Class 5 is one day old. Class 4 is exactly two days old, so it is final.
    assert_eq!(w.app.try_leave(&course, &seat, &3), Err(Ok(Error::TooLateToObject)));
    assert_eq!(w.app.leave(&course, &seat, &4), 20 * FEE);
    assert_eq!(w.spent(&honest), 4 * FEE);
    assert_eq!(w.app.course(&course).disputed, 1);

    // The centre is still paid for the fifth class by the family that did not object.
    w.wait(2 * DAY);
    assert_eq!(w.app.collect(&course), 9 * FEE);
    assert_eq!(w.locked(), 19 * FEE);
}

#[test]
fn a_centre_that_marks_classes_as_fast_as_it_can_gains_nothing_from_a_family_that_objects() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let (seat, family) = (0, w.enrol(course, 0));
    w.app.hold(&course);
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::TooSoon)));
    w.wait(20 * HOUR);
    w.app.hold(&course);
    w.wait(20 * HOUR);
    w.app.hold(&course);
    assert_eq!(w.app.leave(&course, &seat, &0), 24 * FEE);
    assert_eq!(w.spent(&family), 0);
    w.wait(2 * DAY);
    assert_eq!(w.app.try_collect(&course), Err(Ok(Error::NothingToCollect)));
}

#[test]
fn when_the_centre_goes_quiet_anyone_can_send_the_money_home() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let families: Vec<Address> = (0..3).map(|seat| w.enrol(course, seat)).collect();
    w.days(course, 6);
    // The last class was one day ago, so twenty more days is exactly the limit and one second more is past it.
    w.wait(20 * DAY);
    assert_eq!(w.send_home(course, 0), Err(Error::StillRunning));
    w.wait(1);
    // One family leaves by itself first. It is skipped, and the others are still paid.
    assert_eq!(w.app.leave(&course, &1, &6), 18 * FEE);
    w.env.mock_auths(&[]);
    assert_eq!(w.app.give_back(&course, &vec![&w.env, 0, 1, 2, 2, 9]), 2 * 18 * FEE);
    assert_eq!(w.send_home(course, 0), Err(Error::NothingToReturn));
    assert_eq!(w.app.course(&course).seats, 0);
    for f in &families {
        assert_eq!(w.spent(f), 6 * FEE);
    }
    assert_eq!(w.locked(), 3 * 6 * FEE);
}

#[test]
fn a_course_that_went_quiet_cannot_be_started_again() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    w.enrol(course, 0);
    w.days(course, 1);
    w.wait(21 * DAY);
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::CourseOver)));
    assert_eq!(w.app.try_join(&course, &1, &w.family()), Err(Ok(Error::CourseOver)));
}

#[test]
fn a_centre_that_never_starts_loses_the_course_too() {
    let w = World::new();
    let course = w.app.open(&Terms { starts: START + 5 * DAY, ..w.terms() });
    let family = w.enrol(course, 0);
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::TooSoon)));
    w.wait(26 * DAY);
    assert_eq!(w.send_home(course, 0), Err(Error::StillRunning));
    w.wait(1);
    assert_eq!(w.send_home(course, 0), Ok(24 * FEE));
    assert_eq!(w.spent(&family), 0);
}

#[test]
fn stopping_early_leaves_time_to_object_before_money_is_sent_back() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    w.enrol(course, 0);
    w.enrol(course, 1);
    w.app.hold(&course);
    w.app.stop(&course);
    assert_eq!(w.app.try_stop(&course), Err(Ok(Error::CourseOver)));
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::CourseOver)));

    // Nobody can end a seat for a family that could still say the class never happened.
    assert_eq!(w.send_home(course, 0), Err(Error::FamilyCanStillObject));
    assert_eq!(w.app.leave(&course, &0, &0), 24 * FEE);
    w.wait(2 * DAY);
    assert_eq!(w.send_home(course, 1), Ok(23 * FEE));
    assert_eq!(w.app.collect(&course), FEE);
    assert_eq!(w.locked(), 0);
}

#[test]
fn a_seat_holds_one_family_at_a_time() {
    let w = World::new();
    let course = w.app.open(&Terms { seats: 2, ..w.terms() });
    let family = w.enrol(course, 1);
    assert_eq!(w.app.try_join(&course, &1, &w.family()), Err(Ok(Error::SeatTaken)));
    assert_eq!(w.app.try_join(&course, &2, &w.family()), Err(Ok(Error::NotFound)));
    w.days(course, 2);
    w.app.leave(&course, &1, &2);

    let next = w.enrol(course, 1);
    assert_eq!(w.spent(&next), 22 * FEE);
    assert_eq!(w.app.seat(&course, &1).family, next);
    assert_eq!(w.app.course(&course).seats, 1);
    // The new family cannot object to a class from before it came, and the old one has nothing left to take.
    assert_eq!(w.app.try_leave(&course, &1, &1), Err(Ok(Error::TooLateToObject)));
    assert_eq!(w.spent(&family), 2 * FEE);
}

#[test]
fn an_empty_class_cannot_be_marked() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::NobodyEnrolled)));
}

#[test]
fn a_finished_course_takes_no_more_classes_or_families() {
    let w = World::new();
    let course = w.app.open(&Terms { classes: 2, ..w.terms() });
    let seat = 0;
    w.enrol(course, seat);
    w.days(course, 2);
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::CourseOver)));
    assert_eq!(w.app.try_join(&course, &1, &w.family()), Err(Ok(Error::CourseOver)));
    // The last class can still be objected to.
    assert_eq!(w.app.leave(&course, &seat, &1), FEE);
    // A course that finished never counts as silent.
    w.wait(100 * DAY);
    assert_eq!(w.send_home(course, seat), Err(Error::StillRunning));
}

#[test]
fn only_the_centre_and_the_family_can_act_for_themselves() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let seat = 0;
    w.enrol(course, seat);
    w.days(course, 3);
    w.env.mock_auths(&[]);
    assert!(w.app.try_open(&w.terms()).is_err());
    assert!(w.app.try_join(&course, &1, &w.centre).is_err());
    assert!(w.app.try_hold(&course).is_err());
    assert!(w.app.try_collect(&course).is_err());
    assert!(w.app.try_stop(&course).is_err());
    assert!(w.app.try_leave(&course, &seat, &3).is_err());
    assert!(w.app.try_remove(&course, &seat).is_err());
    assert_eq!(w.locked(), 24 * FEE);
}

#[test]
fn terms_outside_the_limits_are_refused() {
    let w = World::new();
    let ok = w.terms();
    let name = |n: usize| String::from_str(&w.env, &"x".repeat(n));
    let bad = [
        Terms { fee: 0, ..ok.clone() },
        Terms { fee: -1, ..ok.clone() },
        Terms { fee: crate::LARGEST_FEE + 1, ..ok.clone() },
        Terms { classes: 0, ..ok.clone() },
        Terms { classes: MOST_CLASSES + 1, ..ok.clone() },
        Terms { seats: 0, ..ok.clone() },
        Terms { seats: MOST_SEATS + 1, ..ok.clone() },
        Terms { name: name(0), ..ok.clone() },
        Terms { name: name(81), ..ok.clone() },
        Terms { gap: 12 * HOUR - 1, ..ok.clone() },
        Terms { gap: 21 * DAY, ..ok.clone() },
        Terms { objection: DAY - 1, ..ok.clone() },
        // Wide enough apart that only the rule about silence can refuse it.
        Terms { gap: 10 * DAY, objection: 21 * DAY, ..ok.clone() },
        Terms { silence: crate::LONGEST + 1, ..ok.clone() },
        Terms { silence: u64::MAX, ..ok.clone() },
        Terms { starts: START + crate::LONGEST + 1, ..ok.clone() },
        Terms { starts: START - 21 * DAY, ..ok.clone() },
        Terms { gap: DAY, objection: 10 * DAY, ..ok.clone() },
    ];
    for terms in bad {
        assert_eq!(w.app.try_open(&terms), Err(Ok(Error::BadTerms)), "{terms:?}");
    }
    assert_eq!(w.app.courses(), 0);
    assert_eq!(w.app.open(&Terms { gap: DAY, objection: 10 * DAY - 1, ..ok.clone() }), 0);
    assert_eq!(w.app.open(&Terms { gap: 12 * HOUR, objection: DAY, ..ok }), 1);
}

#[test]
fn numbers_that_do_not_exist_are_refused() {
    let w = World::new();
    assert_eq!(w.app.try_course(&0), Err(Ok(Error::NotFound)));
    let course = w.app.open(&w.terms());
    assert_eq!(w.app.try_seat(&course, &0), Err(Ok(Error::NotFound)));
    assert_eq!(w.app.try_leave(&course, &0, &0), Err(Ok(Error::NotFound)));
    assert_eq!(w.app.try_remove(&course, &0), Err(Ok(Error::NotFound)));
    w.app.stop(&course);
    assert_eq!(w.send_home(course, 0), Err(Error::NothingToReturn));
}

#[test]
fn leaving_is_final() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    // One family steps out just before a class is marked. The other sits through it and then says it did not happen.
    let (steps_out, denies) = (w.enrol(course, 0), w.enrol(course, 1));
    w.enrol(course, 2);
    w.app.leave(&course, &0, &0);
    w.app.hold(&course);
    w.app.leave(&course, &1, &0);
    // Neither can come back for the next one, whichever seat it asks for.
    for (seat, family) in [(0, &steps_out), (1, &denies), (3, &denies)] {
        assert_eq!(w.app.try_join(&course, &seat, family), Err(Ok(Error::CannotReturn)));
    }
    let another = w.app.open(&w.terms());
    assert_eq!(w.app.join(&another, &0, &denies), 24 * FEE);
}

#[test]
fn a_class_marked_at_the_last_moment_cannot_change_what_a_family_agreed_to() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let family = w.enrol(course, 0);
    w.days(course, 2);
    // The family agrees that only class 1 was held. Before its call arrives, the centre marks class 3.
    w.app.hold(&course);
    assert_eq!(w.app.leave(&course, &0, &1), 23 * FEE);
    assert_eq!(w.spent(&family), FEE);
    let seat = w.app.seat(&course, &0);
    assert_eq!((seat.until, seat.not_held, seat.refund), (Some(3), 2, 23 * FEE));
}

#[test]
fn a_centre_can_end_a_seat_but_gains_nothing_by_it() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let family = w.enrol(course, 0);
    w.enrol(course, 1);
    w.days(course, 5);
    // Class 5 is not final, so it goes back as well, although nobody said that it did not happen.
    assert_eq!(w.app.remove(&course, &0), 20 * FEE);
    assert_eq!(w.spent(&family), 4 * FEE);
    let seat = w.app.seat(&course, &0);
    assert_eq!((seat.until, seat.not_held), (Some(4), 0));
    assert_eq!(w.app.course(&course).disputed, 0);
    assert_eq!(w.app.try_join(&course, &0, &family), Err(Ok(Error::CannotReturn)));
    w.wait(2 * DAY);
    assert_eq!(w.app.collect(&course), (4 + 5) * FEE);
    assert_eq!(w.locked(), 19 * FEE);
}

#[test]
fn a_family_whose_account_is_frozen_does_not_hold_up_the_others() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let families: Vec<Address> = (0..3).map(|seat| w.enrol(course, seat)).collect();
    w.app.stop(&course);
    let issuer = StellarAssetClient::new(&w.env, &w.money.address);
    issuer.set_authorized(&families[1], &false);
    assert_eq!(w.app.try_leave(&course, &1, &0), Err(Ok(Error::TokenRefused)));
    assert_eq!(w.app.give_back(&course, &vec![&w.env, 0, 1, 2]), 2 * 24 * FEE);
    assert_eq!(w.app.course(&course).seats, 1);
    assert_eq!(w.send_home(course, 1), Err(Error::NothingToReturn));
    // Its money stays here until it can be paid.
    assert_eq!(w.locked(), 24 * FEE);
    issuer.set_authorized(&families[1], &true);
    assert_eq!(w.send_home(course, 1), Ok(24 * FEE));
    assert_eq!(w.locked(), 0);
}

#[test]
fn a_family_that_cannot_pay_hears_it_from_the_token() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    // 10 is the built-in token's number for too low a balance. No Rollcall error uses it.
    let refused = w.app.try_join(&course, &0, &Address::generate(&w.env));
    assert_eq!(refused, Err(Err(InvokeError::Contract(10))));
    assert_eq!(w.app.course(&course).seats, 0);
}

#[test]
fn courses_do_not_touch_each_other() {
    let w = World::new();
    let (first, second) = (w.app.open(&w.terms()), w.app.open(&Terms { fee: 3 * FEE, ..w.terms() }));
    assert_eq!((first, second, w.app.courses()), (0, 1, 2));
    let (a, b) = (w.enrol(first, 0), w.enrol(second, 0));
    w.app.hold(&first);
    w.app.stop(&second);
    assert_eq!((w.app.course(&first).held, w.app.course(&second).held), (1, 0));
    assert_eq!((w.app.course(&first).stopped, w.app.course(&second).stopped), (false, true));
    assert_eq!((w.app.seat(&first, &0).family, w.app.seat(&second, &0).family), (a.clone(), b.clone()));
    assert_eq!(w.send_home(second, 0), Ok(24 * 3 * FEE));
    assert_eq!((w.spent(&a), w.spent(&b)), (24 * FEE, 0));
}

#[test]
fn each_call_needs_the_right_signature() {
    let w = World::new();
    let signer = || w.env.auths().first().unwrap().0.clone();
    let course = w.app.open(&w.terms());
    assert_eq!(signer(), w.centre);
    let family = w.enrol(course, 0);
    assert_eq!(signer(), family);
    w.enrol(course, 1);
    w.app.hold(&course);
    assert_eq!(signer(), w.centre);
    w.app.remove(&course, &1);
    assert_eq!(signer(), w.centre);
    w.app.leave(&course, &0, &1);
    assert_eq!(signer(), family);
    w.wait(2 * DAY);
    w.app.collect(&course);
    assert_eq!(signer(), w.centre);
    w.app.stop(&course);
    assert_eq!(signer(), w.centre);
}

#[test]
fn records_are_kept_as_long_as_the_network_allows_and_money_outlives_them() {
    let w = World::new();
    let most = MOST_LEDGERS;
    w.env.ledger().with_mut(|l| {
        l.min_persistent_entry_ttl = LEAST_LEDGERS;
        l.max_entry_ttl = most;
    });
    let course = w.app.open(&w.terms());
    let family = w.enrol(course, 0);
    let left = |key: Key| w.env.as_contract(&w.app.address, || w.env.storage().persistent().get_ttl(&key));
    let contract_left = || w.env.as_contract(&w.app.address, || w.env.storage().instance().get_ttl());
    for ledgers in [left(Key::Course(course)), left(Key::Seat(course, 0)), contract_left()] {
        assert!(ledgers >= most - DAY_OF_LEDGERS, "{ledgers}");
    }
    // Everything has run out, and the family still gets its money.
    w.env.ledger().with_mut(|l| l.sequence_number += most + 1);
    assert_eq!(w.app.leave(&course, &0, &0), 24 * FEE);
    assert_eq!(w.spent(&family), 0);
}

/// What each seat should cost, worked out the slow way: one entry for every class it sat through.
struct Expected {
    seat: u32,
    family: Address,
    paid: i128,
    classes: Vec<u64>,
    ended: bool,
}

/// Plays 60 random courses of 60 steps each and compares every balance with a separate model after every step.
#[test]
fn no_order_of_events_loses_or_creates_money() {
    for seed in 1..=60u64 {
        let mut x = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15);
        let mut roll = |n: u64| {
            x ^= x << 13;
            x ^= x >> 7;
            x ^= x << 17;
            x % n
        };
        let w = World::new();
        let t = Terms { classes: 1 + roll(12) as u32, seats: 1 + roll(4) as u32, ..w.terms() };
        let course = w.app.open(&t);
        let mut seats: Vec<Expected> = Vec::new();
        let (mut held, mut collected) = (0u32, 0i128);

        for _ in 0..60 {
            let now = w.env.ledger().timestamp();
            match roll(9) {
                0 | 1 => {
                    let (family, seat) = (w.family(), roll(u64::from(t.seats)) as u32);
                    let taken = seats.iter().any(|s| s.seat == seat && !s.ended);
                    if w.app.try_join(&course, &seat, &family).is_ok() {
                        assert!(!taken, "seed {seed}");
                        let paid = i128::from(t.classes - held) * FEE;
                        assert_eq!(w.spent(&family), paid);
                        seats.push(Expected { seat, family, paid, classes: Vec::new(), ended: false });
                    }
                }
                2..=4 => {
                    if w.app.try_hold(&course).is_ok() {
                        held += 1;
                        seats.iter_mut().filter(|s| !s.ended).for_each(|s| s.classes.push(now));
                    }
                }
                5 if !seats.is_empty() => {
                    let i = roll(seats.len() as u64) as usize;
                    let not_held = roll(4) as usize;
                    // The family that had the seat last is the one the contract answers to.
                    if seats[i + 1..].iter().any(|s| s.seat == seats[i].seat) {
                        continue;
                    }
                    let s = &mut seats[i];
                    let open = s.classes.iter().filter(|at| now < **at + t.objection).count();
                    let allowed = !s.ended && not_held.min(held as usize) <= open;
                    let left = w.app.try_leave(&course, &s.seat, &(held.saturating_sub(not_held as u32)));
                    assert_eq!(left.is_ok(), allowed, "seed {seed}");
                    if allowed {
                        s.classes.truncate(s.classes.len() - not_held.min(held as usize));
                        s.ended = true;
                    }
                }
                6 if !seats.is_empty() => {
                    let mut numbers = vec![&w.env];
                    seats.iter().for_each(|s| numbers.push_back(s.seat));
                    if w.app.try_give_back(&course, &numbers).is_ok() {
                        seats.iter_mut().for_each(|s| s.ended = true);
                    }
                }
                7 if !seats.is_empty() => {
                    let i = roll(seats.len() as u64) as usize;
                    if w.app.try_remove(&course, &seats[i].seat).is_ok() {
                        let number = seats[i].seat;
                        let s = seats.iter_mut().find(|s| s.seat == number && !s.ended).unwrap();
                        s.classes.retain(|at| now >= at + t.objection);
                        s.ended = true;
                    }
                }
                _ => {
                    if let Ok(Ok(amount)) = w.app.try_collect(&course) {
                        collected += amount;
                    }
                }
            }
            if roll(40) == 0 {
                let _ = w.app.try_stop(&course);
            }
            w.wait([HOUR, 20 * HOUR, DAY, 2 * DAY, 22 * DAY][[0, 1, 1, 2, 2, 2, 3, 3, 2, 1, 0, 4][roll(12) as usize]]);

            let now = w.env.ledger().timestamp();
            let mut owed = 0;
            for s in &seats {
                let used = s.classes.len() as i128 * FEE;
                let still_paid = if s.ended { used } else { s.paid };
                assert_eq!(w.spent(&s.family), still_paid, "seed {seed}");
                owed += still_paid;
            }
            let settled: usize = seats.iter().flat_map(|s| &s.classes).filter(|at| now >= **at + t.objection).count();
            assert_eq!(w.app.course(&course).earned + collected, settled as i128 * FEE, "seed {seed}");
            assert_eq!(w.money.balance(&w.centre), collected, "seed {seed}");
            assert_eq!(w.locked(), owed - collected, "seed {seed}");
        }
    }
}

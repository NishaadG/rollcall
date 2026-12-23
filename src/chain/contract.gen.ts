// Generated from the contract by `stellar contract bindings typescript`. Do not edit by hand.
// @ts-nocheck
import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}





/**
 * A class that was marked and can still be objected to.
 */
export interface Mark {
  at: u64;
  /**
 * How many seats the centre is paid for.
 */
seats: u32;
}


export interface Seat {
  family: string;
  /**
 * Classes already held when the family took this seat. It pays only for the ones after.
 */
from: u32;
  /**
 * How many of the classes up to then the family said did not happen.
 */
not_held: u32;
  /**
 * What the family got back.
 */
refund: i128;
  /**
 * The class count when the seat ended, or nothing while the family still has it.
 */
until: Option<u32>;
}

export const Errors = {
  /**
   * There is no course or seat with that number.
   */
  101: {message:"NotFound"},
  /**
   * The terms are outside what the contract accepts.
   */
  102: {message:"BadTerms"},
  /**
   * The course was stopped, has gone silent, or has held all its classes.
   */
  103: {message:"CourseOver"},
  /**
   * The seat is taken.
   */
  104: {message:"SeatTaken"},
  /**
   * This family left the course before, and leaving is final.
   */
  105: {message:"CannotReturn"},
  /**
   * The next class cannot be marked yet.
   */
  106: {message:"TooSoon"},
  /**
   * A class with nobody enrolled cannot be marked.
   */
  107: {message:"NobodyEnrolled"},
  /**
   * The seat was already given up.
   */
  108: {message:"SeatEnded"},
  /**
   * The time to object to one of those classes has passed.
   */
  109: {message:"TooLateToObject"},
  /**
   * The course is still running, so only the family or the centre can end a seat.
   */
  110: {message:"StillRunning"},
  /**
   * The last classes can still be objected to, so the family has to act first.
   */
  111: {message:"FamilyCanStillObject"},
  /**
   * No class has got past its objection time since the last collection.
   */
  112: {message:"NothingToCollect"},
  /**
   * None of those seats has money that can be sent back now.
   */
  113: {message:"NothingToReturn"},
  /**
   * The token would not pay this family, for example because its issuer froze the account.
   */
  114: {message:"TokenRefused"}
}


/**
 * What a centre promises when it opens a course. Times are in seconds.
 */
export interface Terms {
  centre: string;
  classes: u32;
  /**
 * The fee for one class.
 */
fee: i128;
  /**
 * The shortest time between two classes. The closer to the real timetable, the slower a dishonest centre is.
 */
gap: u64;
  name: string;
  /**
 * How long a family can say that a marked class did not happen.
 */
objection: u64;
  /**
 * Seats are numbered from 0 to one less than this.
 */
seats: u32;
  /**
 * After this long without a class the course is over and unused money goes back.
 */
silence: u64;
  /**
 * When the first class can be marked.
 */
starts: u64;
  /**
 * The token fees are paid in.
 */
token: string;
}


export interface Course {
  collected: i128;
  /**
 * Fees that families took back because, they said, the class did not happen.
 */
disputed: u32;
  /**
 * What the centre can collect.
 */
earned: i128;
  /**
 * Classes marked so far.
 */
held: u32;
  /**
 * When the last class was marked, or when the course starts if there has been none.
 */
last: u64;
  pending: Array<Mark>;
  /**
 * Seats taken now.
 */
seats: u32;
  /**
 * The centre ended the course early.
 */
stopped: boolean;
  terms: Terms;
}


/**
 * The shortest times any course may promise. Set once, when the contract is deployed.
 */
export interface Floors {
  /**
 * Between two classes, so that a centre cannot mark a whole course in one afternoon.
 */
gap: u64;
  /**
 * To object to a class, so that a family has a real chance to.
 */
objection: u64;
}








export interface Client {
  /**
   * Construct and simulate a hold transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The centre marks one class as held. Returns how many have been held so far.
   */
  hold: ({course}: {course: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a join transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Takes a free seat and pays for every class still to come. Returns what was paid.
   * 
   * The family picks the seat. If the contract handed out the next number instead, two families joining in the same
   * few seconds would be given the same one, and one of them would fail.
   */
  join: ({course, seat, family}: {course: u32, seat: u32, family: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a open transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Publishes a course. Its terms can never change afterwards.
   */
  open: ({terms}: {terms: Terms}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a seat transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The last family to take a seat, whether or not it still has it.
   */
  seat: ({course, seat}: {course: u32, seat: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Seat>>>

  /**
   * Construct and simulate a stop transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The centre ends the course early. No class can be marked after this.
   */
  stop: ({course}: {course: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a leave transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The family leaves for good and takes back every class that was not used.
   * 
   * `accepts` is how many of the course's classes the family agrees were held. Any marked after that did not happen,
   * and their fees come back too, as long as the time to object has not passed. It counts classes agreed rather than
   * classes refused, so a class marked while this call is on its way cannot change what it means.
   */
  leave: ({course, seat, accepts}: {course: u32, seat: u32, accepts: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a course transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * A course as it stands now, with `earned` counting every class that can no longer be objected to.
   */
  course: ({course}: {course: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Course>>>

  /**
   * Construct and simulate a floors transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The shortest times any course here may promise.
   */
  floors: (options?: MethodOptions) => Promise<AssembledTransaction<Floors>>

  /**
   * Construct and simulate a remove transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The centre ends a seat, for example of a family that attends and then says it was not taught.
   * 
   * The family gets back everything that is not final, including classes it could still object to. A centre can
   * refuse to go on teaching someone, but it cannot make money by it.
   */
  remove: ({course, seat}: {course: u32, seat: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a collect transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Pays the centre for every class nobody can object to any more.
   */
  collect: ({course}: {course: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a courses transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * How many courses have been opened. They are numbered from 0.
   */
  courses: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a give_back transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Sends the unused money of these seats back to their families once the course has stopped or gone silent.
   * Returns the total. Anyone can call this, and the money can only go to the family that paid it.
   * 
   * Seats that cannot be paid are skipped, so one family with a frozen account does not hold up the others.
   */
  give_back: ({course, seats}: {course: u32, seats: Array<u32>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {floors}: {floors: Floors},
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy({floors}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAAAAAEtUaGUgY2VudHJlIG1hcmtzIG9uZSBjbGFzcyBhcyBoZWxkLiBSZXR1cm5zIGhvdyBtYW55IGhhdmUgYmVlbiBoZWxkIHNvIGZhci4AAAAABGhvbGQAAAABAAAAAAAAAAZjb3Vyc2UAAAAAAAQAAAABAAAD6QAAAAQAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAQZUYWtlcyBhIGZyZWUgc2VhdCBhbmQgcGF5cyBmb3IgZXZlcnkgY2xhc3Mgc3RpbGwgdG8gY29tZS4gUmV0dXJucyB3aGF0IHdhcyBwYWlkLgoKVGhlIGZhbWlseSBwaWNrcyB0aGUgc2VhdC4gSWYgdGhlIGNvbnRyYWN0IGhhbmRlZCBvdXQgdGhlIG5leHQgbnVtYmVyIGluc3RlYWQsIHR3byBmYW1pbGllcyBqb2luaW5nIGluIHRoZSBzYW1lCmZldyBzZWNvbmRzIHdvdWxkIGJlIGdpdmVuIHRoZSBzYW1lIG9uZSwgYW5kIG9uZSBvZiB0aGVtIHdvdWxkIGZhaWwuAAAAAAAEam9pbgAAAAMAAAAAAAAABmNvdXJzZQAAAAAABAAAAAAAAAAEc2VhdAAAAAQAAAAAAAAABmZhbWlseQAAAAAAEwAAAAEAAAPpAAAACwAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAADpQdWJsaXNoZXMgYSBjb3Vyc2UuIEl0cyB0ZXJtcyBjYW4gbmV2ZXIgY2hhbmdlIGFmdGVyd2FyZHMuAAAAAAAEb3BlbgAAAAEAAAAAAAAABXRlcm1zAAAAAAAH0AAAAAVUZXJtcwAAAAAAAAEAAAPpAAAABAAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAD9UaGUgbGFzdCBmYW1pbHkgdG8gdGFrZSBhIHNlYXQsIHdoZXRoZXIgb3Igbm90IGl0IHN0aWxsIGhhcyBpdC4AAAAABHNlYXQAAAACAAAAAAAAAAZjb3Vyc2UAAAAAAAQAAAAAAAAABHNlYXQAAAAEAAAAAQAAA+kAAAfQAAAABFNlYXQAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAERUaGUgY2VudHJlIGVuZHMgdGhlIGNvdXJzZSBlYXJseS4gTm8gY2xhc3MgY2FuIGJlIG1hcmtlZCBhZnRlciB0aGlzLgAAAARzdG9wAAAAAQAAAAAAAAAGY291cnNlAAAAAAAEAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAYlUaGUgZmFtaWx5IGxlYXZlcyBmb3IgZ29vZCBhbmQgdGFrZXMgYmFjayBldmVyeSBjbGFzcyB0aGF0IHdhcyBub3QgdXNlZC4KCmBhY2NlcHRzYCBpcyBob3cgbWFueSBvZiB0aGUgY291cnNlJ3MgY2xhc3NlcyB0aGUgZmFtaWx5IGFncmVlcyB3ZXJlIGhlbGQuIEFueSBtYXJrZWQgYWZ0ZXIgdGhhdCBkaWQgbm90IGhhcHBlbiwKYW5kIHRoZWlyIGZlZXMgY29tZSBiYWNrIHRvbywgYXMgbG9uZyBhcyB0aGUgdGltZSB0byBvYmplY3QgaGFzIG5vdCBwYXNzZWQuIEl0IGNvdW50cyBjbGFzc2VzIGFncmVlZCByYXRoZXIgdGhhbgpjbGFzc2VzIHJlZnVzZWQsIHNvIGEgY2xhc3MgbWFya2VkIHdoaWxlIHRoaXMgY2FsbCBpcyBvbiBpdHMgd2F5IGNhbm5vdCBjaGFuZ2Ugd2hhdCBpdCBtZWFucy4AAAAAAAAFbGVhdmUAAAAAAAADAAAAAAAAAAZjb3Vyc2UAAAAAAAQAAAAAAAAABHNlYXQAAAAEAAAAAAAAAAdhY2NlcHRzAAAAAAQAAAABAAAD6QAAAAsAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAGBBIGNvdXJzZSBhcyBpdCBzdGFuZHMgbm93LCB3aXRoIGBlYXJuZWRgIGNvdW50aW5nIGV2ZXJ5IGNsYXNzIHRoYXQgY2FuIG5vIGxvbmdlciBiZSBvYmplY3RlZCB0by4AAAAGY291cnNlAAAAAAABAAAAAAAAAAZjb3Vyc2UAAAAAAAQAAAABAAAD6QAAB9AAAAAGQ291cnNlAAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAC9UaGUgc2hvcnRlc3QgdGltZXMgYW55IGNvdXJzZSBoZXJlIG1heSBwcm9taXNlLgAAAAAGZmxvb3JzAAAAAAAAAAAAAQAAB9AAAAAGRmxvb3JzAAA=",
        "AAAAAAAAAQxUaGUgY2VudHJlIGVuZHMgYSBzZWF0LCBmb3IgZXhhbXBsZSBvZiBhIGZhbWlseSB0aGF0IGF0dGVuZHMgYW5kIHRoZW4gc2F5cyBpdCB3YXMgbm90IHRhdWdodC4KClRoZSBmYW1pbHkgZ2V0cyBiYWNrIGV2ZXJ5dGhpbmcgdGhhdCBpcyBub3QgZmluYWwsIGluY2x1ZGluZyBjbGFzc2VzIGl0IGNvdWxkIHN0aWxsIG9iamVjdCB0by4gQSBjZW50cmUgY2FuCnJlZnVzZSB0byBnbyBvbiB0ZWFjaGluZyBzb21lb25lLCBidXQgaXQgY2Fubm90IG1ha2UgbW9uZXkgYnkgaXQuAAAABnJlbW92ZQAAAAAAAgAAAAAAAAAGY291cnNlAAAAAAAEAAAAAAAAAARzZWF0AAAABAAAAAEAAAPpAAAACwAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAD5QYXlzIHRoZSBjZW50cmUgZm9yIGV2ZXJ5IGNsYXNzIG5vYm9keSBjYW4gb2JqZWN0IHRvIGFueSBtb3JlLgAAAAAAB2NvbGxlY3QAAAAAAQAAAAAAAAAGY291cnNlAAAAAAAEAAAAAQAAA+kAAAALAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAADxIb3cgbWFueSBjb3Vyc2VzIGhhdmUgYmVlbiBvcGVuZWQuIFRoZXkgYXJlIG51bWJlcmVkIGZyb20gMC4AAAAHY291cnNlcwAAAAAAAAAAAQAAAAQ=",
        "AAAAAAAAATBTZW5kcyB0aGUgdW51c2VkIG1vbmV5IG9mIHRoZXNlIHNlYXRzIGJhY2sgdG8gdGhlaXIgZmFtaWxpZXMgb25jZSB0aGUgY291cnNlIGhhcyBzdG9wcGVkIG9yIGdvbmUgc2lsZW50LgpSZXR1cm5zIHRoZSB0b3RhbC4gQW55b25lIGNhbiBjYWxsIHRoaXMsIGFuZCB0aGUgbW9uZXkgY2FuIG9ubHkgZ28gdG8gdGhlIGZhbWlseSB0aGF0IHBhaWQgaXQuCgpTZWF0cyB0aGF0IGNhbm5vdCBiZSBwYWlkIGFyZSBza2lwcGVkLCBzbyBvbmUgZmFtaWx5IHdpdGggYSBmcm96ZW4gYWNjb3VudCBkb2VzIG5vdCBob2xkIHVwIHRoZSBvdGhlcnMuAAAACWdpdmVfYmFjawAAAAAAAAIAAAAAAAAABmNvdXJzZQAAAAAABAAAAAAAAAAFc2VhdHMAAAAAAAPqAAAABAAAAAEAAAPpAAAACwAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAKlGaXhlcyB0aGUgc2hvcnRlc3QgdGltZXMgYW55IGNvdXJzZSBoZXJlIG1heSBwcm9taXNlLiBBIHJlYWwgZGVwbG95bWVudCBuZWVkcyBob3VycyBhbmQgZGF5cy4gVGhlIHB1YmxpYyBkZW1vCnVzZXMgc2Vjb25kcywgc28gdGhhdCBhIHdob2xlIGNvdXJzZSBmaXRzIGluIGEgZmV3IG1pbnV0ZXMuAAAAAAAADV9fY29uc3RydWN0b3IAAAAAAAABAAAAAAAAAAZmbG9vcnMAAAAAB9AAAAAGRmxvb3JzAAAAAAAA",
        "AAAAAQAAADVBIGNsYXNzIHRoYXQgd2FzIG1hcmtlZCBhbmQgY2FuIHN0aWxsIGJlIG9iamVjdGVkIHRvLgAAAAAAAAAAAAAETWFyawAAAAIAAAAAAAAAAmF0AAAAAAAGAAAAJkhvdyBtYW55IHNlYXRzIHRoZSBjZW50cmUgaXMgcGFpZCBmb3IuAAAAAAAFc2VhdHMAAAAAAAAE",
        "AAAAAQAAAAAAAAAAAAAABFNlYXQAAAAFAAAAAAAAAAZmYW1pbHkAAAAAABMAAABVQ2xhc3NlcyBhbHJlYWR5IGhlbGQgd2hlbiB0aGUgZmFtaWx5IHRvb2sgdGhpcyBzZWF0LiBJdCBwYXlzIG9ubHkgZm9yIHRoZSBvbmVzIGFmdGVyLgAAAAAAAARmcm9tAAAABAAAAEJIb3cgbWFueSBvZiB0aGUgY2xhc3NlcyB1cCB0byB0aGVuIHRoZSBmYW1pbHkgc2FpZCBkaWQgbm90IGhhcHBlbi4AAAAAAAhub3RfaGVsZAAAAAQAAAAZV2hhdCB0aGUgZmFtaWx5IGdvdCBiYWNrLgAAAAAAAAZyZWZ1bmQAAAAAAAsAAABOVGhlIGNsYXNzIGNvdW50IHdoZW4gdGhlIHNlYXQgZW5kZWQsIG9yIG5vdGhpbmcgd2hpbGUgdGhlIGZhbWlseSBzdGlsbCBoYXMgaXQuAAAAAAAFdW50aWwAAAAAAAPoAAAABA==",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAADgAAACxUaGVyZSBpcyBubyBjb3Vyc2Ugb3Igc2VhdCB3aXRoIHRoYXQgbnVtYmVyLgAAAAhOb3RGb3VuZAAAAGUAAAAwVGhlIHRlcm1zIGFyZSBvdXRzaWRlIHdoYXQgdGhlIGNvbnRyYWN0IGFjY2VwdHMuAAAACEJhZFRlcm1zAAAAZgAAAEVUaGUgY291cnNlIHdhcyBzdG9wcGVkLCBoYXMgZ29uZSBzaWxlbnQsIG9yIGhhcyBoZWxkIGFsbCBpdHMgY2xhc3Nlcy4AAAAAAAAKQ291cnNlT3ZlcgAAAAAAZwAAABJUaGUgc2VhdCBpcyB0YWtlbi4AAAAAAAlTZWF0VGFrZW4AAAAAAABoAAAAOVRoaXMgZmFtaWx5IGxlZnQgdGhlIGNvdXJzZSBiZWZvcmUsIGFuZCBsZWF2aW5nIGlzIGZpbmFsLgAAAAAAAAxDYW5ub3RSZXR1cm4AAABpAAAAJFRoZSBuZXh0IGNsYXNzIGNhbm5vdCBiZSBtYXJrZWQgeWV0LgAAAAdUb29Tb29uAAAAAGoAAAAuQSBjbGFzcyB3aXRoIG5vYm9keSBlbnJvbGxlZCBjYW5ub3QgYmUgbWFya2VkLgAAAAAADk5vYm9keUVucm9sbGVkAAAAAABrAAAAHlRoZSBzZWF0IHdhcyBhbHJlYWR5IGdpdmVuIHVwLgAAAAAACVNlYXRFbmRlZAAAAAAAAGwAAAA2VGhlIHRpbWUgdG8gb2JqZWN0IHRvIG9uZSBvZiB0aG9zZSBjbGFzc2VzIGhhcyBwYXNzZWQuAAAAAAAPVG9vTGF0ZVRvT2JqZWN0AAAAAG0AAABNVGhlIGNvdXJzZSBpcyBzdGlsbCBydW5uaW5nLCBzbyBvbmx5IHRoZSBmYW1pbHkgb3IgdGhlIGNlbnRyZSBjYW4gZW5kIGEgc2VhdC4AAAAAAAAMU3RpbGxSdW5uaW5nAAAAbgAAAEpUaGUgbGFzdCBjbGFzc2VzIGNhbiBzdGlsbCBiZSBvYmplY3RlZCB0bywgc28gdGhlIGZhbWlseSBoYXMgdG8gYWN0IGZpcnN0LgAAAAAAFEZhbWlseUNhblN0aWxsT2JqZWN0AAAAbwAAAENObyBjbGFzcyBoYXMgZ290IHBhc3QgaXRzIG9iamVjdGlvbiB0aW1lIHNpbmNlIHRoZSBsYXN0IGNvbGxlY3Rpb24uAAAAABBOb3RoaW5nVG9Db2xsZWN0AAAAcAAAADhOb25lIG9mIHRob3NlIHNlYXRzIGhhcyBtb25leSB0aGF0IGNhbiBiZSBzZW50IGJhY2sgbm93LgAAAA9Ob3RoaW5nVG9SZXR1cm4AAAAAcQAAAFZUaGUgdG9rZW4gd291bGQgbm90IHBheSB0aGlzIGZhbWlseSwgZm9yIGV4YW1wbGUgYmVjYXVzZSBpdHMgaXNzdWVyIGZyb3plIHRoZSBhY2NvdW50LgAAAAAADFRva2VuUmVmdXNlZAAAAHI=",
        "AAAAAQAAAERXaGF0IGEgY2VudHJlIHByb21pc2VzIHdoZW4gaXQgb3BlbnMgYSBjb3Vyc2UuIFRpbWVzIGFyZSBpbiBzZWNvbmRzLgAAAAAAAAAFVGVybXMAAAAAAAAKAAAAAAAAAAZjZW50cmUAAAAAABMAAAAAAAAAB2NsYXNzZXMAAAAABAAAABZUaGUgZmVlIGZvciBvbmUgY2xhc3MuAAAAAAADZmVlAAAAAAsAAABqVGhlIHNob3J0ZXN0IHRpbWUgYmV0d2VlbiB0d28gY2xhc3Nlcy4gVGhlIGNsb3NlciB0byB0aGUgcmVhbCB0aW1ldGFibGUsIHRoZSBzbG93ZXIgYSBkaXNob25lc3QgY2VudHJlIGlzLgAAAAAAA2dhcAAAAAAGAAAAAAAAAARuYW1lAAAAEAAAAD1Ib3cgbG9uZyBhIGZhbWlseSBjYW4gc2F5IHRoYXQgYSBtYXJrZWQgY2xhc3MgZGlkIG5vdCBoYXBwZW4uAAAAAAAACW9iamVjdGlvbgAAAAAAAAYAAAAwU2VhdHMgYXJlIG51bWJlcmVkIGZyb20gMCB0byBvbmUgbGVzcyB0aGFuIHRoaXMuAAAABXNlYXRzAAAAAAAABAAAAE5BZnRlciB0aGlzIGxvbmcgd2l0aG91dCBhIGNsYXNzIHRoZSBjb3Vyc2UgaXMgb3ZlciBhbmQgdW51c2VkIG1vbmV5IGdvZXMgYmFjay4AAAAAAAdzaWxlbmNlAAAAAAYAAAAjV2hlbiB0aGUgZmlyc3QgY2xhc3MgY2FuIGJlIG1hcmtlZC4AAAAABnN0YXJ0cwAAAAAABgAAABtUaGUgdG9rZW4gZmVlcyBhcmUgcGFpZCBpbi4AAAAABXRva2VuAAAAAAAAEw==",
        "AAAAAQAAAAAAAAAAAAAABkNvdXJzZQAAAAAACQAAAAAAAAAJY29sbGVjdGVkAAAAAAAACwAAAEpGZWVzIHRoYXQgZmFtaWxpZXMgdG9vayBiYWNrIGJlY2F1c2UsIHRoZXkgc2FpZCwgdGhlIGNsYXNzIGRpZCBub3QgaGFwcGVuLgAAAAAACGRpc3B1dGVkAAAABAAAABxXaGF0IHRoZSBjZW50cmUgY2FuIGNvbGxlY3QuAAAABmVhcm5lZAAAAAAACwAAABZDbGFzc2VzIG1hcmtlZCBzbyBmYXIuAAAAAAAEaGVsZAAAAAQAAABRV2hlbiB0aGUgbGFzdCBjbGFzcyB3YXMgbWFya2VkLCBvciB3aGVuIHRoZSBjb3Vyc2Ugc3RhcnRzIGlmIHRoZXJlIGhhcyBiZWVuIG5vbmUuAAAAAAAABGxhc3QAAAAGAAAAAAAAAAdwZW5kaW5nAAAAA+oAAAfQAAAABE1hcmsAAAAQU2VhdHMgdGFrZW4gbm93LgAAAAVzZWF0cwAAAAAAAAQAAAAiVGhlIGNlbnRyZSBlbmRlZCB0aGUgY291cnNlIGVhcmx5LgAAAAAAB3N0b3BwZWQAAAAAAQAAAAAAAAAFdGVybXMAAAAAAAfQAAAABVRlcm1zAAAA",
        "AAAAAQAAAFNUaGUgc2hvcnRlc3QgdGltZXMgYW55IGNvdXJzZSBtYXkgcHJvbWlzZS4gU2V0IG9uY2UsIHdoZW4gdGhlIGNvbnRyYWN0IGlzIGRlcGxveWVkLgAAAAAAAAAABkZsb29ycwAAAAAAAgAAAFJCZXR3ZWVuIHR3byBjbGFzc2VzLCBzbyB0aGF0IGEgY2VudHJlIGNhbm5vdCBtYXJrIGEgd2hvbGUgY291cnNlIGluIG9uZSBhZnRlcm5vb24uAAAAAAADZ2FwAAAAAAYAAAA8VG8gb2JqZWN0IHRvIGEgY2xhc3MsIHNvIHRoYXQgYSBmYW1pbHkgaGFzIGEgcmVhbCBjaGFuY2UgdG8uAAAACW9iamVjdGlvbgAAAAAAAAY=",
        "AAAABQAAAAAAAAAAAAAABkpvaW5lZAAAAAAAAQAAAAZqb2luZWQAAAAAAAQAAAAAAAAABmNvdXJzZQAAAAAABAAAAAEAAAAAAAAABmZhbWlseQAAAAAAEwAAAAEAAAAAAAAABHNlYXQAAAAEAAAAAAAAAAAAAAAEcGFpZAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAERUaGUgY2VudHJlIGVuZGVkIGEgc2VhdC4gQSBgUmVmdW5kZWRgIGV2ZW50IGZvbGxvd3Mgd2l0aCB0aGUgYW1vdW50LgAAAAAAAAAHUmVtb3ZlZAAAAAABAAAAB3JlbW92ZWQAAAAAAgAAAAAAAAAGY291cnNlAAAAAAAEAAAAAQAAAAAAAAAEc2VhdAAAAAQAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAACFJlZnVuZGVkAAAAAQAAAAhyZWZ1bmRlZAAAAAUAAAAAAAAABmNvdXJzZQAAAAAABAAAAAEAAAAAAAAABmZhbWlseQAAAAAAEwAAAAEAAAAAAAAABHNlYXQAAAAEAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAAAAAAIbm90X2hlbGQAAAAEAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAACUNvbGxlY3RlZAAAAAAAAAEAAAAJY29sbGVjdGVkAAAAAAAAAgAAAAAAAAAGY291cnNlAAAAAAAEAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAC0NsYXNzTWFya2VkAAAAAAEAAAAMY2xhc3NfbWFya2VkAAAAAwAAAAAAAAAGY291cnNlAAAAAAAEAAAAAQAAAAAAAAAFY2xhc3MAAAAAAAAEAAAAAAAAAAAAAAAFc2VhdHMAAAAAAAAEAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAADENvdXJzZU9wZW5lZAAAAAEAAAANY291cnNlX29wZW5lZAAAAAAAAAMAAAAAAAAABmNvdXJzZQAAAAAABAAAAAEAAAAAAAAABmNlbnRyZQAAAAAAEwAAAAEAAAAAAAAABG5hbWUAAAAQAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAADUNvdXJzZVN0b3BwZWQAAAAAAAABAAAADmNvdXJzZV9zdG9wcGVkAAAAAAACAAAAAAAAAAZjb3Vyc2UAAAAAAAQAAAABAAAAAAAAAARoZWxkAAAABAAAAAAAAAAC" ]),
      options
    )
  }
  public readonly fromJSON = {
    hold: this.txFromJSON<Result<u32>>,
        join: this.txFromJSON<Result<i128>>,
        open: this.txFromJSON<Result<u32>>,
        seat: this.txFromJSON<Result<Seat>>,
        stop: this.txFromJSON<Result<void>>,
        leave: this.txFromJSON<Result<i128>>,
        course: this.txFromJSON<Result<Course>>,
        floors: this.txFromJSON<Floors>,
        remove: this.txFromJSON<Result<i128>>,
        collect: this.txFromJSON<Result<i128>>,
        courses: this.txFromJSON<u32>,
        give_back: this.txFromJSON<Result<i128>>
  }
}
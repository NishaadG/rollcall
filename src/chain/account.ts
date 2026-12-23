import { Address, authorizeEntry, hash, Keypair, Operation, rpc, scValToNative, StrKey, xdr } from '@stellar/stellar-sdk'
import { AssembledTransaction, basicNodeSigner } from '@stellar/stellar-sdk/contract'
import { ActionError } from './errors'
import { ACCOUNT_CODE, PASSKEY_CHECKER, PASSPHRASE, RPC_URL } from './network'
import { type Approval, approveWith, type Passkey } from './passkey'

const network = { networkPassphrase: PASSPHRASE, rpcUrl: RPC_URL }
const unhex = (text: string) => xdr.decodeBytes(text, 'hex')

/** A contract's struct: its fields by name, in the order the network insists on. */
const struct = (fields: Record<string, xdr.ScVal>): xdr.ScVal =>
  xdr.ScVal.scvMap(Object.keys(fields).sort().map((name) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(name), val: fields[name]! })))

/** The account's one owner, as its contract stores it: this public key, checked by that contract. */
const owner = (key: string): xdr.ScVal =>
  xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('External'), xdr.ScVal.scvAddress(new Address(PASSKEY_CHECKER).toScAddress()), xdr.ScVal.scvBytes(unhex(key))])

/** An account starts with one rule, number 0: its owner may do anything. */
const RULE = 0

/** One account for each passkey. */
const saltOf = (passkey: string): Uint8Array => hash(unhex(passkey))

/**
 * Where a passkey's account is, or will be.
 *
 * It depends on who opens the account as well as on the passkey, and only that key can open one there. So nobody who
 * sees the passkey's id can get there first with an account of their own.
 */
export function accountAddress(opener: string, passkey: string): string {
  const place = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId: hash(new TextEncoder().encode(PASSPHRASE)),
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({ address: new Address(opener).toScAddress(), salt: saltOf(passkey) }),
      ),
    }),
  )
  return StrKey.encodeContract(hash(place.toXdr()))
}

/** Opens an account that only the passkey can spend from. Whoever opens it pays the fee and gets no say in it. */
export async function openAccount(opener: Keypair, passkey: Passkey): Promise<string> {
  const tx = await AssembledTransaction.buildWithOp<string>(
    Operation.createCustomContract({
      address: new Address(opener.publicKey()),
      wasmHash: unhex(ACCOUNT_CODE),
      salt: saltOf(passkey.id),
      constructorArgs: [xdr.ScVal.scvVec([owner(passkey.key)]), xdr.ScVal.scvMap([])],
    }),
    {
      ...network,
      ...basicNodeSigner(opener, PASSPHRASE),
      publicKey: opener.publicKey(),
      contractId: 'not made yet',
      method: '__constructor',
      parseResultXdr: scValToNative,
    },
  )
  const { result } = await tx.signAndSend()
  if (result !== accountAddress(opener.publicKey(), passkey.id)) throw new ActionError('The account was not opened. Try again.')
  return result
}

/** The public key that owns an account. Undefined when there is no account, or when anyone else has a say in it. */
export async function readOwner(address: string): Promise<string | undefined> {
  const tx = await AssembledTransaction.build<{ signers: unknown[][]; policies: string[] }>({
    ...network,
    contractId: address,
    method: 'get_context_rule',
    args: [xdr.ScVal.scvU32(RULE)],
    parseResultXdr: scValToNative,
  })
  if (tx.simulation && rpc.Api.isSimulationError(tx.simulation)) return undefined
  const { signers, policies } = tx.result
  const [kind, checker, key] = signers[0] ?? []
  const sole = signers.length === 1 && policies.length === 0 && kind === 'External' && checker === PASSKEY_CHECKER
  return sole && key instanceof Uint8Array ? xdr.encodeBytes(key, 'hex') : undefined
}

/** Has the passkey approve a call that needs its account, then checks the approved call with the network before it is sent. */
export async function approve(tx: AssembledTransaction<unknown>, address: string, passkey: Passkey): Promise<void> {
  await tx.signAuthEntries({
    address,
    authorizeEntry: (entry, _signer, until, passphrase) =>
      authorizeEntry(
        entry,
        async (_preimage, payload) => {
          const rules = Array.from({ length: callsIn(entry.rootInvocation) }, () => RULE)
          const approval = await approveWith(passkey.id, messageFor(address, payload, rules))
          return { signatureScVal: signed(passkey.key, approval, rules) }
        },
        until,
        passphrase,
      ),
  })
  await tx.simulate()
}

/** The account asks which rule covers each call: the one being approved, and every call it makes in turn. */
const callsIn = (call: xdr.SorobanAuthorizedInvocation): number =>
  call.subInvocations.reduce((sum, inner) => sum + callsIn(inner), 1)

const ruleList = (rules: number[]) => xdr.ScVal.scvVec(rules.map((rule) => xdr.ScVal.scvU32(rule)))

/** The 32 bytes the passkey signs: this account, this exact call with its one-time number and time limit, and these rules. */
export const messageFor = (address: string, payload: Uint8Array, rules: number[]): Uint8Array =>
  hash(
    struct({
      account: xdr.ScVal.scvAddress(new Address(address).toScAddress()),
      signature_payload: xdr.ScVal.scvBytes(payload),
      context_rule_ids: ruleList(rules),
    }).toXdr(),
  )

function signed(key: string, { authenticatorData, clientData, signature }: Approval, rules: number[]): xdr.ScVal {
  const proof = struct({
    authenticator_data: xdr.ScVal.scvBytes(authenticatorData),
    client_data: xdr.ScVal.scvBytes(clientData),
    signature: xdr.ScVal.scvBytes(signature),
  })
  return struct({
    signers: xdr.ScVal.scvMap([new xdr.ScMapEntry({ key: owner(key), val: xdr.ScVal.scvBytes(proof.toXdr()) })]),
    context_rule_ids: ruleList(rules),
  })
}

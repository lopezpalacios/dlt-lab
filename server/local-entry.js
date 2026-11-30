// Paper-wallet signer. The private key lives only in this tab's localStorage;
// nothing leaves the browser except signatures.
import { privateKeyToAccount } from 'viem/accounts';
import { hexToString } from 'viem';

window.DLTLocal = {
  load(pk) {
    const account = privateKeyToAccount(pk);
    window.__local = {
      address: account.address,
      signMessage: ({ message }) => account.signMessage({ message }),
      signTypedData: (args) => account.signTypedData(args),
    };
    return account.address;
  },
  address: () => window.__local?.address || null,
  // sign a transaction with the burner key, in the browser, so the browser
  // holds the signature and the server only relays the raw bytes
  signTx: async (pk, tx) => privateKeyToAccount(pk).signTransaction(tx),
};

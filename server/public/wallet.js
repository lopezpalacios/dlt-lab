// One place that talks to the browser wallet.
//
// Every call here can fail in ways that have nothing to do with us: two
// extensions fighting over window.ethereum (the "evmAsk / selectExtension"
// error), a locked wallet, a chain the wallet does not know, a request the
// user dismissed. None of it is allowed to break the page.

export function listProviders() {
  const eth = window.ethereum;
  if (!eth) return [];
  // Several extensions installed: each injects and one wins the window slot.
  if (Array.isArray(eth.providers) && eth.providers.length) return eth.providers.slice();
  return [eth];
}

export function wcProvider() {
  return window.__wc && window.__wc.accounts && window.__wc.accounts.length ? window.__wc : null;
}

export function localProvider() {
  if (!window.__local) return null;
  return {
    isLocal: true,
    request: async ({ method, params = [] }) => {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [window.__local.address];
      if (method === 'personal_sign') return window.__local.signMessage({ message: params[0] });
      if (method === 'wallet_switchEthereumChain' || method === 'wallet_addEthereumChain') return null;
      throw new Error('paper wallet cannot ' + method);
    },
  };
}

export async function loadLocalKey(pk) {
  if (window.__local) return window.__local.address;
  if (!window.DLTLocal) {
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '/local.js';
      s.onload = resolve;
      s.onerror = () => reject(new Error('signer failed to load'));
      document.head.appendChild(s);
    });
  }
  return window.DLTLocal.load(pk);
}

export function hasPaperWallet() {
  return Boolean(window.__local);
}

export function pickProvider() {
  const local = localProvider();
  if (local) return local;
  const wc = wcProvider();
  if (wc) return wc;
  const list = listProviders();
  if (!list.length) return null;
  // Prefer MetaMask when others are present: a second wallet can hijack the
  // injected provider and throw while arbitrating.
  return list.find((p) => p.isMetaMask && !p.isBraveWallet) || list[0];
}

export function hasWallet() {
  return pickProvider() !== null;
}

function loadBundle() {
  if (window.DLTWalletConnect) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/wc.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('WalletConnect bundle failed to load'));
    document.head.appendChild(s);
  });
}

export async function connectWalletConnect(projectId, chainId) {
  if (!projectId) throw new Error('WalletConnect needs a project id. Set WC_PROJECT_ID on the server.');
  await loadBundle();
  const address = await window.DLTWalletConnect.connect(projectId, chainId);
  if (!address) throw new Error('WalletConnect returned no account');
  return address;
}

export async function rpc(method, params = []) {
  const provider = pickProvider();
  if (!provider) throw new Error('No wallet in this browser.');
  // A synchronous throw still becomes a rejection because this is async.
  return await provider.request({ method, params });
}

export function describe(err) {
  if (!err) return 'Unknown wallet error.';
  const code = err.code;
  if (code === 4001) return 'You rejected the request in your wallet.';
  if (code === -32002) return 'Your wallet already has a request open — switch to it and finish that first.';
  const msg = String(err.message || err);
  if (/selectExtension|Unexpected error/i.test(msg)) {
    return 'Two wallet extensions are fighting over this tab. Disable every wallet but MetaMask and reload.';
  }
  return msg;
}

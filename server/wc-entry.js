// WalletConnect v2, bundled for the browser so the lab has no CDN dependency
// at runtime. Only the relay is remote.
import { EthereumProvider } from '@walletconnect/ethereum-provider';

window.DLTWalletConnect = {
  async connect(projectId, chainId) {
    const provider = await EthereumProvider.init({
      projectId,
      chains: [chainId],
      optionalChains: [chainId],
      showQrModal: true,
      metadata: {
        name: 'DLT Lab',
        description: 'Token factory, trivia and a market on Sepolia',
        url: location.origin,
        icons: [],
      },
    });
    if (!provider.session) await provider.connect();
    window.__wc = provider;
    localStorage.setItem('dlt_wc', '1');
    return provider.accounts?.[0] || null;
  },

  // called on boot: restores an existing session without opening the modal
  async restore(projectId, chainId) {
    if (localStorage.getItem('dlt_wc') !== '1') return null;
    const provider = await EthereumProvider.init({
      projectId,
      chains: [chainId],
      optionalChains: [chainId],
      showQrModal: false,
    });
    window.__wc = provider;
    return provider.accounts?.[0] || null;
  },

  provider: () => window.__wc || null,
};

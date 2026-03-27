import Web3 from 'web3';
const connectBtn      = document.getElementById('connect-btn');
const connectError    = document.getElementById('connect-error');
const connectSection  = document.getElementById('connect-section');
const walletSection   = document.getElementById('wallet-section');
const accountAddress  = document.getElementById('account-address');
const accountBalance  = document.getElementById('account-balance');
const refreshBtn      = document.getElementById('refresh-btn');
const receiveAddress  = document.getElementById('receive-address');
const copyBtn         = document.getElementById('copy-btn');
const copyFeedback    = document.getElementById('copy-feedback');
const sendForm        = document.getElementById('send-form');
const toAddressInput  = document.getElementById('to-address');
const sendAmountInput = document.getElementById('send-amount');
const sendBtn         = document.getElementById('send-btn');
const txStatus        = document.getElementById('tx-status');
const txList          = document.getElementById('tx-list');
const disconnectBtn   = document.getElementById('disconnect-btn');
const networkInfo     = document.getElementById('network-info');
const networkName     = document.getElementById('network-name');
const chainIdEl       = document.getElementById('chain-id');

let web3    = null;
let account = null;
const transactions = [];

const NETWORK_NAMES = {
  '1':     'Ethereum Mainnet',
  '5':     'Goerli Testnet',
  '11155111': 'Sepolia Testnet',
  '137':   'Polygon Mainnet',
  '80001': 'Polygon Mumbai',
  '56':    'BSC Mainnet',
  '42161': 'Arbitrum One',
  '10':    'Optimism',
};

const EXPLORERS = {
  '1':        'https://etherscan.io',
  '5':        'https://goerli.etherscan.io',
  '11155111': 'https://sepolia.etherscan.io',
  '137':      'https://polygonscan.com',
  '80001':    'https://mumbai.polygonscan.com',
  '56':       'https://bscscan.com',
  '42161':    'https://arbiscan.io',
  '10':       'https://optimistic.etherscan.io',
};

function show(el)  { el.classList.remove('hidden'); }
function hide(el)  { el.classList.add('hidden'); }

function showError(msg) {
  connectError.textContent = msg;
  show(connectError);
}

function setTxStatus(type, html) {
  txStatus.className = type;       // 'pending' | 'success' | 'error'
  txStatus.innerHTML = html;
  show(txStatus);
}

function shortenAddress(addr) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

async function updateBalance() {
  if (!web3 || !account) return;
  try {
    const weiBalance = await web3.eth.getBalance(account);
    const ethBalance = web3.utils.fromWei(weiBalance, 'ether');
    // Show up to 6 decimal places
    accountBalance.textContent = `${parseFloat(ethBalance).toFixed(6)} ETH`;
  } catch {
    accountBalance.textContent = 'Error';
  }
}

async function updateNetwork() {
  if (!web3) return;
  try {
    const chainId = await web3.eth.getChainId();
    const id = chainId.toString();
    networkName.textContent = NETWORK_NAMES[id] || `Unknown (${id})`;
    chainIdEl.textContent = id;
    show(networkInfo);
  } catch {
    hide(networkInfo);
  }
}

function renderTransactions() {
  if (transactions.length === 0) {
    txList.innerHTML = '<li class="hint">No transactions yet.</li>';
    return;
  }
  txList.innerHTML = transactions
    .map((tx) => {
      const explorer = EXPLORERS[tx.chainId];
      const link = explorer
        ? `<a href="${explorer}/tx/${tx.hash}" target="_blank" rel="noopener">${shortenAddress(tx.hash)}</a>`
        : `<span class="mono">${shortenAddress(tx.hash)}</span>`;
      return `<li>${tx.type === 'send' ? '↑ Sent' : '↓ Received'} <strong>${tx.amount} ETH</strong> — ${link}</li>`;
    })
    .join('');
}

async function connect() {
  hide(connectError);

  if (typeof window.ethereum === 'undefined') {
    showError('MetaMask (or another EIP-1193 wallet) is not installed.');
    return;
  }

  try {
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    if (!accounts.length) {
      showError('No accounts found. Please unlock MetaMask.');
      return;
    }

    web3    = new Web3(window.ethereum);
    account = accounts[0];

    accountAddress.textContent = account;
    receiveAddress.value       = account;

    hide(connectSection);
    show(walletSection);

    await Promise.all([updateBalance(), updateNetwork()]);
  } catch (err) {
    showError(err.message || 'Connection rejected.');
  }
}

function disconnect() {
  web3    = null;
  account = null;
  transactions.length = 0;

  hide(walletSection);
  hide(networkInfo);
  hide(txStatus);
  show(connectSection);
  renderTransactions();
}

async function handleSend(e) {
  e.preventDefault();
  hide(txStatus);

  const to     = toAddressInput.value.trim();
  const amount = sendAmountInput.value.trim();

  if (!web3.utils.isAddress(to)) {
    setTxStatus('error', 'Invalid recipient address.');
    return;
  }

  const ethAmount = parseFloat(amount);
  if (Number.isNaN(ethAmount) || ethAmount <= 0) {
    setTxStatus('error', 'Enter a valid amount greater than 0.');
    return;
  }

  sendBtn.disabled = true;
  setTxStatus('pending', '<span class="spinner"></span> Sending transaction…');

  try {
    const weiValue = web3.utils.toWei(amount, 'ether');
    const chainId  = (await web3.eth.getChainId()).toString();

    const receipt = await web3.eth.sendTransaction({
      from:  account,
      to,
      value: weiValue,
    });

    const txHash = receipt.transactionHash;

    transactions.unshift({
      type:    'send',
      hash:    txHash,
      amount:  ethAmount,
      chainId,
    });

    renderTransactions();

    const explorer = EXPLORERS[chainId];
    const link     = explorer
      ? `<a href="${explorer}/tx/${txHash}" target="_blank" rel="noopener">View on explorer</a>`
      : '';
    setTxStatus('success', `✅ Transaction confirmed! ${link}`);

    sendForm.reset();
    await updateBalance();
  } catch (err) {
    setTxStatus('error', `❌ ${err.message || 'Transaction failed.'}`);
  } finally {
    sendBtn.disabled = false;
  }
}

function copyAddress() {
  navigator.clipboard.writeText(account).then(() => {
    show(copyFeedback);
    setTimeout(() => hide(copyFeedback), 2000);
  });
}

function setupProviderListeners() {
  if (!window.ethereum) return;

  window.ethereum.on('accountsChanged', (accounts) => {
    if (accounts.length === 0) {
      disconnect();
    } else {
      account = accounts[0];
      accountAddress.textContent = account;
      receiveAddress.value       = account;
      updateBalance();
    }
  });

  window.ethereum.on('chainChanged', () => {
    window.location.reload();
  });
}

connectBtn.addEventListener('click', connect);
disconnectBtn.addEventListener('click', disconnect);
refreshBtn.addEventListener('click', updateBalance);
copyBtn.addEventListener('click', copyAddress);
sendForm.addEventListener('submit', handleSend);
setupProviderListeners();

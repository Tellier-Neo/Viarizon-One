const btn = document.getElementById('btn');
const out = document.getElementById('out');

btn?.addEventListener('click', async () => {
  try {
    const res = await window.api.ping();
    out.textContent = `Réponse IPC: ${res}`;
  } catch (e) {
    out.textContent = `Erreur: ${e?.message || e}`;
  }
});
